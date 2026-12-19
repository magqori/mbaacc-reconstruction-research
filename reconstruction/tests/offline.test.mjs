import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  AssetLoader,
  CacheChunkStorage,
  DirectoryChunkStorage,
  IndexedDbChunkStorage,
  MemoryChunkStorage,
  MemoryMetadataStore,
  OfflineBundleIndex,
  OfflineDiagnostics,
  OfflineError,
  OfflineSource,
  OpfsChunkStorage,
  createOfflineBundleFromFiles,
  createOfflineFetch,
  exportOfflineBundleToDirectory,
  importOfflineBundleFromDirectory,
  importOfflineBundleFromFile,
  inspectOfflineInstall,
  installOfflineBundle,
  installStateKey,
  loadInstalledOfflineBundle,
  loadOfflineAssetLoader,
  parseByteRangeHeader,
  parseBgList,
  parseOfflineBundleManifest,
  repairOfflineInstall,
  resolveLogicalBundlePath,
  selectOfflineStorage,
  sha256HexBytes,
  buildStageRegistry,
  validateOfflineBundleManifest,
  writeFileAtomicToDirectory,
} from '../dist/index.js';
import { buildOfflineRelease, selectProfileRecord } from '../scripts/build-offline-bundle.mjs';
import {
  preflightRelease as preflightReleaseScript,
  resolveCloudflareAuth,
  resolveWranglerOAuthCredentials,
  uploadReleaseToCloudflare as uploadReleaseScript,
} from '../scripts/deploy-cloudflare.mjs';
import { projectPath, readProject, readProjectJson, readProjectText } from './helpers.mjs';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function makeFetchResponse(status, body = new Uint8Array(0), headers = {}) {
  const bytes = body instanceof Uint8Array ? body : new Uint8Array(body);
  const normalized = new Map(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), String(value)]));
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name) => normalized.get(name.toLowerCase()) ?? null },
    arrayBuffer: async () => bytes.slice().buffer,
  };
}

function makeBundleFetch(bundle, options = {}) {
  const requests = [];
  if (options.failAt !== undefined) {
    const originalFetch = options.fetch;
    if (originalFetch) {
      return { requests };
    }
  }
  const fetchImpl = async (url, init = {}) => {
    const requestUrl = new URL(url);
    const headers = init.headers ?? {};
    const range = Object.entries(headers).find(([name]) => name.toLowerCase() === 'range')?.[1] ?? null;
    requests.push({ url: requestUrl.href, pathname: requestUrl.pathname, headers: { ...headers }, range });
    if (options.failAt === requests.length - 1) {
      throw new Error('simulated network failure');
    }
    const chunk = bundle.manifest.chunks.find((entry) => requestUrl.pathname.endsWith(entry.path));
    if (!chunk) {
      return makeFetchResponse(404);
    }
    if (options.corruptChunk === chunk.index) {
      const corrupted = bundle.chunks[chunk.index].slice();
      corrupted[0] ^= 0xff;
      return makeFetchResponse(200, corrupted, { 'Content-Length': String(corrupted.length) });
    }
    return makeFetchResponse(200, bundle.chunks[chunk.index], {
      'Content-Length': String(bundle.chunks[chunk.index].length),
      'Content-Type': 'application/octet-stream',
    });
  };
  return { fetch: fetchImpl, requests };
}

function makeStoreBackedByBundle(bundle) {
  return {
    async readChunk(bundleId, index) {
      assert.equal(bundleId, bundle.manifest.bundleId);
      return bundle.chunks[index].slice();
    },
  };
}

async function makeExternalIndexBundle(files, chunkSize = 16) {
  const base = await createOfflineBundleFromFiles(files, {
    chunkSize: 1000000,
    createdAt: '2026-12-17T00:00:00.000Z',
    profile: 'external',
  });
  const realBytes = concatBytes(base.chunks);
  const fileIndexBytes = encoder.encode(JSON.stringify({ files: base.manifest.files }));
  const combined = concatBytes([realBytes, fileIndexBytes]);
  const chunks = [];
  const descriptors = [];
  let offset = 0;
  for (let index = 0; offset < combined.length; index += 1) {
    const size = Math.min(chunkSize, combined.length - offset);
    const bytes = combined.slice(offset, offset + size);
    chunks.push(bytes);
    descriptors.push({
      index,
      path: `releases/${base.manifest.bundleId}/chunks/${String(index).padStart(6, '0')}.bin`,
      offset,
      size,
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    });
    offset += size;
  }
  const externalManifest = {
    ...base.manifest,
    chunkSize,
    totalBytes: combined.length,
    chunks: descriptors,
    fileIndex: {
      path: `releases/${base.manifest.bundleId}/files.json`,
      bundleOffset: realBytes.length,
      size: fileIndexBytes.length,
      sha256: crypto.createHash('sha256').update(fileIndexBytes).digest('hex'),
    },
  };
  delete externalManifest.files;
  validateOfflineBundleManifest(externalManifest);
  return { manifest: externalManifest, chunks };
}

class FakeWritableFile {
  constructor(directory, name, failWrite = false) {
    this.directory = directory;
    this.name = name;
    this.failWrite = failWrite;
    this.pending = new Uint8Array(0);
  }
}

class FakeDirectoryHandle {
  constructor(name = 'root', options = {}) {
    this.kind = 'directory';
    this.name = name;
    this.directories = new Map();
    this.files = new Map();
    this.handles = new Map();
    this.failNames = new Set(options.failNames ?? []);
  }

  async getDirectoryHandle(name, { create = false } = {}) {
    if (this.directories.has(name)) return this.directories.get(name);
    if (!create) {
      const error = new Error(`missing directory ${name}`);
      error.name = 'NotFoundError';
      throw error;
    }
    const child = new FakeDirectoryHandle(name);
    this.directories.set(name, child);
    return child;
  }

  async getFileHandle(name, { create = false } = {}) {
    if (this.handles.has(name)) return this.handles.get(name);
    if (!create && !this.files.has(name)) {
      const error = new Error(`missing file ${name}`);
      error.name = 'NotFoundError';
      throw error;
    }
    const directory = this;
    const handle = {
      kind: 'file',
      name,
      async createWritable() {
        const chunks = [];
        return {
          async write(value) {
            if (directory.failNames.has(name)) {
              throw new Error(`forced write failure for ${name}`);
            }
            chunks.push(Buffer.from(value));
          },
          async close() {
            directory.files.set(name, Buffer.concat(chunks));
            directory.handles.set(name, handle);
          },
        };
      },
      async getFile() {
        const bytes = directory.files.get(name);
        if (!bytes) {
          const error = new Error(`missing file ${name}`);
          error.name = 'NotFoundError';
          throw error;
        }
        return {
          size: bytes.length,
          async arrayBuffer() {
            return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
          },
        };
      },
      async move(destination) {
        const source = directory.files.get(name);
        if (!source) {
          const error = new Error(`missing file ${name}`);
          error.name = 'NotFoundError';
          throw error;
        }
        let targetDirectory = directory;
        let targetName = name;
        if (typeof destination === 'string') {
          targetName = destination;
        } else {
          targetDirectory = destination;
          targetName = arguments[1];
        }
        targetDirectory.files.set(targetName, source);
        directory.files.delete(name);
        directory.handles.delete(name);
        targetDirectory.handles.delete(targetName);
      },
    };
    this.handles.set(name, handle);
    return handle;
  }

  async removeEntry(name, options = {}) {
    if (this.handles.has(name) && !this.files.has(name)) {
      this.handles.delete(name);
      return;
    }
    if (this.files.has(name)) {
      this.files.delete(name);
      this.handles.delete(name);
      return;
    }
    if (this.directories.has(name)) {
      if (options.recursive) {
        this.directories.delete(name);
        return;
      }
      throw new Error('directory not empty');
    }
    const error = new Error(`missing entry ${name}`);
    error.name = 'NotFoundError';
    throw error;
  }

  async *keys() {
    yield* this.files.keys();
    yield* this.directories.keys();
  }
}

test('offline bundle packing is deterministic, validates hashes, and rejects unsafe manifests', async () => {
  const files = [
    { path: 'zeta.bin', bytes: encoder.encode('0123456789') },
    { path: 'alpha/sample.txt', bytes: encoder.encode('hello offline bundle') },
  ];
  const first = await createOfflineBundleFromFiles(files, {
    chunkSize: 7,
    createdAt: '2026-12-17T00:00:00.000Z',
    profile: 'unit',
  });
  const second = await createOfflineBundleFromFiles(files.slice().reverse(), {
    chunkSize: 7,
    createdAt: '2026-12-17T00:00:00.000Z',
    profile: 'unit',
  });
  assert.equal(first.manifest.bundleId, second.manifest.bundleId);
  assert.deepEqual(first.manifest, second.manifest);
  assert.equal(first.chunks.length, 5);
  assert.deepEqual(first.chunks.map((chunk) => chunk.length), [7, 7, 7, 7, 2]);
  assert.equal(first.manifest.totalBytes, 30);
  assert.equal(first.manifest.files[0].path, 'alpha/sample.txt');
  assert.equal(first.manifest.files[1].path, 'zeta.bin');
  assert.equal(decoder.decode(concatBytes(first.chunks)), 'hello offline bundle0123456789');
  assert.deepEqual(validateOfflineBundleManifest(first.manifest), first.manifest);
  for (const chunk of first.manifest.chunks) {
    assert.equal(crypto.createHash('sha256').update(first.chunks[chunk.index]).digest('hex'), chunk.sha256);
  }
  const differentChunkSize = await createOfflineBundleFromFiles(files, {
    chunkSize: 8,
    createdAt: '2026-12-17T00:00:00.000Z',
    profile: 'unit',
  });
  assert.notEqual(differentChunkSize.manifest.bundleId, first.manifest.bundleId);
  await assert.rejects(
    () => createOfflineBundleFromFiles([{ path: '../escape.bin', bytes: encoder.encode('x') }]),
    (error) => error instanceof OfflineError && error.code === 'manifest-invalid',
  );
  await assert.rejects(
    () => createOfflineBundleFromFiles([{ path: '/absolute.bin', bytes: encoder.encode('x') }]),
    (error) => error instanceof OfflineError && error.code === 'manifest-invalid',
  );
  await assert.rejects(
    () => createOfflineBundleFromFiles([
      { path: 'same.bin', bytes: encoder.encode('a') },
      { path: 'SAME.bin', bytes: encoder.encode('b') },
    ]),
    (error) => error instanceof OfflineError && error.code === 'bundle-invalid',
  );

  const broken = structuredClone(first.manifest);
  broken.chunks[0].offset = 1;
  assert.throws(() => validateOfflineBundleManifest(broken), (error) => error.code === 'manifest-invalid');
  const overlapping = structuredClone(first.manifest);
  overlapping.files[1].bundleOffset = overlapping.files[0].bundleOffset;
  assert.throws(() => validateOfflineBundleManifest(overlapping), (error) => error.code === 'manifest-invalid');
  const oversizedChunk = structuredClone(first.manifest);
  oversizedChunk.chunkSize = 26 * 1024 * 1024;
  assert.throws(() => validateOfflineBundleManifest(oversizedChunk), (error) => error.code === 'manifest-invalid');
  const unsupported = structuredClone(first.manifest);
  unsupported.schema = 'other-schema';
  assert.throws(() => validateOfflineBundleManifest(unsupported), (error) => error.code === 'manifest-invalid');
  assert.throws(
    () => resolveLogicalBundlePath('%2e%2e%2fsecret.txt', 'https://offline.invalid/'),
    (error) => error.code === 'manifest-invalid',
  );
});

test('offline source serves files and exact 206 ranges across chunk boundaries without network access', async () => {
  const files = [
    { path: 'extracted/raw/test/payload.bin', bytes: Uint8Array.from({ length: 50 }, (_, index) => index) },
    { path: 'extracted/raw/日本語/unicode.txt', bytes: encoder.encode('unicode-path-ok') },
  ];
  const bundle = await createOfflineBundleFromFiles(files, { chunkSize: 9, createdAt: '2026-12-17T00:00:00.000Z' });
  const store = makeStoreBackedByBundle(bundle);
  const source = await OfflineSource.open({
    manifest: bundle.manifest,
    store,
    baseUrl: 'https://offline.invalid/',
  });
  const originalFetch = globalThis.fetch;
  let networkCalls = 0;
  globalThis.fetch = async () => {
    networkCalls += 1;
    throw new Error('offline source must not call network fetch');
  };
  try {
    const full = await source.fetch('https://offline.invalid/extracted/raw/test/payload.bin');
    assert.equal(full.status, 200);
    assert.equal(full.ok, true);
    assert.equal(full.headers.get('content-length'), '50');
    assert.equal(full.headers.get('accept-ranges'), 'bytes');
    assert.equal(full.headers.get('content-type'), 'application/octet-stream');
    assert.deepEqual(new Uint8Array(await full.arrayBuffer()), files[0].bytes);

    const range = await source.fetch('https://offline.invalid/extracted/raw/test/payload.bin', {
      headers: { Range: 'bytes=7-23' },
    });
    assert.equal(range.status, 206);
    assert.equal(range.headers.get('content-range'), 'bytes 7-23/50');
    assert.equal(range.headers.get('content-length'), '17');
    assert.deepEqual(range.bytes(), files[0].bytes.slice(7, 24));

    const openEnded = await source.fetch('https://offline.invalid/extracted/raw/test/payload.bin', {
      headers: { range: 'bytes=44-' },
    });
    assert.equal(openEnded.status, 206);
    assert.equal(openEnded.headers.get('content-range'), 'bytes 44-49/50');
    assert.deepEqual(openEnded.bytes(), files[0].bytes.slice(44));

    const suffix = await source.fetch('https://offline.invalid/extracted/raw/test/payload.bin', {
      headers: { Range: 'bytes=-5' },
    });
    assert.equal(suffix.status, 206);
    assert.deepEqual(suffix.bytes(), files[0].bytes.slice(-5));

    const unicode = await source.fetch(`https://offline.invalid/extracted/raw/${encodeURIComponent('日本語')}/unicode.txt`);
    assert.equal(unicode.status, 200);
    assert.equal(decoder.decode(unicode.bytes()), 'unicode-path-ok');

    const invalid = await source.fetch('https://offline.invalid/extracted/raw/test/payload.bin', {
      headers: { Range: 'bytes=100-200' },
    });
    assert.equal(invalid.status, 416);
    assert.equal(invalid.headers.get('content-range'), 'bytes */50');
    const malformed = await source.fetch('https://offline.invalid/extracted/raw/test/payload.bin', {
      headers: { Range: 'items=0-1' },
    });
    assert.equal(malformed.status, 416);
    const missing = await source.fetch('https://offline.invalid/no/such/file.bin');
    assert.equal(missing.status, 404);
    const unsafe = await source.fetch('https://offline.invalid/%2e%2e%2fsecret.txt');
    assert.equal(unsafe.status, 400);
    assert.equal(networkCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.deepEqual(parseByteRangeHeader('bytes=0-0', 1), { start: 0, end: 0 });
  assert.equal(parseByteRangeHeader('bytes=5-3', 10), 'invalid');
  assert.equal(parseByteRangeHeader('bytes=0-1,3-4', 10), 'invalid');
  assert.equal(parseByteRangeHeader('bytes=10-', 10), 'unsatisfiable');
});

test('offline source validates chunks, supports external file indexes, and returns typed errors', async () => {
  const files = [
    { path: 'a.txt', bytes: encoder.encode('alpha') },
    { path: 'b/c.bin', bytes: Uint8Array.from({ length: 30 }, (_, index) => (index * 3) & 0xff) },
  ];
  const external = await makeExternalIndexBundle(files, 16);
  const externalSource = await OfflineSource.open({
    manifest: external.manifest,
    store: makeStoreBackedByBundle(external),
    baseUrl: 'https://offline.invalid/',
  });
  assert.equal(externalSource.index.files.length, files.length);
  assert.equal(decoder.decode(await externalSource.readFile('a.txt')), 'alpha');
  const range = await externalSource.fetch('https://offline.invalid/b/c.bin', { headers: { Range: 'bytes=13-27' } });
  assert.equal(range.status, 206);
  assert.deepEqual(range.bytes(), files[1].bytes.slice(13, 28));

  const corruptHeapStore = {
    async readChunk(bundleId, index) {
      const bytes = external.chunks[index].slice();
      bytes[0] ^= 0xff;
      return bytes;
    },
  };
  await assert.rejects(
    () => OfflineSource.open({
      manifest: external.manifest,
      store: corruptHeapStore,
      baseUrl: 'https://offline.invalid/',
    }),
    (error) => error instanceof OfflineError && error.code === 'chunk-hash-mismatch',
  );

  const inlineBundle = await createOfflineBundleFromFiles(files, {
    chunkSize: 9,
    createdAt: '2026-12-17T00:00:00.000Z',
    profile: 'inline-errors',
  });
  const inlineCorruptStore = {
    async readChunk(bundleId, index) {
      const bytes = inlineBundle.chunks[index].slice();
      bytes[0] ^= 0xff;
      return bytes;
    },
  };
  const corruptSource = await OfflineSource.open({
    manifest: inlineBundle.manifest,
    store: inlineCorruptStore,
    baseUrl: 'https://offline.invalid/',
  });
  await assert.rejects(
    () => corruptSource.fetch('https://offline.invalid/a.txt'),
    (error) => error instanceof OfflineError && error.code === 'chunk-hash-mismatch',
  );

  const shortStore = {
    async readChunk() {
      return new Uint8Array(1);
    },
  };
  const shortSource = await OfflineSource.open({
    manifest: inlineBundle.manifest,
    store: shortStore,
    baseUrl: 'https://offline.invalid/',
  });
  await assert.rejects(
    () => shortSource.fetch('https://offline.invalid/a.txt'),
    (error) => error instanceof OfflineError && error.code === 'chunk-size-mismatch',
  );

  const missingStore = {
    async readChunk() {
      const error = new Error('missing chunk');
      error.name = 'NotFoundError';
      throw error;
    },
  };
  const missingSource = await OfflineSource.open({
    manifest: inlineBundle.manifest,
    store: missingStore,
    baseUrl: 'https://offline.invalid/',
  });
  await assert.rejects(
    () => missingSource.fetch('https://offline.invalid/a.txt'),
    (error) => error instanceof OfflineError && error.code === 'chunk-missing',
  );
});

test('installed offline bundle loads a retail character and stage through AssetLoader with zero network calls', async () => {
  const manifest = readProjectJson('reconstruction', 'assets', 'asset_manifest.json');
  const wanted = new Set([
    'data/p_arc_d.cg',
    'data/p_arc_D.HA6',
    'data/p_arc_D.pal',
    'data/p_arc_D.pat',
    'bg/bg03.dat',
    'bg/BgList.ini',
  ]);
  const records = manifest.files.filter((record) => wanted.has(record.path));
  assert.equal(records.length, wanted.size);
  const filteredManifest = { ...manifest, files: records };
  const bundleFiles = [];
  for (const record of records) {
    bundleFiles.push({ path: record.raw_file, bytes: readProject(...record.raw_file.split('/')), kind: record.category });
    for (const image of record.converted_pngs ?? []) {
      bundleFiles.push({ path: image.path, bytes: readProject(...image.path.split('/')), kind: image.category });
    }
  }
  const manifestBytes = encoder.encode(JSON.stringify(filteredManifest));
  bundleFiles.push({
    path: 'reconstruction/assets/asset_manifest.json',
    bytes: manifestBytes,
    kind: 'asset-manifest',
  });
  const bundle = await createOfflineBundleFromFiles(bundleFiles, {
    chunkSize: 1024 * 1024,
    profile: 'retail-subset',
    createdAt: '2026-12-17T00:00:00.000Z',
    assetManifestPath: 'reconstruction/assets/asset_manifest.json',
  });
  const storage = new MemoryChunkStorage();
  const metadataStore = new MemoryMetadataStore();
  const fake = makeBundleFetch(bundle);
  await installOfflineBundle({
    manifest: bundle.manifest,
    storage,
    metadataStore,
    fetch: fake.fetch,
    baseUrl: 'https://example.test/',
    requestPersist: false,
    retries: 0,
    concurrency: 2,
  });
  assert.equal(fake.requests.length, bundle.manifest.chunks.length);
  assert.ok(fake.requests.every((request) => request.range === null));

  const originalFetch = globalThis.fetch;
  let networkCalls = 0;
  globalThis.fetch = async () => {
    networkCalls += 1;
    throw new Error('network fetch must not be called');
  };
  try {
    const runtime = await loadOfflineAssetLoader({
      manifest: bundle.manifest,
      store: storage,
      baseUrl: 'https://offline.invalid/',
      enableWorker: false,
    });
    const characters = await runtime.loader.resolveCharacters();
    assert.equal(characters.length, 1);
    const character = await runtime.loader.findCharacter('p_arc_d');
    assert.equal(character.cg.path, 'data/p_arc_d.cg');
    assert.equal(character.pal.path, 'data/p_arc_D.pal');
    assert.equal(character.pat.path, 'data/p_arc_D.pat');
    const ha6 = await runtime.loader.loadHa6(character.ha6[0] ?? character.cg);
    assert.equal(ha6.data.file.records.length, 1000);
    const pat = await runtime.loader.loadPat(character.pat);
    assert.ok(pat.data.file.patterns.length > 0);
    const pal = await runtime.loader.loadPal(character.pal);
    assert.equal(pal.data.file.count, 64);
    const cg = await runtime.loader.loadCg(character.cg);
    assert.ok(cg.data.length >= 18);

    const stages = await runtime.loader.resolveStages();
    assert.equal(stages.length, 1);
    const stage = await runtime.loader.findStage('bg03');
    assert.equal(stage.id, 3);
    assert.equal(stage.images.length, 2);
    const png = await runtime.loader.loadImagePng(stage.record, 0);
    assert.ok(png.info.info.width > 0);
    assert.equal(png.provenance.source, 'converted-png');
    assert.equal(networkCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('installer downloads only complete chunks, verifies hashes, and reports progress metadata', async () => {
  const files = [
    { path: 'one.txt', bytes: encoder.encode('one-one-one-one') },
    { path: 'two.bin', bytes: Uint8Array.from({ length: 32 }, (_, index) => index) },
  ];
  const bundle = await createOfflineBundleFromFiles(files, {
    chunkSize: 12,
    createdAt: '2026-12-17T00:00:00.000Z',
    profile: 'install',
  });
  const storage = new MemoryChunkStorage();
  const metadataStore = new MemoryMetadataStore();
  const fake = makeBundleFetch(bundle);
  const progressEvents = [];
  const result = await installOfflineBundle({
    manifest: bundle.manifest,
    storage,
    metadataStore,
    fetch: fake.fetch,
    baseUrl: 'https://example.test/',
    requestPersist: false,
    concurrency: 3,
    retries: 0,
    onProgress: (progress) => progressEvents.push(progress),
  });
  assert.equal(result.completedChunks, bundle.manifest.chunks.length);
  assert.equal(result.downloadedChunks, bundle.manifest.chunks.length);
  assert.equal(result.skippedChunks, 0);
  assert.equal(result.downloadedBytes, bundle.manifest.totalBytes);
  assert.equal(result.resumed, false);
  assert.equal(fake.requests.length, bundle.manifest.chunks.length);
  assert.ok(fake.requests.every((request) => request.headers.Range === undefined && request.headers.range === undefined));
  assert.ok(fake.requests.every((request) => request.url.startsWith('https://example.test/releases/')));
  assert.equal(await metadataStore.get('activeBundleId'), bundle.manifest.bundleId);
  const state = await metadataStore.get(installStateKey(bundle.manifest.bundleId));
  assert.equal(state.status, 'complete');
  assert.equal(Object.keys(state.completed).length, bundle.manifest.chunks.length);
  assert.ok(progressEvents.some((event) => event.phase === 'checking'));
  assert.ok(progressEvents.some((event) => event.phase === 'downloading'));
  assert.equal(progressEvents.at(-1).phase, 'complete');
  const inspection = await inspectOfflineInstall(bundle.manifest, storage, { verifyHashes: true });
  assert.equal(inspection.ok, true);
  assert.equal(inspection.status, 'installed');
});

test('installer resumes interrupted work without refetching verified chunks', async () => {
  const bytes = Uint8Array.from({ length: 40 }, (_, index) => index + 1);
  const bundle = await createOfflineBundleFromFiles([{ path: 'resume.bin', bytes }], {
    chunkSize: 10,
    createdAt: '2026-12-17T00:00:00.000Z',
    profile: 'resume',
  });
  assert.equal(bundle.manifest.chunks.length, 4);
  const storage = new MemoryChunkStorage();
  const metadataStore = new MemoryMetadataStore();
  const controller = new AbortController();
  const firstFetch = makeBundleFetch(bundle);
  await assert.rejects(
    () => installOfflineBundle({
      manifest: bundle.manifest,
      storage,
      metadataStore,
      fetch: firstFetch.fetch,
      baseUrl: 'https://example.test/',
      requestPersist: false,
      concurrency: 1,
      retries: 0,
      signal: controller.signal,
      onProgress: (progress) => {
        if (progress.message?.startsWith('Completed chunk 2/') || progress.message?.includes('Completed chunk 2/')) {
          controller.abort();
        }
        if (progress.completedChunks === 2 && progress.message?.includes('Completed chunk')) {
          controller.abort();
        }
      },
    }),
    (error) => error instanceof OfflineError && error.code === 'aborted',
  );
  assert.equal(firstFetch.requests.length, 2);
  assert.equal(await storage.hasChunk(bundle.manifest.bundleId, 0), true);
  assert.equal(await storage.hasChunk(bundle.manifest.bundleId, 1), true);
  assert.equal(await storage.hasChunk(bundle.manifest.bundleId, 2), false);
  const interruptedState = await metadataStore.get(installStateKey(bundle.manifest.bundleId));
  assert.equal(interruptedState.status, 'interrupted');
  assert.equal(Object.keys(interruptedState.completed).length, 2);
  assert.equal(await metadataStore.get('activeBundleId'), undefined);

  const secondFetch = makeBundleFetch(bundle);
  const resumed = await installOfflineBundle({
    manifest: bundle.manifest,
    storage,
    metadataStore,
    fetch: secondFetch.fetch,
    baseUrl: 'https://example.test/',
    requestPersist: false,
    concurrency: 2,
    retries: 0,
  });
  assert.equal(resumed.skippedChunks, 2);
  assert.equal(resumed.downloadedChunks, 2);
  assert.equal(resumed.resumed, true);
  assert.equal(secondFetch.requests.length, 2);
  assert.deepEqual(secondFetch.requests.map((request) => request.pathname.split('/').at(-1)), ['000002.bin', '000003.bin']);
  assert.deepEqual(await storage.readChunk(bundle.manifest.bundleId, 0), bytes.slice(0, 10));
  assert.deepEqual(await storage.readChunk(bundle.manifest.bundleId, 3), bytes.slice(30, 40));
});

test('installer rejects hash mismatches, quota errors, and oversized chunks before committing bad data', async () => {
  const bundle = await createOfflineBundleFromFiles([{ path: 'bad.bin', bytes: Uint8Array.from({ length: 30 }, (_, index) => index) }], {
    chunkSize: 10,
    createdAt: '2026-12-17T00:00:00.000Z',
    profile: 'errors',
  });
  const badFetch = makeBundleFetch(bundle, { corruptChunk: 1 });
  const hashStorage = new MemoryChunkStorage();
  const hashMetadata = new MemoryMetadataStore();
  await assert.rejects(
    () => installOfflineBundle({
      manifest: bundle.manifest,
      storage: hashStorage,
      metadataStore: hashMetadata,
      fetch: badFetch.fetch,
      baseUrl: 'https://example.test/',
      requestPersist: false,
      concurrency: 1,
      retries: 0,
    }),
    (error) => error.code === 'chunk-download-failed' && error.details.lastError.code === 'chunk-hash-mismatch',
  );
  assert.equal(await hashStorage.hasChunk(bundle.manifest.bundleId, 1), false);
  assert.equal(await hashMetadata.get('activeBundleId'), undefined);
  assert.equal((await hashMetadata.get(installStateKey(bundle.manifest.bundleId))).status, 'error');

  const quotaStorage = new MemoryChunkStorage({ maxBytes: 10 });
  const quotaMetadata = new MemoryMetadataStore();
  const quotaFetch = makeBundleFetch(bundle);
  await assert.rejects(
    () => installOfflineBundle({
      manifest: bundle.manifest,
      storage: quotaStorage,
      metadataStore: quotaMetadata,
      fetch: quotaFetch.fetch,
      baseUrl: 'https://example.test/',
      requestPersist: false,
      concurrency: 1,
      retries: 0,
    }),
    (error) => error.code === 'quota-exceeded',
  );
  assert.equal(await quotaMetadata.get('activeBundleId'), undefined);
  assert.equal((await quotaMetadata.get(installStateKey(bundle.manifest.bundleId))).status, 'quota-exceeded');

  const oversized = structuredClone(bundle.manifest);
  oversized.chunks[0].size += 1;
  await assert.rejects(
    () => installOfflineBundle({
      manifest: oversized,
      storage: new MemoryChunkStorage(),
      metadataStore: new MemoryMetadataStore(),
      fetch: makeBundleFetch(bundle).fetch,
      requestPersist: false,
    }),
    (error) => error.code === 'manifest-invalid' || error.code === 'chunk-too-large',
  );
  await assert.rejects(
    () => installOfflineBundle({
      manifest: bundle.manifest,
      storage: new MemoryChunkStorage(),
      metadataStore: new MemoryMetadataStore(),
      fetch: makeBundleFetch(bundle).fetch,
      requestPersist: false,
      maxChunkBytes: 8,
    }),
    (error) => error.code === 'chunk-too-large',
  );
});

test('inspection detects missing and corrupt chunks and repair refetches only damaged chunks', async () => {
  const bytes = Uint8Array.from({ length: 50 }, (_, index) => (index * 7) & 0xff);
  const bundle = await createOfflineBundleFromFiles([{ path: 'repair.bin', bytes }], {
    chunkSize: 10,
    createdAt: '2026-12-17T00:00:00.000Z',
    profile: 'repair',
  });
  const storage = new MemoryChunkStorage();
  const metadataStore = new MemoryMetadataStore();
  const initialFetch = makeBundleFetch(bundle);
  await installOfflineBundle({
    manifest: bundle.manifest,
    storage,
    metadataStore,
    fetch: initialFetch.fetch,
    baseUrl: 'https://example.test/',
    requestPersist: false,
    retries: 0,
  });
  await storage.removeChunk(bundle.manifest.bundleId, 1);
  const corruptKey = `${bundle.manifest.bundleId}:${String(2).padStart(6, '0')}`;
  const corruptBytes = storage.chunks.get(corruptKey).slice();
  corruptBytes[0] ^= 0xff;
  storage.chunks.set(corruptKey, corruptBytes);
  const inspection = await inspectOfflineInstall(bundle.manifest, storage, { verifyHashes: true });
  assert.equal(inspection.ok, false);
  assert.equal(inspection.status, 'corrupt');
  assert.deepEqual(inspection.missingChunks, [1]);
  assert.deepEqual(inspection.corruptChunks, [2]);

  const repairFetch = makeBundleFetch(bundle);
  const repaired = await repairOfflineInstall({
    manifest: bundle.manifest,
    storage,
    metadataStore,
    fetch: repairFetch.fetch,
    baseUrl: 'https://example.test/',
    requestPersist: false,
    retries: 0,
    concurrency: 2,
  });
  assert.equal(repaired.downloadedChunks, 2);
  assert.equal(repairFetch.requests.length, 2);
  assert.deepEqual(repairFetch.requests.map((request) => request.pathname.split('/').at(-1)).sort(), ['000001.bin', '000002.bin']);
  const after = await inspectOfflineInstall(bundle.manifest, storage, { verifyHashes: true });
  assert.equal(after.ok, true);

  await storage.removeChunk(bundle.manifest.bundleId, 0);
  await assert.rejects(
    () => loadInstalledOfflineBundle({ storage, metadataStore }),
    (error) => error.code === 'install-incomplete',
  );
  const incomplete = await loadInstalledOfflineBundle({ storage, metadataStore, allowIncomplete: true });
  assert.equal(incomplete.inspection.ok, false);
  assert.deepEqual(incomplete.inspection.missingChunks, [0]);
});

test('storage selection probes OPFS first and falls through quota, folder, small-pack, and session options', async () => {
  class ProbeFailStorage extends MemoryChunkStorage {
    constructor(kind, options = {}) {
      super({ kind, ...options });
    }
    async probe() {
      return { kind: this.kind, available: false, persistent: false, code: 'forced-unavailable', reason: 'test probe failure' };
    }
  }
  const directorySelection = await selectOfflineStorage({
    manifest: { totalBytes: 40 },
    createOpfsStorage: () => new ProbeFailStorage('opfs'),
    createDirectoryStorage: () => new MemoryChunkStorage({ kind: 'directory', persistent: true }),
    createIndexedDbStorage: () => null,
    createCacheStorage: () => null,
    createMemoryStorage: () => new MemoryChunkStorage({ kind: 'memory' }),
    requestPersist: false,
    estimate: () => ({ usage: 0, quota: 1000 }),
  });
  assert.equal(directorySelection.storage.kind, 'directory');
  assert.equal(directorySelection.persistent, true);
  assert.equal(directorySelection.sessionOnly, false);
  assert.ok(directorySelection.attempts.some((attempt) => attempt.kind === 'opfs' && attempt.code === 'forced-unavailable'));

  const sessionSelection = await selectOfflineStorage({
    manifest: { totalBytes: 40 },
    createOpfsStorage: () => new ProbeFailStorage('opfs'),
    createDirectoryStorage: () => null,
    createIndexedDbStorage: () => new ProbeFailStorage('indexeddb'),
    createCacheStorage: () => new ProbeFailStorage('cache'),
    createMemoryStorage: () => new MemoryChunkStorage({ kind: 'memory', maxBytes: 100 }),
    requestPersist: false,
    allowSessionFallback: true,
    estimate: () => ({ usage: 0, quota: 1000 }),
  });
  assert.equal(sessionSelection.storage.kind, 'memory');
  assert.equal(sessionSelection.sessionOnly, true);

  await assert.rejects(
    () => selectOfflineStorage({
      manifest: { totalBytes: 40 },
      createOpfsStorage: () => new ProbeFailStorage('opfs'),
      createDirectoryStorage: () => null,
      createIndexedDbStorage: () => new ProbeFailStorage('indexeddb'),
      createCacheStorage: () => new ProbeFailStorage('cache'),
      requestPersist: false,
      allowSessionFallback: false,
      estimate: () => ({ usage: 0, quota: 1000 }),
    }),
    (error) => error.code === 'storage-unavailable' && error.details.attempts.length >= 3,
  );

  const quotaSelection = await selectOfflineStorage({
    manifest: { totalBytes: 40 },
    createOpfsStorage: () => new MemoryChunkStorage({ kind: 'opfs' }),
    createDirectoryStorage: () => new MemoryChunkStorage({ kind: 'directory', persistent: true }),
    requestPersist: false,
    estimate: () => ({ usage: 0, quota: 10 }),
  });
  assert.equal(quotaSelection.storage.kind, 'directory');
  assert.ok(quotaSelection.attempts.some((attempt) => attempt.kind === 'opfs' && attempt.code === 'quota-insufficient'));

  const persisted = await selectOfflineStorage({
    manifest: { totalBytes: 40 },
    createOpfsStorage: () => new MemoryChunkStorage({ kind: 'opfs' }),
    requestPersist: true,
    persist: async () => true,
    estimate: () => ({ usage: 0, quota: 1000 }),
  });
  assert.equal(persisted.storage.kind, 'opfs');
  assert.equal(persisted.persistent, true);

  const browserlessIndexedDb = await new IndexedDbChunkStorage().probe();
  assert.equal(browserlessIndexedDb.available, false);
  const browserlessCache = await new CacheChunkStorage().probe();
  assert.equal(browserlessCache.available, false);
});

test('atomic directory writes and OPFS-style storage leave no temporary files behind', async () => {
  const root = new FakeDirectoryHandle('root');
  const storage = new OpfsChunkStorage({ rootHandle: root, rootName: 'mbaacc-offline' });
  const capability = await storage.probe();
  assert.equal(capability.available, true);
  assert.equal(capability.atomic, true);
  const bytes = encoder.encode('atomic-write-bytes');
  await storage.writeChunk('bundle-a', 0, bytes);
  assert.equal(await storage.hasChunk('bundle-a', 0), true);
  assert.deepEqual(await storage.readChunk('bundle-a', 0), bytes);
  const bundle = await createOfflineBundleFromFiles([{ path: 'a.txt', bytes }], {
    chunkSize: 8,
    profile: 'atomic',
    createdAt: '2026-12-17T00:00:00.000Z',
  });
  await storage.writeBundleIndex(bundle.manifest.bundleId, bundle.manifest);
  assert.equal((await storage.readBundleIndex(bundle.manifest.bundleId)).bundleId, bundle.manifest.bundleId);
  assert.deepEqual(await storage.listBundles(), ['bundle-a', bundle.manifest.bundleId].sort());
  const base = root.directories.get('mbaacc-offline');
  const bundles = base.directories.get('bundles');
  const bundleDir = bundles.directories.get('bundle-a');
  const chunkFiles = Array.from(bundleDir.directories.get('chunks').files.keys());
  assert.deepEqual(chunkFiles, ['000000.bin']);

  const failingRoot = new FakeDirectoryHandle('failing');
  const originalGetFileHandle = failingRoot.getFileHandle.bind(failingRoot);
  failingRoot.getFileHandle = async (name, options) => {
    const handle = await originalGetFileHandle(name, options);
    if (options?.create) {
      handle.createWritable = async () => ({
        async write() {
          throw new Error('simulated disk failure during temporary write');
        },
        async close() {},
      });
    }
    return handle;
  };
  await assert.rejects(
    () => writeFileAtomicToDirectory(failingRoot, 'target.bin', bytes),
    (error) => error.code === 'storage-write-failed',
  );
  assert.equal(failingRoot.files.has('target.bin'), false);
  assert.equal(Array.from(failingRoot.files.keys()).some((name) => name.includes('.tmp-')), false);

  const directoryStorage = new DirectoryChunkStorage({ directoryHandle: new FakeDirectoryHandle('user-folder') });
  const directoryCapability = await directoryStorage.probe();
  assert.equal(directoryCapability.available, true);
  assert.equal(directoryCapability.kind, 'directory');
  assert.equal(directoryCapability.persistent, true);
});

test('folder and single-file backups export and import with full hash verification', async () => {
  const bytes = Uint8Array.from({ length: 64 }, (_, index) => (index * 11) & 0xff);
  const bundle = await createOfflineBundleFromFiles([{ path: 'backup/data.bin', bytes }], {
    chunkSize: 16,
    profile: 'backup',
    createdAt: '2026-12-17T00:00:00.000Z',
  });
  const sourceStorage = new MemoryChunkStorage();
  const sourceMetadata = new MemoryMetadataStore();
  const fetchImpl = makeBundleFetch(bundle).fetch;
  await installOfflineBundle({
    manifest: bundle.manifest,
    storage: sourceStorage,
    metadataStore: sourceMetadata,
    fetch: fetchImpl,
    baseUrl: 'https://example.test/',
    requestPersist: false,
    retries: 0,
  });
  const backupRoot = new FakeDirectoryHandle('backup-folder');
  const exported = await exportOfflineBundleToDirectory({
    manifest: bundle.manifest,
    storage: sourceStorage,
    directoryHandle: backupRoot,
    verifyChunks: true,
  });
  assert.equal(exported.chunks, bundle.manifest.chunks.length);
  assert.equal(exported.rootPath, `mbaacc-offline/bundles/${bundle.manifest.bundleId}`);

  const importedStorage = new MemoryChunkStorage();
  const importedMetadata = new MemoryMetadataStore();
  const imported = await importOfflineBundleFromDirectory({
    manifest: bundle.manifest,
    directoryHandle: backupRoot,
    storage: importedStorage,
    metadataStore: importedMetadata,
    requestPersist: false,
    retries: 0,
  });
  assert.equal(imported.completedChunks, bundle.manifest.chunks.length);
  assert.equal((await inspectOfflineInstall(bundle.manifest, importedStorage, { verifyHashes: true })).ok, true);

  const flat = concatBytes(bundle.chunks);
  const fileStorage = new MemoryChunkStorage();
  const fileMetadata = new MemoryMetadataStore();
  const fromBlob = await importOfflineBundleFromFile({
    manifest: bundle.manifest,
    file: new Blob([flat]),
    storage: fileStorage,
    metadataStore: fileMetadata,
    requestPersist: false,
    retries: 0,
  });
  assert.equal(fromBlob.completedChunks, bundle.manifest.chunks.length);
  assert.equal(await fileStorage.hasChunk(bundle.manifest.bundleId, 0), true);

  const badFlat = flat.slice();
  badFlat[3] ^= 0xff;
  await assert.rejects(
    () => importOfflineBundleFromFile({
      manifest: bundle.manifest,
      file: badFlat,
      storage: new MemoryChunkStorage(),
      metadataStore: new MemoryMetadataStore(),
      requestPersist: false,
      retries: 0,
    }),
    (error) => error.code === 'chunk-download-failed' && error.details.lastError.code === 'chunk-hash-mismatch',
  );

  const corruptBackupRoot = new FakeDirectoryHandle('corrupt-backup');
  await exportOfflineBundleToDirectory({
    manifest: bundle.manifest,
    storage: sourceStorage,
    directoryHandle: corruptBackupRoot,
    verifyChunks: true,
  });
  let chunksDir = corruptBackupRoot.directories.get('mbaacc-offline').directories.get('bundles').directories.get(bundle.manifest.bundleId).directories.get('chunks');
  const firstChunk = chunksDir.files.get('000000.bin');
  firstChunk[0] ^= 0xff;
  await assert.rejects(
    () => importOfflineBundleFromDirectory({
      manifest: bundle.manifest,
      directoryHandle: corruptBackupRoot,
      storage: new MemoryChunkStorage(),
      metadataStore: new MemoryMetadataStore(),
      requestPersist: false,
      retries: 0,
    }),
    (error) => error.code === 'chunk-download-failed' && error.details.lastError.code === 'chunk-hash-mismatch',
  );
});

test('offline diagnostics capture structured console records and throw coded assertions', () => {
  const logged = [];
  const sink = {
    debug: (...args) => logged.push(['debug', ...args]),
    info: (...args) => logged.push(['info', ...args]),
    warn: (...args) => logged.push(['warn', ...args]),
    error: (...args) => logged.push(['error', ...args]),
  };
  const diagnostics = new OfflineDiagnostics({ scope: 'unit-offline', sink });
  diagnostics.info('stage-a', 'hello', { value: 1 });
  assert.throws(
    () => diagnostics.assert(false, 'unit-assert', 'assertion failed', { answer: 42 }, 'assert-stage'),
    (error) => error instanceof OfflineError && error.code === 'unit-assert' && error.stage === 'assert-stage',
  );
  const snapshot = diagnostics.snapshot();
  assert.equal(snapshot.length, 2);
  assert.equal(snapshot[1].code, 'unit-assert');
  assert.equal(snapshot[1].details.context.answer, 42);
  assert.ok(logged.some((entry) => entry[0] === 'error' && entry[1].includes('[unit-offline]')));
  assert.doesNotThrow(() => diagnostics.assertEqual(7, 7, 'equal-ok', 'equal values', {}, 'assert-stage'));
  assert.doesNotThrow(() => diagnostics.assertInteger(3, 1, 4, 'integer-ok', 'in range', {}, 'assert-stage'));
  assert.throws(
    () => diagnostics.assertEqual(7, 8, 'equal-fail', 'unequal values', {}, 'assert-stage'),
    (error) => error instanceof OfflineError && error.code === 'equal-fail' && error.details.expected === 8 && error.details.actual === 7,
  );
  assert.throws(
    () => diagnostics.assertInteger(9, 1, 4, 'integer-fail', 'out of range', {}, 'assert-stage'),
    (error) => error instanceof OfflineError && error.code === 'integer-fail' && error.stage === 'assert-stage',
  );
  const authDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mbaacc-wrangler-auth-'));
  try {
    const configPath = path.join(authDir, 'default.toml');
    const cachePath = path.join(authDir, 'wrangler-account.json');
    const now = Date.UTC(2026, 11, 17, 12, 0, 0);
    fs.writeFileSync(configPath, 'oauth_token = "test-oauth-token"\nexpiration_time = "2099-01-01T00:00:00.000Z"\n', 'utf8');
    fs.writeFileSync(cachePath, JSON.stringify({ account: { id: 'account-test', name: 'Test Account' } }), 'utf8');
    const resolved = resolveWranglerOAuthCredentials({
      configPaths: [configPath],
      accountCachePaths: [cachePath],
      now,
    });
    assert.equal(resolved.token, 'test-oauth-token');
    assert.equal(resolved.accountId, 'account-test');
    assert.equal(resolved.accountName, 'Test Account');
    assert.equal(resolved.expired, false);
    const fromWrangler = resolveCloudflareAuth({
      env: {},
      configPaths: [configPath],
      accountCachePaths: [cachePath],
      now,
    });
    assert.equal(fromWrangler.tokenSource, 'wrangler-oauth');
    assert.equal(fromWrangler.accountSource, 'wrangler-account-cache');
    assert.equal(fromWrangler.accountId, 'account-test');
    const envToken = resolveCloudflareAuth({
      env: { CLOUDFLARE_API_TOKEN: 'env-token' },
      configPaths: [configPath],
      accountCachePaths: [cachePath],
      now,
    });
    assert.equal(envToken.token, 'env-token');
    assert.equal(envToken.tokenSource, 'environment');
    assert.equal(envToken.accountId, 'account-test');
    fs.writeFileSync(configPath, 'oauth_token = "expired-token"\nexpiration_time = "2000-01-01T00:00:00.000Z"\n', 'utf8');
    const expired = resolveCloudflareAuth({
      env: {},
      configPaths: [configPath],
      accountCachePaths: [cachePath],
      now,
    });
    assert.equal(expired.wranglerExpired, true);
  } finally {
    fs.rmSync(authDir, { recursive: true, force: true });
  }
});

test('production release builder emits immutable chunks, PWA shell, Wrangler config, and validates preflight', async () => {
  const firstRelative = `.tmp-offline-release-a-${process.pid}`;
  const secondRelative = `.tmp-offline-release-b-${process.pid}`;
  const firstDir = path.join(projectPath('reconstruction'), firstRelative);
  const secondDir = path.join(projectPath('reconstruction'), secondRelative);
  try {
    const first = await buildOfflineRelease({
      profile: 'test',
      out: firstRelative,
      skipBuild: true,
      chunkSize: 128 * 1024,
      createdAt: '2026-12-17T00:00:00.000Z',
    });
    const second = await buildOfflineRelease({
      profile: 'test',
      out: secondRelative,
      skipBuild: true,
      chunkSize: 128 * 1024,
      createdAt: '2026-12-17T00:00:00.000Z',
    });
    assert.equal(first.bundleId, second.bundleId);
    assert.ok(first.chunks > 1);
    assert.equal(first.externalFileIndex, false);
    assert.equal(fs.readFileSync(path.join(firstDir, 'install-manifest.json'), 'utf8'), fs.readFileSync(path.join(secondDir, 'install-manifest.json'), 'utf8'));
    const manifest = parseOfflineBundleManifest(fs.readFileSync(path.join(firstDir, 'install-manifest.json'), 'utf8'));
    assert.ok(manifest.chunks.every((chunk) => chunk.size <= 128 * 1024));
    for (const chunk of manifest.chunks) {
      const chunkPath = path.join(firstDir, ...chunk.path.split('/'));
      const bytes = fs.readFileSync(chunkPath);
      assert.equal(bytes.length, chunk.size);
      assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), chunk.sha256);
      assert.equal(
        crypto.createHash('sha256').update(fs.readFileSync(path.join(secondDir, ...chunk.path.split('/')))).digest('hex'),
        chunk.sha256,
      );
    }
    assert.ok(fs.existsSync(path.join(firstDir, 'index.html')));
    assert.ok(fs.existsSync(path.join(firstDir, 'offline-installer.js')));
    const installerPageSource = fs.readFileSync(path.join(firstDir, 'offline-installer.js'), 'utf8');
    assert.match(installerPageSource, /using installed bundle manifest/);
    assert.match(installerPageSource, /startup-manifest-unavailable/);
    assert.match(installerPageSource, /manifestSource = 'installed'/);
    assert.ok(fs.existsSync(path.join(firstDir, 'game', 'game.js')));
    assert.ok(fs.existsSync(path.join(firstDir, 'dist', 'index.js')));
    assert.ok(fs.existsSync(path.join(firstDir, 'icons', 'icon-192.png')));
    assert.ok(fs.existsSync(path.join(firstDir, 'icons', 'icon-512.png')));
    const headers = fs.readFileSync(path.join(firstDir, '_headers'), 'utf8');
    assert.match(headers, /\/releases\/\*[\s\S]*immutable/);
    assert.match(headers, /Content-Security-Policy/);
    const wrangler = JSON.parse(fs.readFileSync(path.join(firstDir, 'wrangler.jsonc'), 'utf8'));
    assert.equal(wrangler.assets.directory, '.');
    assert.equal(wrangler.assets.html_handling, 'auto-trailing-slash');
    assert.equal(wrangler.assets.not_found_handling, 'none');
    assert.equal(Object.hasOwn(wrangler, 'main'), false);
    assert.equal(Object.hasOwn(wrangler, 'd1_databases'), false);
    assert.equal(Object.hasOwn(wrangler, 'kv_namespaces'), false);
    assert.equal(Object.hasOwn(wrangler, 'r2_buckets'), false);
    const serviceWorker = fs.readFileSync(path.join(firstDir, 'sw.js'), 'utf8');
    assert.equal(serviceWorker.includes('__APP_SHELL_VERSION__'), false);
    assert.equal(serviceWorker.includes('__APP_SHELL_ASSETS__'), false);
    const assetsMatch = serviceWorker.match(/const APP_SHELL_ASSETS = (\[[^\n]+\]);/);
    assert.ok(assetsMatch);
    const appShellAssets = JSON.parse(assetsMatch[1]);
    assert.ok(appShellAssets.includes('/'));
    assert.ok(appShellAssets.includes('/game/'));
    assert.ok(appShellAssets.includes('/dist/index.js'));
    assert.equal(appShellAssets.some((asset) => asset.startsWith('/releases/')), false);
    const preflight = await preflightReleaseScript(firstDir);
    assert.equal(preflight.ok, true);
    assert.equal(preflight.bundleId, manifest.bundleId);
    assert.equal(preflight.assetsOnly, true);
    assert.equal(preflight.deployableFileCount, preflight.fileCount - 2);
    assert.deepEqual([...preflight.excludedConfigFiles].sort(), ['_headers', 'wrangler.jsonc']);

    const uploadCalls = [];
    const sessionCalls = [];
    const deployCalls = [];
    const workersDevCalls = [];
    let uploadBucketCounter = 0;
    let sessionBucketCount = 0;
    const fakeFetch = async (url, init = {}) => {
      if (url.endsWith('/assets-upload-session')) {
        sessionCalls.push({ url, init, body: JSON.parse(init.body) });
        const hashes = Array.from(new Set(Object.values(JSON.parse(init.body).manifest).map((entry) => entry.hash)));
        const middle = Math.ceil(hashes.length / 2);
        sessionBucketCount = 2;
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({
            success: true,
            result: {
              jwt: 'session-jwt',
              buckets: [hashes.slice(0, middle), hashes.slice(middle)],
            },
          }),
        };
      }
      if (url.includes('/workers/assets/upload')) {
        assert.match(url, /\/workers\/assets\/upload\?base64=true$/);
        assert.equal(url.includes('/workers/assets/upload/'), false);
        assert.ok(init.body instanceof FormData);
        const keys = Array.from(init.body.keys());
        uploadBucketCounter += 1;
        const isFinalBucket = uploadBucketCounter === sessionBucketCount;
        const status = isFinalBucket ? 201 : 202;
        uploadCalls.push({ url, keys, headers: init.headers, status, isFinalBucket });
        return {
          ok: true,
          status,
          text: async () => JSON.stringify({
            success: true,
            result: isFinalBucket ? { jwt: 'completion-jwt' } : {},
          }),
        };
      }
      if (url.endsWith('/workers/subdomain')) {
        assert.equal(init.method, 'GET');
        assert.equal(init.headers.Authorization, 'Bearer token-1');
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ success: true, result: { subdomain: 'example-account' } }),
        };
      }
      if (url.endsWith('/workers/scripts/mbaacc-offline/subdomain')) {
        assert.equal(init.method, 'POST');
        assert.equal(init.headers.Authorization, 'Bearer token-1');
        assert.equal(init.headers['Content-Type'], 'application/json');
        const body = JSON.parse(init.body);
        assert.deepEqual(body, { enabled: true });
        workersDevCalls.push({ url, init, body });
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ success: true, result: { enabled: true } }),
        };
      }
      if (url.includes('/workers/scripts/mbaacc-offline')) {
        deployCalls.push({ url, init });
        assert.equal(init.method, 'PUT');
        assert.ok(init.body instanceof FormData);
        const metadata = JSON.parse(init.body.get('metadata'));
        assert.equal(metadata.assets.jwt, 'completion-jwt');
        assert.equal(metadata.assets.config.not_found_handling, 'none');
        assert.match(metadata.assets.config._headers, /\/releases\/\*/);
        assert.equal(Object.hasOwn(metadata, 'main_module'), false);
        assert.equal(Object.hasOwn(metadata, 'bindings'), false);
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ success: true, result: { id: 'deployment-1', etag: 'etag-1' } }),
        };
      }
      throw new Error(`unexpected fake fetch URL: ${url}`);
    };
    const upload = await uploadReleaseScript({
      dir: firstDir,
      accountId: 'account-1',
      token: 'token-1',
      workerName: 'mbaacc-offline',
      fetchImpl: fakeFetch,
      retries: 1,
      sleep: async () => {},
      skipPreflight: false,
    });
    assert.equal(upload.uploadMode, 'bulk-buckets');
    assert.equal(upload.bucketCount, 2);
    assert.equal(sessionCalls.length, 1);
    assert.equal(uploadCalls.length, 2);
    assert.equal(deployCalls.length, 1);
    assert.equal(workersDevCalls.length, 1);
    assert.equal(upload.workersDev.enabled, true);
    assert.equal(upload.workersDev.subdomain, 'example-account');
    assert.equal(upload.workersDev.url, 'https://mbaacc-offline.example-account.workers.dev');
    assert.equal(upload.url, 'https://mbaacc-offline.example-account.workers.dev');
    assert.ok(uploadCalls.every((call) => call.keys.length > 1));
    assert.equal(uploadCalls[0].headers.Authorization, 'Bearer session-jwt');
    assert.equal(uploadCalls[1].headers.Authorization, 'Bearer session-jwt');
    assert.equal(uploadCalls[0].status, 202);
    assert.equal(uploadCalls[1].status, 201);
    assert.equal(uploadCalls[0].isFinalBucket, false);
    assert.equal(uploadCalls[1].isFinalBucket, true);
    assert.ok(sessionCalls[0].body.manifest['/install-manifest.json']);
    assert.ok(sessionCalls[0].body.manifest[`/releases/${manifest.bundleId}/chunks/000000.bin`]);
    assert.equal(Object.hasOwn(sessionCalls[0].body.manifest, '/wrangler.jsonc'), false);
    assert.equal(Object.hasOwn(sessionCalls[0].body.manifest, '/_headers'), false);
    assert.equal(upload.uploadedFiles, uploadCalls.reduce((sum, call) => sum + call.keys.length, 0));
  } finally {
    fs.rmSync(firstDir, { recursive: true, force: true });
    fs.rmSync(secondDir, { recursive: true, force: true });
  }
});

test('starter profile selects a BgList-referenced stage instead of unreferenced bg00', () => {
  const manifest = readProjectJson('reconstruction', 'assets', 'asset_manifest.json');
  const selectedRecords = manifest.files.filter((record) => selectProfileRecord(record, 'starter'));
  const selectedPaths = new Set(selectedRecords.map((record) => record.raw_file.toLowerCase()));
  assert.equal(selectedPaths.has('extracted/raw/0000/bg/bg00.dat'), false);
  assert.equal(selectedPaths.has('extracted/raw/0000/bg/bg01.dat'), true);
  const bgListRecord = selectedRecords.find((record) => record.path.toLowerCase() === 'bg/bglist.ini');
  assert.ok(bgListRecord);
  const definitions = parseBgList(readProjectText(...bgListRecord.raw_file.split('/')));
  const stages = buildStageRegistry(definitions, { ...manifest, files: selectedRecords });
  assert.equal(stages.length, 1);
  assert.equal(stages[0].id, 1);
  assert.equal(stages[0].dataFile, 'bg01');
  assert.ok(stages[0].record);
  assert.equal(stages[0].images.length, 6);
});

test('Cloudflare deployer fails loudly with diagnostics when workers.dev route enablement is rejected', async () => {
  const relative = `.tmp-workers-dev-failure-${process.pid}`;
  const dir = path.join(projectPath('reconstruction'), relative);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>failure test</title>');
  const jsonResponse = (status, payload) => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload),
  });
  try {
    const diagnostics = new OfflineDiagnostics({ scope: 'test deploy', sink: null });
    const fakeFetch = async (url, init = {}) => {
      if (url.endsWith('/assets-upload-session')) {
        return jsonResponse(200, {
          success: true,
          result: { jwt: 'session-jwt', buckets: [] },
        });
      }
      if (url.endsWith('/workers/subdomain')) {
        return jsonResponse(200, {
          success: true,
          result: { subdomain: 'example-account' },
        });
      }
      if (url.includes('/workers/scripts/mbaacc-offline?') && init.method === 'PUT') {
        return jsonResponse(200, {
          success: true,
          result: { id: 'deployment-1' },
        });
      }
      if (url.endsWith('/workers/scripts/mbaacc-offline/subdomain') && init.method === 'POST') {
        return jsonResponse(403, {
          success: false,
          errors: [{ code: 10000, message: 'Authentication error' }],
          result: null,
        });
      }
      throw new Error(`unexpected fake fetch URL: ${url}`);
    };
    await assert.rejects(
      uploadReleaseScript({
        dir,
        accountId: 'account-1',
        token: 'token-1',
        workerName: 'mbaacc-offline',
        fetchImpl: fakeFetch,
        retries: 1,
        sleep: async () => {},
        skipPreflight: true,
        diagnostics,
      }),
      (error) => {
        assert.equal(error.code, 'workers-dev-enable-failed');
        assert.equal(error.stage, 'workers-dev');
        assert.equal(error.details.responseStatus, 403);
        assert.equal(error.details.expectedUrl, 'https://mbaacc-offline.example-account.workers.dev');
        assert.deepEqual(error.details.cloudflareErrors, [{ code: 10000, message: 'Authentication error' }]);
        assert.match(error.message, /enable it manually in cloudflare dashboard/i);
        return true;
      },
    );
    const records = diagnostics.snapshot();
    assert.ok(records.some((record) => record.code === 'workers-dev-enable-failed' && record.stage === 'workers-dev'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
