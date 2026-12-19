import { AssetLoader } from './asset-loader.js';
import type { AssetManifest, AssetSourceOptions, FetchLike, FetchResponseLike } from './asset-source.js';
import {
  OfflineBundleIndex,
  type OfflineBundleFile,
  type OfflineBundleManifest,
  type OfflineBundleSpan,
  parseOfflineBundleManifest,
  parseOfflineFileIndex,
  resolveLogicalBundlePath,
  sha256HexBytes,
} from './offline-bundle.js';
import { OfflineDiagnostics, OfflineError } from './offline-diagnostics.js';

export interface OfflineChunkStore {
  readChunk(bundleId: string, index: number): Promise<Uint8Array>;
}

export interface OfflineHeadersInit {
  [name: string]: string | number | undefined;
}

export class OfflineHeaders {
  private values: Map<string, string>;

  constructor(init: OfflineHeadersInit | OfflineHeaders = {}) {
    this.values = new Map();
    if (init instanceof OfflineHeaders) {
      for (const [key, value] of init.values.entries()) {
        this.values.set(key, value);
      }
      return;
    }
    for (const [name, value] of Object.entries(init)) {
      if (value !== undefined) {
        this.values.set(name.toLowerCase(), String(value));
      }
    }
  }

  get(name: string): string | null {
    return this.values.get(name.toLowerCase()) ?? null;
  }

  has(name: string): boolean {
    return this.values.has(name.toLowerCase());
  }

  set(name: string, value: string | number): void {
    this.values.set(name.toLowerCase(), String(value));
  }

  delete(name: string): void {
    this.values.delete(name.toLowerCase());
  }

  entries(): IterableIterator<[string, string]> {
    return this.values.entries();
  }

  keys(): IterableIterator<string> {
    return this.values.keys();
  }

  valuesList(): IterableIterator<string> {
    return this.values.values();
  }

  toObject(): Record<string, string> {
    return Object.fromEntries(this.values.entries());
  }
}

export class OfflineResponse implements FetchResponseLike {
  status: number;
  ok: boolean;
  headers: OfflineHeaders;
  url: string;
  private bodyBytes: Uint8Array;

  constructor(status: number, body: Uint8Array, headers: OfflineHeadersInit | OfflineHeaders, url: string) {
    this.status = status;
    this.ok = status >= 200 && status < 300;
    this.bodyBytes = body;
    this.headers = new OfflineHeaders(headers);
    this.url = url;
  }

  async arrayBuffer(): Promise<ArrayBuffer> {
    return this.bodyBytes.slice().buffer;
  }

  bytes(): Uint8Array {
    return this.bodyBytes;
  }

  async text(): Promise<string> {
    return new TextDecoder().decode(this.bodyBytes);
  }

  async json<T = unknown>(): Promise<T> {
    return JSON.parse(await this.text()) as T;
  }

  clone(): OfflineResponse {
    return new OfflineResponse(this.status, this.bodyBytes.slice(), this.headers, this.url);
  }
}

export type ParsedByteRange = { start: number; end: number } | 'unsatisfiable' | 'invalid' | null;

export function parseByteRangeHeader(header: string | null | undefined, totalBytes: number): ParsedByteRange {
  if (header === null || header === undefined) {
    return null;
  }
  const trimmed = header.trim();
  if (!/^bytes=/i.test(trimmed)) {
    return 'invalid';
  }
  const specification = trimmed.slice(trimmed.indexOf('=') + 1).trim();
  if (specification.includes(',')) {
    return 'invalid';
  }
  const match = /^(\d*)-(\d*)$/.exec(specification);
  if (!match || (match[1] === '' && match[2] === '')) {
    return 'invalid';
  }
  if (!Number.isSafeInteger(totalBytes) || totalBytes <= 0) {
    return 'unsatisfiable';
  }
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) {
      return 'invalid';
    }
    const start = Math.max(0, totalBytes - suffix);
    return { start, end: totalBytes - 1 };
  }
  const start = Number(match[1]);
  if (!Number.isSafeInteger(start) || start < 0) {
    return 'invalid';
  }
  if (start >= totalBytes) {
    return 'unsatisfiable';
  }
  if (match[2] === '') {
    return { start, end: totalBytes - 1 };
  }
  const requestedEnd = Number(match[2]);
  if (!Number.isSafeInteger(requestedEnd) || requestedEnd < 0) {
    return 'invalid';
  }
  if (requestedEnd < start) {
    return 'invalid';
  }
  return { start, end: Math.min(requestedEnd, totalBytes - 1) };
}

const CONTENT_TYPES = new Map<string, string>([
  ['.bin', 'application/octet-stream'],
  ['.json', 'application/json; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.ini', 'text/plain; charset=utf-8'],
  ['.lst', 'application/octet-stream'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.ogg', 'audio/ogg'],
  ['.wav', 'audio/wav'],
]);

export function offlineContentType(path: string): string {
  const dot = path.lastIndexOf('.');
  if (dot < 0) {
    return 'application/octet-stream';
  }
  return CONTENT_TYPES.get(path.slice(dot).toLowerCase()) ?? 'application/octet-stream';
}

function findChunkIndex(manifest: OfflineBundleManifest, offset: number): number {
  if (offset < 0 || offset >= manifest.totalBytes) {
    throw new OfflineError('range-invalid', `bundle offset ${offset} is outside the bundle`, {
      offset,
      totalBytes: manifest.totalBytes,
    }, 'offline-source');
  }
  let low = 0;
  let high = manifest.chunks.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const chunk = manifest.chunks[middle]!;
    if (offset < chunk.offset) {
      high = middle - 1;
    } else if (offset >= chunk.offset + chunk.size) {
      low = middle + 1;
    } else {
      return middle;
    }
  }
  throw new OfflineError('range-invalid', `no chunk contains bundle offset ${offset}`, {
    offset,
    chunkCount: manifest.chunks.length,
  }, 'offline-source');
}

function spansForRange(manifest: OfflineBundleManifest, bundleOffset: number, length: number): OfflineBundleSpan[] {
  if (
    !Number.isSafeInteger(bundleOffset) || !Number.isSafeInteger(length) ||
    bundleOffset < 0 || length < 0 || bundleOffset + length > manifest.totalBytes
  ) {
    throw new OfflineError('range-invalid', 'bundle range is outside the manifest', {
      bundleOffset,
      length,
      totalBytes: manifest.totalBytes,
    }, 'offline-source');
  }
  if (length === 0) {
    return [];
  }
  const spans: OfflineBundleSpan[] = [];
  let position = bundleOffset;
  let remaining = length;
  let chunkIndex = findChunkIndex(manifest, position);
  while (remaining > 0) {
    const chunk = manifest.chunks[chunkIndex];
    if (!chunk) {
      throw new OfflineError('range-invalid', 'chunk table ended before range completed', {
        position,
        remaining,
      }, 'offline-source');
    }
    const chunkOffset = position - chunk.offset;
    const take = Math.min(remaining, chunk.size - chunkOffset);
    spans.push({ chunkIndex, chunkOffset, length: take });
    position += take;
    remaining -= take;
    chunkIndex += 1;
  }
  return spans;
}

export interface OfflineSourceOptions {
  manifest: OfflineBundleManifest | string | object;
  store: OfflineChunkStore;
  files?: OfflineBundleFile[];
  baseUrl?: string | URL;
  verifyChunks?: boolean;
  cacheChunks?: number;
  hashBytes?: (bytes: Uint8Array) => Promise<string>;
  diagnostics?: OfflineDiagnostics;
}

export class OfflineSource {
  manifest: OfflineBundleManifest;
  index: OfflineBundleIndex;
  store: OfflineChunkStore;
  baseUrl: string | URL;
  verifyChunks: boolean;
  cacheChunks: number;
  hashBytes: (bytes: Uint8Array) => Promise<string>;
  diagnostics: OfflineDiagnostics;
  private chunkCache: Map<number, Uint8Array>;

  constructor(options: OfflineSourceOptions & { index?: OfflineBundleIndex }) {
    this.manifest = parseOfflineBundleManifest(options.manifest as string | object);
    this.diagnostics = options.diagnostics ?? new OfflineDiagnostics({ enabled: false });
    this.index = options.index ?? new OfflineBundleIndex({
      manifest: this.manifest,
      files: options.files,
      diagnostics: this.diagnostics,
    });
    this.store = options.store;
    this.baseUrl = options.baseUrl ?? 'https://offline.invalid/';
    this.verifyChunks = options.verifyChunks !== false;
    this.cacheChunks = Math.max(0, options.cacheChunks ?? 2);
    this.hashBytes = options.hashBytes ?? sha256HexBytes;
    this.chunkCache = new Map();
    const declaredBytes = this.manifest.chunks.reduce((total, chunk) => total + chunk.size, 0);
    this.diagnostics.assertEqual(
      declaredBytes,
      this.manifest.totalBytes,
      'manifest-byte-total-mismatch',
      'offline source chunk table does not sum to totalBytes',
      {
        bundleId: this.manifest.bundleId,
        chunkCount: this.manifest.chunks.length,
      },
      'offline-source',
    );
    this.diagnostics.assert(
      this.manifest.totalBytes === 0 ? this.manifest.chunks.length === 0 : this.manifest.chunks.length > 0,
      'manifest-chunk-layout-invalid',
      'offline source chunk table is inconsistent with totalBytes',
      {
        bundleId: this.manifest.bundleId,
        totalBytes: this.manifest.totalBytes,
        chunkCount: this.manifest.chunks.length,
      },
      'offline-source',
    );
  }

  static async open(options: OfflineSourceOptions): Promise<OfflineSource> {
    const manifest = parseOfflineBundleManifest(options.manifest as string | object);
    const diagnostics = options.diagnostics ?? new OfflineDiagnostics({ enabled: false });
    if (manifest.files || options.files) {
      const index = new OfflineBundleIndex({
        manifest,
        files: options.files,
        diagnostics,
      });
      return new OfflineSource({ ...options, manifest, index });
    }
    const fileIndexRef = manifest.fileIndex;
    if (!fileIndexRef) {
      throw new OfflineError('file-index-missing', 'bundle has neither inline files nor fileIndex', {
        bundleId: manifest.bundleId,
      }, 'offline-source');
    }
    const temporary = new OfflineSource({
      ...options,
      manifest,
      index: new OfflineBundleIndex({ manifest, files: [], diagnostics: options.diagnostics ?? null }),
    });
    const fileIndexBytes = await temporary.readBundleRange(fileIndexRef.bundleOffset, fileIndexRef.size);
    if (fileIndexBytes.length !== fileIndexRef.size) {
      throw new OfflineError('file-index-invalid', 'external file index size mismatch', {
        expected: fileIndexRef.size,
        actual: fileIndexBytes.length,
      }, 'offline-source');
    }
    const actualHash = await temporary.hashBytes(fileIndexBytes);
    if (actualHash.toLowerCase() !== fileIndexRef.sha256) {
      const error = new OfflineError('file-index-invalid', 'external file index SHA-256 mismatch', {
        expected: fileIndexRef.sha256,
        actual: actualHash,
      }, 'offline-source');
      diagnostics.error('offline-source', error, {
        bundleId: manifest.bundleId,
        fileIndexPath: fileIndexRef.path,
        fileIndexSize: fileIndexRef.size,
      });
      throw error;
    }
    const text = new TextDecoder().decode(fileIndexBytes);
    const parsedFiles = parseOfflineFileIndex(text, manifest.totalBytes);
    diagnostics.assert(
      parsedFiles.length > 0,
      'file-index-empty',
      'external file index contains no logical files',
      { bundleId: manifest.bundleId, fileIndexPath: fileIndexRef.path },
      'offline-source',
    );
    const index = new OfflineBundleIndex({
      manifest,
      files: parsedFiles,
      diagnostics,
    });
    return new OfflineSource({ ...options, manifest, index });
  }

  private async loadChunk(index: number): Promise<Uint8Array> {
    const cached = this.chunkCache.get(index);
    if (cached) {
      this.chunkCache.delete(index);
      this.chunkCache.set(index, cached);
      return cached;
    }
    const descriptor = this.manifest.chunks[index];
    if (!descriptor) {
      throw new OfflineError('chunk-missing', `bundle chunk ${index} is not declared`, { index }, 'offline-source');
    }
    let bytes: Uint8Array;
    try {
      bytes = await this.store.readChunk(this.manifest.bundleId, index);
    } catch (error) {
      const wrapped = new OfflineError('chunk-missing', `failed to read bundle chunk ${index}: ${error instanceof Error ? error.message : String(error)}`, {
        bundleId: this.manifest.bundleId,
        index,
        path: descriptor.path,
      }, 'offline-source', error);
      this.diagnostics.error('chunk-load', wrapped, {
        bundleId: this.manifest.bundleId,
        chunkIndex: index,
        path: descriptor.path,
        storageKind: (this.store as any).kind ?? null,
      });
      throw wrapped;
    }
    if (!(bytes instanceof Uint8Array)) {
      bytes = new Uint8Array(bytes as ArrayBufferLike);
    }
    if (bytes.length !== descriptor.size) {
      const error = new OfflineError('chunk-size-mismatch', `bundle chunk ${index} has the wrong size`, {
        index,
        expected: descriptor.size,
        actual: bytes.length,
      }, 'offline-source');
      this.diagnostics.error('chunk-load', error, {
        bundleId: this.manifest.bundleId,
        chunkIndex: index,
        path: descriptor.path,
      });
      throw error;
    }
    if (this.verifyChunks) {
      const actual = await this.hashBytes(bytes);
      if (actual.toLowerCase() !== descriptor.sha256) {
        const error = new OfflineError('chunk-hash-mismatch', `bundle chunk ${index} failed SHA-256 verification`, {
          index,
          expected: descriptor.sha256,
          actual,
          path: descriptor.path,
        }, 'offline-source');
        this.diagnostics.error('chunk-load', error, {
          bundleId: this.manifest.bundleId,
          chunkIndex: index,
          path: descriptor.path,
        });
        throw error;
      }
    }
    if (this.cacheChunks > 0) {
      this.chunkCache.set(index, bytes);
      while (this.chunkCache.size > this.cacheChunks) {
        const oldest = this.chunkCache.keys().next().value;
        if (oldest === undefined) break;
        this.chunkCache.delete(oldest);
      }
    }
    return bytes;
  }

  async readBundleRange(bundleOffset: number, length: number): Promise<Uint8Array> {
    const spans = spansForRange(this.manifest, bundleOffset, length);
    const output = new Uint8Array(length);
    let outputOffset = 0;
    for (const span of spans) {
      const chunk = await this.loadChunk(span.chunkIndex);
      output.set(chunk.subarray(span.chunkOffset, span.chunkOffset + span.length), outputOffset);
      outputOffset += span.length;
    }
    this.diagnostics.assertEqual(
      outputOffset,
      length,
      'range-copy-incomplete',
      'offline range copy did not produce the requested byte count',
      {
        bundleId: this.manifest.bundleId,
        bundleOffset,
        length,
        copied: outputOffset,
        spans: spans.length,
      },
      'offline-source',
    );
    return output;
  }

  async readFile(pathOrUrl: string): Promise<Uint8Array> {
    const file = this.index.requireFile(pathOrUrl, this.baseUrl);
    return this.readBundleRange(file.bundleOffset, file.size);
  }

  hasFile(pathOrUrl: string): boolean {
    try {
      return this.index.findFile(pathOrUrl, this.baseUrl) !== undefined;
    } catch {
      return false;
    }
  }

  async fetch(
    url: string,
    init: { headers?: Record<string, string>; signal?: AbortSignal } = {},
  ): Promise<OfflineResponse> {
    if (init.signal?.aborted) {
      throw new OfflineError('aborted', 'offline request was aborted', { url }, 'offline-source');
    }
    const requestUrl = (() => {
      try {
        return new URL(url, typeof this.baseUrl === 'string' ? this.baseUrl : this.baseUrl.toString()).href;
      } catch {
        return url;
      }
    })();
    let logical: string;
    try {
      logical = resolveLogicalBundlePath(url, this.baseUrl);
    } catch (error) {
      this.diagnostics.warn('offline-source', 'rejected unsafe offline request path', { url }, 'path-invalid');
      return new OfflineResponse(400, new Uint8Array(0), { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': '0' }, requestUrl);
    }
    const file = this.index.findFile(logical);
    if (!file) {
      this.diagnostics.debug('offline-source', 'file not present in installed bundle', {
        bundleId: this.manifest.bundleId,
        logical,
      });
      return new OfflineResponse(404, new Uint8Array(0), {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Length': '0',
      }, requestUrl);
    }
    const headers = init.headers ?? {};
    let rangeHeader: string | null = null;
    for (const [name, value] of Object.entries(headers)) {
      if (name.toLowerCase() === 'range') {
        rangeHeader = value;
        break;
      }
    }
    const commonHeaders: OfflineHeadersInit = {
      'Content-Type': offlineContentType(file.path),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      ETag: `"${file.sha256}"`,
    };
    if (rangeHeader === null) {
      try {
        const bytes = await this.readBundleRange(file.bundleOffset, file.size);
        this.diagnostics.assertEqual(
          bytes.length,
          file.size,
          'file-length-mismatch',
          'offline full-file response length does not match the bundle index',
          {
            bundleId: this.manifest.bundleId,
            logical,
            path: file.path,
            expected: file.size,
          },
          'offline-source',
        );
        return new OfflineResponse(200, bytes, {
          ...commonHeaders,
          'Content-Length': String(bytes.length),
        }, requestUrl);
      } catch (error) {
        this.diagnostics.error('offline-source', error, { bundleId: this.manifest.bundleId, logical, path: file.path });
        throw error;
      }
    }
    const parsed = parseByteRangeHeader(rangeHeader, file.size);
    if (parsed === 'invalid' || parsed === 'unsatisfiable') {
      return new OfflineResponse(416, new Uint8Array(0), {
        ...commonHeaders,
        'Content-Range': `bytes */${file.size}`,
        'Content-Length': '0',
      }, requestUrl);
    }
    const length = parsed.end - parsed.start + 1;
    try {
      const bytes = await this.readBundleRange(file.bundleOffset + parsed.start, length);
      this.diagnostics.assertEqual(
        bytes.length,
        length,
        'range-response-length-mismatch',
        'offline partial response length does not match the parsed range',
        {
          bundleId: this.manifest.bundleId,
          logical,
          path: file.path,
          range: rangeHeader,
          expected: length,
        },
        'offline-source',
      );
      return new OfflineResponse(206, bytes, {
        ...commonHeaders,
        'Content-Range': `bytes ${parsed.start}-${parsed.end}/${file.size}`,
        'Content-Length': String(length),
      }, requestUrl);
    } catch (error) {
      this.diagnostics.error('offline-source', error, {
        bundleId: this.manifest.bundleId,
        logical,
        path: file.path,
        range: rangeHeader,
      });
      throw error;
    }
  }
}

export function createOfflineFetch(source: OfflineSource): FetchLike {
  return (url, init) => source.fetch(url, init);
}

export interface OfflineAssetRuntimeOptions extends OfflineSourceOptions {
  assetManifestPath?: string;
  enableWorker?: boolean;
  worker?: any;
  workerFactory?: () => any;
  workerUrl?: string | URL;
  verifyAssetHashes?: boolean;
  loaderOptions?: Partial<AssetSourceOptions>;
}

export interface OfflineAssetRuntime {
  source: OfflineSource;
  fetch: FetchLike;
  assetManifest: AssetManifest;
  loader: AssetLoader;
  bundle: OfflineBundleManifest;
}

export async function loadOfflineAssetLoader(options: OfflineAssetRuntimeOptions): Promise<OfflineAssetRuntime> {
  const source = await OfflineSource.open(options);
  const fetchImpl = createOfflineFetch(source);
  const baseUrl = source.baseUrl;
  const assetManifestPath = options.assetManifestPath
    ?? source.manifest.assetManifestPath
    ?? 'reconstruction/assets/asset_manifest.json';
  const manifestUrl = new URL(assetManifestPath, typeof baseUrl === 'string' ? baseUrl : baseUrl.toString()).href;
  const response = await fetchImpl(manifestUrl);
  if (!response.ok) {
    throw new OfflineError('asset-manifest-missing', `offline bundle does not contain ${assetManifestPath}`, {
      bundleId: source.manifest.bundleId,
      assetManifestPath,
      status: response.status,
    }, 'offline-loader');
  }
  const body = new Uint8Array(await response.arrayBuffer());
  let assetManifest: AssetManifest;
  try {
    assetManifest = JSON.parse(new TextDecoder().decode(body)) as AssetManifest;
  } catch (error) {
    throw new OfflineError('asset-manifest-invalid', `offline asset manifest is invalid JSON: ${error instanceof Error ? error.message : String(error)}`, {
      assetManifestPath,
      length: body.length,
    }, 'offline-loader', error);
  }
  const loader = await AssetLoader.fromManifest(assetManifest, {
    ...(options.loaderOptions ?? {}),
    baseUrl,
    archiveBaseUrl: baseUrl,
    fetch: fetchImpl,
    preferPreExtracted: options.loaderOptions?.preferPreExtracted ?? true,
    verifyHashes: options.verifyAssetHashes ?? options.loaderOptions?.verifyHashes ?? false,
    enableWorker: options.loaderOptions?.enableWorker ?? options.enableWorker,
    worker: options.loaderOptions?.worker ?? options.worker,
    workerFactory: options.loaderOptions?.workerFactory ?? options.workerFactory,
    workerUrl: options.loaderOptions?.workerUrl ?? options.workerUrl,
  });
  source.diagnostics.assert(
    Boolean(loader),
    'loader-missing',
    'AssetLoader.fromManifest did not return a loader',
    { bundleId: source.manifest.bundleId },
    'offline-loader',
  );
  source.diagnostics.info('offline-loader', 'offline asset loader ready', {
    bundleId: source.manifest.bundleId,
    files: source.index.files.length,
    chunks: source.manifest.chunks.length,
    totalBytes: source.manifest.totalBytes,
    verifyChunks: source.verifyChunks,
    verifyAssetHashes: options.verifyAssetHashes === true,
  });
  return {
    source,
    fetch: fetchImpl,
    assetManifest,
    loader,
    bundle: source.manifest,
  };
}
