# Code Map

## TypeScript Modules

| Module | Public API | Decompiled anchors | Tests |
|---|---|---|---|
| `src/binary.ts` | `BinaryReader`, `toUint8Array`, `readU32LE`, `readI32LE`, `bytesEqual`, `indexOfBytes` | `FUN_004db690` memory stream helper | `tests/binary.test.mjs` |
| `src/encoding.ts` | `decodeCp932`, `decodeCp932Strict`, `decodeAscii`, `decodeCStringCp932`, `encodeAscii` | FilePac/HA6/PAT name decoding | `tests/encoding.test.mjs`, `tests/scripts.test.mjs` |
| `src/text.ts` | `isTextBlob`, `findAsciiStrings`, `decodeTextFile` | `FUN_0041f880`, `FUN_004b4a80` data loading context | `tests/encoding.test.mjs`, `tests/bgmake.test.mjs` |
| `src/filepac.ts` | `RollingXorCipher`, `keyPeriod`, `parseFilePac`, `FilePacArchive`, `normalizeArchivePath` | `FUN_004dc050`, `FUN_004db5e0`, `FUN_004db530`, `FUN_004dbdf0`, `FUN_004db7f0` | `tests/filepac.test.mjs` |
| `src/dds.ts` | `parseDdsHeader`, `decodeDds` | DDS loading path in `MBAA.exe` | `tests/images.test.mjs` |
| `src/bmp.ts` | `parseBmpHeader`, `decodeBmp` | BMP asset loading path | `tests/images.test.mjs` |
| `src/pal.ts` | `parsePal`, `decodePal` | Palette loader used with CG sprites | `tests/images.test.mjs` |
| `src/bmp-cutter3.ts` | `CgReader`, `decodeCg` | `FUN_00402970`, `FUN_00402840`, `FUN_004020e0`, `FUN_00403570`, `FUN_00402eb0`, `FUN_00401fa0`, `FUN_00402db0` | `tests/cg.test.mjs` |
| `src/bgmake.ts` | `isBgmake`, `parseBgmake`, `decodeBgmakeCg` | `FUN_004b69b0`, `FUN_004b6b50`, `FUN_004b6bf0` | `tests/bgmake.test.mjs` |
| `src/lst.ts` | `parseLst` | Story/name list loading | `tests/encoding.test.mjs` |
| `src/script-ir.ts` | `SCRIPT_OPCODE_SCHEMAS`, `HA6_OPCODE_SCHEMAS`, `PAT_OPCODE_SCHEMAS`, `OBSERVED_SCRIPT_OPCODES`, `UNOBSERVED_SCRIPT_OPCODES`, `RETAIL_SCRIPT_TAGS`, `getOpcodeSchema`, `flattenInstructions`, `ScriptStepper`, `collectOpcodeCoverage` | 161-opcode schema and typed IR shared by HA6/PAT; deterministic traversal/stepping | `tests/scripts.test.mjs` |
| `src/ha6.ts` | `parseHa6`, `extractHa6Names`, `resolveHa6Records`, `validateHa6`, `flattenHa6Instructions`, `createHa6Stepper` | `FUN_0040abd0`, `FUN_0040a720`, `FUN_004096f0`, `FUN_00408420`, `FUN_00408570`, `FUN_004086d0`, `FUN_004087a0`, `FUN_00408ba0`, `FUN_00409130`; strict sequential opcode IR through `_END` | `tests/scripts.test.mjs` |
| `src/pat.ts` | `parsePat`, `resolvePatRecords`, `validatePat`, `flattenPatInstructions`, `createPatStepper` | `FUN_00404a40`, `FUN_00404940`, `FUN_00403de0`, `FUN_00404220`, `FUN_00404580`, `FUN_00403a70`, `FUN_00403ce0`; strict sequential P_ST/PPST/PGST IR | `tests/scripts.test.mjs` |
| `src/png.ts` | `crc32`, `validatePng`, `validatePngData`, `buildPngScanlines`, `encodePngRgba`, `encodePngRgbaAsync` | PNG CRC, chunk type/order, PLTE/IDAT, and scanline validation; RGBA export | `tests/png.test.mjs`, `scripts/verify.mjs` |
| `src/atlas.ts` | `packAtlas`, `cropRgba`, `flipRgba`, `drawAtlasCmd`, `validateRgbaImage` | Deterministic RGBA atlas assembly, sprite crops, flips, pivots, and draw commands | `tests/runtime.test.mjs` |
| `src/stage.ts` | `parseBgList`, `fitImageToCanvas`, `buildStageLayerLayouts`, `composeStageLayers` | `BgList.ini` registry, stage layer fitting, alpha/additive background composition | `tests/runtime.test.mjs` |
| `src/animation.ts` | `extractHa6Animations`, `CharacterAnimationPlayer`, `extractPatRuntime`, `resolvePatPatternLayers`, `createAnimationDrawList`, `resolveCgFrameDraw` | HA6 AFGP/AFOF/EFST extraction, PAT PPST/PGST/P_ST runtime resolution, deterministic animation stepping | `tests/runtime.test.mjs` |
| `src/audio.ts` | `parseBgmList`, `parseSeList`, `buildBgmTimeline`, `AudioTimeline`, `parseWavHeader`, `decodeWavToFloat32`, `AudioEngine`, `AudioPlayback` | BGM loop/SE cue markers, WAV PCM decoding, Web Audio playback/loop scheduling | `tests/runtime.test.mjs` |
| `src/decode-protocol.ts` | `decodeAssetBytes`, `executeDecodeRequest`, `makeDecodeResponse` | Worker request/response protocol and synchronous decode dispatch | `tests/runtime.test.mjs` |
| `src/asset-source.ts` | `AssetSource`, `AssetManifestIndex`, `RemoteFilePac`, `openRemoteFilePac`, `AssetSourceError` | Range FilePac loading, pre-extracted paths, SHA-256/size checks, byte provenance | `tests/runtime.test.mjs` |
| `src/asset-loader.ts` | `AssetLoader` | Manifest resolution for characters, stages, BGM/SE lists, scripts, images, and text | `tests/runtime.test.mjs` |
| `src/fight-config.ts` | `parseFightConfig`, `parseTypeConfig`, `parseVectorConfig`, `parseIniSections`, `getMoonStyle`, `describeFightConfig`, `selectHitReactionId`, `resolveHitReaction`, `selectReactionEntry`, `resolveHitstopFrames`, `canAttackPosture` | `FUN_004496c0`, `FUN_0044acb0`, `FUN_0044a680`, `FUN_0044a800`, `FUN_0044adf0`, `FUN_0044ae50`; live `_type.txt` and `vector.txt` runtime configuration | `tests/fight.test.mjs` |
| `src/fight-input.ts` | `FixedStepClock`, `InputBuffer`, `directionFromAxes`, `directionVector`, `makeInput`, `matchCommand`, `resolveMoveInput`, `ReplayRecorder`, `ReplayPlayer`, `hashReplayData`, `serializeReplay`, `deserializeReplay`, `ARC_DEFAULT_MOVE_MAP` | 60 Hz input buffering, motion/command matching, deterministic replay recording/playback | `tests/fight.test.mjs` |
| `src/fight-script.ts` | `compileHa6Character`, `ScriptVm`, `scaledRect`, `frameDataSummary`, `getCompiledAnimation` | `FUN_00409130`, `FUN_004096f0`, `FUN_00408ba0`, `FUN_004087a0`, `FUN_00461150`, `FUN_00461cf0`; AF durations/transitions, AS pool sharing, AT attack fields, resolved HR hit/hurt templates | `tests/fight.test.mjs` |
| `src/fight-simulation.ts` | `FightSimulation`, `FighterSim`, `createFightSimulation`, `createCharacterFromAnimationSet`, `DEFAULT_FIGHT_RULES`, `DEFAULT_STAGE_BOUNDS` | `FUN_004620b0`, `FUN_00462010`, `FUN_00419630`, `FUN_0046e420`, `FUN_0046f530`, `FUN_00470fc0`, `FUN_00470650`, `FUN_004772b0`, `FUN_00467360`, `FUN_004675a0`, `FUN_00467700`, `FUN_00468290`, `FUN_00476ce0`, `FUN_00472740`; physics, collision, hits/guards/damage/meter/heat, rounds, snapshots/state hash | `tests/fight.test.mjs` |
| `src/fight-debug.ts` | `buildFightDebugOverlay`, `drawFightDebugOverlay`, `mapWorldToCanvas` | Collision/hitbox stage/pushbox/hurtbox/hitbox overlay and Canvas 2D renderer | `tests/fight.test.mjs` |
| `src/game-content.ts` | `parseIniText`, `buildGameMenus`, `parseCharacterSelect`, `buildCharacterRegistry`, `buildStageRegistry`, `parseWinQuotes`, `selectWinQuote`, `parseCommandList`, `parseStaffRoll`, `parseTrainingInfo`, `parseKeyConfig`, `formatKeyConfig`, `buildStoryAssetIndex`, archive-preference helpers | `FUN_0042a350` menu rows; `FUN_00483570` win quotes; `FUN_004a0500`/`FUN_004a0720` key config; `FUN_004c6c00`/`FUN_004c6b00`/`FUN_004c69f0` story script names | `tests/game-shell.test.mjs` |
| `src/game-options.ts` | `OPTION_DEFINITIONS`, `createDefaultOptions`, `validateOptions`, `cycleOptionValue`, `optionsRoundSeconds`, `OptionsStore`, `getResolution`, volume conversion | `FUN_0042ffa0` option construction; `FUN_00431a10` runtime mapping; `FUN_00431f70` screen mode; `FUN_00432080` volume/application | `tests/game-shell.test.mjs` |
| `src/game-transitions.ts` | `TransitionController`, fade/story-effect/screen-transition states and snapshots | Deterministic fade/transition state machine | `tests/game-shell.test.mjs` |
| `src/audio-mixer.ts` | `GameAudioMixer` with master/BGM/SE/voice/UI buses, crossfade, ducking, loops, option volumes | Web Audio gain graph | `tests/game-shell.test.mjs` |
| `src/game-records.ts` | `GameRecordsStore`, `calculateArcadeScore`, ranking list, verified replay slots, export/import | Phase 4 replay serializer; local storage adapter | `tests/game-shell.test.mjs` |
| `src/story.ts` | `parseStoryTable`, `parseStoryScript`, `StoryPlayer`, `ArcadeSession`, arcade script/win-quote candidate helpers, `STORY_OPCODES` | `FUN_004c48f0` story interpreter; `FUN_0048c0b0` fight table; `FUN_004c6c00`/`004c6b00`/`004c69f0` route scripts | `tests/game-shell.test.mjs` |
| `src/game-shell.ts` | `GameShell` title/menu/select/options/keyconfig/training/pause/result/ranking/replay/story/battle/arcade/credits state machine and `DEFAULT_TRAINING_SETTINGS` | Integrates Phase 4 fight simulation/replay, story player, options, mixer, transitions, records | `tests/game-shell.test.mjs` |
| `game/game.js`, `game/index.html`, `game/game.css` | Browser Canvas 2D shell, extracted UI/asset renderer, keyboard/gamepad/pointer input, fixed-step loop, story/arcade media sync, audio startup | Browser app served by `scripts/serve.mjs` at `/reconstruction/game/` | verified statically; live browser smoke pending |
| `src/decode-worker.ts` | Dedicated worker bootstrap | Registers the worker message handler in a DedicatedWorkerGlobalScope | exercised through `decode-protocol.ts` tests |

`src/index.ts` re-exports all modules except the dedicated-worker bootstrap.
`scripts/build.mjs` strips TypeScript
types and writes the equivalent ES modules to `dist/`.

## Decompilation Catalog

- `catalog/functions.csv` / `functions.json`: 5,448 rows with address, Ghidra
  name, actual decompiled signature, start/end line, body size, status, call
  count, `unaff_` count, `goto` count, `undefined` count, split-file path,
  exact body ranges, thunk metadata, and no-return flag.
- `catalog/functions/<address>_<name>.c`: one file per function with source line
  provenance. Normal functions contain the repaired Ghidra pseudocode; the 55
  control-transfer thunks contain authoritative machine-code stubs and target
  annotations instead of duplicated target bodies.
- `catalog/call_graph.json`: 5,448 nodes, **12,227 direct/thunk edges**
  (12,198 calls + 29 thunk transfers), **19,730 call expressions**, **8
  self-recursive functions**, and **0 unresolved targets**. The graph is
  captured from repaired-Ghidra instruction flows (including named targets,
  duplicate per-call `_free` resolution, and tail calls) in
  `catalog/evidence/ghidra_direct_calls.tsv`.
- `catalog/call_graph_edges.csv`: flat edge list for spreadsheet/graph tools.
- `catalog/key_functions.json`: legacy set of 69 port-linked curated functions
  with role, confidence, evidence, port file, and test file.
- `catalog/functions_labeled.json` / `.csv`: complete **5,448-row** semantic
  function atlas with label, semantic name, subsystem, cluster id, label kind,
  classification method, confidence, evidence, callers/callees, strings, API
  calls, data symbols, decompiled line spans, and split-file links.
- `catalog/function_atlas/`: atlas `README.md`, `curated_crosswalk.md`,
  `hotspots.md`, `low_confidence_register.md`, mirrored JSON/CSV, and 47
  per-subsystem markdown tables totaling every function.

Important corrected line anchors:

| Function | Line | Role |
|---|---:|---|
| `FUN_00402840` | 1,555 | BMP Cutter3 slot/frame scanner |
| `FUN_004020e0` | 1,209 | BMP Cutter3 texture upload, no-pixel tile reuse, and planar mode 4/5 handling |
| `FUN_00403570` | 2,260 | Cutter3 palette, solid-color, and planar-to-ARGB conversion |
| `FUN_00402eb0` | 1,931 | P8/A8P8/A8R8G8B8 surface conversion and byte order |
| `FUN_00406750` | 5,005 | Cutter3 source-tile atlas coordinate resolution |
| `FUN_004bf9f0` | 159,760 | D3D format to bits-per-pixel mapping |
| `FUN_00402970` | 1,648 | BMP Cutter3 loader/decoder |
| `FUN_00404940` | 3,408 | PAT file opener/check |
| `FUN_00404a40` | 3,526 | PAT top-level record loop |
| `FUN_00403de0` | 2,775 | PAT P_ST/PANM/PRST parser |
| `FUN_00404220` | 2,976 | PAT PPST parser |
| `FUN_00404580` | 3,117 | PAT PGST parser |
| `FUN_0040abd0` | 8,415 | HA6 header and PSTR record loop |
| `FUN_0040a720` | 8,203 | HA6 PSTR-level opcode parser |
| `FUN_004096f0` | 7,547 | HA6 state block parser |
| `FUN_004087a0` | 6,792 | HA6 AT block parser (30 opcodes) |
| `FUN_00408ba0` | 6,995 | HA6 AS block parser (25 opcodes) |
| `FUN_00409130` | 7,281 | HA6 AF block parser (39 opcodes) |
| `FUN_004496c0` | 65,013 | Live `_Type.txt` System and moon-style configuration parser |
| `FUN_0044a800` | 66,048 | `vector.txt` hit reaction and sub-entry parser |
| `FUN_0044adf0` | 66,282 | Hitstop table reader |
| `FUN_0044ae50` | 66,318 | Screen-edge rebound reader |
| `FUN_00461150` | 84,002 | HA6 state-block duration and transition engine |
| `FUN_00461cf0` | 84,622 | State-entry AS motion and pending knockback application |
| `FUN_004620b0` | 84,801 | Fixed-point physics integration, landing, and bounds |
| `FUN_0046b3c0` | 92,231 | Pushbox overlap check against HRNM slot 9 |
| `FUN_0046f530` | 95,149 | HRAT hitbox vs HRNM hurtbox detection |
| `FUN_00470fc0` | 96,605 | Hit resolution: damage, red life, guard, meter, hitstop, reactions, KO |
| `FUN_00467360` | 89,238 | Guard gauge recovery and stop timer |
| `FUN_00476ce0` | 100,815 | Magic Circuit meter gain and Heat activation |
| `FUN_004b69b0` | 152,366 | bgmake section splitter |
| `FUN_004b6b50` | 152,452 | bgmake expansion/setup |
| `FUN_004db530` | 184,757 | FilePac table-string decrypt |
| `FUN_004db5e0` | 184,816 | Rolling XOR core |
| `FUN_004dc050` | 185,537 | FilePac full parser |
| `FUN_0042a350` | 37,964 | Main/versus menu rows and GameMenuInfo loading |
| `FUN_0042ffa0` | 43,081 | Option menu choices, labels, defaults, and actions |
| `FUN_00431a10` | 44,559 | Option-menu selections to runtime settings |
| `FUN_00431f70` | 44,826 | Screen mode and resolution application |
| `FUN_00432080` | 44,888 | Option menu tick and volume/screen application |
| `FUN_00483570` | 109,822 | Victory quote file loader and parser |
| `FUN_0048c0b0` | 115,802 | Arcade fight-table overview row builder |
| `FUN_004a0500` | 135,839 | `_KeyConfig.ini` loader |
| `FUN_004a0720` | 136,029 | `_KeyConfig.ini` writer |
| `FUN_004c48f0` | 163,652 | Story script command interpreter |
| `FUN_004c69f0` | 164,911 | Stage story script loader |
| `FUN_004c6b00` | 164,968 | Ending story script loader |
| `FUN_004c6c00` | 165,020 | Start story script loader |

## Full Analysis Catalogs

### Function Atlas

- **Builder:** `tools/build_function_atlas.py` composes `tools/atlas_pe.py`
  (PE headers/imports and `DAT_` string/pointer resolution),
  `tools/atlas_curated_a.py` through `tools/atlas_curated_d.py` (curated
  roles), `tools/atlas_analysis.py` (source-path/token content rules,
  one-hop directed graph evidence, honest structural labels, confidence and
  clusters), and `tools/atlas_writer.py`.
- **Coverage:** 5,448 / 5,448 functions labeled; 204 curated roles; 323
  curated/content-rule matches; 409 functions with literal/data strings;
  2,861 with imported API calls; 5,236 with internal call-graph edges; 236
  clusters; 47 subsystem tables.
- **Confidence:** Verified 2; High 1,722; Medium 467; Low 3,257. High includes
  55 thunk stubs, 1,054 SEH unwind/finally cleanup blocks, 48 catch-all handler
  blocks, and 2 switch-case blocks. Low labels are explicitly worded as
  unverified inferences.

### Positions Index

- **Builder:** `tools/build_positions_index.py` composes
  `tools/positions_browser_a.py` and `tools/positions_browser_b.py`, scanning
  `game/game.js`, `game/game.css`, `System/_App.ini`, native decompilation
  files, and `RealNativeScreenshots/` PNG headers.
- **Artifacts:** `catalog/positions.json`, `catalog/positions.csv`,
  `catalog/positions_summary.json`, and `docs/POSITIONS_INDEX.md`.
- **Coverage:** 324 records across 24 screens: 265 browser-shell entries,
  29 native-decompilation anchors, 1 native-config window record, and 29
  screenshot metadata entries. Coordinate spaces: `native-render-640x480`
  (29), `native-window-pixels` (1), `browser-800x600` (265), and
  `screenshot-pixels` (29). Every browser row carries a source line and
  locator verified against `game.js`/`game.css`; every native box carries
  decompilation or `_App.ini` provenance.

### UI Marker Index

- **Builder:** `tools/build_ui_markers.py` with `tools/ui_marker_rules.py`,
  joining archive precedence (`0008.p`, `0003.p`, `0005.p`, `0002.p`,
  `0007.p`, `0000.p`, `0004.p`, `0006.p`, `0001.p`), `asset_manifest.json`,
  browser references, and decompilation references.
- **Artifacts:** `catalog/ui_markers.json`, `catalog/ui_markers.csv`,
  `catalog/ui_markers_summary.json`, 31 per-group tables under
  `catalog/ui_markers/`, and `docs/UI_MARKERS_INDEX.md`.
- **Coverage:** 2,392 unique paths (2,568 archive variants): 2,273 image
  markers with dimensions/SHA-256/provenance and 119 text/config markers
  across 23 screens. All 2,376 manifest paths in `grp/*`, `story/st_face/*`,
  `story/st_name/*`, and `story/window/*` are represented, plus 16 loose
  `Information/*`/`System/*` files; every marker id is unique.

### Voice and Audio Index

- **Builders:** `tools/build_voice_index.py` composes
  `tools/audio_metadata.py` (WAV/Ogg duration parsing and bank ownership
  mapping), `tools/voice_parsers.py` (SeList, story `SE`, win-quote, BGM, and
  story `BP` parsers), and `tools/voice_writer.py`.
- **Artifacts:** compact top-level `catalog/voices.json` plus bounded
  component files `audio_inventory.json` (6,795), `voice_assets.json` (6,641),
  `battle_voice_cues.json` (4,422), `story_voice_references.json` (3,961),
  `win_quotes.json` (1,638), `bgm_tracks.json` (78), and
  `audio_unreferenced.json` (611); matching CSV files; and
  `docs/VOICE_AND_AUDIO_INDEX.md`.
- **Coverage:** all 6,795 manifest audio records (3,695 WAV, 3,100 OGG,
  440,042,701 bytes) with parsed durations; 45 `*_SeList.txt` banks
  (4,422 active mappings, 4,421 resolved); 448 readable story scripts scanned
  (3,961 SE refs, 3,957 resolved); 67 win-quote files (1,638 rows, 1,581
  `.adx` cues, 1,577 resolved, 4 placeholders); 78 BGM sections resolving to
  73 unique OGGs with 356 story `BP` references.

### MCP Evidence and Validation

- **Collector:** `tools/collect_mcp_evidence.py` queries live GhidraMCP
  (`http://127.0.0.1:8080/`) and loopback zword MCP via
  `tools/zword_http.py`, writing `catalog/evidence/ghidra_crosschecks.json`,
  `zword_crosschecks.json`, `mcp_evidence_summary.json`, and
  `docs/MCP_EVIDENCE.md`.
- **Captured facts:** Ghidra live 5,447 functions / 247 imports / 7 segments /
  21 decompilation checks / 21 caller checks / 18 string queries; zword 247 PE
  imports across 13 DLL libraries / 12 assume-entry decompilations / 18 string
  queries / partial 2,232-candidate function index (553,710 unexplored bytes).
  The catalog/live address difference is exactly `004db690`; the live project
  also truncates 7 sampled key functions due to false `_free` no-return flow,
  recorded in `live_decompile_issue_addresses`.
- **Analysis tests:** `tests/atlas.test.mjs` adds 27 offline tests covering
  atlas coverage/splits/confidence, call-graph endpoints, positions source
  lines/geometry, UI marker manifest coverage/dimensions, audio resolution and
  unresolved accounting, and captured MCP evidence.

## Traceability Schema

`TRACEABILITY.csv` and `TRACEABILITY.json` share these fields:

| Field | Meaning |
|---|---|
| `id` | Stable row id such as `module:filepac` or `function:004db5e0` |
| `module` | Port module or source area |
| `item_type` | `format` or `function` |
| `item` | Human-readable claim/role |
| `function` | Ghidra function name for function rows |
| `address` | 8-hex-digit address for function rows |
| `decompiled_line` | Corrected line in `MBAA.exe.decompiled.c` |
| `confidence` | Verified / High / Medium / Low |
| `evidence` | Test or decompilation basis |
| `port_file` | TypeScript implementation file |
| `tests` | Test file covering the claim |
| `status` | `implemented` or `partially-verified` |

## Asset Manifest Schema

`assets/asset_manifest.json` records for every raw entry:

- `archive`, `index`, `path`, `raw_file`, `size`, `sha256`, `extension`, `category`
- `converted_pngs`: list of `{path, name, category, width, height}`
- `readable_outputs`: generated readable text/list/script/misc files
- `bgmake`: section offsets/sizes and string count for `.dat` files
- `audio`: WAV/OGG metadata when applicable

`assets/asset_manifest.csv` is the flat equivalent for spreadsheet filtering.

## Build and Verification Scripts

| Script | Purpose |
|---|---|
| `tools/build_catalog.py` | Parse decompiled C, safely split functions (Windows-legal filenames), extract real call expressions, and build the corrected call graph and traceability |
| `tools/rebuild_call_graph.py` | Rebuild `call_graph.json` / `.csv` from actual call expressions without header/comment inflation |
| `tools/build_function_atlas.py` (+ `atlas_pe.py`, `atlas_curated_a..d.py`, `atlas_analysis.py`, `atlas_writer.py`) | Build the 5,448-function semantic atlas, curated crosswalks, hotspots, low-confidence register, and subsystem tables |
| `tools/build_positions_index.py` (+ `positions_browser_a.py`, `positions_browser_b.py`) | Build the 324-record browser/native/screenshot positions index and documentation |
| `tools/build_ui_markers.py` (+ `ui_marker_rules.py`) | Build the 2,392-path UI marker index, archive variant resolution, reference scopes, and per-group tables |
| `tools/build_voice_index.py` (+ `audio_metadata.py`, `voice_parsers.py`, `voice_writer.py`) | Build the audio inventory, voice assets, SeList/story/win-quote/BGM resolution indexes, unresolved register, and CSVs/docs |
| `tools/collect_mcp_evidence.py` | Capture live GhidraMCP and zword MCP cross-checks, reconcile catalog vs live functions, and write `docs/MCP_EVIDENCE.md` |
| `tools/build_assets.py` | Build asset manifest and golden image reference fixtures |
| `tools/build_reconstruction.py` | Run both builders and write `PROVENANCE.json` |
| `tools/convert_assets.py` | Convert DDS/BMP/PAL/CG/bgmake assets; corrected BGRA/planar CG output |
| `tools/export_readable.py` | Export text, lists, strict HA6/PAT opcode IR dumps, and bgmake indexes |
| `tools/zword_http.py` | Call the loopback zword HTTP MCP server for supplementary decompilation checks |
| `reconstruction/tests/atlas.test.mjs` | Offline analysis-integrity tests for the atlas, call graph, positions, UI markers, voice/audio indexes, and captured MCP evidence |
| `reconstruction/scripts/build.mjs` | Strip TypeScript types and emit `dist/` |
| `reconstruction/scripts/verify.mjs` | Full-corpus PNG and raw SHA-256 verifier |
| `reconstruction/scripts/serve.mjs` | Zero-dependency static server with HTTP Range support for the demo |
