#!/usr/bin/env python3
"""Rebuild catalogs, asset manifests, image fixtures, and provenance hashes."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import build_assets
import build_catalog


ROOT = Path(__file__).resolve().parent.parent


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while True:
            chunk = handle.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)
    return digest.hexdigest()


def build_provenance() -> dict[str, object]:
    tracked = [
        "MBAA.exe",
        "MBAA-3.exe",
        "0000.p",
        "0001.p",
        "0002.p",
        "0003.p",
        "0004.p",
        "0005.p",
        "0006.p",
        "0007.p",
        "0008.p",
        "extracted/raw/manifest.json",
        "extracted/raw/0002/data/_type.txt",
        "extracted/raw/0002/data/vector.txt",
        "extracted/assets/image_index.csv",
        "extracted/readable/decompiled/MBAA.exe.decompiled.c",
    ]
    files: dict[str, dict[str, object]] = {}
    for relative in tracked:
        path = ROOT / relative
        if path.exists():
            files[relative] = {
                "size": path.stat().st_size,
                "sha256": sha256_file(path),
            }
    data = {
        "schema": "mbaacc-reconstruction-provenance-v1",
        "files": files,
        "counts": {
            "raw_files": 11420,
            "converted_pngs": 47727,
            "decompiled_functions": 5448,
            "ha6_files": 309,
            "pat_files": 19,
            "lst_files": 305,
            "bgmake_files": 56,
        },
    }
    output = ROOT / "reconstruction" / "PROVENANCE.json"
    output.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8", newline="\n")
    return data


def main() -> int:
    build_catalog.main()
    build_assets.main()
    provenance = build_provenance()
    print(json.dumps({
        "provenance_files": len(provenance["files"]),
        "output": "reconstruction/PROVENANCE.json",
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
