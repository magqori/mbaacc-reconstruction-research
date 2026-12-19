"""Classification and call-graph propagation for the full MBAA.exe function atlas."""

from __future__ import annotations

import collections
import json
import re
from pathlib import Path

from atlas_curated_a import CURATED_A
from atlas_curated_b import CURATED_B
from atlas_curated_c import CURATED_C
from atlas_curated_d import CURATED_D
from atlas_pe import PeImage, clean_text, extract_function_evidence


ROOT = Path(__file__).resolve().parent.parent
RECON = ROOT / "reconstruction"
CATALOG = RECON / "catalog"
FUNCTION_DIR = CATALOG / "functions"


CONTENT_RULES: list[tuple[str, str, str, str, tuple[str, ...]]] = [
    # Strong source-file evidence from literal __FILE__ paths, checked first.
    ("FilePacAndVFS", "FilePac/VFS", "High", "path", ("filepacfunc.cpp",)),
    ("ImageCutter3", "BMP Cutter3 sprite decoding", "High", "path", ("bmpcutfiles.cpp",)),
    ("HA6Scripting", "HA6 animation scripting", "High", "path", ("han6draw.cpp", "han6files.cpp")),
    ("ConfigAndIni", "INI configuration parser", "High", "path", ("inifile.cpp",)),
    ("AudioDirectSound", "DirectSound audio", "High", "path", ("directsoundapp.cpp",)),
    ("GraphicsDirect3D", "Direct3D/graphics", "High", "path", ("d3d_tools.cpp",)),
    ("GraphicsResources", "Graphics resource management", "High", "path", ("grpmanager.cpp",)),
    ("VideoPlayback", "Video playback", "High", "path", ("dshowtool.cpp",)),
    ("Replay", "Replay", "High", "path", ("replayfilerlayer.cpp",)),
    ("UICommon", "Common UI/information", "High", "path", ("informationwindow.cpp",)),
    ("StartupAndRuntime", "Startup/runtime", "High", "path", ("startupdialog.cpp",)),
    ("Audio", "Audio/sound", "High", "path", ("soundproc.cpp",)),
    ("DataAndVFS", "Data/file loading", "Medium", "path", ("apputil.cpp",)),
    # Direct string-literal evidence.
    ("FilePacAndVFS", "FilePac/VFS", "High", "substr", ("packdataversion", "filepac", ".p archive")),
    ("OptionsAndKeyConfig", "Options/key-configuration", "High", "substr", ("optioninfo.ini", "option_menu", "difficulty", "damage level", "_keyconfig.ini", "keyconfig", "chara filter", "replay save")),
    ("MainMenuAndTitle", "Main menu/title", "High", "substr", ("gamemenuinfo.ini", "mainmenu", "arcade_mode", "menu_versus", "title_aa", "title_mainlogo", "press start button")),
    ("CharacterSelect", "Character select", "High", "substr", ("c_sel_aa", "charaselect", "charano_", "csel_", "map_info")),
    ("StageSelect", "Stage select/background registry", "High", "substr", ("bgselect", "stsel_", "bglist.ini")),
    ("ResultsAndRanking", "Results/ranking", "High", "substr", ("ranking_aa", "rank_font", "rank_chara", "win_aa", "win_chara", "_win.txt")),
    ("BattlePresentation", "Battle/versus presentation", "High", "substr", ("vsdemo_aa", "roundcall_aa", "gauge_aa", "ko_name", "rd_stage", "sys_combo", "ko_ef", "challenger_aa")),
    ("ContinueAndGameOver", "Continue/game-over", "High", "substr", ("continue_aa", "gameover_aa", "gameover_")),
    ("Training", "Training", "High", "substr", ("training.ini", "training_display", "enemy_settings", "battle settings", "dummy_recording")),
    ("PauseAndHUD", "Pause/HUD", "High", "substr", ("pauseinfo.ini", "pause menu", "pause_menu")),
    ("CommandList", "Command list", "High", "substr", ("commandcfg.ini", "com_txt", "com_cname", "sys_com00", "command list")),
    ("Replay", "Replay", "High", "substr", ("replayvs", "replayfiler", "mbaareplayfile", "headerreplay", "rep_cha", "replay data")),
    ("Network", "Network/matching", "High", "substr", ("netconnect.dat", "netvsselect", "net_vs_", "returnip/ip.cgi", "e56.us", "matching mode", "connect to host", "host mode")),
    ("StorySystem", "Story/ending", "High", "substr", ("story/battle", "story\\battle", "st_face", "st_name", "st_win00", "story/window", "staffroll", "ed_bg", "ending.txt")),
    ("Audio", "Audio/sound", "High", "substr", ("selist", "bgm.txt", "normal_se", "battle_se", "story_se", "windemo_se", "bgm_%03d")),
    ("AudioDirectSound", "DirectSound audio", "High", "token", ("directsound",)),
    ("Shaders", "Shader/effect", "High", "substr", ("tecnormalangle", "tecbloom", "tecnoise", "bgpointblur", "tecmono", "tecfade", "sh_chara", "shader")),
    ("GraphicsDirect3D", "Direct3D/graphics", "High", "substr", ("d3dx", "direct3d", "idirect3d", "d3dfmt_", "d3d_tools", ".dds")),
    ("GraphicsResources", "Graphics resource management", "High", "substr", ("grpmanager", "grp/", "grp\\")),
    ("ImageCutter3", "BMP Cutter3 sprite decoding", "High", "substr", ("bmp cutter3", "bmpcutfiles", ".cg")),
    ("HA6Scripting", "HA6 animation scripting", "High", "token", (
        "hantei6datafile", "pstr", "ptt2", "ptcn", "ptit", "pflg", "plvl", "psts", "pds2", "pdst", "pend",
        "afst", "aftp", "aftn", "afpr", "afed", "asst", "asv0", "asv1", "asvx", "ast0", "ased",
        "atst", "athv", "atgv", "atkk", "atgd", "atvv", "athe", "atsp", "ated",
        "efst", "efno", "efpr", "efed", "ifst", "iftp", "ifpr", "ifed",
    )),
    ("PATScripting", "PAT pattern scripting", "High", "token", ("panidatafile", "p_st", "ppst", "pgst", "pgtx", "p_ed", "pped", "pged", "panm", "prst")),
    ("FightConfig", "Fight configuration", "High", "token", ("vector.txt", "_type.txt", "hitstop", "moon-style")),
    ("ConfigAndIni", "INI configuration parser", "Medium", "token", ("inifile",)),
    ("VideoPlayback", "Video playback", "High", "token", ("dshowtool", "mpeg", "mci")),
    ("UICommon", "Common UI/information", "High", "substr", ("informationwindow", "common_yesno", "@color@", "common_inputip")),
    ("StartupAndRuntime", "Startup/runtime", "Medium", "substr", ("_aaplaydata.dat", "_aagamedata.dat", "startupdialog", "shader 3.0", "runtime error")),
    ("Input", "Input", "High", "token", ("directinput", "getdevicestate", "dik_")),
    ("DataAndVFS", "Data/file loading", "Medium", "substr", ("data\\", "data/", "system\\", "system/", "file attribute", "virtual")),
]


def semantic_slug(text: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", text).strip("_")
    return (slug or "routine")[:74]


def module_subsystem(address: str) -> tuple[str, str]:
    value = int(address, 16)
    ranges = [
        (0x400000, 0x402000, "StartupAndRuntime", "0x400000-0x401fff startup/runtime/play-data range"),
        (0x402000, 0x408000, "ImageCutter3", "0x402000-0x407fff Cutter3/CG image range"),
        (0x408000, 0x40E000, "HA6AndPATScripting", "0x408000-0x40dfff Hantei6/PAT script parser range"),
        (0x40E000, 0x410000, "AudioDirectSound", "0x40e000-0x40ffff DirectSoundApp range"),
        (0x410000, 0x420000, "DataAndVFS", "0x410000-0x41ffff data/GRP/story-table/FilePac-loader range"),
        (0x420000, 0x430000, "MenusAndOptions", "0x420000-0x42ffff menu/OptionInfo/NetVS-select range"),
        (0x430000, 0x440000, "EffectsReplayPresentation", "0x430000-0x43ffff effects/replay/title/ending-presentation range"),
        (0x440000, 0x450000, "ConfigPauseCommand", "0x440000-0x44ffff fight-config/pause/command-list/resource range"),
        (0x450000, 0x480000, "FightTrainingReplay", "0x450000-0x47ffff fight simulation/training/replay logic range"),
        (0x480000, 0x4A0000, "StoryCharacterNetwork", "0x480000-0x49ffff character-select/story-table/result/network range"),
        (0x4A0000, 0x4B0000, "UIOverlaysStartup", "0x4a0000-0x4affff key-config/round-call/continue/challenger/diagnostics range"),
        (0x4B0000, 0x4C0000, "PresentationAndBgmake", "0x4b0000-0x4bffff ranking/versus-demo/ending/bgmake/D3D-tools range"),
        (0x4C0000, 0x4D0000, "StoryShadersGraphics", "0x4c0000-0x4cffff story interpreter/ending/shader/graphics range"),
        (0x4D0000, 0x4DB000, "NetworkUIAndInformation", "0x4d0000-0x4dafff network UI/Information-window range"),
        (0x4DB000, 0x4DD000, "FilePacAndVFS", "0x4db000-0x4dcfff FilePac/virtual-filesystem range"),
        (0x4DD000, 0x4E0000, "AudioAndFileStreaming", "0x4dd000-0x4dffff soundproc/BGM/normal-SE range"),
        (0x4E0000, 0x4E4000, "GameRuntimeWrappers", "0x4e0000-0x4e3fff game wrapper/CRT thunk range"),
        (0x4E4000, 0x510000, "StaticRuntimeAndCodecs", "0x4e4000-0x50ffff static MSVC/C/audio-video runtime range"),
        (0x510000, 0x51A000, "SEHUnwindAndMathRuntime", "0x510000-0x519fff unwind metadata/final math-runtime range"),
    ]
    for lo, hi, sub, desc in ranges:
        if lo <= value < hi:
            return sub, desc
    return "Unknown", "outside known MBAA.exe code ranges"


def _needle_matches(mode: str, needle: str, haystack: str) -> bool:
    if mode in ("path", "substr"):
        return needle in haystack
    return re.search(rf"(?<![a-z0-9_]){re.escape(needle)}(?![a-z0-9_])", haystack) is not None


def match_content_rule(rec: dict) -> tuple[str, str, str, str, str, str] | None:
    literal_blob = "\n".join(rec["string_literals"]).lower()
    symbol_blob = "\n".join(rec["data_symbols"]).lower()
    api_blob = "\n".join(rec["api_calls"]).lower()
    any_blob = "\n".join((literal_blob, symbol_blob, api_blob))
    for subsystem, label_prefix, confidence, mode, needles in CONTENT_RULES:
        haystack = literal_blob if mode == "path" else any_blob
        for needle in needles:
            if not _needle_matches(mode, needle, haystack):
                continue
            for field_name, values in (
                ("string_literal", rec["string_literals"]),
                ("data_symbol", rec["data_symbols"]),
                ("api_call", rec["api_calls"]),
            ):
                for value in values:
                    if _needle_matches(mode, needle, value.lower()):
                        return subsystem, label_prefix, confidence, needle, value, field_name
            return subsystem, label_prefix, confidence, needle, needle, mode
    return None


def humanize_symbol(name: str) -> str:
    cleaned = name.replace("FID_conflict:", "CRT conflict: ").replace("FID_conflict_", "CRT conflict ")
    return cleaned.replace("__", "_")


def shape_descriptor(body: str, body_size: int, internal_calls: list[str], api_calls: list[str]) -> str:
    if body_size <= 16 or "Unwind@" in body[:180]:
        return "metadata/thunk"
    if body_size <= 48 and len(internal_calls) <= 1 and len(api_calls) <= 1:
        return "small wrapper"
    parts: list[str] = []
    if "jumptable" in body.lower() or re.search(r"\bswitch\s*\(", body):
        parts.append("dispatch")
    if re.search(r"\b(?:for|while|do)\s*\(", body):
        parts.append("loop")
    if re.search(r"\b(?:float|float10|double)\b", body):
        parts.append("float")
    if len(internal_calls) >= 12 or len(api_calls) >= 8:
        parts.append("high-fanout")
    if not internal_calls and not api_calls:
        parts.append("leaf")
    return "+".join(parts[:3]) if parts else "procedural"


def curated_from_key_functions() -> dict[str, dict]:
    rows = json.loads((CATALOG / "key_functions.json").read_text(encoding="utf-8"))
    result: dict[str, dict] = {}
    for row in rows:
        result[row["address"]] = {
            "role": clean_text(row["role"]).rstrip("."),
            "subsystem": None,
            "confidence": row.get("confidence", "Medium"),
            "evidence": clean_text(row.get("evidence") or "Existing curated key-function registry."),
            "port_file": row.get("port_file", ""),
            "tests": row.get("tests", ""),
        }
    return result


def infer_key_subsystem(address: str) -> str:
    value = int(address, 16)
    exact = {
        "004496c0": "FightConfig", "0044a800": "FightConfig", "0044adf0": "FightConfig", "0044ae50": "FightConfig",
        "00461150": "FightSimulation", "00461cf0": "FightSimulation", "004620b0": "FightSimulation",
        "0046b3c0": "FightSimulation", "0046f530": "FightSimulation", "00470fc0": "FightSimulation",
        "00467360": "FightSimulation", "00476ce0": "FightSimulation",
        "0040abd0": "HA6Scripting", "0040a720": "HA6Scripting", "004096f0": "HA6Scripting",
        "00408420": "HA6Scripting", "00408570": "HA6Scripting", "004086d0": "HA6Scripting",
        "004087a0": "HA6Scripting", "00408ba0": "HA6Scripting", "00409130": "HA6Scripting",
        "00404940": "PATScripting", "00403de0": "PATScripting", "00404220": "PATScripting",
        "00404580": "PATScripting", "00403a70": "PATScripting", "00403ce0": "PATScripting", "00404a40": "PATScripting",
        "00402970": "ImageCutter3", "00402840": "ImageCutter3", "004020e0": "ImageCutter3",
        "00403570": "ImageCutter3", "00402eb0": "ImageCutter3", "00401fa0": "ImageCutter3", "00402db0": "ImageCutter3",
        "004b69b0": "StageAndBackground", "004b6b50": "StageAndBackground", "004b6bf0": "StageAndBackground", "004b4a80": "StageAndBackground",
        "004db7f0": "FilePacAndVFS", "004dc050": "FilePacAndVFS", "004db8e0": "FilePacAndVFS",
        "004dbd90": "FilePacAndVFS", "004dbf40": "FilePacAndVFS", "004dc6a0": "FilePacAndVFS",
        "004dc8b0": "FilePacAndVFS", "004db640": "FilePacAndVFS", "004db690": "FilePacAndVFS",
        "004db530": "FilePacAndVFS", "004db5e0": "FilePacAndVFS", "004dbdf0": "FilePacAndVFS",
        "0041e470": "DataAndVFS", "00413fb0": "DataAndVFS", "00413e70": "DataAndVFS",
        "0041f880": "DataAndVFS", "0041f7c0": "DataAndVFS",
        "0042a350": "MainMenuAndTitle", "00483570": "ResultsAndRanking", "004a0500": "OptionsAndKeyConfig",
        "004a0720": "OptionsAndKeyConfig", "0048c0b0": "StorySystem", "004c48f0": "StorySystem",
        "004c69f0": "StorySystem", "004c6b00": "StorySystem", "004c6c00": "StorySystem",
        "0042ffa0": "OptionsAndKeyConfig", "00431a10": "OptionsAndKeyConfig", "00431f70": "OptionsAndKeyConfig",
        "00432080": "OptionsAndKeyConfig",
    }
    if address in exact:
        return exact[address]
    if value >= 0x4DB000 and value < 0x4DD000:
        return "FilePacAndVFS"
    return "Unclassified"


def build_rows() -> list[dict]:
    functions = json.loads((CATALOG / "functions.json").read_text(encoding="utf-8"))["functions"]
    key_functions = curated_from_key_functions()
    extra_curated: dict[str, dict] = {}
    for entry in CURATED_A + CURATED_B + CURATED_C + CURATED_D:
        address, role, subsystem, confidence, evidence, port_file, tests = entry
        extra_curated[address] = {
            "role": role, "subsystem": subsystem, "confidence": confidence,
            "evidence": evidence, "port_file": port_file, "tests": tests,
        }
    curated = key_functions | extra_curated
    for address, row in curated.items():
        if not row.get("subsystem"):
            row["subsystem"] = infer_key_subsystem(address)

    pe = PeImage(ROOT / "MBAA.exe")
    split_files = {p.name.split("_", 1)[0]: p for p in FUNCTION_DIR.iterdir() if p.is_file()}
    internal_names = {row["name"] for row in functions}
    imported_names = set(pe.imports)
    name_by_address = {row["address"]: row["name"] for row in functions}

    records: dict[str, dict] = {}
    for raw in functions:
        address = raw["address"]
        split_path = split_files.get(address)
        if split_path is None:
            raise RuntimeError(f"missing split pseudocode for {address}")
        body = split_path.read_text(encoding="utf-8", errors="ignore")
        literals, data_symbols, data_addresses, api_calls = extract_function_evidence(
            body, pe, internal_names, imported_names
        )
        records[address] = {
            "address": address,
            "ghidra_name": raw["name"],
            "signature": raw["signature"],
            "decompiled_line": raw["line"],
            "decompiled_end_line": raw["end_line"],
            "line_count": raw.get("line_count", raw["end_line"] - raw["line"] + 1),
            "body_size": raw["body_size"],
            "split_file": raw["split_file"],
            "actual_split_file": split_path.relative_to(RECON).as_posix(),
            "split_kind": raw.get("split_kind", "ghidra_pseudocode"),
            "is_thunk": bool(raw.get("is_thunk", False)),
            "thunk_target": raw.get("thunk_target", ""),
            "thunk_kind": raw.get("thunk_kind", ""),
            "no_return": bool(raw.get("no_return", False)),
            "body_ranges": raw.get("body_ranges", ""),
            "first_insn": raw.get("first_insn", ""),
            "last_insn": raw.get("last_insn", ""),
            "last_flow": raw.get("last_flow", ""),
            "last_targets": raw.get("last_targets", ""),
            "internal_calls": sorted(raw.get("calls", {}).keys()),
            "api_calls": sorted(set(api_calls)),
            "string_literals": literals,
            "data_symbols": data_symbols,
            "data_symbol_addresses": data_addresses,
            "strings": list(dict.fromkeys(literals + data_symbols)),
            "callers": [],
            "callees": sorted(raw.get("calls", {}).keys()),
            "_body": body,
        }

    callers_map: dict[str, list[str]] = {address: [] for address in records}
    for address, rec in records.items():
        for target in rec["internal_calls"]:
            if target in callers_map and target != address:
                callers_map[target].append(address)
    for address, rec in records.items():
        rec["callers"] = sorted(callers_map[address])

    curated_short = {
        address: clean_text(row["role"]).split(":")[-1].strip()
        for address, row in curated.items()
    }

    def module_or_unclassified(address: str) -> tuple[str, str]:
        base_sub, desc = module_subsystem(address)
        if base_sub == "Unknown":
            base_sub = "Unclassified"
        return base_sub, desc

    classification: dict[str, dict] = {}
    package_thunks: list[str] = []

    for address in sorted(records):
        rec = records[address]
        name = rec["ghidra_name"]
        shape = "thunk stub" if rec["is_thunk"] else shape_descriptor(
            rec["_body"], rec["body_size"], rec["internal_calls"], rec["api_calls"]
        )
        rec["shape"] = shape

        if address in curated:
            row = curated[address]
            classification[address] = {
                "role": row["role"], "subsystem": row["subsystem"] or "Unclassified",
                "label_kind": "curated", "classification_method": "curated",
                "confidence": row["confidence"], "evidence": row["evidence"],
                "semantic": semantic_slug(row["role"]),
                "seed": address, "distance": 0, "port_file": row.get("port_file", ""),
                "tests": row.get("tests", ""), "matched_rule": None,
            }
            continue
        if rec["is_thunk"]:
            package_thunks.append(address)
            continue

        base_sub, range_desc = module_or_unclassified(address)
        if name == "entry":
            classification[address] = {
                "role": "PE entry point (__security_init_cookie then __tmainCRTStartup)",
                "subsystem": base_sub, "label_kind": "named_symbol",
                "classification_method": "entry_point", "confidence": "Verified",
                "evidence": "PE header entry point 0x4e3d7e; machine body calls ___security_init_cookie then tail-calls ___tmainCRTStartup.",
                "semantic": "PE_EntryPoint_WinMainCRTStartup", "seed": "", "distance": None,
                "port_file": "", "tests": "", "matched_rule": None,
            }
        elif name.startswith("Unwind@"):
            classification[address] = {
                "role": f"SEH unwind/finally cleanup block (Ghidra {name}; code block, not metadata)",
                "subsystem": base_sub, "label_kind": "structure",
                "classification_method": "seh_unwind_block", "confidence": "High",
                "evidence": f"Ghidra symbol {name}; machine body contains executable cleanup code ({shape}); {range_desc}.",
                "semantic": f"SEH_Unwind_Block_{address}", "seed": "", "distance": None,
                "port_file": "", "tests": "", "matched_rule": None,
            }
        elif name.startswith("Catch_All@"):
            classification[address] = {
                "role": f"C++ catch-all exception handler block (Ghidra {name})",
                "subsystem": base_sub, "label_kind": "structure",
                "classification_method": "seh_catch_block", "confidence": "High",
                "evidence": f"Ghidra symbol {name}; executable handler block ({shape}); {range_desc}.",
                "semantic": f"SEH_Catch_All_Block_{address}", "seed": "", "distance": None,
                "port_file": "", "tests": "", "matched_rule": None,
            }
        elif name.startswith("caseD_"):
            classification[address] = {
                "role": f"Switch jump-table case block (Ghidra {name}; not a standalone function entry)",
                "subsystem": base_sub, "label_kind": "structure",
                "classification_method": "switch_case_block", "confidence": "High",
                "evidence": f"Ghidra switch-case symbol {name}; {shape}; {range_desc}.",
                "semantic": f"Switch_Case_Block_{address}", "seed": "", "distance": None,
                "port_file": "", "tests": "", "matched_rule": None,
            }
        elif not name.startswith("FUN_") and not name.startswith("thunk_FUN_"):
            human = humanize_symbol(name)
            value = int(address, 16)
            sub = base_sub
            if value >= 0x4E0000 or sub.startswith(("MSVCCRT", "StaticRuntime", "SEH")):
                sub = "MSVCCRT" if value < 0x4E4000 else "StaticRuntimeAndCodecs"
                if value >= 0x510000:
                    sub = "SEHUnwindAndMathRuntime"
                role = f"Named runtime/library symbol {human}"
            else:
                role = f"Named symbol {human}"
            classification[address] = {
                "role": role, "subsystem": sub, "label_kind": "named_symbol",
                "classification_method": "named_symbol", "confidence": "High",
                "evidence": f"Ghidra recovered non-generic symbol name '{name}'; {range_desc}; {shape} body.",
                "semantic": semantic_slug(f"{sub}_{human}"), "seed": "", "distance": None,
                "port_file": "", "tests": "", "matched_rule": None,
            }
        else:
            match = match_content_rule(rec)
            if match:
                rule_sub, prefix, rule_conf, needle, matched_value, matched_field = match
                classification[address] = {
                    "role": f"{prefix} routine (matched {matched_field} '{clean_text(matched_value)[:100]}')",
                    "subsystem": rule_sub, "label_kind": "content_rule",
                    "classification_method": "content_evidence", "confidence": rule_conf,
                    "evidence": f"Direct {matched_field} '{clean_text(matched_value)[:150]}' matched rule '{needle}'; {shape}; {len(rec['internal_calls'])} internal targets, {len(rec['api_calls'])} imported APIs.",
                    "semantic": semantic_slug(f"{prefix}_{needle}"), "seed": "", "distance": None,
                    "port_file": "", "tests": "", "matched_rule": match,
                }
                continue
            curated_callers = [c for c in rec["callers"] if c in curated]
            curated_callees = [c for c in rec["internal_calls"] if c in curated and c != address]
            if curated_callers or curated_callees:
                caller_relation = bool(curated_callers)
                seed = curated_callers[0] if caller_relation else curated_callees[0]
                sub = curated[seed]["subsystem"] or base_sub
                direction = "is called by" if caller_relation else "calls"
                role = (
                    f"{sub} helper that {direction} curated routine '{curated_short.get(seed, seed)}'"
                    if caller_relation
                    else f"{sub} direct caller of curated routine '{curated_short.get(seed, seed)}'"
                )
                classification[address] = {
                    "role": role, "subsystem": sub, "label_kind": "graph_inferred",
                    "classification_method": "graph_evidence",
                    "confidence": "Medium" if caller_relation else "Low",
                    "evidence": f"Direct call-graph edge to/from curated seed {seed} (1 hop); {shape}; {range_desc}.",
                    "semantic": semantic_slug(f"{sub}_graph_{address}"), "seed": seed, "distance": 1,
                    "port_file": "", "tests": "", "matched_rule": None,
                }
            elif rec["strings"] or rec["api_calls"]:
                bits = []
                if rec["strings"]:
                    bits.append("strings=" + ", ".join(clean_text(s)[:70] for s in rec["strings"][:3]))
                if rec["api_calls"]:
                    bits.append("APIs=" + ", ".join(rec["api_calls"][:4]))
                classification[address] = {
                    "role": f"Unverified {base_sub} range inference ({shape} body; observer strings/APIs only)",
                    "subsystem": base_sub, "label_kind": "module_and_evidence",
                    "classification_method": "weak_evidence", "confidence": "Low",
                    "evidence": "; ".join(bits) + f"; no curated/content rule; inferred from approximate {range_desc}.",
                    "semantic": semantic_slug(f"{base_sub}_{shape}_{address}"), "seed": "", "distance": None,
                    "port_file": "", "tests": "", "matched_rule": None,
                }
            else:
                classification[address] = {
                    "role": f"Unverified {base_sub} address-range inference ({shape} body)",
                    "subsystem": base_sub, "label_kind": "module_inferred",
                    "classification_method": "module_inferred",
                    "confidence": "Low" if base_sub != "Unclassified" else "Unknown",
                    "evidence": f"No direct literal/API match, curated edge, or structural-block evidence; inferred only from approximate {range_desc}; {shape}; {len(rec['internal_calls'])} internal targets, {len(rec['api_calls'])} imported APIs.",
                    "semantic": semantic_slug(f"{base_sub}_{shape}_{address}"), "seed": "", "distance": None,
                    "port_file": "", "tests": "", "matched_rule": None,
                }

    def thunk_subsystem(address: str, seen: set[str] | None = None) -> str:
        if seen is None:
            seen = set()
        if address in classification:
            return classification[address]["subsystem"]
        if address in seen or address not in records:
            return ""
        seen.add(address)
        rec = records[address]
        target = rec.get("thunk_target", "")
        if target:
            resolved = thunk_subsystem(target, seen)
            if resolved:
                return resolved
        name = rec["ghidra_name"]
        if name.startswith(("D3DX", "Direct3D", "DirectInput")):
            return "GraphicsDirect3D"
        if name.startswith("DirectSound"):
            return "AudioDirectSound"
        if name.startswith(("RtlUnwind", "_free", "_atol")):
            return "MSVCCRT"
        base_sub, _ = module_or_unclassified(address)
        return base_sub

    for address in package_thunks:
        rec = records[address]
        target = rec.get("thunk_target", "")
        target_name = name_by_address.get(target, "") if target else ""
        sub = thunk_subsystem(address) or module_or_unclassified(address)[0]
        if target:
            role = f"Control-transfer thunk to {target_name or target} ({target})"
            semantic = f"Thunk_{address}_to_{target}"
            evidence = f"Machine-code thunk stub ({rec.get('thunk_kind', 'thunk')}): {rec.get('first_insn', '')}; jumps to internal target {target}."
        else:
            role = f"Import jump stub for {rec['ghidra_name']}"
            semantic = f"Import_Thunk_{rec['ghidra_name']}_{address}"
            evidence = f"Machine-code thunk stub ({rec.get('thunk_kind', 'jmp_iat')}): {rec.get('first_insn', '')}; indirect jump through an import slot."
        classification[address] = {
            "role": role, "subsystem": sub, "label_kind": "structure",
            "classification_method": "thunk_stub", "confidence": "High",
            "evidence": clean_text(evidence), "semantic": semantic,
            "seed": "", "distance": None, "port_file": "", "tests": "", "matched_rule": None,
        }

    curated_by_address = curated
    output_rows: list[dict] = []
    for address in sorted(records):
        rec = records[address]
        rec.pop("_body", None)
        info = classification[address]
        name = rec["ghidra_name"]
        sub = info["subsystem"]
        seed = info["seed"]
        seed_distance = info["distance"]
        if address in curated_by_address:
            cluster_id = f"seed_{address}_{semantic_slug(sub)}"
        elif seed and info["label_kind"] == "graph_inferred":
            cluster_id = f"seed_{seed}_{semantic_slug(curated_by_address.get(seed, {}).get('subsystem') or sub)}"
        else:
            cluster_id = f"module_{semantic_slug(sub)}"
        role = info["role"]
        label = f"{role} [{address}]"
        output_rows.append({
            "address": address, "ghidra_name": name, "label": label, "role": role,
            "semantic_name": f"{semantic_slug(info['semantic'])}_{address}", "subsystem": sub,
            "label_kind": info["label_kind"], "classification_method": info["classification_method"],
            "confidence": info["confidence"], "evidence": clean_text(info["evidence"]),
            "cluster_id": cluster_id,
            "graph_seed": seed if seed else "", "graph_seed_distance": seed_distance,
            "decompiled_line": rec["decompiled_line"], "decompiled_end_line": rec["decompiled_end_line"],
            "line_count": rec["line_count"], "body_size": rec["body_size"], "signature": rec["signature"],
            "split_file": rec["split_file"], "actual_split_file": rec["actual_split_file"],
            "split_kind": rec["split_kind"], "is_thunk": rec["is_thunk"],
            "thunk_target": rec["thunk_target"], "thunk_kind": rec["thunk_kind"],
            "no_return": rec["no_return"], "body_ranges": rec["body_ranges"],
            "first_insn": rec["first_insn"], "last_insn": rec["last_insn"],
            "last_flow": rec["last_flow"], "last_targets": rec["last_targets"],
            "shape": rec["shape"], "internal_calls": rec["internal_calls"], "api_calls": rec["api_calls"],
            "strings": rec["strings"][:16], "string_literals": rec["string_literals"][:16],
            "data_symbols": rec["data_symbols"][:16], "data_symbol_addresses": rec["data_symbol_addresses"][:16],
            "port_file": info.get("port_file", ""), "tests": info.get("tests", ""),
            "callers": rec["callers"], "callees": rec["internal_calls"],
            "caller_count": len(rec["callers"]), "callee_count": len(rec["internal_calls"]),
        })
    return output_rows
