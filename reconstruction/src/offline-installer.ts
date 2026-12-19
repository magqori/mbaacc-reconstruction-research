import type { FetchLike } from './asset-source.js';
import {
  loadOfflineAssetLoader,
  type OfflineAssetRuntime,
  type OfflineAssetRuntimeOptions,
} from './offline-source.js';
import {
  OFFLINE_DEFAULT_CHUNK_SIZE,
  type OfflineBundleChunk,
  type OfflineBundleManifest,
  parseOfflineBundleManifest,
  sha256HexBytes,
  validateOfflineBundleManifest,
} from './offline-bundle.js';
import {
  OfflineDiagnostics,
  OfflineError,
  collectOfflineEnvironmentDiagnostics,
  errorDetails,
} from './offline-diagnostics.js';

export type OfflineStorageKind = 'opfs' | 'directory' | 'indexeddb' | 'cache' | 'memory';

export interface OfflineStorageEstimate {
  usage?: number | null;
  quota?: number | null;
}

export interface OfflineStorageCapability {
  kind: OfflineStorageKind;
  available: boolean;
  persistent: boolean;
  usage?: number | null;
  quota?: number | null;
  freeBytes?: number | null;
  atomic?: boolean;
  code?: string;
  reason?: string;
  details?: Record<string, unknown>;
}

export interface OfflineChunkStorage {
  kind: OfflineStorageKind;
  probe(): Promise<OfflineStorageCapability>;
  readChunk(bundleId: string, index: number): Promise<Uint8Array>;
  writeChunk(bundleId: string, index: number, bytes: Uint8Array): Promise<void>;
  hasChunk(bundleId: string, index: number): Promise<boolean>;
  removeChunk?(bundleId: string, index: number): Promise<void>;
  cleanupStaging?(bundleId: string): Promise<void>;
  writeBundleIndex?(bundleId: string, manifest: OfflineBundleManifest): Promise<void>;
  readBundleIndex?(bundleId: string): Promise<unknown>;
  removeBundle?(bundleId: string): Promise<void>;
  listBundles?(): Promise<string[]>;
}

export interface OfflineMetadataStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

export class OfflineInstallerError extends OfflineError {
  constructor(
    code: string,
    message: string,
    details: Record<string, unknown> = {},
    stage = 'offline-installer',
    cause: unknown = undefined,
  ) {
    super(code, message, details, stage, cause);
    this.name = 'OfflineInstallerError';
  }
}

export class MemoryMetadataStore implements OfflineMetadataStore {
  private values: Map<string, unknown>;

  constructor(initial: Record<string, unknown> = {}) {
    this.values = new Map(Object.entries(initial));
  }

  async get(key: string): Promise<unknown> {
    const value = this.values.get(key);
    return value === undefined ? undefined : structuredCloneSafe(value);
  }

  async set(key: string, value: unknown): Promise<void> {
    this.values.set(key, structuredCloneSafe(value));
  }

  async delete(key: string): Promise<void> {
    this.values.delete(key);
  }

  snapshot(): Record<string, unknown> {
    return Object.fromEntries(Array.from(this.values.entries()).map(([key, value]) => [key, structuredCloneSafe(value)]));
  }
}

function structuredCloneSafe<T>(value: T): T {
  try {
    return typeof structuredClone === 'function' ? structuredClone(value) : value;
  } catch {
    return value;
  }
}

function requestToPromise<T = unknown>(request: any): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as T);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(transaction: any): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function openIndexedDb(name: string, version: number, upgrade: (database: any) => void): Promise<any> {
  return new Promise((resolve, reject) => {
    const factory = (globalThis as any).indexedDB;
    if (!factory || typeof factory.open !== 'function') {
      reject(new OfflineInstallerError('storage-unavailable', 'IndexedDB is unavailable', { name }, 'indexeddb'));
      return;
    }
    let request: any;
    try {
      request = factory.open(name, version);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = () => upgrade(request.result);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error(`${name} open failed`));
    request.onblocked = () => reject(new Error(`${name} open was blocked by another tab`));
  });
}

export class IndexedDbMetadataStore implements OfflineMetadataStore {
  dbName: string;
  storeName: string;
  private databasePromise: Promise<any> | null;

  constructor(options: { dbName?: string; storeName?: string } = {}) {
    this.dbName = options.dbName ?? 'mbaacc-offline-metadata-v1';
    this.storeName = options.storeName ?? 'kv';
    this.databasePromise = null;
  }

  private open(): Promise<any> {
    if (!this.databasePromise) {
      this.databasePromise = openIndexedDb(this.dbName, 1, (database) => {
        if (!database.objectStoreNames.contains(this.storeName)) {
          database.createObjectStore(this.storeName);
        }
      });
      this.databasePromise.catch(() => {
        this.databasePromise = null;
      });
    }
    return this.databasePromise;
  }

  async get(key: string): Promise<unknown> {
    const database = await this.open();
    const transaction = database.transaction(this.storeName, 'readonly');
    return requestToPromise(transaction.objectStore(this.storeName).get(key));
  }

  async set(key: string, value: unknown): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(this.storeName, 'readwrite');
    transaction.objectStore(this.storeName).put(value, key);
    await transactionDone(transaction);
  }

  async delete(key: string): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(this.storeName, 'readwrite');
    transaction.objectStore(this.storeName).delete(key);
    await transactionDone(transaction);
  }
}

export async function openOfflineMetadataStore(): Promise<OfflineMetadataStore> {
  try {
    const store = new IndexedDbMetadataStore();
    await store.get('__probe__');
    return store;
  } catch {
    return new MemoryMetadataStore();
  }
}

export function chunkFileName(index: number): string {
  return `${String(index).padStart(6, '0')}.bin`;
}

function safeBundleId(bundleId: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(bundleId)) {
    throw new OfflineInstallerError('path-invalid', 'unsafe bundleId', { bundleId }, 'storage');
  }
  return bundleId;
}

function isQuotaExceededError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const candidate = error as any;
  if (candidate.name === 'QuotaExceededError' || candidate.code === 22 || candidate.code === 'quota-exceeded') {
    return true;
  }
  return typeof candidate.message === 'string' && /quota/i.test(candidate.message) && /exceed|full|limit/i.test(candidate.message);
}

function makeQuotaError(message: string): Error {
  const global = globalThis as any;
  if (typeof global.DOMException === 'function') {
    return new global.DOMException(message, 'QuotaExceededError');
  }
  const error = new Error(message);
  error.name = 'QuotaExceededError';
  return error;
}

function asUint8Array(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  throw new OfflineInstallerError('storage-read-failed', 'storage returned a non-binary chunk value', {
    valueType: typeof value,
  }, 'storage');
}

async function getDirectoryHandle(parent: any, name: string, create = true): Promise<any> {
  if (!parent || typeof parent.getDirectoryHandle !== 'function') {
    throw new OfflineInstallerError('storage-unavailable', 'directory handle lacks getDirectoryHandle', { name }, 'storage');
  }
  return parent.getDirectoryHandle(name, { create });
}

async function getFileHandle(parent: any, name: string, create = false): Promise<any> {
  if (!parent || typeof parent.getFileHandle !== 'function') {
    throw new OfflineInstallerError('storage-unavailable', 'directory handle lacks getFileHandle', { name }, 'storage');
  }
  return parent.getFileHandle(name, { create });
}

async function readDirectoryFile(parent: any, name: string): Promise<Uint8Array> {
  const handle = await getFileHandle(parent, name, false);
  const file = await handle.getFile();
  return new Uint8Array(await file.arrayBuffer());
}

async function removeDirectoryEntry(parent: any, name: string, recursive = false): Promise<void> {
  if (typeof parent.removeEntry !== 'function') {
    return;
  }
  try {
    await parent.removeEntry(name, recursive ? { recursive: true } : undefined);
  } catch (error) {
    if (!(error as any)?.name || (error as any).name !== 'NotFoundError') {
      throw error;
    }
  }
}

export async function writeFileAtomicToDirectory(
  directoryHandle: any,
  fileName: string,
  bytes: Uint8Array,
  options: { diagnostics?: OfflineDiagnostics } = {},
): Promise<{ atomic: boolean }> {
  if (!fileName || fileName.includes('/') || fileName.includes('\\') || fileName === '.' || fileName === '..') {
    throw new OfflineInstallerError('path-invalid', 'unsafe file name for atomic write', { fileName }, 'storage');
  }
  const temporaryName = `.${fileName}.tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  let temporaryHandle: any = null;
  try {
    temporaryHandle = await getFileHandle(directoryHandle, temporaryName, true);
    const writable = await temporaryHandle.createWritable();
    await writable.write(bytes);
    await writable.close();
    if (typeof temporaryHandle.getFile === 'function') {
      const temporaryFile = await temporaryHandle.getFile();
      if (temporaryFile.size !== bytes.length) {
        throw new OfflineInstallerError('partial-write', 'temporary file size did not match written bytes', {
          fileName,
          temporaryName,
          expected: bytes.length,
          actual: temporaryFile.size,
        }, 'storage');
      }
    }
    await removeDirectoryEntry(directoryHandle, fileName, false);
    let moved = false;
    if (typeof temporaryHandle.move === 'function') {
      try {
        await temporaryHandle.move(fileName);
        moved = true;
      } catch (firstError) {
        try {
          await temporaryHandle.move(directoryHandle, fileName);
          moved = true;
        } catch (secondError) {
          options.diagnostics?.warn('storage', 'atomic rename failed; using verified copy fallback', {
            fileName,
            firstError: errorDetails(firstError),
            secondError: errorDetails(secondError),
          });
        }
      }
    }
    if (!moved) {
      const finalHandle = await getFileHandle(directoryHandle, fileName, true);
      const finalWritable = await finalHandle.createWritable();
      await finalWritable.write(bytes);
      await finalWritable.close();
      await removeDirectoryEntry(directoryHandle, temporaryName, false);
    }
    return { atomic: moved };
  } catch (error) {
    try {
      await removeDirectoryEntry(directoryHandle, temporaryName, false);
    } catch {
      // Preserve the original error; staging cleanup is best effort.
    }
    if (isQuotaExceededError(error)) {
      throw new OfflineInstallerError('quota-exceeded', `storage quota exceeded while writing ${fileName}`, {
        fileName,
        bytes: bytes.length,
      }, 'storage', error);
    }
    if (error instanceof OfflineError) {
      throw error;
    }
    throw new OfflineInstallerError('storage-write-failed', `failed to write ${fileName}: ${error instanceof Error ? error.message : String(error)}`, {
      fileName,
      temporaryName,
      bytes: bytes.length,
    }, 'storage', error);
  }
}

export interface DirectoryHandleStorageOptions {
  kind?: 'opfs' | 'directory';
  rootHandle?: any;
  rootName?: string;
  diagnostics?: OfflineDiagnostics;
}

export class OpfsChunkStorage implements OfflineChunkStorage {
  kind: OfflineStorageKind;
  rootHandle: any;
  rootName: string;
  diagnostics: OfflineDiagnostics;

  constructor(options: DirectoryHandleStorageOptions = {}) {
    this.kind = options.kind ?? 'opfs';
    this.rootHandle = options.rootHandle ?? null;
    this.rootName = options.rootName ?? 'mbaacc-offline';
    this.diagnostics = options.diagnostics ?? new OfflineDiagnostics({ enabled: false });
  }

  async getRoot(): Promise<any> {
    if (this.rootHandle) {
      return this.rootHandle;
    }
    const navigatorObject = (globalThis as any).navigator;
    if (!navigatorObject?.storage || typeof navigatorObject.storage.getDirectory !== 'function') {
      throw new OfflineInstallerError('opfs-unavailable', 'Origin Private File System is unavailable', {}, 'opfs');
    }
    return navigatorObject.storage.getDirectory();
  }

  async getBase(create = true): Promise<any> {
    const root = await this.getRoot();
    if (!this.rootName) {
      return root;
    }
    return getDirectoryHandle(root, this.rootName, create);
  }

  async getBundleDirectory(bundleId: string, create = true): Promise<any> {
    const safeId = safeBundleId(bundleId);
    const base = await this.getBase(create);
    const bundles = await getDirectoryHandle(base, 'bundles', create);
    return getDirectoryHandle(bundles, safeId, create);
  }

  async getChunksDirectory(bundleId: string, create = true): Promise<any> {
    const bundle = await this.getBundleDirectory(bundleId, create);
    return getDirectoryHandle(bundle, 'chunks', create);
  }

  async probe(): Promise<OfflineStorageCapability> {
    const probeName = `.probe-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const base = await this.getBase(true);
      const probeHandle = await getFileHandle(base, probeName, true);
      const writable = await probeHandle.createWritable();
      const expected = new Uint8Array([0x4d, 0x42, 0x41, 0x41, 0x43, 0x43]);
      await writable.write(expected);
      await writable.close();
      const file = await probeHandle.getFile();
      const actual = new Uint8Array(await file.arrayBuffer());
      if (actual.length !== expected.length || actual.some((value, index) => value !== expected[index])) {
        throw new Error('probe read-back mismatch');
      }
      await removeDirectoryEntry(base, probeName, false);
      const atomic = typeof probeHandle.move === 'function';
      return {
        kind: this.kind,
        available: true,
        persistent: this.kind === 'directory',
        atomic,
        details: { rootName: this.rootName },
      };
    } catch (error) {
      try {
        const base = await this.getBase(false);
        await removeDirectoryEntry(base, probeName, false);
      } catch {
        // Ignore probe cleanup errors.
      }
      return {
        kind: this.kind,
        available: false,
        persistent: false,
        code: isQuotaExceededError(error) ? 'quota-exceeded' : 'opfs-unavailable',
        reason: error instanceof Error ? error.message : String(error),
        details: errorDetails(error),
      };
    }
  }

  async readChunk(bundleId: string, index: number): Promise<Uint8Array> {
    const chunks = await this.getChunksDirectory(bundleId, false);
    return readDirectoryFile(chunks, chunkFileName(index));
  }

  async writeChunk(bundleId: string, index: number, bytes: Uint8Array): Promise<void> {
    const chunks = await this.getChunksDirectory(bundleId, true);
    await writeFileAtomicToDirectory(chunks, chunkFileName(index), bytes, { diagnostics: this.diagnostics });
  }

  async hasChunk(bundleId: string, index: number): Promise<boolean> {
    try {
      const chunks = await this.getChunksDirectory(bundleId, false);
      await getFileHandle(chunks, chunkFileName(index), false);
      return true;
    } catch {
      return false;
    }
  }

  async removeChunk(bundleId: string, index: number): Promise<void> {
    try {
      const chunks = await this.getChunksDirectory(bundleId, false);
      await removeDirectoryEntry(chunks, chunkFileName(index), false);
    } catch {
      // Missing bundle/chunk is already removed.
    }
  }

  async cleanupStaging(bundleId: string): Promise<void> {
    let chunks: any;
    try {
      chunks = await this.getChunksDirectory(bundleId, false);
    } catch {
      return;
    }
    if (typeof chunks.keys !== 'function') {
      return;
    }
    const names: string[] = [];
    for await (const name of chunks.keys()) {
      if (typeof name === 'string' && name.includes('.tmp-')) {
        names.push(name);
      }
    }
    for (const name of names) {
      await removeDirectoryEntry(chunks, name, false);
    }
  }

  async writeBundleIndex(bundleId: string, manifest: OfflineBundleManifest): Promise<void> {
    const bundle = await this.getBundleDirectory(bundleId, true);
    const bytes = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
    await writeFileAtomicToDirectory(bundle, 'bundle-index.json', bytes, { diagnostics: this.diagnostics });
  }

  async readBundleIndex(bundleId: string): Promise<unknown> {
    const bundle = await this.getBundleDirectory(bundleId, false);
    const bytes = await readDirectoryFile(bundle, 'bundle-index.json');
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  async removeBundle(bundleId: string): Promise<void> {
    const safeId = safeBundleId(bundleId);
    const base = await this.getBase(false);
    const bundles = await getDirectoryHandle(base, 'bundles', false);
    await removeDirectoryEntry(bundles, safeId, true);
  }

  async listBundles(): Promise<string[]> {
    let bundles: any;
    try {
      const base = await this.getBase(false);
      bundles = await getDirectoryHandle(base, 'bundles', false);
    } catch {
      return [];
    }
    if (typeof bundles.keys !== 'function') {
      return [];
    }
    const result: string[] = [];
    for await (const name of bundles.keys()) {
      if (typeof name === 'string') {
        result.push(name);
      }
    }
    return result.sort();
  }
}

export class DirectoryChunkStorage extends OpfsChunkStorage {
  constructor(options: { directoryHandle: any; rootName?: string; diagnostics?: OfflineDiagnostics }) {
    super({
      kind: 'directory',
      rootHandle: options.directoryHandle,
      rootName: options.rootName ?? 'mbaacc-offline',
      diagnostics: options.diagnostics,
    });
  }
}

export class IndexedDbChunkStorage implements OfflineChunkStorage {
  kind: OfflineStorageKind;
  dbName: string;
  maxBundleBytes: number;
  private databasePromise: Promise<any> | null;

  constructor(options: { dbName?: string; maxBundleBytes?: number } = {}) {
    this.kind = 'indexeddb';
    this.dbName = options.dbName ?? 'mbaacc-offline-small-chunks-v1';
    this.maxBundleBytes = options.maxBundleBytes ?? 64 * 1024 * 1024;
    this.databasePromise = null;
  }

  private open(): Promise<any> {
    if (!this.databasePromise) {
      this.databasePromise = openIndexedDb(this.dbName, 1, (database) => {
        if (!database.objectStoreNames.contains('chunks')) {
          database.createObjectStore('chunks');
        }
        if (!database.objectStoreNames.contains('meta')) {
          database.createObjectStore('meta');
        }
      });
      this.databasePromise.catch(() => {
        this.databasePromise = null;
      });
    }
    return this.databasePromise;
  }

  private chunkKey(bundleId: string, index: number): string {
    return `${safeBundleId(bundleId)}:${String(index).padStart(6, '0')}`;
  }

  async probe(): Promise<OfflineStorageCapability> {
    const key = `__probe__:${Date.now().toString(36)}`;
    try {
      const database = await this.open();
      const transaction = database.transaction('chunks', 'readwrite');
      const store = transaction.objectStore('chunks');
      store.put(new Uint8Array([1, 2, 3, 4]), key);
      await transactionDone(transaction);
      const readTransaction = database.transaction('chunks', 'readonly');
      const value = await requestToPromise(readTransaction.objectStore('chunks').get(key));
      const bytes = asUint8Array(value);
      if (bytes.length !== 4) {
        throw new Error('IndexedDB probe read-back mismatch');
      }
      const deleteTransaction = database.transaction('chunks', 'readwrite');
      deleteTransaction.objectStore('chunks').delete(key);
      await transactionDone(deleteTransaction);
      return {
        kind: this.kind,
        available: true,
        persistent: false,
        atomic: true,
        details: { maxBundleBytes: this.maxBundleBytes },
      };
    } catch (error) {
      return {
        kind: this.kind,
        available: false,
        persistent: false,
        code: isQuotaExceededError(error) ? 'quota-exceeded' : 'indexeddb-unavailable',
        reason: error instanceof Error ? error.message : String(error),
        details: errorDetails(error),
      };
    }
  }

  async readChunk(bundleId: string, index: number): Promise<Uint8Array> {
    const database = await this.open();
    const transaction = database.transaction('chunks', 'readonly');
    const record = await requestToPromise<any>(transaction.objectStore('chunks').get(this.chunkKey(bundleId, index)));
    if (!record) {
      const error = new Error(`IndexedDB chunk ${index} not found for ${bundleId}`);
      error.name = 'NotFoundError';
      throw error;
    }
    return asUint8Array(record.bytes ?? record).slice();
  }

  async writeChunk(bundleId: string, index: number, bytes: Uint8Array): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction('chunks', 'readwrite');
    transaction.objectStore('chunks').put({ bundleId, index, bytes: bytes.slice() }, this.chunkKey(bundleId, index));
    try {
      await transactionDone(transaction);
    } catch (error) {
      if (isQuotaExceededError(error)) {
        throw new OfflineInstallerError('quota-exceeded', `IndexedDB quota exceeded for chunk ${index}`, {
          bundleId,
          index,
          bytes: bytes.length,
        }, 'indexeddb', error);
      }
      throw error;
    }
  }

  async hasChunk(bundleId: string, index: number): Promise<boolean> {
    try {
      const database = await this.open();
      const transaction = database.transaction('chunks', 'readonly');
      const record = await requestToPromise(transaction.objectStore('chunks').get(this.chunkKey(bundleId, index)));
      return record !== undefined && record !== null;
    } catch {
      return false;
    }
  }

  async removeChunk(bundleId: string, index: number): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction('chunks', 'readwrite');
    transaction.objectStore('chunks').delete(this.chunkKey(bundleId, index));
    await transactionDone(transaction);
  }

  async cleanupStaging(): Promise<void> {
    // IndexedDB entries are committed atomically by transaction.
  }

  async writeBundleIndex(bundleId: string, manifest: OfflineBundleManifest): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction('meta', 'readwrite');
    transaction.objectStore('meta').put(manifest, safeBundleId(bundleId));
    await transactionDone(transaction);
  }

  async readBundleIndex(bundleId: string): Promise<unknown> {
    const database = await this.open();
    const transaction = database.transaction('meta', 'readonly');
    return requestToPromise(transaction.objectStore('meta').get(safeBundleId(bundleId)));
  }

  async removeBundle(bundleId: string): Promise<void> {
    const database = await this.open();
    const transaction = database.transaction(['chunks', 'meta'], 'readwrite');
    const chunkStore = transaction.objectStore('chunks');
    const keys = await requestToPromise<any[]>(chunkStore.getAllKeys());
    const prefix = `${safeBundleId(bundleId)}:`;
    for (const key of keys) {
      if (typeof key === 'string' && key.startsWith(prefix)) {
        chunkStore.delete(key);
      }
    }
    transaction.objectStore('meta').delete(safeBundleId(bundleId));
    await transactionDone(transaction);
  }

  async listBundles(): Promise<string[]> {
    const database = await this.open();
    const transaction = database.transaction('meta', 'readonly');
    const keys = await requestToPromise<any[]>(transaction.objectStore('meta').getAllKeys());
    return keys.filter((key) => typeof key === 'string').sort();
  }
}

export class CacheChunkStorage implements OfflineChunkStorage {
  kind: OfflineStorageKind;
  cacheName: string;
  origin: string;

  constructor(options: { cacheName?: string; origin?: string } = {}) {
    this.kind = 'cache';
    this.cacheName = options.cacheName ?? 'mbaacc-offline-small-bundles-v1';
    this.origin = options.origin ?? (globalThis as any).location?.origin ?? 'https://offline.invalid';
  }

  private async cache(): Promise<any> {
    const cachesObject = (globalThis as any).caches;
    if (!cachesObject || typeof cachesObject.open !== 'function') {
      throw new OfflineInstallerError('cache-unavailable', 'Cache Storage is unavailable', {}, 'cache');
    }
    return cachesObject.open(this.cacheName);
  }

  private absolute(path: string): string {
    return new URL(path, this.origin).href;
  }

  private chunkKey(bundleId: string, index: number): string {
    return this.absolute(`/__offline__/bundles/${safeBundleId(bundleId)}/chunks/${chunkFileName(index)}`);
  }

  private bundleIndexKey(bundleId: string): string {
    return this.absolute(`/__offline__/bundles/${safeBundleId(bundleId)}/bundle-index.json`);
  }

  async probe(): Promise<OfflineStorageCapability> {
    const key = this.absolute(`/__offline__/probe/${Date.now().toString(36)}`);
    try {
      const cache = await this.cache();
      await cache.put(key, new Response(new Uint8Array([5, 6, 7]), { headers: { 'Content-Type': 'application/octet-stream' } }));
      const response = await cache.match(key);
      if (!response) {
        throw new Error('Cache Storage probe read-back failed');
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      await cache.delete(key);
      if (bytes.length !== 3) {
        throw new Error('Cache Storage probe length mismatch');
      }
      return { kind: this.kind, available: true, persistent: false, atomic: true };
    } catch (error) {
      return {
        kind: this.kind,
        available: false,
        persistent: false,
        code: isQuotaExceededError(error) ? 'quota-exceeded' : 'cache-unavailable',
        reason: error instanceof Error ? error.message : String(error),
        details: errorDetails(error),
      };
    }
  }

  async readChunk(bundleId: string, index: number): Promise<Uint8Array> {
    const cache = await this.cache();
    const response = await cache.match(this.chunkKey(bundleId, index));
    if (!response) {
      const error = new Error(`cache chunk ${index} not found for ${bundleId}`);
      error.name = 'NotFoundError';
      throw error;
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  async writeChunk(bundleId: string, index: number, bytes: Uint8Array): Promise<void> {
    const cache = await this.cache();
    try {
      await cache.put(this.chunkKey(bundleId, index), new Response(bytes, {
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(bytes.length),
        },
      }));
    } catch (error) {
      if (isQuotaExceededError(error)) {
        throw new OfflineInstallerError('quota-exceeded', `Cache Storage quota exceeded for chunk ${index}`, {
          bundleId,
          index,
          bytes: bytes.length,
        }, 'cache', error);
      }
      throw error;
    }
  }

  async hasChunk(bundleId: string, index: number): Promise<boolean> {
    try {
      const cache = await this.cache();
      return Boolean(await cache.match(this.chunkKey(bundleId, index)));
    } catch {
      return false;
    }
  }

  async removeChunk(bundleId: string, index: number): Promise<void> {
    const cache = await this.cache();
    await cache.delete(this.chunkKey(bundleId, index));
  }

  async cleanupStaging(): Promise<void> {
    // Cache Storage writes are atomic.
  }

  async writeBundleIndex(bundleId: string, manifest: OfflineBundleManifest): Promise<void> {
    const cache = await this.cache();
    await cache.put(this.bundleIndexKey(bundleId), new Response(JSON.stringify(manifest), {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }));
  }

  async readBundleIndex(bundleId: string): Promise<unknown> {
    const cache = await this.cache();
    const response = await cache.match(this.bundleIndexKey(bundleId));
    if (!response) {
      throw new OfflineInstallerError('bundle-index-missing', `cache bundle index missing for ${bundleId}`, {
        bundleId,
      }, 'cache');
    }
    return response.json();
  }

  async removeBundle(bundleId: string): Promise<void> {
    const cache = await this.cache();
    const prefix = this.absolute(`/__offline__/bundles/${safeBundleId(bundleId)}/`);
    const keys = await cache.keys();
    for (const request of keys) {
      const url = typeof request === 'string' ? request : request.url;
      if (typeof url === 'string' && url.startsWith(prefix)) {
        await cache.delete(request);
      }
    }
  }

  async listBundles(): Promise<string[]> {
    const cache = await this.cache();
    const prefix = this.absolute('/__offline__/bundles/');
    const keys = await cache.keys();
    const bundleIds = new Set<string>();
    for (const request of keys) {
      const url = typeof request === 'string' ? request : request.url;
      if (typeof url === 'string' && url.startsWith(prefix)) {
        const remainder = url.slice(prefix.length);
        const bundleId = remainder.split('/')[0];
        if (bundleId) bundleIds.add(bundleId);
      }
    }
    return Array.from(bundleIds).sort();
  }
}

export interface MemoryChunkStorageOptions {
  kind?: OfflineStorageKind;
  maxBytes?: number;
  persistent?: boolean;
  diagnostics?: OfflineDiagnostics;
}

export class MemoryChunkStorage implements OfflineChunkStorage {
  kind: OfflineStorageKind;
  maxBytes: number;
  persistent: boolean;
  usage: number;
  failWriteError: Error | null;
  private chunks: Map<string, Uint8Array>;
  private bundleIndexes: Map<string, OfflineBundleManifest>;

  constructor(options: MemoryChunkStorageOptions = {}) {
    this.kind = options.kind ?? 'memory';
    this.maxBytes = options.maxBytes ?? Number.MAX_SAFE_INTEGER;
    this.persistent = options.persistent ?? false;
    this.usage = 0;
    this.failWriteError = null;
    this.chunks = new Map();
    this.bundleIndexes = new Map();
  }

  private key(bundleId: string, index: number): string {
    return `${safeBundleId(bundleId)}:${String(index).padStart(6, '0')}`;
  }

  async probe(): Promise<OfflineStorageCapability> {
    return {
      kind: this.kind,
      available: true,
      persistent: this.persistent,
      atomic: true,
      usage: this.usage,
      quota: this.maxBytes === Number.MAX_SAFE_INTEGER ? null : this.maxBytes,
    };
  }

  async readChunk(bundleId: string, index: number): Promise<Uint8Array> {
    const bytes = this.chunks.get(this.key(bundleId, index));
    if (!bytes) {
      const error = new Error(`memory chunk ${index} not found for ${bundleId}`);
      error.name = 'NotFoundError';
      throw error;
    }
    return bytes.slice();
  }

  async writeChunk(bundleId: string, index: number, bytes: Uint8Array): Promise<void> {
    if (this.failWriteError) {
      throw this.failWriteError;
    }
    const key = this.key(bundleId, index);
    const previous = this.chunks.get(key);
    const nextUsage = this.usage - (previous?.length ?? 0) + bytes.length;
    if (nextUsage > this.maxBytes) {
      throw makeQuotaError(`memory storage quota exceeded (${nextUsage} > ${this.maxBytes})`);
    }
    this.chunks.set(key, bytes.slice());
    this.usage = nextUsage;
  }

  async hasChunk(bundleId: string, index: number): Promise<boolean> {
    return this.chunks.has(this.key(bundleId, index));
  }

  async removeChunk(bundleId: string, index: number): Promise<void> {
    const key = this.key(bundleId, index);
    const existing = this.chunks.get(key);
    if (existing) {
      this.usage -= existing.length;
      this.chunks.delete(key);
    }
  }

  async cleanupStaging(): Promise<void> {
    // Memory writes are atomic.
  }

  async writeBundleIndex(bundleId: string, manifest: OfflineBundleManifest): Promise<void> {
    this.bundleIndexes.set(safeBundleId(bundleId), structuredCloneSafe(manifest));
  }

  async readBundleIndex(bundleId: string): Promise<unknown> {
    const manifest = this.bundleIndexes.get(safeBundleId(bundleId));
    if (!manifest) {
      throw new OfflineInstallerError('bundle-index-missing', `memory bundle index missing for ${bundleId}`, {
        bundleId,
      }, 'memory');
    }
    return structuredCloneSafe(manifest);
  }

  async removeBundle(bundleId: string): Promise<void> {
    const safeId = safeBundleId(bundleId);
    const prefix = `${safeId}:`;
    for (const [key, bytes] of Array.from(this.chunks.entries())) {
      if (key.startsWith(prefix)) {
        this.usage -= bytes.length;
        this.chunks.delete(key);
      }
    }
    this.bundleIndexes.delete(safeId);
  }

  async listBundles(): Promise<string[]> {
    return Array.from(this.bundleIndexes.keys()).sort();
  }

  snapshot(): Uint8Array[] {
    return Array.from(this.chunks.values()).map((bytes) => bytes.slice());
  }
}

export async function getStorageEstimate(): Promise<OfflineStorageEstimate> {
  try {
    const storage = (globalThis as any).navigator?.storage;
    if (!storage || typeof storage.estimate !== 'function') {
      return {};
    }
    const estimate = await storage.estimate();
    return {
      usage: typeof estimate?.usage === 'number' ? estimate.usage : null,
      quota: typeof estimate?.quota === 'number' ? estimate.quota : null,
    };
  } catch {
    return {};
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    const storage = (globalThis as any).navigator?.storage;
    if (!storage || typeof storage.persist !== 'function') {
      return false;
    }
    return await storage.persist();
  } catch {
    return false;
  }
}

export async function isPersistentStorage(): Promise<boolean> {
  try {
    const storage = (globalThis as any).navigator?.storage;
    if (!storage || typeof storage.persisted !== 'function') {
      return false;
    }
    return await storage.persisted();
  } catch {
    return false;
  }
}

export interface ProbeStorageOptions {
  estimate?: () => Promise<OfflineStorageEstimate> | OfflineStorageEstimate;
  persistent?: boolean;
  diagnostics?: OfflineDiagnostics;
}

export async function probeOfflineStorage(
  storage: OfflineChunkStorage,
  options: ProbeStorageOptions = {},
): Promise<OfflineStorageCapability> {
  let capability: OfflineStorageCapability;
  try {
    capability = await storage.probe();
  } catch (error) {
    return {
      kind: storage.kind,
      available: false,
      persistent: false,
      code: isQuotaExceededError(error) ? 'quota-exceeded' : 'storage-probe-failed',
      reason: error instanceof Error ? error.message : String(error),
      details: errorDetails(error),
    };
  }
  const fallbackEstimate = await (typeof options.estimate === 'function' ? options.estimate() : options.estimate) ?? await getStorageEstimate();
  const estimate = fallbackEstimate as OfflineStorageEstimate;
  const usage = typeof estimate?.usage === 'number' ? estimate.usage : capability.usage ?? null;
  const quota = typeof estimate?.quota === 'number' ? estimate.quota : capability.quota ?? null;
  const freeBytes = typeof quota === 'number' && typeof usage === 'number' ? Math.max(0, quota - usage) : null;
  const persistent = options.persistent !== undefined
    ? options.persistent
    : capability.kind === 'directory'
      ? true
      : capability.persistent;
  return {
    ...capability,
    usage,
    quota,
    freeBytes,
    persistent,
  };
}

export interface OfflineStorageSelectionOptions {
  manifest: OfflineBundleManifest | { totalBytes: number };
  prefer?: 'opfs' | 'directory';
  directoryHandle?: any;
  requestPersist?: boolean;
  persist?: () => Promise<boolean>;
  estimate?: () => Promise<OfflineStorageEstimate> | OfflineStorageEstimate;
  smallFallbackMaxBytes?: number;
  allowSessionFallback?: boolean;
  createOpfsStorage?: () => OfflineChunkStorage | null;
  createDirectoryStorage?: () => Promise<OfflineChunkStorage | null> | OfflineChunkStorage | null;
  createIndexedDbStorage?: () => OfflineChunkStorage | null;
  createCacheStorage?: () => OfflineChunkStorage | null;
  createMemoryStorage?: () => OfflineChunkStorage;
  diagnostics?: OfflineDiagnostics;
}

export interface OfflineStorageSelection {
  storage: OfflineChunkStorage;
  capability: OfflineStorageCapability;
  attempts: OfflineStorageCapability[];
  persistent: boolean;
  estimate: OfflineStorageEstimate;
  sessionOnly: boolean;
}

function defaultOpfsStorage(diagnostics: OfflineDiagnostics): OfflineChunkStorage | null {
  const navigatorObject = (globalThis as any).navigator;
  if (!navigatorObject?.storage || typeof navigatorObject.storage.getDirectory !== 'function') {
    return null;
  }
  return new OpfsChunkStorage({ diagnostics });
}

export async function selectOfflineStorage(options: OfflineStorageSelectionOptions): Promise<OfflineStorageSelection> {
  const diagnostics = options.diagnostics ?? new OfflineDiagnostics();
  const totalBytes = Number((options.manifest as any)?.totalBytes);
  if (!Number.isSafeInteger(totalBytes) || totalBytes < 0) {
    throw new OfflineInstallerError('manifest-invalid', 'storage selection requires a valid totalBytes value', {
      totalBytes,
    }, 'storage-select');
  }
  const estimate = await (typeof options.estimate === 'function' ? options.estimate() : options.estimate) ?? await getStorageEstimate();
  let persistent = false;
  if (options.requestPersist) {
    persistent = await (options.persist ?? requestPersistentStorage)();
    diagnostics.info('storage-select', 'persistent storage request completed', { persistent });
  } else {
    persistent = await isPersistentStorage();
  }
  const attempts: OfflineStorageCapability[] = [];
  const smallFallbackMaxBytes = options.smallFallbackMaxBytes ?? 64 * 1024 * 1024;
  const tryCandidate = async (
    label: string,
    factory: (() => Promise<OfflineChunkStorage | null> | OfflineChunkStorage | null) | undefined,
    isSmallFallback = false,
  ): Promise<OfflineStorageSelection | null> => {
    if (!factory) {
      return null;
    }
    let storage: OfflineChunkStorage | null;
    try {
      storage = await factory();
    } catch (error) {
      const failed: OfflineStorageCapability = {
        kind: label === 'directory' ? 'directory' : label === 'opfs' ? 'opfs' : label === 'indexeddb' ? 'indexeddb' : label === 'cache' ? 'cache' : 'memory',
        available: false,
        persistent: false,
        code: 'storage-create-failed',
        reason: error instanceof Error ? error.message : String(error),
        details: errorDetails(error),
      };
      attempts.push(failed);
      diagnostics.warn('storage-select', `${label} storage factory failed`, { error: errorDetails(error) });
      return null;
    }
    if (!storage) {
      return null;
    }
    let capability = await probeOfflineStorage(storage, {
      estimate: async () => estimate,
      persistent: storage.kind === 'directory' ? true : persistent,
      diagnostics,
    });
    if (capability.available && storage.kind !== 'directory') {
      if (typeof capability.quota === 'number' && typeof capability.freeBytes === 'number' && capability.freeBytes < totalBytes) {
        capability = {
          ...capability,
          available: false,
          code: 'quota-insufficient',
          reason: `origin quota has ${capability.freeBytes} free bytes but bundle needs ${totalBytes}`,
          details: {
            requiredBytes: totalBytes,
            freeBytes: capability.freeBytes,
            quota: capability.quota,
            usage: capability.usage,
          },
        };
      }
    }
    attempts.push(capability);
    if (!capability.available) {
      diagnostics.warn('storage-select', `${label} storage is unavailable`, { capability });
      return null;
    }
    const sessionOnly = storage.kind === 'memory';
    if (sessionOnly) {
      diagnostics.warn('storage-select', 'using session-only memory storage; installed data will not survive reload', {
        totalBytes,
      }, 'session-only');
    }
    diagnostics.info('storage-select', `selected ${label} storage`, {
      kind: storage.kind,
      totalBytes,
      persistent: capability.persistent,
      usage: capability.usage,
      quota: capability.quota,
      freeBytes: capability.freeBytes,
    });
    return {
      storage,
      capability,
      attempts,
      persistent: capability.persistent,
      estimate,
      sessionOnly,
    };
  };

  const opfsFactory = options.createOpfsStorage ?? (() => defaultOpfsStorage(diagnostics));
  const directoryFactory = options.createDirectoryStorage
    ?? (options.directoryHandle ? () => new DirectoryChunkStorage({ directoryHandle: options.directoryHandle, diagnostics }) : undefined);
  const ordered: Array<{ label: string; factory?: () => Promise<OfflineChunkStorage | null> | OfflineChunkStorage | null }> = [];
  if (options.prefer === 'directory') {
    ordered.push({ label: 'directory', factory: directoryFactory });
    ordered.push({ label: 'opfs', factory: opfsFactory });
  } else {
    ordered.push({ label: 'opfs', factory: opfsFactory });
    ordered.push({ label: 'directory', factory: directoryFactory });
  }
  for (const candidate of ordered) {
    const selected = await tryCandidate(candidate.label, candidate.factory, false);
    if (selected) return selected;
  }
  if (totalBytes <= smallFallbackMaxBytes) {
    const indexedDbFactory = options.createIndexedDbStorage
      ?? (() => (globalThis as any).indexedDB ? new IndexedDbChunkStorage({ maxBundleBytes: smallFallbackMaxBytes }) : null);
    const cacheFactory = options.createCacheStorage
      ?? (() => (globalThis as any).caches ? new CacheChunkStorage() : null);
    const memoryFactory = options.createMemoryStorage
      ?? (() => new MemoryChunkStorage({ maxBytes: smallFallbackMaxBytes, persistent: false }));
    const smallCandidates: Array<{ label: string; factory: () => Promise<OfflineChunkStorage | null> | OfflineChunkStorage | null }> = [
      { label: 'indexeddb', factory: indexedDbFactory },
      { label: 'cache', factory: cacheFactory },
    ];
    if (options.allowSessionFallback !== false) {
      smallCandidates.push({ label: 'memory', factory: memoryFactory });
    }
    for (const candidate of smallCandidates) {
      const selected = await tryCandidate(candidate.label, candidate.factory, true);
      if (selected) {
        return selected;
      }
    }
  }
  throw new OfflineInstallerError('storage-unavailable', 'no offline storage backend can hold this bundle', {
    totalBytes,
    smallFallbackMaxBytes,
    estimate,
    attempts,
  }, 'storage-select');
}

export const OFFLINE_INSTALL_SCHEMA = 'mbaacc-offline-install-v1';

export interface OfflineInstallChunkState {
  sha256: string;
  size: number;
  completedAt: string;
}

export interface OfflineInstallState {
  schema: string;
  bundleId: string;
  status: 'in-progress' | 'complete' | 'interrupted' | 'error' | 'quota-exceeded';
  completed: Record<string, OfflineInstallChunkState>;
  totalBytes: number;
  storageKind: OfflineStorageKind;
  persistent: boolean;
  active: boolean;
  updatedAt: string;
  error?: Record<string, unknown>;
}

export interface OfflineInstallProgress {
  phase: 'preparing' | 'checking' | 'downloading' | 'writing' | 'complete' | 'error' | 'interrupted';
  bundleId: string;
  totalChunks: number;
  completedChunks: number;
  skippedChunks: number;
  downloadedChunks: number;
  totalBytes: number;
  completedBytes: number;
  downloadedBytes: number;
  concurrency: number;
  storageKind: OfflineStorageKind;
  persistent: boolean;
  usage?: number | null;
  quota?: number | null;
  currentChunk?: number;
  attempt?: number;
  message?: string;
  timestamp: string;
}

export interface OfflineChunkReaderContext {
  bundleId: string;
  baseUrl: string;
  signal: AbortSignal;
  attempt: number;
  diagnostics: OfflineDiagnostics;
}

export interface OfflineInstallOptions {
  manifest: OfflineBundleManifest | string | object;
  storage: OfflineChunkStorage;
  metadataStore?: OfflineMetadataStore;
  fetch?: FetchLike;
  chunkReader?: (chunk: OfflineBundleChunk, context: OfflineChunkReaderContext) => Promise<Uint8Array>;
  baseUrl?: string | URL;
  expectedBundleId?: string;
  concurrency?: number;
  retries?: number;
  retryDelayMs?: number;
  maxChunkBytes?: number;
  requestPersist?: boolean;
  persist?: () => Promise<boolean>;
  estimate?: () => Promise<OfflineStorageEstimate> | OfflineStorageEstimate;
  locks?: any;
  signal?: AbortSignal;
  onProgress?: (progress: OfflineInstallProgress) => void;
  verifyExistingChunks?: boolean;
  verifyAfterWrite?: boolean;
  hashBytes?: (bytes: Uint8Array) => Promise<string>;
  keepOldBundles?: boolean;
  forceChunks?: Iterable<number>;
  diagnostics?: OfflineDiagnostics;
}

export interface OfflineInstallResult {
  manifest: OfflineBundleManifest;
  storageKind: OfflineStorageKind;
  totalChunks: number;
  completedChunks: number;
  downloadedChunks: number;
  skippedChunks: number;
  totalBytes: number;
  downloadedBytes: number;
  resumed: boolean;
  persistent: boolean;
  usage?: number | null;
  quota?: number | null;
  elapsedMs: number;
  state: OfflineInstallState;
  warnings: string[];
}

export function installStateKey(bundleId: string): string {
  return `install:${safeBundleId(bundleId)}`;
}

function abortError(details: Record<string, unknown> = {}): OfflineInstallerError {
  return new OfflineInstallerError('aborted', 'offline bundle operation was aborted', details, 'offline-installer');
}

function abortableDelay(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (milliseconds <= 0) {
    return signal.aborted ? Promise.reject(abortError()) : Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, milliseconds);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function makeInstallState(
  manifest: OfflineBundleManifest,
  storage: OfflineChunkStorage,
  persistent: boolean,
): OfflineInstallState {
  return {
    schema: OFFLINE_INSTALL_SCHEMA,
    bundleId: manifest.bundleId,
    status: 'in-progress',
    completed: {},
    totalBytes: manifest.totalBytes,
    storageKind: storage.kind,
    persistent,
    active: false,
    updatedAt: new Date().toISOString(),
  };
}

async function readInstallState(metadataStore: OfflineMetadataStore, bundleId: string): Promise<OfflineInstallState | null> {
  try {
    const raw = await metadataStore.get(installStateKey(bundleId));
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    const candidate = raw as Partial<OfflineInstallState>;
    if (candidate.schema !== OFFLINE_INSTALL_SCHEMA || candidate.bundleId !== bundleId || !candidate.completed || typeof candidate.completed !== 'object') {
      return null;
    }
    return candidate as OfflineInstallState;
  } catch {
    return null;
  }
}

function emitProgress(
  callback: ((progress: OfflineInstallProgress) => void) | undefined,
  diagnostics: OfflineDiagnostics,
  progress: Omit<OfflineInstallProgress, 'timestamp'>,
): void {
  if (!callback) {
    return;
  }
  try {
    callback({ ...progress, timestamp: new Date().toISOString() });
  } catch (error) {
    diagnostics.warn('progress', 'installer progress callback threw', { error: errorDetails(error) });
  }
}

function responseContentLength(response: any): number | null {
  try {
    const value = response?.headers?.get?.('content-length') ?? response?.headers?.get?.('Content-Length');
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

async function obtainChunkBytes(
  chunk: OfflineBundleChunk,
  manifest: OfflineBundleManifest,
  options: OfflineInstallOptions,
  context: {
    fetchImpl: FetchLike | null;
    baseUrl: string;
    signal: AbortSignal;
    hashBytes: (bytes: Uint8Array) => Promise<string>;
    maxChunkBytes: number;
    maxAttempts: number;
    retryDelayMs: number;
    diagnostics: OfflineDiagnostics;
  },
): Promise<Uint8Array> {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= context.maxAttempts; attempt += 1) {
    if (context.signal.aborted) {
      throw abortError({ chunkIndex: chunk.index });
    }
    try {
      let bytes: Uint8Array;
      if (options.chunkReader) {
        bytes = await options.chunkReader(chunk, {
          bundleId: manifest.bundleId,
          baseUrl: context.baseUrl,
          signal: context.signal,
          attempt,
          diagnostics: context.diagnostics,
        });
        if (!(bytes instanceof Uint8Array)) {
          bytes = asUint8Array(bytes);
        }
      } else {
        if (!context.fetchImpl) {
          throw new OfflineInstallerError('fetch-unavailable', 'no fetch implementation or chunkReader was provided', {
            chunkIndex: chunk.index,
          }, 'chunk-download');
        }
        const chunkUrl = new URL(chunk.path, context.baseUrl).href;
        let response: any;
        try {
          response = await context.fetchImpl(chunkUrl, { signal: context.signal });
        } catch (error) {
          throw new OfflineInstallerError('chunk-download-failed', `fetch failed for chunk ${chunk.index}: ${error instanceof Error ? error.message : String(error)}`, {
            chunkIndex: chunk.index,
            url: chunkUrl,
            attempt,
          }, 'chunk-download', error);
        }
        const status = Number(response?.status ?? 0);
        if (status < 200 || status >= 300) {
          throw new OfflineInstallerError('http-status', `HTTP ${status} while downloading chunk ${chunk.index}`, {
            chunkIndex: chunk.index,
            url: chunkUrl,
            status,
            attempt,
            retryable: status === 408 || status === 429 || status >= 500,
          }, 'chunk-download');
        }
        const contentLength = responseContentLength(response);
        if (contentLength !== null && contentLength > context.maxChunkBytes) {
          throw new OfflineInstallerError('chunk-too-large', `chunk ${chunk.index} response is larger than the maximum download size`, {
            chunkIndex: chunk.index,
            url: chunkUrl,
            contentLength,
            maxChunkBytes: context.maxChunkBytes,
          }, 'chunk-download');
        }
        bytes = new Uint8Array(await response.arrayBuffer());
      }
      context.diagnostics.assert(
        bytes instanceof Uint8Array,
        'chunk-bytes-invalid',
        `chunk ${chunk.index} did not resolve to a Uint8Array`,
        {
          bundleId: manifest.bundleId,
          chunkIndex: chunk.index,
          actualType: typeof bytes,
          attempt,
        },
        'chunk-download',
      );
      if (bytes.length > context.maxChunkBytes) {
        throw new OfflineInstallerError('chunk-too-large', `chunk ${chunk.index} exceeds the maximum download size`, {
          chunkIndex: chunk.index,
          size: bytes.length,
          maxChunkBytes: context.maxChunkBytes,
        }, 'chunk-download');
      }
      if (bytes.length !== chunk.size) {
        throw new OfflineInstallerError('chunk-size-mismatch', `chunk ${chunk.index} returned ${bytes.length} bytes; expected ${chunk.size}`, {
          chunkIndex: chunk.index,
          expected: chunk.size,
          actual: bytes.length,
          attempt,
        }, 'chunk-download');
      }
      context.diagnostics.assertEqual(
        bytes.length,
        chunk.size,
        'chunk-size-invariant',
        `chunk ${chunk.index} size changed after validation`,
        { bundleId: manifest.bundleId, chunkIndex: chunk.index, attempt },
        'chunk-download',
      );
      const actualHash = (await context.hashBytes(bytes)).toLowerCase();
      if (actualHash !== chunk.sha256) {
        throw new OfflineInstallerError('chunk-hash-mismatch', `chunk ${chunk.index} failed SHA-256 verification`, {
          chunkIndex: chunk.index,
          path: chunk.path,
          expected: chunk.sha256,
          actual: actualHash,
          attempt,
        }, 'chunk-download');
      }
      context.diagnostics.assertEqual(
        actualHash,
        chunk.sha256,
        'chunk-hash-invariant',
        `chunk ${chunk.index} hash changed after verification`,
        { bundleId: manifest.bundleId, chunkIndex: chunk.index, attempt },
        'chunk-download',
      );
      return bytes;
    } catch (error) {
      lastError = error;
      const candidate = error as any;
      const retryableStatus = candidate?.code === 'http-status' && (candidate?.details?.status === 408 || candidate?.details?.status === 429 || candidate?.details?.status >= 500);
      const nonRetryable = error instanceof OfflineError && (
        error.code === 'aborted' || error.code === 'chunk-too-large' ||
        (error.code === 'http-status' && !retryableStatus && candidate?.details?.status >= 400 && candidate?.details?.status < 500)
      );
      if (nonRetryable || attempt >= context.maxAttempts) {
        break;
      }
      const delayMs = context.retryDelayMs * Math.pow(2, attempt - 1);
      context.diagnostics.warn('chunk-download', `chunk ${chunk.index} attempt ${attempt} failed; retrying`, {
        chunkIndex: chunk.index,
        path: chunk.path,
        attempt,
        nextAttempt: attempt + 1,
        delayMs,
        error: errorDetails(error),
      });
      await abortableDelay(delayMs, context.signal);
    }
  }
  const described = errorDetails(lastError);
  if (lastError instanceof OfflineError && lastError.code === 'aborted') {
    throw lastError;
  }
  throw new OfflineInstallerError('chunk-download-failed', `failed to download chunk ${chunk.index}: ${described.message}`, {
    chunkIndex: chunk.index,
    path: chunk.path,
    offset: chunk.offset,
    size: chunk.size,
    expectedSha256: chunk.sha256,
    lastError: described,
  }, 'chunk-download', lastError);
}

async function runWithInstallLock<T>(locks: any, bundleId: string, task: () => Promise<T>): Promise<T> {
  const lockManager = locks ?? (globalThis as any).navigator?.locks;
  if (!lockManager || typeof lockManager.request !== 'function') {
    return task();
  }
  const lockName = `mbaacc-offline-install:${bundleId}`;
  try {
    return await lockManager.request(lockName, { mode: 'exclusive' }, task);
  } catch (error) {
    if (error instanceof OfflineError) {
      throw error;
    }
    throw new OfflineInstallerError('install-lock-failed', `failed to acquire installer lock ${lockName}: ${error instanceof Error ? error.message : String(error)}`, {
      lockName,
    }, 'install-lock', error);
  }
}

export async function installOfflineBundle(options: OfflineInstallOptions): Promise<OfflineInstallResult> {
  const started = Date.now();
  const diagnostics = options.diagnostics ?? new OfflineDiagnostics();
  const manifest = parseOfflineBundleManifest(options.manifest as string | object);
  const manifestChunkBytes = manifest.chunks.reduce((total, chunk) => total + chunk.size, 0);
  diagnostics.assertEqual(
    manifestChunkBytes,
    manifest.totalBytes,
    'manifest-byte-total-mismatch',
    'bundle manifest chunk sizes do not sum to totalBytes',
    {
      bundleId: manifest.bundleId,
      chunkCount: manifest.chunks.length,
      chunkBytes: manifestChunkBytes,
      totalBytes: manifest.totalBytes,
    },
    'install-start',
  );
  diagnostics.assert(
    manifest.chunks.every((chunk, index) => (
      chunk.index === index &&
      (index === 0 ? chunk.offset === 0 : chunk.offset === manifest.chunks[index - 1]!.offset + manifest.chunks[index - 1]!.size)
    )),
    'manifest-chunk-table-invalid',
    'bundle manifest chunk table is not contiguous or ordered',
    { bundleId: manifest.bundleId, chunkCount: manifest.chunks.length },
    'install-start',
  );
  if (options.expectedBundleId && manifest.bundleId !== options.expectedBundleId) {
    throw new OfflineInstallerError('bundle-id-mismatch', 'downloaded bundle does not match the pinned bundle id', {
      expected: options.expectedBundleId,
      actual: manifest.bundleId,
    }, 'install-start');
  }
  const maxChunkBytes = options.maxChunkBytes ?? OFFLINE_DEFAULT_CHUNK_SIZE;
  if (manifest.chunkSize > maxChunkBytes) {
    throw new OfflineInstallerError('chunk-too-large', 'bundle chunkSize exceeds the configured download cap', {
      chunkSize: manifest.chunkSize,
      maxChunkBytes,
      bundleId: manifest.bundleId,
    }, 'install-start');
  }
  const oversized = manifest.chunks.find((chunk) => chunk.size > maxChunkBytes);
  if (oversized) {
    throw new OfflineInstallerError('chunk-too-large', 'bundle contains a chunk larger than the configured download cap', {
      chunkIndex: oversized.index,
      size: oversized.size,
      maxChunkBytes,
    }, 'install-start');
  }
  const metadataStore = options.metadataStore ?? new MemoryMetadataStore();
  const baseUrlValue = options.baseUrl ?? (globalThis as any).location?.href ?? 'https://offline.invalid/';
  const baseUrl = typeof baseUrlValue === 'string' ? baseUrlValue : baseUrlValue.toString();
  const fetchImpl = options.chunkReader ? null : (options.fetch ?? (globalThis as any).fetch);
  if (!options.chunkReader && typeof fetchImpl !== 'function') {
    throw new OfflineInstallerError('fetch-unavailable', 'no fetch implementation is available for bundle installation', {
      bundleId: manifest.bundleId,
    }, 'install-start');
  }
  const concurrency = Math.max(1, Math.min(4, Math.floor(options.concurrency ?? 2)));
  const maxAttempts = Math.max(1, 1 + Math.floor(options.retries ?? 2));
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? 500);
  const hashBytes = options.hashBytes ?? sha256HexBytes;
  const warnings: string[] = [];
  diagnostics.info('install-start', 'starting offline bundle installation', {
    bundleId: manifest.bundleId,
    version: manifest.version,
    chunks: manifest.chunks.length,
    totalBytes: manifest.totalBytes,
    storageKind: options.storage.kind,
    concurrency,
    maxChunkBytes,
  });

  const run = async (): Promise<OfflineInstallResult> => {
    let persistent = false;
    if (options.requestPersist !== false) {
      try {
        persistent = await (options.persist ?? requestPersistentStorage)();
      } catch (error) {
        diagnostics.warn('install-start', 'persistent storage request failed', { error: errorDetails(error) });
      }
    }
    const estimate = await (typeof options.estimate === 'function' ? options.estimate() : options.estimate) ?? await getStorageEstimate();
    if (options.storage.cleanupStaging) {
      await options.storage.cleanupStaging(manifest.bundleId);
    }
    const previousState = await readInstallState(metadataStore, manifest.bundleId);
    const state: OfflineInstallState = previousState ?? makeInstallState(manifest, options.storage, persistent);
    state.schema = OFFLINE_INSTALL_SCHEMA;
    state.status = 'in-progress';
    state.storageKind = options.storage.kind;
    state.persistent = state.persistent || persistent;
    state.totalBytes = manifest.totalBytes;
    delete state.error;
    if (!state.completed || typeof state.completed !== 'object') {
      state.completed = {};
    }
    const forceChunks = new Set<number>(options.forceChunks ?? []);
    const skippedIndexes = new Set<number>();
    const pending: OfflineBundleChunk[] = [];

    emitProgress(options.onProgress, diagnostics, {
      phase: 'checking',
      bundleId: manifest.bundleId,
      totalChunks: manifest.chunks.length,
      completedChunks: 0,
      skippedChunks: 0,
      downloadedChunks: 0,
      totalBytes: manifest.totalBytes,
      completedBytes: 0,
      downloadedBytes: 0,
      concurrency,
      storageKind: options.storage.kind,
      persistent: state.persistent,
      usage: estimate.usage ?? null,
      quota: estimate.quota ?? null,
      message: 'Checking existing installed chunks',
    });

    for (const chunk of manifest.chunks) {
      const key = String(chunk.index);
      const prior = state.completed[key];
      if (forceChunks.has(chunk.index)) {
        pending.push(chunk);
        continue;
      }
      let trusted = Boolean(
        prior && prior.sha256 === chunk.sha256 && prior.size === chunk.size && await options.storage.hasChunk(manifest.bundleId, chunk.index),
      );
      if (trusted && options.verifyExistingChunks) {
        try {
          const bytes = await options.storage.readChunk(manifest.bundleId, chunk.index);
          const actual = (await hashBytes(bytes)).toLowerCase();
          if (bytes.length !== chunk.size || actual !== chunk.sha256) {
            trusted = false;
            delete state.completed[key];
            if (options.storage.removeChunk) {
              await options.storage.removeChunk(manifest.bundleId, chunk.index);
            }
            diagnostics.warn('install-check', `existing chunk ${chunk.index} failed deep verification`, {
              bundleId: manifest.bundleId,
              chunkIndex: chunk.index,
              expected: chunk.sha256,
              actual,
            });
          }
        } catch (error) {
          trusted = false;
          delete state.completed[key];
          diagnostics.warn('install-check', `existing chunk ${chunk.index} could not be verified`, {
            bundleId: manifest.bundleId,
            chunkIndex: chunk.index,
            error: errorDetails(error),
          });
        }
      }
      if (!trusted) {
        const exists = await options.storage.hasChunk(manifest.bundleId, chunk.index);
        if (exists) {
          try {
            const bytes = await options.storage.readChunk(manifest.bundleId, chunk.index);
            const actual = (await hashBytes(bytes)).toLowerCase();
            if (bytes.length === chunk.size && actual === chunk.sha256) {
              state.completed[key] = {
                sha256: chunk.sha256,
                size: chunk.size,
                completedAt: new Date().toISOString(),
              };
              trusted = true;
              diagnostics.info('install-check', `recovered completed chunk ${chunk.index} from storage`, {
                bundleId: manifest.bundleId,
                chunkIndex: chunk.index,
              });
            } else if (options.storage.removeChunk) {
              await options.storage.removeChunk(manifest.bundleId, chunk.index);
            }
          } catch {
            if (options.storage.removeChunk) {
              await options.storage.removeChunk(manifest.bundleId, chunk.index);
            }
          }
        }
      }
      if (trusted) {
        skippedIndexes.add(chunk.index);
      } else {
        delete state.completed[key];
        pending.push(chunk);
      }
    }

    const skippedBytes = manifest.chunks.reduce(
      (total, chunk) => total + (skippedIndexes.has(chunk.index) ? chunk.size : 0),
      0,
    );
    const pendingBytes = pending.reduce((total, chunk) => total + chunk.size, 0);
    diagnostics.assertEqual(
      pending.length + skippedIndexes.size,
      manifest.chunks.length,
      'pending-chunk-count-mismatch',
      'pending and skipped chunk sets do not cover the manifest',
      {
        bundleId: manifest.bundleId,
        pending: pending.length,
        skipped: skippedIndexes.size,
        totalChunks: manifest.chunks.length,
      },
      'install-check',
    );
    diagnostics.assertEqual(
      pendingBytes + skippedBytes,
      manifest.totalBytes,
      'pending-byte-total-mismatch',
      'pending and skipped chunk bytes do not cover totalBytes',
      {
        bundleId: manifest.bundleId,
        pendingBytes,
        skippedBytes,
        totalBytes: manifest.totalBytes,
      },
      'install-check',
    );
    const freeBytes = typeof estimate.quota === 'number' && typeof estimate.usage === 'number'
      ? Math.max(0, estimate.quota - estimate.usage)
      : null;
    if (freeBytes !== null && freeBytes < pendingBytes) {
      throw new OfflineInstallerError('quota-insufficient', 'not enough storage quota for the remaining bundle chunks', {
        requiredBytes: pendingBytes,
        freeBytes,
        quota: estimate.quota,
        usage: estimate.usage,
        bundleId: manifest.bundleId,
      }, 'install-quota');
    }

    let metadataChain: Promise<void> = Promise.resolve();
    const persistState = (): Promise<void> => {
      state.updatedAt = new Date().toISOString();
      const snapshot = structuredCloneSafe(state);
      metadataChain = metadataChain.then(() => metadataStore.set(installStateKey(manifest.bundleId), snapshot));
      return metadataChain;
    };
    await persistState();

    let downloadedChunks = 0;
    let downloadedBytes = 0;
    let completedBytes = 0;
    for (const chunk of manifest.chunks) {
      if (skippedIndexes.has(chunk.index)) {
        completedBytes += chunk.size;
      }
    }
    const internalController = new AbortController();
    const externalSignal = options.signal;
    const abortFromExternal = () => internalController.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        internalController.abort();
      } else {
        externalSignal.addEventListener('abort', abortFromExternal, { once: true });
      }
    }
    let failure: unknown = null;
    let nextPendingIndex = 0;
    const totalCompletedAtStart = skippedIndexes.size;
    const makeProgress = (
      phase: OfflineInstallProgress['phase'],
      extra: Partial<OfflineInstallProgress> = {},
    ): Omit<OfflineInstallProgress, 'timestamp'> => ({
      phase,
      bundleId: manifest.bundleId,
      totalChunks: manifest.chunks.length,
      completedChunks: totalCompletedAtStart + downloadedChunks,
      skippedChunks: skippedIndexes.size,
      downloadedChunks,
      totalBytes: manifest.totalBytes,
      completedBytes,
      downloadedBytes,
      concurrency,
      storageKind: options.storage.kind,
      persistent: state.persistent,
      usage: estimate.usage ?? null,
      quota: estimate.quota ?? null,
      ...extra,
    });

    emitProgress(options.onProgress, diagnostics, makeProgress('downloading', {
      message: pending.length === 0 ? 'All chunks already installed' : `Downloading ${pending.length} chunks`,
    }));

    const worker = async (): Promise<void> => {
      while (!failure && !internalController.signal.aborted) {
        const pendingOffset = nextPendingIndex;
        nextPendingIndex += 1;
        if (pendingOffset >= pending.length) {
          return;
        }
        const chunk = pending[pendingOffset]!;
        try {
          emitProgress(options.onProgress, diagnostics, makeProgress('downloading', {
            currentChunk: chunk.index,
            message: `Downloading chunk ${chunk.index + 1}/${manifest.chunks.length}`,
          }));
          const bytes = await obtainChunkBytes(chunk, manifest, options, {
            fetchImpl: fetchImpl as FetchLike | null,
            baseUrl,
            signal: internalController.signal,
            hashBytes,
            maxChunkBytes,
            maxAttempts,
            retryDelayMs,
            diagnostics,
          });
          emitProgress(options.onProgress, diagnostics, makeProgress('writing', {
            currentChunk: chunk.index,
            message: `Writing chunk ${chunk.index + 1}/${manifest.chunks.length}`,
          }));
          try {
            await options.storage.writeChunk(manifest.bundleId, chunk.index, bytes);
          } catch (error) {
            if (isQuotaExceededError(error) || (error as any)?.code === 'quota-exceeded') {
              throw new OfflineInstallerError('quota-exceeded', `storage quota exceeded while writing chunk ${chunk.index}`, {
                bundleId: manifest.bundleId,
                chunkIndex: chunk.index,
                bytes: bytes.length,
              }, 'chunk-write', error);
            }
            if (error instanceof OfflineError) {
              throw error;
            }
            throw new OfflineInstallerError('storage-write-failed', `failed to write chunk ${chunk.index}: ${error instanceof Error ? error.message : String(error)}`, {
              bundleId: manifest.bundleId,
              chunkIndex: chunk.index,
              bytes: bytes.length,
            }, 'chunk-write', error);
          }
          if (options.verifyAfterWrite) {
            const stored = await options.storage.readChunk(manifest.bundleId, chunk.index);
            const storedHash = (await hashBytes(stored)).toLowerCase();
            if (stored.length !== chunk.size || storedHash !== chunk.sha256) {
              if (options.storage.removeChunk) {
                await options.storage.removeChunk(manifest.bundleId, chunk.index);
              }
              throw new OfflineInstallerError('write-verification-failed', `chunk ${chunk.index} failed verification after write`, {
                bundleId: manifest.bundleId,
                chunkIndex: chunk.index,
                expectedSize: chunk.size,
                actualSize: stored.length,
                expectedSha256: chunk.sha256,
                actualSha256: storedHash,
              }, 'chunk-verify');
            }
          }
          state.completed[String(chunk.index)] = {
            sha256: chunk.sha256,
            size: chunk.size,
            completedAt: new Date().toISOString(),
          };
          downloadedChunks += 1;
          downloadedBytes += chunk.size;
          completedBytes += chunk.size;
          await persistState();
          emitProgress(options.onProgress, diagnostics, makeProgress('downloading', {
            currentChunk: chunk.index,
            message: `Completed chunk ${chunk.index + 1}/${manifest.chunks.length}`,
          }));
          diagnostics.debug('chunk-complete', `chunk ${chunk.index} installed`, {
            bundleId: manifest.bundleId,
            chunkIndex: chunk.index,
            bytes: chunk.size,
            completedChunks: totalCompletedAtStart + downloadedChunks,
            totalChunks: manifest.chunks.length,
          });
        } catch (error) {
          failure = error;
          internalController.abort();
          return;
        }
      }
    };

    try {
      if (pending.length > 0) {
        const workerCount = Math.min(concurrency, pending.length);
        await Promise.all(Array.from({ length: workerCount }, () => worker()));
      }
      if (failure) {
        throw failure;
      }
      if (internalController.signal.aborted) {
        throw abortError({ bundleId: manifest.bundleId });
      }
      diagnostics.assertEqual(
        downloadedChunks + skippedIndexes.size,
        manifest.chunks.length,
        'install-chunk-count-mismatch',
        'installer completed an unexpected number of chunks',
        {
          bundleId: manifest.bundleId,
          downloadedChunks,
          skippedChunks: skippedIndexes.size,
          totalChunks: manifest.chunks.length,
        },
        'install-complete',
      );
      diagnostics.assertEqual(
        completedBytes,
        manifest.totalBytes,
        'install-byte-count-mismatch',
        'installer completed an unexpected byte count',
        {
          bundleId: manifest.bundleId,
          completedBytes,
          totalBytes: manifest.totalBytes,
        },
        'install-complete',
      );
      diagnostics.assertEqual(
        downloadedBytes + skippedBytes,
        manifest.totalBytes,
        'install-download-total-mismatch',
        'downloaded and resumed byte counts do not cover totalBytes',
        {
          bundleId: manifest.bundleId,
          downloadedBytes,
          skippedBytes,
          totalBytes: manifest.totalBytes,
        },
        'install-complete',
      );
      await metadataChain;
      if (options.storage.writeBundleIndex) {
        try {
          await options.storage.writeBundleIndex(manifest.bundleId, manifest);
        } catch (error) {
          throw new OfflineInstallerError('bundle-index-write-failed', `failed to persist bundle index: ${error instanceof Error ? error.message : String(error)}`, {
            bundleId: manifest.bundleId,
          }, 'install-complete', error);
        }
      }
      const previousActive = await metadataStore.get('activeBundleId');
      state.status = 'complete';
      state.active = true;
      state.updatedAt = new Date().toISOString();
      await metadataStore.set(installStateKey(manifest.bundleId), structuredCloneSafe(state));
      await metadataStore.set('activeBundleId', manifest.bundleId);
      diagnostics.assertEqual(
        await metadataStore.get('activeBundleId'),
        manifest.bundleId,
        'active-bundle-persist-mismatch',
        'activeBundleId did not persist the completed bundle id',
        { bundleId: manifest.bundleId },
        'install-complete',
      );
      if (options.keepOldBundles === false && typeof previousActive === 'string' && previousActive !== manifest.bundleId) {
        const previousState = await readInstallState(metadataStore, previousActive);
        if (previousState?.status === 'complete' && options.storage.removeBundle) {
          try {
            await options.storage.removeBundle(previousActive);
            await metadataStore.delete(installStateKey(previousActive));
            diagnostics.info('install-complete', 'removed previous verified bundle', { previousActive });
          } catch (error) {
            warnings.push(`could not remove previous bundle ${previousActive}: ${error instanceof Error ? error.message : String(error)}`);
            diagnostics.warn('install-complete', 'failed to remove previous bundle', {
              previousActive,
              error: errorDetails(error),
            });
          }
        }
      }
      const progress = makeProgress('complete', {
        message: 'Offline bundle installation complete',
        completedChunks: manifest.chunks.length,
        completedBytes: manifest.totalBytes,
      });
      emitProgress(options.onProgress, diagnostics, progress);
      const elapsedMs = Date.now() - started;
      diagnostics.info('install-complete', 'offline bundle installation complete', {
        bundleId: manifest.bundleId,
        storageKind: options.storage.kind,
        downloadedChunks,
        skippedChunks: skippedIndexes.size,
        downloadedBytes,
        elapsedMs,
        persistent: state.persistent,
      });
      return {
        manifest,
        storageKind: options.storage.kind,
        totalChunks: manifest.chunks.length,
        completedChunks: manifest.chunks.length,
        downloadedChunks,
        skippedChunks: skippedIndexes.size,
        totalBytes: manifest.totalBytes,
        downloadedBytes,
        resumed: skippedIndexes.size > 0,
        persistent: state.persistent,
        usage: estimate.usage ?? null,
        quota: estimate.quota ?? null,
        elapsedMs,
        state: structuredCloneSafe(state),
        warnings,
      };
    } catch (error) {
      const aborted = error instanceof OfflineError && error.code === 'aborted';
      state.status = aborted ? 'interrupted' : ((error as any)?.code === 'quota-exceeded' || (error as any)?.code === 'quota-insufficient' ? 'quota-exceeded' : 'error');
      state.error = errorDetails(error);
      try {
        await metadataChain.catch(() => undefined);
        state.updatedAt = new Date().toISOString();
        await metadataStore.set(installStateKey(manifest.bundleId), structuredCloneSafe(state));
      } catch (metadataError) {
        diagnostics.warn('install-error', 'failed to persist installer error state', {
          error: errorDetails(metadataError),
        });
      }
      emitProgress(options.onProgress, diagnostics, makeProgress(aborted ? 'interrupted' : 'error', {
        message: error instanceof Error ? error.message : String(error),
      }));
      diagnostics.error('install-error', error, {
        bundleId: manifest.bundleId,
        storageKind: options.storage.kind,
        downloadedChunks,
        skippedChunks: skippedIndexes.size,
        totalChunks: manifest.chunks.length,
      });
      throw error;
    } finally {
      if (externalSignal) {
        externalSignal.removeEventListener('abort', abortFromExternal);
      }
    }
  };

  return runWithInstallLock(options.locks, manifest.bundleId, run);
}

export interface InspectOfflineInstallOptions {
  verifyHashes?: boolean;
  hashBytes?: (bytes: Uint8Array) => Promise<string>;
  signal?: AbortSignal;
  diagnostics?: OfflineDiagnostics;
}

export interface OfflineInstallInspection {
  bundleId: string;
  ok: boolean;
  status: 'installed' | 'incomplete' | 'corrupt';
  checkedChunks: number;
  missingChunks: number[];
  corruptChunks: number[];
  totalChunks: number;
  totalBytes: number;
  verifiedBytes: number;
}

export async function inspectOfflineInstall(
  manifestInput: OfflineBundleManifest | string | object,
  storage: OfflineChunkStorage,
  options: InspectOfflineInstallOptions = {},
): Promise<OfflineInstallInspection> {
  const manifest = parseOfflineBundleManifest(manifestInput as string | object);
  const diagnostics = options.diagnostics ?? new OfflineDiagnostics();
  const hashBytes = options.hashBytes ?? sha256HexBytes;
  const missingChunks: number[] = [];
  const corruptChunks: number[] = [];
  let presentChunks = 0;
  let verifiedChunkCount = 0;
  let verifiedBytes = 0;
  for (const chunk of manifest.chunks) {
    if (options.signal?.aborted) {
      throw abortError({ bundleId: manifest.bundleId, chunkIndex: chunk.index });
    }
    let present = false;
    try {
      present = await storage.hasChunk(manifest.bundleId, chunk.index);
    } catch (error) {
      diagnostics.warn('inspect', `failed to query chunk ${chunk.index}`, {
        bundleId: manifest.bundleId,
        chunkIndex: chunk.index,
        error: errorDetails(error),
      });
      present = false;
    }
    if (!present) {
      missingChunks.push(chunk.index);
      continue;
    }
    presentChunks += 1;
    if (options.verifyHashes) {
      try {
        const bytes = await storage.readChunk(manifest.bundleId, chunk.index);
        if (bytes.length !== chunk.size) {
          corruptChunks.push(chunk.index);
          diagnostics.warn('inspect', `chunk ${chunk.index} size mismatch`, {
            bundleId: manifest.bundleId,
            chunkIndex: chunk.index,
            expected: chunk.size,
            actual: bytes.length,
          });
          continue;
        }
        const actual = (await hashBytes(bytes)).toLowerCase();
        if (actual !== chunk.sha256) {
          corruptChunks.push(chunk.index);
          diagnostics.warn('inspect', `chunk ${chunk.index} hash mismatch`, {
            bundleId: manifest.bundleId,
            chunkIndex: chunk.index,
            expected: chunk.sha256,
            actual,
          });
          continue;
        }
        verifiedBytes += chunk.size;
        verifiedChunkCount += 1;
      } catch (error) {
        corruptChunks.push(chunk.index);
        diagnostics.warn('inspect', `chunk ${chunk.index} could not be read`, {
          bundleId: manifest.bundleId,
          chunkIndex: chunk.index,
          error: errorDetails(error),
        });
      }
    } else {
      verifiedBytes += chunk.size;
    }
  }
  diagnostics.assertEqual(
    missingChunks.length + presentChunks,
    manifest.chunks.length,
    'inspect-chunk-count-mismatch',
    'inspection did not classify every manifest chunk',
    {
      bundleId: manifest.bundleId,
      missingChunks: missingChunks.length,
      presentChunks,
      totalChunks: manifest.chunks.length,
    },
    'inspect',
  );
  if (options.verifyHashes) {
    diagnostics.assertEqual(
      corruptChunks.length + verifiedChunkCount,
      presentChunks,
      'inspect-verification-count-mismatch',
      'inspection did not verify every present chunk',
      {
        bundleId: manifest.bundleId,
        corruptChunks: corruptChunks.length,
        verifiedChunkCount,
        presentChunks,
      },
      'inspect',
    );
  }
  const ok = missingChunks.length === 0 && corruptChunks.length === 0;
  const status: OfflineInstallInspection['status'] = ok ? 'installed' : corruptChunks.length > 0 ? 'corrupt' : 'incomplete';
  diagnostics.info('inspect', `offline install inspection: ${status}`, {
    bundleId: manifest.bundleId,
    totalChunks: manifest.chunks.length,
    missingChunks,
    corruptChunks,
    verifyHashes: options.verifyHashes === true,
  });
  return {
    bundleId: manifest.bundleId,
    ok,
    status,
    checkedChunks: manifest.chunks.length,
    missingChunks,
    corruptChunks,
    totalChunks: manifest.chunks.length,
    totalBytes: manifest.totalBytes,
    verifiedBytes,
  };
}

export interface RepairOfflineInstallOptions extends OfflineInstallOptions {
  verifyHashes?: boolean;
}

export async function repairOfflineInstall(options: RepairOfflineInstallOptions): Promise<OfflineInstallResult> {
  const manifest = parseOfflineBundleManifest(options.manifest as string | object);
  const diagnostics = options.diagnostics ?? new OfflineDiagnostics();
  const inspection = await inspectOfflineInstall(manifest, options.storage, {
    verifyHashes: options.verifyHashes !== false,
    hashBytes: options.hashBytes,
    signal: options.signal,
    diagnostics,
  });
  const forceChunks = new Set<number>([...inspection.missingChunks, ...inspection.corruptChunks]);
  const invalidForceChunks = Array.from(forceChunks).filter((index) => (
    !Number.isSafeInteger(index) || !manifest.chunks[index] || manifest.chunks[index]!.index !== index
  ));
  diagnostics.assertEqual(
    invalidForceChunks.length,
    0,
    'repair-chunk-index-invalid',
    'repair target list contains an invalid chunk index',
    {
      bundleId: manifest.bundleId,
      invalidForceChunks,
      totalChunks: manifest.chunks.length,
    },
    'repair',
  );
  diagnostics.info('repair', 'repairing offline bundle', {
    bundleId: manifest.bundleId,
    missingChunks: inspection.missingChunks,
    corruptChunks: inspection.corruptChunks,
  });
  return installOfflineBundle({
    ...options,
    manifest,
    forceChunks,
    verifyExistingChunks: false,
  });
}

export interface LoadInstalledBundleOptions {
  storage: OfflineChunkStorage;
  metadataStore?: OfflineMetadataStore;
  expectedBundleId?: string;
  verifyHashes?: boolean;
  allowIncomplete?: boolean;
  hashBytes?: (bytes: Uint8Array) => Promise<string>;
  diagnostics?: OfflineDiagnostics;
}

export interface LoadedOfflineBundle {
  bundleId: string;
  manifest: OfflineBundleManifest;
  inspection: OfflineInstallInspection;
  storage: OfflineChunkStorage;
  metadataStore: OfflineMetadataStore;
}

export async function loadInstalledOfflineBundle(options: LoadInstalledBundleOptions): Promise<LoadedOfflineBundle> {
  const diagnostics = options.diagnostics ?? new OfflineDiagnostics();
  const metadataStore = options.metadataStore ?? new MemoryMetadataStore();
  const active = await metadataStore.get('activeBundleId');
  if (typeof active !== 'string' || !active) {
    throw new OfflineInstallerError('not-installed', 'no offline bundle is marked active', {}, 'load-installed');
  }
  if (options.expectedBundleId && active !== options.expectedBundleId) {
    throw new OfflineInstallerError('bundle-id-mismatch', 'active offline bundle does not match expected id', {
      expected: options.expectedBundleId,
      active,
    }, 'load-installed');
  }
  if (!options.storage.readBundleIndex) {
    throw new OfflineInstallerError('bundle-index-missing', 'storage backend does not support reading bundle indexes', {
      storageKind: options.storage.kind,
      active,
    }, 'load-installed');
  }
  let rawManifest: unknown;
  try {
    rawManifest = await options.storage.readBundleIndex(active);
  } catch (error) {
    throw new OfflineInstallerError('bundle-index-missing', `failed to read bundle index for ${active}: ${error instanceof Error ? error.message : String(error)}`, {
      bundleId: active,
    }, 'load-installed', error);
  }
  const manifest = parseOfflineBundleManifest(rawManifest as object);
  if (manifest.bundleId !== active) {
    throw new OfflineInstallerError('bundle-id-mismatch', 'stored bundle index id does not match active bundle id', {
      active,
      manifestBundleId: manifest.bundleId,
    }, 'load-installed');
  }
  const inspection = await inspectOfflineInstall(manifest, options.storage, {
    verifyHashes: options.verifyHashes === true,
    hashBytes: options.hashBytes,
    diagnostics,
  });
  if (!inspection.ok && options.allowIncomplete !== true) {
    throw new OfflineInstallerError(
      inspection.status === 'corrupt' ? 'install-corrupt' : 'install-incomplete',
      `offline bundle ${active} needs repair`,
      {
        bundleId: active,
        inspection,
      },
      'load-installed',
    );
  }
  return {
    bundleId: active,
    manifest,
    inspection,
    storage: options.storage,
    metadataStore,
  };
}

async function tryGetNestedDirectory(root: any, segments: string[]): Promise<any | null> {
  let current = root;
  try {
    for (const segment of segments) {
      current = await getDirectoryHandle(current, segment, false);
    }
    return current;
  } catch {
    return null;
  }
}

async function ensureNestedDirectory(root: any, segments: string[]): Promise<any> {
  let current = root;
  for (const segment of segments) {
    current = await getDirectoryHandle(current, segment, true);
  }
  return current;
}

export interface ExportOfflineBundleOptions {
  manifest: OfflineBundleManifest | string | object;
  storage: OfflineChunkStorage;
  directoryHandle: any;
  verifyChunks?: boolean;
  hashBytes?: (bytes: Uint8Array) => Promise<string>;
  onProgress?: (progress: OfflineInstallProgress) => void;
  diagnostics?: OfflineDiagnostics;
}

export interface ExportOfflineBundleResult {
  bundleId: string;
  rootPath: string;
  chunks: number;
  totalBytes: number;
}

export async function exportOfflineBundleToDirectory(options: ExportOfflineBundleOptions): Promise<ExportOfflineBundleResult> {
  const manifest = parseOfflineBundleManifest(options.manifest as string | object);
  const diagnostics = options.diagnostics ?? new OfflineDiagnostics();
  const hashBytes = options.hashBytes ?? sha256HexBytes;
  const verify = options.verifyChunks !== false;
  const bundleRoot = await ensureNestedDirectory(options.directoryHandle, ['mbaacc-offline', 'bundles', manifest.bundleId]);
  const chunksDirectory = await ensureNestedDirectory(bundleRoot, ['chunks']);
  let totalBytes = 0;
  diagnostics.info('export', 'exporting offline bundle to user directory', {
    bundleId: manifest.bundleId,
    chunks: manifest.chunks.length,
    totalBytes: manifest.totalBytes,
    directory: options.directoryHandle?.name ?? 'selected-directory',
  });
  for (let position = 0; position < manifest.chunks.length; position += 1) {
    const chunk = manifest.chunks[position]!;
    const bytes = await options.storage.readChunk(manifest.bundleId, chunk.index);
    if (bytes.length !== chunk.size) {
      throw new OfflineInstallerError('export-invalid', `chunk ${chunk.index} has the wrong size during export`, {
        expected: chunk.size,
        actual: bytes.length,
      }, 'export');
    }
    if (verify) {
      const actual = (await hashBytes(bytes)).toLowerCase();
      if (actual !== chunk.sha256) {
        throw new OfflineInstallerError('export-invalid', `chunk ${chunk.index} failed SHA-256 verification during export`, {
          expected: chunk.sha256,
          actual,
        }, 'export');
      }
    }
    await writeFileAtomicToDirectory(chunksDirectory, chunkFileName(chunk.index), bytes, { diagnostics });
    totalBytes += bytes.length;
    emitProgress(options.onProgress, diagnostics, {
      phase: 'writing',
      bundleId: manifest.bundleId,
      totalChunks: manifest.chunks.length,
      completedChunks: position + 1,
      skippedChunks: 0,
      downloadedChunks: 0,
      totalBytes: manifest.totalBytes,
      completedBytes: totalBytes,
      downloadedBytes: 0,
      concurrency: 1,
      storageKind: 'directory',
      persistent: true,
      currentChunk: chunk.index,
      message: `Exported chunk ${position + 1}/${manifest.chunks.length}`,
    });
  }
  const indexBytes = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
  await writeFileAtomicToDirectory(bundleRoot, 'bundle-index.json', indexBytes, { diagnostics });
  diagnostics.info('export', 'offline bundle export complete', {
    bundleId: manifest.bundleId,
    chunks: manifest.chunks.length,
    totalBytes,
  });
  return {
    bundleId: manifest.bundleId,
    rootPath: `mbaacc-offline/bundles/${manifest.bundleId}`,
    chunks: manifest.chunks.length,
    totalBytes,
  };
}

async function findImportChunksDirectory(directoryHandle: any, bundleId: string): Promise<any> {
  const candidates: string[][] = [
    ['mbaacc-offline', 'bundles', bundleId, 'chunks'],
    ['bundles', bundleId, 'chunks'],
    ['chunks'],
    [],
  ];
  for (const segments of candidates) {
    const candidate = segments.length === 0
      ? directoryHandle
      : await tryGetNestedDirectory(directoryHandle, segments);
    if (candidate) {
      return candidate;
    }
  }
  throw new OfflineInstallerError('import-directory-invalid', 'could not find offline chunk files in the selected folder', {
    bundleId,
    lookedIn: candidates.map((segments) => segments.length === 0 ? '.' : segments.join('/')),
  }, 'import');
}

export interface ImportOfflineBundleDirectoryOptions extends Omit<OfflineInstallOptions, 'chunkReader' | 'fetch'> {
  directoryHandle: any;
}

export async function importOfflineBundleFromDirectory(
  options: ImportOfflineBundleDirectoryOptions,
): Promise<OfflineInstallResult> {
  const manifest = parseOfflineBundleManifest(options.manifest as string | object);
  const chunksDirectory = await findImportChunksDirectory(options.directoryHandle, manifest.bundleId);
  return installOfflineBundle({
    ...options,
    manifest,
    fetch: undefined,
    chunkReader: (chunk) => readDirectoryFile(chunksDirectory, chunkFileName(chunk.index)),
  });
}

export interface ImportOfflineBundleFileOptions extends Omit<OfflineInstallOptions, 'chunkReader' | 'fetch'> {
  file: Blob | Uint8Array | ArrayBuffer;
}

export async function importOfflineBundleFromFile(
  options: ImportOfflineBundleFileOptions,
): Promise<OfflineInstallResult> {
  const manifest = parseOfflineBundleManifest(options.manifest as string | object);
  const input = options.file;
  if (input instanceof Uint8Array && input.length < manifest.totalBytes) {
    throw new OfflineInstallerError('import-file-too-small', 'imported bundle file is smaller than manifest totalBytes', {
      expected: manifest.totalBytes,
      actual: input.length,
    }, 'import');
  }
  if (input instanceof ArrayBuffer && input.byteLength < manifest.totalBytes) {
    throw new OfflineInstallerError('import-file-too-small', 'imported bundle file is smaller than manifest totalBytes', {
      expected: manifest.totalBytes,
      actual: input.byteLength,
    }, 'import');
  }
  if (!(input instanceof Uint8Array) && !(input instanceof ArrayBuffer) && (typeof (input as any).slice !== 'function' || typeof (input as any).arrayBuffer !== 'function')) {
    throw new OfflineInstallerError('import-file-invalid', 'imported bundle must be a Blob, File, ArrayBuffer, or Uint8Array', {
      valueType: typeof input,
    }, 'import');
  }
  const chunkReader = async (chunk: OfflineBundleChunk): Promise<Uint8Array> => {
    if (input instanceof Uint8Array) {
      return input.slice(chunk.offset, chunk.offset + chunk.size);
    }
    if (input instanceof ArrayBuffer) {
      return new Uint8Array(input.slice(chunk.offset, chunk.offset + chunk.size));
    }
    const blob = (input as Blob).slice(chunk.offset, chunk.offset + chunk.size);
    return new Uint8Array(await blob.arrayBuffer());
  };
  return installOfflineBundle({
    ...options,
    manifest,
    fetch: undefined,
    chunkReader,
  });
}

export async function pickOfflineDirectoryHandle(options: { id?: string; mode?: string } = {}): Promise<any> {
  const picker = (globalThis as any).showDirectoryPicker;
  if (typeof picker !== 'function') {
    throw new OfflineInstallerError('directory-picker-unavailable', 'File System Access directory picker is unavailable', {}, 'directory-picker');
  }
  try {
    return await picker({
      id: options.id ?? 'mbaacc-offline',
      mode: options.mode ?? 'readwrite',
    });
  } catch (error) {
    if ((error as any)?.name === 'AbortError') {
      throw new OfflineInstallerError('cancelled', 'directory selection was cancelled', {}, 'directory-picker', error);
    }
    throw new OfflineInstallerError('directory-picker-failed', `directory selection failed: ${error instanceof Error ? error.message : String(error)}`, {}, 'directory-picker', error);
  }
}

export async function ensureDirectoryPermission(directoryHandle: any, mode: 'read' | 'readwrite' = 'readwrite'): Promise<boolean> {
  if (!directoryHandle) {
    return false;
  }
  try {
    if (typeof directoryHandle.queryPermission === 'function') {
      const queried = await directoryHandle.queryPermission({ mode });
      if (queried === 'granted') {
        return true;
      }
    }
    if (typeof directoryHandle.requestPermission === 'function') {
      const requested = await directoryHandle.requestPermission({ mode });
      return requested === 'granted';
    }
    return true;
  } catch {
    return false;
  }
}

export async function rememberDirectoryHandle(
  metadataStore: OfflineMetadataStore,
  directoryHandle: any,
  key = 'backupDirectoryHandle',
): Promise<void> {
  await metadataStore.set(key, directoryHandle);
}

export async function restoreDirectoryHandle(
  metadataStore: OfflineMetadataStore,
  key = 'backupDirectoryHandle',
): Promise<any | null> {
  try {
    const handle = await metadataStore.get(key);
    if (handle && typeof handle === 'object' && typeof (handle as any).getDirectoryHandle === 'function') {
      return handle;
    }
  } catch {
    // Missing or non-cloneable handles simply cannot be restored.
  }
  return null;
}

export async function diagnoseOfflineRuntime(): Promise<Record<string, unknown>> {
  const diagnostics = new OfflineDiagnostics();
  const environment = await collectOfflineEnvironmentDiagnostics();
  diagnostics.info('diagnostics', 'offline environment snapshot', environment);
  return environment;
}

export interface OpenInstalledStorageOptions {
  metadataStore?: OfflineMetadataStore;
  expectedBundleId?: string;
  verifyHashes?: boolean;
  hashBytes?: (bytes: Uint8Array) => Promise<string>;
  diagnostics?: OfflineDiagnostics;
}

export interface InstalledOfflineStorage {
  bundleId: string;
  storage: OfflineChunkStorage;
  metadataStore: OfflineMetadataStore;
  bundle: LoadedOfflineBundle;
  inspection: OfflineInstallInspection;
}

export async function openInstalledOfflineStorage(
  options: OpenInstalledStorageOptions = {},
): Promise<InstalledOfflineStorage | null> {
  const diagnostics = options.diagnostics ?? new OfflineDiagnostics();
  const metadataStore = options.metadataStore ?? await openOfflineMetadataStore();
  const active = await metadataStore.get('activeBundleId');
  if (typeof active !== 'string' || !active) {
    return null;
  }
  if (options.expectedBundleId && active !== options.expectedBundleId) {
    throw new OfflineInstallerError('bundle-id-mismatch', 'active bundle id does not match the expected bundle', {
      expected: options.expectedBundleId,
      active,
    }, 'open-installed');
  }
  const state = await metadataStore.get(installStateKey(active)) as Partial<OfflineInstallState> | undefined;
  const preferredKind = typeof state?.storageKind === 'string' ? state.storageKind : null;
  const candidates: OfflineChunkStorage[] = [];
  const addedKinds = new Set<OfflineStorageKind>();
  const addCandidate = (storage: OfflineChunkStorage | null) => {
    if (!storage || addedKinds.has(storage.kind)) {
      return;
    }
    addedKinds.add(storage.kind);
    candidates.push(storage);
  };
  const restoredDirectory = await restoreDirectoryHandle(metadataStore);
  const makeDirectory = () => restoredDirectory
    ? new DirectoryChunkStorage({ directoryHandle: restoredDirectory, diagnostics })
    : null;
  if (preferredKind === 'directory') {
    addCandidate(makeDirectory());
  } else if (preferredKind === 'opfs') {
    addCandidate(new OpfsChunkStorage({ diagnostics }));
  } else if (preferredKind === 'indexeddb') {
    addCandidate(new IndexedDbChunkStorage());
  } else if (preferredKind === 'cache') {
    addCandidate(new CacheChunkStorage());
  }
  addCandidate(new OpfsChunkStorage({ diagnostics }));
  addCandidate(makeDirectory());
  addCandidate(new IndexedDbChunkStorage());
  addCandidate(new CacheChunkStorage());
  const failures: Array<Record<string, unknown>> = [];
  for (const storage of candidates) {
    if (storage.kind === 'directory' && restoredDirectory) {
      const permitted = await ensureDirectoryPermission(restoredDirectory, 'read');
      if (!permitted) {
        failures.push({ kind: storage.kind, code: 'permission-denied' });
        continue;
      }
    }
    let capability: OfflineStorageCapability;
    try {
      capability = await probeOfflineStorage(storage, { diagnostics });
    } catch (error) {
      failures.push({ kind: storage.kind, error: errorDetails(error) });
      continue;
    }
    if (!capability.available) {
      failures.push({ kind: storage.kind, capability });
      continue;
    }
    try {
      const bundle = await loadInstalledOfflineBundle({
        storage,
        metadataStore,
        expectedBundleId: active,
        verifyHashes: options.verifyHashes === true,
        allowIncomplete: true,
        hashBytes: options.hashBytes,
        diagnostics,
      });
      diagnostics.info('open-installed', 'located active offline bundle', {
        bundleId: active,
        storageKind: storage.kind,
        status: bundle.inspection.status,
        missingChunks: bundle.inspection.missingChunks.length,
        corruptChunks: bundle.inspection.corruptChunks.length,
      });
      diagnostics.assertEqual(
        bundle.bundleId,
        active,
        'active-bundle-id-mismatch',
        'opened bundle id does not match activeBundleId',
        { active, storageKind: storage.kind },
        'open-installed',
      );
      diagnostics.assert(
        bundle.manifest.bundleId === active,
        'active-manifest-id-mismatch',
        'opened manifest id does not match activeBundleId',
        { active, manifestBundleId: bundle.manifest.bundleId, storageKind: storage.kind },
        'open-installed',
      );
      return {
        bundleId: active,
        storage,
        metadataStore,
        bundle,
        inspection: bundle.inspection,
      };
    } catch (error) {
      failures.push({ kind: storage.kind, error: errorDetails(error) });
      diagnostics.warn('open-installed', `active bundle was not readable from ${storage.kind}`, {
        bundleId: active,
        error: errorDetails(error),
      });
    }
  }
  throw new OfflineInstallerError('active-bundle-unavailable', `active offline bundle ${active} could not be opened from any storage backend`, {
    bundleId: active,
    preferredKind,
    failures,
  }, 'open-installed');
}

export interface OpenInstalledAssetRuntimeOptions extends Omit<OfflineAssetRuntimeOptions, 'manifest' | 'store'> {
  metadataStore?: OfflineMetadataStore;
  verifyHashes?: boolean;
  expectedBundleId?: string;
}

export interface InstalledOfflineAssetRuntime {
  bundleId: string;
  storage: OfflineChunkStorage;
  metadataStore: OfflineMetadataStore;
  manifest: OfflineBundleManifest;
  inspection: OfflineInstallInspection;
  runtime: OfflineAssetRuntime;
}

export async function openInstalledOfflineAssetRuntime(
  options: OpenInstalledAssetRuntimeOptions = {},
): Promise<InstalledOfflineAssetRuntime | null> {
  const diagnostics = options.diagnostics ?? new OfflineDiagnostics();
  const selected = await openInstalledOfflineStorage({
    metadataStore: options.metadataStore,
    expectedBundleId: options.expectedBundleId,
    verifyHashes: options.verifyHashes,
    diagnostics,
  });
  if (!selected) {
    return null;
  }
  if (!selected.inspection.ok) {
    throw new OfflineInstallerError(
      selected.inspection.status === 'corrupt' ? 'install-corrupt' : 'install-incomplete',
      `installed offline bundle ${selected.bundleId} needs repair before launch`,
      {
        bundleId: selected.bundleId,
        inspection: selected.inspection,
      },
      'open-installed-runtime',
    );
  }
  const {
    metadataStore: _metadataStore,
    verifyHashes: _verifyHashes,
    expectedBundleId: _expectedBundleId,
    ...runtimeOptions
  } = options;
  const runtime = await loadOfflineAssetLoader({
    ...runtimeOptions,
    manifest: selected.bundle.manifest,
    store: selected.storage,
    diagnostics,
  });
  diagnostics.assertEqual(
    runtime.bundle.bundleId,
    selected.bundleId,
    'runtime-bundle-id-mismatch',
    'offline runtime bundle id does not match the installed bundle',
    { selectedBundleId: selected.bundleId, runtimeBundleId: runtime.bundle.bundleId },
    'open-installed-runtime',
  );
  diagnostics.assert(
    Boolean(runtime.loader),
    'runtime-loader-missing',
    'offline runtime did not expose an AssetLoader',
    { bundleId: selected.bundleId, storageKind: selected.storage.kind },
    'open-installed-runtime',
  );
  return {
    bundleId: selected.bundleId,
    storage: selected.storage,
    metadataStore: selected.metadataStore,
    manifest: selected.bundle.manifest,
    inspection: selected.inspection,
    runtime,
  };
}
