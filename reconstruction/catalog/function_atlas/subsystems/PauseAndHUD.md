# Function Atlas: PauseAndHUD

6 functions. Each row links the label to the exact split pseudocode.

| Address | Label | Confidence | Method | Calls in/out | Evidence |
|---|---|---|---|---:|---|
| `00429e40` | [PauseAndHUD helper that is called by curated routine 'load PauseInfo.ini and build pause menu' [00429e40]](../functions/00429e40_FUN_00429e40.c) | Medium | graph_evidence | 2/1 | Direct call-graph edge to/from curated seed 0044ccc0 (1 hop); procedural; 0x420000-0x42ffff menu/OptionInfo/NetVS-select range. |
| `0044cbf0` | [PauseAndHUD helper that is called by curated routine 'load PauseInfo.ini and build pause menu' [0044cbf0]](../functions/0044cbf0_FUN_0044cbf0.c) | Medium | graph_evidence | 1/2 | Direct call-graph edge to/from curated seed 0044ccc0 (1 hop); procedural; 0x440000-0x44ffff fight-config/pause/command-list/resource range. |
| `0044ccc0` | [Pause: load PauseInfo.ini and build pause menu [0044ccc0]](../functions/0044ccc0_FUN_0044ccc0.c) | High | curated | 1/10 | Literals PauseInfo.ini, PAUSE MENU, CONTINUE, COMMAND LIST, VIEW SCREEN, RESET ROUND, NEXT ROUND. |
| `0044dbc0` | [PauseAndHUD direct caller of curated routine 'load PauseInfo.ini and build pause menu' [0044dbc0]](../functions/0044dbc0_FUN_0044dbc0.c) | Low | graph_evidence | 1/2 | Direct call-graph edge to/from curated seed 0044ccc0 (1 hop); procedural; 0x440000-0x44ffff fight-config/pause/command-list/resource range. |
| `0047cc90` | [Pause: format player pause-menu header (%dP PAUSE MENU) [0047cc90]](../functions/0047cc90_FUN_0047cc90.c) | High | curated | 0/4 | Direct literal %dP PAUSE MENU. |
| `004d7f60` | [PauseAndHUD helper that is called by curated routine 'load PauseInfo.ini and build pause menu' [004d7f60]](../functions/004d7f60_FUN_004d7f60.c) | Medium | graph_evidence | 5/1 | Direct call-graph edge to/from curated seed 0044ccc0 (1 hop); loop; 0x4d0000-0x4dafff network UI/Information-window range. |
