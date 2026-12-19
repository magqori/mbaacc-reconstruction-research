# MBAACC Reconstruction Research

Research, tooling, and browser-oriented reconstruction code for *Melty Blood
Actress Again Current Code* formats and runtime behavior. This repository is a
public handoff snapshot of the technical knowledge gathered during the project:
archive and image decoders, HA6/PAT script parsing, a deterministic fight
simulation core, game-shell code, format notes, test harnesses, and
metadata-only reverse-engineering indexes.

## Public Snapshot Scope

This repository intentionally contains **no retail game payloads**. The
following were left out of the public tree:

- `.p` archives, retail executables/DLLs, patches, and extracted game data
- extracted images, audio, scripts, story text, win-quote transcripts, and
  voice indexes
- Ghidra decompiled function bodies and raw MCP evidence captures
- generated offline release bundles and screenshots/recordings from the
  commercial game
- local work directories, logs, and all credentials/account identifiers

The game and its assets remain the property of their respective rights holders.
This repository is for research, interoperability, preservation, and tooling;
it is not a distribution package for the game. Anyone extending it should use
their own legally obtained files and follow applicable law and platform terms.

## Start Here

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
- [`RESEARCH_TUTORIAL.md`](RESEARCH_TUTORIAL.md) — how to recreate the excluded
  local-only artifacts from your own legally obtained files
- [`reconstruction/REBUILD_PLAN.md`](reconstruction/REBUILD_PLAN.md) — phased
  roadmap and remaining work

## Local Use

The code expects a legally obtained copy of the game at the repository root when
full-corpus tools and tests are run. Raw data is regenerated locally with:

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

## License and Attribution

No license has been selected for this handoff snapshot. Add one before
redistributing the code if that is your intent. Game names, characters, and
related assets belong to their respective rights holders.
