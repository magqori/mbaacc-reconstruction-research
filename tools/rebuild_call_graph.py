#!/usr/bin/env python3
"""Rebuild the catalog call graph from repaired-Ghidra evidence.

The authoritative direct-call graph and function layout are stored under
``reconstruction/catalog/evidence/`` (captured from the repaired Ghidra
project via ``tools/ghidra_scripts/ExportCalls.java``).  This compatibility
entry point delegates to the main catalog builder so split files, thunk
metadata, and call edges stay in sync.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path


sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_catalog  # noqa: E402


def main() -> int:
    build_catalog.main()
    graph = json.loads(
        (build_catalog.C_OUTPUT / "call_graph.json").read_text(encoding="utf-8")
    )
    self_edges = sum(1 for edge in graph["edges"] if edge["from"] == edge["to"])
    print(json.dumps({
        "functions": graph["node_count"],
        "edges": graph["edge_count"],
        "call_expressions": graph["call_expression_count"],
        "self_recursive_functions": self_edges,
        "unresolved_targets": len(graph["unresolved_targets"]),
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
