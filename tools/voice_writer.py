"""CSV and Markdown writers for the MBAACC voice/audio index."""

from __future__ import annotations

import collections
import csv
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "reconstruction" / "catalog"
DOCS = ROOT / "reconstruction" / "docs"


def _csv_value(value):
    if isinstance(value, (list, tuple)):
        return ";".join(str(item) for item in value)
    if isinstance(value, dict):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    if value is None:
        return ""
    return value


def write_csv(path: Path, rows: list[dict], fields: list[str]) -> None:
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for row in rows:
            writer.writerow({field: _csv_value(row.get(field)) for field in fields})


def write_csvs(payload: dict) -> None:
    inventory_fields = [
        "asset_id", "path", "domain", "stem", "extension", "category", "archive", "size", "sha256",
        "audio_format", "channels", "sample_rate", "bits_per_sample", "byte_rate", "duration_seconds",
        "classification", "referenced", "reference_count", "referenced_via", "bank_reference_count",
        "story_reference_count", "win_quote_reference_count", "bgm_entry_count", "bgm_indices",
        "bp_usage_count", "bp_indices", "character_slot", "character_name", "pool_key",
        "character_inference", "unreferenced_reason",
    ]
    write_csv(CATALOG / "audio_inventory.csv", payload["audio_inventory"], inventory_fields)
    voice_fields = inventory_fields + [
        "bank_owners", "cue_indices", "cue_categories", "cue_notes", "win_quote_speakers",
        "win_quote_texts", "story_reference_scripts",
    ]
    write_csv(CATALOG / "voices.csv", payload["voice_assets"], voice_fields)

    bank_rows = []
    for bank in payload["banks"]:
        bank_rows.append({
            "bank_owner": bank["bank_owner"], "character_slot": bank["character_slot"],
            "character_name": bank["character_name"], "note": bank["note"],
            "source_archive": bank["source_archive"], "asset_path": bank["asset_path"],
            "active_count": bank["active_count"], "resolved_active_count": bank["resolved_active_count"],
            "missing_active_count": len(bank["missing_active"]), "disabled_count": bank["disabled_count"],
            "unresolved_disabled_count": bank["unresolved_disabled_count"],
        })
    write_csv(CATALOG / "voice_banks.csv", bank_rows, list(bank_rows[0].keys()) if bank_rows else [])

    cue_fields = [
        "bank_owner", "character_slot", "character_name", "cue_index", "stem", "note", "cue_category",
        "category_confidence", "line", "resolved", "asset_path", "resolution_status", "duration_seconds", "se_list",
    ]
    write_csv(CATALOG / "battle_voice_cues.csv", payload["battle_cues"], cue_fields)
    write_csv(CATALOG / "story_voice_references.csv", payload["story_voice_references"], [
        "script", "archive", "language", "line", "stem", "preceding_face_command", "dialogue_preview",
        "resolved", "asset_path", "asset_archive", "asset_size", "asset_sha256", "matched_candidate",
        "resolution", "resolution_status",
    ])
    write_csv(CATALOG / "win_quote_voice_index.csv", payload["win_quotes"], [
        "file", "file_key", "archive", "language", "line", "format", "speaker_slot", "speaker_name",
        "opponent_slot", "opponent_name", "fixed_cpu", "reserved", "sound_file", "stem", "text",
        "placeholder", "resolved", "asset_path", "asset_archive", "asset_size", "asset_sha256",
        "matched_candidate", "resolution", "resolution_status",
    ])
    duration_by_path = {row["path"].lower(): row["duration_seconds"] for row in payload["audio_inventory"]}
    bgm_rows = []
    for entry in payload["bgm_entries"]:
        asset_key = (entry.get("asset_path") or "").lower()
        bgm_rows.append({
            **entry,
            "duration_seconds": duration_by_path.get(asset_key),
            "bp_usage_scripts": entry.get("bp_usage_scripts", []),
        })
    write_csv(CATALOG / "bgm_tracks.csv", bgm_rows, [
        "index", "file", "title_comment", "is_loop", "loop_pos", "asset_path", "resolved", "archive",
        "size", "sha256", "disabled_file", "disabled_asset_path", "disabled_asset_exists",
        "bp_usage_count", "bp_usage_scripts", "duration_seconds",
    ])


def write_docs(payload: dict) -> None:
    summary = payload["summary"]
    inventory_by_path = {row["path"].lower(): row for row in payload["audio_inventory"]}
    lines = [
        "# MBAACC Voice and Audio Index", "",
        "Complete referential index of all **6,795** extracted audio assets across battle voice, story voice, win-demo voice, system SE, and BGM, with exact SeList, story-script, win-quote, and BGM-registry links.", "",
        "## Evidence and Method", "",
        "- Source inventory: `reconstruction/assets/asset_manifest.json` (11,420 raw files); audio records are 3,695 WAV and 3,100 OGG, all unique paths.",
        "- Battle voices: 45 `data/*_SeList.txt` files parsed into active and commented-out cue maps; active cues resolve case-insensitively to `se/battle_se/*.wav`.",
        "- Story voices: every `SE <stem>` command in 448 readable `0007`/`0008` story files resolved through the game's `storySoundCandidates` normalization rules across `story_se`, `windemo_se`, `normal_se`, and `battle_se`.",
        "- Win voices: all 67 `*_win.txt` readable files parsed in three observed formats: `.adx`-named voice rows, legacy tab rows without voice filenames, and multiline quote headers.",
        "- BGM: `Bgm/bgm.txt` parsed section-by-section, preserving commented-out `//File` candidates and active overrides; `BP <index>` references in story scripts are counted per track.",
        "- Durations are decoded directly from WAV `fmt `/`data` chunks and Ogg Vorbis identification headers plus final-page granule positions.",
        "- Runtime code anchors: `FUN_0041c330` (SeList loader), `FUN_004dd5d0` (`bgm.txt` parser), `FUN_004dda10` (normal `SE%03d` loader), `FUN_004ddc40` (stream BGM start), `FUN_00483b20` (win screen starts `BGM_098`).", "",
        "## Audio Accounting", "",
        "| Domain | Files | Referenced | Unreferenced | Parsed duration | Total duration | Median | Total bytes |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for domain, data in summary["domains"].items():
        total_duration = data["total_duration_seconds"]
        hours = total_duration / 3600
        lines.append(
            f"| `{domain}` | {data['files']:,} | {data['referenced_files']:,} | {data['unreferenced_files']:,} | {data['with_parsed_duration']:,} | {total_duration:,.1f}s ({hours:.2f}h) | {data['median_duration_seconds'] or 0:.2f}s | {data['total_bytes']:,} |"
        )
    lines += [
        "",
        f"- Inventory rows: **{summary['inventory_rows']:,}** (matches manifest audio records **{summary['audio_records_in_manifest']:,}**).",
        f"- Voice-domain assets (battle/story/windemo): **{summary['voice_assets']:,}**.",
        f"- SEList banks: **{summary['se_list_banks']}**; active mappings **{summary['se_list_active_mappings']:,}**; resolved **{summary['se_list_resolved_active_mappings']:,}**; missing **{summary['se_list_missing_active_mappings']}**; disabled/commented **{summary['se_list_disabled_mappings']:,}**.",
        f"- Story SE references: **{summary['story_se_references']:,}** across **{summary['story_script_scripts_with_se']}** scripts; unique stems **{summary['story_se_unique_stems']:,}**; missing **{summary['story_se_missing_references']}**.",
        f"- Win quotes: **{summary['win_quote_rows']:,}** rows across **{summary['win_quote_files']}** files; voice-backed `.adx` rows **{summary['win_quote_voice_rows']:,}**; resolved **{summary['win_quote_voice_resolved_rows']:,}**; placeholders **{summary['win_quote_placeholders']}**; missing real assets **{summary['win_quote_missing_real_assets']}**.",
        f"- BGM: **{summary['bgm_sections']}** sections, **{summary['bgm_active_entries']}** active entries, **{summary['bgm_resolved_entries']}** resolved entries, **{summary['bgm_unique_referenced_files']}** unique referenced OGGs; **{summary['bgm_bp_references']}** `BP` script references across **{summary['bgm_bp_distinct_indices']}** indices.", "",
        "## SEList Banks and Character Voice Ownership", "",
        "| Bank | Slot | Character | Active | Resolved | Missing | Disabled | Archive | Note |",
        "|---|---:|---|---:|---:|---:|---:|---|---|",
    ]
    for bank in payload["banks"]:
        slot = f"{bank['character_slot']:02d}" if bank["character_slot"] is not None else "-"
        lines.append(
            f"| `{bank['bank_owner']}` | {slot} | {bank['character_name']} | {bank['active_count']} | {bank['resolved_active_count']} | {len(bank['missing_active'])} | {bank['disabled_count']} | {bank['source_archive']} | {bank['note']} |"
        )
    lines += ["", "### Missing Active SeList Targets", ""]
    missing_selist = summary["known_unresolved_references"]["se_list_missing"]
    if missing_selist:
        lines += ["| Bank | Cue | Stem | Note | Line | SeList |", "|---|---:|---|---|---:|---|"]
        for item in missing_selist:
            lines.append(f"| `{item['bank_owner']}` | {item['cue_index']} | `{item['stem']}` | {item['note']} | {item['line']} | `{item['se_list']}` |")
        lines += ["", "This single missing reference (`b_ryougi` cue 243 `ryougi_SE_AD2`) is retained as an observed retail data gap; its note says it is the AD shuba-shuba effect, but no matching WAV exists in the 3,615-file battle bank."]
    else:
        lines.append("None.")
    lines += ["", "### Cue Category Distribution (resolved active mappings)", "", "| Category | Mappings |", "|---|---:|"]
    for category, count in summary["cue_categories"].items():
        lines.append(f"| `{category}` | {count:,} |")
    lines += [
        "", "Categories are inferred from each mapping's Japanese/English `//` note with the keyword table in `tools/audio_metadata.py`; unannotated cues remain explicitly marked `unannotated`.", "",
        "## Story Voice References", "",
        f"- Scanned scripts: **{summary['story_scripts_scanned']}**; scripts containing `SE`: **{summary['story_script_scripts_with_se']}**.",
        f"- Resolved references by target domain: `{json.dumps(summary['story_se_resolved_domains'], ensure_ascii=False)}`.",
        f"- Unreferenced `se/story_se` files: **{summary['unreferenced_counts']['story_se']}** (kept in the inventory with exact reason).", "",
        "### Missing Story SE Assets", "",
    ]
    missing_story = summary["known_unresolved_references"]["story_se_missing"]
    if missing_story:
        lines += ["| Script | Archive | Line | Stem | Preceding face | Dialogue preview |", "|---|---|---:|---|---|---|"]
        for item in missing_story:
            preview = (item["dialogue_preview"] or "").replace("|", "\\|")[:100]
            lines.append(f"| `{item['script']}` | {item['archive']} | {item['line']} | `{item['stem']}` | `{item['preceding_face_command'] or '-'}` | {preview} |")
        lines += ["", "All four missing story references occur in Japanese `0007` boss scripts; no matching OGG exists under `story_se`, `windemo_se`, `normal_se`, or `battle_se`."]
    else:
        lines.append("None.")
    lines += ["", "### Unreferenced Story Voice Samples", ""]
    unref_story = payload["unreferenced_by_domain"]["story_se"]
    if unref_story:
        lines.append("| Path | Character/pool inference | Duration | Reason |")
        lines.append("|---|---|---:|---|")
        for item in unref_story[:40]:
            duration = f"{item['duration_seconds']:.2f}s" if item["duration_seconds"] is not None else "-"
            lines.append(f"| `{item['path']}` | {item['character_name']} | {duration} | {item['reason']} |")
        if len(unref_story) > 40:
            lines.append(f"| ... | | | {len(unref_story) - 40} more in `catalog/voices.json` / `audio_inventory.csv` |")
    lines += [
        "", "## Win Quotes and Win-Demo Voice", "",
        f"- Files: **{summary['win_quote_files']}** (38 Japanese `0007`, 29 English `0008`); rows: **{summary['win_quote_rows']:,}**.",
        f"- Formats: `{json.dumps(summary['win_quote_formats'], ensure_ascii=False)}`.",
        f"- Voice-backed `.adx` rows: **{summary['win_quote_voice_rows']:,}**; unique stems: **{summary['win_quote_voice_unique_stems']:,}**; resolved rows: **{summary['win_quote_voice_resolved_rows']:,}**.",
        f"- Placeholder tokens (`dammy`/`null`): **{summary['win_quote_placeholders']}**; genuinely missing voice assets: **{summary['win_quote_missing_real_assets']}**; unparsed lines: **{summary['win_quote_unparsed_lines']}**.",
        f"- Unreferenced `se/windemo_se` files: **{summary['unreferenced_counts']['windemo_se']}** (alternate/extra takes not named by active win-quote rows or `SE` commands).", "",
        "### Placeholder Win-Quote Voice References", "",
    ]
    placeholders = summary["known_unresolved_references"]["win_quote_placeholders"]
    if placeholders:
        lines += ["| File | Archive | Line | Speaker | Opponent | Token |", "|---|---|---:|---|---:|---|"]
        for item in placeholders:
            lines.append(f"| `{item['file']}` | {item['archive']} | {item['line']} | {item['speaker_name']} | {item['opponent_slot']} | `{item['sound_file']}` |")
    else:
        lines.append("None.")
    lines += ["", "### Win-Quote Format Summary", "", "| Format | Rows |", "|---|---:|"]
    for fmt, count in summary["win_quote_formats"].items():
        lines.append(f"| `{fmt}` | {count:,} |")
    lines += [
        "", "## BGM Registry", "",
        f"All **{summary['bgm_sections']}** `[BGM_NNN]` sections from `Bgm/bgm.txt` are listed below. Commented-out `//File` candidates are preserved; active `File` lines override them (notably `BGM_055` disables `bgmme55` and points to `bgmme56`).", "",
        "| BGM | File | Title / comment | Loop | Loop pos | Resolved | BP uses | Duration |",
        "|---:|---|---|---:|---:|---|---:|---:|",
    ]
    for entry in payload["bgm_entries"]:
        asset = inventory_by_path.get((entry.get("asset_path") or "").lower())
        duration = f"{asset['duration_seconds']:.1f}s" if asset and asset["duration_seconds"] is not None else "-"
        title = (entry.get("title_comment") or "").replace("|", "\\|")[:85]
        loop_pos = f"{entry['loop_pos']:.3f}" if entry["loop_pos"] is not None else "-"
        lines.append(
            f"| {entry['index']:03d} | `{entry['file'] or '-'}` | {title} | {entry['is_loop'] if entry['is_loop'] is not None else '-'} | {loop_pos} | {entry['resolved']} | {entry.get('bp_usage_count', 0)} | {duration} |"
        )
    lines += [
        "", "`bgmme55.ogg` exists in the archive but is not used by any active BGM section; it is classified `bgm_unreferenced_file` in the inventory.", "",
        "## Normal SE and Code-Loaded Audio", "",
        f"- `se/normal_se`: **{summary['domains']['normal_se']['files']}** WAV files, loaded as `SE%03d.wav` by `FUN_004dda10`.",
        "- Story scripts may also reference normal SE stems; resolved script references are included in `story_voice_references.csv` when their target domain is `normal_se`.",
        "- `FUN_0041c330` loads `<owner>_SeList.txt` and resolves `se/battle_se/<stem>`; `FUN_004dd5d0` parses the BGM registry; `FUN_004ddc40` opens a BGM stream by numeric index (confirmed by the win screen calling it with `0x62` = `BGM_098`).", "",
        "## Unreferenced Assets (Explicit Register)", "",
        "| Domain | Count | Representative classification |", "|---|---:|---|",
    ]
    for domain in ("battle_se", "story_se", "windemo_se", "bgm"):
        rows = payload["unreferenced_by_domain"][domain]
        kinds = ", ".join(f"{name} ({count})" for name, count in collections.Counter(row["classification"] for row in rows).most_common())
        lines.append(f"| `{domain}` | {len(rows)} | {kinds or '-'} |")
    lines += [
        "", "Every unreferenced file is still present in `audio_inventory.csv` with `referenced=false` and a concrete `unreferenced_reason`; no audio file is silently dropped.", "",
        "## Output Files", "",
        "- `catalog/voices.json` - nested full index (banks, cues, story refs, win quotes, BGM, inventory, unreferenced lists).",
        "- `catalog/voices_summary.json` - counts and integrity summary.",
        "- `catalog/voices.csv` / `audio_inventory.csv` - flat voice asset and all-audio tables.",
        "- `catalog/voice_banks.csv`, `battle_voice_cues.csv`, `story_voice_references.csv`, `win_quote_voice_index.csv`, `bgm_tracks.csv` - normalized tables for tooling.",
    ]
    (DOCS / "VOICE_AND_AUDIO_INDEX.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
