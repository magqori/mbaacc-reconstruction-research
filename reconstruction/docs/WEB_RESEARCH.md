# Web and Community Research

## Method and Limitation

Searches were run for Melty Blood Actress Again Current Code archive/format
documentation, community extraction tools, Ghidra annotation workflows, and
browser porting/testing practices. Direct page fetches from this workspace were
blocked by the Windows sandbox network policy (`raw.githubusercontent.com:443`
returned a socket access error), so findings below come from search-result
titles/snippets plus **independent local validation** against the shipped files,
the Ghidra export, zword decompilation, and Python reference outputs.

No claim in `FORMAT_SPECS.md` relies solely on a web snippet. Every numerical
format fact was checked against the local retail corpus.

A follow-up pass on 2026-12-17 covered hosting and offline delivery
(Cloudflare Workers/Static Assets, D1, KV, Google Drive, GitHub Releases,
Internet Archive, OPFS, Cache Storage, File System Access, ChromeOS storage,
and Chromebook graphics). Those findings use search-result snippets from
official documentation rather than full-page fetches. Hosting limits and terms
can change; recheck the linked pages before deployment.

## Queries Run

- Melty Blood Actress Again Current Code `.p` FilePac archive format extract
- MBAACC BMP Cutter3 `.cg`, Hantei6DataFile `.ha6`, PAniDataFile, bgmake `.dat`
- MBAACC modding tools and community GitHub repositories
- `mbaacc-formats-golang` FilePac implementation and `FilePacHeaderA`
- `FrameDisplay` MBAACC HA6/CG/PAL source
- Huan-meng `mbaacc-action-gifs` PTT2/PSTR/PEND notes
- MBAACC StageTools bgmake `.dat` and BgList.ini
- Web browser game TypeScript binary parser, DataView, deterministic tests
- OpenAI Codex Windows sandbox ACL/`WriteDenied` issues and zword Windows path rules
- `mbaacc-formats-golang` `filepac.go`, `FrameDisplay` `cg_view.cpp`, and
  `mbaacc-action-gifs` `mbaa_core.py` source-level follow-up queries
- `Hantei6DataFile` `PSTR`/`PEND`, `PAniDataFile` `PANM`, and `BMP Cutter3`
  frame-table/unit queries
- Phase 2 HA6/PAT grammar follow-ups: `Hantei6DataFile` parser `PSTR`/`PDS2`,
  `PAniDataFile` `PANM`/`PRST`, `FrameDisplay` HA6 source, `mbaacc-formats-golang`
  HA6/PAT parsing, community HA6 `AFST`/`ASST`/`ATST` opcode lists, and PAT
  `PRST`/`PRXY`/`PRZM`/`PRID` animation notes
- MDN HTTP Range requests and `CompressionStream('deflate')` zlib/PNG guidance
- PNG specification chunk ordering, critical chunk, PLTE, and IDAT rules
- DDS DXT1/DXT5 endpoint interpolation and alpha-index rounding references
- WHATWG Encoding Standard Shift_JIS/CP932 single-byte differences
- Node.js `stripTypeScriptTypes` erasable TypeScript syntax limitations
- Cloudflare Workers free-plan limits, static-asset file limits, dynamic Worker
  request billing, Static Assets Range behavior, `_headers` CORS/caching, and
  Service-Specific Terms for large non-HTML files
- Cloudflare D1 and KV free-plan storage/operation limits for binary delivery
- Google Drive browser downloads, OAuth/restricted scopes, 100 MB scanning
  limit, and temporary "too many users" download quota
- Browser offline storage: OPFS, Cache Storage, IndexedDB, `persist()`,
  `estimate()`, quota/eviction, File System Access, and Background Fetch
- ChromeOS/Chromebook storage management, temporary Downloads cleanup, WebGL2,
  WebGPU, and hardware acceleration diagnostics
- GitHub Releases file limits/CORS behavior and Internet Archive direct/range
  downloads

## Community Sources and What They Contributed

| Source | Search-result contribution | Local validation / decision |
|---|---|---|
| `Huan-meng/mbaacc-action-gifs` (`mbaa_core.py`, `DISASM_NOTES.md`) | HA6 parsing and CG tile rendering; PTT2 length prefix and reused image tiles; mnemonic notes for AF/EF/AS/AT tags (for example AFGP sprite, AFOF offset, AFAZ rotation, AFZM zoom) | Corrected name decoding and shared tiles; community mnemonic meanings remain Medium confidence, while strict sequential boundaries and operand widths come from local Ghidra disassembly and full-corpus validation |
| `jmgao/FrameDisplay` | GUI viewer/editor for MBAACC HA6, `.cg`, and `.pal`; source modules `main_window.cpp`, `frame_view.cpp`, `cg_view.cpp`, `palette.cpp` | Confirms CG/PAL/HA6 are intended to be combined; our separate decoders cover all three and pass real-file pixel tests |
| `mrsteyk/mbaacc-formats-golang` (`archives/filepac.go`) | FilePac `.p` archive support for MBAACC; reads container and writes payload bytes as-is; discussed CRC32 absence | Our FilePac parser matches all 9 archives; payload hashes prove the rolling XOR and plaintext tail behavior |
| `meltyblood-music` (`extract.py`) | Extracts BGM from MBAACC `.p` using `FilePacHeaderA` and the key-generation/decryption routine | Our cipher matches payload SHA-256 across 380 small-archive files and sampled large-archive entries, including >4096-byte tails |
| `Ash-1/mbaacc-cn` (`extractor.py`) | Extracts `0005.p` OGG BGM and `story/*.lst` lists | Our asset manifest classifies 3,100 OGG files and 305 LST files; all LST names match reference text |
| `LIONGAMEA/STF` | MBAACC `.p` archive utility with unpack/repack and fixture round-trip tests | Adopted the round-trip testing principle for a future writer; current read path verified against raw manifest hashes |
| `lioncash/mbaacc` | Scripts referencing `data/_csel/*.ha6` | Confirms HA6 is used by character-select scripts; our corpus contains these files and passes full HA6 comparison |
| `anotak/script_examples` | Community presentation/scripts on writing MBAACC tools | Reinforced keeping parsers and higher-level tooling separate; no format claims taken without local validation |
| `Bscotch/stitch` documentation | Game-data pipeline organization and CLI/help patterns | Informational only; our package stays dependency-free and browser-oriented |

## Browser and Testing Sources

| Source | Practice adopted |
|---|---|
| MDN Web Docs: `DataView`, `TextDecoder`, `CompressionStream`, `Blob` | Bounds-checked binary readers, legacy-encoding caution, async PNG compression in browsers |
| W3C PNG specification | Chunk type ASCII letters, unknown critical-chunk rejection, PLTE-before-IDAT, consecutive IDAT chunks, dimension limits |
| WHATWG Encoding Standard | Shift_JIS mapping details and why explicit CP932 overrides are required |
| Node.js `stripTypeScriptTypes` documentation | Erasable-syntax-only source and zero-dependency ESM build |
| Playwright test best practices | Deterministic tests, isolated fixtures, golden expectations, and fast unit tests separate from broader verification |
| Foundry testing guidance | Separate unit/edge-case tests from integration and full-corpus checks; add fuzzing later for hostile archive metadata |
| OpenAI Codex Windows sandbox issue reports (`openai/codex#48743`, `#49791`, `#46213`) | Explained why the sandbox account `me\codexsandboxoffline` could read workspace files but not open restricted parent paths or write zword's private store |
| zword documentation (`SECURITY.md`, `docs/install.md`, `docs/quickstart-agents.md`, `CHANGELOG.md`) | Confirmed zword opens and checks parent folders, private store/state ACLs, and excludes its state directory from MCP imports; led to the separate import root and loopback HTTP setup |

## Hosting and Offline Delivery Research (2026-12-17)

Search-result snippets from official docs and current 2026 support pages gave
these deployment facts:

| Area | Finding | Design impact |
|---|---|---|
| Workers Static Assets | Free plan: 20,000 files per Worker version and 25 MiB per file. Static asset requests are free/unlimited and do not consume the 100,000 dynamic requests/day limit unless routed through Worker code (`run_worker_first`). The 47,727 converted PNGs alone exceed the file limit, and the largest raw CG pack (66.5 MB) exceeds the per-file limit. | Serve app shell, manifests, and complete chunks as static assets; avoid dynamic Worker proxying and do not deploy the extracted tree directly. |
| Static Assets Range behavior | Requests with `Range` receive `200 OK` and the whole file; `Content-Range`/`Accept-Ranges` are not returned. Range support requires a Worker (`run_worker_first`) and buffers the file in Worker memory. | Do not use Range against static assets. Split data into complete 8 MiB chunks and fetch each chunk whole. |
| Static asset caching/headers | Default caching is `public, max-age=0, must-revalidate`; `_headers` can override headers, set CORS, and add immutable caching for versioned paths. `_headers` does not apply to Worker-generated responses. Workers Caching causes static assets to be billed like Worker requests. | Version chunks under `/releases/<bundleId>/` and set long-lived immutable caching; leave Workers Caching off. |
| Cloudflare terms | Service-Specific Terms reserve the right to limit/disable CDN use for video or disproportionate pictures, audio, or other large files without appropriate paid services. | Do not assume the free plan is an unlimited public 2 GB CDN; keep Workers load small/private or use an appropriate host. |
| D1 free limits | 5 GB total, 10 databases, 500 MB per database, 5 million rows read/day, 100,000 rows written/day, 2 MB maximum BLOB/row. | 2.096 GB requires at least 5 databases and many rows; every download burns row reads and Worker requests. Not a file store. |
| KV free limits | 1 GB storage, 25 MiB/value, 100,000 reads/day, 1,000 writes/day, 1 write/s per key. | The corpus exceeds 1 GB; 250 chunks per install would exhaust reads after 400 installs/day. Not viable. |
| Google Drive | Official browser download uses `webContentLink`/a link; API `files.get` with `alt=media` needs OAuth and partial download support; restricted scopes involve verification. There is a 100 MB scanning limit and public high-volume files can hit a temporary download cap (typically 24 h). | Use Drive as a manual download/import mirror, not an anonymous CORS fetch backend or Worker proxy target. |
| GitHub Releases / Internet Archive | GitHub release assets have a 2 GiB per-file cap and 1,000 assets/release; release-asset downloads have reported CORS gaps. Internet Archive supports direct/range downloads but CORS and throttling vary by item/node. | Treat both as manual mirrors; test CORS/Range in a real browser before enabling any automatic adapter. |
| OPFS / Cache Storage / IndexedDB | OPFS is designed for file-like persistent local storage; Cache Storage is for request/response pairs and not ideal for progress/resume/range of huge files; IndexedDB is appropriate for metadata. `persist()` is best-effort in Chromium and `estimate()` is not a reservation. | Store chunks in OPFS, app shell in Cache Storage, install state in IndexedDB; request persistence and handle quota errors. |
| Chromebook specifics | ChromeOS supports Chromium OPFS, Service Workers, File System Access, WebGL2, and Web Audio; WebGPU is hardware/Vulkan dependent. Downloads is a temporary folder and ChromeOS may automatically delete downloaded files, browsing data, cache, or inactive accounts under low disk space. | Target WebGL2/Canvas 2D first; surface storage estimates and persistence status; provide optional folder export/import; test offline on the actual Chromebook. |

## Key Technical Findings vs. Assumptions

1. **FilePac is not just XOR with a fixed key.** The game uses four rolling key
   bytes seeded from the header and stepped per byte, with a per-entry step
   derived from the size/span low byte. Confirmed in `FUN_004db5e0` and against
   every extracted file.
2. **Only the prefix of each payload is encrypted.** The first `block_size`
   bytes are encrypted; the remainder is plaintext. Confirmed by comparing
   extracted files larger than 4,096 bytes.
3. **CP932 is not identical to every platform's `shift_jis` decoder.** Node's
   WHATWG decoder differs on eight single-byte cases; explicit overrides are now
   part of `encoding.ts` and covered by tests.
4. **CG mode 5 does not occur in retail.** The scanner recognizes modes 0-5, but
   all 72 `.cg` files use modes 0-4 only. Decompilation shows mode 5 uses the
   same planar conversion as mode 4 with the global palette; the decoder
   supports it with synthetic tests, but it remains retail-unvalidated.
5. **bgmake contains embedded BMP Cutter3 data.** All 56 `.dat` files have
   consistent section pointers, embedded CG regions, and a 16 KiB trailer; the
   control-block field meanings are still only Medium confidence.
6. **Cutter3 mode 1 is BGRA, not RGBA.** `FUN_00402eb0` copies raw 32-bit pixels
   to a D3D `A8R8G8B8` surface (`FUN_004bf9f0` maps that format to 32 bpp), whose
   little-endian memory order is B,G,R,A. The decoder swaps to straight RGBA.
7. **Cutter3 modes 4 and 5 are planar.** `FUN_00403570` reads a `w*h` palette
   index plane followed by a `w*h` alpha plane; mode 5 uses the global palette.
8. **HA6 tags must be parsed sequentially, not scanned as text.** All 309 files
   contain exactly 1,000 `PSTR` records through `_END`; an earlier heuristic scan
   falsely reported 166 extra override records in 61 files because tag-like text
   occurs inside `PTT2` operands. The strict engine parser treats those bytes as
   operand data and resolves real duplicate ids by file order.
9. **Community opcode lists are incomplete for the engine parser.** Web results
   describe common AF/EF/AS/AT mnemonics and PAT PRST fields, but the local
   parser functions contain 161 four-character opcodes/tags including 28
   unobserved branches (`PTIT`, `PDST`, `PRPA`, and AF/AS/AT variants). Parser
   behavior and widths therefore come from local decompilation and are verified
   against every retail instruction rather than inferred from mnemonic lists.
10. **PNG structural validation needs more than CRCs.** Chunk type letters,
   unknown critical chunks, PLTE rules, and consecutive IDAT chunks are part of
   the container contract.
11. **Workers Static Assets ignore Range requests.** A range request returns
    the complete file with `200 OK`; a production downloader must use complete
    chunks (or a dynamic Worker with all its request/memory costs) rather than
    assuming HTTP Range works on static assets.
12. **D1 and KV cannot substitute for object storage.** The 2.096 GB corpus
    exceeds KV's 1 GB free storage and would require at least five D1 databases;
    per-install chunk reads would consume row/read quotas. Versioned static
    files are simpler and free for direct requests.
13. **Google Drive is not an automatic browser CDN.** Public Drive links need
    interactive confirmation for large/unscannable files, can hit temporary
    download caps, and require OAuth for the API; `webContentLink` is the
    supported browser download path.
14. **Large browser installs belong in OPFS.** Cache Storage is convenient for
    the app shell but lacks install progress and resume semantics; IndexedDB
    should hold metadata only. Chromium persistence is best-effort, and
    ChromeOS may clean temporary Downloads files when storage is low.
15. **Free-plan static hosting is not an unlimited bulk CDN.** Cloudflare's
    terms cover disproportionate large-file delivery; legal rights to
    redistribute copyrighted game assets are a separate constraint.

## Rejected Shortcuts

- Relying only on a web-described format without matching all extracted files.
- Using `TextDecoder('ascii')` or raw `TextDecoder('shift_jis')` for legacy
  game labels.
- Loading multi-hundred-megabyte `.p` archives completely into browser memory.
- Inferring gameplay semantics from tag names before mapping the engine's
  instruction execution.
- Treating Ghidra C output as buildable source code.
- Trusting a single Python/TypeScript pixel-layout assumption without checking
  the engine conversion functions.
- Stopping HA6 parsing at the declared count or splitting on `PEND` text inside
  operand bytes.
- Validating only PNG CRCs while ignoring chunk ordering or critical chunks.
- Sending `Range` requests to Workers Static Assets or proxying multi-gigabyte
  chunks through a dynamic Worker.
- Storing the full corpus or release chunks in D1, KV, or Cache Storage.
- Treating Google Drive `uc?export=download`/`confirm=t` links, public CORS
  proxies, or OAuth Drive downloads as a stable anonymous installer backend.
- Assuming `navigator.storage.persist()` is granted or that Chromebook
  Downloads storage is permanent.

## Full Analysis Pass Note (2026-12-18)

The function atlas, positions index, UI marker index, voice/audio index, and
initial MCP cross-check capture were built primarily from local files, the
extracted manifests, `MBAA.exe` PE metadata, and captured live GhidraMCP and
zword MCP responses under `catalog/evidence/`.

## Ghidra Flow-Repair Cross-Check (2026-12-18)

Follow-up web searches checked the Ghidra API and issue tracker for the
non-returning-call corruption observed during the catalog audit:

- `Ghidra RefType CALL_TERMINATOR FlowOverride CALL_RETURN documentation`
- `Ghidra "Subroutine does not return" false positive FixupNoReturnScript non-returning analyzer`

The official `RefType` documentation defines `CALL_TERMINATOR` as an
unconditional call followed by a terminal without fall-through. The
`FlowOverride` documentation defines `CALL_RETURN` as converting the primary
branch/call/return into a call followed by a return; for a tail-call `JMP`, it
removes fall-through and makes the destination a call target. The decompiler
help explicitly states that a function's `No Return` property controls caller
control flow.

Ghidra issues #889 and #1981 document the failure mode seen locally: the
non-returning-function analyzer is heuristic, can falsely mark a returning
function as non-returning, and applies flow overrides at every call site; the
issues note that unsetting `No Return` alone does not repair existing call-site
overrides. A fresh import/analysis with the analyzer disabled or threshold
raised, followed by flow repair and disassembly, is the documented recovery
path.

This matches the local evidence and `tools/ghidra_scripts/RepairFlow.java`:
the live project marked `_free` and `__fload_withFB` non-returning, producing
`CALL_TERMINATOR` calls and truncated decompilations. The clean-copy repair
cleared those no-return flags, reset bad call flow overrides, disassembled
return paths, repaired function bodies, marked internal tail-call jumps with
`CALL_RETURN`, and restored `004db690`. The remaining catalog and semantic
claims are locally validated against the repaired export and evidence files;
no claim relies on a search snippet alone.
