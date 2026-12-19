# Phase 5 Game Shell, Modes, and Content

Phase 5 turns the format/runtime layers into a complete offline versus flow with
the extracted roster, stages, menus, story scenes, audio buses, transitions,
persistence, results, rankings, and replays.

## Implemented Modules

| Module | Responsibility |
|---|---|
| `src/game-content.ts` | Parsers for `Information/*.ini`, `System/_KeyConfig.ini`, `_App.ini`, `charaselect.txt`, `BgList.ini`, story tables, story scripts, win quotes, command lists, and `staffroll.txt`; manifest archive-preference lookup; character/stage/story asset registries |
| `src/game-options.ts` | Exact retail option labels and choices, defaults, validation, cycling, resolution/win/timer/damage helpers, `OptionsStore` with injectable storage, schema versioning, reset/import/export, and 4x24 key-config persistence |
| `src/game-transitions.ts` | Deterministic black/white fades, story `EF` effects, screen transitions, coverage alpha, and overlay state |
| `src/audio-mixer.ts` | Master + BGM/SE/voice/UI gain buses, option volume application, crossfading BGM, ducking, loop scheduling, decoded playback, and lifecycle tracking |
| `src/game-records.ts` | Arcade score calculation, ranked local records, 16 replay slots with hash verification, export/import, and corruption recovery |
| `src/story.ts` | Strict story table/script parser, 39-opcode parser coverage, dialogue blocks, deterministic `StoryPlayer` interpreter, `ArcadeSession`, script/win-quote candidate resolution |
| `src/game-shell.ts` | Pure state machine for title/main menu/versus menu/character select/stage select/options/key config/training/ranking/replay select/story/battle/pause/command list/result/credits/game over/continue |
| `game/` | Canvas 2D browser shell with extracted UI/logos/portraits/stage previews/faces/windows/result art, keyboard/gamepad/pointer controls, Web Audio mixer integration, and fixed-step battle loop |

All TypeScript modules are browser-safe and exported through `src/index.ts`.

## Content Coverage

- `charaselect.txt` contains 40 character slots after comment filtering:
  - 32 selectable fighters: every one resolves a CG sprite pack, PAL palette,
    base HA6, three style HA6 candidates (Crescent/Full/Half), csel portrait,
    csel preview CG/HA6/palette, and command files where present.
  - Six boss-rush variants (`B_AKIHA`, `B_MIYAKO`, `B_WARAKIA`, `B_AOKO`,
    `B_WLEN`, `B_MECH_AND_KOHAKU`) reuse base fighter CG packs with their own
    palettes and HA6 scripts.
  - `G_AKIHA` is a giant slot with `g_akiha.HA6`/`g_akiha.pat` and a shared
    `akiha.cg`/`akiha.pal` source; it is not selectable in versus.
  - `G_CHAOS` has no playable CG/PAL/HA6/PAT in the extracted retail data and
    is retained as an explicitly unavailable reserved slot.
- All 55 `BgList.ini` entries with data files resolve to bgmake `.dat` records;
  every selectable stage is exposed (52 have `stsel_view` preview tiles,
  including stage 44/giant; stages 55, 57, 58 fall back to stage renders).
- Story content parses 38 table files (221 tables, 1,993 stage rows) and 343
  scripts across `0007.p`/`0008.p` (14,518 commands, 4,031 dialogue blocks,
  39 observed opcodes). English `0008.p` scripts win over `0007.p` where both
  exist; Japanese 0007 scripts are used as fallback.
- Every selectable character passes an acceptance test that decodes its CG
  pack, compiles its 1,000 HA6 animations, and steps a deterministic
  `FightSimulation` against the retail arc/arc config.

## Options

Option names and choices are recovered from `OptionInfo.ini` and the adjacent
PE `.rdata` strings referenced by `FUN_0042ffa0`:

- Difficulty: `EASIEST`, `EASY`, `NORMAL`, `HARD`, `HARDEST`
- Damage level: `LOWEST`, `LOW`, `HIGH`, `HIGHEST`
- Win counts (arcade/versus): `1`..`4`
- Timer speed: `INFINITY`, `SLOW`, `NORMAL`, `FAST`, `FASTEST`
- BGM/SE volume: `OFF` plus `1`..`20`
- Stage animation: `OFF`/`ON`
- Character filter: `EDGE`/`FULL`/`LINEAR`
- Replay save: `MANUAL`/`AUTO`
- View FPS: `OFF`/`ON`; Frame rate: `NORMAL`/`1/2`
- Aspect ratio: `4:3`, `16:9`, `16:10`, `5:4`, `15:9`
- Screen filter: `OFF`/`ON`; Screen mode: `FULL SCREEN`/`WINDOW`
- Resolution: browser list including the live `800x600` default

`OptionsStore` persists options and key config as a versioned JSON document in
`localStorage` (or injected memory storage). Invalid/corrupt documents recover
to defaults without throwing.

## Game Flows

### Versus

Title → Main Menu → Versus (`PLAYER VS PLAYER`, `PLAYER VS CPU`, `CPU VS CPU`,
`REPLAYS`) → Player 1 character/style/palette → Player 2 character/style/
palette → Stage Select → fixed 60 Hz battle → Result.

- Character select supports all 32 selectable fighters, 3 styles, 64 palette
  slots (clamped by PAL row count), animated `_csel` previews, and click/touch
  selection.
- Stage select exposes all 55 selectable stages with extracted preview/name
  tiles and a live background render of the selected stage.
- Results load the winner's retail win quote (`story/battle/<char>_win.txt`),
  ship extracted `win_AA` art, and offer Once Again, Save Replay, Character
  Select, and Return to Title.
- Replays are recorded by the Phase 4 `ReplayRecorder`, hashed, saved into one
  of 16 local slots, listed with character/stage metadata, and replayed through
  `ReplayPlayer`.

### Arcade

Arcade character select loads `<character>_table.txt`, chooses a deterministic
route table, and walks every stage row:

- Fixed `scriptFlag >= 0` stages resolve `<char><stage>` scripts (English
  0008 preferred), with boss-rush and `shiki_boss` candidate variants.
- `_start` and `_ending` scripts use the original naming conventions; endings
  lead into the extracted staff-roll credits and persist an arcade ranking.
- Win quotes use the opponent/fixed-CPU selectors from `*_win.txt`.
- Missing non-roster fight-table slots (for example the uncatalogued Osiris
  slot 82 in `boss_rash_table.txt`) are skipped explicitly instead of launching
  a broken fighter.

### Training

Training uses an endless round timer, character/stage selection, a menu backed
by `Training.ini` choices (enemy status/action/defense/recovery, player
life/meter/guard/counter/critical settings, attack/input/status/replay display,
dummy recording slot/state), a 14-row scrollable menu, KO round reset, command
list access, and character-select return.

### Story Screen

`StoryPlayer` executes the retail scene script with blocking waits/fades and
advance-controlled dialogue. The browser renderer draws:

- Stage background via `GB`/background id and `bgmake` images
- Face portraits via `FC`/`FS` and `story/st_face/st_faceNN_MM`
- Name plates via `story/st_name/st_name00_NN`
- Dialogue window via `story/window/window01`/`st_win00`
- Text wrapping, speaker dimming, `QS`/`QE` shake, `EF` white/black fades,
  `WD`/`XW` window growth/fade, `SE` voice/sound, and `BP` BGM
- Ending staff roll from `grp/ending/staffroll.txt` and extracted ending art

## Browser App

Serve from the project root:

```powershell
npm --prefix reconstruction run serve
```

Open `http://127.0.0.1:8000/reconstruction/game/` (or `/`, which redirects
there). The existing Phase 3 asset/animation viewer remains at
`http://127.0.0.1:8000/reconstruction/demo/`.

### Controls

- Menus: Arrows/WASD move, Enter/Space/Z/C or P1 Start (`Q`) confirm,
  Escape/Backspace/X cancel.
- Character select: P1 uses WASD and confirms with `C`; P2 uses `IJKL` and
  confirms with `←` after P1 locks. `[`/`]` cycle style, `R`/`T` cycle color,
  Tab switches player, and portraits are clickable.
- Official battle P1 layout: `WASD` direction, `C`/`V`/`B`/`F` = A/B/C/D,
  `E` = Quick Action, `Q` = Start.
- Official battle P2 layout: `I`/`K`/`J`/`L` = Up/Down/Left/Right,
  `←`/`↓`/`→`/`↑` = A/B/C/D, `O` = Quick Action, `U` = Start.
- `Q`/`U`/`P`/Enter/Escape pause; F1 toggles hitbox debug; F2 skips the current
  story scene.
- Gamepads: first pad controls P1, second pad P2 in battle; first pad navigates
  menus.

The game reads `Information/*.ini` and `System/_KeyConfig.ini` from the project
root when served, with the official keyboard layouts above as zero-value
fallbacks. The Key Config screen captures pressed keys directly.

## Known Gaps

- The original executable's exact resolution enumeration is generated by the
  display backend; the browser option list is an explicit practical list with
  the live 800x600 default.
- Some secondary story command visual semantics (`AF`, `FG`, `FW`, `WS`, `WT`,
  `YS`, `GW`, and background `XH` composition) are preserved as deterministic
  effect metadata rather than pixel-identical original renderer effects.
- `G_CHAOS` is retained as a reserved non-selectable slot because the retail
  extraction has no playable `.cg`/`.pal`/`.HA6`/`.pat` for that slot.
- `boss_rash_table.txt` includes an Osiris slot 82 that is absent from
  `charaselect.txt` and the manifest; the arcade shell skips it cleanly.
- Headless Edge smoke testing captured title, menus, character/stage select,
  options, training, story, battle, and pause with zero runtime exceptions;
  full interactive battle→result/arcade completion, live Chromium/ChromeOS
  canvas comparison, and native Web Audio output still need to be recorded.
