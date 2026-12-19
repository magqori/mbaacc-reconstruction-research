# Metadata-Only Analysis Catalog

This directory is the public, metadata-only portion of the reverse-engineering
catalog. It preserves the useful map of the game binary without redistributing
the game or large amounts of extracted content.

## Included

- `functions.csv` — function address, signature, size, split metadata, and call
  counts
- `functions_labeled.csv` — semantic labels, subsystem, evidence summary,
  confidence, callers/callees, and port/test links for all 5,448 functions
- `call_graph.json`, `call_graph_edges.csv` — verified direct/thunk edges
- `key_functions.json` — curated high-value function crosswalk
- `function_atlas/` — curated crosswalk, hotspots, confidence register, and
  subsystem tables
- `positions.*`, `ui_markers.*`, `bgm_tracks.*`, and `*_summary.json` —
  structured layout/asset-reference metadata

## Intentionally Excluded

- `functions/` — per-function Ghidra pseudocode bodies
- `evidence/` — raw GhidraMCP/zword captures containing local paths and large
  decompilation excerpts
- `functions.json`, `functions_labeled.json` — large full records containing
  extracted string literals
- voice/audio/win-quote dumps containing dialogue text
- extracted images, audio, scripts, archives, and generated release chunks

Links in the preserved `function_atlas/` Markdown tables may point to files in
the omitted `functions/` directory. They are retained as historical references
and can be regenerated locally from a legally obtained binary with the tools in
this repository.

## Regeneration Inputs

Full regeneration requires a local Ghidra export and extracted corpus under the
project root. The relevant entry points are `tools/build_catalog.py`,
`tools/build_function_atlas.py`, `tools/build_positions_index.py`,
`tools/build_ui_markers.py`, `tools/build_voice_index.py`, and
`tools/collect_mcp_evidence.py`.
