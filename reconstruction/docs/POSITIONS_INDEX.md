# MBAACC Positions Index

Cross-referenced geometry for the native renderer, the 800x600 native window, the polished 800x600 browser shell, and the 30 native screenshot captures.

## Coordinate Systems

| Space | Logical Size | Evidence |
|---|---|---|
| `native-render-640x480` | 640 x 480 | `0x280` x `0x1e0` constants across native UI/render functions; `FUN_00415450(0,0,0x280,0x1e0,...)` |
| `native-window-pixels` | 800 x 600 | `System/_App.ini` `ScreenW=800`, `ScreenH=600` (default scale 1.25 over 640x480) |
| `browser-800x600` | 800 x 600 | `reconstruction/game/game.js` `WIDTH=800`, `HEIGHT=600`; `SCENE_SCALE=1.25` maps 640x480 scene coordinates |
| `screenshot-pixels` | per capture | `RealNativeScreenshots/*.png` IHDR bounds; captures include Windows chrome around the 800x600 client |

## Summary

- Total position records: **324**.
- Browser-shell records: **265**.
- Native decompilation/config records: **30**.
- Native screenshot records: **29**.
- Source kinds: `{"browser-shell": 265, "native-config": 1, "native-decomp": 29, "native-screenshot-metadata": 29}`.
- Screens covered: **24** (`arcadeRoute, battle, characterSelect, colorSelect, commandList, credits, global, keyConfig, mainMenu, nativeRendering, network, options, overlay, pause, ranking, replaySelect, result, stageSelect, story, styleSelect, title, trainingMenu, versusMenu, versusSplash`).

## Key Transform Formulas

- Browser battle world-to-canvas: `x = 400 + ((worldX - cameraX) / 128) * 1.25`, `y = 500 - (worldY / 128) * 1.25`.
- Native logical-to-default-window scale: `x_window = x_native * 1.25`, `y_window = y_native * 1.25` for the default 800x600 window.
- Story faces in browser shell: `drawX = face.x * 1.25`, `drawY = face.y * 1.25`, dimensions multiplied by 1.25.
- Native full-screen draw command origin: `(0,0)` size `(640,480)`; browser full-screen draw origin `(0,0)` size `(800,600)`.

## Screen: `arcadeRoute` (18)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `arcade_character_art` | Arcade route character art | -38 | 34 | 450 | 450 | box | left/top | `reconstruction/game/game.js:4308` | High |
| `arcade_character_name_en` | Arcade route English name | 62 | 561 | - | - | baseline | left/baseline | `reconstruction/game/game.js:4317` | High |
| `arcade_character_name_jp` | Arcade route Japanese name | 62 | 535 | - | - | baseline | left/baseline | `reconstruction/game/game.js:4311` | High |
| `arcade_header_bar` | Arcade route top header bar | 0 | 0 | 800 | 65 | box | left/top | `reconstruction/game/game.js:4298` | High |
| `arcade_next_stage` | NEXT STAGE label | 778 | 570 | - | - | baseline | right/baseline | `reconstruction/game/game.js:4389` | High |
| `arcade_node_00` | Arcade route node: Prairie | 498 | 292 | 12 | 12 | anchor | center/center | `reconstruction/game/game.js:4325` | High |
| `arcade_node_01` | Arcade route node: Blossom park | 566 | 310 | 12 | 12 | anchor | center/center | `reconstruction/game/game.js:4325` | High |
| `arcade_node_02` | Arcade route node: Sky gate | 644 | 332 | 12 | 12 | anchor | center/center | `reconstruction/game/game.js:4325` | High |
| `arcade_node_03` | Arcade route node: Night avenue | 626 | 377 | 12 | 12 | anchor | center/center | `reconstruction/game/game.js:4325` | High |
| `arcade_node_04` | Arcade route node: Midnight park | 474 | 414 | 12 | 12 | anchor | center/center | `reconstruction/game/game.js:4325` | High |
| `arcade_node_05` | Arcade route node: Back alley | 398 | 456 | 12 | 12 | anchor | center/center | `reconstruction/game/game.js:4325` | High |
| `arcade_node_06` | Arcade route node: Shrine | 604 | 462 | 12 | 12 | anchor | center/center | `reconstruction/game/game.js:4325` | High |
| `arcade_node_07` | Arcade route node: Temple | 468 | 518 | 12 | 12 | anchor | center/center | `reconstruction/game/game.js:4325` | High |
| `arcade_node_08` | Arcade route node: Library | 338 | 364 | 12 | 12 | anchor | center/center | `reconstruction/game/game.js:4325` | High |
| `arcade_node_09` | Arcade route node: Night home | 350 | 486 | 12 | 12 | anchor | center/center | `reconstruction/game/game.js:4325` | High |
| `arcade_stage_plan_panel` | Right arcade stage plan panel | 650 | 82 | 136 | 186 | box | left/top | `reconstruction/game/game.js:4367` | High |
| `screenshot_2026-12-17_215124` | Arcade route map / stage list | 0 | 0 | 812 | 610 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215124.png` | Medium |
| `screenshot_2026-12-17_215129` | Arcade route map / stage list (alternate) | 0 | 0 | 802 | 607 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215129.png` | Medium |

## Screen: `battle` (24)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `battle_combo_left` | P1 combo counter anchor | 72 | 196 | - | - | baseline | left/baseline | `reconstruction/game/game.js:2398` | High |
| `battle_combo_right` | P2 combo counter anchor | 728 | 196 | - | - | baseline | right/baseline | `reconstruction/game/game.js:2398` | High |
| `battle_face_left` | P1 top-left character face | 0 | 0 | 256 | 128 | box | left/top | `reconstruction/game/game.js:2258` | High |
| `battle_face_right` | P2 mirrored top-right character face | 544 | 0 | 256 | 128 | box | left/top | `reconstruction/game/game.js:2263` | High |
| `battle_intro_fight_banner` | FIGHT banner | 0 | 365 | 800 | 115 | box | left/top | `reconstruction/game/game.js:2458` | High |
| `battle_intro_round_banner` | Round intro banner | 0 | 246 | 800 | 104 | box | left/top | `reconstruction/game/game.js:2479` | High |
| `battle_ko_text` | K.O./DOUBLE K.O. center | 400 | 300 | - | - | baseline | center/middle | `reconstruction/game/game.js:2508` | High |
| `battle_lifebar_left` | P1 life and red-life bar | 46 | 79 | 320 | 19 | box | left/top | `reconstruction/game/game.js:2156` | High |
| `battle_lifebar_right` | P2 life and red-life bar | 434 | 79 | 320 | 19 | box | left/top | `reconstruction/game/game.js:2156` | High |
| `battle_meter_left` | P1 magic-circuit gauge | 24 | 554 | 304 | 32 | box | left/top | `reconstruction/game/game.js:2350` | High |
| `battle_meter_right` | P2 magic-circuit gauge | 472 | 554 | 304 | 32 | box | left/top | `reconstruction/game/game.js:2351` | High |
| `battle_moon_left` | P1 moon-style icon center | 35 | 108 | - | - | anchor | center/center | `reconstruction/game/game.js:2341` | High |
| `battle_moon_right` | P2 moon-style icon center | 765 | 108 | - | - | anchor | center/center | `reconstruction/game/game.js:2342` | High |
| `battle_reduce_indicator` | Reduce! indicator | 72 | 462 | - | - | baseline | left/baseline | `reconstruction/game/game.js:2430` | High |
| `battle_round_label` | Round number baseline | 400 | 127 | - | - | baseline | center/baseline | `reconstruction/game/game.js:2332` | High |
| `battle_score_p1` | P1 score baseline | 178 | 31 | - | - | baseline | left/baseline | `reconstruction/game/game.js:2270` | High |
| `battle_score_p2` | P2 score baseline | 622 | 31 | - | - | baseline | right/baseline | `reconstruction/game/game.js:2276` | High |
| `battle_stage_label` | Stage number baseline | 400 | 65 | - | - | baseline | center/baseline | `reconstruction/game/game.js:2318` | High |
| `battle_timer` | Round timer/glow disc center | 400 | 94 | 98 | 98 | anchor | center/center | `reconstruction/game/game.js:2297` | High |
| `battle_training_input` | Training input display baseline | 22 | 547 | - | - | baseline | left/baseline | `reconstruction/game/game.js:2521` | Medium |
| `battle_training_status` | Training status display baseline | 778 | 547 | - | - | baseline | right/baseline | `reconstruction/game/game.js:2529` | Medium |
| `battle_world_to_screen` | World-to-canvas transform formula | 400 | 500 | - | - | transform | center/baseline | `reconstruction/game/game.js:2073` | High |
| `screenshot_2026-12-17_215146` | Stage battle intro | 0 | 0 | 796 | 623 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215146.png` | Medium |
| `screenshot_2026-12-17_215312` | Battle HUD and hit effect | 0 | 0 | 810 | 634 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215312.png` | Medium |

## Screen: `characterSelect` (51)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `csel_background` | Character select full-screen background | 0 | 0 | 800 | 600 | full_frame | left/top | `reconstruction/game/game.js:2700` | High |
| `csel_chain_a` | Chain strip column anchor A | -18 | 0 | 44 | 704 | grid | left/top | `reconstruction/game/game.js:2718` | High |
| `csel_chain_b` | Chain strip column anchor B | 132 | 0 | 22 | 704 | grid | left/top | `reconstruction/game/game.js:2728` | High |
| `csel_fallback_thumbnail` | Portrait thumbnail fallback | 676 | 334 | 142 | 142 | box | left/top | `reconstruction/game/game.js:2872` | Medium |
| `csel_floor_ring` | Animated purple floor ring center | 400 | 518 | 332 | 76 | anchor | center/center | `reconstruction/game/game.js:2740` | High |
| `csel_infinity` | Infinity symbol | 400 | 452 | - | - | baseline | center/baseline | `reconstruction/game/game.js:2925` | High |
| `csel_lore_text` | Decorative lore text lines | -6 | 323 | - | - | baseline | left/top | `reconstruction/game/game.js:2834` | High |
| `csel_main_portrait` | Large selected-character artwork | 424 | -34 | 560 | 560 | box | left/top | `reconstruction/game/game.js:2865` | High |
| `csel_name_en` | Selected fighter English name | 664 | 567 | - | - | baseline | left/baseline | `reconstruction/game/game.js:2943` | High |
| `csel_name_jp` | Selected fighter Japanese name | 700 | 535 | - | - | baseline | left/baseline | `reconstruction/game/game.js:2935` | High |
| `csel_player1_header` | 1PLAYER SIDE header | 18 | 40 | - | - | baseline | left/baseline | `reconstruction/game/game.js:2877` | High |
| `csel_player2_header` | 2PLAYER SIDE header | 782 | 40 | - | - | baseline | right/baseline | `reconstruction/game/game.js:2885` | High |
| `csel_portrait_grid` | Character portrait grid origin | 288 | 55 | 264 | 270 | grid | left/top | `reconstruction/game/game.js:2742` | High |
| `csel_preview_anchor` | Animated csel preview anchor | 702 | 501 | - | - | anchor | center/baseline | `reconstruction/game/game.js:2868` | High |
| `csel_random_slot` | Random character slot | 378 | 335 | 44 | 44 | box | left/top | `reconstruction/game/game.js:2797` | High |
| `csel_slot_00` | Character portrait grid slot 0 | 288 | 55 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_01` | Character portrait grid slot 1 | 332 | 55 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_02` | Character portrait grid slot 2 | 376 | 55 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_03` | Character portrait grid slot 3 | 420 | 55 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_04` | Character portrait grid slot 4 | 464 | 55 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_05` | Character portrait grid slot 5 | 508 | 55 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_06` | Character portrait grid slot 6 | 288 | 100 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_07` | Character portrait grid slot 7 | 332 | 100 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_08` | Character portrait grid slot 8 | 376 | 100 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_09` | Character portrait grid slot 9 | 420 | 100 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_10` | Character portrait grid slot 10 | 464 | 100 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_11` | Character portrait grid slot 11 | 508 | 100 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_12` | Character portrait grid slot 12 | 288 | 145 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_13` | Character portrait grid slot 13 | 332 | 145 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_14` | Character portrait grid slot 14 | 376 | 145 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_15` | Character portrait grid slot 15 | 420 | 145 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_16` | Character portrait grid slot 16 | 464 | 145 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_17` | Character portrait grid slot 17 | 508 | 145 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_18` | Character portrait grid slot 18 | 288 | 190 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_19` | Character portrait grid slot 19 | 332 | 190 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_20` | Character portrait grid slot 20 | 376 | 190 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_21` | Character portrait grid slot 21 | 420 | 190 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_22` | Character portrait grid slot 22 | 464 | 190 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_23` | Character portrait grid slot 23 | 508 | 190 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_24` | Character portrait grid slot 24 | 288 | 235 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_25` | Character portrait grid slot 25 | 332 | 235 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_26` | Character portrait grid slot 26 | 376 | 235 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_27` | Character portrait grid slot 27 | 420 | 235 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_28` | Character portrait grid slot 28 | 464 | 235 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_29` | Character portrait grid slot 29 | 508 | 235 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_30` | Character portrait grid slot 30 | 288 | 280 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_slot_31` | Character portrait grid slot 31 | 332 | 280 | 37 | 42 | box | left/top | `reconstruction/game/game.js:2744` | High |
| `csel_style_color` | Selected style and color label | 674 | 590 | - | - | baseline | left/baseline | `reconstruction/game/game.js:2949` | High |
| `csel_time_limit` | TIME LIMIT label | 400 | 407 | - | - | baseline | center/baseline | `reconstruction/game/game.js:2918` | High |
| `csel_title` | Character Select heading | 400 | 44 | - | - | baseline | center/baseline | `reconstruction/game/game.js:2894` | High |
| `screenshot_2026-12-17_214835` | Character select | 0 | 0 | 794 | 595 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 214835.png` | Medium |

## Screen: `colorSelect` (7)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `color_counter_box` | Color number box | 184 | 208 | 176 | 28 | box | left/top | `reconstruction/game/game.js:3243` | High |
| `color_grid` | 8x8 palette swatch grid origin | 176 | 248 | 252 | 116 | grid | left/top | `reconstruction/game/game.js:3252` | High |
| `color_heading` | Color Select heading baseline | 345 | 192 | - | - | baseline | center/baseline | `reconstruction/game/game.js:3232` | High |
| `color_panel` | Color select panel | 150 | 160 | 390 | 230 | box | left/top | `reconstruction/game/game.js:3223` | High |
| `color_random_label` | RANDOM COLOR baseline | 345 | 373 | - | - | baseline | center/baseline | `reconstruction/game/game.js:3272` | High |
| `screenshot_2026-12-17_215042` | Color select grid | 0 | 0 | 446 | 326 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215042.png` | Medium |
| `screenshot_2026-12-17_215048` | Color select grid (alternate) | 0 | 0 | 443 | 284 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215048.png` | Medium |

## Screen: `commandList` (12)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `command_list_header` | Character/style header | 782 | 87 | - | - | baseline | right/baseline | `reconstruction/game/game.js:3731` | High |
| `command_list_row_0` | Visible command-list row 0 | 30 | 140 | 740 | 41 | box | left/top | `reconstruction/game/game.js:3742` | High |
| `command_list_row_1` | Visible command-list row 1 | 30 | 186 | 740 | 41 | box | left/top | `reconstruction/game/game.js:3742` | High |
| `command_list_row_2` | Visible command-list row 2 | 30 | 232 | 740 | 41 | box | left/top | `reconstruction/game/game.js:3742` | High |
| `command_list_row_3` | Visible command-list row 3 | 30 | 278 | 740 | 41 | box | left/top | `reconstruction/game/game.js:3742` | High |
| `command_list_row_4` | Visible command-list row 4 | 30 | 324 | 740 | 41 | box | left/top | `reconstruction/game/game.js:3742` | High |
| `command_list_row_5` | Visible command-list row 5 | 30 | 370 | 740 | 41 | box | left/top | `reconstruction/game/game.js:3742` | High |
| `command_list_row_6` | Visible command-list row 6 | 30 | 416 | 740 | 41 | box | left/top | `reconstruction/game/game.js:3742` | High |
| `command_list_rows` | Command list visible rows (7) | 30 | 140 | 740 | 317 | grid | left/top | `reconstruction/game/game.js:3742` | High |
| `command_list_scrollbar` | Command list scrollbar | 782 | 140 | 4 | 317 | box | left/top | `reconstruction/game/game.js:3783` | High |
| `screenshot_2026-12-17_215140` | Command list / versus pre-battle | 0 | 0 | 794 | 604 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215140.png` | Medium |
| `screenshot_2026-12-17_215341` | Command list | 0 | 0 | 793 | 626 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215341.png` | Medium |

## Screen: `credits` (3)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `credits_base` | Credits full-screen backdrop | 0 | 0 | 800 | 600 | full_frame | left/top | `reconstruction/game/game.js:4140` | High |
| `credits_header` | STAFF ROLL heading | 400 | 58 | - | - | baseline | center/baseline | `reconstruction/game/game.js:4161` | High |
| `credits_roll` | Scrolling staff entries | 400 | 582 | - | - | baseline | center/baseline | `reconstruction/game/game.js:4154` | High |

## Screen: `global` (7)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `native_default_window` | Default native window client size 800x600 | 0 | 0 | 800 | 600 | full_frame | left/top | `System/_App.ini:4` | Verified |
| `browser_canvas` | Browser shell canvas logical frame | 0 | 0 | 800 | 600 | full_frame | left/top | `reconstruction/game/game.js:57` | High |
| `browser_character_anchor` | Battle character ground anchor | 400 | 500 | - | - | anchor | center/baseline | `reconstruction/game/game.js:64` | High |
| `browser_css_canvas` | CSS canvas area, aspect locked to 4:3 | 0 | 0 | 800 | 600 | viewport | left/top | `reconstruction/game/game.css:50` | Medium |
| `browser_fight_sprite_anchor_y` | Fight sprite baseline anchor | None | 217 | - | - | anchor | center/baseline | `reconstruction/game/game.js:62` | High |
| `browser_scene_native_frame` | Native scene coordinate frame inside browser shell | 0 | 0 | 640 | 480 | full_frame | left/top | `reconstruction/game/game.js:59` | High |
| `browser_scene_scale` | Scene-to-canvas scale factor 1.25 | None | None | - | - | scale | left/top | `reconstruction/game/game.js:61` | High |

## Screen: `keyConfig` (27)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `keyconfig_binding_00` | Key binding: UP | 84 | 139 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_01` | Key binding: DOWN | 84 | 165 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_02` | Key binding: LEFT | 84 | 191 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_03` | Key binding: RIGHT | 84 | 217 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_04` | Key binding: A / WEAK | 84 | 243 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_05` | Key binding: B / MEDIUM | 84 | 269 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_06` | Key binding: C / STRONG | 84 | 295 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_07` | Key binding: D / SHIELD | 84 | 321 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_08` | Key binding: QUICK ACTION | 84 | 347 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_09` | Key binding: START | 84 | 373 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_10` | Key binding: FUNCTION 1 | 84 | 399 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_11` | Key binding: FUNCTION 2 | 84 | 425 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_12` | Key binding: EXTRA 03 | 416 | 139 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_13` | Key binding: EXTRA 04 | 416 | 165 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_14` | Key binding: EXTRA 05 | 416 | 191 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_15` | Key binding: EXTRA 06 | 416 | 217 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_16` | Key binding: EXTRA 07 | 416 | 243 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_17` | Key binding: EXTRA 08 | 416 | 269 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_18` | Key binding: EXTRA 09 | 416 | 295 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_19` | Key binding: EXTRA 10 | 416 | 321 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_20` | Key binding: EXTRA 11 | 416 | 347 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_21` | Key binding: EXTRA 12 | 416 | 373 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_22` | Key binding: EXTRA 13 | 416 | 399 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_binding_23` | Key binding: EXTRA 14 | 416 | 425 | 260 | 23 | baseline | left/baseline | `reconstruction/game/game.js:3544` | High |
| `keyconfig_bindings` | 24 binding labels and values | 84 | 139 | 600 | 312 | grid | left/top | `reconstruction/game/game.js:3543` | High |
| `keyconfig_panel` | Binding table panel | 56 | 112 | 688 | 350 | box | left/top | `reconstruction/game/game.js:3536` | High |
| `keyconfig_tabs` | Player tabs | 62 | 74 | 150 | 28 | grid | left/top | `reconstruction/game/game.js:3519` | High |

## Screen: `mainMenu` (19)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `main_menu_header` | MAIN MENU header baseline | 42 | 54 | - | - | baseline | left/baseline | `reconstruction/game/game.js:3120` | High |
| `main_menu_header_rule` | Header rule | 0 | 64 | 800 | 2 | box | left/top | `reconstruction/game/game.js:508` | High |
| `main_menu_info_label` | Information label | 48 | 484 | - | - | baseline | left/baseline | `reconstruction/game/game.js:548` | High |
| `main_menu_info_panel` | Information panel | 0 | 464 | 800 | 120 | box | left/top | `reconstruction/game/game.js:3129` | Medium |
| `main_menu_info_text` | Information description line 1 | 64 | 520 | - | - | baseline | left/baseline | `reconstruction/game/game.js:558` | High |
| `main_menu_list` | Main menu row list (8 rows) | 82 | 117 | 800 | 226 | box | left/top | `reconstruction/game/game.js:3122` | High |
| `main_menu_press_start` | PRESS START BUTTON | 400 | 27 | - | - | baseline | center/baseline | `reconstruction/game/game.js:3121` | High |
| `main_menu_row_00_arcade` | Main menu row: ARCADE | 82 | 117 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3126` | High |
| `main_menu_row_01_versus` | Main menu row: VERSUS | 82 | 143 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3126` | High |
| `main_menu_row_02_training` | Main menu row: TRAINING | 82 | 169 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3126` | High |
| `main_menu_row_03_options` | Main menu row: OPTIONS | 82 | 195 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3126` | High |
| `main_menu_row_04_rankings` | Main menu row: RANKINGS | 82 | 221 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3126` | High |
| `main_menu_row_05_network` | Main menu row: NETWORK MODE | 82 | 247 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3126` | High |
| `main_menu_row_06_return_title` | Main menu row: RETURN TO TITLE | 82 | 299 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3126` | High |
| `main_menu_row_07_exit` | Main menu row: EXIT GAME | 82 | 325 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3126` | High |
| `screenshot_2026-12-17_214719` | Main menu + Information panel | 0 | 0 | 797 | 622 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 214719.png` | Medium |
| `screenshot_2026-12-17_214728` | Main menu + Information panel (alternate selection) | 0 | 0 | 792 | 605 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 214728.png` | Medium |
| `screenshot_2026-12-17_214733` | Main menu + Information panel (alternate selection) | 0 | 0 | 797 | 595 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 214733.png` | Medium |
| `screenshot_2026-12-17_214738` | Main menu + Information panel (alternate selection) | 0 | 0 | 805 | 604 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 214738.png` | Medium |

## Screen: `nativeRendering` (17)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `native_rect_00423860_01` | Native 2D rectangle draw in 00423860 (GraphicsDirect3D direct caller of curated routine 'enqueue solid/vertex-colored rectangle ) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/00423860_FUN_00423860.c:32` | High |
| `native_rect_00439750_01` | Native 2D rectangle draw in 00439750 (GraphicsDirect3D direct caller of curated routine 'enqueue solid/vertex-colored rectangle ) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/00439750_FUN_00439750.c:71` | High |
| `native_rect_0044f2f0_01` | Native 2D rectangle draw in 0044f2f0 (UI rendering: full-screen 640x480 overlay with horizontal sprite draws) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/0044f2f0_FUN_0044f2f0.c:74` | High |
| `native_rect_00474380_01` | Native 2D rectangle draw in 00474380 (GraphicsDirect3D direct caller of curated routine 'enqueue solid/vertex-colored rectangle ) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/00474380_FUN_00474380.c:28` | High |
| `native_rect_00481010_01` | Native 2D rectangle draw in 00481010 (GraphicsDirect3D direct caller of curated routine 'enqueue solid/vertex-colored rectangle ) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/00481010_FUN_00481010.c:19` | High |
| `native_rect_00481360_01` | Native 2D rectangle draw in 00481360 (GraphicsDirect3D direct caller of curated routine 'enqueue solid/vertex-colored rectangle ) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/00481360_FUN_00481360.c:14` | High |
| `native_rect_00486dc0_01` | Native 2D rectangle draw in 00486dc0 (UI: render status panel over 640x480 backdrop with percentage text) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/00486dc0_FUN_00486dc0.c:81` | High |
| `native_rect_0048b3b0_01` | Native 2D rectangle draw in 0048b3b0 (GraphicsDirect3D direct caller of curated routine 'enqueue solid/vertex-colored rectangle ) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/0048b3b0_FUN_0048b3b0.c:19` | High |
| `native_rect_004a6db0_01` | Native 2D rectangle draw in 004a6db0 (Rendering: full-screen 640x480 scanline/effect pass with TecMono shader) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/004a6db0_FUN_004a6db0.c:54` | High |
| `native_rect_004a6db0_02` | Native 2D rectangle draw in 004a6db0 (Rendering: full-screen 640x480 scanline/effect pass with TecMono shader) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/004a6db0_FUN_004a6db0.c:138` | High |
| `native_rect_004a6db0_03` | Native 2D rectangle draw in 004a6db0 (Rendering: full-screen 640x480 scanline/effect pass with TecMono shader) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/004a6db0_FUN_004a6db0.c:180` | High |
| `native_rect_004b7d80_01` | Native 2D rectangle draw in 004b7d80 (Rendering: full-screen 640x480 shader/composite pass) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/004b7d80_FUN_004b7d80.c:85` | High |
| `native_rect_004b7d80_02` | Native 2D rectangle draw in 004b7d80 (Rendering: full-screen 640x480 shader/composite pass) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/004b7d80_FUN_004b7d80.c:121` | High |
| `native_rect_004b7d80_03` | Native 2D rectangle draw in 004b7d80 (Rendering: full-screen 640x480 shader/composite pass) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/004b7d80_FUN_004b7d80.c:180` | High |
| `native_rect_004b7d80_04` | Native 2D rectangle draw in 004b7d80 (Rendering: full-screen 640x480 shader/composite pass) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/004b7d80_FUN_004b7d80.c:190` | High |
| `status_bar_left` | Two-slot top-edge meter bar (slot 1) | 216 | 0 | 114 | 14 | box | left/top | `reconstruction/catalog/functions/0043bdf0_FUN_0043bdf0.c:27` | High |
| `status_bar_right` | Two-slot top-edge meter bar (slot 2) | 327 | 0 | 86 | 14 | box | left/top | `reconstruction/catalog/functions/0043bdf0_FUN_0043bdf0.c:65` | High |

## Screen: `network` (1)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `screenshot_2026-12-17_215001` | Network mode select | 0 | 0 | 800 | 600 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215001.png` | Medium |

## Screen: `options` (24)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `option_row_00_difficulty` | Option row: DIFFICULTY | 122 | 81 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_01_damage_level` | Option row: DAMAGE LEVEL | 122 | 101 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_02_win_count` | Option row: WIN COUNT | 122 | 121 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_03_win_count_vs` | Option row: WIN COUNT (VS) | 122 | 141 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_04_timer_speed` | Option row: TIMER SPEED | 122 | 161 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_05_se_volume` | Option row: SE VOLUME | 122 | 186 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_06_bgm_volume` | Option row: BGM VOLUME | 122 | 206 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_07_stage_animation` | Option row: STAGE ANIMATION | 122 | 230 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_08_character_filter` | Option row: CHARACTER FILTER | 122 | 250 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_09_replay_save` | Option row: REPLAY SAVE | 122 | 270 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_10_view_fps` | Option row: VIEW FPS | 122 | 290 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_11_frame_rate` | Option row: FRAME RATE | 122 | 310 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_12_aspect_ratio` | Option row: ASPECT RATIO | 122 | 334 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_13_screen_filter` | Option row: SCREEN FILTER | 122 | 354 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_14_resolution` | Option row: RESOLUTION | 122 | 378 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_15_screen_mode` | Option row: SCREEN MODE | 122 | 398 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_16_change_screen` | Option row: CHANGE SCREEN | 122 | 420 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_17_default` | Option row: DEFAULT | 122 | 435 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_18_key_config` | Option row: KEY CONFIG | 122 | 450 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `option_row_19_exit` | Option row: EXIT | 122 | 465 | 460 | 15 | baseline | left/baseline | `reconstruction/game/game.js:3467` | High |
| `options_header` | OPTIONS header baseline | 42 | 53 | - | - | baseline | left/top | `reconstruction/game/game.js:3449` | High |
| `options_list` | Option list area | 122 | 81 | 678 | 384 | grid | left/top | `reconstruction/game/game.js:3467` | High |
| `options_ren_art` | Animated Ren option artwork | 548 | 166 | 320 | 386 | box | left/top | `reconstruction/game/game.js:3474` | High |
| `screenshot_2026-12-17_214940` | Options | 0 | 0 | 799 | 607 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 214940.png` | Medium |

## Screen: `overlay` (2)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `fps_counter` | FPS counter | 790 | 14 | - | - | baseline | right/baseline | `reconstruction/game/game.js:4449` | Medium |
| `transition_overlay` | Screen/fade transition overlay | 0 | 0 | 800 | 600 | full_frame | left/top | `reconstruction/game/game.js:4398` | High |

## Screen: `pause` (4)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `pause_header` | Pause menu header baseline | 50 | 196 | - | - | baseline | left/baseline | `reconstruction/game/game.js:3621` | High |
| `pause_info_strip` | Pause information strip | 0 | 280 | 800 | 151 | box | left/top | `reconstruction/game/game.js:3639` | High |
| `pause_list` | Centered pause menu rows | 0 | 218 | 800 | 88 | grid | left/top | `reconstruction/game/game.js:3628` | High |
| `screenshot_2026-12-17_215336` | Pause menu | 0 | 0 | 804 | 599 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215336.png` | Medium |

## Screen: `ranking` (6)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `ranking_background_circle` | Illustrated ranking circle | -52 | 48 | 278 | 506 | box | left/top | `reconstruction/game/game.js:3803` | High |
| `ranking_character_art` | Ranking character artwork | 402 | -12 | 430 | 430 | box | left/top | `reconstruction/game/game.js:3814` | High |
| `ranking_first_row` | First-place score block | 24 | 229 | 760 | 50 | box | left/top | `reconstruction/game/game.js:3848` | High |
| `ranking_rows` | Ranking rows 2-6 | 92 | 300 | 708 | 218 | grid | left/top | `reconstruction/game/game.js:3890` | High |
| `ranking_title` | RANKING RECORDS baseline | 26 | 59 | - | - | baseline | left/baseline | `reconstruction/game/game.js:3818` | High |
| `screenshot_2026-12-17_214952` | Ranking records | 0 | 0 | 801 | 597 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 214952.png` | Medium |

## Screen: `replaySelect` (1)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `replay_list` | Replay file list | 76 | 118 | 800 | 290 | grid | left/top | `reconstruction/game/game.js:3936` | High |

## Screen: `result` (8)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `result_action_bar` | Bottom result action bar | 0 | 548 | 800 | 52 | box | left/top | `reconstruction/game/game.js:4012` | High |
| `result_overlay` | Result background dark overlay | 0 | 0 | 800 | 600 | full_frame | left/top | `reconstruction/game/game.js:3943` | High |
| `result_quote` | Victory quote text block | 492 | 46 | 280 | 70 | box | left/top | `reconstruction/game/game.js:3988` | High |
| `result_title` | You Win/You Lose/Draw Game baseline | 42 | 112 | - | - | baseline | left/baseline | `reconstruction/game/game.js:3965` | High |
| `result_title_rule` | Result title rule | 0 | 139 | 404 | 2 | box | left/top | `reconstruction/game/game.js:3972` | High |
| `result_winner_label` | Winner label baseline | 58 | 173 | - | - | baseline | left/baseline | `reconstruction/game/game.js:3973` | High |
| `result_winner_name` | Winner name baseline | 74 | 203 | - | - | baseline | left/baseline | `reconstruction/game/game.js:3979` | High |
| `screenshot_2026-12-17_215325` | You Lose / result | 0 | 0 | 803 | 595 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215325.png` | Medium |

## Screen: `stageSelect` (27)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `stage_jp_name` | Japanese stage name image | 654 | 303 | 132 | 24 | box | left/top | `reconstruction/game/game.js:3398` | High |
| `stage_left_art` | P1 faded character art | -42 | 236 | 330 | 330 | box | left/top | `reconstruction/game/game.js:3406` | High |
| `stage_list_slot_00` | Visible stage list slot 0 | 42 | 88 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_01` | Visible stage list slot 1 | 42 | 109 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_02` | Visible stage list slot 2 | 42 | 130 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_03` | Visible stage list slot 3 | 42 | 151 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_04` | Visible stage list slot 4 | 42 | 172 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_05` | Visible stage list slot 5 | 42 | 193 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_06` | Visible stage list slot 6 | 42 | 214 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_07` | Visible stage list slot 7 | 42 | 235 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_08` | Visible stage list slot 8 | 42 | 256 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_09` | Visible stage list slot 9 | 42 | 277 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_10` | Visible stage list slot 10 | 42 | 298 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_11` | Visible stage list slot 11 | 42 | 319 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_12` | Visible stage list slot 12 | 42 | 340 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_13` | Visible stage list slot 13 | 42 | 361 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_14` | Visible stage list slot 14 | 42 | 382 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_15` | Visible stage list slot 15 | 42 | 403 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_list_slot_16` | Visible stage list slot 16 | 42 | 424 | 168 | 19 | box | left/top | `reconstruction/game/game.js:3343` | High |
| `stage_p1_name` | P1 Japanese name baseline | 38 | 548 | - | - | baseline | left/baseline | `reconstruction/game/game.js:3416` | High |
| `stage_p2_name` | P2 Japanese name baseline | 762 | 548 | - | - | baseline | right/baseline | `reconstruction/game/game.js:3430` | High |
| `stage_preview_inner` | Stage preview image area | 480 | 338 | 256 | 98 | box | left/top | `reconstruction/game/game.js:3377` | High |
| `stage_preview_outer` | Stage preview frame | 476 | 334 | 264 | 106 | box | left/top | `reconstruction/game/game.js:3373` | High |
| `stage_right_art` | P2 faded character art | 512 | 234 | 330 | 330 | box | left/top | `reconstruction/game/game.js:3412` | High |
| `stage_select_list` | Stage list panel rows (17 visible) | 42 | 104 | 168 | 357 | grid | left/top | `reconstruction/game/game.js:3343` | High |
| `screenshot_2026-12-17_215411` | Stage select overlay | 0 | 0 | 809 | 597 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215411.png` | Medium |
| `screenshot_2026-12-17_215422` | Stage select overlay (alternate) | 0 | 0 | 758 | 612 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215422.png` | Medium |

## Screen: `story` (7)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `native_rect_00480e50_01` | Native 2D rectangle draw in 00480e50 (Story: resolve character _ending.txt script path) | 0 | 0 | 640 | 480 | box | left/top | `reconstruction/catalog/functions/00480e50_FUN_00480e50.c:45` | High |
| `story_dialogue_box` | Top story dialogue box | 0 | 0 | 800 | 210 | box | left/top | `reconstruction/game/game.js:4064` | High |
| `story_dialogue_text` | Story text lines | 18 | 83 | 746 | 155 | box | left/top | `reconstruction/game/game.js:4079` | High |
| `story_face_layer` | Story face portrait layer (640x480 design scaled 1.25) | 0 | 0 | 800 | 600 | full_frame | left/top | `reconstruction/game/game.js:4106` | High |
| `story_name_plate` | Speaker name image | 164 | 552 | - | - | anchor | left/top | `reconstruction/game/game.js:4115` | High |
| `story_press_start` | PRESS START BUTTON | 764 | 27 | - | - | baseline | right/baseline | `reconstruction/game/game.js:4125` | High |
| `screenshot_2026-12-17_215116` | Story dialogue | 0 | 0 | 800 | 600 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215116.png` | Medium |

## Screen: `styleSelect` (8)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `style_description_box` | Style description panel | 152 | 355 | 350 | 43 | box | left/top | `reconstruction/game/game.js:3205` | High |
| `style_heading` | Style Select heading baseline | 356 | 182 | - | - | baseline | center/baseline | `reconstruction/game/game.js:3175` | High |
| `style_panel` | Style select parallelogram panel | 118 | 148 | 430 | 258 | box | left/top | `reconstruction/game/game.js:3156` | High |
| `style_row_0` | Style choice row 0 | 140 | 205 | 374 | 35 | box | left/top | `reconstruction/game/game.js:3187` | High |
| `style_row_1` | Style choice row 1 | 140 | 248 | 374 | 35 | box | left/top | `reconstruction/game/game.js:3187` | High |
| `style_row_2` | Style choice row 2 | 140 | 291 | 374 | 35 | box | left/top | `reconstruction/game/game.js:3187` | High |
| `screenshot_2026-12-17_215028` | Style select panel | 0 | 0 | 461 | 375 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215028.png` | Medium |
| `screenshot_2026-12-17_215036` | Style select panel (alternate) | 0 | 0 | 413 | 329 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215036.png` | Medium |

## Screen: `title` (32)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `native_logical_frame` | Native 640x480 logical render target | 0 | 0 | 640 | 480 | full_frame | left/top | `reconstruction/catalog/functions/00481460_FUN_00481460.c:5` | High |
| `warning_line_00` | Japan-only warning text: WARNING | 640 | 48 | - | - | baseline | right/baseline | `reconstruction/catalog/functions/00481460_FUN_00481460.c:13` | High |
| `warning_line_01` | Japan-only warning text: THIS GAME IS TO BE USED ONLY IN JAPAN. | 640 | 112 | - | - | baseline | right/baseline | `reconstruction/catalog/functions/00481460_FUN_00481460.c:14` | High |
| `warning_line_02` | Japan-only warning text: EXPORT,SALES,DISTRIBUTION AND/OR | 640 | 144 | - | - | baseline | right/baseline | `reconstruction/catalog/functions/00481460_FUN_00481460.c:15` | High |
| `warning_line_03` | Japan-only warning text: OPERATION OUTSIDE THIS AREA MAY | 640 | 176 | - | - | baseline | right/baseline | `reconstruction/catalog/functions/00481460_FUN_00481460.c:16` | High |
| `warning_line_04` | Japan-only warning text: CONSTITUTE A VIOLATION OF INTERNATIONAL | 640 | 208 | - | - | baseline | right/baseline | `reconstruction/catalog/functions/00481460_FUN_00481460.c:17` | High |
| `warning_line_05` | Japan-only warning text: LAWS ON COPYRIGHTS AND/OR INDUSTRIAL | 640 | 240 | - | - | baseline | right/baseline | `reconstruction/catalog/functions/00481460_FUN_00481460.c:18` | High |
| `warning_line_06` | Japan-only warning text: PROPERTY RIGHTS AND SUBJECT THE | 640 | 272 | - | - | baseline | right/baseline | `reconstruction/catalog/functions/00481460_FUN_00481460.c:19` | High |
| `warning_line_07` | Japan-only warning text: VIOLATING PARTY TO LEGAL PROCEEDINGS. | 640 | 304 | - | - | baseline | right/baseline | `reconstruction/catalog/functions/00481460_FUN_00481460.c:20` | High |
| `warning_line_08` | Japan-only warning text: Dxtools/BmpcutFiles.cpp source marker | 640 | 336 | - | - | baseline | right/baseline | `reconstruction/catalog/functions/00481460_FUN_00481460.c:21` | High |
| `warning_line_09` | Japan-only warning text: ECOLE SOFTWARE CORP. | 640 | 368 | - | - | baseline | right/baseline | `reconstruction/catalog/functions/00481460_FUN_00481460.c:22` | High |
| `title_actress_again` | Actress Again subtitle baseline | 400 | 281 | - | - | baseline | center/baseline | `reconstruction/game/game.js:3065` | High |
| `title_copyright` | Copyright baseline | 788 | 590 | - | - | baseline | right/baseline | `reconstruction/game/game.js:3100` | High |
| `title_crest_frame` | Crest title phase frame | 0 | 0 | 800 | 600 | full_frame | left/top | `reconstruction/game/game.js:3006` | High |
| `title_crest_logo` | Title logo in crest phase | 40 | 116 | 720 | 288 | box | left/top | `reconstruction/game/game.js:3029` | Medium |
| `title_crest_press_any` | PRESS ANY BUTTON in crest phase | 400 | 512 | - | - | baseline | center/baseline | `reconstruction/game/game.js:3032` | High |
| `title_current_code_bar` | Red Current Code plate | 358 | 297 | 126 | 20 | box | left/top | `reconstruction/game/game.js:3077` | High |
| `title_current_code_text` | Current Code baseline | 421 | 314 | - | - | baseline | center/baseline | `reconstruction/game/game.js:3079` | High |
| `title_logo_final` | Main title logo on final screen | 18 | -18 | 764 | 306 | box | left/top | `reconstruction/game/game.js:3061` | High |
| `title_logo_intro` | Title logo during purple intro | 34 | 82 | 732 | 293 | box | left/top | `reconstruction/game/game.js:2989` | High |
| `title_press_any_final` | PRESS ANY BUTTON on final title | 400 | 428 | - | - | baseline | center/baseline | `reconstruction/game/game.js:3093` | High |
| `title_press_start_left` | PRESS START BUTTON (left intro) | 114 | 40 | - | - | baseline | left/baseline | `reconstruction/game/game.js:2986` | Medium |
| `title_press_start_right` | PRESS START BUTTON (right intro) | 652 | 40 | - | - | baseline | right/baseline | `reconstruction/game/game.js:2987` | Medium |
| `title_revision` | Revision label baseline | 8 | 592 | - | - | baseline | left/baseline | `reconstruction/game/game.js:3094` | High |
| `title_ring_center` | Rotating ranking ring center on final title | 400 | 270 | 392 | 392 | box | center/center | `reconstruction/game/game.js:3056` | Medium |
| `title_rule_bottom` | Title horizontal rule y=292 | 128 | 292 | 544 | 2 | box | left/top | `reconstruction/game/game.js:3064` | High |
| `title_rule_top` | Title horizontal rule y=249 | 128 | 249 | 544 | 2 | box | left/top | `reconstruction/game/game.js:3063` | High |
| `title_screen_frame` | Full-screen title composition | 0 | 0 | 800 | 600 | full_frame | left/top | `reconstruction/game/game.js:2958` | High |
| `title_tagline` | Hologram Summer tagline baseline | 425 | 345 | - | - | baseline | center/baseline | `reconstruction/game/game.js:3086` | High |
| `screenshot_2026-12-17_214558` | Purple title / PRESS START BUTTON | 0 | 0 | 809 | 623 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 214558.png` | Medium |
| `screenshot_2026-12-17_214658` | Crest title / PRESS ANY BUTTON | 0 | 0 | 804 | 638 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 214658.png` | Medium |
| `screenshot_2026-12-17_214707` | Final title screen | 0 | 0 | 793 | 627 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 214707.png` | Medium |

## Screen: `trainingMenu` (4)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `training_info_strip` | Training information strip | 0 | 446 | 800 | 108 | box | left/top | `reconstruction/game/game.js:3614` | High |
| `training_menu_header` | TRAINING MENU baseline | 50 | 34 | - | - | baseline | left/baseline | `reconstruction/game/game.js:3592` | High |
| `training_menu_list` | Training menu list | 158 | 76 | 350 | 387 | grid | left/top | `reconstruction/game/game.js:3601` | High |
| `screenshot_2026-12-17_215517` | Training menu | 0 | 0 | 794 | 591 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215517.png` | Medium |

## Screen: `versusMenu` (9)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `versus_menu_header` | MAIN MENU header on versus menu | 42 | 54 | - | - | baseline | left/top | `reconstruction/game/game.js:3142` | Medium |
| `versus_menu_list` | Versus menu row list (5 rows) | 74 | 113 | 800 | 130 | box | left/top | `reconstruction/game/game.js:3147` | High |
| `versus_menu_press_start` | PRESS START BUTTON | 400 | 27 | - | - | baseline | center/baseline | `reconstruction/game/game.js:3143` | High |
| `versus_menu_row_00_pvp` | Versus menu row: PLAYER VS PLAYER | 74 | 113 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3147` | High |
| `versus_menu_row_01_pvc` | Versus menu row: PLAYER VS CPU | 74 | 139 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3147` | High |
| `versus_menu_row_02_cvc` | Versus menu row: CPU VS CPU | 74 | 165 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3147` | High |
| `versus_menu_row_03_replays` | Versus menu row: REPLAYS | 74 | 191 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3147` | High |
| `versus_menu_row_04_return` | Versus menu row: RETURN | 74 | 243 | 800 | 17 | baseline | left/baseline | `reconstruction/game/game.js:3147` | High |
| `screenshot_2026-12-17_214916` | Versus menu | 0 | 0 | 790 | 596 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 214916.png` | Medium |

## Screen: `versusSplash` (6)

| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |
|---|---|---:|---:|---:|---:|---|---|---|---|
| `versus_intro_name_bars` | Upper/lower versus name bars | 0 | 0 | 800 | 74 | box | left/top | `reconstruction/game/game.js:4210` | High |
| `versus_logo` | VERSUS emblem center | 400 | 324 | - | - | anchor | center/center | `reconstruction/game/game.js:4277` | High |
| `versus_p1_art` | P1 versus artwork | -38 | 22 | 590 | 590 | box | left/top | `reconstruction/game/game.js:4206` | High |
| `versus_p2_art` | P2 versus artwork | 248 | 22 | 590 | 590 | box | left/top | `reconstruction/game/game.js:4207` | High |
| `versus_stage_label` | Stage label baseline | 400 | 350 | - | - | baseline | center/baseline | `reconstruction/game/game.js:4284` | High |
| `screenshot_2026-12-17_215136` | Versus splash | 0 | 0 | 795 | 593 | screenshot | left/top | `RealNativeScreenshots/Screenshot 2026-12-17 215136.png` | Medium |

