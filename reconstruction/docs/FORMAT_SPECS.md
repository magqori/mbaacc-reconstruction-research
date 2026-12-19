# MBAACC Recovered Format Specifications

All multi-byte integers are little-endian unless stated otherwise. Confidence
labels follow `CONFIDENCE.md`. Sizes are in bytes.

## 1. FilePac Archive (`.p`) - Verified

### 1.1 Header

FilePac starts with a 52-byte (`0x34`) header:

| Offset | Size | Field | Retail value / meaning |
|---:|---:|---|---|
| `0x00` | 16 | `magic` | `FilePacHeaderA\0\0` |
| `0x10` | 4 | `version` | `1` |
| `0x14` | 4 | `key_seed` | 32-bit rolling XOR seed (timestamp-like) |
| `0x18` | 4 | `header_size` | Header + directory/file tables byte length |
| `0x1c` | 4 | `payload_size` | Payload byte length after header |
| `0x20` | 4 | `directory_count` | Number of directory records |
| `0x24` | 4 | `file_count` | Number of file records |
| `0x28` | 4 | `header_flags` | `1` in all retail archives; enables encrypted payload prefix |
| `0x2c` | 4 | `payload_step` | `3` in all retail archives |
| `0x30` | 4 | `block_size` | `4096` in all retail archives |

Retail archive summary:

| Archive | Files | Directories | Header size | Payload size |
|---|---:|---:|---:|---:|
| `0000.p` | 70 | 1 | 3,400 | 495,752,148 |
| `0001.p` | 75 | 1 | 3,620 | 98,497,090 |
| `0002.p` | 1,530 | 3 | 68,176 | 943,715,744 |
| `0003.p` | 2,102 | 64 | 109,692 | 145,431,249 |
| `0004.p` | 6 | 1 | 584 | 4,712,528 |
| `0005.p` | 6,721 | 5 | 297,116 | 341,553,158 |
| `0006.p` | 10 | 1 | 760 | 44,306 |
| `0007.p` | 542 | 5 | 25,240 | 63,899,921 |
| `0008.p` | 364 | 12 | 19,284 | 2,993,656 |

### 1.2 Directory and File Tables

The directory table follows immediately after the header. Each record is
`0x10c` bytes:

| Offset | Size | Field |
|---:|---:|---|
| `+0x00` | 4 | `payload_offset` relative to `header_size` |
| `+0x04` | 4 | `first_file_index` |
| `+0x08` | 4 | `payload_span` |
| `+0x0c` | 256 | encrypted CP932 directory name, NUL-padded |

The file table follows the directory table. Each record is `0x2c` bytes:

| Offset | Size | Field |
|---:|---:|---|
| `+0x00` | 4 | `payload_offset` relative to `header_size` |
| `+0x04` | 4 | `directory_index` |
| `+0x08` | 4 | `size` |
| `+0x0c` | 32 | encrypted CP932 file name, NUL-padded |

Name decryption uses the per-entry step:

- Directory step: `(payload_span & 0xff) || 1`
- File step: `(size & 0xff) || 1`

### 1.3 Rolling XOR Cipher

The cipher state is four key bytes initialized from `key_seed` in little-endian
order. For normalized step `s` (0 becomes 1):

```text
cycle  = 256 / gcd(s, 256)
period = 4 * cycle
key[i] = (seed[i & 3] + (i >> 2) * s) & 0xff
plain[i] = cipher[i] ^ key[i % period]
```

For payloads, the stream resets to phase 0 at each entry, and only the first
`min(size, block_size)` bytes are encrypted when `header_flags != 0`. The rest of
the entry is stored plaintext. Evidence: `FUN_004db5e0` (cipher core),
`FUN_004db530` (table strings), `FUN_004dbdf0` (payload blocks),
`FUN_004dc050` (full parser).

### 1.4 Paths and Load Order

Paths are normalized by replacing `\` with `/`, trimming components, dropping
empty parts and `.`/`..`, replacing `< > : " | ? *` and control characters with
`_`, and stripping trailing spaces/dots. Duplicate case-insensitive paths get a
`__dupN` suffix before the extension in the extractor output (`__dup2` for the
second occurrence, `__dup3` for the third, matching the extractor).

Game archive precedence (Medium confidence, from format analysis and community
FilePac tooling): `0008, 0003, 0005, 0002, 0007, 0000, 0004, 0006, 0001`.

## 2. DDS Textures - High

- 128-byte header, magic `DDS ` (`0x20534444`), header size 124, height at
  `+0x0c`, width at `+0x10`.
- Pixel format at `+0x4c`: size, flags, fourCC at `+0x54`, bit count at `+0x58`,
  R/G/B/A masks at `+0x5c..+0x68`.
- Uncompressed path requires 32 bpp. Standard masks
  `0xff0000/0xff00/0xff/0xff000000` mean BGRA byte order. Other masks are scaled
  by shifting the masked field down to bit 0 and scaling to `0..255`.
- Compressed paths: DXT1 (8-byte blocks), DXT2/3/4/5 (16-byte blocks). Blocks
  decode RGB565 endpoints and 2-bit color indices; DXT2/3 use 16 4-bit alpha
  values multiplied by 17; DXT4/5 use endpoint alpha interpolation with 3-bit
  indices stored in 48 bits. DXT2 is treated as DXT3 without un-premultiplying,
  matching the reference converter.
- Retail variants: DXT5 (328), BGRA32 (305), DXT4 (277), DXT2 (241), DXT3 (10),
  DXT1 (6).

## 3. BMP Images - Verified

- Standard `BM` file header; DIB size at `+0x0e`, width/height at `+0x12/+0x16`,
  planes at `+0x1a`, bpp at `+0x1c`, compression at `+0x1e`, pixel offset at
  `+0x0a`.
- Supports uncompressed 8, 24, and 32 bpp, bottom-up and top-down, 4-byte row
  alignment, 8-bit palettes, and the 12-byte BITMAPCOREHEADER with 3-byte
  palette entries.
- If all 32-bit alpha values are zero, alpha is repaired to 255 for the whole
  image (matching the game's textures and reference converter).
- Retail variants: 32 bpp (152), 8 bpp (20), 24 bpp (14).

## 4. PAL Palette Files - Verified

- First `u32` is a row count. If invalid or oversized, fallback is
  `min(254, (file_size - 4) / 1024)`.
- Each row contains 256 RGBA entries (1024 bytes). The fourth byte is ignored
  for the swatch output, which is RGBA with alpha 255.
- All 80 retail `.pal` files declare 64 rows and are 65,540 bytes; output is a
  256x64 swatch image.

## 5. BMP Cutter3 Sprite Packs (`.cg` and bgmake-embedded) - Medium

Minimum file size is `0x4f30`; magic begins `BMP Cutter3`.

| Offset | Meaning |
|---:|---|
| `0x14` | 256-color global RGBA palette (1024 bytes) |
| `0x2024` | `unit`, minimum scale unit (fallback 16 if zero) |
| `0x2044` | 3,000 signed `i32` slot record offsets; `-1` unused |
| `0x4f24` | `u32` frame-table offset |

Record header (`0x48` bytes):

| Offset | Size | Field |
|---:|---:|---|
| `+0x00` | 32 | source BMP name, NUL-terminated ASCII |
| `+0x20` | 4 | mode (`0xffffffff` placeholder; 0-5 recognized) |
| `+0x30` | 16 | bounding box `left, top, right, bottom` (`i32`) |
| `+0x40` | 4 | frame index |
| `+0x44` | 2 | frame count |

Frame records (`0x18` bytes): `x, y, w, h, packed, extra` (`i32` each). The
reuse flag is `(extra >> 16) & 0xff`; `packed` holds `source_x` in its low 16
bits and `source_y` in its high 16 bits, while `extra` low 16 bits hold
`source_image`. Flagged frames refer to tiles in the source-image plane rather
than containing new pixel bytes. If `h >= w`, scale is `h / unit`
(`pixel = unit x scale*unit` when positive); else scale is `-(w / unit)` and
pixel size is `(-scale)*unit x unit`.

Mode layouts after the record header:

| Mode | Pixel format |
|---:|---|
| 0 | 8-bit index into global palette; index 0 transparent |
| 1 | 32-bit D3D A8R8G8B8/BGRA pixels; decoded to RGBA |
| 2 | 1024-byte local palette + 8-bit indices; index 0 transparent |
| 3 | 4-byte color (RGB used) + 8-bit alpha mask |
| 4 | 1024-byte local palette + two planar `w*h` byte planes (indices, then alpha) |
| 5 | global palette + the same two planar byte planes as mode 4 |

Retail corpus: 72 packs, 44,606 sprites. Sprite counts by mode: mode 0 (29,647),
mode 1 (7,411), mode 2 (3,833), mode 4 (2,346), mode 3 (1,369). Mode 5 is
recognized by the scanner and shares the mode 4 planar conversion path using the
global palette, but has zero retail occurrences.
Frame no-pixel flag counts: 387,539 false, 93,088 true.

## 6. bgmake Background `.dat` - High

- Magic `bgmake\0\0`; minimum size `0x24`.
- `+0x14`: secondary metadata offset; `+0x18`: secondary size.
- `+0x1c`: embedded BMP Cutter3 offset; `+0x20`: embedded size.
- All 56 retail `.dat` files are bgmake files and carry a 16,384-byte trailer
  after the embedded CG region. Secondary metadata strings are printable ASCII
  runs of at least 4 bytes.
- Embedded CG bytes decode with the standard BMP Cutter3 reader.
- Section boundaries are verified; the field-level meaning of the control block
  before the secondary section remains Medium confidence.

## 7. Hantei6DataFile (`.ha6`) - High (Structural)

The HA6 grammar below is recovered from `FUN_0040abd0` (loader/header/record
loop), `FUN_0040a720` (PSTR parser), `FUN_004096f0` (state block parser), and
the block parsers `FUN_00408420` (IF), `FUN_00408570` (EF), `FUN_004086d0` (HR
payload), `FUN_004087a0` (AT), `FUN_00408ba0` (AS), and `FUN_00409130` (AF).
All operand widths below are verified against that decompilation and the full
retail corpus.

### 7.1 Header and Record Framing

- `0x00..0x20`: `Hantei6DataFile` padded with NUL bytes.
- `0x20`: `_STR` (4 bytes).
- `0x24`: `u32 declaredCount` (1,000 in every retail file).
- `0x28`: sequential `PSTR` records, then `_END`, with no trailing bytes.
- Each `PSTR` record is `PSTR`, `u32 id`, PSTR-level tags until `PEND`, then
  the next record or `_END`. Parsing is strictly sequential: operand bytes are
  never searched for four-character tags. In particular, a `PTT2` operand can
  contain the bytes `PENDPSTR`, which an earlier substring scanner incorrectly
  treated as an extra record. Every retail file contains exactly 1,000 records
  for ids `0..999`; there are no false 166 extra overrides.

### 7.2 PSTR-Level Tags

| Tag | Operand layout | Retail count | Observed |
|---|---|---:|---|
| `PTT2` | `u32 length`, then `length` CP932 name bytes | 24,508 | yes |
| `PTCN` | `u32 length`, then `length` raw/text bytes | 3,863 | yes |
| `PTIT` | 32 raw bytes | 0 | no |
| `PFLG` | `u32` | 8,668 | yes |
| `PLVL` | `u32` | 10,004 | yes |
| `PSTS` | `u32` | 12,437 | yes |
| `PDS2` | `u32 bodyLength` (`<= 32`), then body bytes and `field[0]` state blocks | 25,667 | yes |
| `PDST` | `u32 count`, then `count` state blocks | 0 | no |
| `PEND` | no operand | 309,000 | yes |

`PDS2` body bytes are zero-padded to 32 bytes in the engine stack buffer and
read as eight little-endian `u32` fields. `field[0]` is the number of immediate
state blocks; all eight raw words are preserved in the IR. Retail body lengths
are 32 (17,667 records) and 24 (8,000 records); `field[5]` is zero in all
retail records. Remaining field meanings need runtime validation.

### 7.3 State Blocks

Each state block starts with `FSTR` and ends with `FEND`. The state tag table is:

| Tag | Operand layout | Observed |
|---|---|---|
| `FSTR` | no operand; block lead with children through `FEND` | yes |
| `FEND` | no operand; block terminator | yes |
| `FSNI`, `FSNE`, `FSNH`, `FSNA` | `u32` | yes |
| `HRNM`, `HRAT` | `u32 index` + four `u32` values (20 bytes) | yes |
| `HRNS`, `HRAS` | `u32 index` + `u32 sourceIndex` (8 bytes) | yes |
| `ASSM` | `u32` | yes |
| `EFST` | `u32 index`, then EF block through `EFED` | yes |
| `IFST` | `u32 index`, then IF block through `IFED` | yes |
| `AFST` | no operand, inline AF block through `AFED` | yes |
| `ASST` | no operand, inline AS block through `ASED` | yes |
| `ATST` | no operand, inline AT block through `ATED` | yes |

EF blocks: `EFTP` (`u32`), `EFNO` (`u32`), `EFPR` (`u32 count` + `count * u32`),
`EFED` (end). IF blocks: `IFTP` (`u32`), `IFPR` (`u32 count` + `count * u32`),
`IFED` (end). All EF and IF tags occur in retail.

AF block opcodes (39): no operand `AFF1`, `AFF2`, `AFD1`-`AFD9`, `AFY1`,
`AFY2`, `AFY3`, `AFY7`, `AFY8`, `AFY9`, `AFYX`, `AFED` (all observed); 4 bytes
`AFJC`, `AFFE`, `AFDL`, `AFHK`, `AFFL`, `AFRT`, `AFPR`, `AFJP`, `AFLP`, `AFCT`,
`AFAX`, `AFAY`, `AFAZ`, and unobserved `AFAN`; 8 bytes `AFOF`, `AFAL`, `AFGP`,
`AFZM`, and unobserved `AFTN`; 12 bytes `AFRG`. Two engine AF tags are
unobserved: `AFAN`, `AFTN`.

AS block opcodes (25): no operand `ASS1`, `ASS2`, `ASVX`, `ASED` (observed); 4
bytes `ASF0`, `ASF1`, `ASAA`, `ASCN`, `ASCS`, `ASYS`, `ASMV`, `ASCT`, `ASMX`
(observed) plus unobserved `ASF2`, `ASF3`, `ASSS`, `ASKV`, `ASDF`; 8 bytes
`ASVA`, `ASVC`, `ASCL`, `ASSE` (all unobserved); 20 bytes `ASV0` (observed),
`ASV1` (unobserved); 28 bytes `AST0` (observed). Ten AS tags are unobserved.

AT block opcodes (30): no operand `ATED` (observed) and `ATS1`-`ATS6`
(unobserved); 4 bytes `ATF1`, `ATGD`, `ATNG`, `ATBT`, `ATSP`, `ATKK`, `ATGN`,
`ATSN`, `ATHS`, `ATHT`, `ATSU`, `ATUH` (observed) plus unobserved `ATF2`,
`ATCA`, `ATBG`, `ATGS`, `ATAT`, `ATKZ`; 8 bytes `ATHE`, `ATVV` (observed) and
`ATGE` (unobserved); `ATHV`/`ATGV` (`u32 count` + `count * u32`, both observed).
Thirteen AT tags are unobserved.

Corpus totals: 309 files, 309,000 `PSTR` records, 35,251 nonempty records, and
241,329 state blocks. Every state has exactly one `AFST` and exactly one of
`ASST` or `ASSM`; `ATST` occurs exactly when `FSNA` is nonzero (17,261 each).
The strict parser validates all 309 files with zero operand-width or structural
issues.

## 8. PAniDataFile (`.pat`) - High (Structural)

Recovered from `FUN_00404a40` (loader/top-level loop), `FUN_00404940`
(open/header check), `FUN_00403de0` (`P_ST`/`PRST`), `FUN_00404220` (`PPST`),
`FUN_00404580` (`PGST`), and `FUN_00403a70` / `FUN_00403ce0` (`PGTX` payload).

### 8.1 Header and Top-Level Records

- `0x00..0x20`: `PAniDataFile` padded with NUL bytes.
- `0x20`: `_STR`.
- Top-level records follow until `_END`, with no trailing bytes. Each record is
  a four-character kind, a `u32 index`, children until the matching terminator,
  then the next record or `_END`.

| Record | `u32 index` | Children/terminator | Retail count |
|---|---|---:|---:|
| `P_ST` | pattern index | `PANM`/`PRST` fields through `P_ED` | 19,654 |
| `PPST` | sprite/parameter index | fields through `PPED` | 324 |
| `PGST` | graphic index | fields through `PGED` | 39 |

All IR and readable offsets are absolute file offsets to the four-character
tag; the operand begins at `offset + 4`.

### 8.2 `P_ST`, `PANM`, and `PRST`

- `PANM`: 32 fixed bytes, NUL-padded CP932 pattern name.
- `PRST`: `u32 subId`, then PRST field tags until `PRED`.
- `P_ED`: no operand.

| PRST tag | Operand layout | Observed |
|---|---|---|
| `PRXY` | 8 bytes: two little-endian signed `i32` values | yes |
| `PRZM` | 8 bytes: two little-endian `f32` values | yes |
| `PRAL`, `PRFL`, `PRRV` | 1 byte each | yes |
| `PRPA` | `u32` | no |
| `PRID`, `PRCL`, `PRPR`, `PRSP` | `u32` each | yes |
| `PRAN` | `f32` | yes |
| `PRED` | no operand; PRST terminator | yes |

### 8.3 `PPST` and `PGST`

`PPST` children: `PPNM` (32-byte CP932 name), `PPCC`/`PPSS`/`PPJP` (8 bytes
each), `PPUV` (16 bytes), `PPTP`/`PPTX` (`u32` each), `PPED` (end). All eight
tags occur in retail.

`PGST` children: `PGNM` (32-byte name), `PGTP` (`u32`), `PGTX` (`u32 width`,
`u32 height`, `u32 bpp`, then `(bpp >> 3) * width * height` raw payload bytes),
and `PGED` (end). All four tags occur in retail; all 39 `PGTX` images are 32 bpp
(33 at 512x512, 6 at 256x256).

Corpus totals: 19 files, 20,017 top-level records, 19,654 `PANM` patterns
(16,851 nonempty names, 1,832 unique names), 15,832 `PRST` sub-records, 324
`PPST` records, and 39 `PGST` records. The strict parser validates all 19 files
with zero operand-width or structural issues. Animation timing and the meaning
of individual PRST fields remain Medium confidence until runtime validation.

## 9. Name Lists (`.lst`) - Verified

- `u32 count`, followed by `count` 32-byte NUL-terminated CP932 names, clamped to
  the available records. All 305 retail files match readable output exactly.

## 10. CP932 Encoding - Verified

Python `cp932` and WHATWG `shift_jis` agree on all 9,800 valid one- and
two-byte sequences tested except eight single-byte cases. `encoding.ts` handles
those explicitly:

| Byte | CP932 result |
|---:|---|
| `0x1a`, `0x1c`, `0x7f` | same ASCII control (Node TextDecoder permutes them) |
| `0x80` | U+0080 |
| `0xa0` | U+F8F0 |
| `0xfd`, `0xfe`, `0xff` | U+F8F1, U+F8F2, U+F8F3 |

## 11. PNG Validation and Encoding - High

- `validatePng` checks signature, chunk type bytes, unknown critical chunks,
  IHDR, PLTE/IDAT ordering, consecutive IDAT chunks, every chunk CRC, IDAT
  presence, IEND, and dimension limits, returning width, height, bit depth,
  color type, interlace, and chunk counts.
- `validatePngData` additionally decompresses IDAT through a supplied callback
  and checks the expected scanline lengths and filter bytes.
- `encodePngRgba` builds filter-0 scanlines and accepts a synchronous compressor
  for Node/exports; `encodePngRgbaAsync` uses browser `CompressionStream`.
- All 47,727 extracted PNGs validate with zero failures.

## 12. Audio Assets

- 3,695 WAV and 3,100 OGG files are stored raw in `extracted/raw/` and do not
  need decryption after extraction. `asset_manifest.json` records RIFF/WAVE
  headers, durations for WAV, and OggS/Vorbis identification metadata where
  available.
