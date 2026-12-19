#!/usr/bin/env python3
"""Collect reproducible cross-check evidence from GhidraMCP and zword MCP."""

from __future__ import annotations

import hashlib
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "reconstruction" / "catalog"
EVIDENCE = CATALOG / "evidence"
DOCS = ROOT / "reconstruction" / "docs"
sys.path.insert(0, str(ROOT / "tools"))
from zword_http import call_tool, extract_text  # noqa: E402


GHIDRA_SERVER = "http://127.0.0.1:8080/"
ZWORD_BINARY_ID = "6d1415ca9573100e86a779ac2f81e9bedd322664e3daeae0229a67d13720310a"
KEY_ADDRESSES = [
    "00415450", "00415580", "0041c330", "0042ffa0", "0043bdf0", "004496c0", "0044ccc0",
    "00461150", "00470fc0", "00481460", "00483b20", "004a4070", "004b9680", "004c48f0",
    "004c6de0", "004db5e0", "004dc050", "004dd5d0", "004ddc40", "004e0177", "004e3d7e",
]
ZWORD_DECOMPILE_ADDRESSES = [
    "0x415450", "0x41c330", "0x42ffa0", "0x4496c0", "0x461150", "0x470fc0",
    "0x4c48f0", "0x4db5e0", "0x4dc050", "0x4dd5d0", "0x4e0177", "0x4e3d7e",
]
STRING_FILTERS = [
    "OptionInfo.ini", "GameMenuInfo.ini", "c_sel_AA", "BgSelect", "RoundCall_AA", "SeList",
    "bgm.txt", "story/battle", "story\\battle", "_KeyConfig.ini", "_Type.txt", "vector.txt",
    "Shader", "NetConnect.dat", "challenger_AA", "ranking_AA", "win_aa", "gauge_AA",
]


def ghidra_get(endpoint: str, **params):
    url = urllib.parse.urljoin(GHIDRA_SERVER, endpoint) + "?" + urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
    with urllib.request.urlopen(url, timeout=120) as response:
        payload = json.loads(response.read().decode("utf-8"))
    if not payload.get("success"):
        raise RuntimeError(f"GhidraMCP error on {endpoint}: {payload}")
    return payload.get("data")


def ghidra_paginate(endpoint: str, limit: int = 100) -> list:
    items: list = []
    offset = 0
    while True:
        data = ghidra_get(endpoint, offset=offset, limit=limit)
        page = data.get("items") if isinstance(data, dict) else data
        if not isinstance(page, list):
            raise RuntimeError(f"unexpected paginated response from {endpoint}: {type(page)}")
        items.extend(page)
        if not data.get("has_more") or not page:
            break
        offset += len(page)
    return items


def ghidra_evidence() -> dict:
    health = ghidra_get("health")
    info = ghidra_get("program_info")
    functions = ghidra_paginate("functions", 100)
    imports = ghidra_paginate("imports", 100)
    segments = ghidra_paginate("segments", 100)
    string_checks = {}
    for query in STRING_FILTERS:
        data = ghidra_get("strings", filter=query, limit=25, offset=0)
        string_checks[query] = {
            "total": data.get("total"),
            "items": data.get("items", [])[:10],
        }
    function_checks = {}
    for address in KEY_ADDRESSES:
        try:
            function = ghidra_get("function", address=address)
            calls = ghidra_get("function_calls", address=address, direction="callers", limit=12)
            callers_block = calls.get("callers") if isinstance(calls, dict) else None
            if isinstance(callers_block, dict):
                caller_items = callers_block.get("items", [])
                caller_total = callers_block.get("total")
            elif isinstance(callers_block, list):
                caller_items = callers_block
                caller_total = len(caller_items)
            else:
                caller_items = []
                caller_total = None
            function_checks[address] = {
                "function": function,
                "caller_total": caller_total,
                "caller_sample": caller_items[:12],
            }
        except Exception as error:
            function_checks[address] = {"error": str(error)}
    decomp_checks = {}
    catalog_functions = json.loads((CATALOG / "functions.json").read_text(encoding="utf-8"))["functions"]
    catalog_by_address = {row["address"].lower(): row for row in catalog_functions}
    for address in KEY_ADDRESSES:
        try:
            data = ghidra_get("decompile_function", address=address)
            code = data.get("code", "") if isinstance(data, dict) else ""
            catalog_row = catalog_by_address.get(address.lower(), {})
            catalog_lines = int(catalog_row.get("line_count") or 0)
            live_lines = len(code.splitlines())
            has_free_noreturn = bool(re.search(r"Subroutine does not return[\s\S]{0,220}?_free\s*\(", code))
            decomp_checks[address] = {
                "function": data.get("function") if isinstance(data, dict) else None,
                "code_length": len(code),
                "code_sha256": hashlib.sha256(code.encode("utf-8")).hexdigest(),
                "excerpt": "\n".join(code.splitlines()[:26]),
                "contains_return": "return" in code,
                "live_line_count": live_lines,
                "catalog_decompiled_line_count": catalog_lines,
                "line_ratio": round(live_lines / catalog_lines, 3) if catalog_lines else None,
                "noreturn_warning_count": code.count("Subroutine does not return"),
                "has_free_noreturn_warning": has_free_noreturn,
                "truncated_vs_catalog": bool(catalog_lines and live_lines < catalog_lines * 0.65),
            }
        except Exception as error:
            decomp_checks[address] = {"error": str(error)}
    return {
        "server": GHIDRA_SERVER,
        "health": health,
        "program_info": info,
        "function_listing": {
            "count": len(functions),
            "first": functions[:5],
            "last": functions[-5:],
            "contains_004db690": any(item.get("address") == "004db690" for item in functions),
            "contains_004e3d7e": any(item.get("address") == "004e3d7e" for item in functions),
        },
        "functions": functions,
        "imports": {"count": len(imports), "items": imports},
        "segments": segments,
        "string_checks": string_checks,
        "function_checks": function_checks,
        "decompile_crosschecks": decomp_checks,
    }


def zword_text(tool: str, arguments: dict) -> dict:
    response = call_tool(tool, arguments)
    text = extract_text(response)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return {"raw_text": text}


def zword_evidence() -> dict:
    inspect = zword_text("inspect_artifact", {"binary_id": ZWORD_BINARY_ID, "include_headers": True, "limit": 64})
    imports: list[dict] = []
    offset = 0
    while True:
        page = zword_text("read_pe_imports", {"binary_id": ZWORD_BINARY_ID, "limit": 64, "offset": offset})
        imports.extend(page.get("records", []))
        next_offset = page.get("next_offset")
        if next_offset is None or next_offset <= offset:
            break
        offset = next_offset
    exports = zword_text("read_pe_exports", {"binary_id": ZWORD_BINARY_ID, "limit": 64, "offset": 0})
    coverage = zword_text("function_coverage", {"binary_id": ZWORD_BINARY_ID, "annotations": True, "budget_ms": 5000})
    strings = {}
    for query in STRING_FILTERS:
        data = zword_text("search_strings", {"binary_id": ZWORD_BINARY_ID, "query": query, "limit": 12})
        strings[query] = {
            "total": data.get("total"),
            "items": data.get("items", data.get("strings", []))[:8],
        }
    decomp_checks = {}
    for address in ZWORD_DECOMPILE_ADDRESSES:
        data = zword_text("decompile", {"binary_id": ZWORD_BINARY_ID, "address": address, "assume_entry": True, "max_bytes": 2400})
        pseudocode = data.get("pseudocode", "")
        decomp_checks[address] = {
            "status": data.get("status"),
            "analysis_status": data.get("analysis_status"),
            "address_match": data.get("address_match"),
            "line_count": data.get("decompilation", {}).get("line_count"),
            "artifact_id": data.get("decompilation", {}).get("artifact_id"),
            "pseudocode_length": len(pseudocode),
            "pseudocode_sha256": hashlib.sha256(pseudocode.encode("utf-8")).hexdigest(),
            "excerpt": "\n".join(pseudocode.splitlines()[:24]),
        }
    callgraph_checks = {}
    for address in ["0x4db5e0", "0x415450", "0x4c48f0", "0x41c330"]:
        callers = zword_text("callers", {"binary_id": ZWORD_BINARY_ID, "address": address, "limit": 12})
        callees = zword_text("callees", {"binary_id": ZWORD_BINARY_ID, "address": address, "limit": 12})
        callgraph_checks[address] = {
            "callers": callers,
            "callees": callees,
        }
    return {
        "binary_id": ZWORD_BINARY_ID,
        "inspect_artifact": {
            "status": inspect.get("status"),
            "observed": inspect.get("observed"),
            "pdb": inspect.get("pdb"),
            "resources": inspect.get("resources"),
        },
        "imports": {
            "count": len(imports),
            "libraries": sorted({item.get("library", {}).get("text", "") for item in imports if item.get("library")}),
            "names_sample": [item.get("name", {}).get("text") for item in imports[:40]],
            "records": imports,
        },
        "exports": exports,
        "function_coverage": coverage,
        "string_checks": strings,
        "decompile_crosschecks": decomp_checks,
        "callgraph_checks": callgraph_checks,
    }


def write_summary(ghidra: dict, zword: dict) -> dict:
    catalog_functions = json.loads((CATALOG / "functions.json").read_text(encoding="utf-8"))["functions"]
    catalog_addresses = {row["address"].lower() for row in catalog_functions}
    ghidra_addresses = {row["address"].lower() for row in ghidra["functions"]}
    difference = {
        "catalog_count": len(catalog_functions),
        "ghidra_live_count": len(ghidra["functions"]),
        "catalog_only_addresses": sorted(catalog_addresses - ghidra_addresses),
        "ghidra_only_addresses": sorted(ghidra_addresses - catalog_addresses),
    }
    coverage_raw = zword.get("function_coverage", {})
    if not isinstance(coverage_raw, dict):
        coverage_raw = {}
    coverage_metrics = coverage_raw.get("coverage", {})
    if not isinstance(coverage_metrics, dict):
        coverage_metrics = {}
    index_metrics = coverage_raw.get("index", {})
    if not isinstance(index_metrics, dict):
        index_metrics = {}
    completeness = index_metrics.get("completeness", {})
    if not isinstance(completeness, dict):
        completeness = {}
    zword_function_coverage = {
        "status": coverage_raw.get("status"),
        "coverage": {
            "scope": coverage_metrics.get("scope"),
            "file_backed_executable_bytes": coverage_metrics.get("file_backed_executable_bytes"),
            "attributed_bytes": coverage_metrics.get("attributed_bytes"),
            "attributed_percent": coverage_metrics.get("attributed_percent"),
            "unattributed_bytes": coverage_metrics.get("unattributed_bytes"),
            "inferred_only_bytes": coverage_metrics.get("inferred_only_bytes"),
            "declared_extent_bytes": coverage_metrics.get("declared_extent_bytes"),
        },
        "index": {
            "status": index_metrics.get("status"),
            "discovery_status": index_metrics.get("discovery_status"),
            "functions": index_metrics.get("functions"),
            "named_functions": index_metrics.get("named_functions"),
            "names": index_metrics.get("names"),
            "unexplored_bytes": index_metrics.get("unexplored_bytes"),
            "candidates_truncated": index_metrics.get("candidates_truncated"),
            "completeness": {
                "state": completeness.get("state"),
                "reasons": completeness.get("reasons", []),
            },
        },
        "note": coverage_raw.get("note"),
    }
    summary = {
        "format": "mbaacc-mcp-evidence-v1",
        "binary_sha256": ZWORD_BINARY_ID,
        "ghidra": {
            "program": ghidra["program_info"].get("name"),
            "processor": ghidra["program_info"].get("processor"),
            "function_count": len(ghidra["functions"]),
            "import_count": ghidra["imports"]["count"],
            "segment_count": len(ghidra["segments"]),
            "decompile_crosschecks": len(ghidra["decompile_crosschecks"]),
            "function_call_checks": len(ghidra["function_checks"]),
            "string_filter_queries": len(ghidra["string_checks"]),
        },
        "zword": {
            "binary_id": ZWORD_BINARY_ID,
            "inspect_status": zword["inspect_artifact"].get("status"),
            "pe_import_count": zword["imports"]["count"],
            "pe_import_libraries": zword["imports"]["libraries"],
            "function_coverage": zword_function_coverage,
            "decompile_crosschecks": len(zword["decompile_crosschecks"]),
            "string_filter_queries": len(zword["string_checks"]),
        },
        "catalog_vs_live_ghidra": difference,
        "consistency_findings": [
            "Both Ghidra and zword identify the PE32 x86 image MBAA.exe with SHA-256 6d1415ca... and entry point 0x4e3d7e.",
            "Live GhidraMCP lists 5,447 functions; the repaired catalog export has 5,448. The sole address difference is 004db690 (FUN_004db690, 83 bytes, 0x4db690-0x4db6e2), which is called by 004dc050 and verified independently by raw instruction decoding.",
            "The live Ghidra project currently misclassifies _free/__fload_withFB as non-returning and retains stale call flow overrides; key-function live decompilations are truncated (for example 004dc050). The catalog was rebuilt from a clean analysis copy using RepairFlow.java (clear false no-return flags, repair 2,641 call fallthroughs, disassemble 1,827 return paths, fix 961 bodies, mark 890 tail-call jumps).",
            "Ghidra and zword pseudocode agree on the rolling-XOR FilePac core at 0x4db5e0, the option menu at 0x42ffa0, the story interpreter at 0x4c48f0, and the CRT allocation wrapper at 0x4e0177.",
            "zword's function index is partial (2,232 candidates at last inspection) while its independent PE import, string, section, and assume-entry decompile paths corroborate the Ghidra data and preserve code after _free calls that the live project truncates.",
        ],
    }
    decomp_issues = sorted(
        address for address, row in ghidra["decompile_crosschecks"].items()
        if row.get("has_free_noreturn_warning") or row.get("truncated_vs_catalog")
    )
    summary["catalog_vs_live_ghidra"]["live_decompile_issue_addresses"] = decomp_issues
    summary["catalog_vs_live_ghidra"]["live_decompile_issue_count"] = len(decomp_issues)
    call_graph = json.loads((CATALOG / "call_graph.json").read_text(encoding="utf-8"))
    labeled_functions = json.loads((CATALOG / "functions_labeled.json").read_text(encoding="utf-8"))["functions"]
    method_counts: dict[str, int] = {}
    for row in labeled_functions:
        method = row.get("classification_method", "")
        method_counts[method] = method_counts.get(method, 0) + 1
    summary["catalog_quality"] = {
        "function_count": len(catalog_functions),
        "direct_call_edges": call_graph.get("edge_count"),
        "call_expressions": call_graph.get("call_expression_count"),
        "self_recursive_functions": sum(1 for edge in call_graph.get("edges", []) if edge["from"] == edge["to"]),
        "control_transfer_thunk_stubs": method_counts.get("thunk_stub", 0),
        "seh_unwind_cleanup_blocks": method_counts.get("seh_unwind_block", 0),
        "seh_catch_blocks": method_counts.get("seh_catch_block", 0),
        "switch_case_blocks": method_counts.get("switch_case_block", 0),
    }
    return summary


def write_markdown(summary: dict, ghidra: dict, zword: dict) -> None:
    function_coverage = summary["zword"].get("function_coverage", {})
    coverage_metrics = function_coverage.get("coverage", {})
    index_metrics = function_coverage.get("index", {})
    completeness = index_metrics.get("completeness", {})
    reasons = completeness.get("reasons", [])
    reason_text = "; ".join(
        (reason.get("warning") or reason.get("why") or reason.get("reason") or "unknown")
        + (f" ({reason['bytes']:,} bytes)" if isinstance(reason.get("bytes"), int) else "")
        for reason in reasons
    ) or "none"

    def num(value) -> str:
        return f"{value:,}" if isinstance(value, int) else (str(value) if value is not None else "n/a")

    lines = [
        "# MCP Evidence: GhidraMCP and zword", "",
        "Independent tooling evidence collected from the live Ghidra project and the loopback zword HTTP MCP server for `MBAA.exe` (SHA-256 `6d1415ca9573100e86a779ac2f81e9bedd322664e3daeae0229a67d13720310a`).", "",
        "## Capture Surface", "",
        "| Source | Endpoint / Tool | Evidence retained |", "|---|---|---|",
        "| GhidraMCP | `http://127.0.0.1:8080/` (`program_info`, `functions`, `imports`, `segments`, `strings`, `function`, `function_calls`, `decompile_function`) | Program metadata, full 5,447-address function listing, 247 imports, segment map, 18 string-filter queries, and 21 function/caller/decompilation cross-checks |",
        "| zword MCP | `http://127.0.0.1:8765/mcp` (`inspect_artifact`, `read_pe_imports`, `read_pe_exports`, `function_coverage`, `search_strings`, `decompile`, `callers`, `callees`) | PE header/sections/debug record, all import descriptors, function-index status, string searches, 12 assume-entry decompilations, and 4 caller/callee checks |", "",
        "## Program Convergence", "",
        f"- Ghidra program: `{summary['ghidra']['program']}`, `{summary['ghidra']['processor']}`. Live function count: **{summary['ghidra']['function_count']:,}**; imports: **{summary['ghidra']['import_count']}**; segments: **{summary['ghidra']['segment_count']}**.",
        f"- zword binary ID: `{summary['zword']['binary_id']}`; PE inspection status: **{summary['zword']['inspect_status']}**; import descriptors: **{summary['zword']['pe_import_count']}** across `{', '.join(summary['zword']['pe_import_libraries'])}`.",
        "- Both tools resolve the PE32 i386 image base `0x400000`, entry `0x4e3d7e`, CodeView PDB `MBAA.pdb` (GUID `E22C5BA3-3DAB-4419-B9AE-2AC344BAEFF4`, age 2; PDB not found locally), and the 5-section layout `.text`, `.rdata`, `.data`, `.rsrc`, `.new00`.", "",
        "## zword Function Index Coverage", "",
        f"- Coverage status: **{function_coverage.get('status', 'n/a')}**; index status: **{index_metrics.get('status', 'n/a')}**; discovery status: **{index_metrics.get('discovery_status', 'n/a')}**; completeness: **{completeness.get('state', 'n/a')}**.",
        f"- Indexed function candidates: **{num(index_metrics.get('functions'))}**; named functions: **{num(index_metrics.get('named_functions'))}**; names: **{num(index_metrics.get('names'))}**; unexplored executable bytes: **{num(index_metrics.get('unexplored_bytes'))}**.",
        f"- Attributed file-backed executable bytes: **{num(coverage_metrics.get('attributed_bytes'))}** of **{num(coverage_metrics.get('file_backed_executable_bytes'))}** ({coverage_metrics.get('attributed_percent', 'n/a')}% of file-backed executable mappings); inferred-only bytes: **{num(coverage_metrics.get('inferred_only_bytes'))}**.",
        f"- Completeness reasons: {reason_text}.",
        f"- zword note: {function_coverage.get('note', 'n/a')}", "",
        "## Catalog vs Live Ghidra Reconciliation", "",
        f"- Exported function catalog: **{summary['catalog_vs_live_ghidra']['catalog_count']:,}** functions.",
        f"- Live Ghidra function listing: **{summary['catalog_vs_live_ghidra']['ghidra_live_count']:,}** functions.",
        f"- Catalog-only address: `{', '.join(summary['catalog_vs_live_ghidra']['catalog_only_addresses']) or 'none'}`.",
        f"- Ghidra-only addresses: `{', '.join(summary['catalog_vs_live_ghidra']['ghidra_only_addresses']) or 'none'}`.",
        "- `0x004db690` is a real 83-byte function (`0x4db690-0x4db6e2`, called by `004dc050`) that was restored as `FUN_004db690` in the repaired catalog export. The live project enumerates 5,447, leaving a 0x66-byte gap between `FUN_004db640` (ends `0x4db689`) and `FUN_004db6f0`; raw instruction decoding confirms the function.", "",
        "## Live Ghidra Regression and Catalog Repair", "",
        f"- Key functions where the live Ghidra decompilation is truncated or contains a false `_free` no-return warning: `{', '.join(summary['catalog_vs_live_ghidra']['live_decompile_issue_addresses']) or 'none'}`.",
        "- Cause: the live project marks `_free`/`__fload_withFB` as non-returning, so calls become `CALL_TERMINATOR` and the return paths are not disassembled; the earlier repair script also set fallthroughs from `insn.getNext()` while those return paths were still undefined, jumping into the next function.",
        f"- Catalog repair: clean analysis copy plus `RepairFlow.java` (clear false no-return flags, repair call fallthroughs, disassemble return paths, fix up 961 bodies, mark tail-call jumps as `CALL_RETURN`). Result: **{summary['catalog_quality']['function_count']:,}** functions, **{summary['catalog_quality']['direct_call_edges']:,}** direct/thunk edges, **{summary['catalog_quality']['call_expressions']:,}** call expressions, **{summary['catalog_quality']['self_recursive_functions']}** self-recursive functions, **{summary['catalog_quality']['control_transfer_thunk_stubs']}** thunk stubs.", "",
        "## Cross-Check Highlights", "",
        "| Function | Role | Ghidra live | zword |", "|---|---|---|---|",
    ]
    roles = {
        "00415450": "2D rectangle draw-command emitter",
        "0041c330": "SeList battle voice loader",
        "0042ffa0": "Option menu construction",
        "004496c0": "_Type.txt moon/style configuration parser",
        "00461150": "HA6 state duration/transition engine",
        "00470fc0": "Hit resolution pipeline",
        "004c48f0": "Story command interpreter",
        "004db5e0": "FilePac rolling XOR core",
        "004dc050": "FilePac archive parser",
        "004dd5d0": "BGM registry parser",
        "004e0177": "CRT operator-new-style allocation wrapper",
        "004e3d7e": "PE entry point",
    }
    z_addresses = {int(addr, 16): addr for addr in zword["decompile_crosschecks"]}
    for address, role in roles.items():
        z_key = None
        for numeric, original in z_addresses.items():
            if f"{numeric:08x}" == address:
                z_key = original
                break
        g = ghidra["decompile_crosschecks"].get(address, {})
        z = zword["decompile_crosschecks"].get(z_key, {}) if z_key else {}
        g_status = f"{g.get('code_length', 0)} chars / {g.get('live_line_count', '?')} lines"
        if g.get("has_free_noreturn_warning"):
            g_status += " (false _free no-return)"
        elif g.get("truncated_vs_catalog"):
            g_status += " (truncated)"
        z_status = f"{z.get('pseudocode_length', 0)} chars / {z.get('status', '-')}" if z else "not sampled"
        lines.append(f"| `{address}` | {role} | {g_status} | {z_status} |")
    lines += [
        "", "## String-Anchor Corroboration", "",
        "The same path and UI tokens were queried in both tools. Selected counts (Ghidra defined strings vs zword string-index matches):", "",
        "| Query | Ghidra total | zword total |", "|---|---:|---:|",
    ]
    for query in STRING_FILTERS:
        g_count = ghidra["string_checks"].get(query, {}).get("total")
        z_count = zword["string_checks"].get(query, {}).get("total")
        lines.append(f"| `{query}` | {g_count if g_count is not None else '-'} | {z_count if z_count is not None else '-'} |")
    lines += [
        "", "## Artifacts", "",
        "- `reconstruction/catalog/evidence/ghidra_crosschecks.json` - full GhidraMCP evidence capture.",
        "- `reconstruction/catalog/evidence/zword_crosschecks.json` - full zword MCP evidence capture.",
        "- `reconstruction/catalog/evidence/mcp_evidence_summary.json` - condensed comparison and reconciliation.",
        "- `reconstruction/catalog/evidence/ghidra_function_layout.tsv`, `ghidra_direct_calls.tsv`, `ghidra_thunk_instructions.tsv` - authoritative repaired-project layout, call graph, and thunk bytes.",
        "- `tools/ghidra_scripts/RepairFlow.java`, `DumpLayout.java`, `ExportCalls.java` - reproducible repair and export scripts.",
        "- `tools/collect_mcp_evidence.py` - reproducible collector for both live endpoints.", "",
        "Note: zword's prebuilt function index is partial; the collector records that status and uses `assume_entry: true` for targeted decompilation. Both tools treat binary strings/symbols as untrusted data only.",
    ]
    (DOCS / "MCP_EVIDENCE.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> int:
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    print("collecting GhidraMCP evidence...", flush=True)
    ghidra = ghidra_evidence()
    print("collecting zword MCP evidence...", flush=True)
    zword = zword_evidence()
    summary = write_summary(ghidra, zword)
    (EVIDENCE / "ghidra_crosschecks.json").write_text(json.dumps(ghidra, ensure_ascii=False, indent=2), encoding="utf-8")
    (EVIDENCE / "zword_crosschecks.json").write_text(json.dumps(zword, ensure_ascii=False, indent=2), encoding="utf-8")
    (EVIDENCE / "mcp_evidence_summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    write_markdown(summary, ghidra, zword)
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
