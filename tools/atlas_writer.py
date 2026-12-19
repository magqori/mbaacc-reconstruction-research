"""Write machine-readable and Markdown outputs for the function atlas."""

from __future__ import annotations

import collections
import csv
import json
from pathlib import Path

from atlas_analysis import CATALOG, RECON, semantic_slug


OUT = CATALOG / "function_atlas"


def write_outputs(rows: list[dict]) -> dict:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "subsystems").mkdir(exist_ok=True)
    confidence_counts = collections.Counter(row["confidence"] for row in rows)
    subsystem_counts = collections.Counter(row["subsystem"] for row in rows)
    kind_counts = collections.Counter(row["label_kind"] for row in rows)
    method_counts = collections.Counter(row["classification_method"] for row in rows)
    cluster_counts = collections.Counter(row["cluster_id"] for row in rows)
    payload = {
        "format": "mbaacc-function-atlas-v1",
        "source_binary": {
            "path": "MBAA.exe",
            "sha256": "6d1415ca9573100e86a779ac2f81e9bedd322664e3daeae0229a67d13720310a",
            "function_count": len(rows),
        },
        "coverage": {
            "functions": len(rows),
            "with_internal_call_graph_edges": sum(1 for r in rows if r["internal_calls"] or r["callers"]),
            "with_literal_or_data_strings": sum(1 for r in rows if r["strings"]),
            "with_imported_api_calls": sum(1 for r in rows if r["api_calls"]),
            "with_curated_role": sum(1 for r in rows if r["label_kind"] == "curated"),
            "with_direct_content_match": sum(1 for r in rows if r["classification_method"] in ("curated", "content_evidence")),
            "with_graph_evidence": sum(1 for r in rows if r["label_kind"] in ("curated", "graph_inferred")),
            "confidence_counts": dict(sorted(confidence_counts.items())),
            "label_kind_counts": dict(sorted(kind_counts.items())),
            "classification_method_counts": dict(sorted(method_counts.items())),
            "subsystem_counts": dict(sorted(subsystem_counts.items())),
            "cluster_count": len(cluster_counts),
        },
        "clusters": [
            {"cluster_id": cid, "count": count}
            for cid, count in sorted(cluster_counts.items(), key=lambda item: (-item[1], item[0]))
        ],
        "functions": rows,
    }
    for path in (OUT / "functions_labeled.json", CATALOG / "functions_labeled.json"):
        path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    fields = [
        "address", "ghidra_name", "label", "semantic_name", "subsystem", "label_kind",
        "classification_method", "confidence", "evidence", "cluster_id", "graph_seed",
        "graph_seed_distance", "decompiled_line", "decompiled_end_line", "body_size",
        "signature", "shape", "caller_count", "callee_count", "port_file", "tests",
        "actual_split_file", "split_kind", "is_thunk", "thunk_target", "thunk_kind",
        "no_return", "body_ranges",
    ]
    for path in (OUT / "functions_labeled.csv", CATALOG / "functions_labeled.csv"):
        with path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=fields)
            writer.writeheader()
            for row in rows:
                writer.writerow({key: row.get(key, "") for key in fields})

    by_sub: dict[str, list[dict]] = collections.defaultdict(list)
    for row in rows:
        by_sub[row["subsystem"]].append(row)
    for subsystem, items in sorted(by_sub.items(), key=lambda item: (-len(item[1]), item[0])):
        items.sort(key=lambda r: r["address"])
        lines = [
            f"# Function Atlas: {subsystem}", "",
            f"{len(items)} functions. Each row links the label to the exact split pseudocode.", "",
            "| Address | Label | Confidence | Method | Calls in/out | Evidence |",
            "|---|---|---|---|---:|---|",
        ]
        for row in items:
            ev = row["evidence"].replace("|", "\\|")
            if len(ev) > 170:
                ev = ev[:167] + "..."
            link = Path(row["actual_split_file"]).name
            lines.append(
                f"| `{row['address']}` | [{row['label'].replace('|', '\\|')}](../functions/{link}) | {row['confidence']} | {row['classification_method']} | {row['caller_count']}/{row['callee_count']} | {ev} |"
            )
        (OUT / "subsystems" / f"{semantic_slug(subsystem)}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    hubs = sorted(rows, key=lambda r: (-r["caller_count"], -r["body_size"], r["address"]))[:100]
    largest = sorted(rows, key=lambda r: (-r["body_size"], r["address"]))[:100]
    lines = ["# Function Atlas Hotspots", "", "## Most-called functions", "", "| Address | Label | Callers | Callees | Confidence |", "|---|---|---:|---:|---|"]
    for row in hubs:
        lines.append(f"| `{row['address']}` | {row['label'].replace('|', '\\|')} | {row['caller_count']} | {row['callee_count']} | {row['confidence']} |")
    lines += ["", "## Largest machine bodies (bytes)", "", "| Address | Label | Body bytes | Calls | Confidence |", "|---|---|---:|---:|---|"]
    for row in largest:
        lines.append(f"| `{row['address']}` | {row['label'].replace('|', '\\|')} | {row['body_size']} | {row['callee_count']} | {row['confidence']} |")
    (OUT / "hotspots.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    curated = sorted((r for r in rows if r["label_kind"] == "curated"), key=lambda r: r["address"])
    unwind_blocks = sum(1 for r in rows if r["classification_method"] == "seh_unwind_block")
    unwind_thunks = sum(
        1 for r in rows
        if r["ghidra_name"].startswith("Unwind@") and r["classification_method"] == "thunk_stub"
    )
    lines = [
        "# Curated Function Crosswalk", "",
        f"{len(curated)} functions have hand-curated semantic roles tied to binary evidence and optional port/test links.", "",
        "| Address | Role | Subsystem | Confidence | Evidence | Port | Tests |",
        "|---|---|---|---|---|---|---|",
    ]
    for row in curated:
        ev = row["evidence"].replace("|", "\\|")
        if len(ev) > 210:
            ev = ev[:207] + "..."
        link = Path(row["actual_split_file"]).name
        lines.append(
            f"| `{row['address']}` | [{row['role'].replace('|', '\\|')}](../functions/{link}) | {row['subsystem']} | {row['confidence']} | {ev} | {row['port_file'] or '-'} | {row['tests'] or '-'} |"
        )
    (OUT / "curated_crosswalk.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    weak = sorted(
        (r for r in rows if r["confidence"] in ("Unknown", "Low") and r["label_kind"] in ("module_inferred", "module_and_evidence")),
        key=lambda r: r["address"],
    )
    lines = [
        "# Low-Confidence Function Register", "",
        f"{len(weak)} functions are explicitly marked Low or Unknown confidence. They remain indexed and linked, but labels are structural/module inferences rather than recovered semantics.", "",
        "| Address | Label | Subsystem | Evidence |", "|---|---|---|---|",
    ]
    for row in weak:
        ev = row["evidence"].replace("|", "\\|")
        if len(ev) > 180:
            ev = ev[:177] + "..."
        lines.append(f"| `{row['address']}` | {row['label'].replace('|', '\\|')} | {row['subsystem']} | {ev} |")
    (OUT / "low_confidence_register.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    lines = [
        "# MBAA.exe Function Atlas", "",
        "Complete semantic layer over the 5,448 Ghidra functions in `../functions/` and `../functions.json`.", "",
        "## Files", "",
        "- `functions_labeled.json` / `.csv` (mirrored at catalog root): one row per function with label, semantic name, subsystem, cluster, confidence, evidence, callers/callees, strings, APIs, and decompiled-line links.",
        "- `subsystems/*.md`: readable tables covering every function, grouped by subsystem.",
        "- `curated_crosswalk.md`: hand-curated roles with evidence and port/test links.",
        "- `hotspots.md`: most-called and largest functions.",
        "- `low_confidence_register.md`: explicit list of structural/module-inferred labels.", "",
        "## Method", "",
        "1. Parse all 5,448 split Ghidra files, signatures, call graph edges, and decompiled line spans from the existing catalog.",
        "2. Parse the PE import table from `MBAA.exe` and classify imported API call names in each function.",
        "3. Resolve every `DAT_xxxxxxxx` reference against PE sections, decoding direct strings, pointer chains, and pointer tables.",
        "4. Merge the existing 69 key functions with additional curated roles verified from file paths, shader names, APIs, and control flow.",
        "5. Match content rules for UI groups, script formats, Direct3D, DirectSound, shaders, and INI files.",
        "6. Propagate curated subsystems through the internal call graph with multi-source BFS; fall back to verified 64 KiB address-range modules.",
        "7. Preserve uncertainty explicitly in `label_kind`, `classification_method`, `confidence`, and `evidence`.", "",
        "## Coverage", "",
        f"- Functions labeled: **{len(rows):,} / {len(rows):,}**.",
        f"- Curated roles: **{sum(1 for r in rows if r['label_kind'] == 'curated'):,}**.",
        f"- Curated or direct content-rule matches: **{sum(1 for r in rows if r['classification_method'] in ('curated', 'content_evidence')):,}**.",
        f"- Functions with strings: **{sum(1 for r in rows if r['strings']):,}**; with imported APIs: **{sum(1 for r in rows if r['api_calls']):,}**; with call-graph edges: **{sum(1 for r in rows if r['internal_calls'] or r['callers']):,}**.",
        f"- SEH unwind/finally cleanup code blocks: **{unwind_blocks:,}** (executable blocks; not metadata records; {unwind_thunks} additional `Unwind@` thunks are counted under control-transfer thunks).",
        f"- Control-transfer thunks with machine-code stubs: **{sum(1 for r in rows if r.get('is_thunk')):,}**.",
        f"- Confidence: `{json.dumps(dict(sorted(confidence_counts.items())), ensure_ascii=False)}`.",
        f"- Methods: `{json.dumps(dict(sorted(method_counts.items())), ensure_ascii=False)}`.",
        f"- Subsystems: `{json.dumps(dict(sorted(subsystem_counts.items())), ensure_ascii=False)}`.",
        "", "## Interpretation", "",
        "`Verified` is directly observed metadata/runtime evidence. `High` is a named symbol, curated role, unambiguous string/API match, or structural block confirmed by symbol/machine bytes. `Medium` is a curated inference or one-hop graph relation. `Low` is an approximate address-range or observer-string inference and is explicitly worded as unverified. `Unknown` has no semantic evidence. Open `actual_split_file` before making port decisions from a Low/Unknown label; thunk split files intentionally contain the machine stub rather than a duplicated target body.",
    ]
    (OUT / "README.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    (CATALOG / "function_atlas_summary.json").write_text(
        json.dumps({"format": payload["format"], "function_count": len(rows), "coverage": payload["coverage"], "top_clusters": payload["clusters"][:50]}, indent=2),
        encoding="utf-8",
    )
    return payload
