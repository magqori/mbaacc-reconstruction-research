#!/usr/bin/env python3
"""Build the complete UI-marker asset index with code/decompilation references."""

from __future__ import annotations

import collections
import csv
import hashlib
import json
import re
from pathlib import Path

from ui_marker_rules import classify_marker, group_key


ROOT = Path(__file__).resolve().parent.parent
RECON = ROOT / "reconstruction"
CATALOG = RECON / "catalog"
DOCS = RECON / "docs"
FUNCTION_DIR = CATALOG / "functions"
GAME_JS = RECON / "game" / "game.js"

ARCHIVE_PRECEDENCE = ["0008.p", "0003.p", "0005.p", "0002.p", "0007.p", "0000.p", "0004.p", "0006.p", "0001.p"]
LOOSE_UI_FILES = [
    "charaselect.txt", "font.fnt", "fontl.fnt", "fonts.fnt", "_sysfont.ini", "_FinishList.txt",
    "Information/GameMenuInfo.ini", "Information/OptionInfo.ini", "Information/PauseInfo.ini",
    "Information/Training.ini", "Information/VSResultInfo.ini", "Information/NetVSSelect.ini",
    "Information/NetVSSelectWord.ini", "Information/NetVSKillInfoWord.ini",
    "System/_App.ini", "System/_KeyConfig.ini", "System/_AAGameData.dat", "System/_AAPlayData.dat",
    "System/_Sysinfo.txt", "System/HeaderRepDummy.txt", "System/HeaderReplayVS.txt", "System/HeaderReplayNetVS.txt",
]


def slug(text: str) -> str:
    # Preserve dot and tilde so names such as `_cl_arc_0.txt` and `_cl_arc_0.~txt`
    # produce distinct marker ids.
    return re.sub(r"[^a-z0-9.~]+", "_", text.lower()).strip("_")


def preferred(records: list[dict]) -> dict:
    for archive in ARCHIVE_PRECEDENCE:
        for record in records:
            if record.get("archive", "").lower() == archive.lower():
                return record
    return records[0]


def is_marker_path(path: str) -> bool:
    low = path.lower()
    return (
        low.startswith("grp/")
        or low.startswith("story/st_face/")
        or low.startswith("story/st_name/")
        or low.startswith("story/window/")
        or low.startswith("story/ac_face/")
    )


def load_markers() -> tuple[list[dict], dict]:
    manifest = json.loads((RECON / "assets" / "asset_manifest.json").read_text(encoding="utf-8"))["files"]
    grouped: dict[str, list[dict]] = collections.defaultdict(list)
    for record in manifest:
        if is_marker_path(record["path"]):
            grouped[record["path"]].append(record)
    raw_record_count = sum(len(records) for records in grouped.values())
    loose_records: dict[str, dict] = {}
    for rel in LOOSE_UI_FILES:
        path = ROOT / rel
        if not path.is_file():
            continue
        data = path.read_bytes()
        loose_records[rel] = {
            "archive": "(loose-file)", "index": None, "path": rel, "raw_file": rel, "size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(), "extension": path.suffix.lower(), "category": "text" if path.suffix.lower() in (".ini", ".txt") else "binary_data",
            "converted_pngs": [], "readable_outputs": [],
        }
        grouped[rel].append(loose_records[rel])
    return [{"path": path, "records": records} for path, records in sorted(grouped.items())], {
        "manifest_records": len(manifest),
        "marker_raw_records": raw_record_count,
        "loose_ui_files": len(loose_records),
        "unique_marker_paths": len(grouped),
    }


def load_binary_corpus() -> tuple[list[tuple[str, str]], dict[str, str]]:
    """Return (address, lowercased split text) and address->label."""
    labeled_payload = json.loads((CATALOG / "functions_labeled.json").read_text(encoding="utf-8"))
    labels = {row["address"]: row["label"] for row in labeled_payload["functions"]}
    corpus: list[tuple[str, str]] = []
    split_files = {p.name.split("_", 1)[0]: p for p in FUNCTION_DIR.iterdir() if p.is_file()}
    for address in sorted(split_files):
        text = split_files[address].read_text(encoding="utf-8", errors="ignore").lower().replace("\\", "/")
        corpus.append((address, text))
    return corpus, labels


def build_folder_function_index(corpus: list[tuple[str, str]], markers: list[dict]) -> dict[str, list[str]]:
    folders = {marker["path"].rsplit("/", 1)[0].lower() for marker in markers if "/" in marker["path"]}
    # Add short grp tokens for root-level files and group folders.
    tokens: set[str] = set()
    for folder in folders:
        tokens.add(folder)
        if folder.startswith("grp/"):
            tokens.add(folder.split("/", 2)[1] if folder.count("/") >= 2 else folder)
    result: dict[str, list[str]] = collections.defaultdict(list)
    for address, text in corpus:
        for token in tokens:
            token_l = token.lower()
            if len(token_l) < 4:
                continue
            if token_l in text:
                result[token_l].append(address)
    return result


def browser_reference_map(markers: list[dict]) -> dict[str, dict]:
    text = GAME_JS.read_text(encoding="utf-8")
    lines = text.splitlines()
    lowered = text.lower()
    result: dict[str, dict] = {}
    for marker in markers:
        path = marker["path"]
        stem = Path(path).stem.lower()
        family = re.sub(r"\d+", "", stem).rstrip("_")
        exact = len(stem) >= 4 and stem in lowered
        family_match = (not exact) and len(family) >= 4 and family in lowered
        needle = stem if exact else family if family_match else ""
        scope = "exact" if exact else "family" if family_match else "none"
        ref_lines: list[int] = []
        if needle:
            ref_lines = [index for index, line in enumerate(lines, 1) if needle in line.lower()][:4]
        result[path] = {
            "scope": scope,
            "needle": needle,
            "lines": ref_lines,
        }
    return result


def classify_decomp_reference(marker: dict, folder_index: dict[str, list[str]], corpus_lookup: dict[str, str], labels: dict[str, str]) -> tuple[str, list[str]]:
    path = marker["path"]
    stem = Path(path).stem.lower()
    folder = path.rsplit("/", 1)[0].lower() if "/" in path else ""
    candidates: list[str] = []
    for key in (folder, folder.split("/", 1)[1] if folder.startswith("grp/") else ""):
        if key and key in folder_index:
            candidates.extend(folder_index[key])
    candidates = sorted(set(candidates))
    if not candidates and len(stem) >= 5:
        candidates = [address for address, text in corpus_lookup.items() if stem in text][:8]
    exact = [address for address in candidates if len(stem) >= 5 and stem in corpus_lookup[address]]
    chosen = exact[:6] if exact else candidates[:4]
    scope = "exact" if exact else "group" if candidates else "none"
    return scope, chosen


def build_markers() -> tuple[list[dict], dict]:
    marker_sources, load_summary = load_markers()
    corpus, labels = load_binary_corpus()
    corpus_lookup = dict(corpus)
    markers: list[dict] = []
    for source in marker_sources:
        path = source["path"]
        records = source["records"]
        record = preferred(records)
        pngs = []
        for candidate in records:
            pngs.extend(candidate.get("converted_pngs", []))
        dimensions = None
        if pngs:
            dimensions = {"width": pngs[0]["width"], "height": pngs[0]["height"]}
        extension = record.get("extension") or Path(path).suffix.lower()
        category = record.get("category", "other")
        screen, marker_type, role, rule_id = classify_marker(path, category, extension)
        group = group_key(path)
        marker = {
            "path": path,
            "group": group,
            "screen": screen,
            "marker_type": marker_type,
            "role": role,
            "rule_id": rule_id,
            "category": category,
            "extension": extension,
            "archive": record.get("archive", ""),
            "sha256": record.get("sha256", ""),
            "size": record.get("size", 0),
            "raw_file": record.get("raw_file", ""),
            "dimensions": dimensions,
            "converted_png": pngs[0]["path"] if pngs else None,
            "converted_png_count": len(pngs),
            "variants": [
                {"archive": item.get("archive"), "sha256": item.get("sha256"), "size": item.get("size"), "raw_file": item.get("raw_file")}
                for item in records
            ],
        }
        markers.append(marker)

    folder_index = build_folder_function_index(corpus, markers)
    browser_refs = browser_reference_map(markers)
    for marker in markers:
        path = marker["path"]
        ref = browser_refs[path]
        marker["browser_reference_scope"] = ref["scope"]
        marker["browser_reference_needle"] = ref["needle"]
        marker["browser_reference_lines"] = ref["lines"]
        scope, addresses = classify_decomp_reference(marker, folder_index, corpus_lookup, labels)
        marker["binary_reference_scope"] = scope
        marker["binary_function_refs"] = [
            {"address": address, "label": labels.get(address, f"function {address}")} for address in addresses
        ]
        marker["label"] = f"{marker['screen']} / {marker['role']} [{path}]"
        marker["marker_id"] = slug(path)

    return markers, load_summary


def write_outputs(markers: list[dict], load_summary: dict) -> dict:
    CATALOG.mkdir(parents=True, exist_ok=True)
    DOCS.mkdir(parents=True, exist_ok=True)
    group_dir = CATALOG / "ui_markers"
    group_dir.mkdir(exist_ok=True)

    by_group: dict[str, list[dict]] = collections.defaultdict(list)
    for marker in markers:
        by_group[marker["group"]].append(marker)

    summary = {
        "catalog_scope": "All grp/* assets/markers, story face/name/window markers, and loose Information/System UI files",
        "unique_marker_paths": len(markers),
        "total_archive_variants": sum(len(marker["variants"]) for marker in markers),
        "image_markers": sum(1 for marker in markers if marker["converted_png"]),
        "text_or_config_markers": sum(1 for marker in markers if not marker["converted_png"]),
        "by_screen": dict(sorted(collections.Counter(marker["screen"] for marker in markers).items())),
        "by_marker_type": dict(sorted(collections.Counter(marker["marker_type"] for marker in markers).items())),
        "by_category": dict(sorted(collections.Counter(marker["category"] for marker in markers).items())),
        "by_group": {group: len(items) for group, items in sorted(by_group.items())},
        "browser_reference_scope": dict(sorted(collections.Counter(marker["browser_reference_scope"] for marker in markers).items())),
        "binary_reference_scope": dict(sorted(collections.Counter(marker["binary_reference_scope"] for marker in markers).items())),
        "with_dimensions": sum(1 for marker in markers if marker["dimensions"]),
        "without_dimensions": sum(1 for marker in markers if not marker["dimensions"]),
        "load_summary": load_summary,
    }
    payload = {"format": "mbaacc-ui-markers-v1", "archive_precedence": ARCHIVE_PRECEDENCE, "summary": summary, "markers": markers}
    (CATALOG / "ui_markers.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    (CATALOG / "ui_markers_summary.json").write_text(json.dumps({"format": payload["format"], "archive_precedence": ARCHIVE_PRECEDENCE, "summary": summary}, indent=2), encoding="utf-8")

    fields = [
        "marker_id", "path", "label", "role", "screen", "group", "marker_type", "rule_id", "category", "extension",
        "archive", "sha256", "size", "width", "height", "converted_png", "converted_png_count", "variant_count",
        "browser_reference_scope", "browser_reference_needle", "browser_reference_lines", "binary_reference_scope",
        "binary_function_addresses",
    ]
    with (CATALOG / "ui_markers.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for marker in markers:
            row = {key: marker.get(key, "") for key in fields if key not in ("width", "height", "variant_count", "binary_function_addresses")}
            dims = marker.get("dimensions") or {}
            row["width"] = dims.get("width", "")
            row["height"] = dims.get("height", "")
            row["variant_count"] = len(marker["variants"])
            row["browser_reference_lines"] = ";".join(str(line) for line in marker["browser_reference_lines"])
            row["binary_function_addresses"] = ";".join(ref["address"] for ref in marker["binary_function_refs"])
            writer.writerow(row)

    # One readable table per group covers every marker.
    for group, items in sorted(by_group.items()):
        items.sort(key=lambda item: item["path"])
        lines = [
            f"# UI Markers: {group}", "",
            f"{len(items)} unique markers in this group. Dimensions come from converted PNG IHDR metadata.", "",
            "| Path | Screen / Role | Size | Archive | Browser ref | Decomp refs | Type |",
            "|---|---|---|---|---|---|---|",
        ]
        for item in items:
            dims = item["dimensions"]
            size = f"{dims['width']}x{dims['height']}" if dims else "-"
            browser = item["browser_reference_scope"]
            if item["browser_reference_lines"]:
                browser += " @" + ",".join(str(line) for line in item["browser_reference_lines"])
            decomp = item["binary_reference_scope"]
            if item["binary_function_refs"]:
                decomp += " " + ", ".join(f"`{ref['address']}`" for ref in item["binary_function_refs"][:3])
            lines.append(
                f"| `{item['path']}` | {item['role'].replace('|', '\\|')} | {size} | {item['archive']} | {browser} | {decomp} | {item['marker_type']} |"
            )
        (group_dir / f"{slug(group)}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    # Key maps for the human-facing index.
    char_slots = [m for m in markers if m["marker_type"] in ("csel_character_art", "csel_portrait")]
    faces = [m for m in markers if m["marker_type"] == "hud_face_portrait"]
    story_faces = [m for m in markers if m["marker_type"] == "story_face_portrait"]
    nameplates = [m for m in markers if m["marker_type"] == "story_nameplate"]
    stage_views = [m for m in markers if m["marker_type"] == "stage_preview"]
    stage_en = [m for m in markers if m["marker_type"] == "stage_name_graphic" and "/stsel_en/" in m["path"]]
    stage_jp = [m for m in markers if m["marker_type"] == "stage_name_graphic" and "/stsel_jp/" in m["path"]]
    stage_cursors = [m for m in markers if m["marker_type"] == "stage_select_cursor"]
    command_texts = [m for m in markers if m["marker_type"] == "command_text_marker"]
    configs = [m for m in markers if m["archive"] == "(loose-file)" or m["marker_type"].endswith("_config")]
    face_slots = sorted({int(m["role"].split("slot ")[1].split(" ")[0]) for m in faces if "slot " in m["role"]})

    lines = [
        "# MBAACC UI Markers Index", "",
        "Complete machine- and human-readable inventory of the extracted UI marker assets: every `grp/*` asset, story face/name/window markers, and loose `Information/` and `System/` UI configuration files.", "",
        "## Method and Evidence", "",
        "- Unique paths are resolved against `asset_manifest.json`; duplicate archive copies follow the game's archive precedence (`0008.p`, `0003.p`, `0005.p`, `0002.p`, `0007.p`, `0000.p`, `0004.p`, `0006.p`, `0001.p`).",
        "- Labels come from path structure, filename numbering, converted-image dimensions, browser-shell string literals in `reconstruction/game/game.js`, and function literals/call targets in the 5,448-function decompilation atlas.",
        "- No image viewing was used to assign roles; visual confirmation is deliberately left to targeted acceptance tests so this index remains reproducible at full-corpus scale.",
        "- Browser references distinguish `exact` filename stems from dynamic `family` prefixes; decompilation references distinguish exact stems from group-directory path literals.", "",
        "## Coverage", "",
        f"- Unique UI marker paths: **{len(markers):,}**.",
        f"- Raw archive variants represented: **{summary['total_archive_variants']:,}**.",
        f"- Image markers with dimensions: **{summary['image_markers']:,}**; without image dimensions: **{summary['without_dimensions']:,}** (text/config/artifacts).",
        f"- Browser references: `{json.dumps(summary['browser_reference_scope'], ensure_ascii=False)}`.",
        f"- Decompilation references: `{json.dumps(summary['binary_reference_scope'], ensure_ascii=False)}`.",
        f"- Screens represented: **{len(summary['by_screen'])}**.", "",
        "## Group Summary", "",
        "| Group | Markers | Primary Screens | Example |", "|---|---:|---|---|",
    ]
    for group, items in sorted(by_group.items(), key=lambda item: (-len(item[1]), item[0])):
        screens = ", ".join(sorted({item["screen"] for item in items})[:4])
        example = items[0]["role"].replace("|", "\\|")
        lines.append(f"| `{group}` | {len(items)} | {screens} | {example} |")

    lines += [
        "", "## Character Select and Palette Markers", "",
        f"- Character art/portrait markers: **{len(char_slots)}** (`csel_cNN`, including 32 `Chara/` full-art files).",
        f"- Palette swatch strips: **{sum(1 for m in markers if m['marker_type'] == 'palette_swatch_strip')}** (`csel_c` color grids; 35 files).",
        f"- Background, chain, floor-disk, icon-sheet, and style markers: **{sum(1 for m in markers if m['screen'] in ('characterSelect', 'styleSelect') and m['marker_type'] not in ('csel_character_art', 'csel_portrait'))}**.",
        "", "### Character-select artwork by slot", "",
        "| Slot | Character | Files |", "|---:|---|---|",
    ]
    char_by_slot: dict[str, list[dict]] = collections.defaultdict(list)
    for item in char_slots:
        match = re.search(r"csel_c(\d+)", item["path"], re.I)
        if match:
            char_by_slot[match.group(1)].append(item)
    for code in sorted(char_by_slot, key=lambda value: int(value)):
        items = char_by_slot[code]
        char = items[0]["role"].split("(", 1)[1].split(")", 1)[0] if "(" in items[0]["role"] else "unknown"
        lines.append(f"| {int(code):02d} | {char} | {len(items)} |")

    lines += [
        "", "## Stage Select Markers", "",
        f"- Preview tiles (`stsel_view`): **{len(stage_views)}**.",
        f"- English stage-name graphics: **{len(stage_en)}**; Japanese stage-name graphics: **{len(stage_jp)}**.",
        f"- Cursor markers: **{len(stage_cursors)}**.",
        "- Stage ids generally track `BgList.ini` stage numbers; the 55 selectable stages are resolved by `src/game-content.ts` and `src/stage.ts`.", "",
        "## Battle HUD, Round Call, and Result Markers", "",
        f"- HUD face portraits: **{len(faces)}** across slots `{', '.join(f'{slot:02d}' for slot in face_slots)}` (two states per available slot).",
        f"- HUD gauge/overlay sheets: **{sum(1 for m in markers if m['marker_type'] == 'hud_gauge_sheet')}**.",
        f"- Round-call and KO markers: **{sum(1 for m in markers if m['marker_type'].startswith('round_'))}**; full-screen KO effect frames are 640x480.",
        f"- Win-screen character art: **{sum(1 for m in markers if m['marker_type'] == 'win_character_art')}** (normal + red variants); win name/font/effect markers: **{sum(1 for m in markers if m['marker_type'].startswith('win_')) - sum(1 for m in markers if m['marker_type'] == 'win_character_art')}**.",
        f"- Ranking markers: **{sum(1 for m in markers if m['screen'] == 'ranking')}**; replay-screen markers: **{sum(1 for m in markers if m['screen'] == 'replaySelect')}**.",
        "", "## Story Markers", "",
        f"- Story face portraits: **{len(story_faces)}** across character codes `{', '.join(sorted({m['path'].split('st_face')[1][:2] for m in story_faces}))}`.",
        f"- Story nameplates: **{len(nameplates)}**; dialogue windows: **{sum(1 for m in markers if m['marker_type'] == 'story_dialogue_window')}** (`st_win00`, `window01`).",
        "- Story face/name file codes align with `charaselect.txt` slots: `FC slot character expression` loads `st_face<character>_<expression>` and `st_name00_<character>`.", "",
        "## Command List, Overlays, and Config Markers", "",
        f"- Command move-definition text markers: **{len(command_texts)}**; character-name graphics: **{sum(1 for m in markers if m['marker_type'] == 'command_character_name')}**.",
        f"- Continue/game-over markers: **{sum(1 for m in markers if m['screen'] == 'continue')}**; challenger markers: **{sum(1 for m in markers if m['marker_type'].startswith('challenger_'))}**; ending/credits markers: **{sum(1 for m in markers if m['screen'] == 'credits')}**.",
        f"- Loose config/text markers: **{len(configs)}**.", "",
        "## Full Marker Tables", "",
        "Every marker is listed in `catalog/ui_markers.csv` / `ui_markers.json` and in per-group Markdown files under `catalog/ui_markers/`.",
    ]
    (DOCS / "UI_MARKERS_INDEX.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return payload


def main() -> int:
    markers, load_summary = build_markers()
    payload = write_outputs(markers, load_summary)
    print(json.dumps(payload["summary"], indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
