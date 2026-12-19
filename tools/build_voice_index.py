#!/usr/bin/env python3
"""Build the complete voice, win-quote, BGM, and audio-accounting index."""

from __future__ import annotations

import collections
import csv
import json
import statistics
from pathlib import Path

from audio_metadata import bank_owner_metadata, char_name, parse_audio_metadata
from voice_parsers import AudioResolver, parse_bgm_registry, parse_bgm_script_usage, parse_se_list, parse_story_scripts, parse_win_quotes
from voice_writer import write_csvs, write_docs


ROOT = Path(__file__).resolve().parent.parent
RECON = ROOT / "reconstruction"
CATALOG = RECON / "catalog"
DOCS = RECON / "docs"
TEXT_ROOT = ROOT / "extracted" / "readable" / "text"

STORY_POOL_ALIASES = {
    "hisxkoh": (4, "HISUI_AND_KOHAKU"),
    "mekxnec": (34, "MECH_AND_NECO"),
    "kohxmek": (35, "MECH_AND_KOHAKU"),
    "sarc": (None, "SARC (special Arc pool)"),
    "boss": (None, "BOSS shared pool"),
    "maou": (None, "MAOU / boss narrative pool"),
    "v": (11, "V_SION"),
}
BATTLE_UNREF_PREFIX = {
    "p_ciel": (19, "P_CIEL"),
    "sarc": (None, "SARC (special Arc pool)"),
    "mekxnec": (34, "MECH_AND_NECO"),
    "m_hisui": (14, "M_HISUI"),
    "arc": (1, "ARC"),
    "neco": (20, "NECO"),
}


def slug(text: str) -> str:
    import re
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")[:120]


def infer_pool(stem: str, domain: str) -> dict:
    if domain == "battle_se":
        match = stem.split("_B", 1)
        prefix = match[0].lower() if len(match) == 2 else stem.split("_", 1)[0].lower()
        if prefix in BATTLE_UNREF_PREFIX:
            slot, name = BATTLE_UNREF_PREFIX[prefix]
            return {"pool_key": prefix, "character_slot": slot, "character_name": name, "inference": "filename_prefix"}
        meta = bank_owner_metadata(prefix)
        return {"pool_key": prefix, "character_slot": meta["character_slot"], "character_name": meta["character_name"], "inference": "bank_owner_map"}
    prefix = stem.split("_", 1)[0].lower()
    if prefix in STORY_POOL_ALIASES:
        slot, name = STORY_POOL_ALIASES[prefix]
        return {"pool_key": prefix, "character_slot": slot, "character_name": name, "inference": "story_pool_alias"}
    meta = bank_owner_metadata(prefix)
    if meta["character_name"] != prefix or prefix in ("arc", "akiha", "ciel", "hisui", "kohaku", "len", "neco", "nero", "ries", "roa", "ryougi", "satsuki", "shiki", "sion", "warakia", "warc", "wlen", "aoko"):
        return {"pool_key": prefix, "character_slot": meta["character_slot"], "character_name": meta["character_name"], "inference": "bank_owner_map"}
    return {"pool_key": prefix, "character_slot": None, "character_name": prefix.upper(), "inference": "filename_prefix"}


def main() -> int:
    manifest = json.loads((RECON / "assets" / "asset_manifest.json").read_text(encoding="utf-8"))["files"]
    audio_records = [record for record in manifest if record["category"] in ("audio_ogg", "audio_wav")]
    audio_records.sort(key=lambda record: record["path"].lower())
    resolver = AudioResolver(audio_records)
    manifest_by_path: dict[str, list[dict]] = collections.defaultdict(list)
    for record in manifest:
        manifest_by_path[record["path"].lower()].append(record)

    banks = [parse_se_list(path, resolver, manifest_by_path) for path in sorted(TEXT_ROOT.rglob("*_SeList.txt.utf8.txt"))]
    win_rows, win_files, win_unmatched = parse_win_quotes(TEXT_ROOT, resolver)
    story_refs, script_summaries = parse_story_scripts(TEXT_ROOT, resolver)
    bgm_entries, bgm_sources = parse_bgm_registry(TEXT_ROOT, resolver)
    bp_refs = parse_bgm_script_usage(TEXT_ROOT)
    print(f"parsed banks={len(banks)} win_rows={len(win_rows)} story_refs={len(story_refs)} bgm={len(bgm_entries)} bp={len(bp_refs)}", flush=True)

    bank_refs_by_asset: dict[str, list[dict]] = collections.defaultdict(list)
    for bank in banks:
        for cue in bank["active_mappings"]:
            if cue["resolved"]:
                bank_refs_by_asset[cue["asset_path"].lower()].append({
                    "bank_owner": bank["bank_owner"], "character_slot": bank["character_slot"],
                    "character_name": bank["character_name"], "cue_index": cue["cue_index"],
                    "stem": cue["stem"], "note": cue["note"], "cue_category": cue["cue_category"],
                    "se_list": bank["asset_path"],
                })
    story_refs_by_asset: dict[str, list[dict]] = collections.defaultdict(list)
    for ref in story_refs:
        if ref["resolved"]:
            story_refs_by_asset[ref["asset_path"].lower()].append(ref)
    win_rows_by_asset: dict[str, list[dict]] = collections.defaultdict(list)
    for row in win_rows:
        if row["resolved"]:
            win_rows_by_asset[row["asset_path"].lower()].append(row)
    bgm_entries_by_asset: dict[str, list[dict]] = collections.defaultdict(list)
    for entry in bgm_entries:
        if entry["resolved"]:
            bgm_entries_by_asset[entry["asset_path"].lower()].append(entry)
    bp_by_index: dict[int, list[dict]] = collections.defaultdict(list)
    for ref in bp_refs:
        bp_by_index[ref["bgm_index"]].append(ref)
    for entry in bgm_entries:
        entry["bp_usage_count"] = len(bp_by_index.get(entry["index"], []))
        entry["bp_usage_scripts"] = sorted({ref["script"] for ref in bp_by_index.get(entry["index"], [])})[:8]

    inventory: list[dict] = []
    for record_index, record in enumerate(audio_records):
        if record_index and record_index % 1000 == 0:
            print(f"audio metadata {record_index}/{len(audio_records)}", flush=True)
        path = record["path"]
        low = path.lower()
        if low.startswith("se/battle_se/"):
            domain = "battle_se"
        elif low.startswith("se/story_se/"):
            domain = "story_se"
        elif low.startswith("se/windemo_se/"):
            domain = "windemo_se"
        elif low.startswith("se/normal_se/"):
            domain = "normal_se"
        elif low.startswith("bgm/"):
            domain = "bgm"
        else:
            domain = "other_audio"
        stem = Path(path).stem
        meta = parse_audio_metadata(ROOT / record["raw_file"])
        bank_refs = bank_refs_by_asset.get(low, [])
        story_refs_for_asset = story_refs_by_asset.get(low, [])
        win_refs_for_asset = win_rows_by_asset.get(low, [])
        bgm_refs_for_asset = bgm_entries_by_asset.get(low, [])
        bp_count = sum(len(bp_by_index.get(entry["index"], [])) for entry in bgm_refs_for_asset)
        bp_indices = sorted({entry["index"] for entry in bgm_refs_for_asset})
        pool = infer_pool(stem, domain)
        if bank_refs:
            pool = {
                "pool_key": bank_refs[0]["bank_owner"].lower(),
                "character_slot": bank_refs[0]["character_slot"],
                "character_name": bank_refs[0]["character_name"],
                "inference": "se_list_bank",
            }
        elif win_refs_for_asset:
            first = win_refs_for_asset[0]
            pool = {"pool_key": first["speaker_name"].lower(), "character_slot": first["speaker_slot"], "character_name": first["speaker_name"], "inference": "win_quote_file"}

        reference_count = len(bank_refs) + len(story_refs_for_asset) + len(win_refs_for_asset) + len(bgm_refs_for_asset)
        referenced = reference_count > 0
        referenced_via = []
        if bank_refs:
            referenced_via.append("SeList")
        if story_refs_for_asset:
            referenced_via.append("story_SE")
        if win_refs_for_asset:
            referenced_via.append("win_quote_adx")
        if bgm_refs_for_asset:
            referenced_via.append("bgm_registry")
        if domain == "normal_se" and not referenced:
            referenced = True
            referenced_via.append("normal_se_code_catalog_FUN_004dda10")
        if domain == "battle_se":
            classification = "battle_voice_se_list" if bank_refs else "battle_voice_unreferenced_by_selist"
            unreferenced_reason = None if bank_refs else "No active SeList mapping in any of the 45 character/component banks"
        elif domain == "story_se":
            classification = "story_voice_referenced" if story_refs_for_asset else "story_voice_unreferenced"
            unreferenced_reason = None if story_refs_for_asset else "No SE command in any 0007/0008 story script references this stem"
        elif domain == "windemo_se":
            if win_refs_for_asset:
                classification = "win_quote_voice_referenced"
                unreferenced_reason = None
            elif story_refs_for_asset:
                classification = "story_script_windemo_voice_referenced"
                unreferenced_reason = None
            else:
                classification = "windemo_voice_unreferenced"
                unreferenced_reason = "No win-quote .adx row or story SE command references this stem"
        elif domain == "normal_se":
            classification = "normal_se_script_referenced" if story_refs_for_asset else "system_se_code_catalog"
            unreferenced_reason = None
        elif domain == "bgm":
            classification = "bgm_registry_track" if bgm_refs_for_asset else "bgm_unreferenced_file"
            unreferenced_reason = None if bgm_refs_for_asset else "No active BGM_NNN File entry resolves to this OGG"
        else:
            classification = "other_audio"
            unreferenced_reason = None if referenced else "Unclassified audio"

        inventory.append({
            "asset_id": slug(path),
            "path": path,
            "raw_file": record["raw_file"],
            "domain": domain,
            "stem": stem,
            "extension": record["extension"],
            "category": record["category"],
            "archive": record["archive"],
            "size": record["size"],
            "sha256": record["sha256"],
            "audio_format": meta.get("audio_format"),
            "channels": meta.get("channels"),
            "sample_rate": meta.get("sample_rate"),
            "bits_per_sample": meta.get("bits_per_sample"),
            "byte_rate": meta.get("byte_rate"),
            "duration_seconds": meta.get("duration_seconds"),
            "classification": classification,
            "referenced": referenced,
            "reference_count": reference_count,
            "referenced_via": referenced_via,
            "bank_reference_count": len(bank_refs),
            "story_reference_count": len(story_refs_for_asset),
            "win_quote_reference_count": len(win_refs_for_asset),
            "bgm_entry_count": len(bgm_refs_for_asset),
            "bgm_indices": [entry["index"] for entry in bgm_refs_for_asset],
            "bp_usage_count": bp_count,
            "bp_indices": bp_indices,
            "character_slot": pool["character_slot"],
            "character_name": pool["character_name"],
            "pool_key": pool["pool_key"],
            "character_inference": pool["inference"],
            "unreferenced_reason": unreferenced_reason,
        })

    # Matching/voice views.
    inventory_by_low = {row["path"].lower(): row for row in inventory}
    battle_cues: list[dict] = []
    for bank in banks:
        for cue in bank["active_mappings"]:
            asset = inventory_by_low.get((cue["asset_path"] or "").lower())
            battle_cues.append({
                "bank_owner": bank["bank_owner"], "character_slot": bank["character_slot"],
                "character_name": bank["character_name"], "cue_index": cue["cue_index"],
                "stem": cue["stem"], "note": cue["note"], "cue_category": cue["cue_category"],
                "category_confidence": cue["category_confidence"], "line": cue["line"],
                "resolved": cue["resolved"], "asset_path": cue["asset_path"],
                "resolution_status": "resolved" if cue["resolved"] else "missing_asset",
                "duration_seconds": asset["duration_seconds"] if asset else None,
                "se_list": bank["asset_path"],
            })
    win_quote_voice_rows = [row for row in win_rows if row["format"] == "adx_voice"]
    voice_assets = [
        row for row in inventory
        if row["domain"] in ("battle_se", "story_se", "windemo_se")
    ]
    for row in voice_assets:
        low = row["path"].lower()
        row["bank_owners"] = sorted({ref["bank_owner"] for ref in bank_refs_by_asset.get(low, [])})
        row["cue_indices"] = sorted({ref["cue_index"] for ref in bank_refs_by_asset.get(low, [])})
        row["cue_categories"] = sorted({ref["cue_category"] for ref in bank_refs_by_asset.get(low, [])})
        row["cue_notes"] = sorted({ref["note"] for ref in bank_refs_by_asset.get(low, []) if ref["note"]})[:8]
        row["win_quote_speakers"] = sorted({ref["speaker_name"] for ref in win_rows_by_asset.get(low, [])})
        row["win_quote_texts"] = [ref["text"][:180] for ref in win_rows_by_asset.get(low, [])[:3] if ref["text"]]
        row["story_reference_scripts"] = sorted({ref["script"] for ref in story_refs_by_asset.get(low, [])})[:8]

    # Summary aggregates.
    domain_summary = {}
    for domain in ("battle_se", "story_se", "windemo_se", "normal_se", "bgm"):
        rows = [row for row in inventory if row["domain"] == domain]
        durations = [row["duration_seconds"] for row in rows if row["duration_seconds"] is not None]
        domain_summary[domain] = {
            "files": len(rows),
            "referenced_files": sum(1 for row in rows if row["referenced"]),
            "unreferenced_files": sum(1 for row in rows if not row["referenced"]),
            "total_bytes": sum(row["size"] for row in rows),
            "total_duration_seconds": round(sum(durations), 3) if durations else 0,
            "median_duration_seconds": round(statistics.median(durations), 3) if durations else None,
            "max_duration_seconds": round(max(durations), 3) if durations else None,
            "with_parsed_duration": len(durations),
        }
    missing_selist = [
        {"bank_owner": bank["bank_owner"], "cue_index": cue["cue_index"], "stem": cue["stem"], "note": cue["note"], "line": cue["line"], "se_list": bank["asset_path"]}
        for bank in banks for cue in bank["missing_active"]
    ]
    missing_story = [
        {"script": ref["script"], "archive": ref["archive"], "language": ref["language"], "line": ref["line"], "stem": ref["stem"], "preceding_face_command": ref["preceding_face_command"], "dialogue_preview": ref["dialogue_preview"]}
        for ref in story_refs if not ref["resolved"]
    ]
    placeholder_win = [
        {"file": row["file"], "archive": row["archive"], "line": row["line"], "speaker_name": row["speaker_name"], "opponent_slot": row["opponent_slot"], "sound_file": row["sound_file"], "stem": row["stem"]}
        for row in win_rows if row["resolution_status"] == "placeholder_token"
    ]
    missing_win_real = [row for row in win_rows if row["resolution_status"] == "missing_asset"]

    unreferenced_by_domain = {
        domain: [
            {"path": row["path"], "classification": row["classification"], "character_name": row["character_name"], "duration_seconds": row["duration_seconds"], "reason": row["unreferenced_reason"]}
            for row in inventory if row["domain"] == domain and not row["referenced"]
        ]
        for domain in ("battle_se", "story_se", "windemo_se", "bgm")
    }
    cue_category_counts = collections.Counter(cue["cue_category"] for cue in battle_cues if cue["resolved"])
    summary = {
        "audio_records_in_manifest": len(audio_records),
        "audio_unique_paths": len({row["path"] for row in audio_records}),
        "inventory_rows": len(inventory),
        "voice_assets": len(voice_assets),
        "se_list_banks": len(banks),
        "se_list_active_mappings": sum(bank["active_count"] for bank in banks),
        "se_list_disabled_mappings": sum(bank["disabled_count"] for bank in banks),
        "se_list_resolved_active_mappings": sum(bank["resolved_active_count"] for bank in banks),
        "se_list_missing_active_mappings": len(missing_selist),
        "battle_cue_rows": len(battle_cues),
        "story_scripts_scanned": len(script_summaries),
        "story_script_scripts_with_se": sum(1 for script in script_summaries if script["se_references"] > 0),
        "story_se_references": len(story_refs),
        "story_se_unique_stems": len({ref["stem"].lower() for ref in story_refs}),
        "story_se_resolved_references": sum(1 for ref in story_refs if ref["resolved"]),
        "story_se_missing_references": len(missing_story),
        "story_se_resolved_domains": dict(sorted(collections.Counter(ref["asset_path"].split("/")[1] for ref in story_refs if ref["resolved"]).items())),
        "win_quote_files": len(win_files),
        "win_quote_rows": len(win_rows),
        "win_quote_voice_rows": len(win_quote_voice_rows),
        "win_quote_voice_unique_stems": len({row["stem"].lower() for row in win_quote_voice_rows}),
        "win_quote_voice_resolved_rows": sum(1 for row in win_quote_voice_rows if row["resolved"]),
        "win_quote_placeholders": len(placeholder_win),
        "win_quote_missing_real_assets": len(missing_win_real),
        "win_quote_unparsed_lines": len(win_unmatched),
        "win_quote_formats": dict(sorted(collections.Counter(row["format"] for row in win_rows).items())),
        "bgm_sections": len(bgm_entries),
        "bgm_active_entries": sum(1 for entry in bgm_entries if entry["file"]),
        "bgm_resolved_entries": sum(1 for entry in bgm_entries if entry["resolved"]),
        "bgm_unique_referenced_files": len({entry["asset_path"].lower() for entry in bgm_entries if entry["resolved"]}),
        "bgm_bp_references": len(bp_refs),
        "bgm_bp_distinct_indices": len(bp_by_index),
        "domains": domain_summary,
        "cue_categories": dict(sorted(cue_category_counts.items())),
        "unreferenced_counts": {domain: len(rows) for domain, rows in unreferenced_by_domain.items()},
        "known_unresolved_references": {
            "se_list_missing": missing_selist,
            "story_se_missing": missing_story,
            "win_quote_placeholders": placeholder_win,
            "win_quote_missing_real_assets": [
                {"file": row["file"], "line": row["line"], "stem": row["stem"]} for row in missing_win_real
            ],
        },
    }
    payload = {
        "format": "mbaacc-voice-audio-index-v1",
        "summary": summary,
        "banks": banks,
        "battle_cues": battle_cues,
        "story_voice_references": story_refs,
        "script_summaries": script_summaries,
        "win_quote_files": win_files,
        "win_quotes": win_rows,
        "win_quote_unmatched_lines": win_unmatched,
        "bgm_entries": bgm_entries,
        "bgm_sources": bgm_sources,
        "bgm_bp_references": bp_refs,
        "voice_assets": voice_assets,
        "audio_inventory": inventory,
        "unreferenced_by_domain": unreferenced_by_domain,
    }
    print("building payload complete", flush=True)
    CATALOG.mkdir(parents=True, exist_ok=True)
    DOCS.mkdir(parents=True, exist_ok=True)
    components = {
        "audio_inventory": ("audio_inventory.json", inventory),
        "voice_assets": ("voice_assets.json", voice_assets),
        "battle_voice_cues": ("battle_voice_cues.json", battle_cues),
        "story_voice_references": ("story_voice_references.json", story_refs),
        "win_quotes": ("win_quotes.json", win_rows),
        "bgm_tracks": ("bgm_tracks.json", bgm_entries),
    }
    component_index = {}
    for key, (filename, rows) in components.items():
        (CATALOG / filename).write_text(json.dumps({"format": payload["format"], "component": key, "count": len(rows), "items": rows}, ensure_ascii=False, indent=2), encoding="utf-8")
        component_index[key] = {"path": f"catalog/{filename}", "count": len(rows)}
        print(f"wrote {filename} ({len(rows)})", flush=True)
    (CATALOG / "audio_unreferenced.json").write_text(json.dumps({"format": payload["format"], "component": "audio_unreferenced", "items": unreferenced_by_domain}, ensure_ascii=False, indent=2), encoding="utf-8")
    component_index["audio_unreferenced"] = {"path": "catalog/audio_unreferenced.json", "count": sum(len(value) for value in unreferenced_by_domain.values())}
    voices_index = {
        "format": payload["format"],
        "description": "Voice/audio index root. Full row data lives in the bounded component files below; this index carries the summary, banks, provenance, unresolved references, and component counts.",
        "summary": summary,
        "banks": banks,
        "bgm_sources": bgm_sources,
        "script_summaries": script_summaries,
        "win_quote_files": win_files,
        "components": component_index,
    }
    (CATALOG / "voices.json").write_text(json.dumps(voices_index, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote voices.json index", flush=True)
    (CATALOG / "voices_summary.json").write_text(json.dumps({"format": payload["format"], "summary": summary, "components": component_index}, ensure_ascii=False, indent=2), encoding="utf-8")
    write_csvs(payload)
    write_docs(payload)
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
