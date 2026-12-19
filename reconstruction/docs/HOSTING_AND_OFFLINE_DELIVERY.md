# Hosting and Offline Delivery Design

Status: implemented for Phase 6 packaging. The bundle builder, offline storage
adapters, installer, offline FetchLike source, PWA shell, and Cloudflare bulk
preflight/deploy script described here exist and are covered by
`tests/offline.test.mjs`; live Chromium/ChromeOS airplane-mode smoke remains an
environment validation item. Last web check: 2026-12-17.

## Decision

Use a **download-once, run-locally** model on the free Cloudflare Workers plan
with **no R2, D1, or KV storage**:

1. A Workers project with static assets serves the small app shell, service
   worker, web app manifest, install manifest, and optional release chunks.
2. The browser downloads the selected bundle once, verifies every chunk with
   SHA-256, and stores the bytes in the Origin Private File System (OPFS).
3. After installation, a service worker serves the app shell from Cache Storage
   and the runtime reads game data from OPFS. Normal gameplay makes **zero**
   requests to the Worker.
4. D1 and KV are not used for assets or release bundles. Static files in the
   Workers assets directory replace both.
5. Google Drive, GitHub Releases, Internet Archive, or another host may be
   offered as a **manual mirror** (download a file, then import it). They are
   not assumed to support anonymous cross-origin `fetch()` or byte ranges.

The important distinction is that the Workers **project** is the delivery
origin, but the bytes should be served by Workers **Static Assets**, not by a
dynamic Worker script. Static asset requests do not invoke Worker code and do
not count against the free plan's 100,000 dynamic requests/day. A dynamic
Worker proxy in front of every chunk would burn the free quota and defeat the
design.

## Current Corpus Size and Chunk Math

Numbers below come from `reconstruction/PROVENANCE.json` and
`reconstruction/assets/asset_summary.json`:

| Item | Size / count |
|---|---:|
| FilePac archives (`0000.p`-`0008.p`) | 2,096,599,800 bytes, 11,420 entries |
| Largest archive (`0002.p`) | 943,783,920 bytes |
| Second largest (`0000.p`) | 495,755,548 bytes |
| `0005.p` | 341,850,274 bytes |
| Converted PNGs | 47,727 files, 560,402,163 bytes |
| OGG audio | 3,100 files, 283,919,564 bytes |
| WAV audio | 3,695 files, 156,123,137 bytes |
| BMP Cutter3 sprite packs | 72 files, 830,838,708 bytes |
| `bgmake` stage files | 56 files, 494,915,008 bytes |
| HA6 + PAT scripts | 328 files, 73,490,776 bytes combined |

A full raw bundle is about 1.95 GiB. A pre-extracted playable bundle also has
to account for 560 MB of converted PNGs in addition to any original data kept
for provenance. Do not assume the full retail corpus must be one download:

- A starter bundle (one character, one stage, UI, scripts, and a few audio
  tracks) should be the first implementation target.
- Optional character and stage packs can be installed later on demand.
- Examples of unit sizes: `bg/bg00.dat` is 5,096,908 bytes, `data/arc.cg` is
  33,276,884 bytes, `data/arc.HA6` + `data/arc.pat` are 1,669,474 bytes, and
  `Bgm/bgmme01.ogg` is 1,535,497 bytes.

Use fixed **8 MiB (8,388,608-byte) chunks** unless testing shows a better size.
The full 2.096 GB corpus then needs 250 chunks; 4 MiB needs 500 chunks. Both
fit comfortably below the free static-asset limit of 20,000 files per Worker
version and the 25 MiB per-file limit. An 8 MiB chunk is small enough to hash
with one-shot `crypto.subtle.digest()` and write to OPFS without stressing a
Chromebook's memory.

Two additional constraints force packing even for pre-extracted files: 47,727
converted PNGs plus 11,420 raw files exceed the 20,000-file free limit, and
some raw `.cg` packs exceed the 25 MiB per-file limit (the largest,
`data/p_arc.cg`, is 66,474,356 bytes). Do not deploy the extracted tree directly;
pack it into the same 8 MiB chunks.

## Why Not D1 or KV

Cloudflare's free-plan limits make D1 and KV the wrong tools for binary
delivery:

| Service | Free limits relevant to file delivery | Consequence |
|---|---|---|
| Workers | 100,000 requests/day, 10 ms CPU/invocation, 128 MB memory, 50 subrequests/request, 20,000 static asset files, 25 MiB per static file | Good for static chunks; bad for proxying chunk downloads through dynamic code |
| D1 | 5 million rows read/day, 100,000 rows written/day, 5 GB total, 10 databases, 500 MB per database, 2 MB maximum BLOB/row | 2.096 GB needs at least 5 databases and at least 1,049 rows at the 2 MB ceiling; every install burns rows and Worker invocations |
| KV | 1 GB storage, 25 MiB per value, 100,000 reads/day, 1,000 writes/day, 1 write/second to the same key | The 2.096 GB corpus does not fit; a single 250-chunk install per user consumes 250 reads, so 400 installs/day exhausts reads |

Static assets avoid all of those database operations. Even for small release
metadata, a versioned JSON file in the static assets directory is simpler and
cheaper than D1 or KV.

## Cloudflare Workers Static Assets: Relevant Behavior

### Assets-only configuration

An assets-only Worker does not need a `main` script or an `ASSETS` binding.
Paths in `wrangler.jsonc` are resolved relative to the config file, so the
generated config inside `dist-web/` uses `"."`; an example for a config kept at
the parent project root would use `"./dist-web"`:

```jsonc
{
  "name": "mbaacc-offline",
  "compatibility_date": "2026-12-17",
  "assets": {
    "directory": ".",
    "html_handling": "auto-trailing-slash",
    "not_found_handling": "none"
  }
}
```

If a dynamic endpoint is added later, add a `main` entrypoint and a `binding`
for `ASSETS`, and use selective `run_worker_first` routes only for that
endpoint. Never route `/releases/*` through `run_worker_first` unless a Worker
must intentionally process those requests.

### Range requests are ignored by Static Assets

Workers Static Assets do not implement partial responses. A request containing
`Range` returns `200 OK` with the entire file; `Content-Range` and
`Accept-Ranges` are not returned. To serve byte ranges, Cloudflare requires
routing through a Worker with `run_worker_first` and constructing a `206`
response in code. That costs Worker invocations and requires buffering the file
inside the Worker's 128 MB memory limit.

Therefore the installer must **not** use `Range` requests against static asset
URLs. Each chunk is a complete, small static file. If the app needs virtual
ranges later (for a local `.p` archive), the offline adapter slices bytes out of
OPFS locally and synthesizes `206` responses itself.

### Billing, caching, and headers

- Requests served directly from static assets are free and unlimited; only
  requests that invoke Worker code count toward the 100,000/day free limit.
- When `run_worker_first` matches a request, that request invokes the Worker.
  If the free daily limit is exceeded, matched requests get HTTP 429 instead of
  falling back to static assets.
- Workers Caching changes static-asset billing: cached requests are billed like
  Worker requests. Leave it disabled unless there is a specific reason or the
  billing model changes.
- Default static asset caching is
  `Cache-Control: public, max-age=0, must-revalidate` with an `ETag`. For
  immutable, versioned chunks, override it in `_headers`:

```text
/releases/*
  Cache-Control: public, max-age=31556952, immutable

/install-manifest.json
  Cache-Control: public, max-age=0, must-revalidate
```

- `_headers` supports up to 100 rules and 2,000 characters per line. Custom
  headers in `_headers` only apply to static asset responses, not
  Worker-generated responses.
- Same-origin requests need no CORS headers. If another origin must fetch the
  chunks, add an exact `Access-Control-Allow-Origin` or `*` in `_headers` and
  test with the target origin. Do not use CORS as a substitute for integrity
  checks.

### Terms-of-service caution

Cloudflare's Service-Specific Terms reserve the right to limit or disable CDN
use for video or a disproportionate amount of pictures, audio, or other large
files when used without the appropriate paid services. Workers Static Assets is
part of Cloudflare's Developer Platform and static asset requests are free, but
using the free plan as a public 2 GB binary CDN is not a guarantee. Keep the
free Workers role to the app shell, manifests, and modest/private chunk
delivery; if the project grows into broad public distribution, revisit the
hosting choice and the legal right to redistribute the game data.

## Recommended Installer Flow

```text
Cloudflare Workers project (static assets only)
  /index.html, /app.js, /sw.js, /manifest.webmanifest
  /install-manifest.json
  /releases/<bundleId>/chunks/000000.bin ... (<= 8 MiB each)
  /releases/<bundleId>/bundle-index.json
        |  one-time HTTPS GETs; no dynamic Worker calls and no Range headers
        v
Browser installer
  check navigator.storage.estimate()
  request navigator.storage.persist() and show result
  download 2-3 chunks at a time with retry/backoff
  SHA-256 verify each chunk before committing it to OPFS
  record progress and verified chunk hashes in IndexedDB
  register service worker and cache app shell files
        |
        v
Offline launch (network disconnected)
  service worker serves app shell from Cache Storage
  app reads bundle-index.json and chunks from OPFS
  offline FetchLike adapter serves virtual 200/206 responses
  AssetSource / AssetLoader / decoders / Web Audio / renderer run locally
  zero Worker requests
```

### Storage split

- **OPFS:** release chunks and bundle index. OPFS provides byte-oriented files
  and synchronous access handles in dedicated workers; use async
  `navigator.storage.getDirectory()` on the main thread and do heavy writes in
  a worker.
- **IndexedDB:** small metadata only — install state, verified chunk hashes,
  active bundle id, and optional File System Access handles. Do not store the
  multi-gigabyte chunks as IndexedDB values.
- **Cache Storage:** app shell (`index.html`, JS, CSS, icons, service worker
  assets) only. It is convenient for offline navigation, but lacks built-in
  download progress, pause/resume, and range handling for large files.
- **File System Access API:** optional user-visible export/import backup. It is
  available in Chromium browsers including ChromeOS, requires a user gesture,
  and permissions may need to be re-requested after the tab closes. Persist
  handles in IndexedDB and check `queryPermission()`/`requestPermission()`.

### If OPFS fails or is evicted

OPFS is the preferred store, but it can be unavailable or fail because of an
unsupported browser, Incognito/guest mode, an enterprise policy, quota
exhaustion, a partial write, corruption, or eviction under storage pressure.
The installer must treat that as an expected state rather than crashing or
silently loading a partial character.

1. **Capability probe before downloading.** Check
   `navigator.storage.getDirectory`, create a small temporary file, write and
   read it back, delete it, and check `navigator.storage.estimate()`. Do the
   probe in the same worker context that will perform installs. Record the
   result in IndexedDB when available.
2. **Repair a transient OPFS failure first.** Retry in a dedicated worker,
   clear only the current bundle's staging directory, and re-check quota. If
   `persist()` returns `false`, warn that the browser may evict the install,
   but continue if `estimate().quota` is sufficient.
3. **Use a user-chosen folder for large bundles.** If OPFS is blocked or quota
   is too small, offer File System Access API **folder mode** on
   ChromeOS/Chromium. The user selects a local folder or SD card directory;
   the installer writes the same chunks there, persists the directory handle
   when IndexedDB is available, and asks the user to reselect it on a later
   launch if permission needs renewal. This avoids the origin storage quota,
   but the user must keep the folder.
4. **Use IndexedDB or Cache Storage only for small fallback bundles.** If OPFS
   is unsupported but origin storage works, store chunks as IndexedDB `Blob`s
   (preferred for structured metadata) or Cache Storage entries (useful for
   small starter packs). They share the same origin quota and eviction rules,
   so do not store the full 2.096 GB corpus this way; cap this fallback to a
   small starter bundle and show the remaining quota.
5. **Session-only mode is a last resort.** If no persistent store works, a
   small starter/demo pack may be streamed from the delivery host into memory
   each session, or imported from a user-selected file. This requires network
   or re-import on every launch and must never be used for a 2 GB bundle on an
   8 GB Chromebook.
6. **Fail clearly when no valid store fits.** Show the exact reason, required
   space, and available quota; offer a smaller pack, freeing disk space, folder
   mode, or manual import. Do not start gameplay with missing files.

For runtime repair, write chunks to a temporary OPFS/file path, verify the
whole chunk SHA-256, and commit with an atomic move/rename. On every launch,
validate the bundle index and chunk presence; if a chunk is missing or
corrupt, enter a **Needs repair** state and re-fetch only that chunk when
online, or import the backup. Keep the last verified bundle until a new one is
complete. Never delete the old bundle first during an update.

### Persistence and quota

- Call `navigator.storage.persist()` from a user gesture and display the
  boolean result. Chromium typically decides automatically based on engagement
  or installed-app status; a `false` result means the origin remains
  best-effort and may be evicted under storage pressure.
- Call `navigator.storage.estimate()` before starting and update progress from
  its `usage`/`quota` values. Chromium allows an origin up to roughly 60% of
  total disk size, but the estimate is not a reservation and actual free space
  can be lower.
- Catch `QuotaExceededError` and show a clear message: remove older bundles,
  choose a smaller pack, or export a backup to a folder/Drive.
- Chromebooks may automatically delete files in the temporary Downloads folder
  when disk space is low. Do not treat Downloads as the durable store; use OPFS
  plus optional persistent folder export.

### Chromebook / ChromeOS runtime notes

- Target Chromium/Chrome on ChromeOS. OPFS, Service Workers, Cache Storage,
  IndexedDB, WebGL2, Canvas 2D, `createImageBitmap`, and Web Audio are
  available. WebGPU exists on ChromeOS devices with Vulkan support since Chrome
  113, but it is not universal; keep WebGL2/Canvas 2D as the baseline and treat
  WebGPU as optional.
- Hardware acceleration is a practical requirement for smooth play. Show a
  diagnostic warning if the renderer falls back to software, and keep
  `chrome://gpu` in troubleshooting notes. Avoid requiring WebGPU.
- Manage memory: stream chunks to OPFS rather than holding the bundle in RAM;
  decode one large `.cg` pack at a time in a worker; bound atlas and audio
  cache sizes. The largest `.p` archive is about 944 MB and must never be
  fetched into one browser buffer.
- A native Windows run of MBAACC used roughly 200 MB of RAM. Treat that as the
  game-content benchmark, not a promise for a browser: Chrome/ChromeOS adds its
  own baseline, and decoded RGBA, atlases, and GPU textures consume additional
  memory. Keep the game working set lean by loading only the active
  character/stage/UI/audio, releasing intermediate RGBA buffers and
  `ImageBitmap`s after upload, evicting inactive packs with an LRU policy, and
  never holding multiple `.cg` packs or whole `.p` archives in RAM. The 2.096 GB
  bundle stays on disk in OPFS.
- The current demo already uses the browser-safe pipeline (`AssetSource`,
  `AssetLoader`, worker decoders, Canvas 2D, and Web Audio). The final renderer
  can select WebGL2 when available and fall back to the demo's Canvas 2D path.

## Offline Bundle Manifest (Proposed Schema)

Use a versioned JSON manifest named `install-manifest.json` or per-release
`bundle-index.json`. Suggested shape:

```json
{
  "schema": "mbaacc-offline-bundle-v1",
  "bundleId": "2026-12-17-core-001",
  "version": "1.0.0",
  "createdAt": "2026-12-17T00:00:00Z",
  "chunkSize": 8388608,
  "totalBytes": 115000000,
  "chunks": [
    {
      "index": 0,
      "path": "releases/2026-12-17-core-001/chunks/000000.bin",
      "offset": 0,
      "size": 8388608,
      "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    }
  ],
  "files": [
    {
      "id": "archive:0002.p",
      "path": "0002.p",
      "kind": "filepac-archive",
      "bundleOffset": 0,
      "size": 943783920,
      "sha256": "039a660823eb177f128410de9c6b0baf5e00b1e44954d744e58873e6d7f8b9f5"
    }
  ],
  "mirrors": [
    {
      "id": "manual-google-drive",
      "mode": "manual-download",
      "url": "https://drive.google.com/..."
    }
  ]
}
```

Rules for the builder and installer:

1. Split the concatenated bundle stream at fixed `chunkSize` boundaries. Files
   may span chunks; map them with `bundleOffset` and `size`.
2. Include `chunks[].sha256` for every chunk and `files[].sha256` for logical
   files. The app build should pin the expected manifest hash (or a signed
   release id) so a replaced manifest cannot silently change the bundle.
3. Verify chunk size and SHA-256 before writing/committing it. Keep a
   per-chunk state record in IndexedDB so an interrupted download resumes
   without refetching verified chunks.
4. Use an `AbortController`, bounded concurrency (2-3 on a Chromebook), retry
   with backoff, and `navigator.locks` to prevent two installer tabs writing the
   same bundle.
5. Reject path traversal and unknown schema versions. Downloaded bundles are
   data only; never execute downloaded scripts or HTML.
6. Delete old bundles only after the new bundle is fully verified.

## Connecting OPFS to the Existing Runtime

`AssetSource` already accepts a custom `fetch` implementation and does not
assume HTTP. `AssetLoader.fromManifest()` accepts a manifest object and the
same options. The offline source can therefore reuse every existing decoder,
worker protocol, atlas, animation, and audio module without changes:

```js
import { AssetLoader } from './dist/index.js';

const loader = await AssetLoader.fromManifest(manifest, {
  baseUrl: 'https://offline.invalid/',
  fetch: offlineFetch,       // reads OPFS chunks, never calls global fetch
  preferPreExtracted: true,
  enableWorker: true,
});
```

`offlineFetch(url, init)` should:

1. Resolve `url` against the offline base and find the logical file in the
   bundle index.
2. If the request has `Range: bytes=start-end`, validate and clamp the range,
   read only the intersecting chunk slices from OPFS, and return `status: 206`
   with `Content-Range: bytes start-end/total`.
3. Otherwise read the requested file (or the intersecting chunks) and return
   `status: 200`.
4. Return a browser-compatible `Headers` object and `arrayBuffer()` method so
   `AssetSource`'s `FetchResponseLike` contract is satisfied.

This supports both files modes:

- **Pre-extracted mode:** serve converted PNGs, readable text, HA6/PAT, and
  audio by logical path.
- **FilePac range mode:** expose original `.p` files through OPFS slices; the
  existing `openRemoteFilePac()` reads its 52-byte header, table, and entry
  payloads through the offline `FetchLike`, producing the same provenance and
  hash checks as network range mode.

## Google Drive and Other Mirrors

### Google Drive

Google Drive is suitable as a **manual mirror**, not as the installer's
automatic fetch backend:

- The official browser download path is `webContentLink` or a clickable link,
  not `fetch()` from page JavaScript.
- `files.get` with `alt=media` and partial downloads via `Range` exists, but
  requires an OAuth token with a file-content read scope. Restricted Drive
  scopes can require app verification/security assessment.
- Files larger than Google's 100 MB scanning limit can show a virus-scan
  warning. The installer cannot bypass that warning.
- Public files that receive high download volume can hit the temporary
  "Too many users have viewed or downloaded this file recently" limit, which
  typically resets within 24 hours.
- Unofficial `uc?export=download`/`confirm=t` URL tricks and public CORS proxies
  are unstable and should not be used.

Recommended flow: publish a single archive or a small set of split files on
Drive, show a download link in the installer, and let the user import the
downloaded file(s) through a file picker. Verify every imported chunk against
`install-manifest.json` before committing it to OPFS.

### Host comparison

| Host | Fit for this project | Caveats |
|---|---|---|
| Workers Static Assets | Best default for app shell, manifest, and chunk delivery; free static requests; no R2 required | 20,000 files/version and 25 MiB/file on free; ignores `Range`; large public binary delivery is subject to Cloudflare terms |
| Google Drive | Good manual mirror for a bundle archive | OAuth/verification for API, 100 MB scan warning, 24-hour public download quota, unreliable CORS for direct JS fetch |
| GitHub Releases | Good manual mirror/archive host | Each asset must be under 2 GiB; up to 1,000 assets/release; no total/bandwidth limit; release asset host currently omits CORS headers, so browser automatic fetch fails without a proxy |
| Internet Archive | Possible public mirror with direct URLs and range support | CORS headers vary by item/node, throughput is shaped, availability varies; verify with a real browser request and respect rights/terms |
| Self-hosted / S3 / object storage / R2 | Best control of CORS, Range, caching, and large files | Outside the current no-R2/free constraint; requires a domain/account and explicit cost/ownership plan |

## Security, Integrity, and Legal

- Serve only over HTTPS (workers.dev is HTTPS; do not test storage APIs on
  plain HTTP).
- Pin the bundle manifest or release id in the app build. Verify every chunk
  hash; never trust a cross-origin response body without verification.
- Do not use opaque `no-cors` responses. Require readable status/body or use a
  manual download/import flow.
- Keep all game data as data. Never inject downloaded HTML/JS into the page;
  parse with the existing bounds-checked decoders and isolate expensive decode
  work in workers.
- Add a Content-Security-Policy that keeps runtime connections to the origin
  during install and permits no third-party scripts, fonts, or analytics. After
  install, the app should work with `connect-src 'self'` or no network at all.
- Raw MBAACC assets are copyrighted. Do not publicly redistribute them without
  permission. The free-plan downloader design does not change redistribution
  rights; keep the runtime and asset bundles separable so users can supply
  their own legally obtained files where needed.

## Implementation Map

The Phase 6 handoff is implemented:

1. `reconstruction/scripts/build-offline-bundle.mjs` — selects `starter`, `full`,
   or `test` inputs, writes atomic `dist-web/` output with
   `releases/<bundleId>/chunks/*.bin`, `bundle-index.json`, top-level
   `install-manifest.json`, generated PWA icons/service worker, `_headers`, and
   an assets-only `wrangler.jsonc` whose asset directory resolves to the config
   file's own folder. The generated starter release is
   `reconstruction/dist-web/` (51 chunks / 422,593,163 bundle bytes / 111 static
   files, of which 109 are deployable assets and two are local config files).
   Starter and full builds assert that selected stage `.dat` files intersect the
   `bg/BgList.ini` definitions, so the starter profile includes `bg01` (stage 1)
   instead of unreferenced `bg00`;
   generated retail data is not committed to source control.
2. `reconstruction/src/offline-bundle.ts` — schema validation, path safety,
   deterministic chunk/file mapping, SHA-256 helpers, inline or external file
   indexes, and manifest integrity helpers.
3. `reconstruction/src/offline-installer.ts` — OPFS, user-folder, IndexedDB,
   Cache Storage, and memory adapters; IndexedDB metadata/progress; resume;
   bounded concurrency and retry/backoff; `navigator.storage.persist()/estimate()`;
   `QuotaExceededError` wrapping; atomic temp-write/rename; capability fallback
   ladder; targeted repair; and folder/file backup export/import.
4. `reconstruction/src/offline-source.ts` — no-network `FetchLike` over chunks
   with exact `200`/`206`, `Content-Range`, suffix/open-ended ranges, chunk hash
   verification, and `loadOfflineAssetLoader()` integration.
5. `reconstruction/web/sw.js` and `reconstruction/web/manifest.webmanifest` —
   app-shell-only cache, standalone display, generated icons, versioned cache
   cleanup, explicit update prompt, and explicit bypass for `/releases/`,
   `/chunks/`, bundle indexes, and `install-manifest.json`.
6. `reconstruction/src/offline-diagnostics.ts` and
   `reconstruction/web/offline-installer.js` — structured console diagnostics
   with stage/code/details/stack, assertion helpers, browser/storage/GPU
   capability snapshots, failure snapshots containing recent records and
   environment state, visible error status, and a diagnostics panel. Installer,
   source, bundle index, game startup, build, and deploy code use coded
   assertions for manifests, chunk counts/hashes, range copies, upload/completion JWTs,
   artifact limits, and service-worker cache scope. Installer startup attempts
   to fetch `install-manifest.json`, but if that fetch fails it still opens the
   active installed bundle and adopts the installed bundle manifest with
   `manifestSource: "installed"` so offline reload does not abort before
   inspecting local chunks; only when neither the fetch nor an installed
   bundle is available does it emit `startup-manifest-unavailable`.
7. `reconstruction/scripts/deploy-cloudflare.mjs` — preflight and direct
   Cloudflare Static Assets deployment using the server-requested bulk buckets
   (`POST /workers/assets/upload?base64=true`). Buckets are uploaded
   sequentially with the session upload JWT; non-final buckets return HTTP `202`
   with an empty result, and the final bucket returns HTTP `201` with the
   completion JWT. `_headers` and `wrangler.jsonc` are excluded from the uploaded asset
   manifest and supplied as deployment metadata/config instead. The script
   intentionally never uses the single-file asset upload endpoint and never
   configures a dynamic Worker, D1, KV, or R2. After finalizing the assets-only
   deployment it resolves the account's Workers subdomain with
   `GET /accounts/{account_id}/workers/subdomain`, enables the script route with
   `POST /accounts/{account_id}/workers/scripts/{script_name}/subdomain` and
   `{ "enabled": true }`, and emits the resulting `workers.dev` URL; a rejected
   route update fails with `workers-dev-enable-failed` diagnostics and the exact
   manual dashboard path. Authentication prefers
   `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID` and falls back to the cached
   `wrangler login` OAuth token and `wrangler-account.json` account cache.
8. `reconstruction/tests/offline.test.mjs` — 15 tests covering bundle boundaries,
   exact `206`/`Content-Range`, hash mismatch, resume, no-network assertions,
   traversal rejection, quota errors, OPFS/atomic-write simulations, fallback
   selection, folder/file backups, a real retail one-character/one-stage load,
   release build determinism/preflight, and bulk-bucket API behavior including
   session-JWT bucket uploads (`202`/`201`), config-file exclusion, Wrangler OAuth
   credential resolution, `workers.dev` route enablement, loud diagnostics when
   route enablement is rejected, and starter stage-selection validation.
9. Live Chromebook/ChromeOS smoke test: install the PWA, switch offline, reload,
   load a stage and character, play BGM/SE, and confirm DevTools shows no
   requests after installation. Check `chrome://gpu` if hardware acceleration
   is missing. This environment's headless Edge GPU process crashes before page
   load, so this item remains explicitly pending.

Acceptance criteria for the first implementation:

- Installing the starter bundle downloads only its chunks, never a whole `.p`
  archive and never a network response over 8 MiB.
- Every chunk is SHA-256 verified before use; interrupted installs resume.
- Disconnecting the network and reloading the installed app still loads the
  shell, stage, character, animation, and audio from local storage.
- After installation, the app makes no Worker requests during normal play.
- No D1, KV, or R2 binding exists in the deployment configuration.
- The Workers project remains assets-only or invokes a dynamic Worker only on
  explicit, non-bulk routes.
- If OPFS is unavailable or quota is exceeded, the installer tries the
  documented fallback ladder and either completes through folder/IndexedDB/
  Cache Storage or stops with a clear, actionable message; it never partially
  installs or silently loads a missing character.

## Decisions Taken

- Primary release: a content-versioned **starter** pack (all UI, scripts,
  BGM, one retail stage and one retail fighter) plus the `full` builder profile
  for the complete corpus. Chunks are always complete 8 MiB files.
- Redistribution rights remain unresolved and legally separate from the build:
  the runtime and bundles remain separable, and the repository does not commit
  retail payloads.
- The PWA app-shell/installer flow is included now; `/` hosts the installer and
  `/game/` hosts the game shell, with `/releases/` served only as static
  immutable chunks.
- User-visible folder export/import is included through the File System Access
  API, alongside small-pack IndexedDB/Cache fallback and a user-gated folder
  mode for large bundles.

## Sources Checked (2026-12-17)

- Cloudflare Workers limits and static-asset limits:
  https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare Workers pricing and static-asset billing:
  https://developers.cloudflare.com/workers/platform/pricing/
- Cloudflare Workers Static Assets billing, limitations, and Range behavior:
  https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- Cloudflare Workers Static Assets headers, caching, and `_headers`:
  https://developers.cloudflare.com/workers/static-assets/headers/
- Cloudflare Workers Static Assets configuration and routing:
  https://developers.cloudflare.com/workers/static-assets/
  https://developers.cloudflare.com/workers/static-assets/binding/
  https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/
- Cloudflare D1 limits and pricing:
  https://developers.cloudflare.com/d1/platform/limits/
  https://developers.cloudflare.com/d1/platform/pricing/
- Cloudflare Workers KV limits and pricing:
  https://developers.cloudflare.com/kv/platform/limits/
  https://developers.cloudflare.com/kv/platform/pricing/
- Cloudflare Service-Specific Terms (CDN notice on video/large files):
  https://www.cloudflare.com/service-specific-terms-application-services/
  https://blog.cloudflare.com/updated-tos/
- Google Drive download/export guide (browser `webContentLink`, OAuth, partial
  download):
  https://developers.google.com/workspace/drive/api/guides/manage-downloads
- Google Drive `files.get` and scopes:
  https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get
- Google Drive scanning limit and download-quota help:
  https://support.google.com/drive/answer/141702
  https://support.google.com/drive/answer/2423534
- MDN storage quotas, eviction, `persist()`, `estimate()`, OPFS, Cache API, and
  Background Fetch:
  https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
  https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist
  https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate
  https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system
  https://developer.mozilla.org/en-US/docs/Web/API/Cache
  https://developer.mozilla.org/en-US/docs/Web/API/Background_Fetch_API
- web.dev large-file offline caching and service-worker range guidance:
  https://web.dev/articles/pwa-with-offline-streaming
  https://web.dev/articles/sw-range-requests
- Chrome File System Access API and persistent permissions:
  https://developer.chrome.com/docs/capabilities/web-apis/file-system-access
  https://developer.chrome.com/blog/persistent-permissions-for-the-file-system-access-api
- ChromeOS storage and download behavior:
  https://support.google.com/chromebook/answer/1061547
  https://support.google.com/chromebook/answer/7587554
  https://support.google.com/chromebook/answer/1700055
- WebGPU ChromeOS/Vulkan support and troubleshooting:
  https://developer.chrome.com/docs/web-platform/webgpu/overview
  https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips
- GitHub Releases limits and CORS caveat:
  https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases
- Internet Archive CLI range downloads:
  https://archive.org/developers/internetarchive/cli.html
