import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const reconRoot = path.resolve(scriptDir, '..');
const MAX_ASSET_BYTES = 25 * 1024 * 1024;
const MAX_ASSET_FILES = 20000;
const MAX_MANIFEST_BYTES = 8 * 1024 * 1024;

function deployDiagnostic(level, stage, message, details = {}) {
  const record = {
    timestamp: new Date().toISOString(),
    stage,
    ...details,
  };
  const logger = level === 'error' ? console.error : level === 'warn' ? console.warn : console.info;
  logger(`[MBAACC deploy] ${stage}: ${message}`, record);
  return record;
}

function assertDeploy(condition, code, message, details = {}, stage = 'assertion') {
  if (condition) {
    return;
  }
  deployDiagnostic('error', stage, `[${code}] ${message}`, { code, ...details });
  const error = new Error(`${code}: ${message}`);
  error.code = code;
  error.stage = stage;
  error.details = details;
  throw error;
}

function isDeploymentConfigFile(relative) {
  const normalized = relative.replaceAll('\\', '/').toLowerCase();
  return (
    normalized === '_headers' ||
    normalized === '_redirects' ||
    normalized === 'wrangler.jsonc' ||
    normalized === 'wrangler.toml' ||
    normalized === '.assetsignore'
  );
}

function defaultWranglerConfigPaths(env) {
  const home = env.USERPROFILE || env.HOME || os.homedir();
  const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const localAppData = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const paths = [];
  if (env.WRANGLER_HOME) {
    paths.push(path.join(env.WRANGLER_HOME, 'config', 'default.toml'));
  }
  paths.push(
    path.join(home, '.wrangler', 'config', 'default.toml'),
    path.join(appData, 'xdg.config', '.wrangler', 'config', 'default.toml'),
    path.join(localAppData, 'xdg.config', '.wrangler', 'config', 'default.toml'),
    path.join(home, '.config', '.wrangler', 'config', 'default.toml'),
  );
  return Array.from(new Set(paths));
}

function defaultWranglerAccountCachePaths(env) {
  const home = env.USERPROFILE || env.HOME || os.homedir();
  const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const localAppData = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const paths = [];
  if (env.WRANGLER_HOME) {
    paths.push(path.join(env.WRANGLER_HOME, 'cache', 'wrangler-account.json'));
  }
  paths.push(
    path.join(home, '.wrangler', 'cache', 'wrangler-account.json'),
    path.join(appData, 'xdg.config', '.wrangler', 'cache', 'wrangler-account.json'),
    path.join(localAppData, 'xdg.config', '.wrangler', 'cache', 'wrangler-account.json'),
    path.join(home, '.config', '.wrangler', 'cache', 'wrangler-account.json'),
  );
  return Array.from(new Set(paths));
}

function parseWranglerTomlString(source, key) {
  const pattern = new RegExp(`^\\s*${key.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}\\s*=\\s*("(?:\\\\.|[^"\\\\])*")\\s*$`, 'm');
  const match = source.match(pattern);
  if (!match) {
    return null;
  }
  try {
    return JSON.parse(match[1]);
  } catch {
    return match[1].slice(1, -1);
  }
}

export function resolveWranglerOAuthCredentials(options = {}) {
  const env = options.env ?? process.env;
  const configPaths = options.configPaths ?? defaultWranglerConfigPaths(env);
  const accountCachePaths = options.accountCachePaths ?? defaultWranglerAccountCachePaths(env);
  const now = options.now ?? Date.now();
  const candidates = [];
  for (const configPath of configPaths) {
    if (!fs.existsSync(configPath)) {
      continue;
    }
    try {
      const stat = fs.statSync(configPath);
      const source = fs.readFileSync(configPath, 'utf8');
      const token = parseWranglerTomlString(source, 'oauth_token');
      if (!token) {
        continue;
      }
      const expirationTime = parseWranglerTomlString(source, 'expiration_time');
      const expirationMs = expirationTime ? Date.parse(expirationTime) : NaN;
      candidates.push({
        configPath,
        token,
        expirationTime,
        expirationMs,
        expired: !Number.isFinite(expirationMs) || expirationMs <= now,
        mtimeMs: stat.mtimeMs,
      });
    } catch {
      // Ignore unreadable or malformed Wrangler config candidates.
    }
  }
  candidates.sort((left, right) => {
    if (left.expired !== right.expired) {
      return left.expired ? 1 : -1;
    }
    return right.mtimeMs - left.mtimeMs;
  });
  const selected = candidates[0] ?? null;
  if (!selected) {
    return null;
  }
  let accountId = null;
  let accountName = null;
  let accountCachePath = null;
  for (const cachePath of accountCachePaths) {
    if (!fs.existsSync(cachePath)) {
      continue;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      if (parsed?.account?.id) {
        accountId = String(parsed.account.id);
        accountName = parsed.account.name ? String(parsed.account.name) : null;
        accountCachePath = cachePath;
        break;
      }
    } catch {
      // Ignore malformed account cache entries and continue searching.
    }
  }
  return {
    ...selected,
    accountId,
    accountName,
    accountCachePath,
  };
}

export function resolveCloudflareAuth(options = {}) {
  const env = options.env ?? process.env;
  const providedAccountId = String(options.accountId ?? '').trim();
  const providedToken = String(options.token ?? '').trim();
  const envAccountId = String(env.CLOUDFLARE_ACCOUNT_ID ?? env.CF_ACCOUNT_ID ?? '').trim();
  const envToken = String(env.CLOUDFLARE_API_TOKEN ?? env.CF_API_TOKEN ?? '').trim();
  const explicitAccountId = providedAccountId || envAccountId;
  const explicitToken = providedToken || envToken;
  const wrangler = (!explicitAccountId || !explicitToken)
    ? resolveWranglerOAuthCredentials({
        env,
        configPaths: options.configPaths,
        accountCachePaths: options.accountCachePaths,
        now: options.now,
      })
    : null;
  const accountId = explicitAccountId || wrangler?.accountId || '';
  const token = explicitToken || wrangler?.token || '';
  return {
    accountId,
    token,
    tokenSource: providedToken ? 'option' : envToken ? 'environment' : wrangler?.token ? 'wrangler-oauth' : 'none',
    accountSource: providedAccountId ? 'option' : envAccountId ? 'environment' : wrangler?.accountId ? 'wrangler-account-cache' : 'none',
    wranglerConfigPath: wrangler?.configPath ?? null,
    wranglerExpirationTime: wrangler?.expirationTime ?? null,
    wranglerExpired: wrangler?.expired ?? false,
    wranglerAccountName: wrangler?.accountName ?? null,
  };
}

function parseCliArgs(argv) {
  const options = {
    dir: 'dist-web',
    name: 'mbaacc-offline',
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID ?? process.env.CF_ACCOUNT_ID ?? '',
    token: process.env.CLOUDFLARE_API_TOKEN ?? process.env.CF_API_TOKEN ?? '',
    apiBase: process.env.CLOUDFLARE_API_BASE ?? 'https://api.cloudflare.com/client/v4',
    compatibilityDate: '2026-12-17',
    dryRun: false,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const next = () => {
      index += 1;
      if (index >= argv.length) throw new Error(`Missing value for ${argument}`);
      return argv[index];
    };
    if (argument === '--dir') options.dir = next();
    else if (argument === '--name') options.name = next();
    else if (argument === '--account-id') options.accountId = next();
    else if (argument === '--token') options.token = next();
    else if (argument === '--api-base') options.apiBase = next();
    else if (argument === '--compatibility-date') options.compatibilityDate = next();
    else if (argument === '--dry-run') options.dryRun = true;
    else if (argument === '--skip-workers-dev-route') options.enableWorkersDev = false;
    else if (argument === '--help' || argument === '-h') options.help = true;
    else throw new Error(`Unknown argument: ${argument}`);
  }
  return options;
}

function printHelp() {
  console.log(`Usage: node scripts/deploy-cloudflare.mjs [options]

Deploys an assets-only Workers Static Assets release using the Cloudflare bulk
bucket upload API. Every upload request carries a whole server-requested bucket;
all buckets use the session upload JWT, and the final 201 bucket response
provides the completion JWT. The script never falls back to one-file-at-a-time
uploads.

Options:
  --dir <directory>             Release directory relative to reconstruction/ (default: dist-web)
  --name <worker-name>          Cloudflare Worker name (default: mbaacc-offline)
  --account-id <id>             Cloudflare account id (or CLOUDFLARE_ACCOUNT_ID)
  --token <token>               Cloudflare API token (or CLOUDFLARE_API_TOKEN;
                                falls back to the cached Wrangler OAuth login)
  --api-base <url>              Cloudflare API base URL
  --compatibility-date <date>   Workers compatibility date
  --skip-workers-dev-route      Do not enable the Worker's workers.dev route
  --dry-run                     Run preflight checks without network access
  --help                        Show this help`);
}

function compareCodePoints(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function normalizeRelativePath(relative) {
  const normalized = relative.replaceAll('\\', '/');
  if (!normalized || normalized.startsWith('/') || normalized.split('/').includes('..')) {
    throw new Error(`Unsafe release asset path: ${relative}`);
  }
  return normalized;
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

function listFiles(directory, base = directory) {
  const results = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFiles(fullPath, base));
    } else if (entry.isFile()) {
      results.push({
        fullPath,
        relative: normalizeRelativePath(path.relative(base, fullPath)),
        size: fs.statSync(fullPath).size,
      });
    }
  }
  return results;
}

function parseJsonWithCommentStrip(source, filePath) {
  try {
    return JSON.parse(source);
  } catch {
    const stripped = source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1')
      .replace(/,\s*([}\]])/g, '$1');
    try {
      return JSON.parse(stripped);
    } catch (error) {
      throw new Error(`Invalid JSON in ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

function resolveReleaseFile(directory, urlPath) {
  const normalized = String(urlPath).replace(/^\/+/, '');
  const target = path.resolve(directory, ...normalized.split('/').filter(Boolean));
  assertDeploy(
    target === path.resolve(directory) || target.startsWith(`${path.resolve(directory)}${path.sep}`),
    'asset-path-escape',
    'release URL path escapes the release directory',
    { urlPath, target, directory },
    'preflight',
  );
  return target;
}

export async function preflightRelease(directory) {
  const resolvedDirectory = path.resolve(directory);
  const started = Date.now();
  if (!fs.existsSync(resolvedDirectory) || !fs.statSync(resolvedDirectory).isDirectory()) {
    throw new Error(`Release directory does not exist: ${resolvedDirectory}`);
  }
  const manifestPath = path.join(resolvedDirectory, 'install-manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing install-manifest.json in ${resolvedDirectory}`);
  }
  const manifestBytes = fs.readFileSync(manifestPath);
  assertDeploy(
    manifestBytes.length <= MAX_MANIFEST_BYTES,
    'manifest-too-large',
    'install-manifest.json exceeds the response size budget',
    { manifestBytes: manifestBytes.length, budgetBytes: MAX_MANIFEST_BYTES },
    'preflight',
  );
  const { parseOfflineBundleManifest } = await import(pathToFileURL(path.join(reconRoot, 'dist', 'offline-bundle.js')).href);
  const manifest = parseOfflineBundleManifest(manifestBytes.toString('utf8'));
  assertDeploy(
    manifest.chunkSize > 0 && manifest.chunkSize <= 8 * 1024 * 1024,
    'chunk-size-exceeds-cap',
    'manifest chunkSize exceeds the 8 MiB production cap',
    { chunkSize: manifest.chunkSize, maximum: 8 * 1024 * 1024 },
    'preflight',
  );
  const verificationFailures = [];
  let verifiedChunkBytes = 0;
  for (const chunk of manifest.chunks) {
    const chunkPath = path.join(resolvedDirectory, ...chunk.path.split('/'));
    if (!fs.existsSync(chunkPath)) {
      const failure = { chunk: chunk.index, path: chunk.path, error: 'missing' };
      verificationFailures.push(failure);
      deployDiagnostic('error', 'preflight-chunk', `chunk ${chunk.index} is missing`, failure);
      continue;
    }
    const stat = fs.statSync(chunkPath);
    if (stat.size !== chunk.size) {
      const failure = { chunk: chunk.index, path: chunk.path, error: 'size-mismatch', expected: chunk.size, actual: stat.size };
      verificationFailures.push(failure);
      deployDiagnostic('error', 'preflight-chunk', `chunk ${chunk.index} size mismatch`, failure);
      continue;
    }
    if (stat.size > 8 * 1024 * 1024) {
      const failure = { chunk: chunk.index, path: chunk.path, error: 'chunk-too-large', size: stat.size };
      verificationFailures.push(failure);
      deployDiagnostic('error', 'preflight-chunk', `chunk ${chunk.index} exceeds 8 MiB`, failure);
      continue;
    }
    const actualHash = await sha256File(chunkPath);
    if (actualHash !== chunk.sha256) {
      const failure = { chunk: chunk.index, path: chunk.path, error: 'hash-mismatch', expected: chunk.sha256, actual: actualHash };
      verificationFailures.push(failure);
      deployDiagnostic('error', 'preflight-chunk', `chunk ${chunk.index} hash mismatch`, failure);
      continue;
    }
    verifiedChunkBytes += stat.size;
  }
  assertDeploy(
    verificationFailures.length === 0,
    'chunk-verification-failed',
    'one or more chunks failed size or SHA-256 verification',
    { failureCount: verificationFailures.length, failures: verificationFailures.slice(0, 10) },
    'preflight',
  );
  assertDeploy(
    verifiedChunkBytes === manifest.totalBytes,
    'verified-byte-total-mismatch',
    'verified chunk bytes do not match manifest totalBytes',
    { verifiedChunkBytes, totalBytes: manifest.totalBytes },
    'preflight',
  );
  const bundleIndexPath = path.join(resolvedDirectory, 'releases', manifest.bundleId, 'bundle-index.json');
  assertDeploy(
    fs.existsSync(bundleIndexPath),
    'bundle-index-missing',
    'missing per-release bundle-index.json',
    { bundleIndexPath },
    'preflight',
  );
  const releaseManifestBytes = fs.readFileSync(bundleIndexPath);
  const manifestSha256 = sha256Buffer(manifestBytes);
  const releaseManifestSha256 = sha256Buffer(releaseManifestBytes);
  assertDeploy(
    releaseManifestBytes.equals(manifestBytes),
    'release-manifest-mismatch',
    'install-manifest.json and per-release bundle-index.json are not byte-identical',
    { manifestSha256, releaseManifestSha256, bundleIndexPath },
    'preflight',
  );
  const releaseManifest = parseOfflineBundleManifest(releaseManifestBytes.toString('utf8'));
  assertDeploy(
    releaseManifest.bundleId === manifest.bundleId,
    'bundle-id-mismatch',
    'install-manifest.json and per-release bundle-index.json disagree on bundleId',
    { manifestBundleId: manifest.bundleId, releaseBundleId: releaseManifest.bundleId },
    'preflight',
  );
  const wranglerPath = path.join(resolvedDirectory, 'wrangler.jsonc');
  assertDeploy(
    fs.existsSync(wranglerPath),
    'wrangler-config-missing',
    'missing wrangler.jsonc',
    { wranglerPath },
    'preflight',
  );
  const wrangler = parseJsonWithCommentStrip(fs.readFileSync(wranglerPath, 'utf8'), wranglerPath);
  const forbiddenKeys = ['main', 'd1_databases', 'kv_namespaces', 'r2_buckets', 'durable_objects', 'queues', 'services'];
  const forbiddenPresent = forbiddenKeys.filter((key) => Object.prototype.hasOwnProperty.call(wrangler, key));
  assertDeploy(
    forbiddenPresent.length === 0,
    'wrangler-config-not-assets-only',
    'wrangler.jsonc must be assets-only',
    { forbiddenPresent, wrangler },
    'preflight',
  );
  assertDeploy(
    Boolean(wrangler.assets) && typeof wrangler.assets.directory === 'string',
    'wrangler-config-invalid',
    'wrangler.jsonc is missing assets.directory',
    { wrangler },
    'preflight',
  );
  assertDeploy(
    wrangler.assets.html_handling === 'auto-trailing-slash' && wrangler.assets.not_found_handling === 'none',
    'wrangler-routing-config-invalid',
    'wrangler.jsonc must use html_handling=auto-trailing-slash and not_found_handling=none for the installer/game split',
    {
      html_handling: wrangler.assets.html_handling ?? null,
      not_found_handling: wrangler.assets.not_found_handling ?? null,
    },
    'preflight',
  );
  const configuredAssetsDirectory = path.resolve(resolvedDirectory, wrangler.assets.directory);
  assertDeploy(
    configuredAssetsDirectory === resolvedDirectory,
    'wrangler-directory-mismatch',
    'wrangler.jsonc assets.directory does not resolve to the release directory',
    { configuredAssetsDirectory, resolvedDirectory, configuredDirectory: wrangler.assets.directory },
    'preflight',
  );
  assertDeploy(
    fs.existsSync(path.join(resolvedDirectory, '_headers')),
    'headers-file-missing',
    'missing _headers file for immutable chunk caching and CSP',
    { resolvedDirectory },
    'preflight',
  );
  const headersText = fs.readFileSync(path.join(resolvedDirectory, '_headers'), 'utf8');
  const headerLines = headersText.split(/\r?\n/);
  const headerRuleCount = headerLines.filter((line) => line.length > 0 && !/^\s/.test(line)).length;
  const oversizedHeaderLines = headerLines.filter((line) => line.length > 2000).length;
  assertDeploy(
    headerRuleCount <= 100 && oversizedHeaderLines === 0,
    'headers-file-invalid',
    '_headers exceeds Cloudflare rule-count or line-length limits',
    { headerRuleCount, limit: 100, oversizedHeaderLines, maxLineLength: 2000 },
    'preflight',
  );
  assertDeploy(
    headersText.includes('/releases/*') && headersText.includes('immutable') && headersText.includes('Content-Security-Policy'),
    'headers-policy-missing',
    '_headers must contain immutable /releases/* caching and a Content-Security-Policy',
    { headerRuleCount },
    'preflight',
  );
  const serviceWorkerPath = path.join(resolvedDirectory, 'sw.js');
  assertDeploy(
    fs.existsSync(serviceWorkerPath),
    'service-worker-missing',
    'missing sw.js service worker',
    { serviceWorkerPath },
    'preflight',
  );
  const serviceWorkerText = fs.readFileSync(serviceWorkerPath, 'utf8');
  assertDeploy(
    !serviceWorkerText.includes('__APP_SHELL_VERSION__') && !serviceWorkerText.includes('__APP_SHELL_ASSETS__'),
    'service-worker-placeholder-remaining',
    'sw.js still contains unreplaced build placeholders',
    { serviceWorkerPath },
    'preflight',
  );
  assertDeploy(
    serviceWorkerText.includes('isBulkReleasePath') && serviceWorkerText.includes("pathname.startsWith('/releases/')"),
    'service-worker-cache-scope-invalid',
    'sw.js does not explicitly exclude /releases/ bulk chunks from Cache Storage',
    { serviceWorkerPath },
    'preflight',
  );
  const appShellMatch = serviceWorkerText.match(/const APP_SHELL_ASSETS = (\[[^\n]+\]);/);
  assertDeploy(
    Boolean(appShellMatch),
    'service-worker-shell-list-missing',
    'sw.js does not expose a parsable APP_SHELL_ASSETS list',
    { serviceWorkerPath },
    'preflight',
  );
  let appShellAssets = [];
  try {
    appShellAssets = JSON.parse(appShellMatch[1]);
  } catch (error) {
    assertDeploy(false, 'service-worker-shell-list-invalid', 'sw.js APP_SHELL_ASSETS is not valid JSON', {
      serviceWorkerPath,
      parseError: error instanceof Error ? error.message : String(error),
    }, 'preflight');
  }
  assertDeploy(
    Array.isArray(appShellAssets) && appShellAssets.includes('/') && appShellAssets.includes('/game/') && appShellAssets.includes('/dist/index.js'),
    'service-worker-shell-list-incomplete',
    'sw.js APP_SHELL_ASSETS is missing required shell entries',
    { appShellAssetCount: Array.isArray(appShellAssets) ? appShellAssets.length : null },
    'preflight',
  );
  const missingAppShellAssets = appShellAssets.filter((asset) => {
    if (asset === '/') return !fs.existsSync(path.join(resolvedDirectory, 'index.html'));
    if (asset === '/game/') return !fs.existsSync(path.join(resolvedDirectory, 'game', 'index.html'));
    return !fs.existsSync(resolveReleaseFile(resolvedDirectory, asset));
  });
  assertDeploy(
    missingAppShellAssets.length === 0,
    'service-worker-shell-asset-missing',
    'sw.js app shell lists assets that are missing from the release directory',
    { missingAppShellAssets },
    'preflight',
  );
  const webManifestPath = path.join(resolvedDirectory, 'manifest.webmanifest');
  assertDeploy(fs.existsSync(webManifestPath), 'web-manifest-missing', 'missing manifest.webmanifest', { webManifestPath }, 'preflight');
  const webManifest = JSON.parse(fs.readFileSync(webManifestPath, 'utf8'));
  for (const icon of webManifest.icons ?? []) {
    const iconPath = path.join(resolvedDirectory, String(icon.src).replace(/^\/+/, ''));
    assertDeploy(
      fs.existsSync(iconPath),
      'web-manifest-icon-missing',
      'web manifest references a missing icon',
      { icon: icon.src, iconPath },
      'preflight',
    );
  }
  const files = listFiles(resolvedDirectory).sort((left, right) => compareCodePoints(left.relative, right.relative));
  assertDeploy(
    files.length <= MAX_ASSET_FILES,
    'file-limit-exceeded',
    'release contains more files than the Workers free-plan limit',
    { fileCount: files.length, limit: MAX_ASSET_FILES },
    'preflight',
  );
  const oversized = files.filter((entry) => entry.size > MAX_ASSET_BYTES);
  for (const entry of oversized) {
    deployDiagnostic('error', 'preflight-file', 'release file exceeds 25 MiB', { path: entry.relative, size: entry.size });
  }
  assertDeploy(
    oversized.length === 0,
    'file-too-large',
    'release contains files above 25 MiB',
    { oversizedFiles: oversized.map((entry) => ({ path: entry.relative, size: entry.size })).slice(0, 20) },
    'preflight',
  );
  const excludedConfigFiles = files.filter((entry) => isDeploymentConfigFile(entry.relative)).map((entry) => entry.relative);
  const deployableFiles = files.filter((entry) => !isDeploymentConfigFile(entry.relative));
  const totalBytes = files.reduce((sum, entry) => sum + entry.size, 0);
  const deployableBytes = deployableFiles.reduce((sum, entry) => sum + entry.size, 0);
  const largest = files.reduce((best, entry) => (!best || entry.size > best.size ? entry : best), null);
  const report = {
    ok: true,
    directory: resolvedDirectory,
    bundleId: manifest.bundleId,
    version: manifest.version,
    profile: manifest.profile ?? null,
    fileCount: files.length,
    deployableFileCount: deployableFiles.length,
    excludedConfigFiles,
    totalBytes,
    deployableBytes,
    chunkCount: manifest.chunks.length,
    verifiedChunkBytes,
    manifestBytes: manifestBytes.length,
    largestFile: largest ? { path: largest.relative, size: largest.size } : null,
    wranglerName: wrangler.name ?? null,
    assetsOnly: true,
    appShellAssetCount: appShellAssets.length,
    bulkUploadExpected: true,
    bulkUploadMode: 'server-buckets-session-jwt',
    elapsedMs: Date.now() - started,
  };
  console.info('[MBAACC deploy] preflight passed', report);
  return report;
}

function mimeTypeForPath(relativePath) {
  const extension = path.extname(relativePath).toLowerCase();
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.ini': 'text/plain; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.wasm': 'application/wasm',
    '.bin': 'application/octet-stream',
  };
  return types[extension] ?? 'application/octet-stream';
}

export async function buildCloudflareAssetManifest(directory) {
  const resolvedDirectory = path.resolve(directory);
  const allFiles = listFiles(resolvedDirectory).sort((left, right) => compareCodePoints(left.relative, right.relative));
  const files = allFiles.filter((entry) => !isDeploymentConfigFile(entry.relative));
  assertDeploy(
    files.length > 0,
    'asset-manifest-empty',
    'release has no deployable static assets',
    { directory: resolvedDirectory, totalFiles: allFiles.length },
    'asset-manifest',
  );
  const manifest = {};
  const hashToRelativePath = new Map();
  const seenHashes = new Set();
  let totalBytes = 0;
  let processed = 0;
  for (const file of files) {
    const bytes = fs.readFileSync(file.fullPath);
    const extension = path.extname(file.relative).slice(1);
    const hash = crypto.createHash('sha256').update(bytes).update(extension).digest('hex').slice(0, 32);
    assertDeploy(
      /^[0-9a-f]{32}$/.test(hash),
      'asset-hash-invalid',
      'computed Cloudflare asset hash is not 32 lowercase hex characters',
      { path: file.relative, hash },
      'asset-manifest',
    );
    const key = `/${file.relative}`;
    manifest[key] = { hash, size: bytes.length };
    if (!hashToRelativePath.has(hash)) {
      hashToRelativePath.set(hash, file.relative);
    }
    seenHashes.add(hash);
    totalBytes += bytes.length;
    processed += 1;
    if (processed % 50 === 0 || processed === files.length) {
      console.info('[MBAACC deploy] hashed Cloudflare assets', {
        processed,
        total: files.length,
        current: file.relative,
        bytes: totalBytes,
        uniqueHashes: seenHashes.size,
      });
    }
  }
  assertDeploy(
    Object.keys(manifest).length === files.length,
    'asset-manifest-count-mismatch',
    'Cloudflare asset manifest entry count does not match the deployable file count',
    { manifestEntries: Object.keys(manifest).length, fileCount: files.length },
    'asset-manifest',
  );
  assertDeploy(
    hashToRelativePath.size === seenHashes.size,
    'asset-hash-map-mismatch',
    'Cloudflare hash-to-path index is inconsistent with the manifest',
    { hashMapSize: hashToRelativePath.size, uniqueHashes: seenHashes.size },
    'asset-manifest',
  );
  return {
    manifest,
    hashToRelativePath,
    fileCount: files.length,
    uniqueHashCount: seenHashes.size,
    excludedConfigFiles: allFiles.filter((entry) => isDeploymentConfigFile(entry.relative)).map((entry) => entry.relative),
    totalBytes,
  };
}

function isGatewayStatus(status) {
  return status === 408 || status === 429 || status >= 500;
}

async function sleepWithBackoff(sleep, attempt) {
  await sleep(Math.min(30000, 500 * Math.pow(2, attempt - 1)));
}

async function parseCloudflareResponse(response, stage, context = {}) {
  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = null;
  }
  const ok = response.ok && (!payload || payload.success !== false);
  if (!ok) {
    const errors = payload?.errors ?? null;
    throw new Error(`${stage} failed with HTTP ${response.status}: ${errors ? JSON.stringify(errors) : text.slice(0, 800)}`);
  }
  return payload?.result ?? payload ?? {};
}

async function uploadBulkBucket(options, bucket, hashToRelativePath, index, total, uploadJwt) {
  const { dir, accountId, token, apiBase, fetchImpl, retries, sleep, diagnostics } = options;
  const isFinalBucket = index === total - 1;
  assertDeploy(
    Array.isArray(bucket) && bucket.length > 0,
    'bulk-bucket-empty',
    'Cloudflare returned an empty bulk upload bucket',
    { bucketIndex: index, totalBuckets: total },
    'bulk-upload',
  );
  assertDeploy(
    typeof uploadJwt === 'string' && uploadJwt.length > 0,
    'bulk-upload-jwt-missing',
    'bulk upload was invoked without the session upload JWT',
    { bucketIndex: index, totalBuckets: total },
    'bulk-upload',
  );
  const bucketBytes = bucket.reduce((sum, hash) => {
    const relativePath = hashToRelativePath.get(hash);
    assertDeploy(
      Boolean(relativePath),
      'bulk-bucket-unknown-hash',
      'Cloudflare requested a hash that is not present in the local manifest',
      { bucketIndex: index, hash },
      'bulk-upload',
    );
    return sum + fs.statSync(path.join(dir, ...relativePath.split('/'))).size;
  }, 0);
  diagnostics.info('bulk-upload', `starting bulk bucket ${index + 1}/${total}`, {
    bucketIndex: index,
    totalBuckets: total,
    filesInBucket: bucket.length,
    bucketBytes,
    request: 'multipart bulk ?base64=true',
    isFinalBucket,
    uploadJwtSource: 'assets-upload-session',
  });
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      const form = new FormData();
      for (const hash of bucket) {
        const relativePath = hashToRelativePath.get(hash);
        assertDeploy(Boolean(relativePath), 'bulk-bucket-unknown-hash', 'Cloudflare requested an unknown asset hash', {
          bucketIndex: index,
          hash,
        }, 'bulk-upload');
        const bytes = fs.readFileSync(path.join(dir, ...relativePath.split('/')));
        const base64 = bytes.toString('base64');
        const blob = new Blob([base64], { type: mimeTypeForPath(relativePath) });
        form.append(hash, blob, hash);
      }
      const response = await fetchImpl(`${apiBase}/accounts/${accountId}/workers/assets/upload?base64=true`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${uploadJwt}`,
        },
        body: form,
      });
      if (!response.ok && isGatewayStatus(response.status) && attempt < retries) {
        diagnostics.warn('bulk-upload', `bucket ${index + 1}/${total} gateway error; retrying`, {
          bucketIndex: index,
          attempt,
          status: response.status,
        });
        await sleepWithBackoff(sleep, attempt);
        continue;
      }
      const result = await parseCloudflareResponse(response, `bulk asset bucket ${index + 1}/${total}`, {
        bucketIndex: index,
      });
      if (isFinalBucket) {
        assertDeploy(
          response.status === 201,
          'bulk-final-bucket-status',
          'Cloudflare final bulk bucket must return HTTP 201 with the completion JWT',
          { bucketIndex: index, attempt, responseStatus: response.status },
          'bulk-upload',
        );
        assertDeploy(
          typeof result?.jwt === 'string' && result.jwt.length > 0,
          'bulk-final-jwt-missing',
          'Cloudflare final bulk bucket did not return the completion JWT',
          { bucketIndex: index, attempt, responseStatus: response.status },
          'bulk-upload',
        );
      } else {
        assertDeploy(
          response.status === 202,
          'bulk-nonfinal-bucket-status',
          'Cloudflare non-final bulk bucket must return HTTP 202',
          { bucketIndex: index, attempt, responseStatus: response.status },
          'bulk-upload',
        );
      }
      diagnostics.info('bulk-upload', `uploaded bulk bucket ${index + 1}/${total}`, {
        bucketIndex: index,
        filesInBucket: bucket.length,
        bucketBytes,
        attempt,
        responseStatus: response.status,
        isFinalBucket,
        request: 'multipart bulk ?base64=true',
        receivedCompletionJwt: isFinalBucket,
      });
      return result;
    } catch (error) {
      if (attempt >= retries) {
        throw error;
      }
      diagnostics.warn('bulk-upload', `bulk bucket ${index + 1}/${total} upload failed; retrying`, {
        bucketIndex: index,
        attempt,
        errorName: error?.name,
        errorMessage: error?.message,
      });
      await sleepWithBackoff(sleep, attempt);
    }
  }
  throw new Error(`bulk bucket ${index + 1}/${total} exhausted retries`);
}

async function enableWorkersDevRoute(options) {
  const { accountId, token, workerName, apiBase, fetchImpl, diagnostics } = options;
  const subdomainEndpoint = `${apiBase}/accounts/${accountId}/workers/subdomain`;
  let subdomain = null;
  diagnostics.info('workers-dev', 'resolving Cloudflare Workers subdomain', {
    workerName,
    endpoint: subdomainEndpoint,
  });
  try {
    const subdomainResponse = await fetchImpl(subdomainEndpoint, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    const subdomainText = await subdomainResponse.text();
    let subdomainPayload = null;
    try {
      subdomainPayload = subdomainText ? JSON.parse(subdomainText) : {};
    } catch {
      subdomainPayload = null;
    }
    const candidate = subdomainPayload?.result?.subdomain ?? subdomainPayload?.subdomain;
    if (subdomainResponse.ok && subdomainPayload?.success !== false && typeof candidate === 'string' && candidate.trim()) {
      subdomain = candidate.trim();
    } else {
      diagnostics.warn('workers-dev', 'could not resolve the account workers.dev subdomain; continuing with route enablement', {
        workerName,
        endpoint: subdomainEndpoint,
        responseStatus: subdomainResponse.status,
        responseBody: subdomainText.slice(0, 500),
      });
    }
  } catch (error) {
    diagnostics.warn('workers-dev', 'workers.dev subdomain lookup failed; continuing with route enablement', {
      workerName,
      endpoint: subdomainEndpoint,
      errorName: error?.name,
      errorMessage: error?.message,
    });
  }
  const routeEndpoint = `${apiBase}/accounts/${accountId}/workers/scripts/${workerName}/subdomain`;
  const expectedUrl = subdomain ? `https://${workerName}.${subdomain}.workers.dev` : null;
  diagnostics.info('workers-dev', 'enabling workers.dev route', {
    workerName,
    endpoint: routeEndpoint,
    requestedEnabled: true,
    subdomain,
    expectedUrl,
  });
  const routeResponse = await fetchImpl(routeEndpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ enabled: true }),
  });
  const routeText = await routeResponse.text();
  let routePayload = null;
  try {
    routePayload = routeText ? JSON.parse(routeText) : {};
  } catch {
    routePayload = null;
  }
  const cloudflareErrors = Array.isArray(routePayload?.errors) ? routePayload.errors : [];
  const enabled = routeResponse.ok && routePayload?.success !== false && routePayload?.result?.enabled === true;
  diagnostics.assert(
    enabled,
    'workers-dev-enable-failed',
    `Cloudflare did not enable the workers.dev route (HTTP ${routeResponse.status}). Enable it manually in Cloudflare dashboard: Workers & Pages > ${workerName} > Settings > Domains & Routes > workers.dev.`,
    {
      workerName,
      endpoint: routeEndpoint,
      responseStatus: routeResponse.status,
      responseBody: routeText.slice(0, 1000),
      cloudflareErrors,
      subdomain,
      expectedUrl,
      manualFix: `Cloudflare dashboard -> Workers & Pages -> ${workerName} -> Settings -> Domains & Routes -> enable workers.dev`,
    },
    'workers-dev',
  );
  diagnostics.info('workers-dev', 'workers.dev route enabled', {
    workerName,
    enabled: true,
    subdomain,
    url: expectedUrl,
    endpoint: routeEndpoint,
    responseStatus: routeResponse.status,
  });
  return {
    enabled: true,
    requested: true,
    endpoint: routeEndpoint,
    subdomain,
    url: expectedUrl,
  };
}

export async function uploadReleaseToCloudflare(inputOptions) {
  const options = {
    dir: path.resolve(reconRoot, inputOptions.dir ?? 'dist-web'),
    accountId: inputOptions.accountId ?? '',
    token: inputOptions.token ?? '',
    env: inputOptions.env ?? process.env,
    wranglerConfigPaths: inputOptions.wranglerConfigPaths,
    wranglerAccountCachePaths: inputOptions.wranglerAccountCachePaths,
    workerName: inputOptions.workerName ?? inputOptions.name ?? 'mbaacc-offline',
    apiBase: String(inputOptions.apiBase ?? 'https://api.cloudflare.com/client/v4').replace(/\/+$/, ''),
    compatibilityDate: inputOptions.compatibilityDate ?? '2026-12-17',
    fetchImpl: inputOptions.fetchImpl ?? globalThis.fetch,
    retries: inputOptions.retries ?? 5,
    sleep: inputOptions.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))),
    skipPreflight: inputOptions.skipPreflight === true,
    preflightReport: inputOptions.preflightReport ?? null,
    enableWorkersDev: inputOptions.enableWorkersDev !== false,
    diagnostics: inputOptions.diagnostics,
  };
  const offlineDiagnosticsModule = await import(pathToFileURL(path.join(reconRoot, 'dist', 'offline-diagnostics.js')).href);
  const diagnostics = inputOptions.diagnostics ?? new offlineDiagnosticsModule.OfflineDiagnostics({ scope: 'MBAACC deploy' });
  options.diagnostics = diagnostics;
  diagnostics.assert(
    typeof options.fetchImpl === 'function',
    'fetch-unavailable',
    'fetch is unavailable in this Node runtime',
    {},
    'deploy',
  );
  const auth = resolveCloudflareAuth({
    accountId: options.accountId,
    token: options.token,
    env: options.env,
    configPaths: options.wranglerConfigPaths,
    accountCachePaths: options.wranglerAccountCachePaths,
  });
  options.accountId = auth.accountId;
  options.token = auth.token;
  diagnostics.info('deploy', 'Cloudflare authentication resolved', {
    tokenSource: auth.tokenSource,
    accountSource: auth.accountSource,
    hasAccountId: Boolean(auth.accountId),
    hasToken: Boolean(auth.token),
    wranglerConfigPath: auth.wranglerConfigPath,
    wranglerExpirationTime: auth.wranglerExpirationTime,
    wranglerExpired: auth.wranglerExpired,
    wranglerAccountName: auth.wranglerAccountName,
  });
  diagnostics.assert(
    auth.tokenSource !== 'wrangler-oauth' || !auth.wranglerExpired,
    'wrangler-oauth-expired',
    'Wrangler OAuth token has expired; run wrangler whoami or wrangler login in an interactive terminal',
    {
      wranglerConfigPath: auth.wranglerConfigPath,
      wranglerExpirationTime: auth.wranglerExpirationTime,
    },
    'deploy',
  );
  diagnostics.assert(
    Boolean(options.accountId) && Boolean(options.token),
    'cloudflare-credentials-missing',
    'Set CLOUDFLARE_ACCOUNT_ID/CLOUDFLARE_API_TOKEN or log in with wrangler login before deployment',
    {
      hasAccountId: Boolean(options.accountId),
      hasToken: Boolean(options.token),
      tokenSource: auth.tokenSource,
      accountSource: auth.accountSource,
    },
    'deploy',
  );
  diagnostics.info('deploy', 'deployment configuration validated', {
    workerName: options.workerName,
    apiBase: options.apiBase,
    retries: options.retries,
    skipPreflight: options.skipPreflight,
    hasAccountId: true,
    hasToken: true,
    tokenSource: auth.tokenSource,
    accountSource: auth.accountSource,
  });
  const preflight = options.skipPreflight ? options.preflightReport : await preflightRelease(options.dir);
  const {
    manifest: cloudflareManifest,
    hashToRelativePath,
    fileCount,
    uniqueHashCount,
    excludedConfigFiles,
    totalBytes: manifestBytes,
  } = await buildCloudflareAssetManifest(options.dir);
  diagnostics.info('deploy', 'local Cloudflare asset manifest built', {
    fileCount,
    uniqueHashCount,
    manifestBytes,
    excludedConfigFiles,
    uploadMode: 'bulk-buckets',
  });
  const sessionUrl = `${options.apiBase}/accounts/${options.accountId}/workers/scripts/${options.workerName}/assets-upload-session`;
  diagnostics.info('deploy', 'creating assets upload session', {
    workerName: options.workerName,
    fileCount,
    uploadMode: 'bulk-buckets',
  });
  const sessionResponse = await options.fetchImpl(sessionUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ manifest: cloudflareManifest }),
  });
  const session = await parseCloudflareResponse(sessionResponse, 'assets-upload-session');
  diagnostics.assert(
    typeof session.jwt === 'string' && session.jwt.length > 0,
    'upload-session-jwt-missing',
    'assets-upload-session did not return a completion JWT',
    { workerName: options.workerName, status: sessionResponse.status },
    'deploy',
  );
  const buckets = Array.isArray(session.buckets) ? session.buckets.map((bucket) => Array.isArray(bucket) ? bucket : []).filter((bucket) => bucket.length > 0) : [];
  const bucketHashes = new Set();
  for (let bucketIndex = 0; bucketIndex < buckets.length; bucketIndex += 1) {
    for (const hash of buckets[bucketIndex]) {
      diagnostics.assert(
        typeof hash === 'string' && hashToRelativePath.has(hash),
        'upload-session-unknown-hash',
        'upload session requested a hash not present in the local manifest',
        { bucketIndex, hash, workerName: options.workerName },
        'deploy',
      );
      diagnostics.assert(
        !bucketHashes.has(hash),
        'upload-session-duplicate-hash',
        'upload session requested the same hash more than once',
        { bucketIndex, hash, workerName: options.workerName },
        'deploy',
      );
      bucketHashes.add(hash);
    }
  }
  const uploadedFiles = bucketHashes.size;
  const skippedFiles = fileCount - uploadedFiles;
  diagnostics.info('deploy', 'Cloudflare returned bulk upload buckets', {
    bucketCount: buckets.length,
    uploadedFiles,
    skippedFiles,
    uniqueLocalHashes: uniqueHashCount,
    maxBucketSize: buckets.reduce((max, bucket) => Math.max(max, bucket.length), 0),
    uploadMode: 'bulk-buckets',
    uploadJwtSource: 'assets-upload-session',
    responseContract: '202 non-final without JWT; 201 final with completion JWT',
    note: 'Each request uploads one complete server-requested bucket using the session upload JWT; single-file upload mode is intentionally not used.',
  });
  const uploadJwt = session.jwt;
  let completionJwt = session.jwt;
  for (let bucketIndex = 0; bucketIndex < buckets.length; bucketIndex += 1) {
    const result = await uploadBulkBucket(
      { ...options, dir: options.dir },
      buckets[bucketIndex],
      hashToRelativePath,
      bucketIndex,
      buckets.length,
      uploadJwt,
    );
    if (bucketIndex === buckets.length - 1) {
      completionJwt = result.jwt;
    }
  }
  diagnostics.assert(
    typeof completionJwt === 'string' && completionJwt.length > 0,
    'final-jwt-missing',
    'bulk upload completed without a final completion JWT',
    { bucketCount: buckets.length, workerName: options.workerName },
    'deploy',
  );
  const headersPath = path.join(options.dir, '_headers');
  const headersText = fs.existsSync(headersPath) ? fs.readFileSync(headersPath, 'utf8') : undefined;
  const metadata = {
    assets: {
      jwt: completionJwt,
      config: {
        html_handling: 'auto-trailing-slash',
        not_found_handling: 'none',
        ...(headersText ? { _headers: headersText } : {}),
      },
    },
    compatibility_date: options.compatibilityDate,
  };
  const deployUrl = `${options.apiBase}/accounts/${options.accountId}/workers/scripts/${options.workerName}?excludeScript=true&bindings_inherit=strict`;
  const deployForm = new FormData();
  deployForm.set('metadata', JSON.stringify(metadata));
  diagnostics.info('deploy', 'finalizing assets-only Worker deployment', {
    workerName: options.workerName,
    hasHeadersConfig: Boolean(headersText),
    bindings: [],
    assetsOnly: true,
  });
  const deployResponse = await options.fetchImpl(deployUrl, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${options.token}` },
    body: deployForm,
  });
  const deployment = await parseCloudflareResponse(deployResponse, 'assets-only Worker deployment');
  let workersDev = {
    enabled: false,
    requested: false,
    endpoint: null,
    subdomain: null,
    url: null,
  };
  if (options.enableWorkersDev) {
    workersDev = await enableWorkersDevRoute(options);
  } else {
    diagnostics.warn('workers-dev', 'workers.dev route enablement skipped by configuration', {
      workerName: options.workerName,
    });
  }
  const uploadedBytes = Array.from(bucketHashes).reduce((sum, hash) => {
    const relative = hashToRelativePath.get(hash);
    return sum + (relative ? fs.statSync(path.join(options.dir, ...relative.split('/'))).size : 0);
  }, 0);
  const result = {
    workerName: options.workerName,
    bundleId: preflight?.bundleId ?? null,
    uploadMode: 'bulk-buckets',
    uploadJwtSource: 'assets-upload-session',
    bucketCount: buckets.length,
    uploadedFiles,
    skippedFiles,
    uploadedBytes,
    excludedConfigFiles,
    auth: {
      tokenSource: auth.tokenSource,
      accountSource: auth.accountSource,
      wranglerExpirationTime: auth.wranglerExpirationTime,
    },
    deployment,
    workersDev,
    url: workersDev.url,
    preflight,
  };
  diagnostics.info('deploy', 'Cloudflare deployment complete', {
    workerName: result.workerName,
    uploadMode: result.uploadMode,
    bucketCount: result.bucketCount,
    uploadedFiles: result.uploadedFiles,
    skippedFiles: result.skippedFiles,
    uploadedBytes: result.uploadedBytes,
    workersDevEnabled: result.workersDev.enabled,
    workersDevUrl: result.workersDev.url,
  });
  return result;
}

async function runCli() {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }
  const directory = path.resolve(reconRoot, options.dir);
  const preflight = await preflightRelease(directory);
  if (options.dryRun) {
    console.log(JSON.stringify({ dryRun: true, uploadMode: 'bulk-buckets', preflight }, null, 2));
    return;
  }
  const result = await uploadReleaseToCloudflare({
    dir: directory,
    accountId: options.accountId,
    token: options.token,
    workerName: options.name,
    apiBase: options.apiBase,
    compatibilityDate: options.compatibilityDate,
    enableWorkersDev: options.enableWorkersDev,
    skipPreflight: true,
    preflightReport: preflight,
  });
  console.log(JSON.stringify(result, null, 2));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    await runCli();
  } catch (error) {
    console.error('[MBAACC deploy] FAILED', {
      errorName: error?.name,
      errorCode: error?.code,
      errorStage: error?.stage,
      errorMessage: error?.message,
      errorDetails: error?.details,
      stack: error?.stack,
    });
    process.exitCode = 1;
  }
}
