#!/usr/bin/env python3
"""Create UTF-8 text and readable structural dumps of MBAACC scripts/data."""

from __future__ import annotations

import argparse
import collections
from dataclasses import dataclass
import json
import math
import os
import re
import struct
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DEFAULT_RAW = ROOT / "extracted" / "raw"
DEFAULT_OUT = ROOT / "extracted" / "readable"


def decode_cp932(raw: bytes) -> str:
    try:
        return raw.decode("cp932")
    except UnicodeDecodeError:
        return raw.decode("cp932", errors="replace")


def is_text_blob(data: bytes) -> bool:
    if not data or b"\x00" in data[:4096]:
        return False
    try:
        text = data.decode("cp932")
    except UnicodeDecodeError:
        return False
    if not text:
        return True
    printable = sum(1 for ch in text if ch.isprintable() or ch in "\r\n\t")
    return printable / len(text) > 0.88


def format_value_bytes(raw: bytes, limit: int = 64) -> str:
    shown = raw[:limit]
    parts = []
    if shown:
        parts.append("hex=" + shown.hex())
    if len(shown) >= 2:
        text = decode_cp932(shown.split(b"\x00", 1)[0]).strip()
        if len(text) >= 2 and all(ch.isprintable() for ch in text):
            parts.append("text=" + json.dumps(text, ensure_ascii=False))
    if len(shown) % 4 == 0 and len(shown) <= 32:
        words = struct.unpack("<%dI" % (len(shown) // 4), shown)
        parts.append("u32=" + ",".join(str(w) for w in words))
        floats = struct.unpack("<%df" % (len(shown) // 4), shown)
        if all(math.isfinite(f) and (f == 0 or 1e-4 <= abs(f) <= 1e6) for f in floats):
            parts.append("f32=" + ",".join(f"{f:.6g}" for f in floats))
    return " ".join(parts)


def find_strings(data: bytes, min_len: int = 4) -> list[tuple[int, str]]:
    results: list[tuple[int, str]] = []
    for match in re.finditer(rb"[\x20-\x7e]{%d,}" % min_len, data):
        results.append((match.start(), match.group().decode("ascii", errors="replace")))
    return results


@dataclass
class ScriptNode:
    tag: str
    offset: int
    operand: bytes
    children: list["ScriptNode"]


class ScriptReader:
    def __init__(self, data: bytes, label: str):
        self.data = data
        self.offset = 0
        self.label = label

    def need(self, size: int) -> None:
        if self.offset + size > len(self.data):
            raise ValueError(
                f"{self.label}: need {size} bytes at 0x{self.offset:x} > 0x{len(self.data):x}"
            )

    def u32(self) -> int:
        self.need(4)
        value = struct.unpack_from("<I", self.data, self.offset)[0]
        self.offset += 4
        return value

    def read(self, size: int) -> bytes:
        self.need(size)
        value = self.data[self.offset : self.offset + size]
        self.offset += size
        return value

    def tag(self, context: str) -> tuple[str, int]:
        offset = self.offset
        raw = self.read(4)
        try:
            tag = raw.decode("ascii")
        except UnicodeDecodeError as exc:
            raise ValueError(f"{self.label}: non-ASCII {context} tag {raw!r} at 0x{offset:x}") from exc
        return tag, offset

    def expect(self, expected: str, context: str) -> int:
        tag, offset = self.tag(context)
        if tag != expected:
            raise ValueError(f"{self.label}: expected {expected}, got {tag} at 0x{offset:x} ({context})")
        return offset

    def done(self) -> None:
        if self.offset != len(self.data):
            raise ValueError(
                f"{self.label}: trailing {len(self.data) - self.offset} bytes at 0x{self.offset:x}"
            )


def make_node(tag: str, offset: int, operand: bytes, children: list[ScriptNode] | None = None) -> ScriptNode:
    return ScriptNode(tag, offset, operand, children or [])


def parse_if_block(reader: ScriptReader) -> list[ScriptNode]:
    nodes: list[ScriptNode] = []
    while True:
        tag, offset = reader.tag("IF")
        operand_start = reader.offset
        if tag == "IFED":
            nodes.append(make_node(tag, offset, b""))
            return nodes
        if tag == "IFTP":
            reader.u32()
        elif tag == "IFPR":
            count = reader.u32()
            reader.read(count * 4)
        else:
            raise ValueError(f"{reader.label}: unknown IF tag {tag} at 0x{offset:x}")
        nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))


def parse_ef_block(reader: ScriptReader) -> list[ScriptNode]:
    nodes: list[ScriptNode] = []
    while True:
        tag, offset = reader.tag("EF")
        operand_start = reader.offset
        if tag == "EFED":
            nodes.append(make_node(tag, offset, b""))
            return nodes
        if tag in ("EFTP", "EFNO"):
            reader.u32()
        elif tag == "EFPR":
            count = reader.u32()
            reader.read(count * 4)
        else:
            raise ValueError(f"{reader.label}: unknown EF tag {tag} at 0x{offset:x}")
        nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))


def parse_at_block(reader: ScriptReader) -> list[ScriptNode]:
    noarg = {"ATS1", "ATS2", "ATS3", "ATS4", "ATS5", "ATS6", "ATED"}
    four = {
        "ATF1", "ATF2", "ATGD", "ATCA", "ATBG", "ATNG", "ATBT", "ATSP", "ATKK",
        "ATGN", "ATSN", "ATGS", "ATHS", "ATAT", "ATHT", "ATSU", "ATKZ", "ATUH",
    }
    eight = {"ATGE", "ATHE", "ATVV"}
    nodes: list[ScriptNode] = []
    while True:
        tag, offset = reader.tag("AT")
        operand_start = reader.offset
        if tag in noarg:
            if tag == "ATED":
                nodes.append(make_node(tag, offset, b""))
                return nodes
        elif tag in four:
            reader.u32()
        elif tag in eight:
            reader.read(8)
        elif tag in ("ATHV", "ATGV"):
            count = reader.u32()
            reader.read(count * 4)
        else:
            raise ValueError(f"{reader.label}: unknown AT tag {tag} at 0x{offset:x}")
        nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))


def parse_as_block(reader: ScriptReader) -> list[ScriptNode]:
    noarg = {"ASS1", "ASS2", "ASVX", "ASED"}
    four = {
        "ASF0", "ASF1", "ASF2", "ASF3", "ASAA", "ASSS", "ASCN", "ASCS",
        "ASYS", "ASMV", "ASCT", "ASKV", "ASMX", "ASDF",
    }
    eight = {"ASVA", "ASVC", "ASCL", "ASSE"}
    twenty = {"ASV0", "ASV1"}
    nodes: list[ScriptNode] = []
    while True:
        tag, offset = reader.tag("AS")
        operand_start = reader.offset
        if tag in noarg:
            if tag == "ASED":
                nodes.append(make_node(tag, offset, b""))
                return nodes
        elif tag in four:
            reader.u32()
        elif tag in eight:
            reader.read(8)
        elif tag in twenty:
            reader.read(20)
        elif tag == "AST0":
            reader.read(28)
        else:
            raise ValueError(f"{reader.label}: unknown AS tag {tag} at 0x{offset:x}")
        nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))


def parse_af_block(reader: ScriptReader) -> list[ScriptNode]:
    noarg = {
        "AFF1", "AFF2", "AFY1", "AFY2", "AFY3", "AFY7", "AFY8", "AFY9", "AFYX",
        "AFED", "AFD1", "AFD2", "AFD3", "AFD4", "AFD5", "AFD6", "AFD7", "AFD8", "AFD9",
    }
    four = {
        "AFJC", "AFFE", "AFDL", "AFHK", "AFFL", "AFRT", "AFPR", "AFJP",
        "AFLP", "AFCT", "AFAX", "AFAY", "AFAZ", "AFAN",
    }
    eight = {"AFOF", "AFAL", "AFTN", "AFZM", "AFGP"}
    nodes: list[ScriptNode] = []
    while True:
        tag, offset = reader.tag("AF")
        operand_start = reader.offset
        if tag in noarg:
            if tag == "AFED":
                nodes.append(make_node(tag, offset, b""))
                return nodes
        elif tag in four:
            reader.u32()
        elif tag in eight:
            reader.read(8)
        elif tag == "AFRG":
            reader.read(12)
        else:
            raise ValueError(f"{reader.label}: unknown AF tag {tag} at 0x{offset:x}")
        nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))


def parse_state_blocks(reader: ScriptReader, count: int, context: str) -> list[ScriptNode]:
    blocks: list[ScriptNode] = []
    for _ in range(count):
        lead_offset = reader.expect("FSTR", context)
        children: list[ScriptNode] = []
        while True:
            tag, offset = reader.tag(context)
            operand_start = reader.offset
            if tag == "FEND":
                children.append(make_node(tag, offset, b""))
                break
            if tag in ("FSNI", "FSNE", "FSNH", "FSNA", "ASSM"):
                reader.u32()
                children.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))
            elif tag in ("HRNM", "HRAT"):
                reader.u32()
                reader.read(16)
                children.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))
            elif tag in ("HRNS", "HRAS"):
                reader.read(8)
                children.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))
            elif tag == "EFST":
                reader.u32()
                operand = reader.data[operand_start : reader.offset]
                children.append(make_node(tag, offset, operand, parse_ef_block(reader)))
            elif tag == "IFST":
                reader.u32()
                operand = reader.data[operand_start : reader.offset]
                children.append(make_node(tag, offset, operand, parse_if_block(reader)))
            elif tag == "AFST":
                children.append(make_node(tag, offset, b"", parse_af_block(reader)))
            elif tag == "ASST":
                children.append(make_node(tag, offset, b"", parse_as_block(reader)))
            elif tag == "ATST":
                children.append(make_node(tag, offset, b"", parse_at_block(reader)))
            else:
                raise ValueError(f"{reader.label}: unknown state tag {tag} at 0x{offset:x}")
        blocks.append(make_node("FSTR", lead_offset, b"", children))
    return blocks


def parse_pstr_children(reader: ScriptReader) -> list[ScriptNode]:
    nodes: list[ScriptNode] = []
    while True:
        tag, offset = reader.tag("PSTR")
        operand_start = reader.offset
        if tag == "PEND":
            nodes.append(make_node(tag, offset, b""))
            return nodes
        if tag in ("PTT2", "PTCN"):
            length = reader.u32()
            reader.read(length)
            nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))
        elif tag == "PTIT":
            reader.read(32)
            nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))
        elif tag in ("PFLG", "PLVL", "PSTS"):
            reader.u32()
            nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))
        elif tag == "PDS2":
            length = reader.u32()
            if length > 32:
                raise ValueError(f"{reader.label}: PDS2 length {length} at 0x{offset:x} exceeds 32 bytes")
            body = reader.read(length)
            operand = reader.data[operand_start : reader.offset]
            words = struct.unpack("<8I", body + bytes(32 - length))
            children = parse_state_blocks(reader, words[0], "PDS2")
            nodes.append(make_node(tag, offset, operand, children))
        elif tag == "PDST":
            count = reader.u32()
            operand = reader.data[operand_start : reader.offset]
            children = parse_state_blocks(reader, count, "PDST")
            nodes.append(make_node(tag, offset, operand, children))
        else:
            raise ValueError(f"{reader.label}: unknown PSTR tag {tag} at 0x{offset:x}")


def parse_ha6_strict(data: bytes, label: str) -> tuple[int, list[dict[str, object]]]:
    if len(data) < 0x28 or not data.startswith(b"Hantei6DataFile"):
        raise ValueError(f"{label}: invalid HA6 header")
    if data[0x20:0x24] != b"_STR":
        raise ValueError(f"{label}: missing HA6 _STR header marker")
    declared = struct.unpack_from("<I", data, 0x24)[0]
    reader = ScriptReader(data, label)
    reader.offset = 0x28
    records: list[dict[str, object]] = []
    while True:
        tag, offset = reader.tag("HA6")
        if tag == "_END":
            break
        if tag != "PSTR":
            raise ValueError(f"{label}: expected PSTR or _END at 0x{offset:x}, got {tag}")
        entry_id = reader.u32()
        instructions = parse_pstr_children(reader)
        record_end = reader.offset
        content_offset = offset + 8
        pend_offset = instructions[-1].offset if instructions else record_end
        content_length = pend_offset - content_offset
        records.append({
            "id": entry_id,
            "offset": offset,
            "end_offset": record_end,
            "content_length": content_length,
            "nonempty": content_length > 0,
            "instructions": instructions,
        })
    reader.done()
    return declared, records


def parse_prst_children(reader: ScriptReader) -> list[ScriptNode]:
    nodes: list[ScriptNode] = []
    while True:
        tag, offset = reader.tag("PRST")
        operand_start = reader.offset
        if tag == "PRED":
            nodes.append(make_node(tag, offset, b""))
            return nodes
        if tag in ("PRXY", "PRZM"):
            reader.read(8)
        elif tag in ("PRAL", "PRFL", "PRRV"):
            reader.read(1)
        elif tag in ("PRPA", "PRID", "PRCL", "PRAN", "PRPR", "PRSP"):
            reader.u32()
        else:
            raise ValueError(f"{reader.label}: unknown PRST tag {tag} at 0x{offset:x}")
        nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))


def parse_pst_children(reader: ScriptReader) -> list[ScriptNode]:
    nodes: list[ScriptNode] = []
    while True:
        tag, offset = reader.tag("P_ST")
        operand_start = reader.offset
        if tag == "PANM":
            reader.read(32)
            nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))
        elif tag == "PRST":
            reader.u32()
            operand = reader.data[operand_start : reader.offset]
            nodes.append(make_node(tag, offset, operand, parse_prst_children(reader)))
        elif tag == "P_ED":
            nodes.append(make_node(tag, offset, b""))
            return nodes
        else:
            raise ValueError(f"{reader.label}: unknown P_ST tag {tag} at 0x{offset:x}")


def parse_ppst_children(reader: ScriptReader) -> list[ScriptNode]:
    nodes: list[ScriptNode] = []
    while True:
        tag, offset = reader.tag("PPST")
        operand_start = reader.offset
        if tag == "PPED":
            nodes.append(make_node(tag, offset, b""))
            return nodes
        if tag == "PPNM":
            reader.read(32)
        elif tag in ("PPCC", "PPSS", "PPJP"):
            reader.read(8)
        elif tag == "PPUV":
            reader.read(16)
        elif tag in ("PPTP", "PPTX"):
            reader.u32()
        else:
            raise ValueError(f"{reader.label}: unknown PPST tag {tag} at 0x{offset:x}")
        nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))


def parse_pgst_children(reader: ScriptReader) -> list[ScriptNode]:
    nodes: list[ScriptNode] = []
    while True:
        tag, offset = reader.tag("PGST")
        operand_start = reader.offset
        if tag == "PGED":
            nodes.append(make_node(tag, offset, b""))
            return nodes
        if tag == "PGNM":
            reader.read(32)
        elif tag == "PGTP":
            reader.u32()
        elif tag == "PGTX":
            width = reader.u32()
            height = reader.u32()
            bits_per_pixel = reader.u32()
            length = (bits_per_pixel >> 3) * width * height
            reader.read(length)
        else:
            raise ValueError(f"{reader.label}: unknown PGST tag {tag} at 0x{offset:x}")
        nodes.append(make_node(tag, offset, reader.data[operand_start : reader.offset]))


def parse_pat_strict(data: bytes, label: str) -> list[dict[str, object]]:
    if len(data) < 36 or not data.startswith(b"PAniDataFile"):
        raise ValueError(f"{label}: invalid PAT header")
    if data[32:36] != b"_STR":
        raise ValueError(f"{label}: missing PAT _STR header marker")
    reader = ScriptReader(data, label)
    reader.offset = 36
    records: list[dict[str, object]] = []
    while True:
        tag, offset = reader.tag("PAT")
        if tag == "_END":
            break
        if tag not in ("P_ST", "PPST", "PGST"):
            raise ValueError(f"{label}: expected P_ST/PPST/PGST/_END at 0x{offset:x}, got {tag}")
        record_index = reader.u32()
        if tag == "P_ST":
            children = parse_pst_children(reader)
        elif tag == "PPST":
            children = parse_ppst_children(reader)
        else:
            children = parse_pgst_children(reader)
        records.append({
            "kind": tag,
            "record_index": record_index,
            "offset": offset,
            "end_offset": reader.offset,
            "instructions": children,
        })
    reader.done()
    return records


def format_node_value(node: ScriptNode) -> str:
    raw = node.operand
    if node.tag in ("PTT2", "PTCN") and len(raw) >= 4:
        length = struct.unpack_from("<I", raw)[0]
        text = decode_cp932(raw[4 : 4 + length].split(b"\x00", 1)[0]).strip()
        return f"len={length} text={json.dumps(text, ensure_ascii=False)}"
    if node.tag == "PDS2" and len(raw) >= 4:
        length = struct.unpack_from("<I", raw)[0]
        body = raw[4 : 4 + length]
        if length <= 32:
            words = struct.unpack("<8I", body + bytes(32 - length))
            return f"body={length} words=" + ",".join(str(word) for word in words)
    if node.tag == "PGTX" and len(raw) >= 12:
        width, height, bits_per_pixel = struct.unpack_from("<3I", raw)
        payload = (bits_per_pixel >> 3) * width * height
        return f"{width}x{height} bpp={bits_per_pixel} payload={payload}"
    if node.tag in ("PANM", "PPNM", "PGNM"):
        name = decode_cp932(raw.split(b"\x00", 1)[0]).strip()
        return f"name={json.dumps(name, ensure_ascii=False)}"
    return format_value_bytes(raw)


def write_nodes(
    handle,
    nodes: list[ScriptNode],
    depth: int,
    tag_counts: collections.Counter[str],
) -> None:
    for node in nodes:
        tag_counts[node.tag] += 1
        indent = "  " * (depth + 1)
        handle.write(f"{indent}+{node.offset:06x} {node.tag} [{len(node.operand)}] {format_node_value(node)}\n")
        if node.children:
            write_nodes(handle, node.children, depth + 1, tag_counts)


def collect_ptt2_names(nodes: list[ScriptNode], names: list[str]) -> None:
    for node in nodes:
        if node.tag == "PTT2" and len(node.operand) >= 4:
            length = struct.unpack_from("<I", node.operand)[0]
            text = decode_cp932(node.operand[4 : 4 + length].split(b"\x00", 1)[0]).strip()
            if text and all(ch.isprintable() for ch in text):
                names.append(text)
        if node.children:
            collect_ptt2_names(node.children, names)


def write_ha6(path: Path, rel: Path, out_root: Path) -> dict[str, object]:
    data = path.read_bytes()
    count, records = parse_ha6_strict(data, rel.as_posix())
    out_path = out_root / "ha6" / rel.parent / (path.name + ".txt")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    names: list[str] = []
    tag_counts: collections.Counter[str] = collections.Counter()
    nonempty = sum(1 for record in records if record["nonempty"])
    with out_path.open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(f"HA6 file: {rel.as_posix()}\n")
        handle.write(f"Header: {data[:32].split(bytes([0]), 1)[0].decode('ascii', errors='replace')}\n")
        handle.write(
            f"String table entries: {count} declared, {len(records)} records; non-empty: {nonempty}\n\n"
        )
        for record in records:
            if not record["nonempty"]:
                continue
            instructions = record["instructions"]
            content_length = int(record["content_length"])
            handle.write(
                f"===== PSTR id={record['id']} (record offset 0x{int(record['offset']):x}, "
                f"content {content_length} bytes) =====\n"
            )
            write_nodes(handle, instructions, 0, tag_counts)
            collect_ptt2_names(instructions, names)
            handle.write("\n")
        if names:
            handle.write("=== Decoded names ===\n")
            for name in dict.fromkeys(names):
                handle.write(name + "\n")
    return {
        "file": rel.as_posix(),
        "declared_entries": count,
        "entries": len(records),
        "nonempty": nonempty,
        "tags": tag_counts.most_common(),
        "output": out_path.relative_to(out_root).as_posix(),
    }


def write_pat(path: Path, rel: Path, out_root: Path) -> dict[str, object]:
    data = path.read_bytes()
    records = parse_pat_strict(data, rel.as_posix())
    out_path = out_root / "pat" / rel.parent / (path.name + ".txt")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    patterns: list[dict[str, object]] = []
    tag_counts: collections.Counter[str] = collections.Counter()
    for record in records:
        if record["kind"] != "P_ST":
            continue
        for node in record["instructions"]:
            if node.tag != "PANM":
                continue
            name = decode_cp932(node.operand.split(b"\x00", 1)[0]).strip()
            patterns.append({
                "name": name,
                "offset": node.offset,
                "name_offset": node.offset + 4,
            })
    with out_path.open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(f"PAT file: {rel.as_posix()}\n")
        handle.write(f"Size: {len(data)} bytes\n")
        handle.write(f"PANM patterns: {len(patterns)}\n")
        handle.write(
            f"Records: {len(records)} "
            f"(P_ST={sum(1 for record in records if record['kind'] == 'P_ST')}, "
            f"PPST={sum(1 for record in records if record['kind'] == 'PPST')}, "
            f"PGST={sum(1 for record in records if record['kind'] == 'PGST')})\n\n"
        )
        for record in records:
            handle.write(
                f"===== {record['kind']} index={record['record_index']} "
                f"(offset 0x{int(record['offset']):06x}) =====\n"
            )
            write_nodes(handle, record["instructions"], 0, tag_counts)
            handle.write("\n")
        if patterns:
            handle.write("=== Pattern names ===\n")
            for item in patterns:
                handle.write(str(item["name"]) + "\n")
    pattern_json = out_root / "pat" / rel.parent / (path.name + ".patterns.json")
    pattern_json.write_text(
        json.dumps(patterns, ensure_ascii=False, indent=2), encoding="utf-8", newline="\n"
    )
    return {
        "file": rel.as_posix(),
        "records": len(records),
        "patterns": [item["name"] for item in patterns],
        "tags": tag_counts.most_common(),
        "output": out_path.relative_to(out_root).as_posix(),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", default=str(DEFAULT_RAW))
    parser.add_argument("--out", default=str(DEFAULT_OUT))
    args = parser.parse_args(argv)
    raw_root = Path(args.raw).resolve()
    out_root = Path(args.out).resolve()
    out_root.mkdir(parents=True, exist_ok=True)
    index: dict[str, object] = {"text": 0, "lists": 0, "ha6": [], "pat": [], "other": []}

    # UTF-8 text copies.
    text_out = out_root / "text"
    text_files = 0
    for path in sorted(raw_root.rglob("*")):
        if not path.is_file():
            continue
        suffix = path.suffix.lower()
        if suffix not in (".txt", ".ini", "") and path.name != "_sysfont.ini":
            continue
        data = path.read_bytes()
        if not is_text_blob(data):
            continue
        rel = path.relative_to(raw_root)
        dest = text_out / rel.parent / (path.name + ".utf8.txt")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(data.decode("cp932"), encoding="utf-8", newline="\n")
        text_files += 1
    index["text"] = text_files

    # LST name lists.
    list_out = out_root / "lists"
    list_files = 0
    for path in sorted(p for p in raw_root.rglob("*") if p.is_file() and p.suffix.lower() == ".lst"):
        data = path.read_bytes()
        if len(data) < 4:
            continue
        count = struct.unpack_from("<I", data, 0)[0]
        available = max(0, (len(data) - 4) // 32)
        count = min(count, available)
        names = []
        for i in range(count):
            raw_name = data[4 + i * 32 : 4 + (i + 1) * 32].split(b"\x00", 1)[0]
            names.append(decode_cp932(raw_name))
        rel = path.relative_to(raw_root)
        dest = list_out / rel.parent / (path.name + ".txt")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text("\n".join(names) + "\n", encoding="utf-8", newline="\n")
        list_files += 1
    index["lists"] = list_files

    # WMT, CFX, FNT, CT, CPF summaries.
    misc_out = out_root / "misc"
    for path in sorted(raw_root.rglob("*")):
        if not path.is_file():
            continue
        suffix = path.suffix.lower()
        if suffix not in (".wmt", ".cfx", ".fnt", ".ct", ".cpf", ".~txt", ".tmp"):
            continue
        data = path.read_bytes()
        rel = path.relative_to(raw_root)
        dest = misc_out / rel.parent / (path.name + ".txt")
        dest.parent.mkdir(parents=True, exist_ok=True)
        strings = find_strings(data, 3)
        with dest.open("w", encoding="utf-8", newline="\n") as handle:
            handle.write(f"File: {rel.as_posix()}\nSize: {len(data)}\n")
            handle.write("Header hex: " + data[:64].hex() + "\n\n")
            handle.write("=== ASCII strings ===\n")
            for offset, value in strings[:2000]:
                handle.write(f"{offset:08x} {value}\n")
        index["other"].append({"file": rel.as_posix(), "strings": len(strings), "output": dest.relative_to(out_root).as_posix()})

    ha6_files = sorted(p for p in raw_root.rglob("*") if p.is_file() and p.suffix.lower() == ".ha6")
    pat_files = sorted(p for p in raw_root.rglob("*") if p.is_file() and p.suffix.lower() == ".pat")
    for path in ha6_files:
        try:
            index["ha6"].append(write_ha6(path, path.relative_to(raw_root), out_root))
        except Exception as exc:
            index["ha6"].append({"file": path.relative_to(raw_root).as_posix(), "error": str(exc)})
    for path in pat_files:
        try:
            index["pat"].append(write_pat(path, path.relative_to(raw_root), out_root))
        except Exception as exc:
            index["pat"].append({"file": path.relative_to(raw_root).as_posix(), "error": str(exc)})

    (out_root / "readable_index.json").write_text(
        json.dumps(index, ensure_ascii=False, indent=2), encoding="utf-8", newline="\n"
    )
    print(json.dumps({
        "text": text_files,
        "lists": list_files,
        "ha6": len(index["ha6"]),
        "pat": len(index["pat"]),
        "misc": len(index["other"]),
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
