import {
  DirectoryChunkStorage,
  OfflineDiagnostics,
  collectOfflineEnvironmentDiagnostics,
  diagnoseOfflineRuntime,
  ensureDirectoryPermission,
  exportOfflineBundleToDirectory,
  importOfflineBundleFromDirectory,
  importOfflineBundleFromFile,
  installOfflineBundle,
  openInstalledOfflineStorage,
  openOfflineMetadataStore,
  parseOfflineBundleManifest,
  pickOfflineDirectoryHandle,
  probeOfflineStorage,
  rememberDirectoryHandle,
  repairOfflineInstall,
  selectOfflineStorage,
} from './dist/index.js';

const diagnostics = new OfflineDiagnostics({ scope: 'MBAACC offline installer' });
const elements = {};
for (const id of [
  'updateBanner',
  'updateBannerText',
  'updateButton',
  'bundleSummary',
  'bundleStatus',
  'installButton',
  'installFolderButton',
  'importFolderButton',
  'importFileButton',
  'exportFolderButton',
  'repairButton',
  'diagnosticsButton',
  'launchLink',
  'bundleFileInput',
  'progressFill',
  'statusLine',
  'storageFacts',
  'diagnosticsOutput',
]) {
  elements[id] = document.getElementById(id);
}

const requiredElementIds = [
  'bundleSummary',
  'bundleStatus',
  'installButton',
  'progressFill',
  'statusLine',
  'storageFacts',
  'diagnosticsButton',
  'diagnosticsOutput',
  'launchLink',
];
const missingElementIds = requiredElementIds.filter((id) => !elements[id]);
diagnostics.assert(
  missingElementIds.length === 0,
  'installer-dom-missing',
  'offline installer page is missing required DOM elements',
  { missingElementIds, requiredElementIds },
  'bootstrap',
);

const state = {
  manifest: null,
  manifestSource: null,
  metadataStore: null,
  installed: null,
  busy: false,
  progress: null,
  waitingWorker: null,
  reloadingForUpdate: false,
  lastProgressPhase: null,
  lastProgressBucket: -1,
  lastDiagnostics: null,
  environment: null,
};

function formatBytes(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return 'unknown';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

function setStatus(message, tone = '') {
  if (elements.statusLine) {
    elements.statusLine.textContent = message;
    elements.statusLine.dataset.tone = tone;
  }
  if (elements.bundleStatus) {
    elements.bundleStatus.textContent = message;
  }
}

function appendSummary(label, value) {
  if (!elements.bundleSummary) return;
  const item = document.createElement('dl');
  item.className = 'summary-item';
  const term = document.createElement('dt');
  term.textContent = label;
  const description = document.createElement('dd');
  description.textContent = String(value);
  item.append(term, description);
  elements.bundleSummary.append(item);
}

function renderSummary(manifest, inspection = null) {
  if (!elements.bundleSummary) return;
  elements.bundleSummary.replaceChildren();
  if (!manifest) {
    appendSummary('Status', 'No install manifest loaded');
    return;
  }
  const fileCount = manifest.files ? manifest.files.length : 'external file index';
  appendSummary('Bundle ID', manifest.bundleId);
  appendSummary('Version / profile', `${manifest.version} / ${manifest.profile ?? 'default'}`);
  appendSummary('Total size', formatBytes(manifest.totalBytes));
  appendSummary('Chunks', `${manifest.chunks.length} x max ${formatBytes(manifest.chunkSize)}`);
  appendSummary('Files', String(fileCount));
  if (inspection) {
    appendSummary('Installed state', inspection.ok ? 'installed and present' : `needs repair (${inspection.status})`);
    appendSummary('Missing / corrupt', `${inspection.missingChunks.length} / ${inspection.corruptChunks.length}`);
  } else {
    appendSummary('Installed state', 'not installed');
  }
}

function refreshButtonState() {
  const hasManifest = Boolean(state.manifest);
  const busy = state.busy;
  const installed = state.installed;
  const installedOk = Boolean(installed?.inspection?.ok);
  if (elements.installButton) elements.installButton.disabled = !hasManifest || busy;
  if (elements.installFolderButton) elements.installFolderButton.disabled = !hasManifest || busy;
  if (elements.importFolderButton) elements.importFolderButton.disabled = !hasManifest || busy;
  if (elements.importFileButton) elements.importFileButton.disabled = !hasManifest || busy;
  if (elements.exportFolderButton) elements.exportFolderButton.disabled = !installed || !installed.inspection?.ok || busy;
  if (elements.repairButton) elements.repairButton.disabled = !installed || installedOk || busy;
  if (elements.launchLink) {
    elements.launchLink.setAttribute('aria-disabled', installedOk ? 'false' : 'true');
    elements.launchLink.href = './game/';
  }
}

function renderDiagnostics(extra = {}) {
  const payload = {
    scope: diagnostics.scope,
    now: new Date().toISOString(),
    manifest: state.manifest ? {
      bundleId: state.manifest.bundleId,
      version: state.manifest.version,
      profile: state.manifest.profile ?? null,
      totalBytes: state.manifest.totalBytes,
      chunks: state.manifest.chunks.length,
    } : null,
    manifestSource: state.manifestSource,
    installed: state.installed ? {
      bundleId: state.installed.bundleId,
      storageKind: state.installed.storage.kind,
      inspection: state.installed.inspection,
    } : null,
    progress: state.progress,
    environment: state.environment,
    extra,
    recent: diagnostics.snapshot().slice(-80),
  };
  state.lastDiagnostics = payload;
  if (elements.diagnosticsOutput) {
    elements.diagnosticsOutput.textContent = JSON.stringify(payload, null, 2);
  }
  return payload;
}

function handleError(stage, error, context = {}) {
  const record = diagnostics.error(stage, error, {
    ...context,
    online: navigator.onLine,
    secureContext: window.isSecureContext,
    storageKind: state.installed?.storage?.kind ?? null,
    manifestBundleId: state.manifest?.bundleId ?? null,
  });
  const code = record.code ? `${record.code}: ` : '';
  setStatus(`${code}${record.message}`, 'bad');
  const snapshot = renderDiagnostics({ failedStage: stage, failedCode: record.code ?? null, context });
  console.error('[MBAACC offline installer] failure snapshot', snapshot);
  return record;
}

async function refreshStorageFacts() {
  const environment = await collectOfflineEnvironmentDiagnostics();
  state.environment = environment;
  if (elements.storageFacts) {
    const estimate = environment.storageEstimate ?? {};
    elements.storageFacts.textContent =
      `Usage ${formatBytes(estimate.usage ?? 0)} of quota ${formatBytes(estimate.quota ?? 0)}. ` +
      `OPFS: ${environment.capabilities?.opfs ? 'available' : 'unavailable'}; ` +
      `IndexedDB: ${environment.capabilities?.indexedDB ? 'available' : 'unavailable'}; ` +
      `Cache Storage: ${environment.capabilities?.caches ? 'available' : 'unavailable'}; ` +
      `persisted: ${environment.storagePersisted ? 'yes' : 'no'}.`;
  }
  return environment;
}

async function refreshInstalled() {
  if (!state.metadataStore) {
    state.metadataStore = await openOfflineMetadataStore();
  }
  try {
    const installed = await openInstalledOfflineStorage({
      metadataStore: state.metadataStore,
      diagnostics,
    });
    state.installed = installed;
    if (installed) {
      const { inspection } = installed;
      if (!state.manifest) {
        state.manifest = installed.bundle.manifest;
        state.manifestSource = 'installed';
        diagnostics.info('manifest', 'using installed bundle manifest', {
          bundleId: installed.bundleId,
          storageKind: installed.storage.kind,
          online: navigator.onLine,
        });
      }
      renderSummary(installed.bundle.manifest, inspection);
      if (inspection.ok) {
        setStatus(`Installed ${installed.bundleId} in ${installed.storage.kind}. Ready to play offline.`, 'good');
      } else {
        setStatus(
          `Installed bundle needs repair: ${inspection.missingChunks.length} missing, ${inspection.corruptChunks.length} corrupt chunks.`,
          'warn',
        );
      }
    } else {
      renderSummary(state.manifest, null);
      setStatus('No offline bundle is installed yet.', '');
    }
  } catch (error) {
    state.installed = null;
    diagnostics.warn('refresh-installed', 'existing installation could not be opened', {
      errorName: error?.name,
      errorCode: error?.code,
      errorMessage: error?.message,
      details: error?.details,
    });
    renderSummary(state.manifest, null);
    setStatus(`Existing offline installation could not be opened: ${error?.message ?? String(error)}`, 'warn');
  }
  refreshButtonState();
}

async function loadInstallManifest() {
  diagnostics.info('manifest', 'fetching install-manifest.json');
  const response = await fetch('./install-manifest.json', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`install-manifest.json returned HTTP ${response.status}`);
  }
  const parsed = await response.json();
  const manifest = parseOfflineBundleManifest(parsed);
  state.manifest = manifest;
  state.manifestSource = 'network';
  diagnostics.info('manifest', 'install manifest loaded', {
    bundleId: manifest.bundleId,
    version: manifest.version,
    profile: manifest.profile ?? null,
    totalBytes: manifest.totalBytes,
    chunks: manifest.chunks.length,
    files: manifest.files?.length ?? null,
    hasFileIndex: Boolean(manifest.fileIndex),
  });
  renderSummary(manifest, null);
  refreshButtonState();
  return manifest;
}

function onProgress(progress) {
  state.progress = progress;
  const total = Math.max(1, progress.totalChunks);
  const percent = progress.phase === 'complete'
    ? 100
    : Math.min(100, Math.round((progress.completedChunks / total) * 1000) / 10);
  if (elements.progressFill) {
    elements.progressFill.style.width = `${percent}%`;
  }
  const detail = progress.currentChunk !== undefined
    ? `chunk ${progress.currentChunk + 1}/${progress.totalChunks}`
    : `${progress.completedChunks}/${progress.totalChunks} chunks`;
  setStatus(
    `${progress.phase}: ${detail} (${percent.toFixed(1)}%) — ${formatBytes(progress.completedBytes)} / ${formatBytes(progress.totalBytes)}`,
    progress.phase === 'error' ? 'bad' : progress.phase === 'complete' ? 'good' : '',
  );
  const bucket = Math.floor(percent / 10);
  if (progress.phase !== state.lastProgressPhase || bucket !== state.lastProgressBucket) {
    state.lastProgressPhase = progress.phase;
    state.lastProgressBucket = bucket;
    diagnostics.debug('progress', `${progress.phase} ${percent.toFixed(1)}%`, {
      bundleId: progress.bundleId,
      completedChunks: progress.completedChunks,
      totalChunks: progress.totalChunks,
      downloadedChunks: progress.downloadedChunks,
      skippedChunks: progress.skippedChunks,
      completedBytes: progress.completedBytes,
      totalBytes: progress.totalBytes,
      storageKind: progress.storageKind,
    });
  }
}

function setBusy(busy, label = '') {
  state.busy = busy;
  refreshButtonState();
  if (busy && label) {
    setStatus(label, '');
  }
}

async function runTask(stage, label, task) {
  if (state.busy) return null;
  setBusy(true, label);
  diagnostics.info(stage, label);
  try {
    const result = await task();
    await refreshInstalled();
    await refreshStorageFacts();
    renderDiagnostics({ lastSuccessStage: stage });
    return result;
  } catch (error) {
    handleError(stage, error);
    return null;
  } finally {
    setBusy(false);
  }
}

async function installToSelectedStorage() {
  return runTask('install', 'Preparing browser storage...', async () => {
    const selection = await selectOfflineStorage({
      manifest: state.manifest,
      requestPersist: true,
      allowSessionFallback: false,
      smallFallbackMaxBytes: 64 * 1024 * 1024,
      diagnostics,
    });
    diagnostics.info('install', 'storage selected', {
      kind: selection.storage.kind,
      persistent: selection.persistent,
      sessionOnly: selection.sessionOnly,
      attempts: selection.attempts,
    });
    if (selection.sessionOnly) {
      diagnostics.warn('install', 'session-only fallback is active; data will not survive a reload', {
        storageKind: selection.storage.kind,
      });
    }
    const result = await installOfflineBundle({
      manifest: state.manifest,
      storage: selection.storage,
      metadataStore: state.metadataStore,
      fetch: (url, init) => fetch(url, init),
      baseUrl: new URL('./', window.location.href).href,
      concurrency: 2,
      retries: 3,
      retryDelayMs: 500,
      requestPersist: true,
      onProgress,
      diagnostics,
    });
    diagnostics.info('install', 'installation result', {
      bundleId: result.manifest.bundleId,
      storageKind: result.storageKind,
      downloadedChunks: result.downloadedChunks,
      skippedChunks: result.skippedChunks,
      downloadedBytes: result.downloadedBytes,
      persisted: result.persistent,
      elapsedMs: result.elapsedMs,
      warnings: result.warnings,
    });
    diagnostics.assertEqual(
      result.manifest.bundleId,
      state.manifest.bundleId,
      'install-result-bundle-mismatch',
      'installer result does not match the selected install manifest',
      { selectedBundleId: state.manifest.bundleId, installedBundleId: result.manifest.bundleId },
      'install',
    );
    setStatus(
      `Installed ${result.manifest.bundleId}: downloaded ${result.downloadedChunks} chunks, resumed ${result.skippedChunks}.`,
      'good',
    );
    return result;
  });
}

async function installToChosenFolder() {
  return runTask('install-folder', 'Choose a folder for the offline bundle...', async () => {
    const directoryHandle = await pickOfflineDirectoryHandle();
    const permitted = await ensureDirectoryPermission(directoryHandle, 'readwrite');
    if (!permitted) {
      throw new Error('read/write permission for the selected folder was not granted');
    }
    const storage = new DirectoryChunkStorage({ directoryHandle, diagnostics });
    const capability = await probeOfflineStorage(storage, { persistent: true, diagnostics });
    if (!capability.available) {
      throw new Error(`selected folder is not writable: ${capability.reason ?? capability.code ?? 'unknown error'}`);
    }
    await rememberDirectoryHandle(state.metadataStore, directoryHandle);
    const result = await installOfflineBundle({
      manifest: state.manifest,
      storage,
      metadataStore: state.metadataStore,
      fetch: (url, init) => fetch(url, init),
      baseUrl: new URL('./', window.location.href).href,
      concurrency: 2,
      retries: 3,
      retryDelayMs: 500,
      requestPersist: false,
      onProgress,
      diagnostics,
    });
    diagnostics.info('install-folder', 'folder installation complete', {
      bundleId: result.manifest.bundleId,
      storageKind: result.storageKind,
      downloadedChunks: result.downloadedChunks,
      skippedChunks: result.skippedChunks,
      directory: directoryHandle.name,
    });
    return result;
  });
}

async function importFromChosenFolder() {
  return runTask('import-folder', 'Choose an exported backup folder...', async () => {
    const directoryHandle = await pickOfflineDirectoryHandle({ mode: 'read' });
    const permitted = await ensureDirectoryPermission(directoryHandle, 'read');
    if (!permitted) {
      throw new Error('read permission for the selected folder was not granted');
    }
    const selection = await selectOfflineStorage({
      manifest: state.manifest,
      requestPersist: true,
      allowSessionFallback: false,
      diagnostics,
    });
    return importOfflineBundleFromDirectory({
      manifest: state.manifest,
      directoryHandle,
      storage: selection.storage,
      metadataStore: state.metadataStore,
      concurrency: 2,
      retries: 0,
      requestPersist: false,
      onProgress,
      diagnostics,
    });
  });
}

async function importFromChosenFile() {
  const input = elements.bundleFileInput;
  if (!input || !input.files || input.files.length === 0) {
    return null;
  }
  const file = input.files[0];
  input.value = '';
  return runTask('import-file', `Importing ${file.name}...`, async () => {
    const selection = await selectOfflineStorage({
      manifest: state.manifest,
      requestPersist: true,
      allowSessionFallback: false,
      diagnostics,
    });
    return importOfflineBundleFromFile({
      manifest: state.manifest,
      file,
      storage: selection.storage,
      metadataStore: state.metadataStore,
      concurrency: 2,
      retries: 0,
      requestPersist: false,
      onProgress,
      diagnostics,
    });
  });
}

async function exportBackupFolder() {
  return runTask('export-folder', 'Choose a folder for the backup export...', async () => {
    const installed = state.installed ?? await openInstalledOfflineStorage({ metadataStore: state.metadataStore, diagnostics });
    if (!installed?.inspection?.ok) {
      throw new Error('no complete installed bundle is available to export');
    }
    const directoryHandle = await pickOfflineDirectoryHandle({ mode: 'readwrite' });
    const permitted = await ensureDirectoryPermission(directoryHandle, 'readwrite');
    if (!permitted) {
      throw new Error('read/write permission for the backup folder was not granted');
    }
    await rememberDirectoryHandle(state.metadataStore, directoryHandle);
    return exportOfflineBundleToDirectory({
      manifest: installed.bundle.manifest,
      storage: installed.storage,
      directoryHandle,
      verifyChunks: true,
      onProgress,
      diagnostics,
    });
  });
}

async function repairInstallation() {
  return runTask('repair', 'Checking installed chunks for repair...', async () => {
    let installed = state.installed;
    if (!installed) {
      installed = await openInstalledOfflineStorage({ metadataStore: state.metadataStore, diagnostics });
    }
    if (!installed) {
      throw new Error('no active installation exists to repair');
    }
    const result = await repairOfflineInstall({
      manifest: installed.bundle.manifest,
      storage: installed.storage,
      metadataStore: state.metadataStore,
      fetch: (url, init) => fetch(url, init),
      baseUrl: new URL('./', window.location.href).href,
      concurrency: 2,
      retries: 3,
      retryDelayMs: 500,
      requestPersist: false,
      verifyAfterWrite: true,
      verifyHashes: true,
      onProgress,
      diagnostics,
    });
    diagnostics.info('repair', 'repair complete', {
      bundleId: result.manifest.bundleId,
      downloadedChunks: result.downloadedChunks,
      skippedChunks: result.skippedChunks,
    });
    return result;
  });
}

async function runDiagnostics() {
  setBusy(true, 'Collecting browser, storage, service worker, and GPU diagnostics...');
  try {
    const environment = await diagnoseOfflineRuntime();
    const serviceWorker = navigator.serviceWorker
      ? {
          supported: true,
          controller: Boolean(navigator.serviceWorker.controller),
          scriptURL: navigator.serviceWorker.controller?.scriptURL ?? null,
        }
      : { supported: false };
    const payload = renderDiagnostics({ environment, serviceWorker });
    console.info('[MBAACC offline installer] diagnostics snapshot', payload);
    diagnostics.info('diagnostics', 'snapshot complete', {
      serviceWorkerSupported: serviceWorker.supported,
      serviceWorkerControlled: Boolean(serviceWorker.controller),
      storageEstimate: environment.storageEstimate ?? null,
      webgl: environment.webgl ?? null,
    });
    setStatus('Diagnostics snapshot written to console and the panel below.', 'good');
  } catch (error) {
    handleError('diagnostics', error);
  } finally {
    setBusy(false);
  }
}

function showUpdateBanner(worker) {
  state.waitingWorker = worker ?? null;
  if (elements.updateBanner) {
    elements.updateBanner.classList.add('visible');
  }
  diagnostics.info('service-worker', 'app shell update is waiting', {
    hasWaitingWorker: Boolean(state.waitingWorker),
  });
}

function hideUpdateBanner() {
  if (elements.updateBanner) {
    elements.updateBanner.classList.remove('visible');
  }
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    diagnostics.warn('service-worker', 'service workers are unavailable in this browser');
    return;
  }
  if (!window.isSecureContext) {
    diagnostics.warn('service-worker', 'service workers require HTTPS or localhost');
    return;
  }
  try {
    const registration = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    diagnostics.info('service-worker', 'registration complete', {
      scope: registration.scope,
      active: Boolean(registration.active),
      waiting: Boolean(registration.waiting),
      installing: Boolean(registration.installing),
    });
    if (registration.waiting) {
      showUpdateBanner(registration.waiting);
    }
    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      diagnostics.info('service-worker', 'update found', { hasInstallingWorker: Boolean(installing) });
      installing?.addEventListener('statechange', () => {
        diagnostics.debug('service-worker', `installing worker state: ${installing.state}`, {
          hasController: Boolean(navigator.serviceWorker.controller),
        });
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          showUpdateBanner(installing);
        }
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      diagnostics.info('service-worker', 'controller changed', { reloadingForUpdate: state.reloadingForUpdate });
      if (state.reloadingForUpdate) {
        window.location.reload();
      }
    });
  } catch (error) {
    diagnostics.warn('service-worker', 'service worker registration failed', {
      errorName: error?.name,
      errorMessage: error?.message,
      stack: error?.stack,
    });
  }
}

if (elements.updateButton) {
  elements.updateButton.addEventListener('click', () => {
    const worker = state.waitingWorker;
    diagnostics.info('service-worker', 'user requested app shell update');
    state.reloadingForUpdate = true;
    if (worker) {
      worker.postMessage({ type: 'SKIP_WAITING' });
      window.setTimeout(() => window.location.reload(), 800);
    } else {
      window.location.reload();
    }
    hideUpdateBanner();
  });
}

elements.installButton?.addEventListener('click', () => { void installToSelectedStorage(); });
elements.installFolderButton?.addEventListener('click', () => { void installToChosenFolder(); });
elements.importFolderButton?.addEventListener('click', () => { void importFromChosenFolder(); });
elements.importFileButton?.addEventListener('click', () => elements.bundleFileInput?.click());
elements.bundleFileInput?.addEventListener('change', () => { void importFromChosenFile(); });
elements.exportFolderButton?.addEventListener('click', () => { void exportBackupFolder(); });
elements.repairButton?.addEventListener('click', () => { void repairInstallation(); });
elements.diagnosticsButton?.addEventListener('click', () => { void runDiagnostics(); });
elements.launchLink?.addEventListener('click', (event) => {
  if (elements.launchLink.getAttribute('aria-disabled') === 'true') {
    event.preventDefault();
    setStatus('Install a complete offline bundle before launching the game.', 'warn');
  }
});

window.addEventListener('error', (event) => {
  const record = diagnostics.error('window-error', event.error ?? new Error(event.message), {
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
  });
  renderDiagnostics({ windowError: event.message });
  console.error('[MBAACC offline installer] window error snapshot', {
    record,
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
    href: window.location.href,
    online: navigator.onLine,
    recent: diagnostics.snapshot().slice(-80),
  });
});

window.addEventListener('unhandledrejection', (event) => {
  diagnostics.error('unhandled-rejection', event.reason, {});
  renderDiagnostics({ unhandledRejection: true });
  console.error('[MBAACC offline installer] unhandled rejection snapshot', {
    reason: event.reason,
    online: navigator.onLine,
    recent: diagnostics.snapshot().slice(-80),
  });
});

window.addEventListener('online', () => {
  diagnostics.info('network', 'browser network connectivity restored', { href: window.location.href });
});

window.addEventListener('offline', () => {
  diagnostics.warn('network', 'browser network connectivity lost; offline storage must satisfy runtime requests', {
    href: window.location.href,
    installedBundleId: state.installed?.bundleId ?? null,
    storageKind: state.installed?.storage?.kind ?? null,
  });
});

window.__MBAACC_OFFLINE_DIAGNOSTICS = {
  diagnostics,
  state,
  handleError,
  runDiagnostics,
  renderDiagnostics,
};

async function initialize() {
  diagnostics.info('startup', 'offline installer starting', {
    href: window.location.href,
    secureContext: window.isSecureContext,
    online: navigator.onLine,
  });
  void registerServiceWorker();
  try {
    state.metadataStore = await openOfflineMetadataStore();
    await refreshStorageFacts();
    let manifestError = null;
    try {
      await loadInstallManifest();
    } catch (error) {
      manifestError = error;
      diagnostics.warn('manifest', 'install-manifest.json could not be fetched; checking for an installed bundle', {
        errorName: error?.name,
        errorMessage: error?.message,
        online: navigator.onLine,
      });
    }
    await refreshInstalled();
    if (!state.manifest) {
      if (manifestError) {
        diagnostics.assert(
          false,
          'startup-manifest-unavailable',
          `install-manifest.json could not be loaded and no installed offline bundle is available: ${manifestError.message}`,
          {
            manifestErrorName: manifestError?.name ?? null,
            manifestErrorMessage: manifestError?.message ?? String(manifestError),
            installedBundleId: state.installed?.bundleId ?? null,
            online: navigator.onLine,
            hint: navigator.onLine
              ? 'Verify that the deployment serves /install-manifest.json.'
              : 'Connect once to install a bundle before reloading offline.',
          },
          'startup',
        );
      }
      diagnostics.assert(
        false,
        'startup-manifest-missing',
        'startup completed without an install manifest',
        {},
        'startup',
      );
    }
    diagnostics.info('startup', 'offline installer startup complete', {
      manifestSource: state.manifestSource,
      manifestBundleId: state.manifest.bundleId,
      installedBundleId: state.installed?.bundleId ?? null,
      installedOk: Boolean(state.installed?.inspection?.ok),
      online: navigator.onLine,
    });
    renderDiagnostics({ manifestSource: state.manifestSource });
  } catch (error) {
    handleError('startup', error);
    refreshButtonState();
  }
}

void initialize();
