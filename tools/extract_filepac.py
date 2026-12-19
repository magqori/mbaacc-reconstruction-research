#!/usr/bin/env python3
"""Extract Melty Blood Actress Again Current Code FilePac (.p) archives.

The FilePac container uses a 0x34-byte header, two encrypted directory
tables, and a per-archive 4-byte rolling XOR stream cipher for payloads.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import os
import struct
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO, Iterable


MAGIC = b"FilePacHeaderA\x00\x00"
HEADER_SIZE = 0x34
RECORD_SIZE = 0x2C
DIR_NAME_SIZE = 0x100
FILE_NAME_SIZE = 0x20
CHUNK_SIZE = 8 * 1024 * 1024


@dataclass(frozen=True)
class DirectoryEntry:
    index: int
    name: str
    payload_offset: int
    first_file_index: int
    payload_span: int
    step: int

    @property
    def normalized_name(self) -> str:
        return normalize_archive_path(self.name)


@dataclass(frozen=True)
class FileEntry:
    index: int
    name: str
    payload_offset: int
    directory_index: int
    size: int
    step: int

    @property
    def normalized_name(self) -> str:
        return normalize_archive_path(self.name)


@dataclass(frozen=True)
class ArchiveHeader:
    version: int
    key_seed: int
    header_size: int
    payload_size: int
    directory_count: int
    file_count: int
    header_flags: int
    payload_step: int
    block_size: int


def decode_c_string(raw: bytes, encoding: str = "cp932") -> str:
    raw = raw.split(b"\x00", 1)[0]
    if not raw:
        return ""
    try:
        return raw.decode(encoding)
    except UnicodeDecodeError:
        return raw.decode(encoding, errors="replace")


def sanitize_component(component: str) -> str:
    component = component.strip()
    if not component or component in (".", ".."):
        return ""
    bad = '<>:"|?*'
    cleaned = "".join("_" if ch in bad or ord(ch) < 32 else ch for ch in component)
    cleaned = cleaned.rstrip(" .")
    return cleaned


def normalize_archive_path(path: str) -> str:
    path = path.replace("\\", "/")
    parts: list[str] = []
    for raw_part in path.split("/"):
        part = sanitize_component(raw_part)
        if part:
            parts.append(part)
    return "/".join(parts)


def key_period(seed: int, step: int) -> bytes:
    step = step & 0xFF
    if step == 0:
        step = 1
    seed_bytes = struct.pack("<I", seed & 0xFFFFFFFF)
    cycle = 256 // math.gcd(step, 256)
    period_len = 4 * cycle
    return bytes(
        (seed_bytes[i & 3] + ((i >> 2) * step)) & 0xFF
        for i in range(period_len)
    )


def decrypt_small(data: bytes, seed: int, step: int) -> bytes:
    if not data:
        return b""
    period = key_period(seed, step)
    plen = len(period)
    key = (period * (len(data) // plen + 1))[: len(data)]
    value = int.from_bytes(data, "little") ^ int.from_bytes(key, "little")
    return value.to_bytes(len(data), "little")


class StreamCipher:
    """Fast equivalent of the game's rolling 4-byte XOR stream cipher."""

    def __init__(self, seed: int, step: int) -> None:
        self.seed = seed & 0xFFFFFFFF
        self.step = (step & 0xFF) or 1
        self.period = key_period(self.seed, self.step)
        unit = CHUNK_SIZE
        if unit % len(self.period):
            raise ValueError("chunk size must be a multiple of the cipher period")
        self._full_key = (self.period * (unit // len(self.period)) + self.period)[:unit]
        self._full_key_int = int.from_bytes(self._full_key, "little")

    def decrypt(self, data: bytes, offset: int = 0) -> bytes:
        if not data:
            return b""
        period = self.period
        plen = len(period)
        if offset % plen:
            phase = offset % plen
            period = period[phase:] + period[:phase]
        result = bytearray(len(data))
        view = memoryview(data)
        out_pos = 0
        pos = 0
        while pos < len(data):
            chunk = view[pos : pos + CHUNK_SIZE]
            n = len(chunk)
            if n == CHUNK_SIZE and len(period) == plen and offset % plen == 0:
                key_int = self._full_key_int
            else:
                key = (period * (n // plen + 1))[:n]
                key_int = int.from_bytes(key, "little")
            value = int.from_bytes(chunk, "little") ^ key_int
            result[out_pos : out_pos + n] = value.to_bytes(n, "little")
            pos += n
            out_pos += n
        return bytes(result)

    def iter_decrypted(
        self,
        source: BinaryIO,
        offset: int,
        size: int,
        encrypted_prefix: int,
    ) -> Iterable[bytes]:
        source.seek(offset)
        prefix_len = min(size, encrypted_prefix)
        remaining = prefix_len
        if prefix_len:
            chunk = source.read(prefix_len)
            if not chunk:
                raise EOFError(
                    f"unexpected EOF: wanted {size} bytes at offset {offset}, "
                    f"got {prefix_len - len(chunk)}"
                )
            yield self.decrypt(chunk, 0)
        remaining = size - prefix_len
        while remaining > 0:
            chunk = source.read(min(CHUNK_SIZE, remaining))
            if not chunk:
                raise EOFError(
                    f"unexpected EOF in raw tail: wanted {size} bytes at "
                    f"offset {offset}"
                )
            yield chunk
            remaining -= len(chunk)


class FilePacArchive:
    def __init__(self, path: Path) -> None:
        self.path = path
        self.file_size = path.stat().st_size
        with path.open("rb") as handle:
            header_bytes = handle.read(HEADER_SIZE)
            if len(header_bytes) != HEADER_SIZE:
                raise ValueError(f"{path}: truncated header")
            (
                magic,
                version,
                key_seed,
                header_size,
                payload_size,
                directory_count,
                file_count,
                header_flags,
                payload_step,
                block_size,
            ) = struct.unpack("<16sIIIIIIIII", header_bytes)
            if magic != MAGIC:
                raise ValueError(f"{path}: invalid FilePac magic {magic!r}")
            if header_size < HEADER_SIZE or header_size > self.file_size:
                raise ValueError(f"{path}: invalid header size {header_size}")
            table_blob = handle.read(header_size - HEADER_SIZE)
            if len(table_blob) != header_size - HEADER_SIZE:
                raise ValueError(f"{path}: truncated directory tables")

        self.header = ArchiveHeader(
            version=version,
            key_seed=key_seed,
            header_size=header_size,
            payload_size=payload_size,
            directory_count=directory_count,
            file_count=file_count,
            header_flags=header_flags,
            payload_step=payload_step,
            block_size=block_size,
        )
        self.directories, self.files = self._parse_tables(table_blob)

    def _decode_table_string(self, encrypted: bytes, step_field: int) -> tuple[str, int]:
        step = (step_field & 0xFF) or 1
        plain = decrypt_small(encrypted, self.header.key_seed, step)
        return decode_c_string(plain), step

    def _parse_tables(
        self, blob: bytes
    ) -> tuple[list[DirectoryEntry], list[FileEntry]]:
        pos = 0
        directories: list[DirectoryEntry] = []
        for index in range(self.header.directory_count):
            if pos + 12 + DIR_NAME_SIZE > len(blob):
                raise ValueError(f"{self.path}: truncated directory table at {index}")
            payload_offset, first_file_index, payload_span = struct.unpack_from(
                "<III", blob, pos
            )
            pos += 12
            encrypted = blob[pos : pos + DIR_NAME_SIZE]
            pos += DIR_NAME_SIZE
            name, step = self._decode_table_string(encrypted, payload_span)
            directories.append(
                DirectoryEntry(
                    index=index,
                    name=name,
                    payload_offset=payload_offset,
                    first_file_index=first_file_index,
                    payload_span=payload_span,
                    step=step,
                )
            )

        files: list[FileEntry] = []
        for index in range(self.header.file_count):
            if pos + 12 + FILE_NAME_SIZE > len(blob):
                raise ValueError(f"{self.path}: truncated file table at {index}")
            payload_offset, directory_index, size = struct.unpack_from(
                "<III", blob, pos
            )
            pos += 12
            encrypted = blob[pos : pos + FILE_NAME_SIZE]
            pos += FILE_NAME_SIZE
            name, step = self._decode_table_string(encrypted, size)
            files.append(
                FileEntry(
                    index=index,
                    name=name,
                    payload_offset=payload_offset,
                    directory_index=directory_index,
                    size=size,
                    step=step,
                )
            )
        return directories, files

    def relative_path_for(self, entry: FileEntry) -> str:
        dir_path = ""
        if 0 <= entry.directory_index < len(self.directories):
            dir_path = self.directories[entry.directory_index].normalized_name
        file_name = entry.normalized_name
        if not file_name:
            file_name = f"unnamed_{entry.index:05d}.bin"
        return f"{dir_path}/{file_name}" if dir_path else file_name

    def extract(self, output_root: Path) -> list[dict[str, object]]:
        archive_out = output_root / self.path.stem
        archive_out.mkdir(parents=True, exist_ok=True)
        payload_base = self.header.header_size
        max_payload_end = payload_base + self.header.payload_size
        if max_payload_end > self.file_size:
            raise ValueError(
                f"{self.path}: declared payload exceeds file size "
                f"({max_payload_end} > {self.file_size})"
            )

        cipher = StreamCipher(self.header.key_seed, self.header.payload_step)
        used_paths: dict[str, int] = {}
        records: list[dict[str, object]] = []
        with self.path.open("rb") as source:
            for entry in self.files:
                if payload_base + entry.payload_offset + entry.size > max_payload_end:
                    raise ValueError(
                        f"{self.path}: entry {entry.index} ({entry.name}) out of range"
                    )
                rel_path = self.relative_path_for(entry)
                rel_path = rel_path.replace("\\", "/")
                lower_key = rel_path.casefold()
                if lower_key in used_paths:
                    used_paths[lower_key] += 1
                    stem, suffix = os.path.splitext(rel_path)
                    rel_path = f"{stem}__dup{used_paths[lower_key]}{suffix}"
                else:
                    used_paths[lower_key] = 1

                target = archive_out / Path(*rel_path.split("/"))
                target.parent.mkdir(parents=True, exist_ok=True)
                digest = hashlib.sha256()
                written = 0
                with target.open("wb") as dest:
                    absolute = payload_base + entry.payload_offset
                    encrypted_prefix = (
                        self.header.block_size if self.header.header_flags else 0
                    )
                    for chunk in cipher.iter_decrypted(
                        source, absolute, entry.size, encrypted_prefix
                    ):
                        dest.write(chunk)
                        digest.update(chunk)
                        written += len(chunk)
                records.append(
                    {
                        "archive": self.path.name,
                        "index": entry.index,
                        "directory_index": entry.directory_index,
                        "directory": (
                            self.directories[entry.directory_index].name
                            if 0 <= entry.directory_index < len(self.directories)
                            else ""
                        ),
                        "name": entry.name,
                        "path": rel_path,
                        "output_path": str(target),
                        "payload_offset": entry.payload_offset,
                        "size": entry.size,
                        "written": written,
                        "sha256": digest.hexdigest(),
                    }
                )
        return records


def write_manifest(
    output_root: Path,
    archive_headers: list[dict[str, object]],
    records: list[dict[str, object]],
) -> None:
    output_root.mkdir(parents=True, exist_ok=True)
    manifest = {
        "format": "FilePacHeaderA",
        "archives": archive_headers,
        "files": records,
    }
    (output_root / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    fieldnames = [
        "archive",
        "index",
        "directory_index",
        "directory",
        "name",
        "path",
        "payload_offset",
        "size",
        "sha256",
        "output_path",
    ]
    with (output_root / "manifest.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        for record in records:
            writer.writerow({key: record.get(key, "") for key in fieldnames})


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "archives",
        nargs="*",
        help="Archive files or directories (default: current directory *.p)",
    )
    parser.add_argument(
        "--out",
        default="extracted/raw",
        help="Output directory for extracted files (default: extracted/raw)",
    )
    parser.add_argument(
        "--list",
        action="store_true",
        help="Only list archive contents; do not write files",
    )
    args = parser.parse_args(argv)

    inputs: list[Path] = []
    if args.archives:
        for raw in args.archives:
            candidate = Path(raw)
            if candidate.is_dir():
                inputs.extend(sorted(candidate.glob("*.p")))
            else:
                inputs.append(candidate)
    else:
        inputs = sorted(Path.cwd().glob("*.p"))
    if not inputs:
        print("No .p archives found.", file=sys.stderr)
        return 1

    output_root = Path(args.out).resolve()
    all_records: list[dict[str, object]] = []
    archive_headers: list[dict[str, object]] = []
    total_bytes = 0
    for archive_path in inputs:
        archive = FilePacArchive(archive_path)
        header = archive.header
        archive_headers.append(
            {
                "archive": archive_path.name,
                "file_size": archive.file_size,
                "version": header.version,
                "key_seed": f"0x{header.key_seed:08x}",
                "header_size": header.header_size,
                "payload_size": header.payload_size,
                "directory_count": header.directory_count,
                "file_count": header.file_count,
                "payload_step": header.payload_step,
                "block_size": header.block_size,
            }
        )
        print(
            f"{archive_path.name}: {header.file_count} files, "
            f"{header.directory_count} dirs, {header.payload_size} payload bytes"
        )
        if args.list:
            for entry in archive.files:
                print(
                    f"  {entry.payload_offset:12d} {entry.size:12d} "
                    f"{archive.relative_path_for(entry)}"
                )
            total_bytes += sum(entry.size for entry in archive.files)
        else:
            records = archive.extract(output_root)
            all_records.extend(records)
            total_bytes += sum(int(record["size"]) for record in records)

    if not args.list:
        write_manifest(output_root, archive_headers, all_records)
        print(
            f"Extracted {len(all_records)} files ({total_bytes:,} bytes) to {output_root}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
