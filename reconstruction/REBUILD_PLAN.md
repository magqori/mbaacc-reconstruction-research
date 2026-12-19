# Rebuild Plan

This plan separates what is already trusted from the work required to produce a
playable browser game. Each phase has an exit criterion and a verification loop.

## Phase 0: Extraction and Audit (Complete)

- Extract all 9 `.p` archives with original paths and SHA-256 manifest.
- Convert DDS/BMP/PAL/CG/bgmake textures to validated PNGs.
- Export readable text, LST lists, HA6/PAT token dumps, and misc dumps.
- Decompile all 5,448 functions from `MBAA.exe` with Ghidra 12.1.4.
- **Exit:** 11,420 raw files extracted, 47,727 PNGs validated, 5,448 functions
  exported, zero conversion errors.

## Phase 1: Format Library (Partially Verified)

- Port FilePac parsing, rolling XOR, and payload extraction to TypeScript.
- Port DDS, BMP, PAL, BMP Cutter3, bgmake, HA6, PAT, LST, PNG validation, and
  CP932 decoding.
- Build corrected function catalog, call graph, key-function map, asset
  manifest, traceability table, and fixtures.
- **Remaining:** independently validate sprite pixels against the original game.
  CG mode 1 BGRA/planar mode 4-5 decoding and strict HA6/PAT sequential parsing
  are implemented; derived assets and readable script exports have been
  regenerated.

## Phase 2: Semantic Mapping (Structural Exit Met; Runtime Semantics Ongoing)

The remaining decompilation work is semantic, not structural:

1. Map HA6 and PAT opcodes to typed instruction records. Preserve every HA6
   `PSTR` record through `_END`; duplicate ids are overrides/additions resolved
   by file order in the IR. Start with animation and state-control tags
   (`PTT2`, `PDS2`, `PTCN`, `FSTR/FEND`, `AFST/AFED`,
   `ASST/ASED`, `EFST/EFED`, `HRNS/HRNM`, `PRST`, `PRXY`, `PRPR`, `PRID`).
2. Use the call graph and zword/Ghidra decompilation to identify the HA6/PAT
   execution functions and their operand widths.
3. Define an intermediate representation that preserves raw operand bytes and
   records provenance back to file offset.
4. Write parser/IR tests for every opcode observed in the 309 HA6 and 19 PAT
   files. Track which opcodes are unobserved.
5. Recover character/stage data tables and state transitions from script files
   and engine functions. Validate against observable game behavior (frame data,
   hitboxes, animation lengths) rather than assuming opcode names imply behavior.
- **Exit:** every observed HA6/PAT opcode has an IR mapping, and representative
  character/stage scripts can be stepped deterministically in tests.

**Status:** the structural exit criterion is met. `script-ir.ts`, `ha6.ts`, and
`pat.ts` map all 102 observed HA6 and 31 observed PAT parser opcodes, preserve
raw operand bytes and absolute file offsets, track 28 unobserved engine opcodes,
and provide deterministic steppers/validators tested across all 309 HA6 and 19
PAT files. Runtime meaning of instruction operands (frame timing, hitboxes,
animation lengths, and gameplay effects) remains Medium confidence and continues
to require observable-game validation in Phase 4.

## Phase 3: Browser Asset and Runtime Pipeline

1. Add a worker-backed `AssetSource` with HTTP Range loading for `.p` files and
   pre-extracted fast paths for shipped assets.
2. Implement image atlas assembly, palette swaps, sprite frame layout, and
   background layer composition.
3. Add audio decoding/playback and timeline markers for BGM/SE.
4. Add a manifest-driven loader with explicit error reporting and byte-level
   provenance for loaded assets.
5. Expand `demo/` into a small viewer for characters, stages, and animations.
- **Exit:** a browser page can load a stage and character sprite set, animate
  frames from parsed HA6/PAT data, and play audio without loading whole `.p`
  archives.

**Status:** implemented. `asset-source.ts` and `decode-worker.ts` provide
worker-backed Range loading plus pre-extracted fast paths; `asset-loader.ts`
resolves characters, stages, BGM, and SE lists with explicit errors and byte
provenance; `atlas.ts`, `stage.ts`, `animation.ts`, and `audio.ts` implement
atlas assembly, palette swaps, sprite frame layouts, stage layer composition,
HA6/PAT animation draw lists, BGM/SE timeline markers, WAV decoding, and Web
Audio playback; `demo/` is the manifest-driven viewer and
`scripts/serve.mjs` supplies Range-capable local serving. Tests cover the full
pipeline in Node and over HTTP; live Chromium/ChromeOS visual and audio smoke
testing, plus exact PRST/AF visual semantics, remain to be validated against the
game in Phase 4. The production delivery path is documented in
`docs/HOSTING_AND_OFFLINE_DELIVERY.md`: free Workers Static Assets with no
R2/D1/KV, complete 8 MiB chunks downloaded once into OPFS, and offline play
with no Worker requests; implementation belongs to Phase 6.

## Phase 4: Fight Simulation

1. Implement deterministic fixed-step timing (target 60 Hz) with input buffer
   and replay recording.
2. Port movement, collision, hit detection, damage, meter, guard, and round
   state machines using recovered constants and script IR.
3. Build collision/hitbox debug overlays and golden simulation tests.
4. Validate frame data against known community frame data and in-game
   observation; record each verified constant with provenance.
- **Exit:** a two-character test stage can run deterministic rounds with
  reproducible replays and testable hit interactions.

**Status:** implemented. `fight-config.ts` parses live `_Type.txt` and
`vector.txt`; `fight-input.ts` provides the 60 Hz fixed-step clock, input
buffer, motion matching, and replay record/serialize/playback; `fight-script.ts`
compiles all 309 HA6 files (309,000 animations, 241,329 state blocks, 103,611
HR templates, 300,461 resolved HRNS/HRAS copies) with AF durations/transitions,
AS pool sharing/motion, and AT attack data; `fight-simulation.ts` runs
physics/collision/hit/guard/damage/meter/heat/round state machines for two
characters; `fight-debug.ts` renders collision/hitbox overlays. `tests/fight.test.mjs`
adds 17 tests covering live config/vector values, full-corpus HA6 compilation,
retail 5A frame data and hit/guard interactions, jump physics, guard break,
heat recovery, KO/timeout/double KO rounds, deterministic 240-tick replay
reproduction, and overlay drawing. Exact x87 damage scaling, some AT
attribute bits, AST0 orbital curves, EF/effect execution, and live-game frame
data comparison remain Medium confidence.

## Phase 5: Game Shell, Modes, and Content

1. Implement title, character select, stage select, options, and result screens
   using the extracted UI sprite/script data.
2. Port story/arcade flows using the readable text and LST lists.
3. Add audio mixing, transitions, and options persistence.
4. Complete the character roster and stage roster incrementally; each character
   is accepted only when its scripts, sprites, and simulation tests pass.
- **Exit:** complete offline versus flow with all intended roster/stage content.

**Status:** implemented. `game-content.ts` parses the retail menus/options/
training/key-config/charaselect/story/win-quote/command/staff files and resolves
all 40 charaselect slots plus all 55 data-backed stages: 32 selectable fighters
each pass CG decoding, 1,000-animation HA6 compilation, three-style resolution,
csel preview mapping, and deterministic simulation acceptance; six boss
variants and `G_AKIHA` resolve shared assets; `G_CHAOS` is explicitly reserved
as unavailable because the extraction has no playable assets. `game-shell.ts`
implements the complete title/menu/versus/character/stage-select/options/
key-config/training/pause/result/ranking/replay/story/arcade/credits state
machine with 32 selectable characters, 55 stages, 9-stage arcade routes, 343
retail story scripts, win quotes, endings, credits, 16 replay slots, and local
ranking/option persistence. `game-transitions.ts`, `audio-mixer.ts`,
`game-options.ts`, `game-records.ts`, and `story.ts` provide deterministic
transitions, BGM/SE/voice/UI buses with option volumes/crossfades/ducking,
validated persistent options/key bindings, verified replay slots, and a strict
39-opcode story interpreter. The offline Canvas 2D shell lives in `game/`
(`index.html`, `game.js`, `game.css`) and uses the extracted title, character
select, stage select, option, story, gauge/result, ranking, replay, and ending
assets. `tests/game-shell.test.mjs` adds 15 tests covering the full versus flow,
options/key persistence, transitions, mixer, records, all story tables/scripts,
arcade completion, training/pause, replay playback, every selectable fighter,
and the repeated-attack hit-target fix. Medium-confidence items remain for
live Chromium/ChromeOS visual/audio smoke, exact secondary story command
visuals, dynamic resolution enumeration, and pixel-perfect original UI layout;
the Phase 6 offline installer/PWA packaging remains next.

## Phase 6: Packaging and Release (Implemented; live Chromium/ChromeOS smoke pending)

1. Bundle only browser ESM + static assets; no runtime network dependencies.
2. Keep raw extracted assets outside the published build unless redistribution
   is permitted; document asset provenance and build inputs.
3. Deploy the app shell and immutable release chunks as a Cloudflare Workers
   Static Assets project on the free plan, with no R2, D1, or KV bindings. Do
   not proxy bulk chunks through a dynamic Worker, and do not send `Range`
   requests to Static Assets (it ignores `Range` and returns the whole file).
   Split bundles into complete chunks (8 MiB recommended, always under the
   25 MiB per-file free limit) and keep immutable files content-versioned.
4. Implement a download-once installer: fetch only selected chunks, verify
   SHA-256 from `install-manifest.json`, resume interrupted work, write to OPFS,
   store progress/metadata in IndexedDB, and handle `navigator.storage.persist()`,
   `estimate()`, and `QuotaExceededError`. Offer optional File System Access
   export/import for backups.
5. Install a PWA service worker that caches only the app shell. Use an offline
   `FetchLike` adapter over OPFS so `AssetSource` and `AssetLoader` run with no
   Worker requests after installation. Verify offline reload and confirm
   DevTools shows no network activity during normal play.
6. Treat Google Drive, GitHub Releases, and Internet Archive as manual mirrors:
   show a download link, let the user import the downloaded file(s), and verify
   hashes. Do not rely on unofficial Drive URLs, CORS proxies, or OAuth API
   downloads unless an inspected adapter proves CORS/range behavior and user
   authorization requirements.
7. Run performance profiling on mid-range Chromebook/Chrome hardware, worker
   memory tests, storage budget checks, `chrome://gpu` acceleration diagnostics,
   and browser compatibility checks. Keep WebGL2/Canvas 2D as the baseline.
8. Keep the test suite and full-corpus verifier green in CI.
- **Exit:** repeatable production build with deterministic assets; a tested
  one-time offline installer/PWA that runs on ChromeOS/Chromium with no Worker
  requests after install; documented limitations, storage requirements, and
  legal redistribution status. See `docs/HOSTING_AND_OFFLINE_DELIVERY.md`.

**Status:** implemented. `src/offline-bundle.ts`, `src/offline-source.ts`, and
`src/offline-installer.ts` define the versioned bundle schema, deterministic
chunk/file mapping, external file-index support, no-network `FetchLike`
adapter with exact `200`/`206`/`Content-Range` responses, OPFS/IndexedDB/Cache/
memory/user-folder storage ladder, resumable SHA-256-verified installs,
atomic temp-write/rename, repair, progress metadata, quota handling, and
optional folder/file export-import. `src/offline-diagnostics.ts` records
structured console diagnostics with stage, code, details, stack, assertion
helpers, and browser/storage/GPU capability snapshots; installer, offline
source, bundle index, web installer, game startup, build, and deploy paths emit
coded assertions and failure snapshots before throwing. `scripts/build-offline-bundle.mjs`
produces the deterministic `dist-web/` PWA shell, generated icons, service worker,
manifests, CSP/immutable `_headers`, assets-only `wrangler.jsonc` resolved to
its own directory, and complete 8 MiB chunks; the generated starter release has
51 chunks, 6,933 logical files, 422,593,163 bundle bytes, and 111 static files
(109 deployable assets plus `_headers`/`wrangler.jsonc` config). Starter/full
builds validate that the selected stage `.dat` files intersect the definitions
in `bg/BgList.ini`; the starter profile selects `bg01` (stage 1), not the
unreferenced `bg00`.
`scripts/deploy-cloudflare.mjs` preflights the release and uploads
server-requested buckets through Cloudflare's multipart bulk endpoint
(`?base64=true`) using the session upload JWT for every bucket, expecting
non-final `202` responses and a final `201` completion JWT, never the single-file
endpoint, excludes config files from the uploaded manifest, and emits
assets-only deployment metadata. After finalizing, it resolves the account
Workers subdomain with `GET /accounts/{account_id}/workers/subdomain`, enables
the script route with `POST /accounts/{account_id}/workers/scripts/{script_name}/subdomain`
and `{ "enabled": true }`, and reports the public `workers.dev` URL; route
enablement failures emit `workers-dev-enable-failed` diagnostics and the exact
manual dashboard path. It resolves API token/account env vars first and otherwise
reuses the cached `wrangler login` OAuth token and account cache.
`tests/offline.test.mjs` adds 15 tests
(106 total) covering deterministic packing, traversal/manifest rejection,
external indexes, exact range responses, zero-network loading, a real retail
character/stage through `AssetLoader`, resume, hash/quota failures, repair,
atomic writes, fallback selection, backup round-trips, PWA build/preflight, and
fake-API bulk deployment with `202`/`201` bucket semantics, `workers.dev` route
enablement, rejected-route diagnostics, and starter stage-selection validation.
`game/game.js` now opens an installed offline bundle
before the static development manifest and routes root text through the offline
adapter. Remaining live smoke items: Chromium/ChromeOS install + airplane-mode
reload, native Web Audio output, and `chrome://gpu` acceleration checks; the
local headless Edge GPU process crashes in this environment before page load.

## Verification Loop for New Work

For every new claim:

1. Find the implementing function in `catalog/functions.csv` or the call graph.
2. Decompile/read the relevant function and record the address and corrected
   line number.
3. Implement the behavior in `src/` behind a pure API.
4. Add a golden fixture from real game data plus a synthetic edge-case test.
5. Record confidence and evidence in `TRACEABILITY.csv`.
6. Run `npm --prefix reconstruction test` and `npm --prefix reconstruction run
   verify`.

## Hard Boundaries

- Decompiled C is pseudocode, not original source; it can guide a port but does
  not by itself define exact gameplay semantics.
- Static analysis alone cannot confirm timing, UI flow, or runtime state machine
  transitions. Those require dynamic observation and reproducible tests.
- Do not present a partially reconstructed mode as complete; use the confidence
  levels in `CONFIDENCE.md`.
