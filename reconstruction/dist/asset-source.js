import { readU32LE, toUint8Array,                } from './binary.js';
import {
  FILEPAC_HEADER_SIZE,
  FilePacArchive,
  parseFilePac,
                        
                     
} from './filepac.js';
import {
  decodeAssetBytes,
                  
                     
                           
                            
} from './decode-protocol.js';

                                    
               
               
                   
                
                 
 

                                    
                 
                 
                
                    
                       
                           
                  
                            
 

                                      
                  
                
               
                   
               
                 
                    
                   
                                       
                              
                                   
                            
 

                                
                  
                      
                                    
                               
 

                                       
                  
                
               
               
                 
                   
 

                                  
                                                                         
              
                     
                     
                   
                       
                      
                         
                             
                       
                               
                                        
                          
                          
 

                              
                    
                              
 

                                                       
                           
 

                                            
                   
          
                              
 

                            
                      
                      
                     
                 
                  
                       
                   
                     
                     
                   
                   
                      
                        
                   
                   
                      

export class AssetSourceError extends Error {
  code                ;
  details                         ;

  constructor(code                , message        , details                          = {}) {
    super(message);
    this.name = 'AssetSourceError';
    this.code = code;
    this.details = details;
  }
}

                                    
               
                 
                                                 
                                      
 

                         
              
                                                                    
                                

                                     
                                                
                       
                         
                                
                    
               
                            
                           
                         
                               
                         
 

                                                                

                                   
                        
                       
                       
 

                                                                              

function normalizePath(path        )         {
  return path.replaceAll('\\', '/').replace(/^\.?\//, '').replace(/\/+/g, '/');
}

function normalizePathKey(path        )         {
  return normalizePath(path).toLowerCase();
}

function resolveUrl(value        , base               )         {
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    return value;
  }
  if (!base) {
    return value;
  }
  try {
    return new URL(value, typeof base === 'string' ? base : base.toString()).toString();
  } catch {
    return value;
  }
}

function recordSummary(record                     )                       {
  return {
    archive: record.archive,
    index: record.index,
    path: record.path,
    size: record.size,
    sha256: record.sha256,
    category: record.category,
  };
}

function parseHex64(value        )         {
  return value.trim().toLowerCase();
}

async function sha256Hex(bytes            )                         {
  const subtle = (globalThis       ).crypto?.subtle;
  if (!subtle || typeof subtle.digest !== 'function') {
    return null;
  }
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
}

export class AssetManifestIndex {
  manifest               ;
  records                       ;
  byPath                                  ;
  byArchivePath                                  ;
  byCategory                                    ;

  constructor(manifest               ) {
    if (!manifest || !Array.isArray(manifest.files)) {
      throw new AssetSourceError('manifest-invalid', 'asset manifest must contain a files array');
    }
    this.manifest = manifest;
    this.records = manifest.files;
    this.byPath = new Map();
    this.byArchivePath = new Map();
    this.byCategory = new Map();
    for (const record of manifest.files) {
      if (!record || typeof record.path !== 'string' || typeof record.archive !== 'string') {
        throw new AssetSourceError('manifest-invalid', 'asset manifest contains a malformed record');
      }
      const pathKey = normalizePathKey(record.path);
      if (!this.byPath.has(pathKey)) {
        this.byPath.set(pathKey, record);
      }
      this.byArchivePath.set(`${record.archive.toLowerCase()}:${pathKey}`, record);
      const category = record.category || '';
      const list = this.byCategory.get(category);
      if (list) {
        list.push(record);
      } else {
        this.byCategory.set(category, [record]);
      }
    }
  }

  find(reference                                                                    )                                  {
    if (typeof reference === 'object' && reference !== null) {
      if ('archive' in reference && 'path' in reference && typeof reference.path === 'string') {
        const archive = typeof reference.archive === 'string' ? reference.archive : '';
        const pathKey = normalizePathKey(reference.path);
        if (archive) {
          const exact = this.byArchivePath.get(`${archive.toLowerCase()}:${pathKey}`);
          if (exact) {
            return exact;
          }
        }
        return this.byPath.get(pathKey);
      }
      if ('files' in reference) {
        return undefined;
      }
      if ('sha256' in reference && 'raw_file' in reference) {
        return reference                       ;
      }
    }
    if (typeof reference !== 'string') {
      return undefined;
    }
    const trimmed = reference.trim();
    const archiveMatch = trimmed.match(/^([^:]+):(.+)$/);
    if (archiveMatch) {
      const archiveKey = archiveMatch[1].toLowerCase();
      const pathKey = normalizePathKey(archiveMatch[2]);
      const exact = this.byArchivePath.get(`${archiveKey}:${pathKey}`);
      if (exact) {
        return exact;
      }
    }
    return this.byPath.get(normalizePathKey(trimmed));
  }

  require(reference                                                                    )                      {
    const record = this.find(reference);
    if (!record) {
      throw new AssetSourceError('asset-not-found', `asset not found in manifest: ${String(reference)}`, {
        reference,
      });
    }
    return record;
  }

  list(category         )                        {
    if (category === undefined) {
      return [...this.records];
    }
    return [...(this.byCategory.get(category) ?? [])];
  }
}

function createFetch(options                    )            {
  if (options.fetch) {
    return options.fetch;
  }
  const globalFetch = (globalThis       ).fetch;
  if (typeof globalFetch !== 'function') {
    return async () => {
      throw new AssetSourceError('fetch-failed', 'fetch is not available in this environment');
    };
  }
  return (url, init) => globalFetch(url, init);
}

async function fetchWhole(
  url        ,
  fetchImpl           ,
  signal              ,
)                      {
  let response                   ;
  try {
    response = await fetchImpl(url, signal ? { signal } : undefined);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new AssetSourceError('fetch-failed', `failed to fetch ${url}: ${message}`, { url });
  }
  const ok = response.ok ?? (response.status >= 200 && response.status < 300);
  if (!ok) {
    throw new AssetSourceError('http-status', `HTTP ${response.status} while fetching ${url}`, {
      url,
      status: response.status,
    });
  }
  try {
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new AssetSourceError('fetch-failed', `failed to read response body from ${url}: ${message}`, { url });
  }
}

async function fetchByteRange(
  url        ,
  start        ,
  end        ,
  fetchImpl           ,
  expectedTotal         ,
  signal              ,
)                                                {
  if (
    !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
    start < 0 || end < start
  ) {
    throw new AssetSourceError('range-invalid', `invalid byte range ${start}-${end}`, { url, start, end });
  }
  let response                   ;
  try {
    response = await fetchImpl(url, {
      headers: { Range: `bytes=${start}-${end}` },
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new AssetSourceError('fetch-failed', `failed to range-fetch ${url}: ${message}`, { url, start, end });
  }
  if (response.status === 200) {
    throw new AssetSourceError('range-unsupported', `server ignored the Range request for ${url}`, {
      url,
      status: response.status,
    });
  }
  if (response.status !== 206) {
    throw new AssetSourceError('http-status', `HTTP ${response.status} while range-fetching ${url}`, {
      url,
      status: response.status,
      start,
      end,
    });
  }
  const contentRange = response.headers?.get('Content-Range') ?? response.headers?.get('content-range');
  const match = contentRange?.match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);
  if (!match) {
    throw new AssetSourceError('range-invalid', `missing or invalid Content-Range from ${url}`, {
      url,
      contentRange,
    });
  }
  const actualStart = Number(match[1]);
  const actualEnd = Number(match[2]);
  const total = Number(match[3]);
  if (
    !Number.isSafeInteger(total) || total <= actualEnd ||
    actualStart !== start || actualEnd !== end ||
    (expectedTotal !== undefined && total !== expectedTotal)
  ) {
    throw new AssetSourceError('range-invalid', `unexpected Content-Range "${contentRange}" from ${url}`, {
      url,
      contentRange,
      expectedStart: start,
      expectedEnd: end,
      expectedTotal,
    });
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length !== end - start + 1) {
    throw new AssetSourceError(
      'range-invalid',
      `range response for ${url} returned ${bytes.length} bytes, expected ${end - start + 1}`,
      { url, start, end, actualLength: bytes.length },
    );
  }
  return { bytes, total };
}

function resolveFilePacEntry(
  archive                ,
  entryOrIndexOrPath                                    ,
)                   {
  let entry                              ;
  if (typeof entryOrIndexOrPath === 'number') {
    entry = archive.files[entryOrIndexOrPath];
  } else if (typeof entryOrIndexOrPath === 'string') {
    entry = archive.findFile(entryOrIndexOrPath);
  } else {
    entry = entryOrIndexOrPath;
  }
  if (!entry) {
    throw new AssetSourceError(
      'entry-not-found',
      `FilePac entry not found: ${String(entryOrIndexOrPath)}`,
      { reference: entryOrIndexOrPath },
    );
  }
  return entry;
}

export class RemoteFilePac {
  url        ;
  fileSize        ;
  archive                ;
  header               ;
  fetchImpl           ;

  constructor(
    url        ,
    fileSize        ,
    archive                ,
    fetchImpl           ,
  ) {
    this.url = url;
    this.fileSize = fileSize;
    this.archive = archive;
    this.header = archive.header;
    this.fetchImpl = fetchImpl;
  }

  async readEntry(
    entryOrIndexOrPath                                    ,
    options                           = {},
  )                       {
    const entry = resolveFilePacEntry(this.archive, entryOrIndexOrPath);
    const archivePath = this.archive.relativePathFor(entry);
    if (entry.size === 0) {
      return {
        bytes: new Uint8Array(0),
        provenance: {
          source: 'filepac-range',
          url: this.url,
          archive: this.url.split('/').pop() ?? this.url,
          archivePath,
          entryIndex: entry.index,
          byteOffset: 0,
          byteLength: 0,
          archiveOffset: this.header.headerSize + entry.payloadOffset,
          archiveHeaderSize: this.header.headerSize,
          archiveSize: this.fileSize,
        },
      };
    }
    const start = this.header.headerSize + entry.payloadOffset;
    const end = start + entry.size - 1;
    if (start < 0 || end >= this.fileSize) {
      throw new AssetSourceError('archive-invalid', `FilePac entry ${entry.index} exceeds archive size`, {
        url: this.url,
        start,
        end,
        fileSize: this.fileSize,
      });
    }
    const { bytes: payload } = await fetchByteRange(
      this.url,
      start,
      end,
      this.fetchImpl,
      this.fileSize,
      options.signal,
    );
    const bytes = this.archive.extractEntry(entry, payload);
    return {
      bytes,
      provenance: {
        source: 'filepac-range',
        url: this.url,
        archive: this.url.split('/').pop() ?? this.url,
        archivePath,
        entryIndex: entry.index,
        byteOffset: start,
        byteLength: entry.size,
        archiveOffset: start,
        archiveHeaderSize: this.header.headerSize,
        archiveSize: this.fileSize,
      },
    };
  }

  async findAndRead(
    archivePath        ,
    options                           = {},
  )                       {
    return this.readEntry(archivePath, options);
  }
}

export async function openRemoteFilePac(
  url        ,
  options                                                                     = {},
)                         {
  const fetchImpl = createFetch({ fetch: options.fetch });
  const { bytes: prefix, total } = await fetchByteRange(
    url,
    0,
    FILEPAC_HEADER_SIZE - 1,
    fetchImpl,
    options.expectedSize,
    options.signal,
  );
  if (prefix.length !== FILEPAC_HEADER_SIZE) {
    throw new AssetSourceError('archive-invalid', `truncated FilePac header from ${url}`, { url });
  }
  const headerSize = readU32LE(prefix, 0x18);
  if (headerSize < FILEPAC_HEADER_SIZE || headerSize > total) {
    throw new AssetSourceError(
      'archive-invalid',
      `invalid FilePac header size ${headerSize} for ${total}-byte archive ${url}`,
      { url, headerSize, total },
    );
  }
  const { bytes: tableBytes } = await fetchByteRange(
    url,
    0,
    headerSize - 1,
    fetchImpl,
    total,
    options.signal,
  );
  let archive                ;
  try {
    archive = parseFilePac(tableBytes, { fileSize: total });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new AssetSourceError('archive-invalid', `invalid FilePac tables in ${url}: ${message}`, {
      url,
      headerSize,
      total,
    });
  }
  return new RemoteFilePac(url, total, archive, fetchImpl);
}

function inferDecodeKind(path        )                    {
  const lower = path.toLowerCase().replace(/\\/g, '/');
  const dot = lower.lastIndexOf('.');
  const extension = dot >= 0 ? lower.slice(dot) : '';
  if (extension === '.ha6') return 'ha6';
  if (extension === '.pat') return 'pat';
  if (extension === '.cg') return 'cg';
  if (extension === '.dat') return 'bgmake';
  if (extension === '.dds') return 'dds';
  if (extension === '.bmp') return 'bmp';
  if (extension === '.pal') return 'pal';
  if (extension === '.lst') return 'lst';
  if (extension === '.png') return 'png';
  if (extension === '.txt' || extension === '.ini' || extension === '.~txt') return 'text';
  return null;
}

export class AssetSource {
  options                    ;
  baseUrl                          ;
  archiveBaseUrl                          ;
  fetchImpl           ;
  manifestIndex                           ;
  manifestUrl               ;
  preferPreExtracted         ;
  verifyHashes         ;
  worker     ;
  workerInitialized         ;
  pending                                                                                                         ;
  nextRequestId        ;
  archiveCache                                     ;
  manifestPromise                                    ;

  constructor(options                     = {}) {
    this.options = options;
    this.baseUrl = options.baseUrl;
    this.archiveBaseUrl = options.archiveBaseUrl ?? options.baseUrl;
    this.fetchImpl = createFetch(options);
    this.manifestIndex = options.manifest instanceof AssetManifestIndex
      ? options.manifest
      : options.manifest
        ? new AssetManifestIndex(options.manifest)
        : null;
    this.manifestUrl = options.manifestUrl ? resolveUrl(options.manifestUrl, options.baseUrl) : null;
    this.preferPreExtracted = options.preferPreExtracted !== false;
    this.verifyHashes = options.verifyHashes === true;
    this.worker = null;
    this.workerInitialized = false;
    this.pending = new Map();
    this.nextRequestId = 1;
    this.archiveCache = new Map();
    this.manifestPromise = null;
  }

  static async open(options                     = {})                       {
    const source = new AssetSource(options);
    await source.ready();
    return source;
  }

  async ready()                                     {
    if (this.manifestIndex) {
      return this.manifestIndex;
    }
    if (!this.manifestUrl) {
      return null;
    }
    if (!this.manifestPromise) {
      this.manifestPromise = (async () => {
        const bytes = await fetchWhole(this.manifestUrl , this.fetchImpl);
        let parsed         ;
        try {
          parsed = JSON.parse(new TextDecoder().decode(bytes));
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          throw new AssetSourceError('manifest-invalid', `invalid manifest JSON at ${this.manifestUrl}: ${message}`, {
            url: this.manifestUrl,
          });
        }
        const index = new AssetManifestIndex(parsed                 );
        this.manifestIndex = index;
        return index;
      })();
    }
    return this.manifestPromise;
  }

  async requireManifest()                              {
    const manifest = await this.ready();
    if (!manifest) {
      throw new AssetSourceError('manifest-missing', 'no asset manifest was configured');
    }
    return manifest;
  }

  async findRecord(reference                                                                    )                                           {
    const manifest = await this.ready();
    return manifest?.find(reference);
  }

  async requireRecord(reference                                                                    )                               {
    const manifest = await this.requireManifest();
    return manifest.require(reference);
  }

          async verifyLoadedHash(
    bytes            ,
    record                                 ,
    provenance                 ,
    verifyHash         ,
  )                {
    if (!record) {
      return;
    }
    if (bytes.length !== record.size) {
      throw new AssetSourceError(
        'size-mismatch',
        `asset ${record.path} loaded ${bytes.length} bytes, manifest declares ${record.size}`,
        { path: record.path, actual: bytes.length, expected: record.size },
      );
    }
    if (!verifyHash && !this.verifyHashes) {
      return;
    }
    const actual = await sha256Hex(bytes);
    if (actual === null) {
      throw new AssetSourceError('hash-unavailable', 'SHA-256 verification requested but Web Crypto is unavailable', {
        path: record.path,
      });
    }
    provenance.verifiedSha256 = actual;
    if (parseHex64(record.sha256) !== actual) {
      throw new AssetSourceError(
        'hash-mismatch',
        `SHA-256 mismatch for ${record.path}: expected ${record.sha256}, got ${actual}`,
        { path: record.path, expected: record.sha256, actual },
      );
    }
  }

  async readPreExtracted(record                     , options                   = {})                       {
    if (!record.raw_file) {
      throw new AssetSourceError('asset-not-found', `asset ${record.path} has no pre-extracted raw_file`, {
        path: record.path,
      });
    }
    const url = resolveUrl(record.raw_file, this.baseUrl);
    const bytes = await fetchWhole(url, this.fetchImpl, options.signal);
    const provenance                  = {
      source: 'pre-extracted',
      url,
      byteOffset: 0,
      byteLength: bytes.length,
      manifestRecord: recordSummary(record),
      declaredSha256: record.sha256,
    };
    await this.verifyLoadedHash(bytes, record, provenance, options.verifyHash === true);
    return { bytes, provenance };
  }

  async openArchive(archiveName        , options                           = {})                         {
    const key = archiveName.toLowerCase();
    let promise = this.archiveCache.get(key);
    if (!promise) {
      const url = resolveUrl(archiveName, this.archiveBaseUrl);
      promise = openRemoteFilePac(url, { fetch: this.fetchImpl, signal: options.signal });
      this.archiveCache.set(key, promise);
      promise.catch(() => {
        if (this.archiveCache.get(key) === promise) {
          this.archiveCache.delete(key);
        }
      });
    }
    return promise;
  }

  async readArchiveEntry(
    archiveName        ,
    archivePath        ,
    options                   = {},
  )                       {
    const remote = await this.openArchive(archiveName, options);
    const loaded = await remote.readEntry(archivePath, options);
    const manifest = await this.ready();
    const record = manifest?.find({ archive: archiveName, path: archivePath });
    if (record) {
      loaded.provenance.manifestRecord = recordSummary(record);
      loaded.provenance.declaredSha256 = record.sha256;
      await this.verifyLoadedHash(loaded.bytes, record, loaded.provenance, options.verifyHash === true);
    }
    return loaded;
  }

  async readRecordBytes(
    reference                                                                    ,
    options                   = {},
  )                       {
    const record = await this.requireRecord(reference);
    const mode = options.mode ?? (this.preferPreExtracted ? 'auto' : 'range');
    if (mode === 'pre-extracted' || (mode === 'auto' && record.raw_file)) {
      return this.readPreExtracted(record, options);
    }
    if (record.archive && record.path) {
      return this.readArchiveEntry(record.archive, record.path, options);
    }
    throw new AssetSourceError('asset-not-found', `asset ${record.path} has no readable location`, {
      path: record.path,
    });
  }

  async readConvertedImage(
    reference                                                                    ,
    imageIndex = 0,
  )                            {
    const record = await this.requireRecord(reference);
    const images = record.converted_pngs ?? [];
    const image = images[imageIndex];
    if (!image) {
      throw new AssetSourceError(
        'image-not-found',
        `asset ${record.path} has no converted image at index ${imageIndex}`,
        { path: record.path, imageIndex, available: images.length },
      );
    }
    const url = resolveUrl(image.path, this.baseUrl);
    const bytes = await fetchWhole(url, this.fetchImpl);
    return {
      bytes,
      image,
      provenance: {
        source: 'converted-png',
        url,
        byteOffset: 0,
        byteLength: bytes.length,
        convertedImageIndex: imageIndex,
        manifestRecord: recordSummary(record),
        declaredSha256: record.sha256,
      },
    };
  }

          ensureWorker()      {
    if (this.workerInitialized) {
      return this.worker;
    }
    this.workerInitialized = true;
    if (this.options.worker === null || this.options.enableWorker === false) {
      this.worker = null;
      return null;
    }
    if (this.options.worker) {
      this.worker = this.options.worker;
    } else if (this.options.workerFactory) {
      try {
        this.worker = this.options.workerFactory();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new AssetSourceError('worker-failed', `failed to create decode worker: ${message}`);
      }
    } else if (typeof (globalThis       ).Worker === 'function') {
      const WorkerClass = (globalThis       ).Worker;
      const workerUrl = this.options.workerUrl
        ? resolveUrl(String(this.options.workerUrl), this.baseUrl)
        : new URL('./decode-worker.js', import.meta.url).href;
      try {
        this.worker = new WorkerClass(workerUrl, { type: 'module' });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new AssetSourceError('worker-failed', `failed to create decode worker ${workerUrl}: ${message}`, {
          workerUrl,
        });
      }
    } else {
      this.worker = null;
    }
    if (this.worker) {
      this.worker.onmessage = (event     ) => this.handleWorkerMessage(event?.data ?? event);
      this.worker.onerror = (event     ) => {
        const message = event?.message ?? event?.error?.message ?? 'decode worker error';
        const error = new AssetSourceError('worker-failed', `decode worker failed: ${message}`);
        for (const pending of this.pending.values()) {
          pending.reject(error);
        }
        this.pending.clear();
      };
    }
    return this.worker;
  }

          handleWorkerMessage(message                      )       {
    if (!message || typeof message.id !== 'number') {
      return;
    }
    const pending = this.pending.get(message.id);
    if (!pending) {
      return;
    }
    this.pending.delete(message.id);
    if (message.ok) {
      pending.resolve(message.result);
    } else {
      pending.reject(new AssetSourceError(
        'decode-failed',
        `failed to decode ${pending.kind}: ${message.error?.message ?? 'unknown error'}`,
        { kind: pending.kind, workerCode: message.error?.code },
      ));
    }
  }

  async decodeBytes             (
    kind            ,
    input           ,
    options                = {},
  )             {
    const bytes = toUint8Array(input);
    const worker = this.ensureWorker();
    if (!worker) {
      return Promise.resolve().then(() => {
        try {
          return decodeAssetBytes(kind, bytes, options)     ;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          throw new AssetSourceError('decode-failed', `failed to decode ${kind}: ${message}`, { kind });
        }
      });
    }
    const id = this.nextRequestId;
    this.nextRequestId += 1;
    const copied = bytes.slice();
    const request                      = {
      id,
      kind,
      bytes: copied,
      options,
    };
    return new Promise   ((resolve, reject) => {
      this.pending.set(id, {
        resolve: (value) => resolve(value     ),
        reject,
        kind,
      });
      try {
        worker.postMessage(request, [copied.buffer]);
      } catch (error) {
        this.pending.delete(id);
        const message = error instanceof Error ? error.message : String(error);
        reject(new AssetSourceError('worker-failed', `failed to send ${kind} to decode worker: ${message}`, { kind }));
      }
    });
  }

  async decodeRecord             (
    reference                                                                    ,
    kind             ,
    options                     = {},
  )                           {
    const record = await this.requireRecord(reference);
    const resolvedKind = kind ?? inferDecodeKind(record.path);
    if (!resolvedKind) {
      throw new AssetSourceError('unsupported-format', `cannot infer decoder for ${record.path}`, {
        path: record.path,
      });
    }
    const loaded = await this.readRecordBytes(record, options);
    const decodeOptions                = {
      palette: options.palette,
      paletteMode: options.paletteMode,
    };
    const data = await this.decodeBytes   (resolvedKind, loaded.bytes, decodeOptions);
    return {
      kind: resolvedKind,
      data,
      provenance: loaded.provenance,
    };
  }

  close()       {
    if (this.worker && typeof this.worker.terminate === 'function') {
      this.worker.terminate();
    }
    this.worker = null;
    this.workerInitialized = true;
    for (const pending of this.pending.values()) {
      pending.reject(new AssetSourceError('worker-failed', 'asset source closed while decoding'));
    }
    this.pending.clear();
    this.archiveCache.clear();
  }
}
