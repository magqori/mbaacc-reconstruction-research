# MCP Evidence: GhidraMCP and zword

> **Public snapshot note:** Raw capture JSON files, decompilation excerpts, and
> local workspace paths recorded during collection are omitted from this
> repository. The collector and analysis tools are included so equivalent
> evidence can be regenerated locally.

Independent tooling evidence collected from the live Ghidra project and the loopback zword HTTP MCP server for `MBAA.exe` (SHA-256 `6d1415ca9573100e86a779ac2f81e9bedd322664e3daeae0229a67d13720310a`).

## Capture Surface

| Source | Endpoint / Tool | Evidence retained |
|---|---|---|
| GhidraMCP | `http://127.0.0.1:8080/` (`program_info`, `functions`, `imports`, `segments`, `strings`, `function`, `function_calls`, `decompile_function`) | Program metadata, full 5,447-address function listing, 247 imports, segment map, 18 string-filter queries, and 21 function/caller/decompilation cross-checks |
| zword MCP | `http://127.0.0.1:8765/mcp` (`inspect_artifact`, `read_pe_imports`, `read_pe_exports`, `function_coverage`, `search_strings`, `decompile`, `callers`, `callees`) | PE header/sections/debug record, all import descriptors, function-index status, string searches, 12 assume-entry decompilations, and 4 caller/callee checks |

## Program Convergence

- Ghidra program: `MBAA.exe`, `x86`. Live function count: **5,447**; imports: **247**; segments: **7**.
- zword binary ID: `6d1415ca9573100e86a779ac2f81e9bedd322664e3daeae0229a67d13720310a`; PE inspection status: **complete**; import descriptors: **247** across `DINPUT8.dll, DSOUND.dll, GDI32.dll, KERNEL32.dll, OLEAUT32.dll, SHELL32.dll, SHLWAPI.dll, USER32.dll, WINMM.dll, WS2_32.dll, d3d9.dll, d3dx9_36.dll, ole32.dll`.
- Both tools resolve the PE32 i386 image base `0x400000`, entry `0x4e3d7e`, CodeView PDB `MBAA.pdb` (GUID `E22C5BA3-3DAB-4419-B9AE-2AC344BAEFF4`, age 2; PDB not found locally), and the 5-section layout `.text`, `.rdata`, `.data`, `.rsrc`, `.new00`.

## zword Function Index Coverage

- Coverage status: **partial**; index status: **partial**; discovery status: **partial**; completeness: **incomplete**.
- Indexed function candidates: **2,232**; named functions: **25**; names: **272**; unexplored executable bytes: **553,710**.
- Attributed file-backed executable bytes: **1,151,375** of **1,151,375** (100.0% of file-backed executable mappings); inferred-only bytes: **1,151,375**.
- Completeness reasons: control flow has unresolved successors; indirect calls have unresolved targets; no decoded control flow, symbol or table reaches them: padding, inline data, or code reached only indirectly; functions there are not indexed (553,710 bytes).
- zword note: Attributed bytes measure indexed extents. Inferred extents may include padding or data. An absence claim requires separate instruction and reference evidence.

## Catalog vs Live Ghidra Reconciliation

- Exported function catalog: **5,448** functions.
- Live Ghidra function listing: **5,447** functions.
- Catalog-only address: `004db690`.
- Ghidra-only addresses: `none`.
- `0x004db690` is a real 83-byte function (`0x4db690-0x4db6e2`, called by `004dc050`) that was restored as `FUN_004db690` in the repaired catalog export. The live project enumerates 5,447, leaving a 0x66-byte gap between `FUN_004db640` (ends `0x4db689`) and `FUN_004db6f0`; raw instruction decoding confirms the function.

## Live Ghidra Regression and Catalog Repair

- Key functions where the live Ghidra decompilation is truncated or contains a false `_free` no-return warning: `0042ffa0, 004496c0, 004a4070, 004b9680, 004c6de0, 004dc050, 004ddc40`.
- Cause: the live project marks `_free`/`__fload_withFB` as non-returning, so calls become `CALL_TERMINATOR` and the return paths are not disassembled; the earlier repair script also set fallthroughs from `insn.getNext()` while those return paths were still undefined, jumping into the next function.
- Catalog repair: clean analysis copy plus `RepairFlow.java` (clear false no-return flags, repair call fallthroughs, disassemble return paths, fix up 961 bodies, mark tail-call jumps as `CALL_RETURN`). Result: **5,448** functions, **12,227** direct/thunk edges, **19,730** call expressions, **8** self-recursive functions, **55** thunk stubs.

## Cross-Check Highlights

| Function | Role | Ghidra live | zword |
|---|---|---|---|
| `00415450` | 2D rectangle draw-command emitter | 1584 chars / 63 lines | 2353 chars / partial |
| `0041c330` | SeList battle voice loader | 3092 chars / 111 lines | 2371 chars / partial |
| `0042ffa0` | Option menu construction | 45951 chars / 1321 lines (false _free no-return) | 2362 chars / partial |
| `004496c0` | _Type.txt moon/style configuration parser | 19365 chars / 744 lines (false _free no-return) | 2310 chars / partial |
| `00461150` | HA6 state duration/transition engine | 1956 chars / 61 lines | 1954 chars / partial |
| `00470fc0` | Hit resolution pipeline | 29249 chars / 908 lines | 2379 chars / partial |
| `004c48f0` | Story command interpreter | 36440 chars / 1018 lines | 2359 chars / partial |
| `004db5e0` | FilePac rolling XOR core | 855 chars / 33 lines | 809 chars / complete |
| `004dc050` | FilePac archive parser | 1275 chars / 45 lines (false _free no-return) | 2399 chars / partial |
| `004dd5d0` | BGM registry parser | 2424 chars / 93 lines | 2333 chars / partial |
| `004e0177` | CRT operator-new-style allocation wrapper | 772 chars / 28 lines | 1617 chars / partial |
| `004e3d7e` | PE entry point | 96 chars / 9 lines | 2376 chars / partial |

## String-Anchor Corroboration

The same path and UI tokens were queried in both tools. Selected counts (Ghidra defined strings vs zword string-index matches):

| Query | Ghidra total | zword total |
|---|---:|---:|
| `OptionInfo.ini` | 1 | 1 |
| `GameMenuInfo.ini` | 1 | 1 |
| `c_sel_AA` | 4 | 3 |
| `BgSelect` | 4 | 4 |
| `RoundCall_AA` | 5 | 5 |
| `SeList` | 2 | 2 |
| `bgm.txt` | 1 | 1 |
| `story/battle` | 0 | 0 |
| `story\battle` | 1 | 1 |
| `_KeyConfig.ini` | 1 | 1 |
| `_Type.txt` | 1 | 1 |
| `vector.txt` | 2 | 2 |
| `Shader` | 18 | 20 |
| `NetConnect.dat` | 1 | 1 |
| `challenger_AA` | 6 | 6 |
| `ranking_AA` | 3 | 3 |
| `win_aa` | 0 | 1 |
| `gauge_AA` | 2 | 0 |

## Artifacts

- `reconstruction/catalog/evidence/ghidra_crosschecks.json` - full GhidraMCP evidence capture.
- `reconstruction/catalog/evidence/zword_crosschecks.json` - full zword MCP evidence capture.
- `reconstruction/catalog/evidence/mcp_evidence_summary.json` - condensed comparison and reconciliation.
- `reconstruction/catalog/evidence/ghidra_function_layout.tsv`, `ghidra_direct_calls.tsv`, `ghidra_thunk_instructions.tsv` - authoritative repaired-project layout, call graph, and thunk bytes.
- `tools/ghidra_scripts/RepairFlow.java`, `DumpLayout.java`, `ExportCalls.java` - reproducible repair and export scripts.
- `tools/collect_mcp_evidence.py` - reproducible collector for both live endpoints.

Note: zword's prebuilt function index is partial; the collector records that status and uses `assume_entry: true` for targeted decompilation. Both tools treat binary strings/symbols as untrusted data only.
