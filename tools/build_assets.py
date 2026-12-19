#!/usr/bin/env python3
"""Build the asset manifest and differential image-reference fixtures."""

from __future__ import annotations

import collections
import csv
import hashlib
import json
import math
import struct
import wave
from pathlib import Path
from typing import Any

import convert_assets as ca


ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "extracted" / "raw"
ASSETS = ROOT / "extracted" / "assets"
READABLE = ROOT / "extracted" / "readable"
OUT = ROOT / "reconstruction"


def normalized(path: str) -> str:
    return path.replace("\\", "/")


def classify_extension(extension: str, is_bgmake: bool) -> str:
    if extension == ".wav":
        return "audio_wav"
    if extension == ".ogg":
        return "audio_ogg"
    if extension == ".png":
        return "image_native_png"
    if extension == ".dds":
        return "image_dds"
    if extension == ".bmp":
        return "image_bmp"
    if extension == ".pal":
        return "image_pal"
    if extension == ".cg":
        return "sprite_pack_cg"
    if extension == ".dat" and is_bgmake:
        return "bgmake_dat"
    if extension == ".dat":
        return "data_dat"
    if extension == ".ha6":
        return "script_ha6"
    if extension == ".pat":
        return "script_pat"
    if extension == ".lst":
        return "name_list_lst"
    if extension in (".txt", ".ini", ".~txt"):
        return "text"
    if extension in (".wmt", ".cfx", ".fnt", ".ct", ".cpf", ".db", ".tmp", ".inf", ".exe"):
        return "binary_data"
    return "other"


def read_audio_info(path: Path, extension: str, size: int) -> dict[str, Any] | None:
    if extension == ".wav":
        try:
            with wave.open(str(path), "rb") as handle:
                channels = handle.getnchannels()
                sample_rate = handle.getframerate()
                bits = handle.getsampwidth() * 8
                frames = handle.getnframes()
                return {
                    "format": "wav",
                    "valid": True,
                    "channels": channels,
                    "sample_rate": sample_rate,
                    "bits_per_sample": bits,
                    "frames": frames,
                    "duration_seconds": round(frames / sample_rate, 6) if sample_rate else 0,
                }
        except Exception as exc:
            return {"format": "wav", "valid": False, "error": str(exc)}
    if extension == ".ogg":
        try:
            with path.open("rb") as handle:
                header = handle.read(256)
            info: dict[str, Any] = {
                "format": "ogg",
                "valid": header[:4] == b"OggS",
                "size": size,
            }
            marker = header.find(b"\x01vorbis")
            if marker >= 0 and marker + 16 <= len(header):
                channels = header[marker + 11]
                sample_rate = struct.unpack_from("<I", header, marker + 12)[0]
                info["channels"] = channels
                info["sample_rate"] = sample_rate
            return info
        except Exception as exc:
            return {"format": "ogg", "valid": False, "error": str(exc)}
    return None


def find_readable_outputs(archive_stem: str, relative_path: str) -> list[str]:
    rel_with_archive = f"{archive_stem}/{relative_path}"
    candidates = [
        f"lists/{rel_with_archive}.txt",
        f"ha6/{rel_with_archive}.txt",
        f"pat/{rel_with_archive}.txt",
        f"pat/{rel_with_archive}.patterns.json",
        f"text/{rel_with_archive}.utf8.txt",
        f"misc/{rel_with_archive}.txt",
    ]
    found: list[str] = []
    for candidate in candidates:
        if (READABLE / candidate).exists():
            found.append(f"extracted/readable/{candidate}")
    return found


def build_asset_manifest() -> dict[str, Any]:
    raw_manifest = json.loads((RAW / "manifest.json").read_text(encoding="utf-8"))
    bgmake_reports = json.loads(
        (READABLE / "bgmake" / "bgmake_index.json").read_text(encoding="utf-8")
    )
    bgmake_by_file = {normalized(item["file"]): item for item in bgmake_reports}

    image_rows: list[dict[str, str]] = []
    with (ASSETS / "image_index.csv").open("r", encoding="utf-8", newline="") as handle:
        image_rows.extend(csv.DictReader(handle))
    images_by_source: dict[str, list[dict[str, str]]] = collections.defaultdict(list)
    for row in image_rows:
        images_by_source[normalized(row["source"])].append(row)

    files: list[dict[str, Any]] = []
    category_counts: collections.Counter[str] = collections.Counter()
    extension_counts: collections.Counter[str] = collections.Counter()
    archive_counts: collections.Counter[str] = collections.Counter()
    archive_bytes: collections.Counter[str] = collections.Counter()
    converted_image_count = 0

    for record in raw_manifest["files"]:
        archive = record["archive"]
        archive_stem = Path(archive).stem
        relative_path = normalized(record["path"])
        rel_with_archive = f"{archive_stem}/{relative_path}"
        raw_path = RAW / archive_stem / Path(*relative_path.split("/"))
        extension = raw_path.suffix.lower()
        is_bgmake = False
        if extension == ".dat" and raw_path.exists():
            with raw_path.open("rb") as handle:
                is_bgmake = handle.read(8) == b"bgmake\x00\x00"
        category = classify_extension(extension, is_bgmake)
        category_counts[category] += 1
        extension_counts[extension or "(none)"] += 1
        archive_counts[archive] += 1
        archive_bytes[archive] += int(record["size"])

        image_matches = images_by_source.get(rel_with_archive, [])
        if is_bgmake:
            image_matches = images_by_source.get(f"{rel_with_archive}!cg", [])
        converted_pngs = [
            {
                "path": f"extracted/assets/{normalized(row['png'])}",
                "name": row["name"],
                "category": row["category"],
                "width": int(row["width"]),
                "height": int(row["height"]),
            }
            for row in image_matches
        ]
        converted_image_count += len(converted_pngs)

        entry: dict[str, Any] = {
            "archive": archive,
            "index": record["index"],
            "path": relative_path,
            "raw_file": f"extracted/raw/{rel_with_archive}",
            "size": int(record["size"]),
            "sha256": record["sha256"],
            "extension": extension or "(none)",
            "category": category,
            "converted_pngs": converted_pngs,
            "readable_outputs": find_readable_outputs(archive_stem, relative_path),
        }
        if is_bgmake:
            report = bgmake_by_file.get(rel_with_archive)
            if report:
                entry["bgmake"] = {
                    "secondary_offset": report["secondary_offset"],
                    "secondary_size": report["secondary_size"],
                    "cg_offset": report["cg_offset"],
                    "cg_size": report["cg_size"],
                    "string_count": len(report.get("strings", [])),
                }
                entry["readable_outputs"] = sorted(set(entry["readable_outputs"] + [
                    "extracted/readable/bgmake/bgmake_index.json",
                ]))
        audio_info = read_audio_info(raw_path, extension, int(record["size"])) if raw_path.exists() else None
        if audio_info is not None:
            entry["audio"] = audio_info
        files.append(entry)

    summary = {
        "total_files": len(files),
        "total_bytes": sum(item["size"] for item in files),
        "converted_image_links": converted_image_count,
        "category_counts": dict(sorted(category_counts.items())),
        "extension_counts": dict(sorted(extension_counts.items())),
        "archive_counts": dict(sorted(archive_counts.items())),
        "archive_bytes": dict(sorted(archive_bytes.items())),
    }
    manifest = {
        "format": "mbaacc-asset-manifest-v1",
        "provenance": "generated from extracted/raw/manifest.json, image_index.csv, and readable/",
        "summary": summary,
        "files": files,
    }
    (OUT / "assets").mkdir(parents=True, exist_ok=True)
    (OUT / "assets" / "asset_manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (OUT / "assets" / "asset_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    fieldnames = [
        "archive", "path", "size", "sha256", "extension", "category",
        "converted_png_count", "converted_pngs", "readable_outputs", "audio_info",
    ]
    with (OUT / "assets" / "asset_manifest.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        for entry in files:
            writer.writerow({
                "archive": entry["archive"],
                "path": entry["path"],
                "size": entry["size"],
                "sha256": entry["sha256"],
                "extension": entry["extension"],
                "category": entry["category"],
                "converted_png_count": len(entry["converted_pngs"]),
                "converted_pngs": ";".join(item["path"] for item in entry["converted_pngs"]),
                "readable_outputs": ";".join(entry["readable_outputs"]),
                "audio_info": json.dumps(entry.get("audio"), ensure_ascii=False) if entry.get("audio") else "",
            })
    return summary


def rgba_sha256(rgba: bytes) -> str:
    return hashlib.sha256(rgba).hexdigest()


def png_paths_for(source: str) -> list[str]:
    rows: list[dict[str, str]] = []
    with (ASSETS / "image_index.csv").open("r", encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            if normalized(row["source"]) == source:
                rows.append(row)
    return [f"extracted/assets/{normalized(row['png'])}" for row in rows]


def build_dds_fixtures() -> dict[str, Any]:
    variants: dict[str, tuple[int, str]] = {}
    for path in sorted(RAW.rglob("*.dds")):
        with path.open("rb") as handle:
            header = handle.read(128)
        if len(header) < 128:
            continue
        hdr = struct.unpack_from("<31I", header, 4)
        pf = hdr[18:26]
        fourcc = struct.pack("<I", pf[2])
        bits, rmask, gmask, bmask, amask = pf[3:8]
        if fourcc == b"\x00\x00\x00\x00":
            key = f"rgba32_0x{rmask:08x}_0x{gmask:08x}_0x{bmask:08x}_0x{amask:08x}"
        else:
            key = fourcc.decode("ascii", errors="replace")
        size = path.stat().st_size
        current = variants.get(key)
        rel = path.relative_to(RAW).as_posix()
        if current is None or (size, rel) < current:
            variants[key] = (size, rel)
    result: dict[str, Any] = {}
    for key, (_, rel) in sorted(variants.items()):
        path = RAW / Path(*rel.split("/"))
        width, height, rgba = ca.decode_dds(path)
        result[key] = {
            "kind": "dds",
            "variant": key,
            "file": rel,
            "width": width,
            "height": height,
            "rgba_sha256": rgba_sha256(rgba),
            "pngs": png_paths_for(rel),
        }
    return result


def build_bmp_fixtures() -> dict[str, Any]:
    variants: dict[str, tuple[int, str]] = {}
    for path in sorted(RAW.rglob("*.bmp")):
        with path.open("rb") as handle:
            header = handle.read(54)
        if len(header) < 54:
            continue
        bpp = struct.unpack_from("<H", header, 28)[0]
        size = path.stat().st_size
        rel = path.relative_to(RAW).as_posix()
        key = f"bpp{bpp}"
        current = variants.get(key)
        if current is None or (size, rel) < current:
            variants[key] = (size, rel)
    result: dict[str, Any] = {}
    for key, (_, rel) in sorted(variants.items()):
        path = RAW / Path(*rel.split("/"))
        width, height, rgba = ca.decode_bmp(path)
        result[key] = {
            "kind": "bmp",
            "variant": key,
            "file": rel,
            "width": width,
            "height": height,
            "rgba_sha256": rgba_sha256(rgba),
            "pngs": png_paths_for(rel),
        }
    return result


def build_pal_fixture() -> dict[str, Any]:
    candidates = sorted(RAW.rglob("*.pal"), key=lambda p: (p.stat().st_size, p.as_posix()))
    path = candidates[0]
    rel = path.relative_to(RAW).as_posix()
    width, height, rgba = ca.convert_pal(path)
    return {
        "kind": "pal",
        "file": rel,
        "width": width,
        "height": height,
        "rgba_sha256": rgba_sha256(rgba),
        "pngs": png_paths_for(rel),
    }


def cg_digest(data: bytes, label: str) -> dict[str, Any]:
    reader = ca.CgReader(data, label)
    slot_modes: dict[int, int] = {}
    for slot, record_offset in enumerate(reader.slots):
        if record_offset < 0 or record_offset + 0x48 > len(data):
            continue
        mode = struct.unpack_from("<I", data, record_offset + 0x20)[0]
        if mode == 0xFFFFFFFF or mode > 5:
            continue
        slot_modes[slot] = mode
    digest = hashlib.sha256()
    samples: dict[int, dict[str, Any]] = {}
    count = 0
    modes_seen: set[int] = set()
    for slot, name, width, height, rgba in reader.iter_sprites():
        mode = slot_modes.get(slot, -1)
        modes_seen.add(mode)
        rgba_digest = hashlib.sha256(rgba).digest()
        digest.update(struct.pack("<I", slot))
        digest.update(name.encode("utf-8"))
        digest.update(b"\x00")
        digest.update(struct.pack("<II", width, height))
        digest.update(struct.pack("<B", mode & 0xFF))
        digest.update(rgba_digest)
        if mode not in samples:
            samples[mode] = {
                "slot": slot,
                "name": name,
                "width": width,
                "height": height,
                "mode": mode,
                "rgba_sha256": rgba_digest.hex(),
            }
        count += 1
    return {
        "sprite_count": count,
        "modes": sorted(modes_seen),
        "overall_sha256": digest.hexdigest(),
        "samples": [samples[mode] for mode in sorted(samples)],
    }


def build_cg_fixtures() -> dict[str, Any]:
    candidates = [
        "0002/data/_csel/csel_nechaos.cg",
        "0002/data/kohaku_m.cg",
    ]
    result: dict[str, Any] = {}
    for rel in candidates:
        path = RAW / Path(*rel.split("/"))
        if not path.exists():
            continue
        data = path.read_bytes()
        entry = cg_digest(data, rel)
        entry.update({
            "kind": "cg",
            "file": rel,
            "byte_size": len(data),
            "png_count": len(png_paths_for(rel)),
        })
        result[rel] = entry
    return result


def build_bgmake_fixture() -> dict[str, Any]:
    reports = json.loads(
        (READABLE / "bgmake" / "bgmake_index.json").read_text(encoding="utf-8")
    )
    candidates = [
        item for item in reports
        if int(item.get("cg_size") or 0) > 0
        and int(item.get("cg_offset") or 0) + int(item.get("cg_size") or 0) <= int(item["size"])
    ]
    candidates.sort(key=lambda item: (int(item["size"]), item["file"]))
    selected = candidates[0]
    rel = normalized(selected["file"])
    path = RAW / Path(*rel.split("/"))
    data = path.read_bytes()
    cg_offset = int(selected["cg_offset"])
    cg_size = int(selected["cg_size"])
    cg_bytes = data[cg_offset : cg_offset + cg_size]
    sprites = cg_digest(cg_bytes, rel + "!cg")
    return {
        "kind": "bgmake",
        "file": rel,
        "size": len(data),
        "secondary_offset": int(selected["secondary_offset"]),
        "secondary_size": int(selected["secondary_size"]),
        "cg_offset": cg_offset,
        "cg_size": cg_size,
        "strings": selected.get("strings", [])[:50],
        "string_count": len(selected.get("strings", [])),
        "sprites": sprites,
        "png_count": len(png_paths_for(rel + "!cg")),
    }


def build_fixtures() -> dict[str, Any]:
    fixtures = {
        "schema": "mbaacc-image-reference-v1",
        "dds": build_dds_fixtures(),
        "bmp": build_bmp_fixtures(),
        "pal": build_pal_fixture(),
        "cg": build_cg_fixtures(),
        "bgmake": build_bgmake_fixture(),
    }
    fixtures_dir = OUT / "tests" / "fixtures"
    fixtures_dir.mkdir(parents=True, exist_ok=True)
    (fixtures_dir / "image_reference.json").write_text(
        json.dumps(fixtures, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return {
        "dds_variants": len(fixtures["dds"]),
        "bmp_variants": len(fixtures["bmp"]),
        "cg_files": len(fixtures["cg"]),
        "bgmake": fixtures["bgmake"]["file"],
    }


def main() -> int:
    summary = build_asset_manifest()
    fixture_summary = build_fixtures()
    print(json.dumps({
        "asset_manifest": {
            "total_files": summary["total_files"],
            "total_bytes": summary["total_bytes"],
            "converted_image_links": summary["converted_image_links"],
            "categories": summary["category_counts"],
        },
        "fixtures": fixture_summary,
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
