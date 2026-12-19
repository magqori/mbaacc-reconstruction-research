# Research Tutorial: Recreating Local-Only Artifacts

This guide explains how to recreate the files that were intentionally left out
of the public repository. It is written for someone who already has a legally
obtained copy of the game and wants to reproduce the analysis locally.

The public repository contains code, notes, tooling, tests, and metadata-only
indexes. It does **not** contain the game, extracted retail assets, full
decompiled function bodies, raw MCP captures, generated offline bundles,
screenshots, or credentials.

## 1. What Gets Recreated Where

| Local artifact | Default location | Produced by | Publish? |
|---|---|---|---|
| Retail archives | repository root (`0000.p`..`0008.p`) | your legally obtained copy | No |
| Retail executable | repository root (`MBAA.exe`) | your legally obtained copy | No |
| Raw extracted files | `extracted/raw/` | `tools/extract_filepac.py` | No |
| Converted PNGs | `extracted/assets/` | `tools/convert_assets.py` | No |
| Readable text/scripts | `extracted/readable/` | `tools/export_readable.py` | No |
| Asset manifest and fixtures | `reconstruction/assets/`, `reconstruction/tests/fixtures/` | `tools/build_assets.py` | Manifest omitted |
| Ghidra decompilation | `extracted/readable/decompiled/` | Ghidra scripts | No |
| Ghidra layout/call evidence | `reconstruction/catalog/evidence/` | Ghidra scripts | No |
| Split decompiled functions | `reconstruction/catalog/functions/` | `tools/build_catalog.py` | No |
| Full labeled JSON | `reconstruction/catalog/functions_labeled.json` | `tools/build_function_atlas.py` | No |
| Voice/win-quote/audio dumps | `reconstruction/catalog/` | `tools/build_voice_index.py` | No |
| Live MCP captures | `reconstruction/catalog/evidence/*.json` | `tools/collect_mcp_evidence.py` | No |
| Generated offline release | `reconstruction/dist-web/` | `npm --prefix reconstruction run build:offline` | No |
| Native visual captures | `RealNativeScreenshots/` | your own captures | No |
| zword/Cloudflare credentials | environment or `work/` | local setup only | Never |

The repository `.gitignore` excludes the large generated locations. Always run
`git status --short` before committing; it should show only intentional source
or documentation changes.

## 2. Prerequisites

The toolchain used for the original analysis was:

- Windows 10/11 with PowerShell
- Python 3.11+ (tested with Python 3.13); the analysis scripts use only the
  Python standard library
- Node.js 22+ (tested with Node 26.5) for `stripTypeScriptTypes`
- Ghidra 12.1.4 with JDK 21 for the binary analysis scripts
- Optional: GhidraMCP 2.0 and zword MCP for `tools/collect_mcp_evidence.py`
- Optional: Wrangler or Cloudflare API credentials for deployment

There is no `npm install` step for the reconstruction package: its build uses
Node's built-in TypeScript stripping.

## 3. Prepare the Local Layout

Place your legally obtained files at the repository root without renaming them:

```text
0000.p ... 0008.p
MBAA.exe
MBAA-3.exe
System/
Information/
Movie/                  # optional; native opening movie
RealNativeScreenshots/  # optional; your own captures
```

Useful optional loose files include `Information/*.ini`, `System/_App.ini`,
`System/_KeyConfig.ini`, and `Movie/MBAA_OP.mpeg`. The tools fall back or skip
optional inputs when they are absent, but several tests and the full offline
profile expect the complete corpus.

Verify that the local data is ignored:

```powershell
git status --short
```

It should not list `.p`, `.exe`, `extracted/`, `work/`, `Movie/`, or
`RealNativeScreenshots/` paths.

## 4. Workflow Overview

Run commands from the repository root in this order:

1. Extract FilePac archives and regenerate the extracted corpus.
2. Convert images and export readable text/scripts.
3. Rebuild the asset manifest and test fixtures.
4. Repair and export the Ghidra project.
5. Rebuild the function catalog, atlas, positions, UI markers, and voice index.
6. Optionally collect live MCP evidence.
7. Run TypeScript builds, tests, and verification.
8. Optionally build and deploy an offline release.

Each stage reads the output of the previous stage. Keeping the stages separate
also makes it easier to identify whether a mismatch came from extraction,
decompilation, catalog generation, or the browser port.

## 5. Rebuild the Extracted Corpus

### 5.1 Extract FilePac archives

```powershell
python -X utf8 tools\extract_filepac.py
```

With no positional arguments, the script reads `0000.p` through `0008.p` from
the current directory. To be explicit:

```powershell
python -X utf8 tools\extract_filepac.py 0000.p 0001.p 0002.p 0003.p 0004.p 0005.p 0006.p 0007.p 0008.p
```

This writes `extracted/raw/<archive>/...` and
`extracted/raw/manifest.json`. The manifest records archive, entry path, size,
offset, and SHA-256 for all 11,420 entries. Use `--list` first if you only want
to inspect archive contents.

### 5.2 Convert images

```powershell
python -X utf8 tools\convert_assets.py
```

This converts DDS, BMP, PAL, Cutter3 `.cg`, bgmake `.dat`, and native PNG
records into `extracted/assets/png/` and writes
`extracted/assets/image_index.csv`. The default input is `extracted/raw/`.

### 5.3 Export readable text and scripts

```powershell
python -X utf8 tools\export_readable.py
```

This creates `extracted/readable/text/`, `extracted/readable/lists/`,
`extracted/readable/ha6/`, `extracted/readable/pat/`,
`extracted/readable/bgmake/`, `extracted/readable/misc/`, and
`extracted/readable/readable_index.json`.

These outputs contain game text, dialogue, audio metadata, and script data.
They are local-only and must not be committed.

## 6. Repair and Export the Ghidra Analysis

The published catalog does not contain decompiled function bodies. Recreate
them from `MBAA.exe` with Ghidra 12.1.4 and JDK 21.

The repair step matters. A default analysis can falsely mark `_free` and
`__fload_withFB` as non-returning and truncate callers. `RepairFlow.java`
clears those flags, repairs fallthroughs, restores return paths, marks tail
calls, and recovers `004db690` before export.

### 6.1 Set up paths

Adjust these paths for your installation:

```powershell
$repo = (Get-Location).Path
$ghidra = "$env:USERPROFILE\Downloads\Ghidra_12.1.4\ghidra_12.1.4_PUBLIC"
$projects = "$env:USERPROFILE\Downloads\ghidra-projects"
$env:JAVA_HOME = "C:\Program Files\Java\jdk-21"
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"

New-Item -ItemType Directory -Force work, reconstruction\catalog\evidence, extracted\readable\decompiled | Out-Null
```

`setup-ghidramcp.ps1` is an optional convenience script that downloads
GhidraMCP and imports `MBAA.exe` into the project. It requires network access.
The repair/export steps below do not require the MCP plugin.

### 6.2 Import and analyze MBAA.exe

```powershell
& "$ghidra\support\analyzeHeadless.bat" $projects MBAACC -import "$repo\MBAA.exe" -overwrite
```

If you already have a clean project, skip this step. Do not run `RepairFlow`
against an existing analysis until you have a separate copy or know its
history; the script is intended for a reproducible clean export.

### 6.3 Run the repair and export scripts

Each command processes the saved project and saves the changes on exit:

```powershell
& "$ghidra\support\analyzeHeadless.bat" $projects MBAACC -process MBAA.exe -noanalysis -scriptPath "$repo\tools\ghidra_scripts" -postScript RepairFlow.java "$repo\work\_repair_flow.txt"

& "$ghidra\support\analyzeHeadless.bat" $projects MBAACC -process MBAA.exe -noanalysis -scriptPath "$repo\tools\ghidra_scripts" -postScript DumpLayout.java "$repo\reconstruction\catalog\evidence\ghidra_function_layout.tsv"

& "$ghidra\support\analyzeHeadless.bat" $projects MBAACC -process MBAA.exe -noanalysis -scriptPath "$repo\tools\ghidra_scripts" -postScript ExportCalls.java "$repo\reconstruction\catalog\evidence\ghidra_direct_calls.tsv" "$repo\reconstruction\catalog\evidence\ghidra_thunk_instructions.tsv"

& "$ghidra\support\analyzeHeadless.bat" $projects MBAACC -process MBAA.exe -noanalysis -scriptPath "$repo\tools\ghidra_scripts" -postScript ExportAll.java "$repo\extracted\readable\decompiled"
```

The expected outputs are:

- `work/_repair_flow.txt` - audit log of repaired control flow
- `reconstruction/catalog/evidence/ghidra_function_layout.tsv`
- `reconstruction/catalog/evidence/ghidra_direct_calls.tsv`
- `reconstruction/catalog/evidence/ghidra_thunk_instructions.tsv`
- `extracted/readable/decompiled/MBAA.exe.decompiled.c`
- `extracted/readable/decompiled/MBAA.exe.functions.csv`

If you run the scripts from the Ghidra GUI instead, open `tools/ghidra_scripts`
as a script directory, process `MBAA.exe`, and run them in the same order:
`RepairFlow`, `DumpLayout`, `ExportCalls`, then `ExportAll`.

## 7. Rebuild the Catalog and Indexes

With the extracted corpus and Ghidra exports in place:

```powershell
python -X utf8 tools\build_reconstruction.py
python -X utf8 tools\build_function_atlas.py
python -X utf8 tools\build_positions_index.py
python -X utf8 tools\build_ui_markers.py
python -X utf8 tools\build_voice_index.py
```

What each command does:

- `build_reconstruction.py` runs `build_catalog.py` and `build_assets.py`,
  writes `PROVENANCE.json`, splits decompiled functions into
  `reconstruction/catalog/functions/`, and writes full `functions.json`,
  `functions_labeled.json`, asset manifests, and image fixtures.
- `build_function_atlas.py` builds the 5,448-row semantic atlas, curated
  crosswalk, hotspots, low-confidence register, and subsystem tables.
- `build_positions_index.py` rebuilds the native/browser coordinate catalog.
  If you supply your own `RealNativeScreenshots/*.png` captures using the
  filenames in `tools/build_positions_index.py`, the screenshot records are
  included as well.
- `build_ui_markers.py` rebuilds the 2,392-path UI marker index.
- `build_voice_index.py` rebuilds the voice, SeList, story, win-quote, and BGM
  indexes. This step writes dialogue and voice metadata; it is local-only.

The catalog commands overwrite the metadata-only public files too. If you want
to contribute a newly verified role or format finding, update the relevant
document or curated script and keep generated dialogue/evidence out of the
commit unless it has been intentionally reviewed and sanitized.

## 8. Regenerate Live MCP Evidence

`tools/collect_mcp_evidence.py` queries two loopback services:

- GhidraMCP at `http://127.0.0.1:8080/`
- zword MCP at `http://127.0.0.1:8765/mcp`

Start the services, then provide the zword bearer token through the environment
instead of writing it into source:

```powershell
$env:ZWORD_MCP_TOKEN = "<your-local-token>"
python -X utf8 tools\collect_mcp_evidence.py
```

For local-only use, `tools/zword_http.py` also accepts the legacy ignored file
`work/zword-http-token.txt`. Prefer `ZWORD_MCP_TOKEN` or a process-scoped secret
store. `ZWORD_MCP_URL` can override the default loopback URL.

This writes:

- `reconstruction/catalog/evidence/ghidra_crosschecks.json`
- `reconstruction/catalog/evidence/zword_crosschecks.json`
- `reconstruction/catalog/evidence/mcp_evidence_summary.json`
- updates to `reconstruction/docs/MCP_EVIDENCE.md`

Those JSON captures contain local paths and decompilation excerpts. Keep them
ignored and review the generated Markdown before committing anything derived
from them.

## 9. Build, Test, and Verify the Browser Package

Build the browser-safe JavaScript modules:

```powershell
npm --prefix reconstruction run build
```

Run the full test suite and corpus verifier after the local corpus has been
rebuilt:

```powershell
npm --prefix reconstruction test
npm --prefix reconstruction run verify
```

The fast binary tests work without the retail corpus:

```powershell
node --test reconstruction\tests\binary.test.mjs
```

The Cloudflare deployer fake-API tests also run without the corpus:

```powershell
node --test --test-name-pattern="Cloudflare deployer fails loudly|offline diagnostics capture" reconstruction\tests\offline.test.mjs
```

Many other tests are differential/full-corpus checks and will fail with missing
`extracted/` files until the game data is present locally.

## 10. Rebuild the Offline Release

The public repository omits two local shell payloads referenced by the release
builder:

- `reconstruction/game/DejaVuSansCondensed.ttf`
- `reconstruction/game/mbaa_op.webm`

Copy the font and opening movie from your local game/source assets, or transcode
the movie from your legally obtained copy, before building. Both paths are
ignored by Git.

Then build and preview:

```powershell
npm --prefix reconstruction run build:offline
npm --prefix reconstruction run serve:release
```

For the complete corpus, use `build:offline:full` instead. The generated
`reconstruction/dist-web/` tree contains retail payload chunks and must stay
local-only.

## 11. Local Secrets and Deployment

Never put credentials in a tracked file. Use environment variables or a local
secret store:

```powershell
$env:CLOUDFLARE_API_TOKEN = "<token>"
$env:CLOUDFLARE_ACCOUNT_ID = "<account-id>"
```

The deployer also accepts a local `wrangler login` session. Do not commit
`work/`, `.env*`, `.wrangler/`, Wrangler caches, token files, or captured logs.
The repository `.gitignore` covers these locations as a safety net; it is not a
substitute for reviewing your diff.

Before publishing changes:

```powershell
git status --short
git diff --check
git diff --cached
```

Confirm that no game data, decompiled source, dialogue dumps, local paths,
tokens, or account identifiers are staged. Then commit and push to the remote
you control.
