# MBAACC Voice and Audio Index

Complete referential index of all **6,795** extracted audio assets across battle voice, story voice, win-demo voice, system SE, and BGM, with exact SeList, story-script, win-quote, and BGM-registry links.

## Evidence and Method

- Source inventory: `reconstruction/assets/asset_manifest.json` (11,420 raw files); audio records are 3,695 WAV and 3,100 OGG, all unique paths.
- Battle voices: 45 `data/*_SeList.txt` files parsed into active and commented-out cue maps; active cues resolve case-insensitively to `se/battle_se/*.wav`.
- Story voices: every `SE <stem>` command in 448 readable `0007`/`0008` story files resolved through the game's `storySoundCandidates` normalization rules across `story_se`, `windemo_se`, `normal_se`, and `battle_se`.
- Win voices: all 67 `*_win.txt` readable files parsed in three observed formats: `.adx`-named voice rows, legacy tab rows without voice filenames, and multiline quote headers.
- BGM: `Bgm/bgm.txt` parsed section-by-section, preserving commented-out `//File` candidates and active overrides; `BP <index>` references in story scripts are counted per track.
- Durations are decoded directly from WAV `fmt `/`data` chunks and Ogg Vorbis identification headers plus final-page granule positions.
- Runtime code anchors: `FUN_0041c330` (SeList loader), `FUN_004dd5d0` (`bgm.txt` parser), `FUN_004dda10` (normal `SE%03d` loader), `FUN_004ddc40` (stream BGM start), `FUN_00483b20` (win screen starts `BGM_098`).

## Audio Accounting

| Domain | Files | Referenced | Unreferenced | Parsed duration | Total duration | Median | Total bytes |
|---|---:|---:|---:|---:|---:|---:|---:|
| `battle_se` | 3,615 | 3,233 | 382 | 3,615 | 4,271.1s (1.19h) | 0.88s | 153,355,993 |
| `story_se` | 2,228 | 2,173 | 55 | 2,228 | 16,873.6s (4.69h) | 7.54s | 117,119,519 |
| `windemo_se` | 798 | 625 | 173 | 798 | 8,277.6s (2.30h) | 9.82s | 68,310,502 |
| `normal_se` | 80 | 80 | 0 | 80 | 62.7s (0.02h) | 0.70s | 2,767,144 |
| `bgm` | 74 | 73 | 1 | 74 | 6,104.0s (1.70h) | 79.06s | 98,489,543 |

- Inventory rows: **6,795** (matches manifest audio records **6,795**).
- Voice-domain assets (battle/story/windemo): **6,641**.
- SEList banks: **45**; active mappings **4,422**; resolved **4,421**; missing **1**; disabled/commented **323**.
- Story SE references: **3,961** across **338** scripts; unique stems **2,177**; missing **4**.
- Win quotes: **1,638** rows across **67** files; voice-backed `.adx` rows **1,581**; resolved **1,577**; placeholders **4**; missing real assets **0**.
- BGM: **78** sections, **78** active entries, **78** resolved entries, **73** unique referenced OGGs; **356** `BP` script references across **10** indices.

## SEList Banks and Character Voice Ownership

| Bank | Slot | Character | Active | Resolved | Missing | Disabled | Archive | Note |
|---|---:|---|---:|---:|---:|---:|---|---|
| `akaakiha` | 13 | AKAAKIHA | 98 | 98 | 0 | 2 | 0002.p | Base voice bank for Aka Akiha |
| `akiha` | 03 | AKIHA | 86 | 86 | 0 | 9 | 0002.p | Base voice bank for Akiha |
| `aoko` | 22 | AOKO | 113 | 113 | 0 | 38 | 0002.p | Base voice bank for Aoko |
| `arc` | 01 | ARC | 131 | 131 | 0 | 13 | 0002.p | Base voice bank for Arcueid |
| `b_akiha` | 53 | B_AKIHA | 86 | 86 | 0 | 9 | 0002.p | Boss-rush Akiha voice bank |
| `b_aoko` | 56 | B_AOKO | 113 | 113 | 0 | 38 | 0002.p | Boss-rush Aoko voice bank |
| `b_arc` | - | B_ARC | 91 | 91 | 0 | 0 | 0002.p | Boss/alternate Arcueid bank (not a charaselect slot) |
| `b_Hermes` | - | B_HERMES | 46 | 46 | 0 | 0 | 0002.p | Boss Hermes/Osiris battle bank |
| `b_kohaku_m` | - | B_KOHAKU_M | 88 | 88 | 0 | 1 | 0002.p | Boss Kohaku_M component bank |
| `b_m_hisui_p` | - | B_M_HISUI_P | 18 | 18 | 0 | 3 | 0002.p | Boss Mech-Hisui P component bank |
| `b_miyako` | 54 | B_MIYAKO | 82 | 82 | 0 | 0 | 0002.p | Boss-rush Miyako voice bank |
| `b_ryougi` | - | B_RYOUGI | 143 | 142 | 1 | 4 | 0002.p | Boss/alternate Ryougi voice bank |
| `b_warakia` | 55 | B_WARAKIA | 86 | 86 | 0 | 3 | 0002.p | Boss-rush Warakia voice bank |
| `b_wlen` | 57 | B_WLEN | 99 | 99 | 0 | 1 | 0002.p | Boss-rush White Len voice bank |
| `ciel` | 02 | CIEL | 109 | 109 | 0 | 15 | 0002.p | Base voice bank for Ciel |
| `g_akiha` | 16 | G_AKIHA | 53 | 53 | 0 | 0 | 0002.p | Giant Akiha voice bank |
| `Hermes` | 32 | HERMES | 46 | 46 | 0 | 0 | 0002.p | Hermes/Osiris bank |
| `hisui` | 05 | HISUI | 118 | 118 | 0 | 48 | 0002.p | Base voice bank for Hisui |
| `kishima` | 28 | KISHIMA | 111 | 111 | 0 | 3 | 0002.p | Kishima Kouma voice bank |
| `kohaku_m` | - | KOHAKU_M | 130 | 130 | 0 | 3 | 0002.p | Kohaku_M component bank for composite fighter |
| `kohaku` | 06 | KOHAKU | 133 | 133 | 0 | 9 | 0002.p | Base voice bank for Kohaku |
| `len` | 18 | LEN | 15 | 15 | 0 | 11 | 0002.p | Base voice bank for Len |
| `m_hisui_m` | - | M_HISUI_M | 146 | 146 | 0 | 3 | 0002.p | Mech-Hisui M component bank for Mech & Neco |
| `m_hisui_p` | - | M_HISUI_P | 52 | 52 | 0 | 9 | 0002.p | Mech-Hisui P component bank for Mech & Kohaku |
| `m_hisui` | 14 | M_HISUI | 84 | 84 | 0 | 9 | 0002.p | Mech-Hisui base voice bank |
| `miyako` | 08 | MIYAKO | 91 | 91 | 0 | 1 | 0002.p | Base voice bank for Miyako |
| `nanaya` | 15 | NANAYA | 96 | 96 | 0 | 2 | 0002.p | Nanaya Shiki voice bank |
| `nechaos` | 25 | NECHAOS | 115 | 115 | 0 | 1 | 0002.p | Neco & Mech-Hisui combination bank |
| `neco_p` | - | NECO_P | 107 | 107 | 0 | 2 | 0002.p | Neco P component bank |
| `neco` | 20 | NECO | 96 | 96 | 0 | 2 | 0002.p | Neco-Arc voice bank |
| `nero` | 10 | NERO | 86 | 86 | 0 | 3 | 0002.p | Nero Chaos voice bank |
| `p_arc_D` | - | P_ARC_D | 0 | 0 | 0 | 0 | 0002.p | Princess Arc companion/dummy bank |
| `p_arc` | 51 | P_ARC | 174 | 174 | 0 | 4 | 0002.p | Princess Arcueid voice bank |
| `P_ciel` | 19 | P_CIEL | 148 | 148 | 0 | 2 | 0002.p | Powered Ciel voice bank |
| `ries` | 30 | RIES | 122 | 122 | 0 | 0 | 0002.p | Riesbyfe voice bank |
| `roa` | 31 | ROA | 114 | 114 | 0 | 1 | 0002.p | Roa voice bank |
| `ryougi` | 33 | RYOUGI | 142 | 142 | 0 | 5 | 0002.p | Ryougi Shiki voice bank |
| `s_akiha` | 29 | S_AKIHA | 125 | 125 | 0 | 30 | 0002.p | Sion/Akiha shared story bank |
| `satsuki` | 17 | SATSUKI | 104 | 104 | 0 | 3 | 0002.p | Satsuki Yumizuka voice bank |
| `shiki` | 07 | SHIKI | 109 | 109 | 0 | 9 | 0002.p | Tohno Shiki voice bank |
| `sion` | 00 | SION | 107 | 107 | 0 | 3 | 0002.p | Sion Eltnam Atlasia voice bank |
| `v_sion` | 11 | V_SION | 87 | 87 | 0 | 14 | 0002.p | Vampire Sion voice bank |
| `warakia` | 09 | WARAKIA | 91 | 91 | 0 | 3 | 0002.p | Warakia voice bank |
| `warc` | 12 | WARC | 89 | 89 | 0 | 4 | 0002.p | Warcueid voice bank |
| `wlen` | 23 | WLEN | 142 | 142 | 0 | 3 | 0002.p | White Len voice bank |

### Missing Active SeList Targets

| Bank | Cue | Stem | Note | Line | SeList |
|---|---:|---|---|---:|---|
| `b_ryougi` | 243 | `ryougi_SE_AD2` | ＡＤのシュバシュバ | 157 | `data/b_ryougi_SeList.txt` |

This single missing reference (`b_ryougi` cue 243 `ryougi_SE_AD2`) is retained as an observed retail data gap; its note says it is the AD shuba-shuba effect, but no matching WAV exists in the 3,615-file battle bank.

### Cue Category Distribution (resolved active mappings)

| Category | Mappings |
|---|---:|
| `air_recovery` | 17 |
| `annotated_other` | 2,829 |
| `attack_callout` | 145 |
| `damage_reaction` | 10 |
| `dash` | 55 |
| `dodge` | 50 |
| `ex_attack` | 140 |
| `guard` | 52 |
| `guard_crush` | 31 |
| `heat_activation` | 35 |
| `intro_or_win` | 97 |
| `ko_or_defeat` | 112 |
| `shield` | 147 |
| `throw` | 84 |
| `time_up` | 53 |
| `unannotated` | 542 |
| `wakeup` | 22 |

Categories are inferred from each mapping's Japanese/English `//` note with the keyword table in `tools/audio_metadata.py`; unannotated cues remain explicitly marked `unannotated`.

## Story Voice References

- Scanned scripts: **448**; scripts containing `SE`: **338**.
- Resolved references by target domain: `{"story_se": 3957}`.
- Unreferenced `se/story_se` files: **55** (kept in the inventory with exact reason).

### Missing Story SE Assets

| Script | Archive | Line | Stem | Preceding face | Dialogue preview |
|---|---|---:|---|---|---|
| `extracted/readable/text/0007/story/battle/shiki_boss_end.txt.utf8.txt` | 0007 | 97 | `Boss_E2AA50` | `FC 1 6 2` | あ、崩れる、足場崩れます！ キャー、はーなーしーてー！\ |
| `extracted/readable/text/0007/story/battle/shiki_boss_end.txt.utf8.txt` | 0007 | 231 | `Boss_E2AA51` | `FC 1 20 0` |  |
| `extracted/readable/text/0007/story/battle/shiki_boss_rash08.txt.utf8.txt` | 0007 | 88 | `Boss_S2AA081_082` | `FC 1 3 5` | ―――はい？\ |
| `extracted/readable/text/0007/story/battle/shiki_boss_rash08.txt.utf8.txt` | 0007 | 153 | `Boss_S2AA150` | `-` |  |

All four missing story references occur in Japanese `0007` boss scripts; no matching OGG exists under `story_se`, `windemo_se`, `normal_se`, or `battle_se`.

### Unreferenced Story Voice Samples

| Path | Character/pool inference | Duration | Reason |
|---|---|---:|---|
| `se/story_se/Arc_E0AA04.ogg` | ARC | 13.87s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Boss_S2AA081+082.ogg` | BOSS shared pool | 0.43s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Boss_S2AA081.ogg` | BOSS shared pool | 0.39s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Boss_S2AA082.ogg` | BOSS shared pool | 0.33s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Boss_S2AA103.ogg` | BOSS shared pool | 2.41s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Ciel_S0AA040.ogg` | CIEL | 4.46s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Hisui_E0AA01.ogg` | HISUI | 6.15s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/HisxKoh_E0AA11.ogg` | HISUI_AND_KOHAKU | 4.54s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/HisxKoh_E0AA12.ogg` | HISUI_AND_KOHAKU | 4.34s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/HisxKoh_E0AA13.ogg` | HISUI_AND_KOHAKU | 8.04s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/HisxKoh_E0AA14.ogg` | HISUI_AND_KOHAKU | 10.66s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Kishima_S0AA020_a.ogg` | KISHIMA | 4.79s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Kishima_S0AA037a.ogg` | KISHIMA | 10.43s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/M_Hisui_E0AA02_.ogg` | M | 8.36s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/M_Hisui_E0AA05_.ogg` | M | 15.71s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/M_Hisui_E0AA06.ogg` | M | 8.60s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/M_Hisui_E0AA07.ogg` | M | 6.19s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_E0CC00.ogg` | MECH_AND_NECO | 14.82s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_E0CC01.ogg` | MECH_AND_NECO | 11.17s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_E0CC04.ogg` | MECH_AND_NECO | 14.04s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_E0CC10.ogg` | MECH_AND_NECO | 13.03s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_S0CC004.ogg` | MECH_AND_NECO | 6.81s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_S0CC009.ogg` | MECH_AND_NECO | 10.39s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_S0CC010.ogg` | MECH_AND_NECO | 8.99s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_S0CC011.ogg` | MECH_AND_NECO | 6.25s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_S0CC015_a.ogg` | MECH_AND_NECO | 2.18s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_S0CC032.ogg` | MECH_AND_NECO | 10.20s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_S0CC032_1.ogg` | MECH_AND_NECO | 5.78s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_S0CC032t.ogg` | MECH_AND_NECO | 3.76s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/MekxNec_S0CC041_a.ogg` | MECH_AND_NECO | 0.79s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Nanaya_S0AA033a.ogg` | NANAYA | 11.35s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/NeChaos_B0AA039_e.ogg` | NECHAOS | 0.93s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/NeChaos_B2AA017_e.ogg` | NECHAOS | 0.82s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/NeChaos_B2AA018_e.ogg` | NECHAOS | 3.24s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/NeChaos_S2AA040+041a.ogg` | NECHAOS | 2.63s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/NeChaos_S2AA040.ogg` | NECHAOS | 2.61s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/NeChaos_S2AA041.ogg` | NECHAOS | 2.17s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Neco_S0AA000a.ogg` | NECO | 3.53s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Neco_S0AA013a.ogg` | NECO | 3.86s | No SE command in any 0007/0008 story script references this stem |
| `se/story_se/Neco_S0AA014a.ogg` | NECO | 9.00s | No SE command in any 0007/0008 story script references this stem |
| ... | | | 15 more in `catalog/voices.json` / `audio_inventory.csv` |

## Win Quotes and Win-Demo Voice

- Files: **67** (38 Japanese `0007`, 29 English `0008`); rows: **1,638**.
- Formats: `{"adx_voice": 1581, "legacy_tab_no_voice": 18, "multiline_no_voice": 39}`.
- Voice-backed `.adx` rows: **1,581**; unique stems: **627**; resolved rows: **1,577**.
- Placeholder tokens (`dammy`/`null`): **4**; genuinely missing voice assets: **0**; unparsed lines: **0**.
- Unreferenced `se/windemo_se` files: **173** (alternate/extra takes not named by active win-quote rows or `SE` commands).

### Placeholder Win-Quote Voice References

| File | Archive | Line | Speaker | Opponent | Token |
|---|---|---:|---|---:|---|
| `extracted/readable/text/0007/story/battle/akaakiha_win.txt.utf8.txt` | 0007 | 13 | AKAAKIHA | 7 | `dammy.adx` |
| `extracted/readable/text/0007/story/battle/len_win.txt.utf8.txt` | 0007 | 2 | LEN | 255 | `dammy.adx` |
| `extracted/readable/text/0007/story/battle/roa_win.txt.utf8.txt` | 0007 | 16 | ROA | 51 | `null.adx` |
| `extracted/readable/text/0008/story/battle/len_win.txt.utf8.txt` | 0008 | 2 | LEN | 255 | `dammy.adx` |

### Win-Quote Format Summary

| Format | Rows |
|---|---:|
| `adx_voice` | 1,581 |
| `legacy_tab_no_voice` | 18 |
| `multiline_no_voice` | 39 |

## BGM Registry

All **78** `[BGM_NNN]` sections from `Bgm/bgm.txt` are listed below. Commented-out `//File` candidates are preserved; active `File` lines override them (notably `BGM_055` disables `bgmme55` and points to `bgmme56`).

| BGM | File | Title / comment | Loop | Loop pos | Resolved | BP uses | Duration |
|---:|---|---|---:|---:|---|---:|---:|
| 000 | `bgmme00` | Blood Drain（オープニングテーマ）使わない | 0 | 0.000 | True | 0 | 64.9s |
| 001 | `bgmme01` | Encount（高層建築・シュライン） | 1 | 5.305 | True | 0 | 101.5s |
| 002 | `bgmme02` | Elegant Summer（遠野邸ホール・夜） | 1 | 4.675 | True | 0 | 75.5s |
| 003 | `bgmme03` | Troublesome Visitor（遠野邸ホール・異変） | 1 | 12.725 | True | 0 | 105.8s |
| 004 | `bgmme04` | Fearless（影絵の悪夢） | 1 | 19.124 | True | 0 | 67.1s |
| 005 | `bgmme05` | Noble Mind (遠野邸・正面入り口） | 1 | 0.000 | True | 0 | 56.5s |
| 006 | `bgmme06` | Stillness Dark（シュライン最上階・蒼月） | 1 | 0.000 | True | 0 | 112.0s |
| 007 | `bgmme07` | for Crimson Air（シュライン最上階・朱月） | 1 | 8.306 | True | 0 | 93.0s |
| 008 | `bgmme08` | Midnight Raider（無影公園） | 1 | 1.309 | True | 0 | 111.0s |
| 009 | `bgmme09` | PE-RI-CA（遠野家地下王国） | 1 | 0.000 | True | 0 | 101.7s |
| 010 | `bgmme10` | The theme of Arcueid（死角の辻） | 1 | 5.885 | True | 0 | 74.5s |
| 012 | `bgmme12` | Help Me!（食後のひととき） | 1 | 2.042 | True | 0 | 104.5s |
| 013 | `bgmme13` | The end of 1000 years（千年城ブリュンスタッド） | 1 | 5.335 | True | 0 | 90.7s |
| 016 | `bgmme16` | Stray cat（真夏の雪） | 1 | 1.688 | True | 0 | 67.9s |
| 017 | `bgmme17` | Lurk...（星空の辻） | 1 | 3.963 | True | 0 | 50.1s |
| 018 | `bgmme18` | Beat from "Melty Blood"（魔法使いの夜） | 1 | 1.076 | True | 0 | 83.8s |
| 019 | `bgmme19` | Fairy Tale transparently（夏に降る雪） | 1 | 8.014 | True | 0 | 136.0s |
| 020 | `bgmme20` | Wonderful boy（始まりの丘） | 1 | 8.603 | True | 0 | 111.4s |
| 021 | `bgmme21` | Basilica（主よ導き救い給え） | 1 | 10.736 | True | 0 | 64.2s |
| 022 | `bgmme22` | 戦え！　僕らのメカヒスイ！（遠野家秘密生産工場） | 1 | 9.176 | True | 0 | 54.4s |
| 023 | `bgmme23` | GCV2005（不思議な不気味な猫の王国） | 1 | 17.188 | True | 0 | 58.9s |
| 024 | `bgmme24` | Severe person（遠野邸・庭園） | 1 | 9.837 | True | 0 | 57.4s |
| 025 | `bgmme25` | Tenseness（遠野邸・螺旋書庫） | 1 | 2.146 | True | 0 | 58.7s |
| 026 | `bgmme26` | Blood heat!（狂王の森） | 1 | 4.786 | True | 0 | 62.4s |
| 027 | `bgmme27` | Obscure Zone（廃棄空間） | 1 | 6.400 | True | 0 | 57.6s |
| 028 | `bgmme28` | Modernism Street(不夜の賑わい） | 1 | 8.020 | True | 0 | 79.1s |
| 029 | `bgmme29` | Maze Walker（迷信の跡） | 1 | 7.110 | True | 0 | 49.8s |
| 030 | `bgmme30` | Silent Rumble（鬼と祠） | 1 | 4.444 | True | 0 | 57.8s |
| 031 | `bgmme31` | GCV2007 -Another Episode-（いまは滅び去った王国の詩） | 1 | 0.927 | True | 0 | 68.2s |
| 032 | `bgmme32` | GCV2008 -The Movie-（ジョージ映画村の惨劇） | 1 | 7.523 | True | 0 | 66.6s |
| 034 | `bgmme34` | World End Roar（終末劇場） | 1 | 8.026 | True | 0 | 104.0s |
| 035 | `bgmme35` | Need Speed（妄信の澱） | 1 | 5.999 | True | 0 | 66.0s |
| 036 | `bgmme36` | Truth from "Melty Blood"-（主は天にいまし） | 1 | 7.474 | True | 0 | 91.4s |
| 037 | `bgmme37` | Raven's Nest（空を照らす港） | 1 | 0.451 | True | 0 | 85.8s |
| 038 | `bgmme38` | Night Labyrinth（午前零時の逢瀬） | 1 | 7.115 | True | 0 | 64.0s |
| 039 | `bgmme39` | Strange Dreamer（午前零時の逢瀬） | 1 | 7.110 | True | 0 | 106.7s |
| 040 | `bgmme40` | Dimension Theory（逆螺旋暗黒航洞） | 1 | 7.319 | True | 0 | 110.2s |
| 041 | `bgmme41` | SAKURA-KOI-UTA（桜花繚乱） | 1 | 13.629 | True | 0 | 102.2s |
| 042 | `bgmme42` | Rhythmical Bustle（無人の街並み） | 1 | 6.436 | True | 0 | 90.7s |
| 043 | `bgmme43` | Primitive...（巨人の穴蔵） | 1 | 11.249 | True | 0 | 63.8s |
| 044 | `bgmme44` | Gigantic Power（巨人の穴蔵） | 1 | 33.600 | True | 0 | 133.9s |
| 045 | `bgmme45` | Good Morning One Scene（夜明けの静寂） | 1 | 7.384 | True | 0 | 66.5s |
| 046 | `bgmme46` | Uncommon Sense（新たな黎明） | 1 | 22.587 | True | 0 | 90.4s |
| 047 | `bgmme47` | 月隠れの間に（月光） | 1 | 7.384 | True | 0 | 96.0s |
| 048 | `bgmme16` | 16 | 1 | 1.688 | True | 0 | 67.9s |
| 049 | `bgmme09` | 9 | 1 | 0.000 | True | 0 | 101.7s |
| 050 | `bgmme50` | Nightmare Teller（開放） | 1 | 11.490 | True | 0 | 116.8s |
| 051 | `bgmme51` | GCV2009 -For the Future-（燃え上がるネコの森） | 1 | 1.477 | True | 0 | 70.7s |
| 052 | `bgmme37` | 37 | 1 | 0.451 | True | 0 | 85.8s |
| 053 | `bgmme53` | WABI-SABI Brand new Everyday（束の間の我が家） | 1 | 3.529 | True | 0 | 93.9s |
| 054 | `bgmme54` | Physical Style（ある結末） | 1 | 2.085 | True | 0 | 85.6s |
| 055 | `bgmme56` | O-sutra Hit（奉納殿六十四層）　※他の曲を設定 | 1 | 19.125 | True | 0 | 115.1s |
| 056 | `bgmme56` | O-sutra Hit（奉納殿六十四層） | 1 | 19.125 | True | 0 | 115.1s |
| 057 | `bgmme43` | 43と同じ？ | 1 | 11.249 | True | 0 | 63.8s |
| 058 | `bgmme58` | Ｇなアイツ(ver.2009)(Ｇの食卓）確認済 | 1 | 28.945 | True | 0 | 83.4s |
| 059 | `bgmme59` | 姫ステージ | 1 | 1.434 | True | 0 | 101.9s |
| 071 | `bgmme71` | Beginning!（会話１） | 1 | 0.950 | True | 37 | 29.4s |
| 072 | `bgmme72` | Very Slow Life（会話２） | 1 | 0.000 | True | 93 | 10.4s |
| 073 | `bgmme73` | Recollection（会話３） | 1 | 0.000 | True | 89 | 45.7s |
| 074 | `bgmme74` | Unprecedented（会話４） | 1 | 17.998 | True | 43 | 50.0s |
| 075 | `bgmme75` | Ambition（会話５） | 1 | 1.003 | True | 30 | 33.0s |
| 081 | `bgmme81` | Recalculation Interrupted Now...（NewChallenger) | 0 | 0.000 | True | 0 | 6.5s |
| 082 | `bgmme82` | Mortify?（コンティニュー） | 0 | 0.000 | True | 0 | 10.3s |
| 083 | `bgmme83` | Break Down（ゲームオーバー） | 0 | 0.000 | True | 0 | 7.3s |
| 084 | `bgmme84` | Curtain Rise（ＶＳ） | 0 | 0.000 | True | 0 | 10.4s |
| 085 | `bgmme85` | Across（NextStarge） | 0 | 0.000 | True | 0 | 8.5s |
| 086 | `bgmme86` | Vain Surface(オプション) | 1 | 6.884 | True | 0 | 27.5s |
| 090 | `bgmme90` |  | 0 | 0.000 | True | 32 | 92.9s |
| 101 | `bgmme90b` | Everlasting Destiny（エンディングテーマ１）セミロング | 0 | 0.000 | True | 0 | 195.0s |
| 102 | `bgmme90c` | Everlasting Destiny（エンディングテーマ１）ロング | 0 | 0.000 | True | 0 | 266.2s |
| 091 | `bgmme91` | Bad Discipline（エンディングテーマ２） | 0 | 0.000 | True | 8 | 88.7s |
| 092 | `bgmme92` | Again with you...（エンディングテーマ３）未使用 | 0 | 0.000 | True | 5 | 90.4s |
| 121 | `bgmme92b` | Again with you...（エンディングテーマ３）ロング 未使用 | 0 | 0.000 | True | 0 | 177.5s |
| 093 | `bgmme93` | 静寂のフォルティッシモ（エンディングテーマ４） | 0 | 0.000 | True | 15 | 90.9s |
| 131 | `bgmme93b` | 静寂のフォルティッシモ（エンディングテーマ４）ロング | 0 | 0.000 | True | 0 | 215.6s |
| 094 | `bgmme94` | wandering in torture（エンディングテーマ５） | 0 | 0.000 | True | 4 | 228.7s |
| 098 | `bgmme98` | Cinch!(勝利) | 1 | 1.776 | True | 0 | 8.9s |
| 099 | `bgmme99` | Actor's Anteroom(キャラクターセレクト) | 1 | 5.481 | True | 0 | 49.4s |

`bgmme55.ogg` exists in the archive but is not used by any active BGM section; it is classified `bgm_unreferenced_file` in the inventory.

## Normal SE and Code-Loaded Audio

- `se/normal_se`: **80** WAV files, loaded as `SE%03d.wav` by `FUN_004dda10`.
- Story scripts may also reference normal SE stems; resolved script references are included in `story_voice_references.csv` when their target domain is `normal_se`.
- `FUN_0041c330` loads `<owner>_SeList.txt` and resolves `se/battle_se/<stem>`; `FUN_004dd5d0` parses the BGM registry; `FUN_004ddc40` opens a BGM stream by numeric index (confirmed by the win screen calling it with `0x62` = `BGM_098`).

## Unreferenced Assets (Explicit Register)

| Domain | Count | Representative classification |
|---|---:|---|
| `battle_se` | 382 | battle_voice_unreferenced_by_selist (382) |
| `story_se` | 55 | story_voice_unreferenced (55) |
| `windemo_se` | 173 | windemo_voice_unreferenced (173) |
| `bgm` | 1 | bgm_unreferenced_file (1) |

Every unreferenced file is still present in `audio_inventory.csv` with `referenced=false` and a concrete `unreferenced_reason`; no audio file is silently dropped.

## Output Files

- `catalog/voices.json` - nested full index (banks, cues, story refs, win quotes, BGM, inventory, unreferenced lists).
- `catalog/voices_summary.json` - counts and integrity summary.
- `catalog/voices.csv` / `audio_inventory.csv` - flat voice asset and all-audio tables.
- `catalog/voice_banks.csv`, `battle_voice_cues.csv`, `story_voice_references.csv`, `win_quote_voice_index.csv`, `bgm_tracks.csv` - normalized tables for tooling.
