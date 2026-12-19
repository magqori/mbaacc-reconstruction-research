# UI Markers: System

8 unique markers in this group. Dimensions come from converted PNG IHDR metadata.

| Path | Screen / Role | Size | Archive | Browser ref | Decomp refs | Type |
|---|---|---|---|---|---|---|
| `System/HeaderRepDummy.txt` | Dummy-replay header template | - | (loose-file) | none | exact `004781b0` | replay_header_template |
| `System/HeaderReplayNetVS.txt` | NetVS replay header template | - | (loose-file) | none | exact `004825a0` | replay_header_template |
| `System/HeaderReplayVS.txt` | VS replay header template | - | (loose-file) | none | exact `004825a0` | replay_header_template |
| `System/_AAGameData.dat` | Global arcade/game data record | - | (loose-file) | none | exact `00401540`, `004015f0` | game_data |
| `System/_AAPlayData.dat` | Persistent play-data record opened by FUN_00401110 | - | (loose-file) | none | exact `00401110`, `004011c0`, `004011e0` | play_data |
| `System/_App.ini` | Windowed mode, 800x600 default resolution, position, aspect, and movie flags | - | (loose-file) | exact @4959 | group `00401110`, `004011c0`, `004011e0` | window_config |
| `System/_KeyConfig.ini` | Four-player keyboard binding configuration (24 values per player) | - | (loose-file) | exact @4958 | exact `004a13d0` | key_config |
| `System/_Sysinfo.txt` | Generated Direct3D/CPU/OS capability report | - | (loose-file) | none | exact `004a2190` | diagnostic_log |
