#!/usr/bin/env python3
"""Build the corrected function catalog, call graph, and traceability files."""

from __future__ import annotations

import collections
import csv
import json
import re
import shutil
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DECOMPILED = ROOT / "extracted" / "readable" / "decompiled"
C_OUTPUT = ROOT / "reconstruction" / "catalog"
EVIDENCE = C_OUTPUT / "evidence"
LAYOUT_TSV = EVIDENCE / "ghidra_function_layout.tsv"
DIRECT_CALLS_TSV = EVIDENCE / "ghidra_direct_calls.tsv"
THUNK_INSNS_TSV = EVIDENCE / "ghidra_thunk_instructions.tsv"

HEADER_RE = re.compile(r"^// ===== ([^ ]+) @ ([0-9a-fA-F]+) =====$", re.MULTILINE)
CALL_RE = re.compile(r"\b(?:thunk_)?(FUN_[0-9a-fA-F]{8})\s*\(")
INVALID_FILENAME_RE = re.compile(r'[<>:"/\\|?*]')
UNAFF_RE = re.compile(r"\bunaff_[A-Za-z0-9_]+")
GOTO_RE = re.compile(r"\bgoto\b")
UNDEFINED_RE = re.compile(r"\bundefined[0-9]*\b")


def real_call_counts(function_text: str) -> dict[str, int]:
    """Count call expressions in the function body, not headers/comments."""
    text = re.sub(r"/\*.*?\*/", " ", function_text, flags=re.S)
    text = re.sub(r"//[^\n]*", " ", text)
    text = re.sub(r'"(?:\\.|[^"\\])*"', '""', text)
    brace = text.find("{")
    body = text[brace:] if brace >= 0 else text
    counts = collections.Counter(value[4:] for value in CALL_RE.findall(body))
    return {target: count for target, count in sorted(counts.items())}


def safe_split_name(name: str) -> str:
    return INVALID_FILENAME_RE.sub("_", name).strip(". ")[:180]


def load_layout() -> dict[str, dict[str, str]]:
    """Load exact repaired-Ghidra function layout metadata, keyed by address."""
    if not LAYOUT_TSV.exists():
        return {}
    with LAYOUT_TSV.open("r", encoding="utf-8", newline="") as handle:
        return {
            normalize_address(row["address"]): row
            for row in csv.DictReader(handle, delimiter="\t")
        }


def load_direct_calls() -> tuple[dict[str, dict[str, int]], dict[tuple[str, str], str]]:
    """Load the repaired-Ghidra direct internal call graph (calls + thunk transfers)."""
    if not DIRECT_CALLS_TSV.exists():
        return {}, {}
    per_from: dict[str, dict[str, int]] = collections.defaultdict(dict)
    kinds: dict[tuple[str, str], str] = {}
    with DIRECT_CALLS_TSV.open("r", encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle, delimiter="\t"):
            source = normalize_address(row["from"])
            target = normalize_address(row["to"])
            count = int(row["count"])
            per_from[source][target] = per_from[source].get(target, 0) + count
            kind = row["kind"]
            pair = (source, target)
            if pair in kinds and kinds[pair] != kind:
                kinds[pair] = "call+thunk"
            else:
                kinds[pair] = kind
    return {source: dict(sorted(targets.items())) for source, targets in per_from.items()}, kinds


def load_thunk_instructions() -> dict[str, list[dict[str, str]]]:
    if not THUNK_INSNS_TSV.exists():
        return {}
    result: dict[str, list[dict[str, str]]] = collections.defaultdict(list)
    with THUNK_INSNS_TSV.open("r", encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle, delimiter="\t"):
            result[normalize_address(row["caller"])].append({
                "address": normalize_address(row["address"]),
                "bytes": row["bytes"],
                "instruction": row["instruction"],
            })
    return result


def thunk_kind(instructions: list[dict[str, str]]) -> str:
    if not instructions:
        return "thunk"
    if len(instructions) == 1:
        text = instructions[0]["instruction"].upper()
        if "JMP DWORD PTR [" in text:
            return "jmp_iat"
        if text.startswith("JMP "):
            return "jmp_rel32"
    return "setup_then_jmp"


def thunk_stub_text(
    address: str,
    name: str,
    signature: str,
    line: int,
    end_line: int,
    instructions: list[dict[str, str]],
    target_address: str,
    target_name: str,
) -> str:
    lines = [
        f"// Source: extracted/readable/decompiled/MBAA.exe.decompiled.c lines {line}-{end_line}",
        f"// Address: 0x{address}",
        "// Note: compiled control-transfer thunk; raw Ghidra output follows the target and is not duplicated here.",
        "",
        f"// ===== {name} @ {address} =====",
        f"// signature: {signature}",
        "",
        f"/* THUNK ({thunk_kind(instructions)}) */",
    ]
    for insn in instructions:
        lines.append(f"// {insn['address']}: {insn['bytes']}    {insn['instruction']}")
    if target_address:
        lines.append(f"// target: 0x{target_address} {target_name}".rstrip())
    else:
        lines.append("// target: external import via IAT")
    return "\n".join(lines) + "\n"


KEY_FUNCTIONS = [
    {
        "address": "0041e470",
        "role": "Loads all nine .p archives in the game's archive precedence order.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and archive precedence recovered during format analysis; runtime order corroborated by community FilePac tools.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "004db7f0",
        "role": "Opens a FilePac archive and registers it in the virtual file system.",
        "confidence": "High",
        "evidence": "Ghidra decompilation, direct references to FilePac parser, and call graph.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "004dc050",
        "role": "Parses FilePac header, directory table, file table, names, and payload metadata.",
        "confidence": "High",
        "evidence": "All 9 retail archives and 11,420 entries parsed and compared with the extracted manifest.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "004db8e0",
        "role": "Finds a virtual file across the loaded .p archives.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph; archive lookup order documented in format notes.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "004dbd90",
        "role": "Opens a located archive entry and positions the stream at its payload.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and direct calls from the virtual file system.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "004dbf40",
        "role": "Splits a virtual path and searches the FilePac directory and file tables.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "004dc6a0",
        "role": "Directory-table lookup by normalized archive path.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "004dc8b0",
        "role": "File-table lookup within a directory range.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "004db640",
        "role": "File-open wrapper used for both real files and virtual .p entries.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "004db690",
        "role": "Memory-stream object constructor used by the FilePac parser.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/binary.ts",
        "tests": "tests/binary.test.mjs",
    },
    {
        "address": "004db530",
        "role": "Decrypts FilePac table strings with the per-entry step value.",
        "confidence": "High",
        "evidence": "All directory names and file names in all 9 archives decode to valid CP932 paths matching the extracted manifest.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "004db5e0",
        "role": "Four-byte rolling XOR stream-cipher core used by FilePac.",
        "confidence": "Verified",
        "evidence": "Decrypted payload prefixes and table strings are byte-for-byte identical to the extracted files and SHA-256 manifest.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "004dbdf0",
        "role": "Reads and decrypts FilePac payload blocks.",
        "confidence": "High",
        "evidence": "Verified encrypted-prefix behavior against short and long extracted entries, including entries larger than the 4096-byte block.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "00413fb0",
        "role": "Stream read wrapper for opened files and archive entries.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "00413e70",
        "role": "Stream read setup and async read dispatcher.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "00402970",
        "role": "Loads and decodes a BMP Cutter3 .cg sprite pack.",
        "confidence": "High",
        "evidence": "All 72 retail .cg packs decode in TypeScript; BGRA mode 1, planar modes 4/5, shared tiles, and synthetic mode 0-5 tests pass.",
        "port_file": "src/bmp-cutter3.ts",
        "tests": "tests/cg.test.mjs",
    },
    {
        "address": "00402840",
        "role": "Scans BMP Cutter3 slots and frame records to estimate allocation sizes.",
        "confidence": "High",
        "evidence": "The decompiled scanner counts slots, frames, palettes and pixel storage; retail layouts are parsed across 72 packs.",
        "port_file": "src/bmp-cutter3.ts",
        "tests": "tests/cg.test.mjs",
    },
    {
        "address": "004020e0",
        "role": "Decodes BMP Cutter3 frames into engine textures, honoring no-pixel tile reuse and planar mode 4/5 input.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode shows the no-pixel flag branch and planar frame conversion; all 72 retail packs and synthetic mode 0-5 tests pass.",
        "port_file": "src/bmp-cutter3.ts",
        "tests": "tests/cg.test.mjs",
    },
    {
        "address": "00403570",
        "role": "Converts Cutter3 indexed, solid-color, and planar alpha frames to ARGB surfaces.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode distinguishes palette, solid-color, and planar mode 4/5 paths; synthetic pixel tests match.",
        "port_file": "src/bmp-cutter3.ts",
        "tests": "tests/cg.test.mjs",
    },
    {
        "address": "00402eb0",
        "role": "Converts P8, A8P8, and A8R8G8B8 game surfaces to the engine's ARGB texture layout.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode establishes BGRA memory order for A8R8G8B8 and RGB palette byte order; retail and synthetic Cutter3 tests pass.",
        "port_file": "src/bmp-cutter3.ts",
        "tests": "tests/cg.test.mjs",
    },
    {
        "address": "00401fa0",
        "role": "Opens and checks a BMP Cutter3 source file.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/bmp-cutter3.ts",
        "tests": "tests/cg.test.mjs",
    },
    {
        "address": "00402db0",
        "role": "Loads a BMP Cutter3 project file from disk or a .p archive.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/bmp-cutter3.ts",
        "tests": "tests/cg.test.mjs",
    },
    {
        "address": "00404940",
        "role": "Opens and checks a PAniDataFile .pat animation file.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode establishes the 32-byte header and _STR check; all 19 retail PAT files pass the strict parser and pattern-export comparison.",
        "port_file": "src/pat.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "004b6b50",
        "role": "Expands loaded background data after a bgmake .dat file is loaded.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode; section boundaries validated across all 56 bgmake files, while some register-level field semantics remain inferred.",
        "port_file": "src/bgmake.ts",
        "tests": "tests/bgmake.test.mjs",
    },
    {
        "address": "004b69b0",
        "role": "Splits bgmake sections into control block, secondary metadata, and embedded CG data.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and actual section offsets/sizes in all 56 bgmake files; exact control-block semantics are partially inferred.",
        "port_file": "src/bgmake.ts",
        "tests": "tests/bgmake.test.mjs",
    },
    {
        "address": "004b6bf0",
        "role": "Loads a Bg_*.dat background pack by BgList index.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/bgmake.ts",
        "tests": "tests/bgmake.test.mjs",
    },
    {
        "address": "004b4a80",
        "role": "Parses the BgList.ini stage registry.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode; stage registry text is present in extracted readable data.",
        "port_file": "src/text.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "0041f880",
        "role": "Loads a data or text payload from a real file or a .p archive entry.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "0041f7c0",
        "role": "Reads an entire file or archive entry into memory.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and call graph.",
        "port_file": "src/filepac.ts",
        "tests": "tests/filepac.test.mjs",
    },
    {
        "address": "0040abd0",
        "role": "Loads a Hantei6DataFile, checks the header/count, and reads PSTR records through _END.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and disassembly show sequential reads past PSTR id to _END; all 309 retail HA6 files parse with 1,000 records each and zero structural issues.",
        "port_file": "src/ha6.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "0040a720",
        "role": "Parses one PSTR record and dispatches PTT2, PTCN, PTIT, PFLG, PLVL, PSTS, PDS2, PDST, and PEND.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and disassembly establish every PSTR tag and operand width; full-corpus tests cover all observed PSTR opcodes and synthetic PTIT/PDST cases.",
        "port_file": "src/ha6.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "004096f0",
        "role": "Parses state blocks from FSTR through FEND and their nested EF, IF, AF, AS, and AT blocks.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and disassembly establish every state opcode and operand width; 241,329 retail state blocks parse with zero validation issues.",
        "port_file": "src/ha6.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "00408420",
        "role": "Parses IF blocks from IFST through IFED.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode shows IFTP/IFPR/IFED and the u32 array width; 32,925 retail IF blocks parse with exact widths.",
        "port_file": "src/ha6.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "00408570",
        "role": "Parses EF blocks from EFST through EFED.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode shows EFTP/EFNO/EFPR/EFED and the u32 array width; 62,037 retail EF blocks parse with exact widths.",
        "port_file": "src/ha6.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "004086d0",
        "role": "Reads the four 32-bit HRNM/HRAT payload values copied into each 8-byte engine record.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode shows four 4-byte reads; all 103,611 retail HRNM/HRAT operands parse at 20 bytes (index plus four dwords).",
        "port_file": "src/ha6.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "004087a0",
        "role": "Parses AT blocks from ATST through ATED, including ATHV/ATGV variable arrays.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and disassembly enumerate all 30 AT opcodes and widths; every observed AT opcode is covered by corpus tests and unobserved tags are tracked.",
        "port_file": "src/ha6.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "00408ba0",
        "role": "Parses AS blocks from ASST through ASED, including ASV0/ASV1/AST0 payloads.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and disassembly enumerate all 25 AS opcodes and widths; corpus coverage verifies every observed AS opcode and all fixed operand lengths.",
        "port_file": "src/ha6.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "00409130",
        "role": "Parses AF blocks from AFST through AFED.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and disassembly enumerate all 39 AF opcodes and widths; every observed AF opcode is covered by corpus tests and AFAN/AFTN are tracked as unobserved.",
        "port_file": "src/ha6.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "00403de0",
        "role": "Parses P_ST records, PANM names, and PRST sub-records from P_ST through P_ED/PRED.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and disassembly establish all 12 PRST opcode widths; 19,654 P_ST records and 15,832 PRST sub-records parse across all 19 retail PAT files.",
        "port_file": "src/pat.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "00404220",
        "role": "Parses PPST sprite/parameter records from PPST through PPED.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and disassembly establish all eight PPST opcodes and widths; all 324 retail PPST records parse and match readable exports.",
        "port_file": "src/pat.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "00404580",
        "role": "Parses PGST graphic records from PGST through PGED.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and disassembly establish PGNM/PGTP/PGTX/PGED; all 39 retail PGST records parse with exact 512x512 and 256x256 payload lengths.",
        "port_file": "src/pat.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "00403a70",
        "role": "Reads and installs PGTX raw pixel rows using the width, height, and bpp header.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and disassembly show row reads of (bpp >> 3) * width bytes for height rows; strict PAT tests cover every retail payload length.",
        "port_file": "src/pat.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "00403ce0",
        "role": "Skips PGTX raw pixel data when no texture destination is requested.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode computes (bpp >> 3) * width * height; the strict parser uses the same payload size and rejects truncated images.",
        "port_file": "src/pat.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "00404a40",
        "role": "Loads a PAniDataFile, checks its header, and reads P_ST, PPST, and PGST records through _END.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and disassembly show sequential top-level dispatch to P_ST/PPST/PGST/_END; all 19 retail PAT files parse through _END with zero validation issues.",
        "port_file": "src/pat.ts",
        "tests": "tests/scripts.test.mjs",
    },
    {
        "address": "004496c0",
        "role": "Parses .\\data\\_Type.txt into the System block and Type_0..9 moon-style tables.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and live _type.txt parsing align on all System and Type keys; fight.test.mjs asserts exact live values for all 10 styles and System values 0..99.",
        "port_file": "src/fight-config.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "0044a800",
        "role": "Parses vector.txt hit reaction records and sub-entries including flags, hit/guard animations, stun, and timing.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode establishes the 0xac record layout and digit-flag unpacking; fight.test.mjs verifies all 60 vectors and 76 reactions including multi-entry and flagged records.",
        "port_file": "src/fight-config.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "0044adf0",
        "role": "Reads the seven-entry hitstop table from the final section of vector.txt.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode reads seven integers into DAT_0077c008; live vector.txt yields [7,9,11,1,16,30,4], asserted in fight.test.mjs and used for hitstop selection.",
        "port_file": "src/fight-config.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "0044ae50",
        "role": "Reads the two screen-edge rebound X vector values from vector.txt.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode reads two integers with the second defaulting to the first; live vector.txt yields 520/520, asserted in fight.test.mjs.",
        "port_file": "src/fight-config.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "00461150",
        "role": "Advances HA6 state-block durations and applies AFF1/AFF2/AFJP/AFLP/AFCT state transitions.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode establishes duration, loop/advance mode, deferred state id, and relative jump handling; ScriptVm reproduces retail 5A frame timings [1,1,1,1,4,3,2,2] and all 309 HA6 files compile without unresolved state data.",
        "port_file": "src/fight-script.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "00461cf0",
        "role": "Applies AS motion impulses, acceleration, axis resets, and pending knockback when entering an HA6 state block.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode maps ASV0/ASVX flags and the four motion words; jump state 35 yields xImpulse 650, yImpulse -2600, yAccel 140 and produces a deterministic 178.6 px arc in simulation tests.",
        "port_file": "src/fight-simulation.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "004620b0",
        "role": "Integrates per-tick displacement and acceleration, applies knockback decay, interpolates floor landings, and clamps stage bounds.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode establishes +0x104/+0x108 world position, +0x118/+0x11c displacement, +0x120/+0x122 acceleration, and 1/128-pixel fixed point; jump/landing, pushbox, and wall clamp tests pass.",
        "port_file": "src/fight-simulation.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "0046b3c0",
        "role": "Checks pushbox overlap between active player boxes and HRNM slot 9.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode shows HRAT rectangles tested against HRNM slot 9 with 1/128-pixel transforms; simulation uses resolved HRNM slot 9 when present and a deterministic fallback box otherwise.",
        "port_file": "src/fight-simulation.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "0046f530",
        "role": "Tests active HRAT hitboxes against victim HRNM hurtboxes and queues hits on the victim.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode establishes the hit list offsets (+0x1a1/+0x1f8/+0x298/+0x218) and rectangle transform; fight.test.mjs verifies retail 5A hitbox/hurtbox overlap produces one hit at frame 5 with ATHV posture selection.",
        "port_file": "src/fight-simulation.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "00470fc0",
        "role": "Resolves queued hits: damage, red life, guard, meter gain, hitstop, hit reactions, and KO handling.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode and live constants establish ATGD/ATHV/ATGV/ATVV/ATHE/ATSP lookup, half-chip guard branch, and reaction vector application; exact x87 damage scaling and effect-table details remain inferred and are covered by deterministic formula tests.",
        "port_file": "src/fight-simulation.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "00467360",
        "role": "Recovers guard gauge using GG_HealVal and GG_HealPlusVal while the GG_StopVal pause is inactive.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode ties +0xc0/+0xc4 to Type fields +0x8c/+0x90/+0x94; fight.test.mjs verifies guard gauge drain, stop, recovery, and guard-break behavior.",
        "port_file": "src/fight-simulation.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "00476ce0",
        "role": "Adds Magic Circuit meter with moon-style MC_PlusVal, clamps to MagicCircuitMax, and enters a 600-tick Heat state at max.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode shows +0xdc clamping, 600-frame +0xe0 timer, and max-10000 (or max/3) spend; fight.test.mjs asserts 30000 -> Heat mode with 20000 remaining meter and BloodHeat HP recovery.",
        "port_file": "src/fight-simulation.ts",
        "tests": "tests/fight.test.mjs",
    },
    {
        "address": "0042a350",
        "role": "Builds the title/main/versus menu rows and loads menu descriptions from GameMenuInfo.ini.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode and retail executable strings provide ARCADE/VERSUS/TRAINING/OPTIONS/RANKING/NETWORK labels and VS_PLAYER/VS_CPU/VS_CvC/VS_REPLAY rows; game-shell.test.mjs parses the live INI and verifies the complete title-to-battle menu flow.",
        "port_file": "src/game-content.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "0042ffa0",
        "role": "Constructs the option menu rows, select choices, defaults, and display actions from OptionInfo.ini and executable label strings.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode plus adjacent PE .rdata strings recover DIFFICULTY EASIEST..HARDEST, DAMAGE LEVEL LOWEST..HIGHEST, TIMER SPEED INFINITY..FASTEST, CHARA filter EDGE/FULL/LINEAR, REPLAY SAVE MANUAL/AUTO, 4:3..15:9, resolution, screen mode, and actions; tests assert exact labels and persistence.",
        "port_file": "src/game-options.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "00431a10",
        "role": "Maps option-menu selections into runtime difficulty, damage, win count, timer, audio, filter, replay, FPS, frame-skip, aspect, and filter settings.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode shows every named lookup and target field; GameOptions mirrors the full field set with validated ranges and tests cycle/round-trip each option.",
        "port_file": "src/game-options.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "00431f70",
        "role": "Applies the selected screen mode and resolution entry when CHANGE SCREEN is activated.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode resolves ScreenMode and Resolution indices into a display-mode record; the browser option model and persistence are tested, while the runtime DirectX resolution enumeration is dynamic and therefore the browser resolution list is inferred.",
        "port_file": "src/game-options.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "00432080",
        "role": "Advances the option menu and applies changed music/effects volume, aspect, filter, and character-filter values.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode detects BgmVolume/SeVolume changes and calls the volume update path; GameShell applies option volumes to GameAudioMixer and mixer tests verify independent BGM/SE/voice buses and gain updates.",
        "port_file": "src/audio-mixer.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "00483570",
        "role": "Loads and parses story/battle/<character>_win.txt victory quote records until END.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode reads three integers plus the .adx name and text into the 0x126-byte victory record; parseWinQuotes decodes all Sion retail quotes (22), line-break markers, fixed-CPU flags, and opponent selection.",
        "port_file": "src/game-content.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "0048c0b0",
        "role": "Builds the arcade fight-table overview rows from loaded story tables for debugging/selection display.",
        "confidence": "Medium",
        "evidence": "Ghidra pseudocode formats ST/BG/VS entries from the loaded fight-table structure; ArcadeSession parses all 221 retail tables and stages and tests deterministic table selection and progress, while the original debug overlay presentation itself is not ported.",
        "port_file": "src/story.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "004c48f0",
        "role": "Parses and executes readable story/battle scripts: face loads, windows, camera, fades, waits, dialogue blocks, SE/BGM, effects, and end markers.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode enumerates the command switch and dialogue line protocol; parseStoryScript covers all 39 observed opcodes across 343 retail scripts (14,518 commands, 4,031 dialogue blocks), and StoryPlayer deterministically steps every script to completion with asset lookup tests.",
        "port_file": "src/story.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "004c6c00",
        "role": "Loads the arcade pre-story <character>_start.txt (or Ex_start) script for a routed character.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode selects normal/Ex start filenames from the active table and character; Shell startArcade loads the matching candidate, plays it as an interactive story scene, and transitions into the first arcade battle.",
        "port_file": "src/story.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "004c6b00",
        "role": "Loads the arcade ending <character>_ending.txt (or Ex_ending) script and begins the ending flow.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode formats the ending script name and starts the story interpreter; Shell runs the full nine-battle arcade route through ending, staff-roll credits, and ranking persistence in tests.",
        "port_file": "src/story.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "004c69f0",
        "role": "Loads the mid-route story script <character><stage>A.txt (or Ex form) for fixed arcade encounters.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode formats the per-stage script name from the active character and table; arcadeStageScriptCandidates and the full arcade flow test load and play all fixed-story encounters in the Sion route.",
        "port_file": "src/story.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "004a0500",
        "role": "Reads System/_KeyConfig.ini into noKeyboard and four players with 24 binding values each.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode enumerates NoKeyboard, P0..P3_Num/Name, and P0..P3_Val00..23; parseKeyConfig matches the live file (4 players x 24 values) and tests round-trip shell edits and persistence.",
        "port_file": "src/game-content.ts",
        "tests": "tests/game-shell.test.mjs",
    },
    {
        "address": "004a0720",
        "role": "Writes key configuration values back to System/_KeyConfig.ini.",
        "confidence": "High",
        "evidence": "Ghidra pseudocode writes NoKeyboard, player names/numbers, and all 24 values per player; formatKeyConfig preserves the same schema and OptionsStore tests verify saved bindings survive reload and export.",
        "port_file": "src/game-content.ts",
        "tests": "tests/game-shell.test.mjs",
    },
]


def normalize_address(value: str) -> str:
    return value.lower().removeprefix("0x").rjust(8, "0")[:8]


def extract_actual_signature(function_text: str) -> str:
    lines = function_text.splitlines()[1:]
    parts: list[str] = []
    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("//"):
            continue
        if stripped == "{":
            break
        if "{" in stripped:
            head = stripped.split("{", 1)[0].strip()
            if head:
                parts.append(head)
            break
        parts.append(stripped)
        if len(parts) >= 8:
            break
    return " ".join(parts)


def read_old_index() -> dict[str, dict[str, str]]:
    path = DECOMPILED / "MBAA.exe.functions.csv"
    if not path.exists():
        return {}
    with path.open("r", encoding="utf-8", newline="") as handle:
        return {normalize_address(row["address"]): row for row in csv.DictReader(handle)}


def build_function_catalog() -> tuple[list[dict[str, object]], dict[str, dict[str, object]]]:
    c_text = (DECOMPILED / "MBAA.exe.decompiled.c").read_text(encoding="utf-8")
    old_index = read_old_index()
    matches = list(HEADER_RE.finditer(c_text))
    if not matches:
        raise ValueError("no function headers found in decompiled C output")
    layout_by_address = load_layout()
    direct_calls, call_kinds = load_direct_calls()
    thunk_insns = load_thunk_instructions()
    match_names = {
        normalize_address(match.group(2)): match.group(1)
        for match in matches
    }

    split_root = C_OUTPUT / "functions"
    if split_root.exists():
        shutil.rmtree(split_root)
    split_root.mkdir(parents=True, exist_ok=True)

    functions: list[dict[str, object]] = []
    by_address: dict[str, dict[str, object]] = {}
    for index, match in enumerate(matches):
        name = match.group(1)
        address = normalize_address(match.group(2))
        line = c_text.count("\n", 0, match.start()) + 1
        next_start = matches[index + 1].start() if index + 1 < len(matches) else len(c_text)
        function_text = c_text[match.start():next_start].rstrip() + "\n"
        end_line = line + function_text.count("\n")
        signature = extract_actual_signature(function_text)
        old_row = old_index.get(address, {})
        layout = layout_by_address.get(address, {})
        body_size = int(layout.get("body_size") or old_row.get("body_size") or 0)
        status = old_row.get("status") or "ok"
        is_thunk = layout.get("is_thunk") == "true"
        raw_thunk_target = layout.get("thunk_target", "")
        thunk_target = (
            normalize_address(raw_thunk_target)
            if re.fullmatch(r"(?:0x)?[0-9a-fA-F]{8}", raw_thunk_target)
            else ""
        )
        thunk_info = thunk_insns.get(address, []) if is_thunk else []
        thunk_kind_value = thunk_kind(thunk_info) if is_thunk else ""
        no_return = layout.get("no_return") == "true"
        body_ranges = layout.get("ranges", "")
        if DIRECT_CALLS_TSV.exists():
            calls = direct_calls.get(address, {})
        elif is_thunk and thunk_target:
            calls = {thunk_target: 1}
        else:
            calls = real_call_counts(function_text)
        unaff_count = len(UNAFF_RE.findall(function_text))
        goto_count = len(GOTO_RE.findall(function_text))
        undefined_count = len(UNDEFINED_RE.findall(function_text))
        split_name = safe_split_name(f"{address}_{name}.c")
        split_path = split_root / split_name
        if is_thunk:
            split_kind = "thunk_stub"
            split_text = thunk_stub_text(
                address, name, signature, line, end_line, thunk_info,
                thunk_target, match_names.get(thunk_target, ""),
            )
        else:
            split_kind = "ghidra_pseudocode"
            provenance = (
                f"// Source: extracted/readable/decompiled/MBAA.exe.decompiled.c lines {line}-{end_line}\n"
                f"// Address: 0x{address}\n"
                f"// Note: Ghidra pseudocode, not original source.\n\n"
            )
            split_text = provenance + function_text
        split_path.write_text(split_text, encoding="utf-8")
        record: dict[str, object] = {
            "address": address,
            "name": name,
            "signature": signature,
            "line": line,
            "end_line": end_line,
            "line_count": end_line - line + 1,
            "body_size": body_size,
            "status": status,
            "calls": calls,
            "call_count": sum(calls.values()),
            "unaff_count": unaff_count,
            "goto_count": goto_count,
            "undefined_count": undefined_count,
            "split_file": f"catalog/functions/{split_name}",
            "split_kind": split_kind,
            "split_line_count": split_text.count("\n"),
            "is_thunk": is_thunk,
            "thunk_target": thunk_target,
            "thunk_kind": thunk_kind_value,
            "thunk_instructions": thunk_info,
            "no_return": no_return,
            "body_ranges": body_ranges,
            "first_insn": layout.get("first_insn", ""),
            "last_insn": layout.get("last_insn", ""),
            "last_flow": layout.get("last_flow", ""),
            "last_targets": layout.get("last_targets", ""),
        }
        functions.append(record)
        by_address[address] = record

    C_OUTPUT.mkdir(parents=True, exist_ok=True)
    with (C_OUTPUT / "functions.json").open("w", encoding="utf-8") as handle:
        json.dump(
            {
                "source": "extracted/readable/decompiled/MBAA.exe.decompiled.c",
                "function_count": len(functions),
                "functions": functions,
            },
            handle,
            ensure_ascii=False,
            indent=2,
        )

    with (C_OUTPUT / "functions.csv").open("w", encoding="utf-8", newline="") as handle:
        fieldnames = [
            "address", "name", "signature", "line", "end_line", "body_size",
            "status", "call_count", "unaff_count", "goto_count",
            "undefined_count", "split_file", "split_kind", "split_line_count",
            "is_thunk", "thunk_target", "thunk_kind", "no_return", "body_ranges",
        ]
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        for record in functions:
            row = {key: record[key] for key in fieldnames}
            row["is_thunk"] = str(row["is_thunk"]).lower()
            row["no_return"] = str(row["no_return"]).lower()
            writer.writerow(row)

    edges: list[dict[str, object]] = []
    unresolved_calls: collections.Counter[str] = collections.Counter()
    for record in functions:
        calls = record["calls"]
        assert isinstance(calls, dict)
        for target, count in calls.items():
            if target in by_address:
                kind = call_kinds.get((record["address"], target), "call")
                edges.append({
                    "from": record["address"],
                    "from_name": record["name"],
                    "to": target,
                    "to_name": by_address[target]["name"],
                    "count": count,
                    "kind": kind,
                })
            else:
                unresolved_calls[target] += int(count)
    with (C_OUTPUT / "call_graph.json").open("w", encoding="utf-8") as handle:
        json.dump(
            {
                "node_count": len(functions),
                "edge_count": len(edges),
                "call_expression_count": sum(int(edge["count"]) for edge in edges),
                "unresolved_targets": dict(sorted(unresolved_calls.items())),
                "nodes": [
                    {"address": record["address"], "name": record["name"], "line": record["line"]}
                    for record in functions
                ],
                "edges": edges,
            },
            handle,
            ensure_ascii=False,
            indent=2,
        )
    with (C_OUTPUT / "call_graph_edges.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=["from", "from_name", "to", "to_name", "count", "kind"],
        )
        writer.writeheader()
        writer.writerows(edges)

    # Correct the legacy decompiled index with verified lines and signatures.
    with (DECOMPILED / "MBAA.exe.functions.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=["address", "name", "signature", "body_size", "status", "line"],
        )
        writer.writeheader()
        for record in functions:
            writer.writerow({
                "address": record["address"],
                "name": record["name"],
                "signature": str(record["signature"]).replace(",", ";"),
                "body_size": record["body_size"],
                "status": str(record["status"]).replace(",", ";"),
                "line": record["line"],
            })
    return functions, by_address


def build_key_functions(by_address: dict[str, dict[str, object]]) -> list[dict[str, object]]:
    result: list[dict[str, object]] = []
    missing: list[str] = []
    for entry in KEY_FUNCTIONS:
        address = normalize_address(entry["address"])
        record = by_address.get(address)
        if not record:
            missing.append(address)
            continue
        result.append({
            "address": address,
            "name": record["name"],
            "signature": record["signature"],
            "decompiled_line": record["line"],
            "end_line": record["end_line"],
            "body_size": record["body_size"],
            "role": entry["role"],
            "confidence": entry["confidence"],
            "evidence": entry["evidence"],
            "port_file": entry["port_file"],
            "tests": entry["tests"],
        })
    if missing:
        raise ValueError(f"key function addresses not found in decompiled C: {missing}")
    with (C_OUTPUT / "key_functions.json").open("w", encoding="utf-8") as handle:
        json.dump(result, handle, ensure_ascii=False, indent=2)

    lines = [
        "# Key Function Map for MBAA.exe",
        "",
        "Line numbers refer to `MBAA.exe.decompiled.c` and are computed from the",
        "actual function header lines. The standalone catalog is under",
        "`reconstruction/catalog/` with one `.c` file per function.",
        "",
        "| Address | Function | C line | Role | Confidence |",
        "|---|---|---:|---|---|",
    ]
    for item in result:
        lines.append(
            f"| `{item['address']}` | `{item['name']}` | {item['decompiled_line']} | "
            f"{item['role']} | {item['confidence']} |"
        )
    lines.extend([
        "",
        "## Notes",
        "",
        "- The C output is Ghidra pseudocode, not compilable original source.",
        "- Line numbers were regenerated by parsing `// ===== NAME @ ADDRESS =====`",
        "  headers; the original exporter double-counted a newline in `println(code)`.",
        "- Full traceability rows live in `reconstruction/TRACEABILITY.csv`.",
        "",
    ])
    (DECOMPILED / "KEY_FUNCTIONS.md").write_text("\n".join(lines), encoding="utf-8")
    return result


MODULE_TRACEABILITY = [
    ("filepac", "format", "FilePac .p header, tables, names, payload cipher", "", "", "Verified",
     "All 9 archives and 11,420 entries match extracted manifest metadata and payload hashes.",
     "src/filepac.ts", "tests/filepac.test.mjs", "implemented"),
    ("dds", "format", "DDS BGRA32 and DXT1-5 texture decoding", "", "", "High",
     "Python converter matches six retail variants; synthetic cropped DXT1, DXT5 boundary, and shifted-mask cases pass; premultiplied alpha rendering needs game comparison.",
     "src/dds.ts", "tests/images.test.mjs", "partially-verified"),
    ("bmp", "format", "Uncompressed 8/24/32-bit BMP decoding", "", "", "Verified",
     "Reference pixel hashes match Python converter for all three retail BMP bit depths; synthetic rows/alpha and BITMAPCOREHEADER cases pass.",
     "src/bmp.ts", "tests/images.test.mjs", "implemented"),
    ("pal", "format", "256-column RGBA palette swatches", "", "", "Verified",
     "All 80 retail .pal files decode to 256x64 swatches matching the PNG manifest.",
     "src/pal.ts", "tests/images.test.mjs", "implemented"),
    ("bmp-cutter3", "format", "BMP Cutter3 .cg slots, frames, and modes 0-5", "", "", "Medium",
     "All 72 packs decode; mode 1 BGRA order and planar modes 4/5 are decompilation-backed; shared-tile and synthetic mode 0-5 tests pass; game pixel comparison remains outstanding.",
     "src/bmp-cutter3.ts", "tests/cg.test.mjs", "partially-verified"),
    ("bgmake", "format", "bgmake .dat section splitter and embedded CG access", "", "", "High",
     "All 56 retail .dat section offsets, sizes, and strings match bgmake_index.json; embedded CG fixture decoded.",
     "src/bgmake.ts", "tests/bgmake.test.mjs", "implemented"),
    ("script-ir", "format", "Shared HA6/PAT opcode schema, typed IR records, traversal, and deterministic stepper", "", "", "High",
     "161 engine parser opcodes are enumerated from Ghidra/disassembly; all 133 observed opcodes occur across 309 HA6 and 19 PAT files, 28 unobserved opcodes are tracked, and fixed operand widths match every parsed instruction.",
     "src/script-ir.ts", "tests/scripts.test.mjs", "implemented"),
    ("ha6", "format", "Hantei6DataFile .HA6 strict sequential opcode IR through _END", "", "", "High",
     "Decompilation-backed parser reads 309,000 PSTR records (1,000 per file), 241,329 state blocks, all PSTR/state/EF/IF/AF/AS/AT opcodes, and no false splits on embedded tag-like operand bytes; full-corpus tests have zero width or structural validation issues. Gameplay semantics remain unverified.",
     "src/ha6.ts", "tests/scripts.test.mjs", "implemented"),
    ("pat", "format", "PAniDataFile .PAT strict sequential opcode IR for P_ST, PPST, and PGST", "", "", "High",
     "Decompilation-backed parser reads 20,017 records and 19,654 PANM patterns across 19 files, validates all 11 observed PRST opcodes plus PPST/PGST, preserves PGTX payload slices, and tracks unobserved PRPA; full-corpus tests pass. Animation semantics remain unverified.",
     "src/pat.ts", "tests/scripts.test.mjs", "implemented"),
    ("lst", "format", "32-byte CP932 name lists", "", "", "Verified",
     "All 305 retail .lst files decode to the exact names in readable/lists.",
     "src/lst.ts", "tests/scripts.test.mjs", "implemented"),
    ("encoding", "format", "CP932/Shift-JIS filename and text decoding", "", "", "Verified",
     "Retail LST names, FilePac names, and readable text conversions match Python cp932 output; explicit single-byte overrides are tested.",
     "src/encoding.ts", "tests/encoding.test.mjs", "implemented"),
    ("png", "format", "PNG CRC validation and browser-compatible RGBA encoder", "", "", "High",
     "All 47,727 PNGs pass CRC, chunk ordering/type, PLTE/IDAT, decompression, scanline-length, and filter checks; encoder round-trips RGBA pixels.",
     "src/png.ts", "tests/png.test.mjs", "partially-verified"),
    ("text", "format", "CP932 text detection and ASCII string extraction", "", "", "High",
     "Text classification and misc string dumps match the existing readable exports on representative and full-corpus checks.",
     "src/text.ts", "tests/scripts.test.mjs", "implemented"),
    ("asset-source", "runtime", "Worker-backed AssetSource with HTTP Range FilePac loading, pre-extracted fast paths, explicit errors, and byte provenance", "", "", "High",
     "Real 0000.p is opened and range-read without whole-archive requests; manifest raw/PNG fast paths, SHA-256 checks, Content-Range validation, explicit AssetSourceError codes, and worker-backed decode tests pass.",
     "src/asset-source.ts", "tests/runtime.test.mjs", "implemented"),
    ("decode-worker", "runtime", "Dedicated Web Worker protocol for HA6, PAT, CG, bgmake, image, list, and text decoding", "", "", "High",
     "Worker request/response protocol and transfer lists are tested with a fake dedicated worker and synthetic CG; browser Worker bootstrap is isolated in decode-worker.ts.",
     "src/decode-protocol.ts", "tests/runtime.test.mjs", "implemented"),
    ("asset-loader", "runtime", "Manifest-driven character, stage, BGM, and SE resolution with explicit lookup errors", "", "", "High",
     "Retail manifest resolves 39 character sets, 56 stages, 74+ BGM definitions, and 45 SE lists; CP932 text, HA6, PAT, and PNG loads pass through the loader with provenance.",
     "src/asset-loader.ts", "tests/runtime.test.mjs", "implemented"),
    ("palette-runtime", "runtime", "PAL row extraction, RGBA palette remapping, and CG indexed-palette overrides", "", "", "Medium",
     "Retail 64-row PAL extraction and synthetic CG modes 0/2 override behavior pass; applying every PAL row to live character rendering still needs visual comparison with the original game.",
     "src/pal.ts", "tests/runtime.test.mjs", "partially-verified"),
    ("atlas", "runtime", "Deterministic RGBA atlas packing, cropping, flipping, and atlas draw commands", "", "", "High",
     "Synthetic multi-size atlas tests cover deterministic placement, padding, power-of-two sizing, pixel copying, pivots, crop bounds, flips, and scaled alpha drawing.",
     "src/atlas.ts", "tests/runtime.test.mjs", "implemented"),
    ("stage-registry", "runtime", "BgList.ini stage registry parsing and stage asset resolution", "", "", "High",
     "All 56 BgList.ini stage sections parse to the expected data files, selectable flags, giant-stage flags, and stage color values; manifest stage resolution passes.",
     "src/stage.ts", "tests/runtime.test.mjs", "implemented"),
    ("stage-composition", "runtime", "Background layer fitting, alpha/additive composition, and fit layouts", "", "", "Medium",
     "Layer fitting and alpha/additive pixel composition are tested synthetically; automatic bgmake layer placement is inferred because control-block field semantics remain unresolved.",
     "src/stage.ts", "tests/runtime.test.mjs", "partially-verified"),
    ("animation-structure", "runtime", "HA6 animation extraction, PAT sprite/graphic resolution, frame stepping, and CG frame layout", "", "", "High",
     "Retail arc.HA6 maps 1,000 records with 24-frame idle and 8-frame attack sequences; arc.pat maps 1,000 patterns and g_akiha resolves PPTP/PGST and PRID/PPST by record index; deterministic player tests pass.",
     "src/animation.ts", "tests/runtime.test.mjs", "implemented"),
    ("animation-semantics", "runtime", "AFGP/AFOF/AFZM and PRST field execution semantics", "", "", "Medium",
     "Field extraction and draw-list wiring are tested against retail scripts; PRAN-as-turns, PRCL packed color, and effect timing remain inferred until compared against live game playback.",
     "src/animation.ts", "tests/runtime.test.mjs", "partially-verified"),
    ("audio-timeline", "runtime", "BGM/SE list parsing, loop/cue timeline markers, and WAV PCM decoding", "", "", "High",
     "Retail Bgm/bgm.txt parses 78 active definitions with loop positions, arc_SeList.txt parses 131 cues, and retail/synthetic WAV 8-bit PCM decodes; timeline marker queries pass.",
     "src/audio.ts", "tests/runtime.test.mjs", "implemented"),
    ("audio-playback", "runtime", "Web Audio decoding wrapper, loop-region scheduling, volume, and playback handles", "", "", "Medium",
     "AudioBufferSourceNode loop/start/stop/currentTime behavior is tested with a fake AudioContext; native ChromeOS/Chromium audio output still needs a browser-level check.",
     "src/audio.ts", "tests/runtime.test.mjs", "partially-verified"),
    ("demo-viewer", "runtime", "Manifest-driven browser viewer for stages, characters, HA6/PAT animations, palettes, BGM, and SE", "", "", "Medium",
     "Static demo files and module imports are built; range-capable development server returns 200 for the demo and 206 Content-Range responses for 0000.p; headless browser visual smoke was blocked by the local Edge GPU crash.",
     "demo/demo.js", "tests/runtime.test.mjs", "partially-verified"),
    ("range-server", "runtime", "Zero-dependency local static server with HTTP Range support for demo and archive loading", "", "", "High",
     "Server returns 200 for the demo page and 206 with exact Content-Range bytes for 0000.p; path traversal is rejected before file reads.",
     "scripts/serve.mjs", "tests/runtime.test.mjs", "implemented"),
    ("fight-config", "format", "Live _Type.txt System and Type_0..9 moon-style configuration parser", "", "", "High",
     "Parses all 10 live Type sections and 100 System values from data/_type.txt; fight.test.mjs asserts exact crescent/full/half/v1/boss values including ratios, shield timings, GG/GQ limits, and posture damage/guard multipliers.",
     "src/fight-config.ts", "tests/fight.test.mjs", "implemented"),
    ("fight-vectors", "format", "vector.txt knockback vectors, hit reactions, hitstop table, and screen-edge rebound parser", "", "", "High",
     "Parses 60 knockback vectors, 76 hit reactions with multi-entry records and unpacked digit flags, the 7-entry hitstop table, and 520/520 rebound values; tests verify retail entries and reaction selection by posture/guard state.",
     "src/fight-config.ts", "tests/fight.test.mjs", "implemented"),
    ("fight-script", "runtime", "Compiled HA6 runtime scripts with AS pool sharing, frame durations/transitions, attack properties, and resolved HR templates", "", "", "High",
     "All 309 HA6 files compile to 309,000 animations, 241,329 state blocks, 1,722,685 total frame ticks, 17,261 attack states (83,929 active frames), and 103,611 HR templates; 300,461 HRNS/HRAS copies resolve with zero failures; retail 5A timing [1,1,1,1,4,3,2,2] and hitbox/hurtbox rectangles are asserted.",
     "src/fight-script.ts", "tests/fight.test.mjs", "implemented"),
    ("fight-input", "runtime", "60 Hz fixed-step clock, input buffer, motion/command matching, and record/replay serialization", "", "", "High",
     "Direction axes, SOCD neutral, pressed/held/released frames, motion matching, fixed-step accumulator/catch-up, replay FNV-1a hashing, serialization rejection, and replay playback are tested; 240-tick replay reproduces identical simulation state and hash.",
     "src/fight-input.ts", "tests/fight.test.mjs", "implemented"),
    ("fight-physics", "runtime", "Deterministic movement, gravity/acceleration, floor landing interpolation, pushbox separation, and stage bounds", "", "", "High",
     "Recovered 1/128-pixel world units and ASV0 motion fields drive jump arcs, landing interpolation, pushbox separation, and wall clamping; retail jump 35 reaches 178.6 px and returns to idle grounding in tests.",
     "src/fight-simulation.ts", "tests/fight.test.mjs", "implemented"),
    ("fight-hit-resolution", "runtime", "Hit detection, guard, damage/red-life, meter, hitstop, hit reactions, guard gauge/quality, and Heat recovery", "", "", "Medium",
     "Retail 5A tests verify one hit at frame 5 for 300 damage/150 red damage, 7-frame hitstop, posture-dependent reaction 0 vs 50, combo scaling, guard gauge 8000->7950, guard quality 0.75, guard break, meter gain, and Heat activation; exact original x87 scaling/effect-table details remain inferred.",
     "src/fight-simulation.ts", "tests/fight.test.mjs", "partially-verified"),
    ("fight-rounds", "runtime", "Deterministic round and match state machine with intro, KO, timeout, double KO, round reset, and match end", "", "", "High",
     "Tests cover KO to match end with best-of-n wins, timeout winner and draw, simultaneous double KO with no wins awarded, per-round meter carry/reset, and 240-tick replay determinism across a full scripted exchange.",
     "src/fight-simulation.ts", "tests/fight.test.mjs", "implemented"),
    ("fight-debug", "runtime", "Collision/hitbox debug overlay data and Canvas 2D debug renderer", "", "", "High",
     "Overlay exposes stage, pushbox, hurtbox, and hitbox rectangles plus attack metadata and player status markers; mapWorldToCanvas and drawFightDebugOverlay are verified with a recording Canvas2D mock.",
     "src/fight-debug.ts", "tests/fight.test.mjs", "implemented"),
    ("game-content", "runtime", "Retail INI/menu/options/key-config/training/character-select/win-quote/command/staff parsers and story asset index", "", "", "High",
     "Parses the live GameMenuInfo, OptionInfo, PauseInfo, VSResultInfo, Training, _KeyConfig, _App, 40-entry charaselect, 38 story tables, win quote files, command lists, and staff roll; tests assert exact counts, labels, and malformed-input rejection.",
     "src/game-content.ts", "tests/game-shell.test.mjs", "implemented"),
    ("game-roster", "runtime", "Complete 40-slot character registry, 32 selectable fighters with three styles, shared boss/giant assets, and 55-stage registry", "", "", "High",
     "All 32 selectable characters have CG/PAL/HA6/csel preview assets and compile with 32,000 total animations plus deterministic simulations; all 6 boss variants and G_AKIHA resolve shared sprites/scripts; G_CHAOS is explicitly reserved/missing; 55 bgmake stages and 52 character-select previews resolve.",
     "src/game-content.ts", "tests/game-shell.test.mjs", "implemented"),
    ("game-options", "runtime", "Option definitions, exact retail labels, validation, cycling, resolution helpers, and persistent OptionsStore with key config", "", "", "High",
     "Labels recovered from decompiled option construction and executable strings; 16 option definitions validate and persist through injectable storage, corrupt data falls back safely, key bindings round-trip 4x24 values, and default/reset/import/export are tested. Exact default indices and dynamic resolution enumeration remain Medium inference.",
     "src/game-options.ts", "tests/game-shell.test.mjs", "implemented"),
    ("game-transitions", "runtime", "Deterministic scene fades, story white/black effects, screen transitions, and overlay alpha state", "", "", "High",
     "Tick-by-tick tests verify fade-out/fade-in/flash alpha curves, story EF composition, screen transition out/in coverage and completion, clearing, and invalid-duration rejection.",
     "src/game-transitions.ts", "tests/game-shell.test.mjs", "implemented"),
    ("audio-mixer", "runtime", "BGM/SE/voice/UI bus mixer with option-applied gains, crossfades, ducking, loop playback, and lifecycle tracking", "", "", "High",
     "Fake Web Audio context tests verify five gain nodes, 0-20 option level conversion, loop start/end, BGM crossfade curves and retirement, SE/voice routing, duck/release ramps, stop/stopAll, and snapshot state; native browser audio output remains a browser-smoke item.",
     "src/audio-mixer.ts", "tests/game-shell.test.mjs", "implemented"),
    ("game-records", "runtime", "Arcade ranking scoring, local replay slot storage, verification, import/export, and corruption recovery", "", "", "High",
     "Deterministic score formula, sorted top records, 16-slot replay save/load with hash verification, delete/next-slot behavior, JSON export/import, and corrupt-storage recovery are tested against real serialized fight replays.",
     "src/game-records.ts", "tests/game-shell.test.mjs", "implemented"),
    ("story-parser", "runtime", "Strict story table and script parser for retail arcade tables, dialogue blocks, comments, and all 39 observed opcodes", "", "", "High",
     "All 38 story tables (221 tables, 1,993 stage rows) and all 343 scripts (14,518 commands, 4,031 dialogue blocks, 39 opcodes) parse across 0007/0008; malformed rows, missing ED, unknown commands, offsets, inline comments, and backslash-terminated dialogue are tested.",
     "src/story.ts", "tests/game-shell.test.mjs", "implemented"),
    ("story-interpreter", "runtime", "Deterministic story interpreter for dialogue, faces, names, windows, camera, fades, waits, quake, SE/BGM, background, and end flow", "", "", "High",
     "StoryPlayer steps every retail script to completion, verifies arc01 timing/BGM/SE/face/history and ending XR/EF/XH/BP behavior, resolves story assets, exercises synthetic edge commands, and tests strict blocking/advance semantics.",
     "src/story.ts", "tests/game-shell.test.mjs", "implemented"),
    ("story-visual-semantics", "runtime", "Original visual timing and exact effects for secondary story opcodes (AF, FG, FW, WS, WT, YS, GW, XH background composition)", "", "", "Medium",
     "All commands are recognized and deterministically recorded/stepped without error, but several secondary opcodes are retained as effect metadata because their original renderer behavior is not fully reconstructed.",
     "src/story.ts", "tests/game-shell.test.mjs", "partially-verified"),
    ("arcade-flow", "runtime", "Arcade route table selection, fixed-stage script routing, boss-rush table, win quotes, ending/credits, and ranking completion", "", "", "High",
     "ArcadeSession selects tables deterministically, tracks all 9 Sion route battles, drives stage scripts/endings/credits to a persisted ranking, and tests final action labels; boss rush table retains 8 rows with the non-roster Osiris slot explicitly skipped as unavailable.",
     "src/story.ts", "tests/game-shell.test.mjs", "implemented"),
    ("game-shell", "runtime", "Pure game shell state machine for title/menus, character/stage select, options/key config, versus, training, pause, result, rankings, replays, and arcade", "", "", "High",
     "Tests drive title->main menu->versus->character select->stage select->battle->result->save replay->rematch; cover options/key persistence, training menu and KO reset, complete 9-battle arcade ending/credits/ranking, replay playback/pause return, and all 32 fighter acceptance simulations.",
     "src/game-shell.ts", "tests/game-shell.test.mjs", "implemented"),
    ("browser-game", "runtime", "Offline Canvas 2D game app using extracted title/select/options/result/story/battle assets, keyboard/gamepad/mouse input, and Web Audio mixer", "", "", "Medium",
     "Static browser modules build and serve at /reconstruction/game/, with title, menus, character/stage selects, options/key config, training/pause/command list, battles, story, results, arcade/credits/ranking/replay screens wired to the pure shell; headless Edge smoke captured title/menus/select/options/training/story/battle/pause with zero runtime exceptions; interactive battle->result and native Web Audio smoke remain pending.",
     "game/game.js", "tests/game-shell.test.mjs", "partially-verified"),
    ("input-replay", "runtime", "Fight replay periodic attack retargeting fix and end-to-end replay/save/playback flow", "", "", "High",
     "Attack keys now reset even outside active attack frames, allowing repeated 5A attacks to hit and KO; regression test verifies two-plus hits and match end, and shell replay tests save, reload, and play a recorded match through the replay player.",
     "src/fight-simulation.ts", "tests/game-shell.test.mjs", "implemented"),
    ("offline-diagnostics", "runtime", "Structured offline diagnostics, coded errors, assertion helpers, and browser/storage/GPU environment snapshots", "", "", "High",
     "Diagnostics record structured console payloads with stage/code/details/stack, expose assert/assertEqual/assertInteger helpers, and collect capability, quota, persistence, network, screen, memory, and WebGL information; installer, source, bundle index, web installer, game, build, and deploy paths emit coded assertions and failure snapshots; offline.test.mjs verifies structured records and coded throws.",
     "src/offline-diagnostics.ts", "tests/offline.test.mjs", "implemented"),
    ("offline-bundle", "runtime", "Versioned offline bundle schema, path safety, chunk/file mapping, deterministic packing, and external file-index support", "", "", "High",
     "Synthetic tests verify deterministic content-versioned bundles across input order, chunk boundaries, SHA-256 descriptors, traversal and overlap rejection, unsupported schema rejection, and external file-index loading; builder chunks the 422,593,163-byte starter release into 51 8 MiB chunks.",
     "src/offline-bundle.ts", "tests/offline.test.mjs", "implemented"),
    ("offline-source", "runtime", "No-network FetchLike adapter over offline chunks with exact 200/206 responses, Content-Range, range parsing, and chunk verification", "", "", "High",
     "Tests assert byte-exact 200 and 206 responses across chunk boundaries, open-ended and suffix ranges, 400/404/416 errors, zero network calls, chunk size/hash/missing errors, external index reads, and a real retail one-character/one-stage load through AssetLoader.",
     "src/offline-source.ts", "tests/offline.test.mjs", "implemented"),
    ("offline-installer", "runtime", "OPFS/IndexedDB/Cache/memory/folder storage ladder, resumable chunk installer, progress metadata, repair, backup export/import, and atomic writes", "", "", "High",
     "Tests cover bounded chunk downloads with no Range headers, SHA-256 verification, interruption/resume without refetch, hash mismatch and QuotaExceededError handling, missing/corrupt detection and targeted repair, atomic temp-write cleanup, fallback selection, folder/file export-import, and progress metadata; coded assertions validate manifest layout, pending/complete chunk and byte totals, inspection partitions, active bundle persistence, and runtime bundle identity; installer startup falls back to the installed bundle manifest when install-manifest.json cannot be fetched offline and reports manifestSource=installed.",
     "src/offline-installer.ts", "tests/offline.test.mjs", "implemented"),
    ("offline-pwa-build", "runtime", "Production PWA shell, service worker app-shell cache, install manifest, immutable content-versioned chunks, CSP headers, and assets-only Wrangler config", "", "", "Medium",
     "builder test verifies deterministic manifests/chunks, 8 MiB chunk cap, generated icons, service-worker placeholder injection, explicit exclusion of /releases/ from Cache Storage, _headers CSP/immutability, and assets-only Wrangler config using a self-relative '.' directory with matching routing settings; build assertions validate file offsets, chunk totals, manifest budgets, artifact limits, atomic commit, and that stage-bearing profiles select a .dat file referenced by bg/BgList.ini; the starter profile selects bg01 (stage 1), real starter build has 51 chunks and 111 static files and passes preflight, and a regression test builds the starter stage registry from the selected records; live Chromium/ChromeOS offline reload smoke remains blocked by the local Edge GPU crash.",
     "scripts/build-offline-bundle.mjs", "tests/offline.test.mjs", "partially-verified"),
    ("offline-cloudflare-deploy", "runtime", "Cloudflare Static Assets preflight and direct bulk-bucket deployment without single-file or dynamic Worker proxying", "", "", "High",
     "Fake API test verifies assets-upload-session buckets are uploaded sequentially as complete multipart ?base64=true buckets using the session upload JWT, with HTTP 202 empty responses for non-final buckets and HTTP 201 carrying the completion JWT for the final bucket, never via /workers/assets/upload/<hash>, excludes _headers/wrangler.jsonc from the uploaded asset manifest, preserves bucket counts, resolves cached Wrangler OAuth/account credentials when env tokens are absent, enables the Worker workers.dev route with POST /accounts/{account_id}/workers/scripts/{script_name}/subdomain {enabled:true} after resolving /workers/subdomain, and fails with workers-dev-enable-failed diagnostics plus the manual dashboard path when rejected; final assets-only metadata carries the completion JWT and _headers with no main or bindings; assertion-heavy dry-run preflight validates chunks, byte-identical release manifests, headers limits, PWA shell assets, routing config, and the actual starter release.",
     "scripts/deploy-cloudflare.mjs", "tests/offline.test.mjs", "implemented"),
    ("browser-offline-game", "runtime", "Game shell loads installed offline bundles through the OPFS FetchLike adapter before falling back to the static development manifest", "", "", "Medium",
     "game.js probes the installed offline runtime, routes root text through the offline fetch adapter, asserts manifest/character/stage invariants, logs structured startup diagnostics plus environment and recent-record snapshots on initialization, window, and rejection failures, and refuses partial/incomplete bundles; Node tests cover the same loader path, while live browser OPFS reload remains a Chromium/ChromeOS smoke item.",
     "game/game.js", "tests/offline.test.mjs", "partially-verified"),
]


def build_traceability(key_functions: list[dict[str, object]]) -> None:
    rows: list[dict[str, object]] = []
    for module, item_type, name, address, line, confidence, evidence, port_file, tests, status in MODULE_TRACEABILITY:
        rows.append({
            "id": f"module:{module}",
            "module": module,
            "item_type": item_type,
            "item": name,
            "function": "",
            "address": address,
            "decompiled_line": line,
            "confidence": confidence,
            "evidence": evidence,
            "port_file": port_file,
            "tests": tests,
            "status": status,
        })
    for item in key_functions:
        rows.append({
            "id": f"function:{item['address']}",
            "module": item["port_file"].removeprefix("src/").removesuffix(".ts"),
            "item_type": "function",
            "item": item["role"],
            "function": item["name"],
            "address": item["address"],
            "decompiled_line": item["decompiled_line"],
            "confidence": item["confidence"],
            "evidence": item["evidence"],
            "port_file": item["port_file"],
            "tests": item["tests"],
            "status": "implemented" if item["confidence"] in ("Verified", "High") else "partially-verified",
        })

    out_root = ROOT / "reconstruction"
    fieldnames = [
        "id", "module", "item_type", "item", "function", "address",
        "decompiled_line", "confidence", "evidence", "port_file", "tests", "status",
    ]
    with (out_root / "TRACEABILITY.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    (out_root / "TRACEABILITY.json").write_text(
        json.dumps({"rows": rows}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def main() -> int:
    functions, by_address = build_function_catalog()
    key_functions = build_key_functions(by_address)
    build_traceability(key_functions)
    print(json.dumps({
        "functions": len(functions),
        "key_functions": len(key_functions),
        "catalog": str(C_OUTPUT.relative_to(ROOT)),
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
