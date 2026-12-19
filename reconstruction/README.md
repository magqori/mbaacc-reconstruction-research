# MBAACC Reconstruction Package

> **Public research snapshot:** Retail payloads, extracted assets, decompiled
> function bodies, raw MCP captures, generated `dist-web` chunks, and local
> work files are intentionally excluded from this repository. Commands that
> rebuild or verify the full corpus require a legally obtained local copy of
> the game at the repository root. See `../README.md` and
> `catalog/README.md` for the published scope.

Browser-oriented reconstruction materials for Melty Blood
Actress Again Current Code. The package turns the extracted game data and
Ghidra output into navigable modules, indexes, fixtures, and tests that can be
ported to JavaScript/TypeScript without guessing.

## Verified Inventory

- **FilePac archives:** 9 archives (`0000.p`-`0008.p`), 11,420 entries,
  2,096,599,800 payload bytes. Every header, table entry, path, offset, and size
  matches `extracted/raw/manifest.json`.
- **Converted PNGs:** 47,727 validated files, 560,402,163 bytes, 0 structural or
  dimension failures. Categories: 1,004 native PNG, 1,167 DDS, 186 BMP, 80 PAL,
  44,606 `.cg` sprites, 684 embedded `bgmake` sprites.
- **Decompilation:** 5,448 functions from `MBAA.exe` regenerated from a clean
  repaired Ghidra analysis (false `_free`/`__fload_withFB` no-return flags
  cleared, call fallthroughs repaired, tail calls marked `CALL_RETURN`), with
  corrected line numbers, actual signatures, one split file per function, and
  a verified direct/thunk call graph (**12,227 edges**, **19,730 call
  expressions**, **8 self-recursive functions**, **0 unresolved targets**).
  **55** thunks use authoritative machine-code stubs instead of duplicated
  target pseudocode.
- **Full decompilation analysis:** all **5,448 / 5,448** functions carry a
  semantic label, subsystem, cluster, confidence, and evidence record. The
  atlas expands the legacy 69 `key_functions.json` entries to **204 curated
  roles** and **323 curated/content-rule matches**, grouped into **236
  clusters** and **47 subsystem tables**. Confidence distribution: **2
  Verified**, **1,722 High**, **467 Medium**, **3,257 Low**; the structural
  High tier covers 55 thunk stubs, 1,054 SEH unwind/finally cleanup blocks, 48
  catch-all handlers, and 2 switch-case blocks. Low labels are explicitly
  worded as unverified address-range/observer-string inferences.
- **Positions index:** **324 position records** across **24 screens** and
  **4 coordinate spaces** (native 640x480 render surface, native 800x600
  window, browser 800x600 shell, 29 screenshot captures), including native
  decompilation anchors, HUD boxes, option row baselines, the 6x6 character
  grid, stage preview/list, story dialogue/name anchors, and the 1.25 scene
  scale transform.
- **UI marker index:** **2,392 unique UI marker paths** (**2,568 archive
  variants**, **2,273 image markers** with dimensions and SHA-256 provenance,
  **119 text/config markers**) across **23 screens** and **31 group tables**.
  Every `grp/*`, `story/st_face/*`, `story/st_name/*`, and `story/window/*`
  manifest path is represented, plus 16 loose `Information/*`/`System/*` files.
- **Voice and audio index:** **6,795 audio files** (3,695 WAV, 3,100 OGG,
  440,042,701 bytes; all durations parsed), **6,641 voice-domain assets**,
  **45 SeList banks** (4,422 active mappings / 4,421 resolved), **3,961 story
  SE references** (3,957 resolved), **1,638 win-quote rows** (1,581 `.adx`
  cues / 1,577 resolved / 4 placeholders), and **78 BGM sections** resolving to
  **73 unique referenced OGGs** with **356 story BP references**.
- **MCP cross-check evidence:** live GhidraMCP reports **5,447 functions**,
  **247 imports**, **7 segments**, **21 decompilation checks**, **21
  caller/function checks**, and **18 string-filter queries**; zword MCP
  independently reports **247 PE imports across 13 libraries**, **12
  assume-entry decompilations**, **18 string queries**, and a **partial**
  function index with **2,232 candidates** (553,710 unexplored executable
  bytes). The live project currently truncates 7 sampled key functions due to
  false no-return flow; the catalog is rebuilt from a clean repaired copy and
  independently restores `004db690` (83 bytes, `0x4db690-0x4db6e2`, called by
  `004dc050`). Full evidence is in `catalog/evidence/`.
- **Readable exports:** 1,228 text conversions, 305 LST lists, 309 HA6 scripts,
  19 PAT scripts, 192 misc dumps, and 56 bgmake indexes.
- **Tests:** 135 tests pass (108 existing + 27 analysis-integrity tests);
  full-corpus verifier checks all 47,727
  PNGs and all 11,420 raw files with zero failures.
- **Fight simulation (Phase 4):** deterministic 60 Hz two-character simulation
  with live `_Type.txt`/`vector.txt` config, compiled HA6 runtime scripts and
  resolved hit/hurt boxes across all 309 files, input buffers, replay
  recording/playback, hit/guard/damage/meter/heat state, round/KO/timeout
  states, and Canvas 2D debug overlays.
- **Game shell and content (Phase 5):** title/main/versus menus, all 32
  selectable fighters with three styles and csel previews, 55 stages, options
  and key-config persistence, audio buses/crossfades, deterministic
  transitions, versus/CPU/CvC/training modes, complete arcade/story/ending/
  credits flow across 343 scripts, win quotes, rankings, saved replays, and
  the offline Canvas 2D game shell in `game/`.
- **Packaging and release (Phase 6):** deterministic content-versioned offline
  bundles, no-network OPFS `FetchLike` adapter, resumable SHA-256-verified
  installer with OPFS/folder/IndexedDB/Cache/session fallback ladder, PWA app
  shell with explicit update prompt, structured diagnostics with coded runtime
  assertions and failure snapshots, folder/file backup import/export, and
  Cloudflare Static Assets preflight plus sequential bulk-bucket deployment.
  The generated starter release in `dist-web/` has 51 complete 8 MiB chunks
  (6,933 logical files, 422,593,163 bundle bytes) and 111 static files: 109
  deployable assets plus `_headers` and `wrangler.jsonc` config.

Derived CG/background PNGs and HA6/PAT readable exports were regenerated after
the BGRA, planar-mode, shared-tile, and strict sequential parser fixes.

## Directory Map

| Path | Purpose |
|---|---|
| `src/` | Browser-safe TypeScript source: format decoders, worker protocol, AssetSource, atlas/stage/animation/audio runtime, manifest loader, Phase 4 fight modules, and Phase 5 game content/options/transitions/story/mixer/records/shell modules |
| `dist/` | Generated ES modules from `src/` |
| `tests/` | Differential tests and golden fixtures, including `tests/atlas.test.mjs` (25 analysis-integrity tests) |
| `catalog/functions/` | One `.c` file per decompiled function |
| `catalog/functions.csv` / `.json` | Corrected function index and signatures |
| `catalog/call_graph.json` | Verified direct internal/thunk call graph (12,227 edges / 19,730 call expressions; 29 thunk transfers) |
| `catalog/key_functions.json` | Legacy 69 curated key functions with evidence and port links |
| `catalog/functions_labeled.json` / `.csv` | Complete 5,448-row semantic function atlas (labels, subsystems, clusters, confidence, evidence, callers/callees, strings, APIs) |
| `catalog/function_atlas/` | Atlas README, curated crosswalk, hotspots, low-confidence register, and 47 subsystem tables |
| `catalog/positions.json` / `.csv` | 324 browser/native/screenshot position records and coordinate-system metadata |
| `catalog/ui_markers.json` / `.csv`, `catalog/ui_markers/` | 2,392 UI marker records plus 31 per-group markdown tables |
| `catalog/voices.json`, `voices_summary.json`, `audio_inventory.json`, `voice_assets.json`, `battle_voice_cues.json`, `story_voice_references.json`, `win_quotes.json`, `bgm_tracks.json`, `audio_unreferenced.json` | Voice/BGM/SE indexes and unresolved-reference accounting (bounded component files) |
| `catalog/evidence/` | Reproducible GhidraMCP and zword MCP cross-check captures plus reconciliation summary |
| `assets/asset_manifest.csv` / `.json` | Every raw file linked to converted images and readable outputs |
| `assets/asset_summary.json` | Category, archive, extension, and byte totals |
| `TRACEABILITY.csv` / `.json` | Claim-to-evidence-to-port-to-test index |
| `CONFIDENCE.md` | Confidence policy and current coverage |
| `ARCHITECTURE.md` | Target browser runtime boundaries |
| `REBUILD_PLAN.md` | Phased path from verified formats to a playable port |
| `docs/FORMAT_SPECS.md` | Recovered binary formats and algorithms |
| `docs/BEST_PRACTICES.md` | Practices adopted from community and web research |
| `docs/WEB_RESEARCH.md` | Sources searched and how each finding was validated |
| `docs/CODE_MAP.md` | Module, function, and test cross-reference |
| `docs/VERIFICATION.md` | Test methodology and exact verification results |
| `docs/POSITIONS_INDEX.md` | Screen/element position tables, coordinate spaces, and browser/native anchors |
| `docs/UI_MARKERS_INDEX.md` | UI asset family summary, screen/group coverage, and reference scopes |
| `docs/VOICE_AND_AUDIO_INDEX.md` | Audio domain accounting, SeList/story/win-quote/BGM resolution, and unresolved cues |
| `docs/MCP_EVIDENCE.md` | GhidraMCP vs zword MCP convergence, catalog-vs-live reconciliation, and partial-index caveats |
| `docs/BROWSER_LOADING.md` | Browser loading, range requests, image/audio usage |
| `docs/FIGHT_SIMULATION.md` | Phase 4 recovered fight constants/formulas, HA6 runtime semantics, frame data validation, replay, and debug overlay |
| `docs/HOSTING_AND_OFFLINE_DELIVERY.md` | Free-plan Workers Static Assets hosting, one-time chunk install to OPFS, offline runtime, and Google Drive/mirror caveats |
| `docs/GAME_SHELL.md` | Phase 5 mode map, roster/stage acceptance, options, story/arcade interpreter, browser controls, and known gaps |
| `demo/` | Dependency-free manifest-driven character/stage/animation/audio viewer plus local file inspector |
| `game/` | Complete Canvas 2D offline game shell: title, character/stage select, options, versus/training, battles, story/arcade, results, rankings, and replays |
| `web/` | Production installer/PWA templates: launcher UI, service worker, manifest, diagnostics/install UI |
| `dist-web/` | Generated production starter release: static app shell, PWA files, `install-manifest.json`, 50 immutable chunks, `_headers`, and assets-only `wrangler.jsonc` (generated; do not commit retail payloads) |
| `scripts/build-offline-bundle.mjs` | Deterministic starter/full/test release builder with 8 MiB chunks, generated icons, service worker injection, and preflight limits |
| `scripts/deploy-cloudflare.mjs` | Release preflight and Cloudflare direct bulk-bucket uploader (assets-only, no single-file uploads, no D1/KV/R2) |
| `scripts/serve.mjs` | Zero-dependency local static server with HTTP Range support for dev; `--root dist-web` previews the production release |

## Commands

Run from the project root (the folder containing `0000.p`-`0008.p`):

```powershell
# Rebuild catalogs, manifests, and fixtures
python -X utf8 tools\build_reconstruction.py

# Rebuild the full decompilation analysis catalogs (no live MCP required)
python -X utf8 tools\build_function_atlas.py
python -X utf8 tools\build_positions_index.py
python -X utf8 tools\build_ui_markers.py
python -X utf8 tools\build_voice_index.py

# Refresh live GhidraMCP + zword MCP evidence (requires both servers running)
python -X utf8 tools\collect_mcp_evidence.py

# Run the focused analysis-integrity tests
node --test reconstruction\tests\atlas.test.mjs

# Generate dist/*.js from src/*.ts and run the differential tests
npm --prefix reconstruction test

# Validate all PNGs and re-hash all raw files against the manifest
npm --prefix reconstruction run verify

# Serve the demo locally with HTTP Range support enabled
npm --prefix reconstruction run serve

# Build the production starter release into reconstruction/dist-web
npm --prefix reconstruction run build:offline

# Validate the release for Cloudflare Static Assets without network access
npm --prefix reconstruction run deploy:cloudflare:dry-run

# Preview the production PWA/installer at http://127.0.0.1:8000/
npm --prefix reconstruction run serve:release
```

The TypeScript source uses erasable type syntax only. `scripts/build.mjs` uses
Node's built-in `stripTypeScriptTypes`, so no `tsc` or runtime dependencies are
required. The source also works with a conventional TypeScript toolchain.

## Browser Demo

```powershell
npm --prefix reconstruction run serve
```

Open `http://127.0.0.1:8000/reconstruction/demo/`. The viewer loads the asset
manifest, resolves retail characters/stages/BGM/SE lists, decodes character CG
and HA6/PAT scripts through the worker protocol, switches palettes, composes
stage layers on canvas, animates HA6 state frames with PAT effect layers, and
shows BGM loop markers and SE cue playback on a timeline. The **Data source**
selector switches between the pre-extracted fast path and HTTP Range reads
directly from `0000.p`-`0008.p` without downloading whole archives.

For pre-extracted-only inspection, `python -m http.server 8000` also works, but
the `.p` Range mode requires a server that honors `Range`/`Content-Range`; the
bundled server does. The lower **Local File Inspector** retains the dependency-
free decoder preview for `.p`, `.dds`, `.bmp`, `.pal`, `.cg`, `bgmake` `.dat`,
`.png`, `.lst`, `.ha6`, `.pat`, audio, and text files.

## Browser Game

```powershell
npm --prefix reconstruction run serve
```

Open `http://127.0.0.1:8000/reconstruction/game/` (the server root redirects
there). The game shell loads the same manifest and extracted UI assets, then
provides:

- Native 800x600 title/intro presentation, opening movie playback, main and
  versus menus, complete 32-fighter character select with Japanese/English
  names, style/color panels and native portrait grid, overlaid 55-stage select,
  options, key config, rankings, replay select, pause, training menu, native
  blue command-list panels, and win-quote result screens.
- PLAYER VS PLAYER, PLAYER VS CPU, CPU VS CPU, TRAINING, REPLAY, ARCADE, and
  BOSS RUSH flows with fixed-step battles, hitbox debug overlay, and extracted
  stage/character/effect rendering, versus splash, arcade route map, native
  face plates, life/guard bars, moon icons, timer dial, combo/Reduce HUD, and
  magic-circuit gauges.
- Story scenes using `0008` English scripts (with `0007` fallback), face/name/
  window/stage assets, SE/BGM playback, fades/quake/window transitions,
  endings, staff-roll credits, win quotes, and persistent arcade rankings.
- Local storage persistence for options, key bindings, rankings, and 16 replay
  slots; persisted key bindings feed battle input directly; audio buses for
  BGM/SE/voice/UI with option volumes and crossfades.

See [`docs/GAME_SHELL.md`](docs/GAME_SHELL.md) for the complete mode map,
asset mapping, controls, and known visual gaps. The Phase 3 viewer remains
available at `/reconstruction/demo/`.

## Offline Packaging and Hosting

Production delivery is download-once, run-locally: an assets-only Cloudflare
Workers project serves the app shell and immutable 8 MiB chunks from Static
Assets without R2, D1, or KV; the installer verifies every chunk with SHA-256,
resumes interrupted work, commits through atomic temp-write/rename into OPFS,
and records progress in IndexedDB. The installed PWA caches only the app shell
and runs normal play entirely from local storage with no Worker requests; if
`install-manifest.json` is unavailable offline, the installer adopts the active
installed bundle's manifest instead of failing startup.
Workers Static Assets ignores `Range`, so chunks are complete files and the
offline adapter synthesizes `200`/`206` responses locally. The deploy script
uses Cloudflare's server-requested **bulk** buckets (`?base64=true`) in a
sequential flow using the session upload JWT for every bucket (non-final `202`, final `201` with the completion JWT), never one-file-at-a-time uploads, and passes `_headers`
as deployment metadata instead of uploading config files. After finalizing the
assets-only deployment, it enables the Worker's `workers.dev` route through the
Cloudflare API and reports the resulting HTTPS URL (use
`--skip-workers-dev-route` to opt out). Authentication uses
`CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID` when provided, then falls back to
the cached `wrangler login` OAuth token and account cache. Google Drive, GitHub Releases, and other hosts are
manual mirrors through the folder/file import flow unless CORS and range
behavior are independently verified. Full design, quota math, fallback ladder,
preflight rules, diagnostics, and caveats are in
[`docs/HOSTING_AND_OFFLINE_DELIVERY.md`](docs/HOSTING_AND_OFFLINE_DELIVERY.md).

## Provenance

Source binaries and archives are not modified. Hashes and counts are recorded
in `PROVENANCE.json`. Key inputs:

- `MBAA.exe` SHA-256: `6d1415ca9573100e86a779ac2f81e9bedd322664e3daeae0229a67d13720310a`
- `MBAA-3.exe` SHA-256: `85bdc5a2be04c9ced7e1dd5deb2d208ac464c5336db296e5e2f18023671ab836`
- All nine `.p` hashes are listed in `PROVENANCE.json`.

## Limits

Ghidra output is decompiled pseudocode, not original source. The archive and
asset format support is partial and confidence varies; HA6/PAT structural IR and
operand widths are mapped and verified across the full corpus, Phase 3 adds a
browser runtime pipeline for assets, images, palettes, stage layers, animation
frames, audio timelines, and provenance, and Phase 4 adds a deterministic fight
simulation over live runtime config, compiled HA6 state blocks, resolved
hit/hurt boxes, input/replay, rounds, and debug overlays. Runtime visual
semantics (AF/PRST fields, palette row fidelity, automatic bgmake placement),
exact x87 damage scaling, AST0 orbital motion, and effect/projectile execution
remain Medium confidence until compared against live game playback. The offline
game shell and story/arcade content are implemented, but live Chromium/ChromeOS
canvas/Web Audio smoke testing, exact secondary story command visuals, and
pixel-identical UI layout remain Medium confidence. The original dynamic
resolution enumeration is represented by a practical browser list with the
live 800x600 default. The offline installer/PWA/OPFS fetch adapter, release
builder, backup import/export, structured diagnostics, and bulk Cloudflare
preflight/deploy path are implemented and covered by Node/HTTP tests; live
Chromium/ChromeOS airplane-mode reload and native Web Audio smoke remain
pending because this environment's headless Edge GPU process crashes before
page load. See `docs/HOSTING_AND_OFFLINE_DELIVERY.md`.

## Analysis Confidence and Unresolved References

The function atlas is complete as an inventory (5,448 / 5,448 labeled), but
most entries are not runtime-verified claims. Only **2** labels are Verified
(the FilePac rolling-XOR core and PE entry point), **1,722** are High (named
symbols, curated roles, strong source/string matches, and machine-confirmed
structural blocks), **467** are Medium (curated/one-hop graph relations), and
**3,257** are Low (explicitly labelled unverified range or observer-string
inferences). Low rows are retained in
`catalog/function_atlas/low_confidence_register.md` rather than presented as
known semantics.

Explicit unresolved items are preserved in the catalogs: one missing active
SeList cue (`b_ryougi` cue 243 `ryougi_SE_AD2`), four missing Japanese story
SE stems (`Boss_E2AA50`, `Boss_E2AA51`, `Boss_S2AA081_082`, `Boss_S2AA150`),
four placeholder win-quote voice tokens (`dammy.adx` x3, `null.adx` x1), one
unreferenced BGM file (`Bgm/bgmme55.ogg`, overridden by `BGM_055` ->
`bgmme56`), the live-Ghidra/exported-catalog difference at `004db690`, and the
live Ghidra project's false no-return truncation on 7 sampled functions
(recorded and contrasted with the repaired clean export in
`catalog/evidence/mcp_evidence_summary.json`).
zword's function index is explicitly partial (2,232 candidates; 553,710
unexplored executable bytes), so only its independent PE/import/string and
assume-entry decompilation evidence is used for corroboration. No new
external web fetches were made during the analysis pass because the sandbox
has restricted network access; existing community research in
`docs/WEB_RESEARCH.md` was retained as context and all new claims are backed
by local decompilation, PE metadata, extracted assets, or MCP captures.
