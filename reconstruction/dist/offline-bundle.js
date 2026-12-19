import { toUint8Array,                } from './binary.js';
import { OfflineDiagnostics, OfflineError } from './offline-diagnostics.js';

export const OFFLINE_BUNDLE_SCHEMA = 'mbaacc-offline-bundle-v1';
export const OFFLINE_DEFAULT_CHUNK_SIZE = 8 * 1024 * 1024;
export const OFFLINE_MAX_CHUNK_SIZE = 25 * 1024 * 1024;
export const OFFLINE_MAX_MANIFEST_BYTES = 8 * 1024 * 1024;

                                     
                
               
                 
               
                 
 

                                    
              
               
                
                       
               
                 
 

                                            
               
                       
               
                 
 

                                      
             
               
               
                 
                  
                
                 
 

                                        
                 
                   
                  
                    
                   
                    
                     
                               
                              
                                        
                             
                                  
 

                                    
                     
                      
                 
 

                                          
               
                   
              
                
 

                                             
                    
                   
                     
                   
                     
                        
                             
                                  
                               
                            
 

                                            
                                  
                       
 

                                                 
                        
                               
 

                                             
               
                       
               
                 
              
                
 

                                         
                                  
                              
                                          
 

function invalid(message        , details                          = {}, stage = 'bundle-validate')        {
  throw new OfflineError('manifest-invalid', message, details, stage);
}

function isRecord(value         )                                   {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isHex64(value         )                  {
  return typeof value === 'string' && /^[0-9a-f]{64}$/i.test(value);
}

function normalizeSha256(value         , field        , details                          = {})         {
  if (!isHex64(value)) {
    invalid(`${field} must be a 64-character SHA-256 hex digest`, { ...details, field, value });
  }
  return value.toLowerCase();
}

function requireNonNegativeInteger(value         , field        , details                          = {})         {
  if (!Number.isSafeInteger(value) || (value          ) < 0) {
    invalid(`${field} must be a non-negative safe integer`, { ...details, field, value });
  }
  return value          ;
}

function requirePositiveInteger(value         , field        , details                          = {})         {
  if (!Number.isSafeInteger(value) || (value          ) <= 0) {
    invalid(`${field} must be a positive safe integer`, { ...details, field, value });
  }
  return value          ;
}

export function normalizeBundlePath(value        )         {
  if (typeof value !== 'string') {
    invalid('bundle path must be a string', { value });
  }
  const normalized = value.replaceAll('\\', '/');
  if (!normalized) {
    invalid('bundle path must not be empty', { value });
  }
  if (normalized.startsWith('/')) {
    invalid('bundle path must be relative', { value });
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(normalized)) {
    invalid('bundle path must not contain a URL scheme', { value });
  }
  const segments = normalized.split('/');
  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..') {
      invalid('bundle path contains an unsafe segment', { value, segment });
    }
    if (/[\u0000-\u001f\u007f]/.test(segment)) {
      invalid('bundle path contains a control character', { value, segment });
    }
  }
  return segments.join('/');
}

export function normalizeBundleId(value        )         {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value)) {
    invalid('bundleId must use only letters, digits, dots, underscores, and hyphens', { value });
  }
  return value;
}

export function resolveLogicalBundlePath(
  pathOrUrl        ,
  baseUrl               = 'https://offline.invalid/',
)         {
  const baseText = typeof baseUrl === 'string' ? baseUrl : baseUrl.toString();
  let url     ;
  try {
    url = new URL(pathOrUrl, baseText);
  } catch (error) {
    throw new OfflineError('path-invalid', `invalid offline URL: ${String(pathOrUrl)}`, {
      pathOrUrl,
      baseUrl: baseText,
    }, 'path', error);
  }
  let base     ;
  try {
    base = new URL(baseText);
  } catch (error) {
    throw new OfflineError('path-invalid', `invalid offline base URL: ${baseText}`, {
      baseUrl: baseText,
    }, 'path', error);
  }
  const basePrefix = base.pathname.endsWith('/') ? base.pathname : `${base.pathname}/`;
  let relative = url.pathname;
  if (basePrefix !== '/' && relative.startsWith(basePrefix)) {
    relative = relative.slice(basePrefix.length);
  } else {
    relative = relative.replace(/^\/+/, '');
  }
  let decoded = relative;
  try {
    decoded = decodeURIComponent(relative);
  } catch {
    decoded = relative;
  }
  return normalizeBundlePath(decoded);
}

export function bytesToHex(bytes            )         {
  let result = '';
  for (let index = 0; index < bytes.length; index += 1) {
    result += bytes[index] .toString(16).padStart(2, '0');
  }
  return result;
}

export async function sha256HexBytes(bytes           )                  {
  const view = toUint8Array(bytes);
  const subtle = (globalThis       ).crypto?.subtle;
  if (!subtle || typeof subtle.digest !== 'function') {
    throw new OfflineError('hash-unavailable', 'Web Crypto SHA-256 is unavailable', {}, 'hash');
  }
  const digest = await subtle.digest('SHA-256', view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
  return bytesToHex(new Uint8Array(digest));
}

export function validateOfflineBundleChunks(
  chunksInput         ,
  options                                           ,
)                       {
  if (!Array.isArray(chunksInput)) {
    invalid('chunks must be an array', { field: 'chunks' });
  }
  const chunks                       = [];
  const seenPaths = new Set        ();
  let expectedOffset = 0;
  for (let index = 0; index < chunksInput.length; index += 1) {
    const raw = chunksInput[index];
    if (!isRecord(raw)) {
      invalid('chunk entry must be an object', { index });
    }
    if (raw.index !== index) {
      invalid('chunk index must match its array position', { index, actual: raw.index });
    }
    const path = normalizeBundlePath(raw.path          );
    const pathKey = path.toLowerCase();
    if (seenPaths.has(pathKey)) {
      invalid('duplicate chunk path', { index, path });
    }
    seenPaths.add(pathKey);
    if (raw.offset !== expectedOffset) {
      invalid('chunk offsets must be contiguous from zero', {
        index,
        expected: expectedOffset,
        actual: raw.offset,
      });
    }
    const size = requirePositiveInteger(raw.size, 'chunks[].size', { index });
    if (size > options.chunkSize) {
      invalid('chunk exceeds declared chunkSize', { index, size, chunkSize: options.chunkSize });
    }
    const sha256 = normalizeSha256(raw.sha256, 'chunks[].sha256', { index });
    chunks.push({ index, path, offset: expectedOffset, size, sha256 });
    expectedOffset += size;
  }
  if (options.totalBytes === 0) {
    if (chunks.length !== 0) {
      invalid('zero-byte bundles must not contain chunks', { chunkCount: chunks.length });
    }
    return chunks;
  }
  if (chunks.length === 0) {
    invalid('non-empty bundles must contain at least one chunk', { totalBytes: options.totalBytes });
  }
  if (expectedOffset !== options.totalBytes) {
    invalid('chunk sizes do not sum to totalBytes', {
      expected: options.totalBytes,
      actual: expectedOffset,
    });
  }
  return chunks;
}

export function validateOfflineBundleFileList(
  filesInput         ,
  totalBytes        ,
)                      {
  if (!Array.isArray(filesInput)) {
    invalid('files must be an array', { field: 'files' });
  }
  const files                      = [];
  const seenPaths = new Set        ();
  const seenIds = new Set        ();
  const ranges                                                       = [];
  for (let index = 0; index < filesInput.length; index += 1) {
    const raw = filesInput[index];
    if (!isRecord(raw)) {
      invalid('file entry must be an object', { index });
    }
    const path = normalizeBundlePath(raw.path          );
    const pathKey = path.toLowerCase();
    if (seenPaths.has(pathKey)) {
      invalid('duplicate logical file path', { index, path });
    }
    seenPaths.add(pathKey);
    const bundleOffset = requireNonNegativeInteger(raw.bundleOffset, 'files[].bundleOffset', { index, path });
    const size = requireNonNegativeInteger(raw.size, 'files[].size', { index, path });
    if (bundleOffset + size > totalBytes) {
      invalid('logical file exceeds bundle size', { index, path, bundleOffset, size, totalBytes });
    }
    const sha256 = normalizeSha256(raw.sha256, 'files[].sha256', { index, path });
    const file                    = { path, bundleOffset, size, sha256 };
    if (raw.id !== undefined) {
      if (typeof raw.id !== 'string' || raw.id.length === 0) {
        invalid('files[].id must be a non-empty string when provided', { index, path });
      }
      if (seenIds.has(raw.id)) {
        invalid('duplicate logical file id', { index, path, id: raw.id });
      }
      seenIds.add(raw.id);
      file.id = raw.id;
    }
    if (raw.kind !== undefined) {
      if (typeof raw.kind !== 'string' || raw.kind.length === 0) {
        invalid('files[].kind must be a non-empty string when provided', { index, path });
      }
      file.kind = raw.kind;
    }
    files.push(file);
    if (size > 0) {
      ranges.push({ offset: bundleOffset, end: bundleOffset + size, path });
    }
  }
  ranges.sort((left, right) => left.offset - right.offset || left.end - right.end);
  for (let index = 1; index < ranges.length; index += 1) {
    const previous = ranges[index - 1] ;
    const current = ranges[index] ;
    if (previous.end > current.offset) {
      invalid('logical file ranges overlap', {
        first: previous.path,
        firstEnd: previous.end,
        second: current.path,
        secondOffset: current.offset,
      });
    }
  }
  return files;
}

function validateFileIndexRef(raw         , totalBytes        )                            {
  if (!isRecord(raw)) {
    invalid('fileIndex must be an object', { field: 'fileIndex' });
  }
  const path = normalizeBundlePath(raw.path          );
  const bundleOffset = requireNonNegativeInteger(raw.bundleOffset, 'fileIndex.bundleOffset', { path });
  const size = requirePositiveInteger(raw.size, 'fileIndex.size', { path });
  if (bundleOffset + size > totalBytes) {
    invalid('fileIndex exceeds bundle size', { path, bundleOffset, size, totalBytes });
  }
  return {
    path,
    bundleOffset,
    size,
    sha256: normalizeSha256(raw.sha256, 'fileIndex.sha256', { path }),
  };
}

function validateMirrors(raw         )                                    {
  if (raw === undefined) {
    return undefined;
  }
  if (!Array.isArray(raw)) {
    invalid('mirrors must be an array', { field: 'mirrors' });
  }
  const mirrors                        = [];
  const seen = new Set        ();
  for (let index = 0; index < raw.length; index += 1) {
    const entry = raw[index];
    if (!isRecord(entry) || typeof entry.id !== 'string' || !entry.id || typeof entry.mode !== 'string' || !entry.mode) {
      invalid('mirror entry must contain non-empty id and mode', { index });
    }
    if (seen.has(entry.id)) {
      invalid('duplicate mirror id', { index, id: entry.id });
    }
    seen.add(entry.id);
    const mirror                      = { id: entry.id, mode: entry.mode };
    if (entry.url !== undefined) {
      if (typeof entry.url !== 'string' || !entry.url) {
        invalid('mirror url must be a non-empty string', { index, id: entry.id });
      }
      if (/^\s*javascript:/i.test(entry.url)) {
        invalid('mirror url must not use javascript:', { index, id: entry.id });
      }
      mirror.url = entry.url;
    }
    if (entry.label !== undefined) {
      if (typeof entry.label !== 'string') {
        invalid('mirror label must be a string', { index, id: entry.id });
      }
      mirror.label = entry.label;
    }
    if (entry.sha256 !== undefined) {
      mirror.sha256 = normalizeSha256(entry.sha256, 'mirrors[].sha256', { index, id: entry.id });
    }
    if (entry.size !== undefined) {
      mirror.size = requireNonNegativeInteger(entry.size, 'mirrors[].size', { index, id: entry.id });
    }
    if (entry.notes !== undefined) {
      if (typeof entry.notes !== 'string') {
        invalid('mirror notes must be a string', { index, id: entry.id });
      }
      mirror.notes = entry.notes;
    }
    mirrors.push(mirror);
  }
  return mirrors;
}

export function validateOfflineBundleManifest(
  input         ,
  options                                 = {},
)                        {
  if (!isRecord(input)) {
    invalid('bundle manifest must be an object', { type: typeof input });
  }
  if (typeof input.schema !== 'string') {
    invalid('bundle manifest is missing schema', {});
  }
  if (input.schema !== OFFLINE_BUNDLE_SCHEMA && options.allowUnknownSchema !== true) {
    invalid('unsupported bundle manifest schema', {
      schema: input.schema,
      expected: OFFLINE_BUNDLE_SCHEMA,
    });
  }
  const maxChunkSize = options.maxChunkSize ?? OFFLINE_MAX_CHUNK_SIZE;
  const bundleId = normalizeBundleId(input.bundleId          );
  if (typeof input.version !== 'string' || !input.version) {
    invalid('bundle version must be a non-empty string', { bundleId });
  }
  if (typeof input.createdAt !== 'string' || Number.isNaN(Date.parse(input.createdAt))) {
    invalid('bundle createdAt must be a valid date string', { bundleId, createdAt: input.createdAt });
  }
  const chunkSize = requirePositiveInteger(input.chunkSize, 'chunkSize', { bundleId });
  if (chunkSize > maxChunkSize) {
    invalid('chunkSize exceeds allowed maximum', { bundleId, chunkSize, maxChunkSize });
  }
  const totalBytes = requireNonNegativeInteger(input.totalBytes, 'totalBytes', { bundleId });
  const chunks = validateOfflineBundleChunks(input.chunks, { totalBytes, chunkSize });

  let files                                 ;
  let fileIndex                                       ;
  if (input.files !== undefined) {
    files = validateOfflineBundleFileList(input.files, totalBytes);
  }
  if (input.fileIndex !== undefined) {
    fileIndex = validateFileIndexRef(input.fileIndex, totalBytes);
  }
  if (files === undefined && fileIndex === undefined) {
    invalid('bundle manifest must contain files or fileIndex', { bundleId });
  }

  const manifest                        = {
    schema: input.schema,
    bundleId,
    version: input.version,
    createdAt: input.createdAt,
    chunkSize,
    totalBytes,
    chunks,
  };
  if (input.profile !== undefined) {
    if (typeof input.profile !== 'string' || !input.profile) {
      invalid('profile must be a non-empty string when provided', { bundleId });
    }
    manifest.profile = input.profile;
  }
  if (files !== undefined) {
    manifest.files = files;
  }
  if (fileIndex !== undefined) {
    manifest.fileIndex = fileIndex;
  }
  if (input.assetManifestPath !== undefined) {
    manifest.assetManifestPath = normalizeBundlePath(input.assetManifestPath          );
  }
  if (input.mirrors !== undefined) {
    const mirrors = validateMirrors(input.mirrors);
    if (mirrors) {
      manifest.mirrors = mirrors;
    }
  }
  return manifest;
}

export function parseOfflineBundleManifest(
  input                 ,
  options                                 = {},
)                        {
  if (typeof input === 'string') {
    let parsed         ;
    try {
      parsed = JSON.parse(input);
    } catch (error) {
      throw new OfflineError('manifest-invalid', `bundle manifest JSON is invalid: ${errorDetailsMessage(error)}`, {
        length: input.length,
      }, 'bundle-parse', error);
    }
    return validateOfflineBundleManifest(parsed, options);
  }
  return validateOfflineBundleManifest(input, options);
}

function errorDetailsMessage(error         )         {
  return error instanceof Error ? error.message : String(error);
}

export class OfflineBundleIndex {
  manifest                       ;
  files                     ;
  byPath                                ;
  byLowerPath                                ;
  diagnostics                           ;

  constructor(init                        ) {
    this.diagnostics = init.diagnostics ?? null;
    this.manifest = validateOfflineBundleManifest(init.manifest);
    const sourceFiles = init.files ?? this.manifest.files;
    if (!sourceFiles) {
      const error = new OfflineError('file-index-missing', 'bundle uses an external fileIndex that has not been loaded', {
        bundleId: this.manifest.bundleId,
        fileIndex: this.manifest.fileIndex,
      }, 'bundle-index');
      this.diagnostics?.error('bundle-index', error, {
        bundleId: this.manifest.bundleId,
        fileIndex: this.manifest.fileIndex,
      });
      throw error;
    }
    this.files = validateOfflineBundleFileList(sourceFiles, this.manifest.totalBytes);
    this.byPath = new Map();
    this.byLowerPath = new Map();
    for (const file of this.files) {
      this.byPath.set(file.path, file);
      const lower = file.path.toLowerCase();
      if (!this.byLowerPath.has(lower)) {
        this.byLowerPath.set(lower, file);
      }
    }
  }

  static fromManifest(
    input                                         ,
    files                      ,
    diagnostics                            ,
  )                     {
    const manifest = parseOfflineBundleManifest(input                   );
    return new OfflineBundleIndex({ manifest, files, diagnostics });
  }

  findFile(pathOrUrl        , baseUrl               )                                {
    const logical = resolveLogicalBundlePath(pathOrUrl, baseUrl);
    const exact = this.byPath.get(logical);
    if (exact) {
      return exact;
    }
    return this.byLowerPath.get(logical.toLowerCase());
  }

  requireFile(pathOrUrl        , baseUrl               )                    {
    const file = this.findFile(pathOrUrl, baseUrl);
    if (!file) {
      const error = new OfflineError('file-not-found', `file is not present in offline bundle: ${pathOrUrl}`, {
        bundleId: this.manifest.bundleId,
        path: pathOrUrl,
      }, 'bundle-index');
      this.diagnostics?.error('bundle-index', error, {
        bundleId: this.manifest.bundleId,
        pathOrUrl,
        indexedFiles: this.files.length,
      });
      throw error;
    }
    return file;
  }

  findChunkIndex(offset        )         {
    const { chunks } = this.manifest;
    if (offset < 0 || offset >= this.manifest.totalBytes) {
      const error = new OfflineError('range-invalid', `bundle offset ${offset} is outside the bundle`, {
        offset,
        totalBytes: this.manifest.totalBytes,
      }, 'bundle-index');
      this.diagnostics?.error('bundle-index', error, {
        bundleId: this.manifest.bundleId,
        operation: 'findChunkIndex',
      });
      throw error;
    }
    let low = 0;
    let high = chunks.length - 1;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const chunk = chunks[middle] ;
      if (offset < chunk.offset) {
        high = middle - 1;
      } else if (offset >= chunk.offset + chunk.size) {
        low = middle + 1;
      } else {
        return middle;
      }
    }
    const error = new OfflineError('range-invalid', `no chunk contains bundle offset ${offset}`, {
      offset,
      chunkCount: chunks.length,
    }, 'bundle-index');
    this.diagnostics?.error('bundle-index', error, {
      bundleId: this.manifest.bundleId,
      operation: 'findChunkIndex',
    });
    throw error;
  }

  spansForBundleRange(bundleOffset        , length        )                      {
    if (!Number.isSafeInteger(bundleOffset) || !Number.isSafeInteger(length) || bundleOffset < 0 || length < 0) {
      const error = new OfflineError('range-invalid', 'invalid bundle range', { bundleOffset, length }, 'bundle-index');
      this.diagnostics?.error('bundle-index', error, {
        bundleId: this.manifest.bundleId,
        operation: 'spansForBundleRange',
      });
      throw error;
    }
    if (bundleOffset + length > this.manifest.totalBytes) {
      const error = new OfflineError('range-invalid', 'bundle range exceeds totalBytes', {
        bundleOffset,
        length,
        totalBytes: this.manifest.totalBytes,
      }, 'bundle-index');
      this.diagnostics?.error('bundle-index', error, {
        bundleId: this.manifest.bundleId,
        operation: 'spansForBundleRange',
      });
      throw error;
    }
    if (length === 0) {
      return [];
    }
    const spans                      = [];
    let position = bundleOffset;
    let remaining = length;
    let chunkIndex = this.findChunkIndex(position);
    while (remaining > 0) {
      const chunk = this.manifest.chunks[chunkIndex];
      if (!chunk) {
        const error = new OfflineError('range-invalid', 'chunk table ended before range completed', {
          position,
          remaining,
        }, 'bundle-index');
        this.diagnostics?.error('bundle-index', error, {
          bundleId: this.manifest.bundleId,
          operation: 'spansForBundleRange',
          chunkIndex,
        });
        throw error;
      }
      const chunkOffset = position - chunk.offset;
      const available = chunk.size - chunkOffset;
      const take = Math.min(remaining, available);
      spans.push({ chunkIndex, chunkOffset, length: take });
      position += take;
      remaining -= take;
      chunkIndex += 1;
    }
    return spans;
  }

  spansForFile(file                   )                      {
    return this.spansForBundleRange(file.bundleOffset, file.size);
  }
}

export function parseOfflineFileIndex(input                 , totalBytes = Number.MAX_SAFE_INTEGER)                      {
  let parsed         ;
  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input);
    } catch (error) {
      throw new OfflineError('manifest-invalid', `file index JSON is invalid: ${errorDetailsMessage(error)}`, {
        length: input.length,
      }, 'file-index', error);
    }
  } else {
    parsed = input;
  }
  if (Array.isArray(parsed)) {
    return validateOfflineBundleFileList(parsed, totalBytes);
  }
  if (isRecord(parsed) && Array.isArray(parsed.files)) {
    return validateOfflineBundleFileList(parsed.files, totalBytes);
  }
  invalid('file index must be an array or an object with a files array', { type: typeof parsed });
}

export async function createOfflineBundleFromFiles(
  filesInput                           ,
  options                             = {},
)                                     {
  if (!Array.isArray(filesInput) || filesInput.length === 0) {
    throw new OfflineError('bundle-empty', 'at least one file is required to create an offline bundle', {}, 'bundle-create');
  }
  const chunkSize = options.chunkSize ?? OFFLINE_DEFAULT_CHUNK_SIZE;
  const maxChunkSize = options.maxChunkSize ?? OFFLINE_DEFAULT_CHUNK_SIZE;
  if (!Number.isSafeInteger(chunkSize) || chunkSize <= 0 || chunkSize > maxChunkSize) {
    throw new OfflineError('bundle-invalid', 'chunkSize must be a positive integer no larger than maxChunkSize', {
      chunkSize,
      maxChunkSize,
    }, 'bundle-create');
  }
  const prepared = filesInput.map((entry) => {
    const path = normalizeBundlePath(entry.path);
    return {
      path,
      bytes: toUint8Array(entry.bytes),
      id: entry.id,
      kind: entry.kind,
    };
  }).sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0);
  const seen = new Set        ();
  for (const entry of prepared) {
    const key = entry.path.toLowerCase();
    if (seen.has(key)) {
      throw new OfflineError('bundle-invalid', `duplicate file path: ${entry.path}`, { path: entry.path }, 'bundle-create');
    }
    seen.add(key);
  }
  const withHashes         
                 
                      
                
                  
                   
     = [];
  for (const entry of prepared) {
    withHashes.push({ ...entry, sha256: await sha256HexBytes(entry.bytes) });
  }
  const identityBytes = new TextEncoder().encode(
    `chunkSize=${chunkSize}\0version=${options.version ?? '1.0.0'}\0profile=${options.profile ?? 'bundle'}\0` +
    withHashes.map((entry) => `${entry.path}\0${entry.sha256}\0`).join(''),
  );
  const identityHash = await sha256HexBytes(identityBytes);
  const bundleId = normalizeBundleId(options.bundleId ?? `${options.profile ?? 'bundle'}-${identityHash.slice(0, 16)}`);
  let totalBytes = 0;
  const files                      = [];
  for (const entry of withHashes) {
    const file                    = {
      path: entry.path,
      bundleOffset: totalBytes,
      size: entry.bytes.length,
      sha256: entry.sha256,
    };
    if (entry.id !== undefined) file.id = entry.id;
    if (entry.kind !== undefined) file.kind = entry.kind;
    files.push(file);
    totalBytes += entry.bytes.length;
  }
  const chunkCount = totalBytes === 0 ? 0 : Math.ceil(totalBytes / chunkSize);
  const chunkBytes               = [];
  for (let index = 0; index < chunkCount; index += 1) {
    const offset = index * chunkSize;
    const size = Math.min(chunkSize, totalBytes - offset);
    chunkBytes.push(new Uint8Array(size));
  }
  for (let fileIndex = 0; fileIndex < withHashes.length; fileIndex += 1) {
    const entry = withHashes[fileIndex] ;
    const file = files[fileIndex] ;
    let sourceOffset = 0;
    let destination = file.bundleOffset;
    while (sourceOffset < entry.bytes.length) {
      const chunkIndex = Math.floor(destination / chunkSize);
      const chunkOffset = destination - chunkIndex * chunkSize;
      const chunk = chunkBytes[chunkIndex] ;
      const take = Math.min(entry.bytes.length - sourceOffset, chunk.length - chunkOffset);
      chunk.set(entry.bytes.subarray(sourceOffset, sourceOffset + take), chunkOffset);
      sourceOffset += take;
      destination += take;
    }
  }
  const chunks                       = [];
  let offset = 0;
  for (let index = 0; index < chunkBytes.length; index += 1) {
    const bytes = chunkBytes[index] ;
    chunks.push({
      index,
      path: `releases/${bundleId}/chunks/${String(index).padStart(6, '0')}.bin`,
      offset,
      size: bytes.length,
      sha256: await sha256HexBytes(bytes),
    });
    offset += bytes.length;
  }
  const manifest                        = {
    schema: OFFLINE_BUNDLE_SCHEMA,
    bundleId,
    version: options.version ?? '1.0.0',
    createdAt: options.createdAt ?? new Date().toISOString(),
    chunkSize,
    totalBytes,
    chunks,
    files,
  };
  if (options.profile) manifest.profile = options.profile;
  if (options.assetManifestPath) {
    manifest.assetManifestPath = normalizeBundlePath(options.assetManifestPath);
  }
  if (options.mirrors) manifest.mirrors = validateMirrors(options.mirrors);
  const serialized = JSON.stringify(manifest);
  const manifestBytes = new TextEncoder().encode(serialized).length;
  const maxManifestBytes = options.maxManifestBytes ?? OFFLINE_MAX_MANIFEST_BYTES;
  if (!options.allowLargeManifest && manifestBytes > maxManifestBytes) {
    throw new OfflineError('manifest-too-large', 'inline offline bundle manifest exceeds the response size budget', {
      manifestBytes,
      maxManifestBytes,
      fileCount: files.length,
    }, 'bundle-create');
  }
  return { manifest: validateOfflineBundleManifest(manifest), chunks: chunkBytes };
}
