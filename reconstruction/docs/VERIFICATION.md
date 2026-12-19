# Verification Report

## Commands

```powershell
npm --prefix reconstruction test
npm --prefix reconstruction run verify
```

Both commands rebuild `reconstruction/dist/` from `reconstruction/src/` before
running. No npm packages are installed or downloaded.

## Unit and Differential Tests

Latest run: **135 tests, 135 pass, 0 fail** (108 existing tests plus 27
analysis-integrity tests).

| Test file | Tests | Coverage |
|---|---:|---|
| `tests/binary.test.mjs` | 4 | Bounds checks, reader offsets, endian reads, path normalization, rolling key period |
| `tests/encoding.test.mjs` | 3 | CP932 overrides, all 305 LST files, all 1,228 text conversions |
| `tests/filepac.test.mjs` | 7 | All headers and entries; payload samples; duplicate suffixes; payload bounds; range-loading guide |
| `tests/scripts.test.mjs` | 10 | 161-opcode schema; all 309 HA6 files (309,000 PSTR, 241,329 state blocks, 133 observed opcodes) with zero width/validation issues; false-split regression; duplicate-id resolution; synthetic PTIT/PDST/PRPA; all 19 PAT files; deterministic stepping; malformed input rejection |
| `tests/images.test.mjs` | 9 | All 6 DDS variants, 3 BMP depths, PAL, shifted masks, core BMP, synthetic DXT1/DXT5/BMP/PAL |
| `tests/cg.test.mjs` | 7 | Synthetic modes 0-5, BGRA order, planar/source-palette tiles, missing tiles, scaling, and real packs |
| `tests/bgmake.test.mjs` | 3 | All 56 `.dat` sections/strings, embedded CG pixel digest, invalid input rejection |
| `tests/png.test.mjs` | 7 | CRC32, RGBA round-trip, chunk/PLTE/IDAT rules, corrupt streams, encoder validation, retail samples |
| `tests/runtime.test.mjs` | 9 | Palette rows/remaps/CG overrides; atlas packing/cropping/flipping; BgList + layer composition; HA6/PAT runtime extraction and frame stepping; BGM/SE parsing, timelines, WAV decoding, and playback scheduling; Range FilePac loading and provenance; explicit error cases; worker protocol; manifest loader resolution |
| `tests/fight.test.mjs` | 19 | Live `_Type.txt`/`vector.txt` values; 60 Hz clock, input buffer, motion matching, replay hash/serialization/playback; full-corpus HA6 compile (309 files, 309,000 animations, 241,329 states, 103,611 HR templates, 300,461 resolved copies); retail 5A frame data/hit/guard/combo/posture/guard-break/heat/round tests; replay determinism; debug overlay drawing; synthetic character edge cases |
| `tests/game-shell.test.mjs` | 15 | Live INI/key-config/menu/option/training parsers; 40-slot character registry with 32 selectable acceptance simulations and boss/giant shared assets; 55-stage registry; options/key persistence and corrupt recovery; deterministic transitions; audio mixer buses/crossfade/ducking; ranking/replay-slot storage; all 38 story tables and 343 scripts (misparse/unknown-offset tests); StoryPlayer full-corpus stepping and asset lookup; 9-battle arcade/ending/credits/ranking; complete versus flow/result/win quote/replay save; training/pause/KO-reset; replay playback; repeated 5A hit-target regression |
| `tests/offline.test.mjs` | 15 | Deterministic content-versioned bundle packing, traversal/overlap/schema rejection, external file indexes, exact no-network 200/206/Content-Range responses, a real retail one-character/one-stage load through `AssetLoader`, bounded chunk installs, interruption/resume without refetch, SHA-256 mismatch and quota errors, missing/corrupt inspection and targeted repair, OPFS-style atomic writes and cleanup, storage fallback ladder, folder/file backup round-trips, diagnostic assertions/records, Wrangler OAuth credential resolution, deterministic release build/preflight, and bulk-bucket Cloudflare deployment with session-JWT uploads (`202`/`201`), config exclusions, and no single-file endpoint |
| `tests/atlas.test.mjs` | 27 | Complete 5,448-function atlas coverage and non-empty split files; curated/direct-match/confidence/label-kind reconciliation; catalog-only `004db690`; repaired 12,227-edge call graph (19,730 call expressions, 8 self-recursive, 0 unresolved), named/duplicate `_free`/tail-call edges, 55 thunk stubs, false no-return truncation regressions, 324 position records with source lines/locators/geometry and key HUD/menu/grid/story/native anchors; 2,392 UI markers with 2,376 manifest + 16 loose paths, unique ids, dimensions/provenance, 23 screens, 31 group tables and key family counts; 6,795-file audio inventory matching the manifest exactly; 6,641 voice assets; 45 SeList banks (4,421/4,422 resolved, one documented miss); 3,957/3,961 story refs; 1,638 win-quote rows (1,581 `.adx`, 4 placeholders); 78 BGM sections / 73 unique tracks / `bgmme55` override; unreferenced ledger; captured GhidraMCP and zword MCP evidence including live Ghidra regression and zword's partial 2,232-function index |

## Full Decompilation Analysis Verification

The analysis catalogs are rebuilt without network access and validated by
`tests/atlas.test.mjs` against the generated artifacts:

| Analysis surface | Verified counts and invariants | Failures |
|---|---|---:|
| Function atlas | 5,448 / 5,448 unique rows matching `functions.json`; all 5,448 split files exist and are non-empty; 204 curated roles (>=178); 323 curated/content-rule matches; confidence 2 Verified / 1,722 High / 467 Medium / 3,257 Low; 7 label kinds; 236 clusters summing to 5,448 (top-50 stored in summary); 47 subsystem tables; 55 thunk stubs, 1,054 SEH unwind/finally cleanup blocks, 48 catch-all blocks, 2 switch-case blocks; no false `.data` garbage symbols and no bogus `TimingAndThreading` API labels | 0 |
| Call graph | 5,448 nodes matching the catalog; 12,227 direct/thunk edges (12,198 calls + 29 thunk transfers); 19,730 call expressions; 8 self-loops; every edge endpoint resolves; 0 unresolved targets; edge counts match call expressions; named thunks, duplicate `_free` targets, and tail calls resolved from repaired-Ghidra instruction flows | 0 |
| Decompilation repair | 004011c0 19-byte body, 0040ea00 21-byte body, 004dc050 full 1,610-byte parser, 004e3d7e 10-byte entry with tail call, 0050e92d restored after clearing false `__fload_withFB` no-return; thunk split files contain machine stubs; 55 thunks / 1,054 unwind cleanup / 48 catch / 2 switch-case blocks classified structurally | 0 |
| Positions | 324 unique records across 24 screens; 265 browser / 29 native-decomp / 1 native-config / 29 screenshot records; 4 coordinate spaces; every browser locator appears in `game.js`/`game.css`; every source line in range; positive boxes; HUD, options, character grid, stage preview/list, story text/name, 640x480 native warning lines/status bars, and 1.25 scene scale verified | 0 |
| UI markers | 2,392 unique paths and 2,392 unique marker ids (slug collision fixed); 2,568 variants; 2,273 image markers with positive dimensions and converted PNGs; 119 text/config markers with no dimensions; all 2,376 in-scope manifest paths covered plus 16 loose `Information`/`System` files; 23 screens; 31 group tables; key family counts (32 csel art, 35 palettes, 230 story faces, 40 nameplates, 156 win art, 63 ranking art, 124 replay portraits, 25 640x480 KO frames, 95 command text markers, 75 challenger markers) | 0 |
| Voice/audio | 6,795 inventory rows exactly matching manifest audio paths (3,695 WAV / 3,100 OGG, 440,042,701 bytes, all durations parsed); 6,641 voice assets; 45 SeList banks and 4,422 cues (4,421 resolved to `se/battle_se`); 3,961 story refs (3,957 resolved to `se/story_se`, 4 missing stems); 1,638 win-quote rows (1,581 `.adx`, 1,577 resolved to `se/windemo_se`, 4 placeholders); 78 BGM sections -> 73 unique OGGs and 356 BP references; 611 unreferenced assets with 1 `Bgm/bgmme55.ogg` | 0 |
| MCP evidence | Ghidra live 5,447 functions / 247 imports / 7 segments / 21 decompilation + 21 caller checks / 18 string queries, with live truncation/false `_free` no-return recorded on 7 sampled key functions; zword 247 imports across 13 libraries / 12 bounded assume-entry decompilations / 18 string queries / partial index with 2,232 candidates, 1,151,375 attributed executable bytes, 553,710 unexplored bytes and 3 completeness reasons; repaired export 5,448 functions / 12,227 edges / 19,730 call expressions / 55 thunk stubs; restored `004db690` independently verified by raw instruction decode; no live network required to run tests | 0 |

Known unresolved analysis items are deliberately exposed, not suppressed:

- SeList miss: `b_ryougi` cue 243 (`ryougi_SE_AD2`, line 157,
  `data/b_ryougi_SeList.txt`).
- Four Japanese story SE stems: `Boss_E2AA50`, `Boss_E2AA51`,
  `Boss_S2AA081_082`, `Boss_S2AA150`.
- Four win-quote placeholder voice tokens: `dammy.adx` x3 and `null.adx` x1.
- One overridden/unreferenced BGM OGG: `Bgm/bgmme55.ogg` (`BGM_055` resolves
  to `bgmme56.ogg`).
- Catalog-vs-live Ghidra difference: `004db690` exists in the repaired
  5,448-function export/atlas but is not enumerated live (5,447); the live
  project also truncates 7 sampled key functions because of false `_free`
  no-return flow, recorded in `catalog/evidence/mcp_evidence_summary.json`.
- zword function index is partial, not a complete independent disassembly.

## Full-Corpus Verification

`npm --prefix reconstruction run verify` checks every generated PNG and every
extracted raw file:

| Check | Count | Bytes | Failures |
|---|---:|---:|---:|
| PNG chunk types/critical chunks/PLTE/IDAT, CRC, decompression, filters and dimensions | 47,727 | 560,402,163 | 0 |
| Raw extracted file SHA-256 vs `extracted/raw/manifest.json` | 11,420 | 2,096,599,800 | 0 |

Category breakdown from the full run:

- `native_png`: 1,004
- `dds`: 1,167
- `bmp`: 186
- `palette`: 80
- `cg_sprite`: 44,606
- `bg_cg_sprite`: 684

## Reference Fixtures

`tests/fixtures/image_reference.json` is generated by `tools/build_assets.py`
using the separately implemented Python converter in `tools/convert_assets.py`. Fixtures
store dimensions and SHA-256 of decoded RGBA buffers rather than large raw
image dumps. The implementations share format assumptions and are not an
independent game-rendering oracle.

Included fixtures:

- DDS: DXT1, DXT2, DXT3, DXT4, DXT5, and BGRA32.
- BMP: 8, 24, and 32 bpp.
- PAL: 256x64 swatch.
- CG: `csel_nechaos.cg` (15 sprites) and `kohaku_m.cg` (961 sprites, modes 0-4),
  with aggregate sprite digests and one sample per mode.
- bgmake: `0000/bg/bg03.dat` with section metadata, strings, and embedded CG
  sprite digest.

## Reproducibility Notes

- The corrected function line numbers are computed by parsing
  `// ===== NAME @ ADDRESS =====` headers in the actual C output, not by trusting
  the original exporter counter.
- CG mode 1 channel order and planar modes 4/5 were corrected from
  `FUN_004020e0`, `FUN_00403570`, `FUN_00402eb0`, and `FUN_00402970`; full
  corpus decoding and synthetic mode 0-5 tests cover the resulting decoder.
- HA6 parsing is strictly sequential from each `PSTR` id to `PEND` and through
  `_END`. Every one of the 309 files contains exactly 1,000 `PSTR` records for
  ids `0..999`; the earlier heuristic scanner's 61 files / 166 extra override
  records were false splits on tag-like bytes inside `PTT2` operands.
- PAT parsing is strictly sequential from `P_ST`/`PPST`/`PGST` records through
  their terminators and `_END`: 19 files, 20,017 top-level records, 19,654
  `PANM` patterns, 15,832 `PRST` sub-records, and 39 `PGTX` images.
- The shared opcode registry enumerates 161 engine parser opcodes (133 observed
  in retail, 28 tracked as unobserved). Every parsed instruction is checked for
  its fixed operand width and observed flag, and the full corpus produces zero
  schema or structural validation errors.
- Readable HA6/PAT exports and `.patterns.json` files were regenerated with the
  strict parser; tests compare all 19 PAT pattern JSON files (19,654 entries)
  and HA6 index counts directly against the TypeScript IR.
- `tools/export_readable.py` now writes output with `newline="\n"`, avoiding the
  Windows `\r\r\n` doubling that occurred when converting CRLF source text.
- `encoding.ts` includes explicit CP932 overrides derived by comparing Python
  `cp932` against Node's `TextDecoder('shift_jis')` across 9,800 valid one- and
  two-byte sequences (8 single-byte differences).
- Raw payload testing covers both small archives completely and representative
  large-archive entries, including entries larger than 4,096 bytes so the
  plaintext tail path is exercised.
- A separate full archive pass also matched all 11,420 decrypted entries to
  their manifest hashes; all 72 standalone CG packs and 56 bgmake files decoded.
- Derived CG/background PNGs and HA6/PAT readable exports were regenerated after
  the BGRA, planar-mode, shared-tile, and strict sequential parser fixes.
- Phase 3 runtime tests open real `0000.p` tables through a strict partial-
  response mock (no whole-archive request), verify byte offsets and SHA-256
  provenance, exercise a fake dedicated-worker protocol, resolve 39 character
  sets / 56 stages / 45 SE lists, and decode retail HA6/PAT/WAV fixtures.
- `scripts/serve.mjs` was checked over HTTP: `/reconstruction/demo/` returns 200
  and `0000.p` with `Range: bytes=0-51` returns 206 with
  `Content-Range: bytes 0-51/495755548`.
- Phase 4 fight simulation tests compile every one of the 309 HA6 files and
  resolve all 300,461 `HRNS`/`HRAS` copies against the combined HRNM/HRAT
  template list with zero unresolved indices. Retail `arc.HA6` 5A verifies
  state durations `[1,1,1,1,4,3,2,2]`, total 15 frames, a 4-frame active state,
  a single hit at frame 5 for 300 damage / 150 red damage, 7-frame hitstop,
  posture-selected reaction 0 vs 50, guard gauge `8000 -> 7950`, guard quality
  0.75, guard break, meter 300, and Heat activation at 30,000 meter.
- Phase 4 deterministic replay tests run 240 scripted ticks twice (record then
  reload/play), compare full snapshots and FNV-1a state hashes, and reject
  tampered replay hashes. Jump 35 reaches a deterministic ~178.6 px apex and
  lands cleanly; pushbox, wall clamp, KO, timeout, double KO, and match-end tests
  pass.
- Phase 5 tests parse all live `Information/*.ini` files, `System/_KeyConfig.ini`,
  and `System/_App.ini`; resolve all 40 `charaselect.txt` entries and 55
  data-backed stages; decode every selectable character CG pack, compile its
  1,000-animation HA6 scripts, and step a deterministic simulation for all 32
  selectable fighters. All 38 story tables (221 tables / 1,993 rows) and all
  343 story scripts (14,518 commands / 4,031 dialogue blocks / 39 opcodes) parse
  and step to completion. End-to-end shell tests cover title→versus→select→
  battle→result→replay save/rematch, options/key-config persistence, training
  settings/KO reset, nine-battle arcade→ending→credits→ranking, and replay
  playback/pause return. A repeated-attack regression verifies hit targets reset
  between attacks and a passive opponent can be KO'd.
- The project-root server redirects `/` to `/reconstruction/game/` and keeps the
  Phase 3 viewer at `/reconstruction/demo/`; Range handling for `.p` archives is
  unchanged.
- Headless Microsoft Edge (`--headless=new --disable-gpu`) loaded the game shell
  over the local server and captured title, main menu, versus menu, character
  select, stage select, options, training, story, battle, and pause screens with
  zero page runtime exceptions. A headless screenshot confirmed the extracted
  title/logo, csel preview, stage thumbnails, option rows, face/name/window
  rendering, battle HUD, and pause menu. Interactive full-match result and
  native Web Audio output were not exercised in this headless pass.
- Phase 6 release tests build two identical `test` releases and verify equal
  manifest bytes, chunk hashes, 8 MiB cap, `_headers`, assets-only
  `wrangler.jsonc`, generated icons, and service-worker cache exclusions. The
  generated starter release in `dist-web/` passes `deploy:cloudflare:dry-run`:
  51 chunks, 6,933 logical files, 422,593,163 bundle bytes, 111 static files
  (109 deployable assets plus `_headers`/`wrangler.jsonc` config), 2,145,432-byte
  manifest, largest file 8,388,608 bytes. Starter selection is regression-tested
  to choose `bg/bg01.dat`, which `bg/BgList.ini` references, rather than the
  unreferenced `bg00`, so an installed starter bundle resolves stage 1 offline.
- The Cloudflare deployment fake-API test verifies that server-requested buckets
  are uploaded as complete multipart `?base64=true` requests using the session
  upload JWT, non-final buckets return `202`, the final bucket returns `201` with
  the completion JWT, bucket counts are preserved, config files are excluded from the asset
  manifest, no request uses `/workers/assets/upload/<hash>`, and final
  assets-only metadata carries the completion JWT, `_headers`, and no `main`
  or bindings.

## Not Yet Verified

- **Semantic function labels:** the atlas labels every function, but only
  2 are Verified and 1,722 High (including named/structural blocks); 467
  Medium and 3,257 Low entries are curated/one-hop or explicitly unverified
  address-range/observer-string inferences and are not runtime-validated
  claims about gameplay behavior.
- **UI marker visual roles:** dimensions, hashes, archive precedence, and
  manifest coverage are verified, while screen/role classification for images
  without direct browser or decompilation references is inferred from asset
  family and folder conventions (recorded per-row in `rule_id`/reference scope).
- **Voice cue categories:** file resolution, bank ownership, line numbers,
  and durations are verified; cue-category labels inferred from Japanese/English
  SeList notes remain Medium confidence.
- **No new external web research:** this analysis pass used local
  decompilation, PE metadata, extracted assets, and live Ghidra/zword MCP
  captures because sandbox network access is restricted and no web tool is
  available; existing `docs/WEB_RESEARCH.md` findings were retained as context.

- Gameplay meaning and execution timing of HA6/PAT instructions (for example,
  PDS2 words beyond `field[0]`, AF/AS/AT effects, and PRST field semantics).
- Runtime archive precedence and file-open behavior in the original game.
- bgmake control-block field semantics beyond section boundaries.
- Complete CG pixel fidelity against a live game capture and mode 5 (no retail
  samples).
- Exact x87 damage scaling in `FUN_004772b0`, some `ATGD`/`ATKK` attribute bits,
  AST0 orbital curves, effect/projectile/EF execution, per-character command
  file move tables, and live-game frame-data/visual comparison remain.
- Full interactive browser smoke/visual comparison of the Phase 5 `game/`
  shell including battle→result/arcade completion and native Web Audio output in
  Chromium/ChromeOS; secondary story command visuals; dynamic original
  resolution enumeration; and pixel-perfect original UI placement.
- Live Chromium/ChromeOS canvas/Web Audio smoke testing for the viewer; local
  headless Edge could not start a usable GPU process in this environment.
- Live Chromium/ChromeOS PWA installation, airplane-mode reload, OPFS
  persistence/eviction behavior, native Web Audio output, and `chrome://gpu`
  acceleration diagnostics; local headless Edge crashes in the GPU process
  before page load. Node/HTTP release-serving checks and the Node installer
  suite pass.
- Exhaustive visual comparison of CG palette rows, PAT `PRST` field semantics,
  and automatic bgmake layer placement against the original game.

These are intentionally not marked Verified and are tracked in `CONFIDENCE.md`
and `TRACEABILITY.csv`.
