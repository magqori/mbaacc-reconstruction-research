#!/usr/bin/env python3
"""Convert extracted MBAACC assets to clean PNG files and metadata."""

from __future__ import annotations

import argparse
import csv
import json
import math
import os
import re
import shutil
import struct
import sys
import zlib
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DEFAULT_RAW = ROOT / "extracted" / "raw"
DEFAULT_OUT = ROOT / "extracted" / "assets"


def write_png(path: Path, width: int, height: int, rgba: bytes) -> None:
    if width <= 0 or height <= 0 or len(rgba) != width * height * 4:
        raise ValueError(f"invalid PNG buffer {width}x{height} len={len(rgba)}")
    stride = width * 4
    raw = bytearray((stride + 1) * height)
    out_stride = stride + 1
    for y in range(height):
        src = y * stride
        dst = y * out_stride
        raw[dst + 1 : dst + 1 + stride] = rgba[src : src + stride]

    def chunk(kind: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + kind
            + data
            + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
        )

    header = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 3))
        + chunk(b"IEND", b"")
    )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)


def sanitize_name(name: str) -> str:
    name = name.strip().replace("\\", "/")
    name = name.split("/")[-1]
    bad = '<>:"|?*'
    out = "".join("_" if ch in bad or ord(ch) < 32 else ch for ch in name)
    return out.rstrip(" .") or "unnamed"


def rgb565_table() -> list[tuple[int, int, int]]:
    table: list[tuple[int, int, int]] = []
    for value in range(65536):
        r = ((value >> 11) & 0x1F) * 255 // 31
        g = ((value >> 5) & 0x3F) * 255 // 63
        b = (value & 0x1F) * 255 // 31
        table.append((r, g, b))
    return table


RGB565 = rgb565_table()


def extract_mask_channel(pixel: int, mask: int) -> int:
    if not mask:
        return 0
    shift = (mask & -mask).bit_length() - 1
    max_value = mask >> shift
    value = (pixel & mask) >> shift
    return value * 255 // max_value


def decode_dds(path: Path) -> tuple[int, int, bytes]:
    data = path.read_bytes()
    if len(data) < 128 or data[:4] != b"DDS ":
        raise ValueError("not a DDS file")
    hdr = struct.unpack_from("<31I", data, 4)
    height, width = hdr[2], hdr[3]
    pf = hdr[18:26]
    fourcc = struct.pack("<I", pf[2])
    bits, rmask, gmask, bmask, amask = pf[3:8]

    if fourcc == b"\x00\x00\x00\x00":
        if bits != 32:
            raise ValueError(f"unsupported DDS bit depth {bits}")
        count = width * height
        raw = data[128 : 128 + count * 4]
        if len(raw) < count * 4:
            raise ValueError("truncated DDS payload")
        rgba = bytearray(count * 4)
        if (rmask, gmask, bmask, amask) == (0xFF0000, 0xFF00, 0xFF, 0xFF000000):
            rgba[0::4] = raw[2::4]
            rgba[1::4] = raw[1::4]
            rgba[2::4] = raw[0::4]
            rgba[3::4] = raw[3::4]
        else:
            for i in range(count):
                pixel = struct.unpack_from("<I", raw, i * 4)[0]
                rgba[i * 4 : i * 4 + 4] = bytes(
                    (
                        extract_mask_channel(pixel, rmask),
                        extract_mask_channel(pixel, gmask),
                        extract_mask_channel(pixel, bmask),
                        extract_mask_channel(pixel, amask) if amask else 255,
                    )
                )
        return width, height, bytes(rgba)

    if fourcc not in (b"DXT1", b"DXT2", b"DXT3", b"DXT4", b"DXT5"):
        raise ValueError(f"unsupported DDS fourcc {fourcc!r}")
    block_size = 8 if fourcc == b"DXT1" else 16
    bx = max(1, (width + 3) // 4)
    by = max(1, (height + 3) // 4)
    payload = data[128:]
    if len(payload) < bx * by * block_size:
        raise ValueError("truncated DDS compressed payload")

    rgba = bytearray(width * height * 4)
    for block_y in range(by):
        for block_x in range(bx):
            src = (block_y * bx + block_x) * block_size
            block = payload[src : src + block_size]
            alpha_mode = 0
            alpha_bits = 0
            a0 = a1 = 0
            if fourcc == b"DXT1":
                color = block[:8]
                alpha_mode = 1
            elif fourcc in (b"DXT2", b"DXT3"):
                alpha_mode = 2
                alpha_bits = struct.unpack_from("<Q", block, 0)[0]
                color = block[8:16]
            else:
                alpha_mode = 3
                a0, a1 = block[0], block[1]
                alpha_bits = int.from_bytes(block[2:8], "little")
                color = block[8:16]

            c0, c1 = struct.unpack_from("<HH", color, 0)
            idx_bits = struct.unpack_from("<I", color, 4)[0]
            p0 = RGB565[c0]
            p1 = RGB565[c1]
            if fourcc == b"DXT1" and c0 <= c1:
                palette = (
                    (*p0, 255),
                    (*p1, 255),
                    ((p0[0] + p1[0]) // 2, (p0[1] + p1[1]) // 2, (p0[2] + p1[2]) // 2, 255),
                    (0, 0, 0, 0),
                )
            else:
                palette = (
                    (*p0, 255),
                    (*p1, 255),
                    ((2 * p0[0] + p1[0]) // 3, (2 * p0[1] + p1[1]) // 3, (2 * p0[2] + p1[2]) // 3, 255),
                    ((p0[0] + 2 * p1[0]) // 3, (p0[1] + 2 * p1[1]) // 3, (p0[2] + 2 * p1[2]) // 3, 255),
                )

            if alpha_mode == 3:
                if a0 > a1:
                    alphas = [a0, a1] + [((7 - i) * a0 + i * a1) // 7 for i in range(1, 7)]
                else:
                    alphas = [a0, a1] + [((5 - i) * a0 + i * a1) // 5 for i in range(1, 5)] + [0, 255]

            for py in range(4):
                yy = block_y * 4 + py
                if yy >= height:
                    break
                for px in range(4):
                    xx = block_x * 4 + px
                    if xx >= width:
                        break
                    pixel_index = py * 4 + px
                    color_index = (idx_bits >> (2 * pixel_index)) & 3
                    r, g, b, a = palette[color_index]
                    if alpha_mode == 2:
                        a = ((alpha_bits >> (4 * pixel_index)) & 0xF) * 17
                    elif alpha_mode == 3:
                        a = alphas[(alpha_bits >> (3 * pixel_index)) & 7]
                    dest = (yy * width + xx) * 4
                    rgba[dest : dest + 4] = bytes((r, g, b, a))
    return width, height, bytes(rgba)


def decode_bmp(path: Path) -> tuple[int, int, bytes]:
    data = path.read_bytes()
    if len(data) < 54 or data[:2] != b"BM":
        raise ValueError("not a BMP file")
    pixel_offset = struct.unpack_from("<I", data, 10)[0]
    dib_size = struct.unpack_from("<I", data, 14)[0]
    width, height, planes, bpp, compression, image_size = struct.unpack_from("<iiHHII", data, 18)
    if compression != 0 or planes != 1:
        raise ValueError(f"unsupported BMP header bpp={bpp} comp={compression} dib={dib_size}")
    top_down = height < 0
    height = abs(height)
    palette = []
    if bpp <= 8:
        palette_offset = 14 + dib_size
        colors = struct.unpack_from("<I", data, 46)[0] or (1 << bpp)
        for i in range(colors):
            b, g, r, _ = data[palette_offset + i * 4 : palette_offset + i * 4 + 4]
            palette.append((r, g, b))
    row_stride = ((width * bpp + 31) // 32) * 4
    rgba = bytearray(width * height * 4)
    for row in range(height):
        src_row = row if top_down else height - 1 - row
        row_start = pixel_offset + src_row * row_stride
        dest_row = row * width * 4
        if bpp == 32:
            row = data[row_start : row_start + width * 4]
            for x in range(width):
                b, g, r, a = row[x * 4 : x * 4 + 4]
                rgba[dest_row + x * 4 : dest_row + x * 4 + 4] = bytes((r, g, b, a))
        elif bpp == 24:
            row = data[row_start : row_start + width * 3]
            for x in range(width):
                b, g, r = row[x * 3 : x * 3 + 3]
                rgba[dest_row + x * 4 : dest_row + x * 4 + 4] = bytes((r, g, b, 255))
        elif bpp == 8:
            row = data[row_start : row_start + width]
            for x, index in enumerate(row):
                r, g, b = palette[index]
                rgba[dest_row + x * 4 : dest_row + x * 4 + 4] = bytes((r, g, b, 255))
        else:
            raise ValueError(f"unsupported BMP bpp {bpp}")
    if bpp == 32 and not any(rgba[3::4]):
        rgba[3::4] = b"\xff" * (width * height)
    return width, height, bytes(rgba)


class CgReader:
    def __init__(self, data: bytes, name: str) -> None:
        if len(data) < 0x4F30 or data[:11] != b"BMP Cutter3":
            raise ValueError(f"{name}: invalid BMP Cutter3 file")
        self.data = data
        self.name = name
        self.unit = struct.unpack_from("<I", data, 0x2024)[0] or 16
        self.frame_table = struct.unpack_from("<I", data, 0x4F24)[0]
        self.slots = struct.unpack_from("<3000i", data, 0x2044)
        self.global_palette = [tuple(data[0x14 + i * 4 : 0x14 + i * 4 + 4]) for i in range(256)]
        self.tiles: dict[tuple[int, int, int], tuple] = {}
        for record_offset in self.slots:
            if record_offset < 0 or record_offset + 0x48 > len(data):
                continue
            mode = struct.unpack_from("<I", data, record_offset + 0x20)[0]
            bpp = {0: 1, 1: 4, 2: 1, 3: 1, 4: 2, 5: 2}.get(mode)
            if bpp is None:
                continue
            planar = mode in (4, 5)
            frame_index, frame_count = struct.unpack_from("<IH", data, record_offset + 0x40)
            data_offset = record_offset + 0x48
            tile_palette = None if mode in (1, 3) else self.global_palette
            tile_solid_color = None
            if mode in (2, 4):
                if data_offset + 1024 > len(data):
                    raise ValueError(f"{name}: truncated CG palette in slot {record_offset}")
                pal = data[data_offset : data_offset + 1024]
                tile_palette = [tuple(pal[i * 4 : i * 4 + 4]) for i in range(256)]
                data_offset += 1024
            elif mode == 3:
                if data_offset + 4 > len(data):
                    raise ValueError(f"{name}: truncated CG color in slot {record_offset}")
                tile_solid_color = tuple(data[data_offset : data_offset + 3])
                data_offset += 4
            for frame_number in range(frame_count):
                frame_offset = self.frame_table + (frame_index + frame_number) * 0x18
                if frame_offset + 0x18 > len(data):
                    break
                _, _, width, height, packed, extra = struct.unpack_from("<6i", data, frame_offset)
                pixel_width, pixel_height = self.frame_dimensions(width, height)
                if (extra >> 16) & 0xFF:
                    continue
                size = pixel_width * pixel_height * bpp
                if data_offset + size > len(data):
                    raise ValueError(f"{name}: truncated CG pixel data")
                source_x, source_y, source_image = struct.unpack_from("<hhh", data, frame_offset + 16)
                for tile_y in range(pixel_height // self.unit):
                    for tile_x in range(pixel_width // self.unit):
                        key = (source_image, source_x // self.unit + tile_x, source_y // self.unit + tile_y)
                        pixel_offset = tile_y * self.unit * pixel_width + tile_x * self.unit
                        if planar:
                            offset = data_offset + pixel_offset
                            row_stride = pixel_width
                            alpha_offset = data_offset + pixel_width * pixel_height + pixel_offset
                        else:
                            offset = data_offset + pixel_offset * bpp
                            row_stride = pixel_width * bpp
                            alpha_offset = -1
                        self.tiles[key] = (
                            offset,
                            row_stride,
                            mode,
                            alpha_offset,
                            tile_palette,
                            tile_solid_color,
                        )
                data_offset += size

    def frame_dimensions(self, width: int, height: int) -> tuple[int, int]:
        if height >= width:
            scale = height // self.unit
            return (self.unit, scale * self.unit) if scale >= 1 else (0, 0)
        scale = width // self.unit
        return (scale * self.unit, self.unit) if scale >= 1 else (0, 0)

    def iter_sprites(self):
        data = self.data
        unit = self.unit
        used: dict[str, int] = {}
        for slot, record_offset in enumerate(self.slots):
            if record_offset < 0 or record_offset + 0x48 > len(data):
                continue
            mode = struct.unpack_from("<I", data, record_offset + 0x20)[0]
            if mode == 0xFFFFFFFF or mode > 5:
                continue
            frame_index, frame_count = struct.unpack_from("<IH", data, record_offset + 0x40)
            raw_name = data[record_offset : record_offset + 32].split(b"\x00", 1)[0]
            name = raw_name.decode("ascii", errors="replace")
            if name.lower().endswith(".bmp"):
                name = name[:-4]
            name = sanitize_name(name or f"slot_{slot:04d}")
            key = name.casefold()
            if key in used:
                name = f"{name}__s{slot:04d}"
            used[key] = slot

            frames = []
            for j in range(frame_count):
                frame_offset = self.frame_table + (frame_index + j) * 0x18
                if frame_offset + 0x18 > len(data):
                    break
                x, y, w, h, packed, extra = struct.unpack_from("<6i", data, frame_offset)
                flag = (extra >> 16) & 0xFF
                px_w, px_h = self.frame_dimensions(w, h)
                source_x, source_y, source_image = struct.unpack_from("<hhh", data, frame_offset + 16)
                frames.append((x, y, px_w, px_h, flag, source_x, source_y, source_image))

            left, top, right, bottom = struct.unpack_from("<4i", data, record_offset + 0x30)
            width = right - left + 1
            height = bottom - top + 1
            if width <= 0 or height <= 0 or width > 4096 or height > 4096:
                xs = [frame[0] for frame in frames]
                ys = [frame[1] for frame in frames]
                x2 = [frame[0] + frame[2] for frame in frames]
                y2 = [frame[1] + frame[3] for frame in frames]
                if not frames:
                    continue
                left, top = min(xs), min(ys)
                width, height = max(x2) - left, max(y2) - top
            rgba = bytearray(width * height * 4)

            data_offset = record_offset + 0x48
            palette = self.global_palette
            if mode in (2, 4):
                if data_offset + 1024 > len(data):
                    raise ValueError(f"{self.name}: truncated CG palette in slot {slot}")
                pal = data[data_offset : data_offset + 1024]
                palette = [tuple(pal[i * 4 : i * 4 + 4]) for i in range(256)]
                data_offset += 1024
            elif mode == 3:
                if data_offset + 4 > len(data):
                    raise ValueError(f"{self.name}: truncated CG color in slot {slot}")
                color = tuple(data[data_offset : data_offset + 4])
                data_offset += 4
            bpp = {0: 1, 1: 4, 2: 1, 3: 1, 4: 2, 5: 2}.get(mode)
            if bpp is None:
                continue
            planar = mode in (4, 5)
            for x, y, px_w, px_h, flag, source_x, source_y, source_image in frames:
                pixel_count = px_w * px_h
                size = pixel_count * bpp
                base_x = x - left
                base_y = y - top
                if flag:
                    for tile_y in range(px_h // unit):
                        for tile_x in range(px_w // unit):
                            key = (source_image, source_x // unit + tile_x, source_y // unit + tile_y)
                            tile = self.tiles.get(key)
                            if tile is None or tile[2] != mode:
                                raise ValueError(f"{self.name}: missing compatible CG tile in slot {slot}")
                            (
                                tile_offset,
                                tile_stride,
                                _,
                                alpha_offset,
                                tile_palette,
                                tile_solid_color,
                            ) = tile
                            for row in range(unit):
                                dy = base_y + tile_y * unit + row
                                if dy < 0 or dy >= height:
                                    continue
                                source_row = tile_offset + row * tile_stride
                                for column in range(unit):
                                    dx = base_x + tile_x * unit + column
                                    if dx < 0 or dx >= width:
                                        continue
                                    dest = (dy * width + dx) * 4
                                    if mode == 0 or mode == 2:
                                        idx = data[source_row + column]
                                        if idx == 0:
                                            continue
                                        r, g, b, _ = tile_palette[idx]
                                        rgba[dest : dest + 4] = bytes((r, g, b, 255))
                                    elif mode == 1:
                                        source = source_row + column * 4
                                        b, g, r, a = data[source : source + 4]
                                        rgba[dest : dest + 4] = bytes((r, g, b, a))
                                    elif mode == 3:
                                        alpha = data[source_row + column]
                                        r, g, b = tile_solid_color
                                        rgba[dest : dest + 4] = bytes((r, g, b, alpha))
                                    elif mode == 4 or mode == 5:
                                        idx = data[source_row + column]
                                        alpha = data[alpha_offset + row * tile_stride + column]
                                        r, g, b, _ = tile_palette[idx]
                                        rgba[dest : dest + 4] = bytes((r, g, b, alpha))
                    continue
                raw = data[data_offset : data_offset + size]
                if len(raw) < size:
                    raise ValueError(f"{self.name}: truncated CG pixel data in slot {slot}")
                data_offset += size
                for yy in range(px_h):
                    dy = base_y + yy
                    if dy < 0 or dy >= height:
                        continue
                    base_index = yy * px_w
                    for xx in range(px_w):
                        dx = base_x + xx
                        if dx < 0 or dx >= width:
                            continue
                        dest = (dy * width + dx) * 4
                        if mode == 0 or mode == 2:
                            idx = raw[base_index + xx]
                            if idx == 0:
                                continue
                            r, g, b, _ = palette[idx]
                            rgba[dest : dest + 4] = bytes((r, g, b, 255))
                        elif mode == 1:
                            source = (base_index + xx) * 4
                            b, g, r, a = raw[source : source + 4]
                            rgba[dest : dest + 4] = bytes((r, g, b, a))
                        elif mode == 3:
                            alpha = raw[base_index + xx]
                            rgba[dest : dest + 4] = bytes((color[0], color[1], color[2], alpha))
                        elif mode == 4 or mode == 5:
                            pixel_index = base_index + xx
                            idx = raw[pixel_index]
                            alpha = raw[pixel_count + pixel_index]
                            r, g, b, _ = palette[idx]
                            rgba[dest : dest + 4] = bytes((r, g, b, alpha))
            yield slot, name, width, height, bytes(rgba)


def convert_pal(path: Path) -> tuple[int, int, bytes]:
    data = path.read_bytes()
    if len(data) < 4:
        raise ValueError("truncated pal")
    count = struct.unpack_from("<I", data, 0)[0]
    if count <= 0 or count > 256 or 4 + count * 1024 > len(data):
        count = min(254, max(0, (len(data) - 4) // 1024))
    if count == 0:
        raise ValueError("invalid pal")
    rgba = bytearray(count * 256 * 4)
    for row in range(count):
        base = 4 + row * 1024
        for col in range(256):
            r, g, b, _ = data[base + col * 4 : base + col * 4 + 4]
            dest = (row * 256 + col) * 4
            rgba[dest : dest + 4] = bytes((r, g, b, 255))
    return 256, count, bytes(rgba)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", default=str(DEFAULT_RAW))
    parser.add_argument("--out", default=str(DEFAULT_OUT))
    parser.add_argument("--only", choices=["all", "dds", "bmp", "cg", "bgmake", "pal", "native"], default="all")
    args = parser.parse_args(argv)
    raw_root = Path(args.raw).resolve()
    out_root = Path(args.out).resolve()
    png_root = out_root / "png"
    index_rows: list[dict[str, object]] = []
    errors: list[dict[str, str]] = []
    counts: dict[str, int] = {}

    def add_index(category: str, archive: str, source: str, name: str, png_path: Path, width: int, height: int) -> None:
        index_rows.append(
            {
                "category": category,
                "archive": archive,
                "source": source,
                "name": name,
                "png": str(png_path.relative_to(out_root)),
                "width": width,
                "height": height,
            }
        )
        counts[category] = counts.get(category, 0) + 1

    def should(name: str) -> bool:
        return args.only == "all" or args.only == name

    if should("native"):
        for path in sorted(raw_root.rglob("*.png")):
            rel = path.relative_to(raw_root)
            archive = rel.parts[0]
            dest = png_root / "native" / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, dest)
            data = path.read_bytes()
            width, height = (struct.unpack_from(">II", data, 16) if len(data) >= 24 else (0, 0))
            add_index("native_png", archive, str(path.relative_to(raw_root)), path.name, dest, width, height)

    if should("dds"):
        for path in sorted(raw_root.rglob("*.dds")):
            try:
                width, height, rgba = decode_dds(path)
                rel = path.relative_to(raw_root)
                dest = png_root / "dds" / rel.with_suffix(".png")
                write_png(dest, width, height, rgba)
                add_index("dds", rel.parts[0], str(rel), path.stem, dest, width, height)
            except Exception as exc:
                errors.append({"path": str(path), "error": str(exc)})

    if should("bmp"):
        for path in sorted(raw_root.rglob("*.bmp")):
            try:
                width, height, rgba = decode_bmp(path)
                rel = path.relative_to(raw_root)
                dest = png_root / "bmp" / rel.with_suffix(".png")
                write_png(dest, width, height, rgba)
                add_index("bmp", rel.parts[0], str(rel), path.stem, dest, width, height)
            except Exception as exc:
                errors.append({"path": str(path), "error": str(exc)})

    if should("pal"):
        for path in sorted(raw_root.rglob("*.pal")):
            try:
                width, height, rgba = convert_pal(path)
                rel = path.relative_to(raw_root)
                dest = png_root / "palettes" / rel.with_suffix(".png")
                write_png(dest, width, height, rgba)
                add_index("palette", rel.parts[0], str(rel), path.stem, dest, width, height)
            except Exception as exc:
                errors.append({"path": str(path), "error": str(exc)})

    if should("cg"):
        for path in sorted(raw_root.rglob("*.cg")):
            try:
                reader = CgReader(path.read_bytes(), str(path))
                rel = path.relative_to(raw_root)
                for slot, name, width, height, rgba in reader.iter_sprites():
                    dest = png_root / "cg" / rel.parent / path.stem / f"{name}.png"
                    write_png(dest, width, height, rgba)
                    add_index("cg_sprite", rel.parts[0], str(rel), f"{path.stem}/{name}", dest, width, height)
            except Exception as exc:
                errors.append({"path": str(path), "error": str(exc)})

    if should("bgmake"):
        bg_reports = []
        for path in sorted(raw_root.rglob("*.dat")):
            data = path.read_bytes()
            if len(data) < 0x24 or data[:8] != b"bgmake\x00\x00":
                continue
            sec_off, sec_size, cg_off, cg_size = struct.unpack_from("<4I", data, 0x14)
            report = {
                "file": str(path.relative_to(raw_root)),
                "size": len(data),
                "secondary_offset": sec_off,
                "secondary_size": sec_size,
                "cg_offset": cg_off,
                "cg_size": cg_size,
                "strings": [],
            }
            try:
                if sec_size and sec_off + sec_size <= len(data):
                    secondary = data[sec_off : sec_off + sec_size]
                    report["strings"] = [
                        m.group().decode("ascii", errors="replace")
                        for m in re.finditer(rb"[\x20-\x7e]{4,}", secondary)
                    ][:500]
                if cg_size and cg_off + cg_size <= len(data):
                    cg = data[cg_off : cg_off + cg_size]
                    rel = path.relative_to(raw_root)
                    reader = CgReader(cg, f"{path}!cg")
                    for slot, name, width, height, rgba in reader.iter_sprites():
                        dest = png_root / "bg_cg" / rel.parent / path.stem / f"{name}.png"
                        write_png(dest, width, height, rgba)
                        add_index("bg_cg_sprite", rel.parts[0], f"{rel}!cg", f"{path.stem}/{name}", dest, width, height)
                bg_reports.append(report)
            except Exception as exc:
                errors.append({"path": str(path), "error": str(exc)})
        readable = out_root.parent / "readable" / "bgmake"
        readable.mkdir(parents=True, exist_ok=True)
        (readable / "bgmake_index.json").write_text(json.dumps(bg_reports, ensure_ascii=False, indent=2), encoding="utf-8")

    out_root.mkdir(parents=True, exist_ok=True)
    if args.only != "all" and (out_root / "image_index.csv").exists():
        selected_categories = {
            "native": {"native_png"},
            "dds": {"dds"},
            "bmp": {"bmp"},
            "pal": {"palette"},
            "cg": {"cg_sprite"},
            "bgmake": {"bg_cg_sprite"},
        }.get(args.only, set())
        with (out_root / "image_index.csv").open("r", encoding="utf-8", newline="") as handle:
            existing_rows = list(csv.DictReader(handle))
        category_order = {
            "native_png": 0,
            "dds": 1,
            "bmp": 2,
            "palette": 3,
            "cg_sprite": 4,
            "bg_cg_sprite": 5,
        }
        index_rows = [
            row for row in existing_rows if row.get("category") not in selected_categories
        ] + index_rows
        index_rows.sort(key=lambda row: category_order.get(str(row.get("category")), 99))
        counts = {}
        for row in index_rows:
            category = str(row.get("category"))
            counts[category] = counts.get(category, 0) + 1
    with (out_root / "image_index.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=["category", "archive", "source", "name", "png", "width", "height"])
        writer.writeheader()
        writer.writerows(index_rows)
    manifest = {
        "counts": counts,
        "total_images": len(index_rows),
        "errors": errors,
    }
    (out_root / "conversion_manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(manifest, ensure_ascii=False, indent=2))
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
