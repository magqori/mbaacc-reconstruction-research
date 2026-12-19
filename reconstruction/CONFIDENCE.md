# Confidence Policy

Confidence labels describe a specific claim, not an entire file. A format can
be Verified while an individual function's gameplay role remains Medium.

| Level | Meaning | Required Evidence |
|---|---|---|
| **Verified** | Exact match against independent reference or complete retail corpus | Byte/pixel/count/hash equality across all applicable retail files and synthetic edge cases where branches exist |
| **High** | Strong decompilation plus broad validation | Decompiled logic agrees with representative retail fixtures or full corpus metadata; some edge branches may be untested |
| **Medium** | Decompiled or inferred structure with partial validation | Structural fields or offsets confirmed, but semantics or runtime behavior is partly inferred |
| **Low** | Inferred or not yet validated | Hypothesis only; do not rely on it for a port without new tests |

## Current Coverage

| Module / Claim | Level | Evidence |
|---|---|---|
| FilePac header, tables, names, rolling XOR payload cipher | **Verified** | 9/9 archives and all 11,420 payloads match manifest SHA-256, including plaintext tails |
| DDS BGRA32 and DXT1-5 decoding | **High** | Six retail variants plus cropped DXT1, DXT5 boundary, and shifted-mask tests pass; premultiplied DXT2/4 rendering remains unverified |
| BMP 8/24/32-bit decoding | **Verified** | All 3 retail variants match reference RGBA hashes; synthetic top-down, palette, zero-alpha repair, and BITMAPCOREHEADER tests |
| PAL swatch conversion | **Verified** | All 80 retail files convert; reference fixture and fallback-count test pass |
| BMP Cutter3 `.cg` modes 0-5 | **Medium** | Mode 1 BGRA order and planar modes 4/5 are backed by `FUN_004020e0`/`FUN_00403570`/`FUN_00402eb0`; all 72 retail packs decode and synthetic mode 0-5, planar tile reuse, and scaling tests pass; complete pixels are not independently validated against the game |
| bgmake section split and embedded CG access | **High** | 56/56 section offsets, sizes, and strings match `bgmake_index.json`; embedded CG fixture matches pixel hashes |
| HA6 strict record and opcode IR | **High** | Decompilation-backed parser maps all 102 observed HA6 parser opcodes plus 27 tracked unobserved engine opcodes (129 total); all 309 files yield exactly 1,000 `PSTR` records (309,000 total), 241,329 state blocks, and zero width/structural validation errors. Field/instruction semantics remain Medium |
| PAT strict record and opcode IR | **High** | Decompilation-backed parser maps all observed `P_ST`/`PPST`/`PGST` opcodes plus unobserved `PRPA`; 19 files yield 20,017 records, 19,654 `PANM` patterns, 15,832 `PRST` sub-records, and zero width/structural errors. Animation semantics remain Medium |
| Shared HA6/PAT opcode schema and stepping | **High** | 161 engine parser opcodes enumerated (133 observed, 28 unobserved); every parsed instruction's fixed width and observed flag match the registry; deterministic steppers replay representative HA6 and PAT files in strict source order |
| LST name lists | **Verified** | 305/305 files match readable list output exactly |
| CP932 decoding | **Verified** | 305 LST files and 1,228 text conversions match; explicit overrides cover all 8 Node TextDecoder vs CP932 differences found across 9,800 valid byte pairs |
| PNG structural and image-data checks | **High** | 47,727 extracted PNGs pass CRC, chunk type/order, PLTE/IDAT, dimensions, deflate and scanline-filter checks; these checks do not compare pixels with original assets |
| Text classification and ASCII extraction | **High** | 1,228 text conversions match; misc string extraction matches the readable exports |
| Worker-backed AssetSource, Range FilePac loading, pre-extracted paths, and provenance | **High** | Real `0000.p` header/table/entry range reads with exact `Content-Range`; no whole-archive request; SHA-256 verification, explicit error codes, and worker protocol tests pass |
| Manifest loader and character/stage/BGM/SE resolution | **High** | Retail manifest resolves 39 character sets, 56 stages, 78 active BGM definitions (74+ matched OGGs), and 45 SE lists; manifest text/HA6/PAT/PNG loads carry byte provenance |
| Deterministic RGBA atlas packing and draw helpers | **High** | Synthetic multi-item tests verify padding, power-of-two sizing, overrides, pivots, pixel copy, crop bounds, flips, scaling, and alpha handling |
| BgList.ini stage registry parser | **High** | All 56 retail sections match expected data file, selectable, giant-stage, and stage color fields |
| HA6/PAT runtime extraction and deterministic frame stepping | **High** | Retail `arc.HA6` yields 1,000 records with 24-frame idle and 8-frame attack sequences; `arc.pat`/`g_akiha.pat` resolve PPTP/PGST and PRID/PPST record indices; player/stepper tests pass |
| BGM/SE list parsing, timeline markers, and WAV PCM decoding | **High** | `Bgm/bgm.txt`, `arc_SeList.txt`, retail 8-bit WAV, and synthetic PCM WAV parse/decode with exact counts, loop positions, durations, and marker queries |
| CG palette row override and palette remapping | **Medium** | 64-row PAL extraction and synthetic CG mode 0/2 overrides pass; live-game color fidelity for every palette row is not yet visually compared |
| Stage layer fitting and alpha/additive composition | **Medium** | Pixel-level composition is tested synthetically; automatic layer placement is inferred because bgmake control-block field semantics remain unresolved |
| HA6/PAT AF and PRST execution semantics | **Medium** | AFGP/AFOF/AFZM/EFST and PRST layer fields are wired into draw lists; PRAN-as-turns, PRCL color packing, PRFL/PRAL flags, and timing need live-game comparison |
| Web Audio playback and loop scheduling | **Medium** | Playback handles, loop regions, volume, and stop behavior pass with a fake `AudioContext`; native Chromium/ChromeOS output has not been exercised by automated tests |
| Browser viewer and range-capable development server | **Medium** | Demo modules build and load over HTTP; server returns 200 for the demo and 206 with exact `Content-Range` for `0000.p`; visual browser smoke is still required in ChromeOS/Chromium |
| Live `_Type.txt` System and moon-style configuration | **High** | `FUN_004496c0` field mapping and all 10 live `Type_0..9` sections plus 100 System values are parsed; exact live values (ratios, shields, GG/GQ, damage/guard multipliers) are asserted in `tests/fight.test.mjs` |
| `vector.txt` knockback, hit reaction, hitstop, and rebound data | **High** | 60 vectors, 76 reactions with multi-entry records and digit flags, 7 hitstop entries `[7,9,11,1,16,30,4]`, and 520/520 rebound values parse from the live file and are asserted in tests |
| Compiled HA6 runtime scripts and HR template resolution | **High** | All 309 HA6 files compile to 309,000 animations, 241,329 states, 1,722,685 ticks, 17,261 attack states, 103,611 HR templates, and 300,461 HRNS/HRAS copies with zero unresolved sources; retail 5A timing and hit/hurt rectangles are verified |
| Fixed-step timing, input buffers, command matching, and replay | **High** | 60 Hz clock/catch-up, direction/axis and SOCD handling, pressed/held/released tracking, motion matching, FNV-1a replay hash, serialization mismatch rejection, and 240-tick replay reproduction are tested |
| Deterministic movement, gravity, landing, pushboxes, and stage bounds | **High** | Recovered 1/128-pixel world units and ASV0 impulses/accelerations are verified by retail jump 35 (~178.6 px apex), floor landing interpolation, pushbox separation, and wall clamp tests |
| Hit detection, guard, damage, meter, and Heat state | **Medium** | Retail 5A hit/guard, posture reactions, combo scaling, guard gauge/quality, guard break, meter gain, and 600-tick Heat activation tests pass; exact x87 damage expression, some ATGD/ATKK attribute bits, and effect-table semantics remain inferred |
| Round state machine and match flow | **High** | Intro/fighting/KO/round-end/match-end phases, KO, timeout winner/draw, double-KO draw, best-of-N wins, per-round reset, and meter carry-over are covered by deterministic tests |
| Collision/hitbox debug overlay | **High** | Overlay exposes stage/pushbox/hurtbox/hitbox rectangles, attack metadata, status markers, and Canvas 2D drawing verified with a mock context |
| Retail game content, menu, and story parsers | **High** | Live INI/menu/options/training/key-config files, 40 charaselect entries, 38 story tables (221 tables / 1,993 rows), 343 scripts (14,518 commands / 4,031 dialogue blocks), win quotes, command lists, and staff roll parse; malformed-input tests pass |
| Complete roster and stage registry | **High** | 32/32 selectable fighters decode CG sprites, compile 32,000 HA6 animations, and run deterministic simulations; 6 boss variants plus G_AKIHA resolve shared assets; G_CHAOS is explicitly reserved/missing; 55 stages and 52 select previews resolve |
| Option definitions, labels, and persistent settings | **High** | Labels recovered from decompiled option construction plus PE strings; 16 options validate/cycle/round-trip with key config 4x24, corrupt-state recovery, and reset/export/import tests. Exact dynamic resolution enumeration/defaults remain Medium |
| Deterministic transitions and story effects | **High** | Tick-by-tick fade/flash/story EF/screen transition tests verify alpha curves, coverage phases, completion, and invalid input rejection |
| Audio bus mixing and crossfades | **High** | Fake Web Audio context verifies master+BGM/SE/voice/UI gain graph, option volume conversion, BGM crossfade, loop bounds, ducking ramps, stop lifecycle, and snapshots; native browser output remains a smoke item |
| Rankings, replay slots, and persistence | **High** | Arcade score, top-record ordering, 16-slot replay save/load with hash validation, delete/next-slot, export/import, and corruption recovery are tested with real serialized replays |
| Story interpreter and arcade flow | **High** | All 343 retail scripts step deterministically to completion; arc01 timing/faces/BGM/SE/history and ending XR/EF/XH/BP paths pass; arcade route completes nine battles, story scripts, ending, credits, and ranking persistence |
| Pure game shell modes and menu flows | **High** | Title→menus→character/stage select→battle→result→rematch/save/return, options/key config persistence, training settings/KO reset/pause, replay playback/pause return, and full arcade completion are covered in Node |
| Browser game shell and extracted UI rendering | **Medium** | `game/` builds statically and serves from the range server with extracted title/select/options/result/story/battle assets and keyboard/gamepad/pointer wiring; headless Edge smoke captured title, menus, character/stage select, options, training, story, battle, and pause with zero runtime exceptions; full interactive battle→result and native Web Audio smoke remain pending |
| Secondary story opcode visual semantics | **Medium** | AF/FG/FW/WS/WT/YS/GW/XH are parsed, recorded, and stepped deterministically, but their original renderer-specific pixel behavior is not fully reconstructed |
| Periodic attack retargeting and replay flow | **High** | Attack-key reset now clears hit targets between repeated attacks; repeated 5A regression reaches match end, and saved replays replay through shell/pause/selection tests |
| Offline bundle schema, deterministic packing, and external file index | **High** | Synthetic tests verify deterministic content-versioned bundle IDs across input order, contiguous offsets, chunk/file SHA-256 descriptors, traversal/overlap/schema rejection, external file-index loading, and exact copied bytes; the starter builder chunks 422,593,163 bytes into 51 8 MiB files |
| No-network offline source and exact HTTP range emulation | **High** | `OfflineSource` tests assert byte-exact 200 and 206 responses across chunk boundaries, open-ended/suffix ranges, 400/404/416 errors, zero global network calls, chunk size/hash/missing errors, external indexes, and a real retail one-character/one-stage load through `AssetLoader` |
| Resumable offline installer, storage ladder, repair, and backups | **High** | Tests cover bounded complete-chunk downloads with no Range headers, SHA-256 verification before commit, interruption/resume without refetching verified chunks, hash mismatch and `QuotaExceededError`, missing/corrupt inspection with targeted repair, atomic write cleanup, OPFS/folder/IndexedDB/Cache/session selection, progress metadata, and folder/file export-import; coded runtime assertions validate manifests, chunk counts/hashes, pending/complete totals, inspection partitions, and active bundle ids |
| Production release builder and Cloudflare bulk deployment | **High** | Builder tests verify deterministic manifests/chunks, 8 MiB cap, generated icons, service-worker placeholder injection, explicit `/releases/` cache bypass, CSP/immutable `_headers`, and assets-only Wrangler config resolved to its own folder; fake-API deployment tests verify complete server buckets upload sequentially to `/workers/assets/upload?base64=true` using the session upload JWT, expect `202` empty responses for non-final buckets and the `201` completion JWT on the final bucket, never use the single-file endpoint, exclude `_headers`/`wrangler.jsonc` from the uploaded manifest, resolve Wrangler OAuth/account cache credentials as a fallback, pass `_headers` metadata with no bindings, enable the Worker `workers.dev` route via `POST /accounts/{account_id}/workers/scripts/{script_name}/subdomain` with `{ "enabled": true }` after resolving the account subdomain, and fail with `workers-dev-enable-failed` diagnostics plus the manual dashboard path when route enablement is rejected; dry-run preflight validates the actual starter release |
| PWA app shell and offline game launch | **Medium** | Static PWA files, service-worker cache list, offline bundle launch wiring, structured diagnostics/assertions, and failure snapshots pass Node/HTTP/preflight tests; live Chromium/ChromeOS install, airplane-mode reload, and native Web Audio smoke remain pending because the local headless Edge GPU process crashes before page load |

## Full Analysis Confidence

The full analysis catalogs use the same Verified/High/Medium/Low policy, with
domain-specific evidence rules:

| Analysis surface | Confidence meaning |
|---|---|
| Function atlas (`catalog/functions_labeled.json`) | **Verified**: direct observed runtime/metadata evidence (2: rolling-XOR core and PE entry point). **High**: named symbol, curated role, strong source/string match, or machine-confirmed structural block (1,722, including 55 thunk stubs, 1,054 SEH unwind/finally cleanup blocks, 48 catch-all handlers, and 2 switch-case blocks). **Medium**: curated inference or one-hop directed call-graph relation (467). **Low**: explicitly unverified address-range or observer-string inference only (3,257). Low rows are explicitly listed in `catalog/function_atlas/low_confidence_register.md`. |
| Positions (`catalog/positions.json`) | **Verified**: literal `System/_App.ini` dimensions, exact browser source line/locator, or decompiled draw-call constants. **High**: direct browser code literals or recovered transform formulas (for example `SCENE_SCALE = 800 / 640 = 1.25`). **Medium**: CSS-derived viewport/layout or screenshot metadata where Windows chrome makes raw sizes vary. |
| UI markers (`catalog/ui_markers.json`) | **Verified**: archive path, SHA-256, size, image dimensions, converted PNG, and manifest membership. **High**: exact marker family mapped by path/name rule and direct browser/decompilation references. **Medium**: role/screen inference from folder and family conventions when reference scope is `none` (1,749 browser-none / 2,194 binary-none). Reference scope is explicitly recorded rather than claiming visual identity. |
| Voice/audio (`catalog/voices.json` and components) | **Verified/High**: manifest presence, path resolution, SeList/story/win-quote line references, WAV/Ogg parsed durations, BGM section mapping, and archive provenance. **Medium**: cue-category inference from Japanese/English SeList notes and character/bank ownership inferred from filenames/notes. Unresolved stems and placeholders are listed explicitly instead of being guessed. |
| MCP evidence (`catalog/evidence/`) | **Verified captured output**: tool metadata, function/import/segment/string counts, decompilation hashes/excerpts, the repaired-Ghidra layout/call/thunk tables, and the `004db690` catalog/live difference. The live Ghidra project's false `_free` no-return truncation on 7 sampled functions is recorded rather than hidden; zword's function index is **partial** (2,232 candidates, 553,710 unexplored executable bytes) and is never treated as an absence proof. |

### Unresolved Reference Register

- 1 active SeList cue has no asset: `b_ryougi` cue 243, `ryougi_SE_AD2`,
  `data/b_ryougi_SeList.txt` line 157 (`ＡＤのシュバシュバ`).
- 4 story SE stems have no matching WAV: `Boss_E2AA50`, `Boss_E2AA51`
  (`shiki_boss_end.txt`), `Boss_S2AA081_082`, `Boss_S2AA150`
  (`shiki_boss_rash08.txt`), all in the Japanese `0007` boss scripts.
- 4 win-quote rows use placeholder tokens: `dammy.adx` (akaakiha, len JA, len
  EN) and `null.adx` (roa); no genuine `.adx` win asset is missing.
- 1 BGM OGG is unreferenced: `Bgm/bgmme55.ogg`; `BGM_055` is commented out and
  actively overridden to `bgmme56.ogg`.
- `004db690` is present in the repaired 5,448-function export/catalog (83 bytes,
  `0x4db690-0x4db6e2`, called by `004dc050`) but not currently enumerated by the
  live 5,447-function Ghidra project.
- zword's function index is partial; independent PE/import/string and
  assume-entry decompilation paths are used only as corroboration.
- 611 audio files are unreferenced by active mappings/scripts (382 battle_se,
  55 story_se, 173 windemo_se, 1 bgm) and remain in the inventory unless a
  future mapping proves them live.

## Key Function Confidence

`TRACEABILITY.csv` currently contains 123 rows: 15 format claims, 39 runtime
claims, and 69 legacy port-linked key functions. The full atlas additionally
labels all 5,448 functions with 204 curated roles and 47 subsystem tables, so
`key_functions.json` is a port-traceability subset rather than the complete
function inventory. Across all 123 traceability rows the distribution is
**6 Verified / 84 High / 33 Medium**; the 69 legacy key-function rows alone are
**1 Verified / 46 High / 22 Medium / 0 Low**.

Medium rows are mostly call-graph roles or file-open wrappers whose purpose is
clear from decompilation and callers but not individually runtime-tested. The
bgmake control-block meaning is Medium because the section boundaries are
verified while field-level semantics inside the control block remain inferred.

## Known Gaps

- **HA6/PAT instruction semantics:** structural opcode boundaries, widths, and
  nesting are High confidence, and Phase 4 maps AF durations/transitions, AS
  pool/motion, AT damage/reaction/hitstop fields, and HR hit/hurt templates.
  PDS2 words beyond `field[0]`, EF/PAT PRST visual fields, some `ATGD`/`ATKK`
  attribute bits, and live-game comparison still need runtime validation.
- **Independent CG fidelity:** derived CG/background PNGs were regenerated after
  the BGRA, planar-mode, and shared-tile fixes, but complete sprite pixels are
  still not compared against a live game capture.
- **Fight simulation live fidelity:** core movement, collision, hit detection,
  guard/damage/meter/heat, rounds, input buffers, and replay are reconstructed
  and tested, but exact x87 damage scaling, `ATGD`/`ATKK` attribute bits,
  AST0 orbital curves, EF visual/audio execution, projectile/effect physics,
  per-character command files, and live-game frame-data comparison remain
  Medium confidence.
- **bgmake control block:** section extraction is known; internal field meanings
  need further decompilation/runtime validation.
- **BMP Cutter3 mode 5:** supported through the mode 4 planar/global-palette
  path, but it has zero occurrences across all 72 retail `.cg` files and is
  therefore not retail-validated.
- **DXT2/DXT4 premultiplied alpha:** the converter does not un-premultiply;
  rendering behavior needs comparison against the original game.
- **Archive precedence:** the order `0008, 0003, 0005, 0002, 0007, 0000, 0004,
  0006, 0001` is Medium confidence until re-verified dynamically in the game.
- **Runtime visual semantics:** HA6 `AF*` fields, PAT `PRST` fields, CG palette
  rows, and automatic bgmake layer placement are structurally mapped and
  exercised, but full visual comparison against live gameplay remains pending.
- **Browser integration:** the worker-backed loader, range server, and viewer
  APIs are tested in Node and over HTTP, but the full ChromeOS/Chromium canvas
  and Web Audio path still needs a live browser smoke test.
- **Phase 5 browser shell:** title/menu/select/options/result/story/battle
  screens and extracted UI rendering are implemented in `game/`, and all pure
  shell/story/arcade/options/replay flows pass Node tests, but the complete
  browser canvas + Web Audio path still needs live Chromium/ChromeOS smoke
  testing and visual comparison. Exact secondary story command visuals,
  dynamic resolution enumeration, and original pixel-perfect menu placement
  remain Medium confidence.
- **Roster edge slots:** `G_CHAOS` is retained as reserved/unavailable because
  the extraction contains no playable `cg/pal/HA6/pat`; `G_AKIHA` and boss
  variants reuse base CG packs via `.txt`/palette evidence. `boss_rash_table`
  contains an Osiris slot 82 absent from `charaselect.txt`/manifest and is
  skipped rather than fabricated.
- **Offline delivery live smoke:** the download-once Workers Static Assets
  architecture (8 MiB complete chunks, OPFS/folder/IndexedDB/Cache fallback,
  service worker app shell, no-network `FetchLike`, bulk Cloudflare bucket
  preflight/deploy, manual backup import/export) is implemented and covered by
  Node/HTTP tests. Live Chromium/ChromeOS install, airplane-mode reload, and
  native Web Audio verification remain pending because this environment's
  headless Edge GPU process crashes before page load; inspect `chrome://gpu`
  and DevTools Network on a real Chromebook/Chromium target before claiming
  live browser acceptance.

Do not upgrade a row without adding evidence to `TRACEABILITY.csv` and a
corresponding test or documented runtime observation.
