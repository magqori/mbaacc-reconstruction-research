# Phase 4 Fight Simulation

Phase 4 reconstructs a deterministic 60 Hz two-character fight simulation from
the retail configuration files, HA6 scripts, and Ghidra decompilation evidence.
The exit criterion is met: a two-character test stage runs deterministic rounds
with reproducible replays, hit/guard interactions, meter/heat state, KO,
timeout, double KO, and debug collision overlays.

## Runtime Modules

| Module | Responsibility |
|---|---|
| `src/fight-config.ts` | Parses live `data/_type.txt` (System + `Type_0..9`) and `data/vector.txt` (knockback vectors, hit reactions, hitstop table, screen-edge rebound); provides reaction/posture/hitstop selectors |
| `src/fight-input.ts` | 60 Hz fixed-step clock, direction/button input buffer, motion/command matching, replay recorder/serializer/hash/player, default arc move map |
| `src/fight-script.ts` | Compiles HA6 PSTR records into runtime state blocks with AF timing, AS pools/motion, AT attack data, EF/IF metadata, and fully resolved HR hit/hurt templates; `ScriptVm` steps states deterministically |
| `src/fight-simulation.ts` | `FighterSim` and `FightSimulation`: physics, pushboxes, hit detection, damage/red life, guard gauge/quality, meter/heat, hitstop, round state machine, snapshots, and state hash |
| `src/fight-debug.ts` | Builds overlay rectangles/markers for stage bounds, pushboxes, hurtboxes, hitboxes, and attack metadata; draws them to a Canvas 2D-like context |

All modules are browser-safe, have no DOM or Node dependencies, and are exported
through `src/index.ts`.

Phase 5 also fixes multi-attack hit-target lifecycle: `detectHits` now updates
the attacker's animation/state attack key before filtering non-attack states so
repeated uses of the same attack clear prior hit targets. The regression test
in `tests/game-shell.test.mjs` verifies repeated 5A hits and a passive-opponent
KO through the shell.

## Recovered Live Configuration

The executable loads `.\data\_Type.txt` in `FUN_004496c0` (line 65013) and
`.\data\vector.txt` in `FUN_0044ad30`/`FUN_0044acb0` (lines 66245 / 66219).
The live extracted files used by tests and simulation are:

- `extracted/raw/0002/data/_type.txt` — SHA-256
  `805079843205097f0f5c67fa85a9b37fa7ee81d072125dba653987e9764ad30e`
- `extracted/raw/0002/data/vector.txt` — SHA-256
  `21e94ef4ac299fa37d647f47bf35ba31b708e7653dce71c94eb2ba930c2116f3`

### `_Type.txt` System constants

| Key | Live value | Usage |
|---|---:|---|
| `FloatLimit` | 0.008 | Combo/float scaling constant |
| `FloatLimitHit` | 0 | Unused hit-index gate |
| `UkemiTime_StartVal` | 0.072 | Tech-recovery float compensation start |
| `UkemiTime_MinusVal` | 19 | Maximum tech-window reduction |
| `UkemiTime_LimitVal` | 4 | Minimum tech-window limit |
| `MC_PlusHoseiStart` | 0.16 | Defender meter correction start |
| `MC_PlusHoseiMax` | 40.0 | Meter correction cap |
| `MC_ChargeCntPlus` | 100 | Meter charge frame divisor |
| `MC_ChargePlus` | 50 | Meter charge value |
| `MC_ChargePlusMax` | 999 | Meter charge cap |
| `Value_000` | -50000 | Guard defense reset |
| `Value_005/006/007` | 10000 | Standing/crouching/air shield values |
| `Value_010/011` | 4000 / 7500 | Ground/air evade values |
| `Value_030/031/032` | -15000 / -15000 / -5000 | Shield success recovery |
| `Value_042/043/044` | -500 / -333 / -250 | Gauge charge recovery |

`FUN_004496c0` also establishes the `Type` record stride (`0xa4`) and field
assignments for `Type_0..9`. `parseTypeConfig` parses all ten live sections and
all 100 `Value_000..099` entries.

### Moon-style fields

`MoonStyleConfig` exposes every live key with defaults from the decompiled
parser: `SparkType`, `MagicCircuitMax`, `CircuitSpark`, `ReverseBeat`,
`AttackRatio_{BloodHeat,Heat,Max}`, `DefenceRatio_{BloodHeat,Heat,Max}`,
`MC_PlusVal`, `MC_GuardPlus`, `BloodHeat_HpPlus`, `Heat_HpPlus`,
`VSDamageVal`, `IsExGuard`, `IsExReduce`, `IsReduce`, `ShieldType`,
`ExShieldTime_{Stand,Crouch,Air}`, `ShieldKeepTime`, `ShieldCost`,
`GG_MaxVal/GG_HealVal/GG_HealPlusVal/GG_StopVal/GG_RecoverVal/GG_CorrectVal`,
`GQ_MaxVal/GQ_RecoverVal/GQ_StopVal`, `DamageVal_{Ground,Air,Crouch}`, and
`GuardVal_{Ground,Air,Crouch}`.

### `vector.txt`

`FUN_0044a680`/`FUN_0044a800` (lines 65964 / 66048) parse `0xac`-byte hit
reaction records:

- Header: `No`, 32-byte name, `VecCnt`, `UkemiTime`, `Prio`, `PrioAni`, `KoCheck`.
- Sub-entry (24 bytes): `VecNum`, `HitAni`, `GuardAni`, `Time`, `VecTime`, and
  decimal digit flags unpacked to bits.
- Knockback vector table: `id x y addX addY`.
- `FUN_0044adf0` reads the seven-entry hitstop table
  `[7, 9, 11, 1, 16, 30, 4]`.
- `FUN_0044ae50` reads screen-edge rebound values `520` and `520`.

The live parser yields 60 knockback vectors, 76 hit reactions, 7 hitstop
entries, and 520/520 rebound values. Reaction flags are exposed through
`HIT_REACTION_FLAG`: bit 0 wall rebound, bit 1 wall explosion, bit 2 landing
smoke, bit 3 disable overlap, bit 4 landing rebound end.

### Recovered hitbox/attack mapping

| Field | Meaning | Evidence |
|---|---|---|
| `ATHV[0..2]` | Hit reaction id for standing / air / crouching defender | `FUN_00470650` line 96082 uses defender posture index into `ATHV` and `DAT_0077c004` |
| `ATGV[0..2]` | Guard reaction id for standing / air / crouching defender | Same lookup branch when guarding; `vector.txt` GuardAni entries 17/18/19 |
| `ATGD` | Attack posture/hit mask (low 3 bits used as standing/air/crouch bits; high bits retained) | `FUN_00470650` bit test against posture; exact bit semantics remain Medium |
| `ATHE` | Hit and guard effect ids | `FUN_00470fc0` lines 467/487 index the 12-byte effect table by `ATHE[0]`, `ATHE[1]` |
| `ATSP` | Hitstop table index | `FUN_00470650` line 206 indexes `DAT_0077c008` by `ATSP` |
| `ATSN` / `ATGN` | Hitstop overrides | `FUN_00470650` lines 210-218 |
| `ATVV` | Packed `[ATGS, ATAT, ATKZ, ATCA]` | `FUN_004087a0` maps the four u16 values into offsets `0x48/0x44/0x4a/0x46` |
| `ATAT` | Total hit damage | Guard branch `>>3` chip and hit branch base value in `FUN_00470650`/`FUN_00470fc0` |
| `ATGS` | Permanent/red-life damage component | Hit branch second damage value; `FUN_00470fc0` updates red HP from both values |
| `ATKZ` | Guard gauge damage | `FUN_00467700` subtracts the value from guard gauge (`+0xc0`) |
| `ATCA` | Meter gain | `FUN_00470be0` feeds `ATCA` into `FUN_00476ce0` |
| `ATHS` / `ATHT` | Proration gate and per-hit combo float reduction | `FUN_004770f0` calls `FUN_00477020(ATHT)` when `ATHS != 0` and `ATF1` bit 4 is clear |
| `ATNG` | Non-guardable flag | `FUN_00470fc0` line 442 checks `AT+0x31` |
| `ATKK` | Attack kind (1 treated as throw/unblockable) | `FUN_00470fc0`/`FUN_00470650`; Medium |
| `ATSU` | Ukemi/tech window override | `FUN_00470e70` replaces reaction UkemiTime when `ATSU != 0` |
| `ATF1` bit 0 | Enables chip-damage branch | `FUN_00470650` guard branch + `FUN_00470fc0` half-chip `>>1` |
| `ATF1` bit 2 | Skip combo float reduction | `FUN_004770f0` |
| `ATF1` bit 4 | Proration enable flag | `FUN_004770f0` |
| `ATF1` bit 0x10000 / 0x8 / 0x20000 | Hitstop override gates, reaction selection, ukemi adjustment | `FUN_00470650`, `FUN_00470e70` |

## Recovered HA6 Runtime Semantics

### State blocks, AF frames, and transitions

`FUN_00409130` (line 7281) is the AF parser. It writes directly into the
0x54-byte state block:

- `AFGP` sprite group/index (`+0x00/+0x02`)
- `AFOF` offset X/Y (`+0x04/+0x08`)
- `AFD1..AFD9` durations 1..9 (`+0x0c`), `AFDL` custom duration
- `AFF1` / `AFF2` / `AFFL` frame continuation mode (`+0x0e`), `AFFE` flags (`+0x0f`)
- `AFJP` next animation id (`+0x10`), `AFJC` jump condition (`+0x12`), `AFCT`
  loop-count init (`+0x14`), `AFLP` loop target (`+0x16`)
- `AFZM` scale, `AFAX/Y/Z` rotations, `AFRG` color, `AFHK` hit flag, `AFAL`

`FUN_00461150` (line 84002) advances a state block after its duration:

- `AFF1` (`frameFlags == 1`) advances to the next state block in the same
  animation.
- `AFF2` (`frameFlags == 2`) jumps/loops using `AFLP`, `AFJP`, and `AFCT` with
  `AFFE` bits 2/4/8.
- No AFF flag finishes the animation and queues `AFJP` (or `current + AFJP`
  when `AFFE` bit 4 is set). Missing `AFJP` returns to idle animation 0.

`ScriptVm` implements those rules and is tested against retail `arc.HA6` 5A:
state durations `[1,1,1,1,4,3,2,2]`, total 15 frames, active state 4 for 4
frames (startup 4, active 4, recovery 7).

### AS pools and motion

`FUN_00408ba0` (line 6995) parses AS blocks into a 0x1c struct. `ASSM` shares an
earlier AS pool entry by index, which is how airborne state (`ASS1 = 1`,
`ASS2 = 2`) persists across state blocks without repeating `ASST`.

`FUN_00461cf0` (line 84622) applies motion on state-block entry using the 10-byte
`ASV0` motion record:

- `flags` high nibble controls X: `0x10` resets displacement/acceleration,
  nonzero adds X impulse and sets X acceleration/limit.
- `flags` low nibble controls Y: `1` resets displacement/acceleration, nonzero
  adds Y impulse and sets Y acceleration.
- `ASVX` sets flags `0x11` with all-zero values to stop motion.
- Pending knockback vector `+0x128/+0x130/+0x12c/+0x132` is applied after the
  AS reset on state entry.

Retail jump 35 state 2 yields flags `17` (`0x11`), X impulse `650`, Y impulse
-2600, X acceleration `0`, Y acceleration `140`. In the simulation this
produces a deterministic parabola with a ~178.6 px apex and clean landing.

### Physics and collision

`FUN_004620b0` (line 84801) establishes fixed-point world units of **1/128
pixel**:

- `+0x104` world X, `+0x108` world Y (ground at 0, negative is upward).
- `+0x118` per-tick X displacement, `+0x11c` Y displacement.
- `+0x120` X acceleration, `+0x122` Y acceleration.
- `+0x134/+0x13c` decaying knockback; AST0 orbital curve fields are parsed and
  retained but not yet simulated.
- Landing (`y > ground`) interpolates X through `FUN_00462010` (line 84757) and
  sets Y to 0; `FUN_00461c50`/`FUN_00462560` clamp stage X.

Hit/hurt boxes use `FUN_00419630` (line 23452):

- Raw HR coordinates are in pixels; when the state's sprite group is 0 they are
  doubled.
- Facing left mirrors X; world-space comparison is equivalent after the common
  camera offset cancels.
- Rectangles come from the combined PSTR HR template list: every `HRNM`/`HRAT`
  record is appended in file order, and `HRNS`/`HRAS` copy by that template
  index.

Across all 309 HA6 files, compilation resolves 103,611 HR templates and 300,461
`HRNS`/`HRAS` copies with zero unresolved indices.

## Damage, Guard, Meter, and Heat

The simulation uses the recovered live constants and AT fields:

- **Hit detection:** active `HRAT` hitboxes overlap victim `HRNM` hurtboxes
  (indices 1..N, with slot 0 fallback), subject to posture mask `ATGD & 7` and
  once-per-attack-state hit tracking.
- **Hit damage:** base `ATAT` (fallback `ATGS` or `(ATGD & 7) * 100`), multiplied
  by defender posture `DamageVal`, attacker `AttackRatio`/defender
  `DefenceRatio` for the defender's Heat mode, and combo `floatPct / 100`.
- **Red life:** `ATGS` reduces the red bar while `ATAT` reduces HP; red HP is
  clamped to `[HP, maxHP]` (`maxHP = 0x2c88 = 11400` from `DAT_0055ded8` set at
  line 27196).
- **Combo float:** `floatPct` starts at 100 and drops by `ATHT` per hit when
  `ATHS != 0` and `ATF1` bit 4 is clear, floored at 1.
- **Guard:** holding back relative to the opponent or holding Shield (`D`)
  guards unless `ATNG != 0`, `ATKK == 1`, guard gauge is empty, guard-broken, or
  attacking. Guard chip uses `ATAT >> 3` when `ATF1` bit 0 is set, then `>> 1`.
- **Guard gauge:** `ATKZ * GuardVal_posture` drains the gauge; recovery uses
  `GG_HealVal + GG_HealPlusVal * frames` after `GG_StopVal` expires and is
  clamped to `GG_MaxVal`. Guard break sets a `GG_RecoverVal` timer and blocks
  guard until recovered.
- **Guard quality:** blocking adds `ATHS / 100` scaled by existing quality up
  to `GQ_MaxVal`, holds for `GQ_StopVal`, then recovers by `GQ_RecoverVal`.
- **Meter:** hitting or guarding grants `ATCA * MC_PlusVal` when the style
  allows meter on guard (`MC_GuardPlus`); the defender gains a small recovery
  amount (`damage * 0.05`, Medium confidence). At `MagicCircuitMax` meter the
  fighter enters the 600-tick Heat state and subtracts `10000` (or `max / 3` for
  Full Moon style 1), matching `FUN_00476ce0`.
- **Heat recovery:** every 60 ticks the fighter recovers `Heat_HpPlus` or
  `BloodHeat_HpPlus` up to red HP, matching `FUN_00460030`/`FUN_00460090`.
- **Hitstop:** `resolveHitstopFrames` uses `vector.txt` table `[7,9,11,1,16,30,4]`
  indexed by `ATSP`, with `ATSN`/`ATGN` overrides, and freezes both fighters.
- **Reaction application:** `FUN_00472740` (line 97596) applies reaction
  `HitAni`/`GuardAni`, `Time` as stun, and the `vector.txt` row as an initial X/Y
  impulse plus X/Y acceleration; the simulation also applies the vector through
  AS state entry.

Confidence: the configuration parsers, HR resolution, hitbox overlap, status
flags, guard gauge, meter/heat, and reaction data are High confidence because
they are verified directly against live files and retail scripts. The exact
original x87 damage-scaling expression in `FUN_004772b0` and some effect-table
semantics are Medium confidence; the simulation implements deterministic
integer versions using the recovered constants and marks the row
`partially-verified` in `TRACEABILITY.csv`.

## Round State Machine and Replay

`FightSimulation` implements:

- Fixed 60 Hz ticks (`FIGHT_TICK_RATE`), configurable round timer (default 99
  seconds), best-of-N rounds (default 2 wins).
- Phases: `intro` -> `fighting` -> `ko` -> `roundEnd` -> next round or
  `matchEnd`.
- KO, double KO draw (no wins awarded), timeout winner/draw by HP comparison,
  per-round position/HP/guard reset, and meter carry-over by default
  (`resetMeterOnRound` configurable).
- Per-tick input buffers for both players, deterministic ordering (P1 then P2),
  and simultaneous trade detection before applying hits.
- Replay header/frames, FNV-1a 64-bit hash, JSON serialize/deserialize with
  mismatch rejection, and `ReplayPlayer` input replay.

`stateHash()` covers tick, round, phase, timer, wins, winner/draw, positions,
HP, red HP, meter, guard gauge/quality, heat/stun/hitstop, animation state,
frame, and move kind. A 240-tick scripted replay reproduces the exact same
snapshot and hash.

## Frame Data Validation

Frame data is validated from the retail HA6 IR and compiled runtime script
structures (not assumed from opcode names):

| Move | Source | State blocks | Durations | Total | Active states | Active frames |
|---|---|---:|---|---:|---|---:|
| Arc `5A` (`id 1`) | `arc.HA6` | 8 | `[1,1,1,1,4,3,2,2]` | 15 | `[4]` | 4 |
| Arc `5B` (`id 2`) | `arc.HA6` | 35 | — | 77 | `[7,8,23,24]` | 10 |
| Arc `5C` (`id 3`) | `arc.HA6` | 26 | — | 85 | `[7,24]` | 6 |
| Arc forward jump (`id 35`) | `arc.HA6` | 29 | — | 57 | none | 0 |
| Arc forward dash (`id 46`) | `arc.HA6` | 50 | — | 106 | none | 0 |

Full-corpus compile statistics across all 309 HA6 files:

- 309,000 animations
- 241,329 state blocks
- 1,722,685 total frame ticks
- 17,261 attack states, 83,929 active frames
- 103,611 HR templates, 31,293 resolved hitbox slots, 372,779 resolved hurtbox slots
- 300,461 `HRNS`/`HRAS` copies with 0 unresolved source indices

The simulation tests also verify retail 5A produces one hit at tick 5 for 300
damage / 150 red damage, 7-frame hitstop, posture-selected reaction 0 vs 50,
guard gauge `8000 -> 7950`, guard quality `0.75`, guard break, meter `300`,
and Heat activation at 30,000 meter.

## Debug Overlay

`buildFightDebugOverlay` returns:

- stage bounds rectangle,
- pushboxes, hurtboxes, and active hitboxes in world units,
- player status markers (HP, meter, stun, hitstop),
- active attack metadata (`animationId`, `stateIndex`, `CompiledAttack`,
  hitbox count),
- vertical world range for rendering.

`drawFightDebugOverlay` draws the overlay into any Canvas 2D-like context using
`mapWorldToCanvas`. Both APIs are verified with a mock context.

## Verification

```powershell
npm --prefix reconstruction test
npm --prefix reconstruction run verify
```

Latest test run: **76 tests, 76 pass** (17 in `tests/fight.test.mjs`). The full
corpus verifier still checks all 47,727 PNGs and all 11,420 raw files.

## Remaining Limits

- The exact x87 floating-point damage expression in `FUN_004772b0` is not fully
  recoverable from Ghidra pseudocode; the integer formula uses the recovered
  constants and is exercised by deterministic tests (Medium confidence).
- `ATGD` low bits are treated as standing/air/crouch posture bits; high-bit
  guard/attribute semantics remain Medium.
- `ATHS`/`ATHT` combo-float handling and guard-quality accumulation are
  recovered structurally but their exact live-game coefficients remain Medium.
- AST0 orbital motion fields are parsed and retained but not yet integrated into
  per-tick physics.
- EF block visual/audio spawning, projectile/effect physics, BGM/SE cue events,
  and per-character command-file move tables (`data/old/*_c.txt`) are not yet
  executed by the fight simulation; the default move map uses arc.HA6 ids for
  the test stage.
- Stage bounds default to the recovered 0x16d00 scroll width centered on the
  test stage; binding per-stage bgmake/camera limits belongs to content work.
