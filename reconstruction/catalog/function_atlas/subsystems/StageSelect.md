# Function Atlas: StageSelect

6 functions. Each row links the label to the exact split pseudocode.

| Address | Label | Confidence | Method | Calls in/out | Evidence |
|---|---|---|---|---:|---|
| `00426f20` | [StageSelect direct caller of curated routine 'load cursor, view, English-name, and Japanese-name assets' [00426f20]](../functions/00426f20_FUN_00426f20.c) | Low | graph_evidence | 1/13 | Direct call-graph edge to/from curated seed 00488530 (1 hop); loop+high-fanout; 0x420000-0x42ffff menu/OptionInfo/NetVS-select range. |
| `00488360` | [StageSelect helper that is called by curated routine 'load cursor, view, English-name, and Japanese-name assets' [00488360]](../functions/00488360_FUN_00488360.c) | Medium | graph_evidence | 2/3 | Direct call-graph edge to/from curated seed 00488530 (1 hop); procedural; 0x480000-0x49ffff character-select/story-table/result/network range. |
| `00488420` | [StageSelect helper that is called by curated routine 'load cursor, view, English-name, and Japanese-name assets' [00488420]](../functions/00488420_FUN_00488420.c) | Medium | graph_evidence | 2/8 | Direct call-graph edge to/from curated seed 00488530 (1 hop); loop; 0x480000-0x49ffff character-select/story-table/result/network range. |
| `00488530` | [Stage select: load cursor, view, English-name, and Japanese-name assets [00488530]](../functions/00488530_FUN_00488530.c) | High | curated | 1/14 | Literals ./grp/BgSelect/, stsel_cursor00, chr_stsel_view/en/jp%02u. |
| `004892a0` | [StageSelect helper that is called by curated routine 'load cursor, view, English-name, and Japanese-name assets' [004892a0]](../functions/004892a0_FUN_004892a0.c) | Medium | graph_evidence | 1/4 | Direct call-graph edge to/from curated seed 00488530 (1 hop); procedural; 0x480000-0x49ffff character-select/story-table/result/network range. |
| `004893b0` | [StageSelect helper that is called by curated routine 'load cursor, view, English-name, and Japanese-name assets' [004893b0]](../functions/004893b0_FUN_004893b0.c) | Medium | graph_evidence | 1/2 | Direct call-graph edge to/from curated seed 00488530 (1 hop); procedural; 0x480000-0x49ffff character-select/story-table/result/network range. |
