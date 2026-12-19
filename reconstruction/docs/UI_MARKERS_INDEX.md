# MBAACC UI Markers Index

Complete machine- and human-readable inventory of the extracted UI marker assets: every `grp/*` asset, story face/name/window markers, and loose `Information/` and `System/` UI configuration files.

## Method and Evidence

- Unique paths are resolved against `asset_manifest.json`; duplicate archive copies follow the game's archive precedence (`0008.p`, `0003.p`, `0005.p`, `0002.p`, `0007.p`, `0000.p`, `0004.p`, `0006.p`, `0001.p`).
- Labels come from path structure, filename numbering, converted-image dimensions, browser-shell string literals in `reconstruction/game/game.js`, and function literals/call targets in the 5,448-function decompilation atlas.
- No image viewing was used to assign roles; visual confirmation is deliberately left to targeted acceptance tests so this index remains reproducible at full-corpus scale.
- Browser references distinguish `exact` filename stems from dynamic `family` prefixes; decompilation references distinguish exact stems from group-directory path literals.

## Coverage

- Unique UI marker paths: **2,392**.
- Raw archive variants represented: **2,568**.
- Image markers with dimensions: **2,273**; without image dimensions: **119** (text/config/artifacts).
- Browser references: `{"exact": 70, "family": 573, "none": 1749}`.
- Decompilation references: `{"exact": 101, "group": 97, "none": 2194}`.
- Screens represented: **23**.

## Group Summary

| Group | Markers | Primary Screens | Example |
|---|---:|---|---|
| `grp/nextstage_AA` | 403 | arcadeRoute | Arcade route character sprite 00 |
| `grp/vsdemo_AA` | 364 | versusSplash | Versus border line |
| `story/st_face` | 231 | global, story | Windows thumbnail cache artifact |
| `grp/win_AA` | 200 | result | Win-screen character art: slot 00 (SION), variant 00 |
| `grp/BgSelect` | 160 | stageSelect | Stage-select cursor 00 |
| `grp/RoundCall_AA` | 142 | battle | KO player marker |
| `grp/Command` | 132 | commandList | Command-list layout and mapping configuration |
| `grp/replay` | 128 | replaySelect | Replay file selection background |
| `grp/ranking_AA` | 113 | ranking | Ranking noise texture cha_noise00 |
| `grp/c_sel_AA` | 87 | characterSelect, colorSelect, styleSelect | Character-select full art: slot 00 (SION) |
| `grp/cut` | 80 | global, versusSplash | Windows thumbnail cache artifact |
| `grp/gauge_AA` | 76 | battle | Battle HUD face portrait: slot 00 (SION), state 00 |
| `grp/challenger_AA` | 75 | battle | Challenger emblem 00 |
| `grp/ending` | 47 | credits | Ending background: SION, variant 00 |
| `story/st_name` | 41 | global, story | Windows thumbnail cache artifact |
| `grp/option` | 25 | options | Options loading artwork |
| `grp/system` | 22 | battle, global, mainMenu, overlay | Debug/UI bitmap font sheet |
| `grp/continue_AA` | 20 | continue | Continue screen break effect frame 00 |
| `Information` | 8 | mainMenu, network, options, pause | Main/versus menu labels and Information descriptions |
| `System` | 8 | global, keyConfig, replaySelect, trainingMenu | Dummy-replay header template |
| `grp/_NewFx` | 5 | battle | NewFX effect texture EXFADE08 |
| `grp/logo` | 5 | title | Startup logo frame 00 |
| `grp/Training` | 4 | trainingMenu | Training bitmap font configuration |
| `grp/gameover_AA` | 3 | continue | Game-over blood overlay |
| `grp/title_AA` | 3 | title | Title main logo variant 00 |
| `grp` | 2 | global, overlay | Screen/effect fade texture |
| `grp/Combo` | 2 | battle | Combo-counter graphic sys_combo00 |
| `grp/windemo` | 2 | result | Win/demo quote graphic win_win00 |
| `story/window` | 2 | story | Story main translucent dialogue window frame |
| `grp/MainMenu` | 1 | mainMenu | Main/versus menu manor background |
| `grp/net_vs_select` | 1 | network | Network versus selection background |

## Character Select and Palette Markers

- Character art/portrait markers: **32** (`csel_cNN`, including 32 `Chara/` full-art files).
- Palette swatch strips: **35** (`csel_c` color grids; 35 files).
- Background, chain, floor-disk, icon-sheet, and style markers: **18**.

### Character-select artwork by slot

| Slot | Character | Files |
|---:|---|---|
| 00 | SION | 1 |
| 01 | ARC | 1 |
| 02 | CIEL | 1 |
| 03 | AKIHA | 1 |
| 04 | HISUI_AND_KOHAKU | 1 |
| 05 | HISUI | 1 |
| 06 | KOHAKU | 1 |
| 07 | SHIKI | 1 |
| 08 | MIYAKO | 1 |
| 09 | WARAKIA | 1 |
| 10 | NERO | 1 |
| 11 | V_SION | 1 |
| 12 | WARC | 1 |
| 13 | AKAAKIHA | 1 |
| 14 | M_HISUI | 1 |
| 15 | NANAYA | 1 |
| 17 | SATSUKI | 1 |
| 18 | LEN | 1 |
| 19 | P_CIEL | 1 |
| 20 | NECO | 1 |
| 22 | AOKO | 1 |
| 23 | WLEN | 1 |
| 25 | NECHAOS | 1 |
| 28 | KISHIMA | 1 |
| 29 | S_AKIHA | 1 |
| 30 | RIES | 1 |
| 31 | ROA | 1 |
| 32 | HERMES | 1 |
| 33 | RYOUGI | 1 |
| 34 | MECH_AND_NECO | 1 |
| 35 | MECH_AND_KOHAKU | 1 |
| 51 | P_ARC | 1 |

## Stage Select Markers

- Preview tiles (`stsel_view`): **53**.
- English stage-name graphics: **53**; Japanese stage-name graphics: **53**.
- Cursor markers: **1**.
- Stage ids generally track `BgList.ini` stage numbers; the 55 selectable stages are resolved by `src/game-content.ts` and `src/stage.ts`.

## Battle HUD, Round Call, and Result Markers

- HUD face portraits: **66** across slots `00, 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 23, 25, 28, 29, 30, 31, 32, 33, 34, 35, 51` (two states per available slot).
- HUD gauge/overlay sheets: **10**.
- Round-call and KO markers: **142**; full-screen KO effect frames are 640x480.
- Win-screen character art: **156** (normal + red variants); win name/font/effect markers: **47**.
- Ranking markers: **113**; replay-screen markers: **130**.

## Story Markers

- Story face portraits: **230** across character codes `/`.
- Story nameplates: **40**; dialogue windows: **2** (`st_win00`, `window01`).
- Story face/name file codes align with `charaselect.txt` slots: `FC slot character expression` loads `st_face<character>_<expression>` and `st_name00_<character>`.

## Command List, Overlays, and Config Markers

- Command move-definition text markers: **95**; character-name graphics: **32**.
- Continue/game-over markers: **23**; challenger markers: **75**; ending/credits markers: **47**.
- Loose config/text markers: **20**.

## Full Marker Tables

Every marker is listed in `catalog/ui_markers.csv` / `ui_markers.json` and in per-group Markdown files under `catalog/ui_markers/`.
