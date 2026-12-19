"""Audio format metadata and MBAACC voice-bank naming helpers."""

from __future__ import annotations

import re
import struct
from pathlib import Path


CHARACTER_SLOTS = {
    0: "SION", 1: "ARC", 2: "CIEL", 3: "AKIHA", 4: "HISUI_AND_KOHAKU", 5: "HISUI", 6: "KOHAKU",
    7: "SHIKI", 8: "MIYAKO", 9: "WARAKIA", 10: "NERO", 11: "V_SION", 12: "WARC", 13: "AKAAKIHA",
    14: "M_HISUI", 15: "NANAYA", 16: "G_AKIHA", 17: "SATSUKI", 18: "LEN", 19: "P_CIEL", 20: "NECO",
    22: "AOKO", 23: "WLEN", 25: "NECHAOS", 27: "G_CHAOS", 28: "KISHIMA", 29: "S_AKIHA", 30: "RIES",
    31: "ROA", 32: "HERMES", 33: "RYOUGI", 34: "MECH_AND_NECO", 35: "MECH_AND_KOHAKU", 51: "P_ARC",
    53: "B_AKIHA", 54: "B_MIYAKO", 55: "B_WARAKIA", 56: "B_AOKO", 57: "B_WLEN", 58: "B_MECH_AND_KOHAKU",
}


BANK_OWNERS = {
    "akaakiha": (13, "AKAAKIHA", "Base voice bank for Aka Akiha"),
    "akiha": (3, "AKIHA", "Base voice bank for Akiha"),
    "aoko": (22, "AOKO", "Base voice bank for Aoko"),
    "arc": (1, "ARC", "Base voice bank for Arcueid"),
    "b_akiha": (53, "B_AKIHA", "Boss-rush Akiha voice bank"),
    "b_aoko": (56, "B_AOKO", "Boss-rush Aoko voice bank"),
    "b_arc": (None, "B_ARC", "Boss/alternate Arcueid bank (not a charaselect slot)"),
    "b_hermes": (None, "B_HERMES", "Boss Hermes/Osiris battle bank"),
    "b_kohaku_m": (None, "B_KOHAKU_M", "Boss Kohaku_M component bank"),
    "b_m_hisui_p": (None, "B_M_HISUI_P", "Boss Mech-Hisui P component bank"),
    "b_miyako": (54, "B_MIYAKO", "Boss-rush Miyako voice bank"),
    "b_ryougi": (None, "B_RYOUGI", "Boss/alternate Ryougi voice bank"),
    "b_warakia": (55, "B_WARAKIA", "Boss-rush Warakia voice bank"),
    "b_wlen": (57, "B_WLEN", "Boss-rush White Len voice bank"),
    "ciel": (2, "CIEL", "Base voice bank for Ciel"),
    "g_akiha": (16, "G_AKIHA", "Giant Akiha voice bank"),
    "hermes": (32, "HERMES", "Hermes/Osiris bank"),
    "hisui": (5, "HISUI", "Base voice bank for Hisui"),
    "kishima": (28, "KISHIMA", "Kishima Kouma voice bank"),
    "kohaku": (6, "KOHAKU", "Base voice bank for Kohaku"),
    "kohaku_m": (None, "KOHAKU_M", "Kohaku_M component bank for composite fighter"),
    "len": (18, "LEN", "Base voice bank for Len"),
    "m_hisui": (14, "M_HISUI", "Mech-Hisui base voice bank"),
    "m_hisui_m": (None, "M_HISUI_M", "Mech-Hisui M component bank for Mech & Neco"),
    "m_hisui_p": (None, "M_HISUI_P", "Mech-Hisui P component bank for Mech & Kohaku"),
    "miyako": (8, "MIYAKO", "Base voice bank for Miyako"),
    "nanaya": (15, "NANAYA", "Nanaya Shiki voice bank"),
    "nechaos": (25, "NECHAOS", "Neco & Mech-Hisui combination bank"),
    "neco": (20, "NECO", "Neco-Arc voice bank"),
    "neco_p": (None, "NECO_P", "Neco P component bank"),
    "nero": (10, "NERO", "Nero Chaos voice bank"),
    "p_arc": (51, "P_ARC", "Princess Arcueid voice bank"),
    "p_arc_d": (None, "P_ARC_D", "Princess Arc companion/dummy bank"),
    "p_ciel": (19, "P_CIEL", "Powered Ciel voice bank"),
    "ries": (30, "RIES", "Riesbyfe voice bank"),
    "roa": (31, "ROA", "Roa voice bank"),
    "ryougi": (33, "RYOUGI", "Ryougi Shiki voice bank"),
    "s_akiha": (29, "S_AKIHA", "Sion/Akiha shared story bank"),
    "satsuki": (17, "SATSUKI", "Satsuki Yumizuka voice bank"),
    "shiki": (7, "SHIKI", "Tohno Shiki voice bank"),
    "sion": (0, "SION", "Sion Eltnam Atlasia voice bank"),
    "v_sion": (11, "V_SION", "Vampire Sion voice bank"),
    "warakia": (9, "WARAKIA", "Warakia voice bank"),
    "warc": (12, "WARC", "Warcueid voice bank"),
    "wlen": (23, "WLEN", "White Len voice bank"),
}


WIN_FILE_ALIASES = {
    "f_ciel": (19, "P_CIEL"),
    "gakiha": (16, "G_AKIHA"),
    "riesex": (30, "RIES"),
    "g_chaos": (27, "G_CHAOS"),
}


def char_name(code: int | None) -> str:
    if code is None:
        return "unknown"
    return CHARACTER_SLOTS.get(code, f"character_{code}")


def bank_owner_metadata(owner: str) -> dict:
    key = owner.lower()
    slot, name, note = BANK_OWNERS.get(key, (None, owner, f"Unmapped SeList owner {owner}"))
    return {"owner_key": key, "character_slot": slot, "character_name": name, "character_key": name.lower(), "note": note}


def win_file_character(file_key: str) -> dict:
    key = file_key.lower()
    if key in WIN_FILE_ALIASES:
        slot, name = WIN_FILE_ALIASES[key]
        return {"character_slot": slot, "character_name": name}
    for slot, name in CHARACTER_SLOTS.items():
        if name.lower() == key:
            return {"character_slot": slot, "character_name": name}
    return {"character_slot": None, "character_name": key.upper()}


def cue_category(note: str) -> tuple[str, str]:
    low = note.lower()
    checks = [
        ("guard_crush", ("ガークラ", "guard crush")),
        ("time_up", ("タイムアップ", "time up")),
        ("ko_or_defeat", ("レアko", "koやられ", "ｋｏ", "ko", "やられ")),
        ("wakeup", ("起き上がり",)),
        ("air_recovery", ("復帰",)),
        ("guard", ("ガード",)),
        ("throw", ("投げ", "つかまえた", "だーんく")),
        ("dodge", ("避け", "バクステ")),
        ("dash", ("ダッシュ",)),
        ("heat_activation", ("開放", "強制開放")),
        ("intro_or_win", ("登場", "決着", "勝利")),
        ("damage_reaction", ("ダメージ",)),
        ("shield", ("シールド",)),
        ("ex_attack", ("ex", "ａｄ", "ad")),
        ("attack_callout", ("弱", "中", "強", "空中", "ｂｅｂ", "beb", "236", "214", "623", "22a", "22b", "22c", "66ex")),
    ]
    for category, needles in checks:
        if any(needle in low for needle in needles):
            return category, "Medium"
    if note.strip():
        return "annotated_other", "Medium"
    return "unannotated", "Unknown"


def story_sound_candidates(stem: str) -> list[str]:
    cleaned = re.sub(r"\.(?:wav|ogg|adx)$", "", stem.strip(), flags=re.IGNORECASE)
    candidates = [cleaned]
    if "+" in cleaned:
        candidates.append(cleaned.replace("+", "_"))
    if cleaned.endswith("_"):
        candidates.append(cleaned.rstrip("_"))
    if re.search(r"_[bcm]$", cleaned, flags=re.IGNORECASE):
        candidates.append(cleaned[:-2])
    return list(dict.fromkeys(candidates))


def parse_wav_metadata(path: Path) -> dict:
    try:
        data = path.read_bytes()
    except OSError:
        return {}
    if len(data) < 44 or data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        return {}
    cursor = 12
    fmt = None
    data_size = None
    while cursor + 8 <= len(data):
        chunk_id = data[cursor : cursor + 4]
        chunk_size = struct.unpack_from("<I", data, cursor + 4)[0]
        body = cursor + 8
        if chunk_id == b"fmt " and body + 16 <= len(data):
            tag, channels, rate, byte_rate, block_align, bits = struct.unpack_from("<HHIIHH", data, body)
            fmt = {"format_tag": tag, "channels": channels, "sample_rate": rate, "byte_rate": byte_rate, "block_align": block_align, "bits_per_sample": bits}
        elif chunk_id == b"data":
            data_size = chunk_size
        cursor = body + chunk_size + (chunk_size & 1)
        if fmt and data_size is not None:
            break
    if not fmt:
        return {}
    duration = None
    if data_size is not None and fmt["byte_rate"]:
        duration = round(data_size / fmt["byte_rate"], 4)
    return {**fmt, "audio_format": "wav_pcm", "duration_seconds": duration, "data_bytes": data_size}


def parse_ogg_metadata(path: Path) -> dict:
    try:
        with path.open("rb") as handle:
            head = handle.read(256)
            handle.seek(0, 2)
            size = handle.tell()
            handle.seek(max(0, size - 65536))
            tail = handle.read()
    except OSError:
        return {}
    ident = head.find(b"\x01vorbis")
    if ident < 0 or ident + 16 > len(head):
        return {"audio_format": "ogg", "duration_seconds": None}
    channels = head[ident + 11]
    sample_rate = struct.unpack_from("<I", head, ident + 12)[0]
    last_page = tail.rfind(b"OggS")
    granule = struct.unpack_from("<Q", tail, last_page + 6)[0] if last_page >= 0 and last_page + 14 <= len(tail) else 0
    duration = round(granule / sample_rate, 4) if sample_rate and granule > 0 else None
    return {"audio_format": "ogg_vorbis", "channels": channels, "sample_rate": sample_rate, "duration_seconds": duration, "granule_position": granule}


def parse_audio_metadata(path: Path) -> dict:
    suffix = path.suffix.lower()
    if suffix == ".wav":
        return parse_wav_metadata(path)
    if suffix == ".ogg":
        return parse_ogg_metadata(path)
    return {}
