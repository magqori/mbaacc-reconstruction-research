"""Parsers for MBAACC SeLists, story SE commands, win quotes, and BGM registry."""

from __future__ import annotations

import re
from pathlib import Path

from audio_metadata import bank_owner_metadata, char_name, cue_category, story_sound_candidates, win_file_character


class AudioResolver:
    def __init__(self, audio_records: list[dict]):
        self.records = audio_records
        self.by_path = {record["path"].lower(): record for record in audio_records}
        self.records_by_path = {}
        for record in audio_records:
            self.records_by_path.setdefault(record["path"].lower(), []).append(record)

    def resolve(self, stem: str, domains: tuple[str, ...], extensions: tuple[str, ...] | None = None) -> dict:
        candidates = story_sound_candidates(stem)
        for candidate in candidates:
            low = candidate.lower()
            for domain in domains:
                exts = extensions or ((".ogg", ".wav") if domain in ("story_se", "windemo_se") else (".wav", ".ogg"))
                for ext in exts:
                    path = f"se/{domain}/{low}{ext}".lower()
                    if path in self.by_path:
                        record = self.by_path[path]
                        return {
                            "resolved": True,
                            "asset_path": record["path"],
                            "asset_archive": record["archive"],
                            "asset_size": record["size"],
                            "asset_sha256": record["sha256"],
                            "matched_candidate": candidate,
                            "resolution": "exact" if candidate == stem else "normalized_candidate",
                        }
        return {"resolved": False, "asset_path": None, "asset_archive": None, "asset_size": None, "asset_sha256": None, "matched_candidate": None, "resolution": "missing"}


def _asset_record_for_path(manifest_by_path: dict[str, list[dict]], asset_path: str) -> dict | None:
    records = manifest_by_path.get(asset_path.lower())
    if not records:
        return None
    return records[0]


def parse_se_list(readable_path: Path, resolver: AudioResolver, manifest_by_path: dict[str, list[dict]]) -> dict:
    # .../<archive>/data/<owner>_SeList.txt.utf8.txt -> data/<owner>_SeList.txt
    relative_archive = readable_path.parts[-3]
    asset_path = f"data/{readable_path.name[:-len('.utf8.txt')]}"
    record = _asset_record_for_path(manifest_by_path, asset_path)
    owner = re.sub(r"_SeList\.txt$", "", asset_path.rsplit("/", 1)[-1], flags=re.I)
    meta = bank_owner_metadata(owner)
    active: list[dict] = []
    disabled: list[dict] = []
    active_re = re.compile(r"^\s*(\d+)\s*=\s*([^\s/]+)(?:\s*//\s*(.*))?$")
    disabled_re = re.compile(r"^\s*//\s*(\d+)\s*=\s*([^\s/]+)(?:\s*//\s*(.*))?$")
    for line_no, line in enumerate(readable_path.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
        stripped = line.strip()
        if not stripped:
            continue
        match = active_re.match(line)
        if match:
            index = int(match.group(1))
            stem = match.group(2)
            note = (match.group(3) or "").strip()
            resolution = resolver.resolve(stem, ("battle_se",), (".wav", ".ogg"))
            category, category_confidence = cue_category(note)
            active.append({
                "cue_index": index, "stem": stem, "note": note, "cue_category": category,
                "category_confidence": category_confidence, "line": line_no,
                **resolution,
            })
            continue
        match = disabled_re.match(line)
        if match:
            disabled.append({
                "cue_index": int(match.group(1)), "stem": match.group(2),
                "note": (match.group(3) or "").strip(), "line": line_no,
            })
    return {
        "bank_owner": owner,
        **meta,
        "readable_path": readable_path.relative_to(Path(__file__).resolve().parent.parent).as_posix(),
        "asset_path": asset_path,
        "source_archive": record["archive"] if record else relative_archive,
        "se_list_sha256": record["sha256"] if record else None,
        "active_mappings": active,
        "disabled_mappings": disabled,
        "active_count": len(active),
        "disabled_count": len(disabled),
        "resolved_active_count": sum(1 for item in active if item["resolved"]),
        "missing_active": [item for item in active if not item["resolved"]],
        "unresolved_disabled_count": sum(1 for item in disabled if not resolver.resolve(item["stem"], ("battle_se",), (".wav", ".ogg"))["resolved"]),
    }


def _story_files(text_root: Path) -> list[Path]:
    files: list[Path] = []
    for archive in ("0007", "0008"):
        base = text_root / archive / "story"
        if base.exists():
            files.extend(path for path in base.rglob("*.txt.utf8.txt") if path.is_file())
    return sorted(files)


def parse_story_scripts(text_root: Path, resolver: AudioResolver) -> tuple[list[dict], list[dict]]:
    refs: list[dict] = []
    script_summaries: list[dict] = []
    for path in _story_files(text_root):
        lines = path.read_text(encoding="utf-8", errors="ignore").splitlines()
        archive = path.parts[-4] if len(path.parts) >= 4 else ""
        file_refs: list[dict] = []
        for index, line in enumerate(lines):
            match = re.match(r"^\s*SE\s+(\S+)", line, flags=re.IGNORECASE)
            if not match:
                continue
            stem = match.group(1)
            face = None
            for back in range(index - 1, max(-1, index - 9), -1):
                face_match = re.match(r"^\s*FC\s+(.+)$", lines[back], flags=re.IGNORECASE)
                if face_match:
                    face = lines[back].strip()
                    break
            dialogue_preview = ""
            for ahead in range(index + 1, min(len(lines), index + 10)):
                if re.match(r"^\s*MD\b", lines[ahead], flags=re.IGNORECASE):
                    chunks = []
                    for text_line in lines[ahead + 1 : ahead + 7]:
                        stripped = text_line.strip()
                        if not stripped:
                            break
                        if re.match(r"^[A-Z]{2,4}\b", stripped) or stripped.startswith("//"):
                            break
                        chunks.append(stripped)
                    dialogue_preview = " ".join(chunks)[:240]
                    break
            resolution = resolver.resolve(stem, ("story_se", "windemo_se", "normal_se", "battle_se"), (".ogg", ".wav"))
            ref = {
                "script": path.relative_to(Path(__file__).resolve().parent.parent).as_posix(),
                "archive": archive,
                "language": "en" if archive == "0008" else "ja" if archive == "0007" else "unknown",
                "line": index + 1,
                "stem": stem,
                "preceding_face_command": face,
                "dialogue_preview": dialogue_preview,
                **resolution,
                "resolution_status": "resolved" if resolution["resolved"] else "missing_asset",
            }
            file_refs.append(ref)
            refs.append(ref)
        script_summaries.append({
            "script": path.relative_to(Path(__file__).resolve().parent.parent).as_posix(),
            "archive": archive,
            "se_references": len(file_refs),
            "unique_stems": len({ref["stem"].lower() for ref in file_refs}),
            "missing": sum(1 for ref in file_refs if not ref["resolved"]),
        })
    return refs, script_summaries


def parse_win_quotes(text_root: Path, resolver: AudioResolver) -> tuple[list[dict], list[dict], list[dict]]:
    rows: list[dict] = []
    file_summaries: list[dict] = []
    unmatched: list[dict] = []
    files = sorted(text_root.rglob("*_win.txt.utf8.txt"))
    for path in files:
        file_key = re.sub(r"_win\.txt\.utf8\.txt$", "", path.name, flags=re.IGNORECASE)
        character = win_file_character(file_key)
        archive = path.parts[-4] if len(path.parts) >= 4 else ""
        language = "en" if archive == "0008" else "ja" if archive == "0007" else "unknown"
        lines = path.read_text(encoding="utf-8", errors="ignore").splitlines()
        file_rows: list[dict] = []
        index = 0
        while index < len(lines):
            raw_line = lines[index]
            stripped = raw_line.strip()
            line_no = index + 1
            if not stripped or stripped.startswith("//") or re.match(r"^END\b", stripped, re.I):
                index += 1
                continue
            match = re.match(r"^\s*(-?\d+)\s+(-?\d+)\s+(-?\d+)\s+([^\s]+?\.adx)\s*(.*)$", raw_line, re.I)
            if match:
                opponent, fixed_cpu, reserved = int(match.group(1)), int(match.group(2)), int(match.group(3))
                sound_file = match.group(4)
                text = match.group(5).strip()
                stem = re.sub(r"\.adx$", "", sound_file, flags=re.I)
                placeholder = stem.lower() in ("dammy", "null")
                if placeholder:
                    resolution = {"resolved": False, "asset_path": None, "asset_archive": None, "asset_size": None, "asset_sha256": None, "matched_candidate": None, "resolution": "placeholder"}
                    status = "placeholder_token"
                else:
                    resolution = resolver.resolve(stem, ("windemo_se",), (".ogg", ".wav"))
                    status = "resolved" if resolution["resolved"] else "missing_asset"
                row = {
                    "file": path.relative_to(Path(__file__).resolve().parent.parent).as_posix(),
                    "file_key": file_key, "archive": archive, "language": language, "line": line_no,
                    "format": "adx_voice", "speaker_slot": character["character_slot"],
                    "speaker_name": character["character_name"], "opponent_slot": opponent,
                    "opponent_name": "ANY/FALLBACK" if opponent == 255 else char_name(opponent),
                    "fixed_cpu": bool(fixed_cpu), "reserved": reserved, "sound_file": sound_file,
                    "stem": stem, "text": text, "placeholder": placeholder,
                    **resolution, "resolution_status": status,
                }
                rows.append(row); file_rows.append(row); index += 1; continue
            match = re.match(r"^\s*(-?\d+)\s+(-?\d+)\s+(-?\d+)\s*\t(.*)$", raw_line)
            if match:
                row = {
                    "file": path.relative_to(Path(__file__).resolve().parent.parent).as_posix(),
                    "file_key": file_key, "archive": archive, "language": language, "line": line_no,
                    "format": "legacy_tab_no_voice", "speaker_slot": character["character_slot"],
                    "speaker_name": character["character_name"], "opponent_slot": int(match.group(1)),
                    "opponent_name": "ANY/FALLBACK" if int(match.group(1)) == 255 else char_name(int(match.group(1))),
                    "fixed_cpu": bool(int(match.group(2))), "reserved": int(match.group(3)),
                    "sound_file": None, "stem": None, "text": match.group(4).strip(), "placeholder": False,
                    "resolved": False, "asset_path": None, "asset_archive": None, "asset_size": None, "asset_sha256": None,
                    "matched_candidate": None, "resolution": "no_voice_reference", "resolution_status": "no_voice_filename_in_file",
                }
                rows.append(row); file_rows.append(row); index += 1; continue
            match = re.match(r"^\s*(-?\d+)\s+(-?\d+)\s+(-?\d+)\s*$", raw_line)
            if match:
                opponent, fixed_cpu, reserved = int(match.group(1)), int(match.group(2)), int(match.group(3))
                text_chunks: list[str] = []
                cursor = index + 1
                while cursor < len(lines):
                    candidate = lines[cursor].strip()
                    if not candidate or candidate.startswith("//") or re.match(r"^(-?\d+)\s+(-?\d+)\s+(-?\d+)", candidate):
                        break
                    text_chunks.append(candidate)
                    cursor += 1
                row = {
                    "file": path.relative_to(Path(__file__).resolve().parent.parent).as_posix(),
                    "file_key": file_key, "archive": archive, "language": language, "line": line_no,
                    "format": "multiline_no_voice", "speaker_slot": character["character_slot"],
                    "speaker_name": character["character_name"], "opponent_slot": opponent,
                    "opponent_name": "ANY/FALLBACK" if opponent == 255 else char_name(opponent),
                    "fixed_cpu": bool(fixed_cpu), "reserved": reserved, "sound_file": None, "stem": None,
                    "text": " ".join(text_chunks).strip(), "placeholder": not bool(text_chunks),
                    "resolved": False, "asset_path": None, "asset_archive": None, "asset_size": None, "asset_sha256": None,
                    "matched_candidate": None, "resolution": "no_voice_reference", "resolution_status": "no_voice_filename_in_file",
                }
                rows.append(row); file_rows.append(row); index = max(index + 1, cursor); continue
            unmatched.append({"file": path.relative_to(Path(__file__).resolve().parent.parent).as_posix(), "line": line_no, "text": stripped[:120]})
            index += 1
        file_summaries.append({
            "file": path.relative_to(Path(__file__).resolve().parent.parent).as_posix(),
            "file_key": file_key, "speaker_slot": character["character_slot"],
            "speaker_name": character["character_name"], "archive": archive, "language": language,
            "rows": len(file_rows),
            "voice_rows": sum(1 for row in file_rows if row["format"] == "adx_voice"),
            "resolved_voice_rows": sum(1 for row in file_rows if row["resolution_status"] == "resolved"),
            "placeholder_rows": sum(1 for row in file_rows if row["placeholder"]),
            "voice_less_rows": sum(1 for row in file_rows if row["format"] != "adx_voice"),
        })
    return rows, file_summaries, unmatched


def parse_bgm_registry(text_root: Path, resolver: AudioResolver) -> tuple[list[dict], list[dict]]:
    bgm_path = text_root / "0001" / "Bgm" / "bgm.txt.utf8.txt"
    entries: list[dict] = []
    current: dict | None = None
    for line_no, line in enumerate(bgm_path.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
        stripped = line.strip()
        section = re.match(r"^\[BGM_(\d+)\]", stripped)
        if section:
            if current:
                entries.append(current)
            current = {"index": int(section.group(1)), "section_line": line_no, "file": None, "disabled_file": None, "is_loop": None, "loop_pos": None, "title_comment": ""}
            continue
        if not current:
            continue
        disabled_file = re.match(r"^//\s*File\s*=\s*([^\s/]+)\s*(?://(.*))?$", stripped)
        if disabled_file:
            current["disabled_file"] = disabled_file.group(1)
            continue
        file_match = re.match(r"^File\s*=\s*([^\s/]+)\s*(?://(.*))?$", stripped)
        if file_match:
            current["file"] = file_match.group(1)
            current["title_comment"] = (file_match.group(2) or "").strip()
            continue
        loop_match = re.match(r"^IsLoop\s*=\s*(\d+)", stripped)
        if loop_match:
            current["is_loop"] = int(loop_match.group(1))
            continue
        loop_pos_match = re.match(r"^LoopPos\s*=\s*([0-9.]+)", stripped)
        if loop_pos_match:
            current["loop_pos"] = float(loop_pos_match.group(1))
    if current:
        entries.append(current)
    for entry in entries:
        file_name = entry["file"]
        path = f"Bgm/{file_name}.ogg" if file_name else None
        record = resolver.by_path.get(path.lower()) if path else None
        entry["asset_path"] = record["path"] if record else path
        entry["resolved"] = bool(record)
        entry["archive"] = record["archive"] if record else None
        entry["size"] = record["size"] if record else None
        entry["sha256"] = record["sha256"] if record else None
        if entry["disabled_file"]:
            disabled_path = f"Bgm/{entry['disabled_file']}.ogg".lower()
            disabled_record = resolver.by_path.get(disabled_path)
            entry["disabled_asset_exists"] = bool(disabled_record)
            entry["disabled_asset_path"] = disabled_record["path"] if disabled_record else None
        else:
            entry["disabled_asset_exists"] = False
            entry["disabled_asset_path"] = None
    return entries, [{"strategy": "BGM_NNN section parser", "source_file": bgm_path.relative_to(Path(__file__).resolve().parent.parent).as_posix(), "entries": len(entries)}]


def parse_bgm_script_usage(text_root: Path) -> list[dict]:
    refs: list[dict] = []
    for path in _story_files(text_root):
        archive = path.parts[-4] if len(path.parts) >= 4 else ""
        for line_no, line in enumerate(path.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
            match = re.match(r"^\s*BP\s+(\d+)", line, flags=re.IGNORECASE)
            if match:
                refs.append({
                    "bgm_index": int(match.group(1)),
                    "script": path.relative_to(Path(__file__).resolve().parent.parent).as_posix(),
                    "archive": archive,
                    "line": line_no,
                })
    return refs
