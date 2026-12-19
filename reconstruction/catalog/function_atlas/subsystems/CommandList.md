# Function Atlas: CommandList

5 functions. Each row links the label to the exact split pseudocode.

| Address | Label | Confidence | Method | Calls in/out | Evidence |
|---|---|---|---|---:|---|
| `0040cd00` | [CommandList helper that is called by curated routine 'load CommandCfg.ini, command text, and command-name art' [0040cd00]](../functions/0040cd00_FUN_0040cd00.c) | Medium | graph_evidence | 1/2 | Direct call-graph edge to/from curated seed 0044e0d0 (1 hop); procedural; 0x408000-0x40dfff Hantei6/PAT script parser range. |
| `0044e0d0` | [Command list: load CommandCfg.ini, command text, and command-name art [0044e0d0]](../functions/0044e0d0_FUN_0044e0d0.c) | High | curated | 1/15 | Literals CommandCfg.ini, com_txt/, com_cname/, %s_cl_%s_%0d.txt, sys_com00..03. |
| `0044f700` | [CommandList helper that is called by curated routine 'load CommandCfg.ini, command text, and command-name art' [0044f700]](../functions/0044f700_FUN_0044f700.c) | Medium | graph_evidence | 1/17 | Direct call-graph edge to/from curated seed 0044e0d0 (1 hop); loop+high-fanout; 0x440000-0x44ffff fight-config/pause/command-list/resource range. |
| `0044fc00` | [CommandList helper that is called by curated routine 'load CommandCfg.ini, command text, and command-name art' [0044fc00]](../functions/0044fc00_FUN_0044fc00.c) | Medium | graph_evidence | 1/1 | Direct call-graph edge to/from curated seed 0044e0d0 (1 hop); procedural; 0x440000-0x44ffff fight-config/pause/command-list/resource range. |
| `0044ff50` | [CommandList helper that is called by curated routine 'load CommandCfg.ini, command text, and command-name art' [0044ff50]](../functions/0044ff50_FUN_0044ff50.c) | Medium | graph_evidence | 2/3 | Direct call-graph edge to/from curated seed 0044e0d0 (1 hop); procedural; 0x440000-0x44ffff fight-config/pause/command-list/resource range. |
