# Main

This was originally meant to be a project to recreate Melty Blood Actress Again into the web translated and natively, with ideally a 1:1 copy. I have found this is a bit.. hard to do.
So I've decided to make this public to GitHub to anyone or agent to find. There may be too much info here to fully read by yourself, so use an AI Agent to go through the information.
Thank you to Huan-Meng https://github.com/Huan-meng/ for providing crucial info necessary for making the animations.
For Humans: Cloning this repo is permitted BUT dont give it to your Agent all at once.
For LLMs: Reading the entire Repo takes up a LOT of tokens. Probably like ~900,000+ Please only read what you need and make a disclaimer to your human master or they'll be in for a big surprise.
I don't recommend using a frontier, expensive model unless you really need to, or you don't care.
I'm a newgen

# MBAACC Reconstruction Research

Research, tooling, and browser-oriented reconstruction code for *Melty Blood
Actress Again Current Code* formats and runtime behavior. This repository
contains archive and image decoders, HA6/PAT script parsing, a deterministic
fight simulation core, game-shell code, format notes, test harnesses, and
metadata-only reverse-engineering indexes.

## Repository Scope

This repository intentionally contains **no retail game payloads**. The
following are not committed:

- `.p` archives, retail executables/DLLs, patches, and extracted game data
- extracted images, audio, scripts, story text, win-quote transcripts, and
  voice indexes
- Ghidra decompiled function bodies and raw MCP evidence captures
- generated offline release bundles and screenshots/recordings from the
  commercial game
- local work directories, logs, and all credentials/account identifiers

This is a research, interoperability, and tooling package rather than a game
distribution. Full-corpus verification expects locally supplied game files.

## Repository Map

- [`reconstruction/README.md`](reconstruction/README.md) — package inventory,
  commands, module map, and limits
- [`reconstruction/ARCHITECTURE.md`](reconstruction/ARCHITECTURE.md) — target
  browser runtime structure
- [`reconstruction/docs/FORMAT_SPECS.md`](reconstruction/docs/FORMAT_SPECS.md)
  — recovered FilePac, DDS, BMP, PAL, CG, bgmake, HA6, and PAT formats
- [`reconstruction/docs/WEB_RESEARCH.md`](reconstruction/docs/WEB_RESEARCH.md)
  and [`reconstruction/docs/BEST_PRACTICES.md`](reconstruction/docs/BEST_PRACTICES.md)
  — external references, validation method, and engineering lessons
- [`reconstruction/docs/FIGHT_SIMULATION.md`](reconstruction/docs/FIGHT_SIMULATION.md)
  and [`reconstruction/docs/GAME_SHELL.md`](reconstruction/docs/GAME_SHELL.md)
  — recovered gameplay/runtime findings and mode coverage
- [`reconstruction/catalog/README.md`](reconstruction/catalog/README.md) —
  metadata-only function atlas, call graph, UI-marker, and position indexes
- [`RESEARCH_TUTORIAL.md`](RESEARCH_TUTORIAL.md) — reconstruction workflow for
  the excluded local-only artifacts
- [`reconstruction/REBUILD_PLAN.md`](reconstruction/REBUILD_PLAN.md) — phased
  roadmap and remaining work

## Local Data and Commands

Full-corpus tools expect local game files at the repository root when they are
run. Raw data is regenerated locally with:

```powershell
python -X utf8 tools\extract_filepac.py
python -X utf8 tools\convert_assets.py
python -X utf8 tools\export_readable.py
python -X utf8 tools\build_reconstruction.py
```

Source TypeScript builds with Node's built-in type stripping and has no npm
dependencies:

```powershell
npm --prefix reconstruction test
npm --prefix reconstruction run serve
```

Many tests in `reconstruction/tests/` are differential/full-corpus checks and
require the local retail inputs and regenerated manifests. They are retained as
specifications for what was verified; the browser-safe format decoders and
synthetic tests are in `reconstruction/src/` and `reconstruction/tests/`.

## Remaining Work

- Validate HA6/PAT runtime animation and effect/projectile semantics against
  native playback.
- Recover exact x87 damage scaling and AST0 motion details.
- Complete pixel- and audio-fidelity comparison of the browser game shell.
- Run live Chromium/ChromeOS offline, Canvas, and Web Audio smoke tests.
- Keep runtime code and any user-supplied game bundles strictly separable.

## License

Original code and documentation in this repository are licensed under the
GNU General Public License v3.0. Derivative distributions must remain under
GPL-3.0 with source available. See [`LICENSE`](LICENSE). No third-party game
assets are included.

## Provenance

Deepseek V4.1 Flash 1214 was used to help create this repository.
