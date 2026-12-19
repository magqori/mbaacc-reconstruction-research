#!/usr/bin/env python3
"""CLI entry point for the full MBAA.exe function atlas builder."""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from atlas_analysis import build_rows
from atlas_writer import write_outputs


def main() -> int:
    rows = build_rows()
    payload = write_outputs(rows)
    print(f"wrote {len(rows)} labeled functions")
    print(json.dumps(payload["coverage"], indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
