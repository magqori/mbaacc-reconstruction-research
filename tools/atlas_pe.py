"""PE symbol resolution and evidence extraction for the function atlas."""

from __future__ import annotations

import ast
import re
import struct
from pathlib import Path


EXTERNAL_PREFIXES = (
    "D3DX", "D3D", "IDirect", "Direct", "Create", "Get", "Set", "Release",
    "Query", "Wait", "Enter", "Leave", "Initialize", "Delete", "Close", "Read",
    "Write", "Find", "LoadLibrary", "FreeLibrary", "MultiByte", "WideChar",
    "Path", "MessageBox", "Tls", "Interlocked", "Sleep", "Co", "Ole", "SH",
    "timeGet", "GetTick", "SetDlg", "Rtl", "Unwind", "Virtual", "Exit", "Raise",
    "Reset", "Global", "Heap", "File", "Local", "Format", "Compare", "Char", "Is",
    "lstr", "wsprintf",
)

C_KEYWORDS = {
    "if", "for", "while", "switch", "return", "sizeof", "do", "else", "case",
    "defined", "operator",
}


def clean_text(value: str) -> str:
    return re.sub(r"\s+", " ", value.replace("\x00", "")).strip()


def decode_literal(body: str) -> str:
    try:
        decoded = ast.literal_eval('"' + body + '"')
        if isinstance(decoded, str):
            return decoded
    except Exception:
        pass
    return body.replace("\\\\", "\\").replace('\\"', '"')


class PeImage:
    def __init__(self, path: Path):
        self.bytes = path.read_bytes()
        self.image_base = 0x400000
        self.sections: list[tuple[str, int, int, int, int]] = []
        self.imports: set[str] = set()
        self._parse_headers()

    def _parse_headers(self) -> None:
        data = self.bytes
        e_lfanew = struct.unpack_from("<I", data, 0x3C)[0]
        nsec = struct.unpack_from("<H", data, e_lfanew + 6)[0]
        opt_size = struct.unpack_from("<H", data, e_lfanew + 20)[0]
        opt = e_lfanew + 24
        magic = struct.unpack_from("<H", data, opt)[0]
        if magic == 0x10B:
            self.image_base = struct.unpack_from("<I", data, opt + 28)[0]
            dirs_off = opt + 96
        elif magic == 0x20B:
            self.image_base = struct.unpack_from("<Q", data, opt + 24)[0]
            dirs_off = opt + 112
        else:
            raise ValueError("unsupported PE optional header")
        sec_off = opt + opt_size
        for index in range(nsec):
            off = sec_off + index * 40
            name = data[off : off + 8].rstrip(b"\x00").decode("ascii", "ignore")
            vsize, va, rsize, roff = struct.unpack_from("<IIII", data, off + 8)
            self.sections.append((name, va, vsize, roff, rsize))
        import_rva, import_size = struct.unpack_from("<II", data, dirs_off + 8)
        if import_rva and import_size:
            self._parse_imports(import_rva)

    def va_to_offset(self, va: int, size: int = 1) -> int | None:
        rva = va - self.image_base
        if rva < 0:
            return None
        for _, sec_va, vsize, raw_off, raw_size in self.sections:
            if sec_va <= rva < sec_va + max(vsize, raw_size):
                off = raw_off + (rva - sec_va)
                if 0 <= off < len(self.bytes) and off + size <= len(self.bytes):
                    return off
        return None

    def read_va(self, va: int, size: int = 160) -> bytes:
        off = self.va_to_offset(va, 1)
        return b"" if off is None else self.bytes[off : off + size]

    def section_name(self, va: int) -> str | None:
        rva = va - self.image_base
        if rva < 0:
            return None
        for name, sec_va, vsize, _raw_off, raw_size in self.sections:
            if sec_va <= rva < sec_va + max(vsize, raw_size):
                return name
        return None

    def _rva_to_offset(self, rva: int) -> int | None:
        return self.va_to_offset(self.image_base + rva, 1)

    def read_c_string(self, va: int, max_len: int = 240) -> str | None:
        raw = self.read_va(va, max_len)
        if not raw:
            return None
        end = raw.find(b"\x00")
        raw = raw[:end] if end >= 0 else raw[:max_len]
        if len(raw) < 2:
            return None
        if all(0x20 <= b < 0x7F or b in (0x09, 0x0A, 0x0D) for b in raw):
            return raw.decode("ascii", "replace")
        try:
            decoded = raw.decode("cp932")
        except UnicodeDecodeError:
            return None
        if not decoded or any(ord(ch) < 0x20 and ch not in "\t\r\n" for ch in decoded):
            return None
        printable = sum(1 for ch in decoded if 0x20 <= ord(ch) < 0x7F or 0x3000 <= ord(ch) <= 0x9FFF)
        return decoded if printable >= max(2, int(len(decoded) * 0.85)) else None

    def _parse_imports(self, import_rva: int) -> None:
        off = self._rva_to_offset(import_rva)
        if off is None:
            return
        cursor = off
        for _ in range(256):
            if cursor + 20 > len(self.bytes):
                break
            oft, timestamp, forwarder, name_rva, ft = struct.unpack_from("<IIIII", self.bytes, cursor)
            if not any((oft, timestamp, forwarder, name_rva, ft)):
                break
            cursor += 20
            thunk_off = self._rva_to_offset(oft or ft)
            if thunk_off is None:
                continue
            for item in range(4096):
                if thunk_off + item * 4 + 4 > len(self.bytes):
                    break
                value = struct.unpack_from("<I", self.bytes, thunk_off + item * 4)[0]
                if value == 0:
                    break
                if value & 0x80000000:
                    self.imports.add(f"ordinal_{value & 0xFFFF}")
                    continue
                hint_off = self._rva_to_offset(value)
                if hint_off is None or hint_off + 2 >= len(self.bytes):
                    continue
                end = self.bytes.find(b"\x00", hint_off + 2, min(len(self.bytes), hint_off + 260))
                if end > hint_off + 2:
                    name = self.bytes[hint_off + 2 : end].decode("ascii", "ignore")
                    if name:
                        self.imports.add(name)


def decode_data_symbol(pe: PeImage, va: int, depth: int = 0, seen: set[int] | None = None) -> tuple[str | None, str]:
    """Resolve a DAT_ address into a direct string, pointer chain, or pointer table."""
    if seen is None:
        seen = set()
    if depth > 2 or va in seen or not (pe.image_base <= va < pe.image_base + 0x400000):
        return None, ""
    seen.add(va)
    direct = pe.read_c_string(va)
    section = pe.section_name(va)
    if direct and _plausible_direct_symbol(pe, va, direct, section):
        return direct, "direct"
    raw = pe.read_va(va, 32)
    if len(raw) < 4:
        return None, ""
    ptr = struct.unpack_from("<I", raw, 0)[0]
    if pe.image_base <= ptr < pe.image_base + 0x400000 and ptr != va:
        nested, how = decode_data_symbol(pe, ptr, depth + 1, seen)
        if nested:
            return nested, f"ptr[{how}]"
        table: list[str] = []
        for index in range(1, 6):
            if len(raw) < 4 * (index + 1):
                break
            item = struct.unpack_from("<I", raw, 4 * index)[0]
            if pe.image_base <= item < pe.image_base + 0x400000:
                text = pe.read_c_string(item)
                if text and _plausible_table_string(text):
                    table.append(text)
        if len(table) >= 2:
            return " | ".join(table[:4]), "pointer_table"
    return None, ""


def _plausible_text_chars(text: str) -> bool:
    if not text or len(text) < 2:
        return False
    for ch in text:
        code = ord(ch)
        if 0x20 <= code <= 0x7E:
            continue
        if 0x3000 <= code <= 0x9FFF and ch.isprintable():
            continue
        return False
    return any(ch.isalnum() for ch in text)


def _plausible_table_string(text: str) -> bool:
    return _plausible_text_chars(text)


def _plausible_direct_symbol(pe: PeImage, va: int, text: str, section: str | None) -> bool:
    """Reject arbitrary binary struct bytes that merely decode as short text.

    The previous resolver treated any printable prefix at a DAT_ address as a
    string.  In ``.data`` that produced garbage symbols such as ``x<;``,
    ``stﾀ``, ``lき``, and ``tvｽ`` from structures and pointer bytes.
    """
    if not _plausible_text_chars(text):
        return False
    if not any(ch.isalpha() for ch in text):
        return False
    if section in (".rdata", ".new00"):
        return True
    if section != ".data":
        return False
    if len(text) < 4:
        return False
    if any(0xFF61 <= ord(ch) <= 0xFF9F for ch in text):
        return False
    raw = pe.read_va(va, 240)
    if b"\x00" not in raw:
        return False
    return True


def extract_function_evidence(body: str, pe: PeImage, internal_names: set[str], imported_names: set[str]):
    literals: list[str] = []
    for match in re.findall(r'"((?:\\.|[^"\\])*)"', body):
        decoded = clean_text(decode_literal(match))
        if decoded and decoded not in literals:
            literals.append(decoded)

    data_symbols: list[str] = []
    data_addresses: list[str] = []
    for match in sorted(set(re.findall(r"\b(?:_?PTR_)?DAT_([0-9a-fA-F]{8})\b", body))):
        value, _how = decode_data_symbol(pe, int(match, 16))
        if value:
            cleaned = clean_text(value)
            if len(cleaned) >= 2 and any(ch.isalnum() for ch in cleaned):
                data_symbols.append(cleaned)
                data_addresses.append("0x" + match.lower())

    stripped = re.sub(r"/\*.*?\*/", " ", body, flags=re.S)
    stripped = re.sub(r"//[^\n]*", " ", stripped)
    stripped = re.sub(r'"(?:\\.|[^"\\])*"', '""', stripped)
    calls: list[str] = []
    for name in re.findall(r"\b([A-Za-z_][A-Za-z0-9_]*)\s*\(", stripped):
        if name in C_KEYWORDS or name in calls:
            continue
        if name.startswith(("CONCAT", "SUB", "CARRY", "ROUND", "ABS", "POPCOUNT", "ZEXT", "SEXT")):
            continue
        if re.fullmatch(r"(?:i|u|s|b|f|d|p|c|in|out|extra)\w*Var\d*", name):
            continue
        is_internal = name in internal_names or name.startswith("FUN_")
        is_imported = name in imported_names or name.startswith("FID_conflict")
        is_external_shape = (name.startswith("_") and len(name) > 3) or name.startswith(EXTERNAL_PREFIXES)
        if is_imported or is_external_shape or (not is_internal and name.isupper()):
            calls.append(name)
    return literals, data_symbols, data_addresses, calls
