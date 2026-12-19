# MBAA.exe Function Atlas

> **Public metadata copy:** The raw split Ghidra pseudocode in `../functions/`
> and raw MCP captures in `../evidence/` are not redistributed here. Links to
> those files are preserved as historical references and can be regenerated
> locally from a legally obtained binary.

Complete semantic layer over the 5,448 Ghidra functions in `../functions/` and `../functions.json`.

## Files

- `functions_labeled.json` / `.csv` (mirrored at catalog root): one row per function with label, semantic name, subsystem, cluster, confidence, evidence, callers/callees, strings, APIs, and decompiled-line links.
- `subsystems/*.md`: readable tables covering every function, grouped by subsystem.
- `curated_crosswalk.md`: hand-curated roles with evidence and port/test links.
- `hotspots.md`: most-called and largest functions.
- `low_confidence_register.md`: explicit list of structural/module-inferred labels.

## Method

1. Parse all 5,448 split Ghidra files, signatures, call graph edges, and decompiled line spans from the existing catalog.
2. Parse the PE import table from `MBAA.exe` and classify imported API call names in each function.
3. Resolve every `DAT_xxxxxxxx` reference against PE sections, decoding direct strings, pointer chains, and pointer tables.
4. Merge the existing 69 key functions with additional curated roles verified from file paths, shader names, APIs, and control flow.
5. Match content rules for UI groups, script formats, Direct3D, DirectSound, shaders, and INI files.
6. Propagate curated subsystems through the internal call graph with multi-source BFS; fall back to verified 64 KiB address-range modules.
7. Preserve uncertainty explicitly in `label_kind`, `classification_method`, `confidence`, and `evidence`.

## Coverage

- Functions labeled: **5,448 / 5,448**.
- Curated roles: **204**.
- Curated or direct content-rule matches: **323**.
- Functions with strings: **409**; with imported APIs: **2,861**; with call-graph edges: **5,236**.
- SEH unwind/finally cleanup code blocks: **1,054** (executable blocks; not metadata records; 17 additional `Unwind@` thunks are counted under control-transfer thunks).
- Control-transfer thunks with machine-code stubs: **55**.
- Confidence: `{"High": 1722, "Low": 3257, "Medium": 467, "Verified": 2}`.
- Methods: `{"content_evidence": 119, "curated": 204, "graph_evidence": 888, "module_inferred": 1834, "named_symbol": 304, "seh_catch_block": 48, "seh_unwind_block": 1054, "switch_case_block": 2, "thunk_stub": 55, "weak_evidence": 940}`.
- Subsystems: `{"Audio": 30, "AudioAndFileStreaming": 28, "AudioDirectSound": 41, "BattlePresentation": 15, "CharacterSelect": 16, "CommandList": 5, "ConfigAndIni": 17, "ConfigPauseCommand": 180, "ContinueAndGameOver": 1, "DataAndVFS": 232, "EffectsReplayPresentation": 118, "FightConfig": 9, "FightSimulation": 77, "FightTrainingReplay": 359, "FilePacAndVFS": 48, "GameRuntimeWrappers": 24, "GraphicsDirect3D": 216, "GraphicsResources": 9, "HA6AndPATScripting": 33, "HA6Scripting": 21, "ImageCutter3": 47, "MSVCCRT": 390, "MainMenuAndTitle": 22, "MenusAndOptions": 260, "Network": 48, "NetworkUIAndInformation": 245, "OptionsAndKeyConfig": 24, "PATScripting": 18, "PauseAndHUD": 6, "PresentationAndBgmake": 80, "Replay": 39, "ResultsAndRanking": 13, "SEHUnwindAndMathRuntime": 1085, "Shaders": 20, "StageAndBackground": 12, "StageSelect": 6, "StartupAndRuntime": 45, "StaticRuntimeAndCodecs": 541, "StoryCharacterNetwork": 543, "StoryShadersGraphics": 285, "StorySystem": 81, "Training": 50, "UICommon": 35, "UIOverlaysStartup": 71, "VideoPlayback": 3}`.

## Interpretation

`Verified` is directly observed metadata/runtime evidence. `High` is a named symbol, curated role, unambiguous string/API match, or structural block confirmed by symbol/machine bytes. `Medium` is a curated inference or one-hop graph relation. `Low` is an approximate address-range or observer-string inference and is explicitly worded as unverified. `Unknown` has no semantic evidence. Open `actual_split_file` before making port decisions from a Low/Unknown label; thunk split files intentionally contain the machine stub rather than a duplicated target body.
