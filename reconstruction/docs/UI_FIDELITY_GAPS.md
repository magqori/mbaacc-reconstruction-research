# Native UI Fidelity Handoff

> **Public snapshot note:** The native screenshots and screen recordings cited
> below are not included in this repository. They were local visual-reference
> captures; the written findings and implementation handoff are retained.

Reference captures supplied by the project owner live in
`RealNativeScreenshots/`:

- 29 PNG screenshots captured from the native 800x600 game window.
- `Screen Recording 2026-12-17 214818.mp4` (30 fps, 21.8 s): main menu,
  character select, style select, color select, and stage select flow.
- `Screen Recording 2026-12-17 215511.mp4` (30 fps, 25.6 s): battle,
  hits/effects, pause menu, and training menu.

The MP4 recordings can be inspected without a video player by extracting frames
with FFmpeg, for example:

```powershell
ffmpeg -i "RealNativeScreenshots/Screen Recording 2026-12-17 215511.mp4" `
  -vf "fps=2,scale=400:-1" ".tmp-native-review/frame-%04d.png"
```

## Core Finding

The current `/game/` shell is a custom Canvas demo, not a native-style
reconstruction. Its layout, typography, colors, menu chrome, HUD, input
handling, content profile, and effect rendering do not match the native
800x600 game shown in `RealNativeScreenshots/`.

## Confirmed Fidelity Gaps

### Resolution, Scaling, and Page Chrome

- Native game client area is **800x600** (screenshots include the Windows frame
  and measure 809x623). The native Options screen also exposes
  `RESOLUTION < 800x600 >`, `SCREEN MODE < WINDOW >`, `ASPECT RATIO`, and
  `SCREEN FILTER`.
- The web canvas is logically drawn at **640x480**
  (`reconstruction/game/game.js`, `WIDTH = 640`, `HEIGHT = 480`) and CSS-scaled
  up to `min(1280px, 100vw - 32px)` (`reconstruction/game/game.css`).
- The web page adds a custom HTML header, status bar, pause/skip/debug buttons,
  control legend, and footer buttons. The native game has none of this chrome;
  the game fills the 800x600 surface and draws its own UI.

### Typography

- The web game draws all text with system text via
  `"DejaVu Sans Condensed"` and `"DejaVu Sans Mono"` (`game.js`,
  `game.css`).
- The native game uses bitmap/pre-rendered UI text. Relevant shipped inputs:
  `_sysfont.ini`, `font.fnt`, `fontl.fnt`, `fonts.fnt`, `grp/FontEx00.dds`,
  and per-screen bitmap text assets such as
  `grp/win_AA/win_font00.png`, `grp/win_AA/win_font01.png`,
  `grp/challenger_AA/cha_font00..03.dds`,
  `grp/ranking_AA/rank_font00.dds`, and `grp/Training/TMFont00..01.bmp`.
- Native labels are mostly uppercase italic/condensed bitmap text with a red
  selection bar; the Information panel uses a different serif-like bitmap font.

### Title and Intro

- Native title screens are full-screen 800x600 artwork:
  `Screenshot 2026-12-17 214558.png` (purple `PRESS START BUTTON` title),
  `214658.png` (symbolic crest `PRESS ANY BUTTON`), and `214707.png` (final
  `MELTY BLOOD Actress Again Current Code` title).
- There is an opening movie at `Movie/MBAA_OP.mpeg` (67.8 MB). It is currently
  absent from `asset_manifest.json`, absent from the offline bundle, and not
  played by `game.js`.

### Main Menu and Versus Menu

- Native main menu (`214719.png`, `214728.png`, `214733.png`, `214738.png`):
  full-screen blue manor background, `MAIN MENU` heading, left-side list
  (`ARCADE`, `VERSUS`, `TRAINING`, `OPTIONS`, `RANKINGS`, `NETWORK MODE`,
  `RETURN TO TITLE`, `EXIT GAME`), red gradient highlight bar, bottom
  `Information` panel with a one-line mode description, and
  `PRESS START BUTTON` at top.
- Native versus menu (`214916.png`): same manor background with
  `PLAYER VS PLAYER`, `PLAYER VS CPU`, `CPU VS CPU`, `REPLAYS`, `RETURN`.
- Current web implementation uses custom dark gradients/panels, custom
  `MAIN MENU`/`VERSUS` headers, hardcoded sidebar text (`32 playable fighters`,
  `55 stages`), and DejaVu text instead of the native background/list layout.

### Character Select, Style Select, and Color Select

- Native character select (`214835.png`, `215411.png`, `215422.png`):
  32-portrait grid (5 columns x 7 rows including Random), 1P/2P cursor labels,
  large and small character artwork on the right, character name in Japanese
  and English, style labels, `TIME LIMIT` infinity symbol, animated purple
  floor ring, red chain background, and scrolling lore/stage-name text.
- Style select (`215028.png`, `215036.png`) and color select
  (`215042.png`, `215048.png`) replace the grid with native diamond/parallelogram
  panels, style icons, descriptions, and a color swatch grid while retaining
  the native character art and background.
- Current web implementation draws a custom grid, custom preview canvas,
  custom text panels, and no native chain/floor/lore composition.

### Stage Select

- Native stage select (`215411.png`, `215422.png`) is an overlay on the
  character-select composition: scrolling stage list on the left, selected
  stage preview on the right, stage title in Japanese, `1P`/`2P` character
  selections and names still visible, and the floor ring/time limit retained.
- Current web implementation is a custom 6x4 card grid with custom labels and
  fills the screen with the stage background instead of retaining the native
  character-select composition.

### Options, Pause, Training, Command List, and Ranking

- Native Options (`214940.png`) lists:
  `DIFFICULTY`, `DAMAGE LEVEL`, `WIN COUNT`, `WIN COUNT (VS)`,
  `TIMER SPEED`, `BGM VOLUME`, `SE VOLUME`, `STAGE ANIMATIONS`,
  `CHARACTER FILTER`, `REPLAY SAVE`, `VIEW FPS`, `FRAME RATE`,
  `ASPECT RATIO`, `SCREEN FILTER`, `RESOLUTION`, `SCREEN MODE`,
  `CHANGE SCREEN`, `DEFAULT`, `EXIT`, with `< value >` controls, character
  artwork on the right, and the native Information panel.
- Native pause (`215336.png`) is a translucent overlay over the frozen battle
  with `CONTINUE`, `COMMAND LIST`, `VIEW SCREEN`, `RETURN TO MAIN MENU`, and
  the Information panel.
- Native command list (`215341.png`) uses a blue panel list with motion arrows,
  button glyphs, `EX-Edge` rows, and the active character/style header.
- Native training menu (`215517.png`) uses the native translucent overlay over
  the battle with `BATTLE SETTINGS`, `ENEMY STATUS`, `ENEMY SETTINGS`,
  `DUMMY SETTINGS`, `DUMMY RECORDING SLOT`, `DUMMY RECORDING START`,
  `TRAINING DISPLAY`, `COMMAND LIST`, `VIEW SCREEN`, `CHARACTER SELECT`,
  `RETURN TO MAIN MENU`, `RESTART`, `CONTINUE`.
- Native ranking (`214952.png`) is a full-screen illustrated records screen with
  rank rows, scores, character names, color/style labels, and large `1ST`
  score typography.
- Current web menu/pause/training/ranking screens are custom layouts with
  DejaVu text and missing native assets/panels.

### Story and Arcade Screens

- Native story (`215116.png`) uses a full-screen scene image, top translucent
  text box with native bitmap font, character name plate, and portrait.
- Native arcade route (`215124.png`, `215129.png`) uses the illustrated route
  map with stage nodes, route preview panel, `STAGE 1..5` list, and character
  artwork.
- Native versus splash (`215136.png`) uses large character artwork, `VERSUS`
  emblem, `PLEASE WAIT`, and full names.
- Current web implementation has custom story panels/map visuals that do not
  match these reference screens.

### Battle HUD and Effects

- Native battle HUD (`215312.png` and recording 2):
  - top row: character portraits, `1P/2P SCORE`, stage number, round timer,
    round number, character names, moon-style labels and icons;
  - under portraits: gold/red life bars and `GUARD` bars;
  - left/right: circular moon icons and `MAGIC CIRCUIT` gauges;
  - right side: `Hits` combo counter and damage number;
  - left side: `Reduce!` indicator;
  - bottom: percentage magic-circuit values and native framed gauges.
- Native effects in recording 2 include long slash arcs, blade trails,
  projectile/impact flashes, hit sparks, dust/impact bursts, and screen-space
  potion/effect overlays.
- Current web implementation uses custom HUD text/rectangles and renders PAT
  layers directly. `arc.pat` has a single `kusari02.bmp` texture and the web
  renderer can produce opaque white bars instead of native tinted/blended
  effect animation. PAT effect semantics, texture channel/alpha conventions,
  and HA6 effect linkage need a dedicated fidelity pass.

### Results and Training

- Native result (`215325.png`) is a full-screen illustrated `You Lose` screen
  with `Winner`, character name, oversized circular magic-circle graphics, and
  `PLEASE WAIT`.
- Training overlay (`215517.png`) freezes the battle behind the native
  translucent menu and keeps the HUD visible.

### Key Configuration and Input

- Native key configuration uses the game's Key Config screen and persisted
  `_KeyConfig.ini` `P0_Val00..P0_Val23` / `P1_Val00..P1_Val23` values.
- The extracted `System/_KeyConfig.ini` in this workspace is all zeroes, so the
  real default scancodes must be recovered from `MBAA.exe` / `MBAA-3.exe`
  decompilation or a native save file.
- Current web input is hardcoded in `updateBattleInputsFromHardware()`
  (`KeyW/S/A/D`, `KeyJ/K/L/I`; arrows and `Comma/Period/Slash/ShiftRight`), and
  the Key Config screen edits `OptionsStore.keyConfig` values that the battle
  input function never reads.

### Content Profile

- The current `starter` offline bundle contains only Arc (`arc.*`) and stage 1
  (`bg01`), because the starter selector intentionally limits content. The main
  menu still hardcodes `32 playable fighters` and `55 stages`, which is
  misleading.
- The full native roster/stage/effect fidelity requires the `full` profile (or
  a larger curated profile) and dynamic counts in any UI that displays counts.

## Current Code Hotspots

- `reconstruction/game/game.js`
  - `WIDTH = 640`, `HEIGHT = 480`, `FONT_FAMILY`, `MONO_FAMILY`
  - `drawTitle`, `drawMainMenu`, `drawVersusMenu`, `drawCharacterSelect`,
    `drawStageSelect`, `drawOptions`, `drawPause`, `drawCommandList`,
    `drawRanking`, `drawStory`, `drawBattleHud`, `drawResult`
  - hardcoded `32 playable fighters` / `55 stages` in `drawMainMenu`
  - `MENU_KEY_ACTIONS` and `updateBattleInputsFromHardware`
- `reconstruction/game/game.css` (canvas scaling, custom page chrome)
- `reconstruction/game/index.html` (custom header/footer/buttons)
- `reconstruction/src/game-content.ts` (native INI/menu/character/stage parsing)
- `reconstruction/src/game-transitions.ts` (screen/fade state; stale white fades
  during fast screen changes need cleanup)
- `reconstruction/src/animation.ts` (PAT sprite/layer extraction and effects)
- `reconstruction/scripts/build-offline-bundle.mjs` (`starter`/`full` profile
  selection; add `Movie/MBAA_OP.mpeg` to the full profile or a media root list)

## Reference Screenshot Index

| Reference | Native screen |
|---|---|
| `Screenshot 2026-12-17 214558.png` | Purple title / press start |
| `214658.png` | Crest / press any button |
| `214707.png` | Final title screen |
| `214719.png`, `214728.png`, `214733.png`, `214738.png` | Main Menu + Information panel |
| `214835.png` | Character Select |
| `214916.png` | Versus menu |
| `214940.png` | Options |
| `214952.png` | Ranking Records |
| `215001.png` | Network Mode select |
| `215028.png`, `215036.png` | Style Select panels |
| `215042.png`, `215048.png` | Color Select grid |
| `215116.png` | Story dialogue |
| `215124.png`, `215129.png` | Arcade route map / stage list |
| `215136.png` | Versus splash |
| `215140.png` | Command list / versus pre-battle |
| `215146.png` | Stage battle intro |
| `215312.png` | Battle HUD and hit effect |
| `215325.png` | You Lose / result |
| `215336.png` | Pause menu |
| `215341.png` | Command list |
| `215411.png`, `215422.png` | Stage Select overlay |
| `215517.png` | Training menu |

## Implemented Fidelity Pass

- The browser shell now renders at the native 800x600 logical size with no
  custom page header, footer, control legend, or HTML button chrome.
- Native `Menu_BG`, `opt_BG`, `csel_bg`, chain, portrait-sheet, character-art,
  floor-ring, ranking, gauge, face, stage-select, and command-list assets are
  composed into the title, main/versus menus, character/style/color select,
  stage select, options, key config, pause, training, command list, ranking,
  result, story, versus splash, and arcade route-map screens.
- Title/menu/header typography uses the shipped DejaVu Sans Condensed face,
  native bitmap logos/names, italic selection bars, native Information strips,
  and red gradient cursor treatment.
- The opening movie is transcoded once to `game/mbaa_op.webm` and plays before
  the title screen, skippable by click or key press.
- Battle presentation now uses native face plates, gold/red life bars, guard
  bars, moon icons, central timer dial, score/stage header, combo/damage and
  Reduce indicators, bottom magic-circuit gauges, round/FIGHT/K.O. overlays,
  PAT blend modes, a versus splash, and an arcade route map.
- Character selection uses the native six-column portrait grid, 1P/2P frames,
  full and secondary character artwork, Japanese/English name treatment,
  style/color overlays, stage-select character-select composition, animated
  scrolling chains, rotating magic-circle floor rings, live `_csel` idle
  previews, and six-column shell navigation.
- Battle input reads persisted `_KeyConfig` bindings and supports direct key
  capture in the key-config screen. Zero-value defaults follow the shipped
  Readme layout: P1 `WASD` + `C/V/B/F` (A/B/C/D), `E` Quick Action, `Q` Start;
  P2 `IJKL` + arrows A/B/C/D, `O` Quick Action, `U` Start. Character/stage
  selection also accepts the respective P1/P2 confirm buttons.
- Title phases, menu backgrounds, selection bars, option mascots, stage
  previews, rankings, and result emblems use live animated composition rather
  than static sheets. The game page references its own relative manifest and
  icons, removing development-path 404s.
- Offline release packaging copies the bundled font and opening movie into the
  app shell alongside the updated game files.
- Battle character loading now merges the base, reaction, style, and style
  reaction HA6 layers instead of compiling only the style override file. This
  restores idle/walk/guard frames, grounded foot anchoring, movement, pushboxes,
  attacks, and blocking at runtime.
- Audio now uses the retail BGM table for menus/options/select/result/stage
  themes, plays per-character `SeList` cues, and cancels the previous story
  voice before a new line or skipped scenery, preventing overlapping dialogue.
- Battle audio now maps attack `ATSU` indices and defender hit/guard/KO voice
  lines directly through each character's retail `SeList` descriptors instead
  of synthetic/guessed normal-SE substitutions. The pre-battle versus sequence
  is a two-phase animated intro (white character cut-in into dark VERSUS panel)
  that only skips on Start/confirm/cancel, and hitstun/proration now reset when
  the defender recovers while CPU attack patterns pause during hitstun and never
  combine movement input on attack frames.
