import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const reconRoot = path.resolve(scriptDir, '..');
const projectRoot = path.resolve(reconRoot, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(reconRoot, 'package.json'), 'utf8'));
const DEFAULT_CHUNK_SIZE = 8 * 1024 * 1024;
const MANIFEST_BUDGET_BYTES = 8 * 1024 * 1024;
const INLINE_FILE_INDEX_LIMIT_BYTES = 4 * 1024 * 1024;

function buildDiagnostic(level, stage, message, details = {}) {
  const record = {
    timestamp: new Date().toISOString(),
    stage,
    ...details,
  };
  const logger = level === 'error' ? console.error : level === 'warn' ? console.warn : console.info;
  logger(`[MBAACC build-offline] ${stage}: ${message}`, record);
  return record;
}

function assertBuild(condition, code, message, details = {}) {
  if (condition) {
    return;
  }
  buildDiagnostic('error', 'assertion', `[${code}] ${message}`, { code, ...details });
  const error = new Error(`${code}: ${message}`);
  error.code = code;
  error.stage = 'assertion';
  error.details = details;
  throw error;
}

function normalizeBundlePathLocal(value) {
  const normalized = String(value).replaceAll('\\', '/');
  if (!normalized || normalized.startsWith('/') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(normalized)) {
    throw new Error(`Unsafe bundle path: ${value}`);
  }
  for (const segment of normalized.split('/')) {
    if (!segment || segment === '.' || segment === '..' || /[\u0000-\u001f\u007f]/.test(segment)) {
      throw new Error(`Unsafe bundle path segment in ${value}`);
    }
  }
  return normalized.split('/').join('/');
}

function normalizeBundleIdLocal(value) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(value)) {
    throw new Error(`Unsafe bundleId: ${value}`);
  }
  return value;
}

function sha256Buffer(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(filePath)) {
    hash.update(chunk);
  }
  return hash.digest('hex');
}

function compareCodePoints(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function parseCliArgs(argv) {
  const options = {
    profile: 'starter',
    out: 'dist-web',
    bundleId: undefined,
    version: packageJson.version ?? '1.0.0',
    chunkSize: DEFAULT_CHUNK_SIZE,
    createdAt: process.env.SOURCE_DATE_EPOCH
      ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString()
      : new Date().toISOString(),
    skipBuild: false,
    workerName: 'mbaacc-offline',
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const next = () => {
      index += 1;
      if (index >= argv.length) throw new Error(`Missing value for ${argument}`);
      return argv[index];
    };
    if (argument === '--profile') options.profile = next();
    else if (argument === '--out') options.out = next();
    else if (argument === '--bundle-id') options.bundleId = next();
    else if (argument === '--version') options.version = next();
    else if (argument === '--chunk-size') options.chunkSize = Number(next());
    else if (argument === '--created-at') options.createdAt = next();
    else if (argument === '--worker-name') options.workerName = next();
    else if (argument === '--no-build') options.skipBuild = true;
    else if (argument === '--help' || argument === '-h') options.help = true;
    else throw new Error(`Unknown argument: ${argument}`);
  }
  return options;
}

function printHelp() {
  console.log(`Usage: node scripts/build-offline-bundle.mjs [options]

Options:
  --profile starter|full|test   Bundle profile (default: starter)
  --out <directory>             Output directory relative to reconstruction/ (default: dist-web)
  --bundle-id <id>              Override deterministic content-versioned bundle id
  --version <version>           Release version (default: package.json version)
  --chunk-size <bytes>          Chunk size, at most 8388608 (default: 8388608)
  --created-at <ISO date>       Pin manifest timestamp for reproducible output
  --worker-name <name>          Worker name in wrangler.jsonc
  --no-build                    Skip compiling TypeScript modules to dist/ first
  --help                        Show this help`);
}

function ensureSafeOutputPath(outputPath) {
  const resolved = path.resolve(outputPath);
  const root = path.resolve(reconRoot);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error(`Output directory must stay inside ${root}; got ${resolved}`);
  }
  if (resolved === root) {
    throw new Error('Refusing to use the reconstruction root itself as the output directory');
  }
  return resolved;
}

function selectStarterRecord(record) {
  const normalized = record.path.replaceAll('\\', '/').toLowerCase();
  if (normalized === 'charaselect.txt') return true;
  if (normalized === 'data/_type.txt' || normalized === 'data/vector.txt') return true;
  if (normalized === 'bg/bglist.ini') return true;
  if (normalized.startsWith('bgm/')) return true;
  if (normalized.startsWith('grp/')) return true;
  if (normalized.startsWith('data/') && /(?:^|\/)[^/]*_selist\.txt$/.test(normalized)) return true;
  if (/^data\/(?:_csel\/)?(?:csel_)?arc(?:[._]|$)/.test(normalized)) return true;
  if (normalized === 'bg/bg01.dat') return true;
  if ((record.archive === '0007.p' || record.archive === '0008.p') && normalized.startsWith('story/') && record.category === 'text') return true;
  if (normalized.startsWith('se/battle_se/') && /(?:^|\/)s?arc/i.test(normalized)) return true;
  return false;
}

function selectTestRecord(record) {
  const normalized = record.path.replaceAll('\\', '/').toLowerCase();
  return (
    normalized === 'charaselect.txt' ||
    normalized === 'data/arc.ha6' ||
    normalized === 'data/_type.txt' ||
    normalized === 'data/vector.txt' ||
    normalized === 'bg/bglist.ini' ||
    normalized === 'bgm/bgm.txt'
  );
}

export function selectProfileRecord(record, profile) {
  if (profile === 'full') return true;
  if (profile === 'starter') return selectStarterRecord(record);
  if (profile === 'test') return selectTestRecord(record);
  throw new Error(`Unknown profile: ${profile}`);
}

const ROOT_TEXT_PATHS = [
  'Information/GameMenuInfo.ini',
  'Information/OptionInfo.ini',
  'Information/PauseInfo.ini',
  'Information/Training.ini',
  'Information/VSResultInfo.ini',
  'System/_App.ini',
  'System/_KeyConfig.ini',
];

function buildLogicalFileSelection({ manifest, profile }) {
  const includedRecords = [];
  const sourceFilesByKey = new Map();
  const rawFileKeys = new Set();
  const addSource = (logicalPath, sourcePath, kind, id) => {
    const normalized = normalizeBundlePathLocal(logicalPath);
    const key = normalized.toLowerCase();
    if (sourceFilesByKey.has(key)) {
      const existing = sourceFilesByKey.get(key);
      if (path.resolve(existing.sourcePath) !== path.resolve(sourcePath)) {
        throw new Error(`Conflicting sources for logical path ${normalized}: ${existing.sourcePath} vs ${sourcePath}`);
      }
      return;
    }
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`Missing bundle source file ${sourcePath} for logical path ${normalized}`);
    }
    const stat = fs.statSync(sourcePath);
    if (!stat.isFile()) {
      throw new Error(`Bundle source is not a file: ${sourcePath}`);
    }
    sourceFilesByKey.set(key, { path: normalized, sourcePath, kind, id, size: stat.size, hash: null, bytes: null });
  };
  for (const record of manifest.files) {
    const include = selectProfileRecord(record, profile);
    if (!include) continue;
    includedRecords.push(record);
    const rawKey = normalizeBundlePathLocal(record.raw_file).toLowerCase();
    rawFileKeys.add(rawKey);
    addSource(record.raw_file, path.join(projectRoot, ...record.raw_file.split('/')), record.category, `${record.archive}:${record.path}:raw`);
    for (let imageIndex = 0; imageIndex < (record.converted_pngs?.length ?? 0); imageIndex += 1) {
      const image = record.converted_pngs[imageIndex];
      addSource(image.path, path.join(projectRoot, ...image.path.split('/')), image.category ?? 'converted_png', `${record.archive}:${record.path}:png:${imageIndex}`);
    }
  }
  for (const relative of ROOT_TEXT_PATHS) {
    const sourcePath = path.join(projectRoot, ...relative.split('/'));
    if (fs.existsSync(sourcePath)) {
      addSource(relative, sourcePath, 'configuration', relative);
    }
  }
  const filteredManifest = {
    ...manifest,
    files: includedRecords.map((record) => ({
      ...record,
      converted_pngs: (record.converted_pngs ?? []).filter((image) => rawFileKeys.has(normalizeBundlePathLocal(record.raw_file).toLowerCase()) || sourceFilesByKey.has(normalizeBundlePathLocal(image.path).toLowerCase())),
    })),
  };
  const manifestBytes = Buffer.from(JSON.stringify(filteredManifest, null, 2), 'utf8');
  const manifestLogicalPath = 'reconstruction/assets/asset_manifest.json';
  sourceFilesByKey.set(manifestLogicalPath.toLowerCase(), {
    path: manifestLogicalPath,
    sourcePath: null,
    kind: 'asset-manifest',
    id: 'reconstruction:asset-manifest',
    size: manifestBytes.length,
    hash: sha256Buffer(manifestBytes),
    bytes: manifestBytes,
  });
  return Array.from(sourceFilesByKey.values()).sort((left, right) => compareCodePoints(left.path, right.path));
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    crc ^= buffer[index];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}

function encodePngRgba(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * (width * 4 + 1);
    raw[rowOffset] = 0;
    rgba.copy(raw, rowOffset + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createOfflineIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const center = (size - 1) / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - center) / center;
      const dy = (y - center) / center;
      const radius = Math.sqrt(dx * dx + dy * dy);
      const glow = Math.max(0, 1 - radius);
      const stripe = ((x + y) % Math.max(8, Math.round(size / 8))) < Math.max(2, Math.round(size / 32));
      let red = 7 + Math.round(248 * glow * 0.22);
      let green = 8 + Math.round(8 * glow);
      let blue = 15 + Math.round(40 * glow);
      if (stripe && radius < 0.72) {
        red = 255;
        green = 49;
        blue = 91;
      } else if (radius > 0.82 && radius < 0.9) {
        red = 72;
        green = 201;
        blue = 255;
      }
      const index = (y * size + x) * 4;
      rgba[index] = Math.min(255, red);
      rgba[index + 1] = Math.min(255, green);
      rgba[index + 2] = Math.min(255, blue);
      rgba[index + 3] = 255;
    }
  }
  return encodePngRgba(size, size, rgba);
}

class ChunkStreamWriter {
  constructor(directory, chunkSize, bundleId) {
    this.directory = directory;
    this.chunkSize = chunkSize;
    this.bundleId = bundleId;
    this.chunks = [];
    this.chunkIndex = 0;
    this.fd = null;
    this.hash = null;
    this.currentSize = 0;
    this.offset = 0;
    fs.mkdirSync(directory, { recursive: true });
  }

  openNextChunk() {
    if (this.fd !== null) {
      throw new Error('chunk stream tried to open a new chunk before closing the old one');
    }
    const filePath = path.join(this.directory, `${String(this.chunkIndex).padStart(6, '0')}.bin`);
    this.fd = fs.openSync(filePath, 'w');
    this.hash = crypto.createHash('sha256');
    this.currentSize = 0;
  }

  closeCurrentChunk() {
    if (this.fd === null) return;
    fs.closeSync(this.fd);
    this.fd = null;
    if (this.currentSize > 0) {
      this.chunks.push({
        index: this.chunkIndex,
        path: `releases/${this.bundleId}/chunks/${String(this.chunkIndex).padStart(6, '0')}.bin`,
        offset: this.offset,
        size: this.currentSize,
        sha256: this.hash.digest('hex'),
      });
      this.offset += this.currentSize;
      this.chunkIndex += 1;
    }
    this.hash = null;
    this.currentSize = 0;
  }

  append(buffer) {
    const view = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    let position = 0;
    while (position < view.length) {
      if (this.fd === null) {
        this.openNextChunk();
      }
      const take = Math.min(view.length - position, this.chunkSize - this.currentSize);
      fs.writeSync(this.fd, view, position, take);
      this.hash.update(view.subarray(position, position + take));
      this.currentSize += take;
      position += take;
      if (this.currentSize === this.chunkSize) {
        this.closeCurrentChunk();
      }
    }
  }

  appendFile(filePath, expectedSize, expectedHash) {
    const fd = fs.openSync(filePath, 'r');
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    const fileHash = crypto.createHash('sha256');
    let total = 0;
    try {
      while (true) {
        const read = fs.readSync(fd, buffer, 0, buffer.length, null);
        if (read <= 0) break;
        const slice = buffer.subarray(0, read);
        fileHash.update(slice);
        this.append(slice);
        total += read;
      }
    } finally {
      fs.closeSync(fd);
    }
    if (total !== expectedSize) {
      throw new Error(`size changed while building ${filePath}: expected ${expectedSize}, read ${total}`);
    }
    const actualHash = fileHash.digest('hex');
    if (actualHash !== expectedHash) {
      throw new Error(`content changed while building ${filePath}: expected ${expectedHash}, got ${actualHash}`);
    }
  }

  finish() {
    this.closeCurrentChunk();
    return { chunks: this.chunks, totalBytes: this.offset };
  }

  abort() {
    if (this.fd !== null) {
      try {
        fs.closeSync(this.fd);
      } catch {
        // Ignore cleanup errors.
      }
      this.fd = null;
    }
  }
}

function copyDirectory(source, destination) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(sourcePath, destinationPath);
    } else if (entry.isFile()) {
      fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
      fs.copyFileSync(sourcePath, destinationPath);
    }
  }
}

function copyFileRelative(sourceRoot, destinationRoot, relativePath) {
  const sourcePath = path.join(sourceRoot, ...relativePath.split('/'));
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Required static file is missing: ${sourcePath}`);
  }
  const destinationPath = path.join(destinationRoot, ...relativePath.split('/'));
  fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
  fs.copyFileSync(sourcePath, destinationPath);
}

function listFilesRecursive(directory, base = directory) {
  const results = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(fullPath, base));
    } else if (entry.isFile()) {
      results.push({
        fullPath,
        relative: path.relative(base, fullPath).replaceAll('\\', '/'),
        size: fs.statSync(fullPath).size,
      });
    }
  }
  return results;
}

function writeHeadersFile(destination) {
  const content = `/releases/*
  Cache-Control: public, max-age=31556952, immutable

/install-manifest.json
  Cache-Control: public, max-age=0, must-revalidate

/sw.js
  Cache-Control: no-cache

/manifest.webmanifest
  Cache-Control: public, max-age=0, must-revalidate
  Content-Type: application/manifest+json

/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; worker-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
`;
  fs.writeFileSync(destination, content, 'utf8');
}

function writeWranglerConfig(destination, { workerName, outputDirectory }) {
  const config = {
    name: workerName,
    compatibility_date: '2026-12-17',
    assets: {
      directory: '.',
      html_handling: 'auto-trailing-slash',
      not_found_handling: 'none',
    },
  };
  const destinationDirectory = path.resolve(path.dirname(destination));
  const configuredDirectory = path.resolve(destinationDirectory, config.assets.directory);
  assertBuild(
    configuredDirectory === destinationDirectory,
    'wrangler-directory-mismatch',
    'wrangler.jsonc assets.directory must resolve to the directory containing wrangler.jsonc',
    {
      destination,
      configuredDirectory: config.assets.directory,
      destinationDirectory,
      finalOutputDirectory: path.resolve(outputDirectory),
      resolvedConfiguredDirectory: configuredDirectory,
    },
  );
  fs.writeFileSync(destination, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  return config;
}

export async function buildOfflineRelease(inputOptions = {}) {
  const started = Date.now();
  const options = {
    profile: inputOptions.profile ?? 'starter',
    out: inputOptions.out ?? 'dist-web',
    bundleId: inputOptions.bundleId,
    version: inputOptions.version ?? packageJson.version ?? '1.0.0',
    chunkSize: inputOptions.chunkSize ?? DEFAULT_CHUNK_SIZE,
    createdAt: inputOptions.createdAt ?? (process.env.SOURCE_DATE_EPOCH
      ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString()
      : new Date().toISOString()),
    skipBuild: inputOptions.skipBuild === true,
    workerName: inputOptions.workerName ?? 'mbaacc-offline',
    mirrors: inputOptions.mirrors ?? [],
  };
  if (!['starter', 'full', 'test'].includes(options.profile)) {
    throw new Error(`Unsupported profile "${options.profile}". Expected starter, full, or test.`);
  }
  if (!Number.isSafeInteger(options.chunkSize) || options.chunkSize <= 0 || options.chunkSize > DEFAULT_CHUNK_SIZE) {
    throw new Error(`chunkSize must be a positive integer no larger than ${DEFAULT_CHUNK_SIZE} bytes (8 MiB). Got ${options.chunkSize}.`);
  }
  if (Number.isNaN(Date.parse(options.createdAt))) {
    throw new Error(`Invalid --created-at value: ${options.createdAt}`);
  }
  const outDir = ensureSafeOutputPath(path.resolve(reconRoot, options.out));
  const temporaryOut = ensureSafeOutputPath(`${outDir}.tmp-${process.pid}-${Date.now().toString(36)}`);
  console.info('[MBAACC build-offline] starting', {
    profile: options.profile,
    outDir,
    chunkSize: options.chunkSize,
    version: options.version,
    skipBuild: options.skipBuild,
  });
  if (!options.skipBuild) {
    console.info('[MBAACC build-offline] compiling TypeScript modules');
    execFileSync(process.execPath, [path.join(scriptDir, 'build.mjs')], { stdio: 'inherit' });
  }
  let writer = null;
  let committed = false;
  try {
    const offlineBundleModule = await import(pathToFileURL(path.join(reconRoot, 'dist', 'offline-bundle.js')).href);
    const {
      OFFLINE_BUNDLE_SCHEMA,
      validateOfflineBundleManifest,
      normalizeBundlePath,
    } = offlineBundleModule;
    const assetManifestPath = path.join(reconRoot, 'assets', 'asset_manifest.json');
    const assetManifest = JSON.parse(fs.readFileSync(assetManifestPath, 'utf8'));
    if (!assetManifest || !Array.isArray(assetManifest.files)) {
      throw new Error(`Invalid asset manifest at ${assetManifestPath}`);
    }
    const selectedFiles = buildLogicalFileSelection({ manifest: assetManifest, profile: options.profile });
    assertBuild(
      selectedFiles.length > 0,
      'empty-file-selection',
      'bundle profile selected zero logical files',
      { profile: options.profile, assetManifestPath },
    );
    if (options.profile === 'starter' || options.profile === 'full') {
      const stageModule = await import(pathToFileURL(path.join(reconRoot, 'dist', 'stage.js')).href);
      const selectedPathSet = new Set(selectedFiles.map((file) => file.path.toLowerCase()));
      const bgListEntry = selectedFiles.find((file) => file.path.toLowerCase().endsWith('/bg/bglist.ini'))
        ?? selectedFiles.find((file) => file.path.toLowerCase() === 'bg/bglist.ini');
      assertBuild(
        Boolean(bgListEntry),
        'stage-list-missing',
        'stage-bearing bundle profile did not select bg/BgList.ini',
        { profile: options.profile },
      );
      const bgListText = bgListEntry.bytes
        ? bgListEntry.bytes.toString('utf8')
        : fs.readFileSync(bgListEntry.sourcePath, 'utf8');
      const definitions = stageModule.parseBgList(bgListText);
      const referencedDataFiles = Array.from(new Set(
        definitions.map((definition) => definition.dataFile).filter(Boolean),
      ));
      const selectedStageDataFiles = referencedDataFiles.filter((dataFile) => (
        selectedPathSet.has(`extracted/raw/0000/bg/${dataFile.toLowerCase()}.dat`)
      ));
      assertBuild(
        selectedStageDataFiles.length > 0,
        'stage-data-missing',
        'bundle profile selected bg/BgList.ini but none of the stage .dat files it references',
        {
          profile: options.profile,
          referencedCount: referencedDataFiles.length,
          firstReferenced: referencedDataFiles.slice(0, 10),
          selectedBgFiles: selectedFiles
            .map((file) => file.path)
            .filter((file) => file.toLowerCase().includes('/bg/'))
            .slice(0, 20),
        },
      );
      console.info('[MBAACC build-offline] stage selection verified', {
        profile: options.profile,
        bgListPath: bgListEntry.path,
        referencedStages: referencedDataFiles.length,
        selectedStages: selectedStageDataFiles,
      });
    }
    console.info('[MBAACC build-offline] selected logical files', {
      profile: options.profile,
      files: selectedFiles.length,
    });
    let processed = 0;
    let totalSelectedBytes = 0;
    const identity = crypto.createHash('sha256');
    identity.update(`chunkSize=${options.chunkSize}\0version=${options.version}\0profile=${options.profile}\0`);
    for (const file of selectedFiles) {
      if (!file.hash) {
        file.hash = file.bytes ? sha256Buffer(file.bytes) : await sha256File(file.sourcePath);
      }
      totalSelectedBytes += file.size;
      identity.update(`${file.path}\0${file.hash}\0`);
      processed += 1;
      if (processed % 1000 === 0) {
        console.info('[MBAACC build-offline] hashed files', {
          processed,
          total: selectedFiles.length,
          bytes: totalSelectedBytes,
        });
      }
    }
    const contentHash = identity.digest('hex');
    const bundleId = normalizeBundleIdLocal(options.bundleId ?? `${options.profile}-${contentHash.slice(0, 16)}`);
    let realOffset = 0;
    const inlineFiles = [];
    for (let index = 0; index < selectedFiles.length; index += 1) {
      const file = selectedFiles[index];
      const descriptor = {
        id: file.id ?? file.path,
        path: normalizeBundlePath(file.path),
        kind: file.kind ?? 'file',
        bundleOffset: realOffset,
        size: file.size,
        sha256: file.hash,
      };
      inlineFiles.push(descriptor);
      file.bundleOffset = realOffset;
      realOffset += file.size;
    }
    const inlineFilesBytes = Buffer.byteLength(JSON.stringify(inlineFiles), 'utf8');
    const externalFileIndex = inlineFilesBytes > INLINE_FILE_INDEX_LIMIT_BYTES;
    let fileIndexBytes = null;
    let fileIndexDescriptor = null;
    let fileIndexOffset = realOffset;
    if (externalFileIndex) {
      fileIndexBytes = Buffer.from(JSON.stringify({ files: inlineFiles }), 'utf8');
      fileIndexDescriptor = {
        path: `releases/${bundleId}/files.json`,
        bundleOffset: fileIndexOffset,
        size: fileIndexBytes.length,
        sha256: sha256Buffer(fileIndexBytes),
      };
    }
    const totalBytes = realOffset + (externalFileIndex ? fileIndexBytes.length : 0);
    assertBuild(
      totalBytes > 0,
      'empty-bundle',
      'bundle layout produced zero bytes',
      { bundleId, fileCount: inlineFiles.length, profile: options.profile },
    );
    assertBuild(
      inlineFiles.every((file, index) => (
        file.bundleOffset >= 0 &&
        file.size >= 0 &&
        file.bundleOffset + file.size <= realOffset &&
        (index === 0 || file.bundleOffset >= inlineFiles[index - 1].bundleOffset + inlineFiles[index - 1].size)
      )),
      'file-layout-invalid',
      'logical file offsets are out of range or overlap',
      { bundleId, fileCount: inlineFiles.length, realOffset },
    );
    console.info('[MBAACC build-offline] layout complete', {
      bundleId,
      fileCount: inlineFiles.length,
      inlineFileIndexBytes: inlineFilesBytes,
      externalFileIndex,
      totalBytes,
    });
    fs.rmSync(temporaryOut, { recursive: true, force: true });
    fs.mkdirSync(temporaryOut, { recursive: true });
    copyDirectory(path.join(reconRoot, 'dist'), path.join(temporaryOut, 'dist'));
    for (const gameFile of [
      'game/index.html',
      'game/game.css',
      'game/game.js',
      'game/DejaVuSansCondensed.ttf',
      'game/manifest.webmanifest',
      'game/icons/icon-192.png',
      'game/icons/icon-512.png',
      'game/mbaa_op.webm',
    ]) {
      copyFileRelative(reconRoot, temporaryOut, gameFile);
    }
    for (const webFile of ['index.html', 'offline-installer.js', 'offline-installer.css', 'manifest.webmanifest']) {
      copyFileRelative(path.join(reconRoot, 'web'), temporaryOut, webFile);
    }
    for (const relative of ROOT_TEXT_PATHS) {
      const sourcePath = path.join(projectRoot, ...relative.split('/'));
      if (fs.existsSync(sourcePath)) {
        copyFileRelative(projectRoot, temporaryOut, relative);
      }
    }
    fs.mkdirSync(path.join(temporaryOut, 'icons'), { recursive: true });
    fs.writeFileSync(path.join(temporaryOut, 'icons', 'icon-192.png'), createOfflineIcon(192));
    fs.writeFileSync(path.join(temporaryOut, 'icons', 'icon-512.png'), createOfflineIcon(512));
    buildDiagnostic('info', 'shell-copy', 'static app shell, PWA files, icons, and root text copied', {
      temporaryOut,
      bundleId,
    });
    const chunksDirectory = path.join(temporaryOut, 'releases', bundleId, 'chunks');
    writer = new ChunkStreamWriter(chunksDirectory, options.chunkSize, bundleId);
    let written = 0;
    for (const file of selectedFiles) {
      if (file.bytes) {
        writer.append(file.bytes);
      } else {
        writer.appendFile(file.sourcePath, file.size, file.hash);
      }
      written += 1;
      if (written % 1000 === 0) {
        console.info('[MBAACC build-offline] wrote files to chunks', {
          written,
          total: selectedFiles.length,
          currentChunk: writer.chunkIndex,
        });
      }
    }
    if (externalFileIndex) {
      writer.append(fileIndexBytes);
    }
    const { chunks, totalBytes: writtenBytes } = writer.finish();
    writer = null;
    assertBuild(
      writtenBytes === totalBytes,
      'chunk-stream-byte-mismatch',
      'chunk stream byte count does not match the planned bundle layout',
      { bundleId, writtenBytes, expectedBytes: totalBytes, chunks: chunks.length },
    );
    assertBuild(
      chunks.reduce((sum, chunk) => sum + chunk.size, 0) === totalBytes,
      'chunk-manifest-byte-mismatch',
      'chunk table sizes do not sum to the planned bundle size',
      { bundleId, chunks: chunks.length, expectedBytes: totalBytes },
    );
    assertBuild(
      chunks.every((chunk, index) => (
        chunk.index === index &&
        chunk.size > 0 &&
        chunk.size <= options.chunkSize &&
        (index === 0 ? chunk.offset === 0 : chunk.offset === chunks[index - 1].offset + chunks[index - 1].size)
      )),
      'chunk-table-invalid',
      'generated chunk table has invalid indices, offsets, or sizes',
      { bundleId, chunkCount: chunks.length, chunkSize: options.chunkSize },
    );
    const manifest = {
      schema: OFFLINE_BUNDLE_SCHEMA,
      bundleId,
      version: options.version,
      createdAt: options.createdAt,
      profile: options.profile,
      chunkSize: options.chunkSize,
      totalBytes,
      chunks,
      ...(externalFileIndex ? { fileIndex: fileIndexDescriptor } : { files: inlineFiles }),
      assetManifestPath: 'reconstruction/assets/asset_manifest.json',
      mirrors: options.mirrors,
    };
    validateOfflineBundleManifest(manifest);
    buildDiagnostic('info', 'manifest-validated', 'offline bundle manifest passed schema and layout validation', {
      bundleId,
      chunks: chunks.length,
      files: inlineFiles.length,
      externalFileIndex,
      totalBytes,
    });
    const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
    const manifestBytes = Buffer.byteLength(manifestText, 'utf8');
    assertBuild(
      manifestBytes <= MANIFEST_BUDGET_BYTES,
      'manifest-budget-exceeded',
      'manifest exceeds the response size budget',
      { manifestBytes, budgetBytes: MANIFEST_BUDGET_BYTES, bundleId },
    );
    fs.writeFileSync(path.join(temporaryOut, 'install-manifest.json'), manifestText, 'utf8');
    fs.writeFileSync(path.join(temporaryOut, 'releases', bundleId, 'bundle-index.json'), manifestText, 'utf8');
    writeHeadersFile(path.join(temporaryOut, '_headers'));
    const wranglerConfig = writeWranglerConfig(path.join(temporaryOut, 'wrangler.jsonc'), {
      workerName: options.workerName,
      outputDirectory: outDir,
    });
    const appShellFiles = listFilesRecursive(temporaryOut)
      .filter((entry) => !entry.relative.startsWith('releases/'))
      .filter((entry) => !['install-manifest.json', '_headers', 'wrangler.jsonc', 'sw.js'].includes(entry.relative))
      .sort((left, right) => compareCodePoints(left.relative, right.relative));
    const appShellAssets = ['/', '/game/', ...appShellFiles.map((entry) => `/${entry.relative}`)];
    const shellIdentity = crypto.createHash('sha256');
    shellIdentity.update(`bundle=${bundleId}\0profile=${options.profile}\0version=${options.version}\0`);
    for (const entry of appShellFiles) {
      shellIdentity.update(`${entry.relative}\0`);
      shellIdentity.update(await sha256File(entry.fullPath));
    }
    const appShellVersion = `${options.version}-${shellIdentity.digest('hex').slice(0, 16)}`;
    let serviceWorkerSource = fs.readFileSync(path.join(reconRoot, 'web', 'sw.js'), 'utf8');
    if (!serviceWorkerSource.includes('__APP_SHELL_VERSION__') || !serviceWorkerSource.includes('__APP_SHELL_ASSETS__')) {
      throw new Error('web/sw.js is missing required build placeholders');
    }
    serviceWorkerSource = serviceWorkerSource
      .replaceAll('__APP_SHELL_VERSION__', appShellVersion)
      .replace('__APP_SHELL_ASSETS__', JSON.stringify(appShellAssets));
    assertBuild(
      !serviceWorkerSource.includes('__APP_SHELL_VERSION__') && !serviceWorkerSource.includes('__APP_SHELL_ASSETS__'),
      'service-worker-placeholder-remaining',
      'service worker still contains build placeholders after substitution',
      { appShellVersion, appShellAssetCount: appShellAssets.length },
    );
    assertBuild(
      !appShellAssets.some((asset) => asset.startsWith('/releases/') || asset === '/install-manifest.json'),
      'service-worker-cache-scope-invalid',
      'app shell cache list must not contain release chunks or install manifests',
      { appShellVersion, appShellAssetCount: appShellAssets.length },
    );
    fs.writeFileSync(path.join(temporaryOut, 'sw.js'), serviceWorkerSource, 'utf8');
    buildDiagnostic('info', 'service-worker', 'service worker generated with app-shell-only cache', {
      appShellVersion,
      appShellAssetCount: appShellAssets.length,
      cacheExclusions: ['/releases/', '/chunks/', '/bundle-index.json', '/install-manifest.json'],
    });
    const artifactFiles = listFilesRecursive(temporaryOut);
    const oversizedFiles = artifactFiles.filter((entry) => entry.size > 25 * 1024 * 1024);
    assertBuild(
      oversizedFiles.length === 0,
      'artifact-over-25mib',
      'output contains files above the Cloudflare 25 MiB per-file limit',
      { oversizedFiles: oversizedFiles.map((entry) => ({ path: entry.relative, size: entry.size })).slice(0, 20) },
    );
    const oversizedChunks = artifactFiles.filter((entry) => entry.relative.includes('/chunks/') && entry.size > options.chunkSize);
    assertBuild(
      oversizedChunks.length === 0,
      'chunk-over-configured-size',
      'output contains chunks above the configured chunkSize',
      { chunkSize: options.chunkSize, oversizedChunks: oversizedChunks.map((entry) => ({ path: entry.relative, size: entry.size })).slice(0, 20) },
    );
    assertBuild(
      artifactFiles.length <= 20000,
      'artifact-file-limit-exceeded',
      'output exceeds Cloudflare static asset file limit',
      { artifactFileCount: artifactFiles.length, limit: 20000 },
    );
    const forbiddenKeys = ['main', 'd1_databases', 'kv_namespaces', 'r2_buckets', 'durable_objects', 'queues', 'services'];
    for (const key of forbiddenKeys) {
      assertBuild(
        !Object.prototype.hasOwnProperty.call(wranglerConfig, key),
        'wrangler-config-not-assets-only',
        'wrangler.jsonc must be assets-only',
        { forbiddenKey: key, wranglerConfig },
      );
    }
    buildDiagnostic('info', 'artifact-limits', 'artifact sizes, counts, and assets-only configuration verified', {
      artifactFileCount: artifactFiles.length,
      largestArtifact: artifactFiles.reduce((largest, entry) => (!largest || entry.size > largest.size ? entry : largest), null),
      chunkSize: options.chunkSize,
      assetsOnly: true,
    });
    validateOfflineBundleManifest(JSON.parse(manifestText));
    if (fs.existsSync(outDir)) {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
    fs.renameSync(temporaryOut, outDir);
    committed = true;
    assertBuild(
      fs.existsSync(path.join(outDir, 'install-manifest.json')) &&
      fs.existsSync(path.join(outDir, 'sw.js')) &&
      fs.existsSync(path.join(outDir, 'wrangler.jsonc')) &&
      fs.existsSync(path.join(outDir, 'releases', bundleId, 'bundle-index.json')),
      'committed-release-incomplete',
      'committed release is missing required manifest or PWA files',
      { outDir, bundleId },
    );
    const elapsedMs = Date.now() - started;
    const summary = {
      profile: options.profile,
      bundleId,
      outDir,
      version: options.version,
      createdAt: options.createdAt,
      chunkSize: options.chunkSize,
      chunks: chunks.length,
      files: inlineFiles.length,
      externalFileIndex,
      totalBytes,
      manifestBytes,
      appShellFiles: appShellAssets.length,
      appShellAssets,
      appShellVersion,
      artifactFileCount: artifactFiles.length,
      wranglerConfigPath: path.join(outDir, 'wrangler.jsonc'),
      elapsedMs,
    };
    console.info('[MBAACC build-offline] release ready', summary);
    buildDiagnostic('info', 'commit', 'output atomically committed and verified', {
      outDir,
      bundleId,
      artifactFileCount: artifactFiles.length,
      elapsedMs,
    });
    return summary;
  } catch (error) {
    writer?.abort();
    if (!committed) {
      try {
        if (fs.existsSync(temporaryOut)) {
          fs.rmSync(temporaryOut, { recursive: true, force: true });
        }
      } catch {
        // Preserve the original build error.
      }
    }
    console.error('[MBAACC build-offline] FAILED', {
      profile: options.profile,
      outDir,
      errorName: error?.name,
      errorCode: error?.code,
      errorStage: error?.stage,
      errorMessage: error?.message,
      errorDetails: error?.details,
      stack: error?.stack,
      temporaryOut,
      committed,
    });
    throw error;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const options = parseCliArgs(process.argv.slice(2));
    if (options.help) {
      printHelp();
    } else {
      await buildOfflineRelease(options);
    }
  } catch (error) {
    console.error('[MBAACC build-offline] CLI failed', {
      errorName: error?.name,
      errorMessage: error?.message,
      stack: error?.stack,
    });
    process.exitCode = 1;
  }
}
