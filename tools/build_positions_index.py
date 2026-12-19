#!/usr/bin/env python3
"""Build a cross-referenced index of native and browser UI/gameplay positions."""

from __future__ import annotations

import collections
import csv
import json
import re
import struct
from pathlib import Path

from positions_browser_a import browser_positions_a
from positions_browser_b import browser_positions_b


ROOT = Path(__file__).resolve().parent.parent
RECON = ROOT / "reconstruction"
CATALOG = RECON / "catalog"
DOCS = RECON / "docs"
GAME_JS = RECON / "game" / "game.js"
GAME_CSS = RECON / "game" / "game.css"
FUNCTION_DIR = CATALOG / "functions"

SCREEN_FUNCTIONS = {
    "title": "drawTitle",
    "mainMenu": "drawMainMenu",
    "versusMenu": "drawVersusMenu",
    "characterSelect": "drawCharacterSelectComposition",
    "styleSelect": "drawStyleOverlay",
    "colorSelect": "drawColorOverlay",
    "stageSelect": "drawStageSelect",
    "options": "drawOptions",
    "keyConfig": "drawKeyConfig",
    "trainingMenu": "drawTrainingMenu",
    "pause": "drawPause",
    "commandList": "drawCommandList",
    "ranking": "drawRanking",
    "replaySelect": "drawReplaySelect",
    "result": "drawResult",
    "story": "drawStory",
    "credits": "drawCredits",
    "versusSplash": "drawVersusSplash",
    "arcadeRoute": "drawArcadeRouteMap",
    "battle": "drawBattleHud",
}

SCREENSHOT_MAP = {
    "Screenshot 2026-12-17 214558.png": ("title", "Purple title / PRESS START BUTTON"),
    "Screenshot 2026-12-17 214658.png": ("title", "Crest title / PRESS ANY BUTTON"),
    "Screenshot 2026-12-17 214707.png": ("title", "Final title screen"),
    "Screenshot 2026-12-17 214719.png": ("mainMenu", "Main menu + Information panel"),
    "Screenshot 2026-12-17 214728.png": ("mainMenu", "Main menu + Information panel (alternate selection)"),
    "Screenshot 2026-12-17 214733.png": ("mainMenu", "Main menu + Information panel (alternate selection)"),
    "Screenshot 2026-12-17 214738.png": ("mainMenu", "Main menu + Information panel (alternate selection)"),
    "Screenshot 2026-12-17 214835.png": ("characterSelect", "Character select"),
    "Screenshot 2026-12-17 214916.png": ("versusMenu", "Versus menu"),
    "Screenshot 2026-12-17 214940.png": ("options", "Options"),
    "Screenshot 2026-12-17 214952.png": ("ranking", "Ranking records"),
    "Screenshot 2026-12-17 215001.png": ("network", "Network mode select"),
    "Screenshot 2026-12-17 215028.png": ("styleSelect", "Style select panel"),
    "Screenshot 2026-12-17 215036.png": ("styleSelect", "Style select panel (alternate)"),
    "Screenshot 2026-12-17 215042.png": ("colorSelect", "Color select grid"),
    "Screenshot 2026-12-17 215048.png": ("colorSelect", "Color select grid (alternate)"),
    "Screenshot 2026-12-17 215116.png": ("story", "Story dialogue"),
    "Screenshot 2026-12-17 215124.png": ("arcadeRoute", "Arcade route map / stage list"),
    "Screenshot 2026-12-17 215129.png": ("arcadeRoute", "Arcade route map / stage list (alternate)"),
    "Screenshot 2026-12-17 215136.png": ("versusSplash", "Versus splash"),
    "Screenshot 2026-12-17 215140.png": ("commandList", "Command list / versus pre-battle"),
    "Screenshot 2026-12-17 215146.png": ("battle", "Stage battle intro"),
    "Screenshot 2026-12-17 215312.png": ("battle", "Battle HUD and hit effect"),
    "Screenshot 2026-12-17 215325.png": ("result", "You Lose / result"),
    "Screenshot 2026-12-17 215336.png": ("pause", "Pause menu"),
    "Screenshot 2026-12-17 215341.png": ("commandList", "Command list"),
    "Screenshot 2026-12-17 215411.png": ("stageSelect", "Stage select overlay"),
    "Screenshot 2026-12-17 215422.png": ("stageSelect", "Stage select overlay (alternate)"),
    "Screenshot 2026-12-17 215517.png": ("trainingMenu", "Training menu"),
}


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")


def source_line_for_browser(entry: dict, lines: list[str], function_starts: dict[str, int]) -> tuple[str, int | None]:
    locator = entry.get("locator") or ""
    if entry["element"] == "browser_css_canvas":
        css_lines = GAME_CSS.read_text(encoding="utf-8").splitlines()
        for index, line in enumerate(css_lines, 1):
            if "#gameCanvas" in line:
                return "reconstruction/game/game.css", index
        return "reconstruction/game/game.css", None
    start = function_starts.get(SCREEN_FUNCTIONS.get(entry["screen"], ""), 1)
    for index in range(max(1, start), len(lines) + 1):
        if locator and locator in lines[index - 1]:
            return "reconstruction/game/game.js", index
    for index, line in enumerate(lines, 1):
        if locator and locator in line:
            return "reconstruction/game/game.js", index
    return "reconstruction/game/game.js", None


def split_args(text: str) -> list[str]:
    args: list[str] = []
    depth = 0
    current = ""
    in_string = False
    escaped = False
    for char in text:
        if in_string:
            current += char
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == '"':
                in_string = False
        else:
            if char == '"':
                in_string = True
                current += char
            elif char == "(":
                depth += 1
                current += char
            elif char == ")":
                if depth == 0:
                    args.append(current.strip())
                    return args
                depth -= 1
                current += char
            elif char == "," and depth == 0:
                args.append(current.strip())
                current = ""
            else:
                current += char
    return args


def parse_number(text: str) -> int | None:
    text = text.strip()
    if re.fullmatch(r"0x[0-9a-fA-F]+", text):
        return int(text, 16)
    if re.fullmatch(r"\d+", text):
        return int(text)
    return None


def infer_native_screen(label: str) -> str:
    low = label.lower()
    checks = [
        ("options", ("option", "difficulty", "damage level")),
        ("keyConfig", ("key config", "keyconfig")),
        ("mainMenu", ("main menu", "versus menu")),
        ("title", ("title", "press start")),
        ("characterSelect", ("character select", "csel")),
        ("stageSelect", ("stage select", "bgselect", "stage-select")),
        ("ranking", ("ranking",)),
        ("trainingMenu", ("training",)),
        ("pause", ("pause",)),
        ("commandList", ("command list",)),
        ("story", ("story", "ending")),
        ("replaySelect", ("replay",)),
        ("versusSplash", ("versus", "vs demo")),
        ("battle", ("battle", "fight", "round call", "hud", "gauge", "combo")),
    ]
    for screen, needles in checks:
        if any(needle in low for needle in needles):
            return screen
    return "nativeRendering"


def native_manual_entries() -> list[dict]:
    def find_line(relative: str, needle: str, fallback: int) -> int:
        path = ROOT / relative
        if not path.exists():
            return fallback
        for index, text in enumerate(path.read_text(encoding="utf-8", errors="ignore").splitlines(), start=1):
            if needle in text:
                return index
        return fallback

    warning_file = "reconstruction/catalog/functions/00481460_FUN_00481460.c"
    status_file = "reconstruction/catalog/functions/0043bdf0_FUN_0043bdf0.c"
    entries = [
        {
            "source_kind": "native-config", "source_file": "System/_App.ini", "source_line": 4,
            "coordinate_space": "native-window-pixels", "screen": "global", "element": "native_default_window",
            "role": "Default native window client size 800x600", "position_kind": "full_frame",
            "x": 0, "y": 0, "width": 800, "height": 600, "anchor_h": "left", "anchor_v": "top",
            "locator": "ScreenW= 800", "evidence": "System/_App.ini: ScreenW=800, ScreenH=600, Bpp=32, Windowed=1.",
            "confidence": "Verified", "notes": "Native executable output window size; screenshots include surrounding Windows chrome.",
        },
        {
            "source_kind": "native-decomp", "source_file": warning_file,
            "source_line": find_line(warning_file, "FUN_00481460", 8),
            "coordinate_space": "native-render-640x480", "screen": "title", "element": "native_logical_frame",
            "role": "Native 640x480 logical render target", "position_kind": "full_frame",
            "x": 0, "y": 0, "width": 640, "height": 480, "anchor_h": "left", "anchor_v": "top",
            "locator": "FUN_00481460", "evidence": "0x280 x 0x1e0 constants recur across 79/82 UI/render functions, e.g., FUN_00415450(0,0,0x280,0x1e0,...).",
            "confidence": "High", "notes": "Logical scene/UI coordinates are 640x480; default 800x600 window scales by 1.25.",
        },
    ]
    warning_texts = [
        ("WARNING", 0x30), ("THIS GAME IS TO BE USED ONLY IN JAPAN.", 0x70),
        ("EXPORT,SALES,DISTRIBUTION AND/OR", 0x90), ("OPERATION OUTSIDE THIS AREA MAY", 0xB0),
        ("CONSTITUTE A VIOLATION OF INTERNATIONAL", 0xD0), ("LAWS ON COPYRIGHTS AND/OR INDUSTRIAL", 0xF0),
        ("PROPERTY RIGHTS AND SUBJECT THE", 0x110), ("VIOLATING PARTY TO LEGAL PROCEEDINGS.", 0x130),
        ("Dxtools/BmpcutFiles.cpp source marker", 0x150), ("ECOLE SOFTWARE CORP.", 0x170),
    ]
    for index, (text, y) in enumerate(warning_texts):
        line_number = find_line(warning_file, f"0x{y:x},", 9 + index)
        entries.append({
            "source_kind": "native-decomp", "source_file": warning_file, "source_line": line_number,
            "coordinate_space": "native-render-640x480", "screen": "title", "element": f"warning_line_{index:02d}",
            "role": f"Japan-only warning text: {text}", "position_kind": "baseline",
            "x": 640, "y": y, "width": None, "height": None, "anchor_h": "right", "anchor_v": "baseline",
            "locator": f"0x{y:x}", "evidence": f"(**(code **)(*unaff_ESI + 8))(0x280,0x{y:x},\"{text}\",0xffffffff);",
            "confidence": "High", "notes": "Right-anchored text call in the warning overlay.",
        })
    entries += [
        {
            "source_kind": "native-decomp", "source_file": status_file,
            "source_line": find_line(status_file, "FUN_00415450(0xd8,0", 17),
            "coordinate_space": "native-render-640x480", "screen": "nativeRendering", "element": "status_bar_left",
            "role": "Two-slot top-edge meter bar (slot 1)", "position_kind": "box",
            "x": 216, "y": 0, "width": 114, "height": 14, "anchor_h": "left", "anchor_v": "top",
            "locator": "FUN_00415450(0xd8,0,0x72,0xe", "evidence": "FUN_00415450(0xd8,0,0x72,0xe,0x80000000,...).", "confidence": "High", "notes": "Part of a three-slot percentage bar display.",
        },
        {
            "source_kind": "native-decomp", "source_file": status_file,
            "source_line": find_line(status_file, "FUN_00415450(0x147,0", 49),
            "coordinate_space": "native-render-640x480", "screen": "nativeRendering", "element": "status_bar_right",
            "role": "Two-slot top-edge meter bar (slot 2)", "position_kind": "box",
            "x": 327, "y": 0, "width": 86, "height": 14, "anchor_h": "left", "anchor_v": "top",
            "locator": "FUN_00415450(0x147,0,0x56,0xe", "evidence": "FUN_00415450(0x147,0,0x56,0xe,0x80000000,...).", "confidence": "High",
        },
    ]
    return entries


def auto_native_rect_entries(labeled: dict[str, dict]) -> list[dict]:
    entries: list[dict] = []
    split_files = {p.name.split("_", 1)[0]: p for p in FUNCTION_DIR.iterdir() if p.is_file()}
    skip_addresses = {"0043bdf0", "00488a80", "004ba9e0"}
    for address, path in sorted(split_files.items()):
        text = path.read_text(encoding="utf-8", errors="ignore")
        lines = text.splitlines()
        call_index = 0
        for match in re.finditer(r"FUN_00415450\(", text):
            args = split_args(text[match.end():])
            if len(args) < 4:
                continue
            values = [parse_number(arg) for arg in args[:4]]
            if any(value is None for value in values):
                continue
            x, y, width, height = values  # type: ignore[misc]
            if not (0 <= x <= 640 and 0 <= y <= 480 and 1 <= width <= 640 and 1 <= height <= 480):
                continue
            if address in skip_addresses:
                continue
            line_number = text.count("\n", 0, match.start()) + 1
            label = labeled.get(address, {}).get("label", f"function {address}")
            screen = infer_native_screen(label)
            call_index += 1
            entries.append({
                "source_kind": "native-decomp", "source_file": path.relative_to(ROOT).as_posix(), "source_line": line_number,
                "coordinate_space": "native-render-640x480", "screen": screen,
                "element": f"native_rect_{address}_{call_index:02d}",
                "role": f"Native 2D rectangle draw in {address} ({label.split('[')[0].strip()[:90]})",
                "position_kind": "box", "x": x, "y": y, "width": width, "height": height,
                "anchor_h": "left", "anchor_v": "top",
                "locator": f"FUN_00415450({args[0]},{args[1]},{args[2]},{args[3]}",
                "evidence": "FUN_00415450(" + ",".join(args[:9]) + ")",
                "confidence": "High",
                "notes": f"Literal rectangle arguments; enclosing function: {label}",
            })
    return entries


def screenshot_entries() -> list[dict]:
    entries: list[dict] = []
    for path in sorted((ROOT / "RealNativeScreenshots").glob("*.png")):
        header = path.read_bytes()[:24]
        width, height = struct.unpack(">II", header[16:24])
        screen, role = SCREENSHOT_MAP.get(path.name, ("nativeScreenshot", "Native screenshot"))
        entries.append({
            "source_kind": "native-screenshot-metadata", "source_file": path.relative_to(ROOT).as_posix(), "source_line": None,
            "coordinate_space": "screenshot-pixels", "screen": screen, "element": f"screenshot_{path.stem.split()[-2]}_{path.stem.split()[-1]}",
            "role": role, "position_kind": "screenshot", "x": 0, "y": 0, "width": width, "height": height,
            "anchor_h": "left", "anchor_v": "top", "locator": "",
            "evidence": f"PNG IHDR dimensions {width}x{height}; screen mapping from docs/UI_FIDELITY_GAPS.md.",
            "confidence": "Medium", "notes": "Captured desktop window; toolbar/chrome included, so dimensions vary around the 800x600 client area.",
        })
    return entries


def main() -> int:
    labeled_payload = json.loads((CATALOG / "functions_labeled.json").read_text(encoding="utf-8"))
    labeled = {row["address"]: row for row in labeled_payload["functions"]}
    js_lines = GAME_JS.read_text(encoding="utf-8").splitlines()
    function_starts: dict[str, int] = {}
    for index, line in enumerate(js_lines, 1):
        match = re.match(r"function (draw\w+)\(", line)
        if match:
            function_starts[match.group(1)] = index

    browser = browser_positions_a() + browser_positions_b()
    for entry in browser:
        file_path, line = source_line_for_browser(entry, js_lines, function_starts)
        if line is None:
            raise RuntimeError(f"browser locator not found for {entry['element']}: {entry['locator']!r}")
        entry["source_file"] = file_path
        entry["source_line"] = line
        entry["source_function"] = SCREEN_FUNCTIONS.get(entry["screen"], "")
    native = native_manual_entries() + auto_native_rect_entries(labeled) + screenshot_entries()

    rows = browser + native
    seen_ids = set()
    for row in rows:
        base = f"{row['source_kind'].split('-')[0]}_{row['screen']}_{row['element']}"
        row_id = slug(base)
        if row_id in seen_ids:
            row_id = f"{row_id}_{len(seen_ids) + 1:04d}"
        seen_ids.add(row_id)
        row["id"] = row_id
        # Validate finite coordinate geometry.
        if row["position_kind"] not in ("scale", "transform") and row["x"] is None and row["y"] is None:
            raise RuntimeError(f"position entry lacks coordinates: {row_id}")
        if row["position_kind"] in ("box", "full_frame", "grid", "screenshot") and (not row["width"] or not row["height"] or row["width"] <= 0 or row["height"] <= 0):
            raise RuntimeError(f"invalid box geometry: {row_id}")

    # Sort deterministically by coordinate space, screen, source line, element.
    order = {"native-window-pixels": 0, "native-render-640x480": 1, "browser-800x600": 2, "screenshot-pixels": 3}
    rows.sort(key=lambda row: (order.get(row["coordinate_space"], 9), row["screen"], row["source_kind"], row["element"], row["source_line"] or 0))

    CATALOG.mkdir(parents=True, exist_ok=True)
    docs = DOCS
    docs.mkdir(parents=True, exist_ok=True)
    payload = {
        "format": "mbaacc-positions-index-v1",
        "coordinate_systems": {
            "native-render-640x480": {"width": 640, "height": 480, "origin": "top-left", "evidence": "0x280 x 0x1e0 in native render calls"},
            "native-window-pixels": {"width": 800, "height": 600, "origin": "top-left", "evidence": "System/_App.ini ScreenW/ScreenH"},
            "browser-800x600": {"width": 800, "height": 600, "origin": "top-left", "evidence": "reconstruction/game/game.js WIDTH/HEIGHT"},
            "screenshot-pixels": {"width": "varies", "height": "varies", "origin": "top-left", "evidence": "RealNativeScreenshots PNG IHDR; Windows frame included"},
        },
        "summary": {
            "total": len(rows),
            "by_source_kind": dict(sorted(collections.Counter(row["source_kind"] for row in rows).items())),
            "by_coordinate_space": dict(sorted(collections.Counter(row["coordinate_space"] for row in rows).items())),
            "by_screen": dict(sorted(collections.Counter(row["screen"] for row in rows).items())),
            "by_position_kind": dict(sorted(collections.Counter(row["position_kind"] for row in rows).items())),
            "browser_entries": len(browser),
            "native_entries": len(native),
            "screenshot_entries": len(native) - len(native_manual_entries()) - len(auto_native_rect_entries(labeled)),
        },
        "positions": rows,
    }
    (CATALOG / "positions.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    fields = [
        "id", "coordinate_space", "screen", "element", "role", "position_kind", "x", "y", "width", "height",
        "anchor_h", "anchor_v", "source_kind", "source_file", "source_line", "source_function", "evidence", "confidence", "notes",
    ]
    with (CATALOG / "positions.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for row in rows:
            writer.writerow({key: row.get(key, "") for key in fields})
    (CATALOG / "positions_summary.json").write_text(json.dumps({"format": payload["format"], "coordinate_systems": payload["coordinate_systems"], "summary": payload["summary"]}, indent=2), encoding="utf-8")

    groups: dict[str, list[dict]] = collections.defaultdict(list)
    for row in rows:
        groups[row["screen"]].append(row)
    lines = [
        "# MBAACC Positions Index", "",
        "Cross-referenced geometry for the native renderer, the 800x600 native window, the polished 800x600 browser shell, and the 30 native screenshot captures.", "",
        "## Coordinate Systems", "",
        "| Space | Logical Size | Evidence |", "|---|---|---|",
        "| `native-render-640x480` | 640 x 480 | `0x280` x `0x1e0` constants across native UI/render functions; `FUN_00415450(0,0,0x280,0x1e0,...)` |",
        "| `native-window-pixels` | 800 x 600 | `System/_App.ini` `ScreenW=800`, `ScreenH=600` (default scale 1.25 over 640x480) |",
        "| `browser-800x600` | 800 x 600 | `reconstruction/game/game.js` `WIDTH=800`, `HEIGHT=600`; `SCENE_SCALE=1.25` maps 640x480 scene coordinates |",
        "| `screenshot-pixels` | per capture | `RealNativeScreenshots/*.png` IHDR bounds; captures include Windows chrome around the 800x600 client |",
        "", "## Summary", "",
        f"- Total position records: **{len(rows)}**.",
        f"- Browser-shell records: **{len(browser)}**.",
        f"- Native decompilation/config records: **{len(native) - len(screenshot_entries())}**.",
        f"- Native screenshot records: **{len(screenshot_entries())}**.",
        f"- Source kinds: `{json.dumps(payload['summary']['by_source_kind'], ensure_ascii=False)}`.",
        f"- Screens covered: **{len(groups)}** (`{', '.join(sorted(groups))}`).",
        "", "## Key Transform Formulas", "",
        "- Browser battle world-to-canvas: `x = 400 + ((worldX - cameraX) / 128) * 1.25`, `y = 500 - (worldY / 128) * 1.25`.",
        "- Native logical-to-default-window scale: `x_window = x_native * 1.25`, `y_window = y_native * 1.25` for the default 800x600 window.",
        "- Story faces in browser shell: `drawX = face.x * 1.25`, `drawY = face.y * 1.25`, dimensions multiplied by 1.25.",
        "- Native full-screen draw command origin: `(0,0)` size `(640,480)`; browser full-screen draw origin `(0,0)` size `(800,600)`.", "",
    ]
    for screen in sorted(groups):
        items = groups[screen]
        lines += [
            f"## Screen: `{screen}` ({len(items)})", "",
            "| Element | Role | X | Y | W | H | Kind | Anchor | Source | Confidence |",
            "|---|---|---:|---:|---:|---:|---|---|---|---|",
        ]
        for row in items:
            source = f"`{row['source_file']}:{row['source_line']}`" if row["source_line"] else f"`{row['source_file']}`"
            width = row["width"] if row["width"] is not None else "-"
            height = row["height"] if row["height"] is not None else "-"
            lines.append(
                f"| `{row['element']}` | {row['role'].replace('|', '\\|')} | {row['x']} | {row['y']} | {width} | {height} | {row['position_kind']} | {row['anchor_h']}/{row['anchor_v']} | {source} | {row['confidence']} |"
            )
        lines.append("")
    (docs / "POSITIONS_INDEX.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps(payload["summary"], indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
