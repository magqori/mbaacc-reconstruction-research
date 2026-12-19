import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ARC_DEFAULT_MOVE_MAP,
  DEFAULT_FIGHT_RULES,
  DEFAULT_STAGE_BOUNDS,
  FIGHT_MAX_HP,
  FightSimulation,
  FixedStepClock,
  INPUT_BUTTON,
  InputBuffer,
  ReplayPlayer,
  ReplayRecorder,
  ScriptVm,
  buildFightDebugOverlay,
  canAttackPosture,
  compileHa6Character,
  createCharacterFromAnimationSet,
  deserializeReplay,
  directionFromAxes,
  directionVector,
  drawFightDebugOverlay,
  extractHa6Animations,
  frameDataSummary,
  hashReplayData,
  isBackDirection,
  isDownDirection,
  isForwardDirection,
  isUpDirection,
  makeInput,
  mapWorldToCanvas,
  matchCommand,
  mergeHa6Layers,
  parseFightConfig,
  parseHa6,
  parseTypeConfig,
  parseVectorConfig,
  postureIndexFromAirState,
  resolveHitReaction,
  resolveHitstopFrames,
  resolveMoveInput,
  scaledRect,
  selectHitReactionId,
  selectReactionEntry,
  serializeReplay,
  HIT_REACTION_FLAG,
} from '../dist/index.js';
import { readProjectJson, readRaw } from './helpers.mjs';

const TYPE_BYTES = readRaw('0002/data/_type.txt');
const VECTOR_BYTES = readRaw('0002/data/vector.txt');
const ARC_HA6_BYTES = readRaw('0002/data/arc.HA6');
const FIGHT_CONFIG = parseFightConfig(TYPE_BYTES, VECTOR_BYTES);
const ARC_HA6 = parseHa6(ARC_HA6_BYTES);
const ARC_CHARACTER = compileHa6Character(ARC_HA6);

test('layered HA6 merge keeps base idle/walk/guard data while applying style overrides', () => {
  const layers = ['sion.HA6', 'sion_r.HA6', 'sion_0.HA6', 'sion_0_r.HA6']
    .map((file) => parseHa6(readRaw(`0002/data/${file}`)));
  const merged = mergeHa6Layers(layers);
  const animations = extractHa6Animations(merged);
  assert.ok(animations.byId.get(0).frameCount > 0);
  assert.ok(animations.byId.get(10).frameCount > 0);
  assert.ok(animations.byId.get(17).frameCount > 0);
  const character = compileHa6Character(merged);
  const simulation = new FightSimulation({
    p1: { character, styleIndex: 0 },
    p2: { character, styleIndex: 0 },
    config: FIGHT_CONFIG,
    rules: { ...TEST_RULES },
  });
  const startX = simulation.snapshot().fighters[0].x;
  for (let tick = 0; tick < 8; tick += 1) {
    simulation.step([makeInput(6, 0), makeInput(5, 0)]);
  }
  assert.ok(simulation.snapshot().fighters[0].x > startX);
  simulation.step([makeInput(5, INPUT_BUTTON.D), makeInput(5, 0)]);
  assert.equal(simulation.snapshot().fighters[0].currentKind, 'guard');
});

const TEST_RULES = {
  introTicks: 0,
  koTicks: 2,
  roundEndTicks: 5,
  roundsToWin: 2,
};

function makeRetailSim(overrides = {}) {
  const simulation = new FightSimulation({
    p1: { character: ARC_CHARACTER, styleIndex: 0 },
    p2: { character: ARC_CHARACTER, styleIndex: 0 },
    config: FIGHT_CONFIG,
    rules: { ...TEST_RULES, ...(overrides.rules ?? {}) },
  });
  simulation.fighters[0].x = simulation.fighters[1].x - 70 * 128;
  simulation.fighters[0].prevX = simulation.fighters[0].x;
  return simulation;
}

test('fight _Type.txt parser matches live system and moon-style values', () => {
  const parsed = parseTypeConfig(TYPE_BYTES);
  assert.equal(parsed.styles.length, 10);
  assert.equal(parsed.system.floatLimit, 0.008);
  assert.equal(parsed.system.floatLimitHit, 0);
  assert.equal(parsed.system.ukemiTimeStartVal, 0.072);
  assert.equal(parsed.system.ukemiTimeMinusVal, 19);
  assert.equal(parsed.system.ukemiTimeLimitVal, 4);
  assert.equal(parsed.system.mcPlusHoseiStart, 0.16);
  assert.equal(parsed.system.mcPlusHoseiMax, 40);
  assert.equal(parsed.system.mcChargeCntPlus, 100);
  assert.equal(parsed.system.mcChargePlus, 50);
  assert.equal(parsed.system.mcChargePlusMax, 999);
  assert.equal(parsed.system.values.length, 100);
  assert.equal(parsed.system.values[0], -50000);
  assert.equal(parsed.system.values[5], 10000);
  assert.equal(parsed.system.values[30], -15000);
  assert.equal(parsed.system.values[44], -250);

  const crescent = parsed.styles[0];
  assert.equal(crescent.sparkType, 0);
  assert.equal(crescent.magicCircuitMax, 30000);
  assert.equal(crescent.circuitSpark, 1);
  assert.equal(crescent.reverseBeat, 1);
  assert.deepEqual(crescent.attackRatio, { bloodHeat: 1.13, heat: 1.07, max: 1 });
  assert.deepEqual(crescent.defenceRatio, { bloodHeat: 0.85, heat: 0.9, max: 1 });
  assert.equal(crescent.mcPlusVal, 1);
  assert.equal(crescent.mcGuardPlus, true);
  assert.equal(crescent.bloodHeatHpPlus, 20);
  assert.equal(crescent.heatHpPlus, 12);
  assert.equal(crescent.vsDamageVal, 0.98);
  assert.equal(crescent.isExGuard, true);
  assert.equal(crescent.shieldCost, 20);
  assert.equal(crescent.ggMaxVal, 8000);
  assert.equal(crescent.ggHealVal, 2.5);
  assert.equal(crescent.ggHealPlusVal, 0.02);
  assert.equal(crescent.ggStopVal, 420);
  assert.equal(crescent.ggRecoverVal, 180);
  assert.equal(crescent.ggCorrectVal, 1);
  assert.equal(crescent.gqMaxVal, 2);
  assert.equal(crescent.gqRecoverVal, 0.001);
  assert.equal(crescent.gqStopVal, 30);
  assert.deepEqual(crescent.damageVal, { ground: 1, air: 0.88, crouch: 1.08 });
  assert.deepEqual(crescent.guardVal, { ground: 1, air: 2, crouch: 1.5 });

  const full = parsed.styles[1];
  assert.equal(full.reverseBeat, 0);
  assert.equal(full.mcPlusVal, 0.9);
  assert.equal(full.shieldCost, 100);
  assert.equal(full.shieldKeepTime, 25);
  assert.equal(full.ggMaxVal, 7000);
  assert.equal(full.ggCorrectVal, 0.8);
  assert.equal(full.gqMaxVal, 1.7);

  const half = parsed.styles[2];
  assert.equal(half.magicCircuitMax, 20000);
  assert.equal(half.mcPlusVal, 0.7);
  assert.equal(half.ggMaxVal, 10500);
  assert.equal(half.ggHealVal, 5);
  assert.equal(half.gqMaxVal, 3);
  assert.equal(half.gqStopVal, 300);

  const halfV1 = parsed.styles[8];
  assert.equal(halfV1.mcPlusVal, 1.4);
  assert.equal(halfV1.vsDamageVal, 1.1);
  assert.equal(halfV1.gqMaxVal, 1.5);
  assert.equal(halfV1.gqStopVal, 60);

  const boss = parsed.styles[9];
  assert.deepEqual(boss.attackRatio, { bloodHeat: 1.2, heat: 1.1, max: 1.1 });
  assert.deepEqual(boss.defenceRatio, { bloodHeat: 0.88, heat: 0.95, max: 0.95 });
  assert.equal(boss.mcPlusVal, 0.4);
  assert.equal(boss.bloodHeatHpPlus, 30);
  assert.equal(boss.heatHpPlus, 15);
  assert.equal(boss.ggMaxVal, 10000);
  assert.equal(boss.shieldCost, 10);
});

test('fight vector.txt parser matches knockback, reactions, hitstop, and rebound data', () => {
  const parsed = parseVectorConfig(VECTOR_BYTES);
  assert.equal(parsed.knockbackVectors.size, 60);
  assert.equal(parsed.hitReactions.size, 76);
  assert.deepEqual(parsed.knockbackVectors.get(0), { id: 0, x: 900, y: 0, addX: -70, addY: 0 });
  assert.deepEqual(parsed.knockbackVectors.get(6), { id: 6, x: 100, y: -1200, addX: 0, addY: 150 });
  assert.deepEqual(parsed.hitstop, [7, 9, 11, 1, 16, 30, 4]);
  assert.deepEqual(parsed.screenEdgeRebound, { normal: 520, down: 520 });

  const headWeak = parsed.hitReactions.get(0);
  assert.equal(headWeak.name, '頭やられ弱');
  assert.equal(headWeak.vecCount, 1);
  assert.equal(headWeak.entries.length, 1);
  assert.deepEqual(headWeak.entries[0], {
    vecNum: 0,
    hitAni: 900,
    guardAni: 17,
    time: 14,
    vecTime: 14,
    flagDigits: 0,
    flags: 0,
  });

  const sideways = parsed.hitReactions.get(9);
  assert.equal(sideways.entries[0].flags & HIT_REACTION_FLAG.wallRebound, HIT_REACTION_FLAG.wallRebound);
  assert.equal(sideways.entries[0].flags & HIT_REACTION_FLAG.disableOverlap, HIT_REACTION_FLAG.disableOverlap);

  const bounce = parsed.hitReactions.get(62);
  assert.equal(bounce.vecCount, 2);
  assert.equal(bounce.entries.length, 2);
  assert.equal(bounce.entries[0].vecNum, 13);
  assert.equal(bounce.entries[1].vecNum, 11);

  const ukemi = parsed.hitReactions.get(90);
  assert.equal(ukemi.entries[0].hitAni, 31);
  assert.equal(ukemi.entries[0].flags, 24);

  const attack = { atgd: 5, athv: [0, 8, 50], atgv: [0, 60, 50] };
  assert.equal(postureIndexFromAirState(0), 0);
  assert.equal(postureIndexFromAirState(1), 1);
  assert.equal(postureIndexFromAirState(2), 2);
  assert.equal(canAttackPosture(attack, 0), true);
  assert.equal(canAttackPosture(attack, 1), false);
  assert.equal(canAttackPosture(attack, 2), true);
  assert.equal(selectHitReactionId(attack, 0, false), 0);
  assert.equal(selectHitReactionId(attack, 1, false), 8);
  assert.equal(selectHitReactionId(attack, 2, false), 50);
  assert.equal(selectHitReactionId(attack, 0, true), 0);
  assert.equal(selectHitReactionId(attack, 1, true), 60);
  assert.equal(selectHitReactionId(attack, 2, true), 50);
  assert.equal(selectReactionEntry(bounce, 1).vecNum, 11);
  assert.equal(resolveHitReaction(FIGHT_CONFIG, 0).id, 0);
  assert.equal(resolveHitReaction(FIGHT_CONFIG, 999).id, 0);
  assert.equal(resolveHitstopFrames(FIGHT_CONFIG, { atsp: 0, atsn: 0, atgn: 0, atf1: 0 }), 7);
  assert.equal(resolveHitstopFrames(FIGHT_CONFIG, { atsp: 2, atsn: 0, atgn: 0, atf1: 0 }), 11);
  assert.equal(resolveHitstopFrames(FIGHT_CONFIG, { atsp: 2, atsn: 20, atgn: 0, atf1: 0 }), 20);
  assert.equal(resolveHitstopFrames(FIGHT_CONFIG, { atsp: 2, atsn: 0, atgn: 15, atf1: 0x10000 }, 0), 15);
  assert.equal(resolveHitstopFrames(FIGHT_CONFIG, { atsp: 2, atsn: 0, atgn: 15, atf1: 0x10000 }, 1), 11);
});

test('input buffer, command matching, and fixed-step clock are deterministic', () => {
  assert.equal(directionFromAxes(true, false, false, false), 8);
  assert.equal(directionFromAxes(false, true, false, false), 2);
  assert.equal(directionFromAxes(false, false, true, false), 4);
  assert.equal(directionFromAxes(false, false, false, true), 6);
  assert.equal(directionFromAxes(true, false, false, true), 9);
  assert.equal(directionFromAxes(false, true, true, false), 1);
  assert.equal(directionFromAxes(false, false, false, false), 5);
  assert.equal(directionFromAxes(true, true, true, true), 5);
  assert.deepEqual(directionVector(8), { x: 0, y: 1 });
  assert.deepEqual(directionVector(2), { x: 0, y: -1 });
  assert.deepEqual(directionVector(6), { x: 1, y: 0 });
  assert.equal(isUpDirection(8), true);
  assert.equal(isDownDirection(2), true);
  assert.equal(isForwardDirection(6, 1), true);
  assert.equal(isBackDirection(6, -1), true);
  assert.equal(isForwardDirection(4, -1), true);

  const buffer = new InputBuffer(32);
  buffer.push(makeInput(5, 0), 0);
  buffer.push(makeInput(2, 0), 1);
  buffer.push(makeInput(3, 0), 2);
  buffer.push(makeInput(6, INPUT_BUTTON.A), 3);
  assert.equal(buffer.length, 4);
  assert.equal(buffer.pressed(INPUT_BUTTON.A), true);
  assert.equal(buffer.held(INPUT_BUTTON.A), true);
  assert.equal(buffer.heldFrames(INPUT_BUTTON.A), 1);
  assert.equal(buffer.hasMotion('236', 4), true);
  assert.equal(buffer.hasMotion('214', 4), false);
  assert.equal(buffer.hasMotion('236', 1), false);
  assert.equal(matchCommand(buffer, [
    { id: 'qcf-a', motion: '236', buttons: INPUT_BUTTON.A, priority: 1 },
  ])?.command.id, 'qcf-a');
  buffer.push(makeInput(6, 0), 4);
  assert.equal(buffer.released(INPUT_BUTTON.A), true);
  assert.equal(buffer.directionHeldFrames(6), 2);

  const clock = new FixedStepClock(60, 2);
  let ticks = 0;
  assert.equal(clock.advance(1 / 120, () => { ticks += 1; }), 0);
  assert.equal(ticks, 0);
  assert.equal(clock.advance(1 / 120, () => { ticks += 1; }), 1);
  assert.equal(ticks, 1);
  assert.equal(clock.tick, 1);
  assert.equal(clock.advance(1, () => { ticks += 1; }), 2);
  assert.equal(ticks, 3);
  assert.equal(clock.tick, 3);
  assert.throws(() => clock.advance(-1, () => {}), /invalid elapsed time/);
  const resetClock = new FixedStepClock(30, 4);
  resetClock.reset(100);
  assert.equal(resetClock.tick, 100);
  assert.equal(resetClock.advance(1 / 30, () => {}), 1);
});

test('replay recording, hashing, serialization, and playback round-trip', () => {
  const header = {
    version: 1,
    tickRate: 60,
    stage: 'test-stage',
    p1Character: 'arc',
    p2Character: 'arc',
    p1Style: 0,
    p2Style: 0,
    roundsToWin: 2,
    roundSeconds: 99,
    seed: 1234,
    configHash: 'retail-config',
  };
  const recorder = new ReplayRecorder(header);
  const frames = [];
  for (let tick = 1; tick <= 8; tick += 1) {
    const p1 = makeInput(tick % 2 === 0 ? 2 : 5, tick === 3 ? INPUT_BUTTON.A : 0);
    const p2 = makeInput(6, 0);
    frames.push(recorder.record(tick, p1, p2));
  }
  const replay = recorder.finish();
  assert.equal(replay.frames.length, 8);
  assert.equal(replay.hash, hashReplayData(header, frames));
  assert.match(replay.hash, /^[0-9a-f]{16}$/);
  const serialized = serializeReplay(replay);
  const loaded = deserializeReplay(serialized);
  assert.equal(loaded.hash, replay.hash);
  assert.deepEqual(loaded.frames, replay.frames);
  const player = new ReplayPlayer(loaded);
  assert.deepEqual(player.inputAt(1), [replay.frames[0].p1, replay.frames[0].p2]);
  assert.deepEqual(player.inputAt(3), [replay.frames[2].p1, replay.frames[2].p2]);
  assert.equal(player.done, false);
  assert.deepEqual(player.inputAt(8), [replay.frames[7].p1, replay.frames[7].p2]);
  assert.equal(player.done, true);
  const tampered = JSON.parse(serialized);
  tampered.hash = '0000000000000000';
  assert.throws(() => deserializeReplay(JSON.stringify(tampered)), /hash mismatch/);
});

test('retail HA6 compiler resolves AS pools, frame timing, hitboxes, and hurtboxes', () => {
  assert.equal(ARC_CHARACTER.animations.length, 1000);
  assert.equal(ARC_CHARACTER.duplicateRecordCount, 0);
  const standingWeak = ARC_CHARACTER.byId.get(1);
  assert.equal(standingWeak.name, '立ち弱攻撃');
  assert.deepEqual(standingWeak.frameDurations, [1, 1, 1, 1, 4, 3, 2, 2]);
  assert.equal(standingWeak.totalFrames, 15);
  assert.equal(standingWeak.hrTemplateCount, 7);
  const frameData = frameDataSummary(standingWeak);
  assert.deepEqual(frameData.activeStates, [4]);
  assert.equal(frameData.activeFrames, 4);
  assert.equal(frameData.totalFrames, 15);

  const attackState = standingWeak.stateBlocks[4];
  assert.equal(attackState.duration, 4);
  assert.equal(attackState.hasAs, true);
  assert.equal(attackState.attack.atgd, 5);
  assert.deepEqual(attackState.attack.athv, [0, 8, 50]);
  assert.deepEqual(attackState.attack.atgv, [0, 60, 50]);
  assert.equal(attackState.attack.atgs, 150);
  assert.equal(attackState.attack.atat, 300);
  assert.equal(attackState.attack.atkz, 50);
  assert.equal(attackState.attack.atca, 300);
  assert.equal(attackState.attack.atsp, 0);
  assert.equal(attackState.hurtboxes.length, 4);
  assert.equal(attackState.hurtboxes.every((rect) => rect !== null), true);
  assert.deepEqual(attackState.hurtboxes[0], { x1: -12, y1: -96, x2: 13, y2: 0 });
  assert.deepEqual(attackState.hitboxes[0], { x1: 23, y1: -83, x2: 62, y2: -60 });
  assert.deepEqual(attackState.hitboxes[1], { x1: 22, y1: -70, x2: 33, y2: -44 });

  const jump = ARC_CHARACTER.byId.get(35);
  assert.equal(jump.stateBlocks[2].airState, 1);
  assert.equal(jump.stateBlocks[4].hasAs, true);
  assert.equal(jump.stateBlocks[4].airState, 1);
  assert.deepEqual(jump.stateBlocks[2].motion, {
    flags: 17,
    xImpulse: 650,
    yImpulse: -2600,
    xAccel: 0,
    yAccel: 140,
  });

  const standingMedium = ARC_CHARACTER.byId.get(2);
  assert.deepEqual(frameDataSummary(standingMedium).activeStates, [7, 8, 23, 24]);
  assert.equal(frameDataSummary(standingMedium).activeFrames, 10);
  const standingStrong = ARC_CHARACTER.byId.get(3);
  assert.deepEqual(frameDataSummary(standingStrong).activeStates, [7, 24]);

  const rawRect = { x1: 23, y1: -83, x2: 62, y2: -60 };
  assert.deepEqual(scaledRect(rawRect, 0, 1), {
    x1: 23 * 2 * 128,
    y1: -83 * 2 * 128,
    x2: 62 * 2 * 128,
    y2: -60 * 2 * 128,
  });
  assert.deepEqual(scaledRect(rawRect, 0, -1), {
    x1: -62 * 2 * 128,
    y1: -83 * 2 * 128,
    x2: -23 * 2 * 128,
    y2: -60 * 2 * 128,
  });
  assert.deepEqual(scaledRect(rawRect, 1, 1), {
    x1: 23 * 128,
    y1: -83 * 128,
    x2: 62 * 128,
    y2: -60 * 128,
  });
});

test('all 309 retail HA6 files compile with resolved HR templates', () => {
  const manifest = readProjectJson('extracted', 'raw', 'manifest.json');
  const files = manifest.files.filter((entry) => entry.path.toLowerCase().endsWith('.ha6'));
  assert.equal(files.length, 309);
  let animations = 0;
  let states = 0;
  let totalFrames = 0;
  let attackStates = 0;
  let attackFrames = 0;
  let hrTemplates = 0;
  let hitboxes = 0;
  let hurtboxes = 0;
  for (const file of files) {
    const character = compileHa6Character(parseHa6(fs.readFileSync(file.output_path)));
    for (const animation of character.animations) {
      animations += 1;
      states += animation.stateBlocks.length;
      totalFrames += animation.totalFrames;
      hrTemplates += animation.hrTemplateCount;
      for (const block of animation.stateBlocks) {
        if (block.attack) {
          attackStates += 1;
          attackFrames += Math.max(1, block.duration);
        }
        for (const rect of block.hitboxes) {
          if (rect) {
            hitboxes += 1;
          }
        }
        for (const rect of block.hurtboxes) {
          if (rect) {
            hurtboxes += 1;
          }
        }
      }
    }
  }
  assert.equal(animations, 309000);
  assert.equal(states, 241329);
  assert.equal(totalFrames, 1722685);
  assert.equal(attackStates, 17261);
  assert.equal(attackFrames, 83929);
  assert.equal(hrTemplates, 103611);
  assert.equal(hitboxes, 31293);
  assert.equal(hurtboxes, 372779);
});

test('ScriptVm steps retail 5A with exact state durations and transitions', () => {
  const vm = new ScriptVm(ARC_CHARACTER, 1);
  const observed = [];
  for (let tick = 0; tick < 15; tick += 1) {
    const block = vm.ensureEntered();
    observed.push(`${tick}:${block.index}`);
    vm.advanceTick();
  }
  assert.deepEqual(observed, [
    '0:0', '1:1', '2:2', '3:3',
    '4:4', '5:4', '6:4', '7:4',
    '8:5', '9:5', '10:5',
    '11:6', '12:6',
    '13:7', '14:7',
  ]);
  assert.equal(vm.animationId, 0);
  assert.equal(vm.stateIndex, 0);
  assert.equal(vm.frame, 0);

  const loopVm = new ScriptVm(ARC_CHARACTER, 1);
  loopVm.ensureEntered();
  const transition = loopVm.advanceTick();
  assert.equal(transition.kind, 'advance');
  assert.equal(transition.fromAnimation, 1);
  assert.equal(transition.toAnimation, 1);
  assert.equal(transition.toState, 1);
});

test('scripted move input maps directions, buttons, and air state', () => {
  const buffer = new InputBuffer(16);
  buffer.push(makeInput(5, 0));
  assert.equal(resolveMoveInput(buffer, 1, ARC_DEFAULT_MOVE_MAP, { grounded: true }), null);
  buffer.push(makeInput(5, INPUT_BUTTON.A));
  assert.deepEqual(resolveMoveInput(buffer, 1, ARC_DEFAULT_MOVE_MAP, { grounded: true }), {
    animationId: 1,
    kind: 'attack',
    isNewPress: true,
  });
  buffer.push(makeInput(5, 0));
  buffer.push(makeInput(2, 0));
  assert.deepEqual(resolveMoveInput(buffer, 1, ARC_DEFAULT_MOVE_MAP, { grounded: true }), {
    animationId: 13,
    kind: 'crouch',
    isNewPress: true,
  });
  buffer.push(makeInput(8, 0));
  assert.deepEqual(resolveMoveInput(buffer, 1, ARC_DEFAULT_MOVE_MAP, { grounded: true }), {
    animationId: 36,
    kind: 'jump',
    isNewPress: true,
  });
  buffer.push(makeInput(5, INPUT_BUTTON.D));
  assert.deepEqual(resolveMoveInput(buffer, 1, ARC_DEFAULT_MOVE_MAP, { grounded: true }), {
    animationId: 17,
    kind: 'guard',
    isNewPress: true,
  });
});

test('retail 5A produces one deterministic hit with recovered damage, meter, and hitstop', () => {
  const simulation = makeRetailSim();
  let snapshot = simulation.snapshot();
  let hitEvent = null;
  const events = [];
  for (let tick = 1; tick <= 24; tick += 1) {
    snapshot = simulation.step([
      makeInput(5, tick === 1 ? INPUT_BUTTON.A : 0),
      makeInput(),
    ]);
    for (const event of snapshot.events) {
      events.push(event);
      if (event.type === 'hit' && !hitEvent) {
        hitEvent = event;
      }
    }
  }
  assert.ok(hitEvent);
  assert.equal(hitEvent.tick, 5);
  assert.equal(hitEvent.attacker, 0);
  assert.equal(hitEvent.defender, 1);
  assert.equal(hitEvent.damage, 300);
  assert.equal(hitEvent.redDamage, 150);
  assert.equal(hitEvent.hitstop, 7);
  assert.equal(hitEvent.reactionId, 0);
  assert.equal(events.filter((event) => event.type === 'hit').length, 1);
  assert.equal(snapshot.fighters[0].hp, 11400);
  assert.equal(snapshot.fighters[1].hp, 11100);
  assert.equal(snapshot.fighters[1].redHp, 11250);
  assert.equal(snapshot.fighters[1].hitCount, 1);
  assert.equal(snapshot.fighters[1].floatPct, 99);
  assert.equal(simulation.fighters[0].meter, 300);
  assert.equal(simulation.fighters[1].meter, 15);
});

test('retail 5A combo scaling and posture selection behave deterministically', () => {
  const simulation = makeRetailSim();
  simulation.fighters[1].floatPct = 50;
  let snapshot = simulation.snapshot();
  for (let tick = 1; tick <= 12; tick += 1) {
    snapshot = simulation.step([
      makeInput(5, tick === 1 ? INPUT_BUTTON.A : 0),
      makeInput(),
    ]);
    const hit = snapshot.events.find((event) => event.type === 'hit');
    if (hit) {
      assert.equal(hit.damage, 150);
      assert.equal(hit.redDamage, 75);
      break;
    }
  }
  assert.equal(snapshot.fighters[1].hp, 11250);
  assert.equal(snapshot.fighters[1].redHp, 11325);
  assert.equal(snapshot.fighters[1].floatPct, 49);

  const crouchSimulation = makeRetailSim();
  let crouchSnapshot = crouchSimulation.snapshot();
  let crouchHit = null;
  for (let tick = 1; tick <= 14; tick += 1) {
    crouchSnapshot = crouchSimulation.step([
      makeInput(5, tick === 1 ? INPUT_BUTTON.A : 0),
      makeInput(2, 0),
    ]);
    const hit = crouchSnapshot.events.find((event) => event.type === 'hit');
    if (hit) {
      crouchHit = hit;
      break;
    }
  }
  assert.ok(crouchHit);
  assert.equal(crouchHit.reactionId, 50);
  const expectedCrouchDamage = Math.trunc(300 * 1.08);
  assert.equal(crouchHit.damage, expectedCrouchDamage);
  assert.equal(crouchSnapshot.fighters[1].hp, FIGHT_MAX_HP - expectedCrouchDamage);
});

test('hitstun recovery resets combo count and proration', () => {
  const simulation = makeRetailSim();
  let snapshot = simulation.snapshot();
  for (let tick = 1; tick <= 12 && snapshot.fighters[1].hitCount === 0; tick += 1) {
    snapshot = simulation.step([makeInput(5, tick === 1 ? INPUT_BUTTON.A : 0), makeInput()]);
  }
  assert.equal(snapshot.fighters[1].hitCount, 1);
  for (let tick = 0; tick < 180 && snapshot.fighters[1].currentKind === 'hit'; tick += 1) {
    snapshot = simulation.step([makeInput(), makeInput()]);
  }
  assert.notEqual(snapshot.fighters[1].currentKind, 'hit');
  assert.equal(snapshot.fighters[1].hitCount, 0);
  assert.equal(snapshot.fighters[1].floatPct, 100);
});

test('holding back guards retail 5A, drains guard gauge, and can guard break', () => {
  const simulation = makeRetailSim();
  let snapshot = simulation.snapshot();
  let guardEvent = null;
  for (let tick = 1; tick <= 20; tick += 1) {
    snapshot = simulation.step([
      makeInput(5, tick === 1 ? INPUT_BUTTON.A : 0),
      makeInput(6, 0),
    ]);
    const event = snapshot.events.find((entry) => entry.type === 'guard');
    if (event) {
      guardEvent = event;
    }
  }
  assert.ok(guardEvent);
  assert.equal(guardEvent.tick, 5);
  assert.equal(guardEvent.hitstop, 7);
  assert.equal(guardEvent.reactionId, 0);
  assert.equal(guardEvent.damage, 0);
  assert.equal(snapshot.fighters[1].hp, 11400);
  assert.equal(Math.round(snapshot.fighters[1].guardGauge), 7950);
  assert.equal(snapshot.fighters[1].guardQuality, 0.75);
  assert.equal(snapshot.fighters[1].hitCount, 0);
  assert.equal(snapshot.fighters[1].floatPct, 100);
  assert.equal(snapshot.fighters[1].animationId, 17);

  const breakSimulation = makeRetailSim();
  breakSimulation.fighters[1].guardGauge = 10;
  let breakSnapshot = breakSimulation.snapshot();
  let guardBreak = null;
  for (let tick = 1; tick <= 12; tick += 1) {
    breakSnapshot = breakSimulation.step([
      makeInput(5, tick === 1 ? INPUT_BUTTON.A : 0),
      makeInput(6, 0),
    ]);
    const event = breakSnapshot.events.find((entry) => entry.type === 'guardBreak');
    if (event) {
      guardBreak = event;
      break;
    }
  }
  assert.ok(guardBreak);
  assert.equal(breakSnapshot.fighters[1].guardBroken, true);
  assert.ok(breakSnapshot.fighters[1].stun >= 60);
  assert.ok(breakSnapshot.fighters[1].guardBreakTimer > 0);
  assert.equal(breakSnapshot.fighters[1].guardQuality, 0);
});

test('jump physics, landing, pushboxes, and stage bounds are deterministic', () => {
  const simulation = new FightSimulation({
    p1: { character: ARC_CHARACTER, styleIndex: 0 },
    p2: { character: ARC_CHARACTER, styleIndex: 0 },
    config: FIGHT_CONFIG,
    rules: { ...TEST_RULES },
  });
  let minY = 0;
  let snapshot = simulation.snapshot();
  for (let tick = 1; tick <= 120; tick += 1) {
    snapshot = simulation.step([makeInput(tick === 1 ? 8 : 5, 0), makeInput()]);
    minY = Math.min(minY, snapshot.fighters[0].y);
  }
  assert.ok(minY < -20000);
  assert.ok(-minY / 128 > 150);
  assert.equal(snapshot.fighters[0].y, 0);
  assert.equal(snapshot.fighters[0].grounded, true);
  assert.equal(snapshot.fighters[0].animationId, 0);

  const pushSimulation = new FightSimulation({
    p1: { character: ARC_CHARACTER, styleIndex: 0 },
    p2: { character: ARC_CHARACTER, styleIndex: 0 },
    config: FIGHT_CONFIG,
    rules: { ...TEST_RULES },
  });
  const before = Math.abs(pushSimulation.fighters[1].x - pushSimulation.fighters[0].x);
  let pushed = pushSimulation.snapshot();
  for (let tick = 1; tick <= 120; tick += 1) {
    pushed = pushSimulation.step([makeInput(6, 0), makeInput()]);
  }
  const after = Math.abs(pushed.fighters[1].x - pushed.fighters[0].x);
  assert.ok(after >= 48 * 128);
  assert.ok(after <= before);

  const stageSimulation = new FightSimulation({
    p1: { character: ARC_CHARACTER, styleIndex: 0 },
    p2: { character: ARC_CHARACTER, styleIndex: 0 },
    config: FIGHT_CONFIG,
    rules: { ...TEST_RULES },
    stage: { left: -100000, right: 1000, groundY: 0 },
  });
  stageSimulation.fighters[0].x = 950;
  stageSimulation.fighters[0].prevX = 950;
  stageSimulation.fighters[1].x = -50000;
  stageSimulation.fighters[1].prevX = -50000;
  const wallSnapshot = stageSimulation.step([makeInput(6, 0), makeInput()]);
  assert.equal(wallSnapshot.fighters[0].x, 1000);
});

test('guard gauge, guard quality, and heat recovery timers follow recovered constants', () => {
  const simulation = makeRetailSim();
  const fighter = simulation.fighters[0];
  fighter.meter = 29999;
  fighter.gainMeter(1);
  assert.equal(fighter.heatMode, 2);
  assert.equal(fighter.heatTimer, 600);
  assert.equal(fighter.meter, 20000);
  fighter.hp = 100;
  fighter.redHp = 11400;
  const snapshot = simulation.step([makeInput(), makeInput()]);
  assert.equal(snapshot.fighters[0].hp, 120);
  assert.equal(snapshot.fighters[0].heatTimer, 599);

  const guardFighter = makeRetailSim().fighters[0];
  guardFighter.guardQuality = 1.5;
  guardFighter.guardQualityTimer = 0;
  guardFighter.guardGauge = 5000;
  guardFighter.guardGaugeStop = 0;
  guardFighter.guardHealFrames = 0;
  guardFighter.applyTimers();
  assert.equal(guardFighter.guardQuality, 1.499);
  assert.ok(guardFighter.guardGauge > 5000);
});

test('round state machine handles KO, timeout, double KO, and match end', () => {
  const koSimulation = makeRetailSim({ rules: { roundsToWin: 1 } });
  koSimulation.fighters[1].hp = 100;
  koSimulation.fighters[1].redHp = 100;
  let snapshot = koSimulation.snapshot();
  for (let tick = 1; tick <= 20 && snapshot.phase !== 'matchEnd'; tick += 1) {
    snapshot = koSimulation.step([
      makeInput(5, tick === 1 ? INPUT_BUTTON.A : 0),
      makeInput(),
    ]);
  }
  assert.equal(snapshot.phase, 'matchEnd');
  assert.equal(snapshot.matchWinner, 0);
  assert.equal(snapshot.matchDraw, false);
  assert.equal(snapshot.wins[0], 1);

  const timeoutSimulation = makeRetailSim();
  timeoutSimulation.fighters[0].x = timeoutSimulation.stage.left + 10 * 128;
  timeoutSimulation.fighters[1].x = timeoutSimulation.stage.right - 10 * 128;
  timeoutSimulation.roundTimer = 1;
  timeoutSimulation.fighters[0].hp = 5000;
  timeoutSimulation.fighters[1].hp = 4000;
  const timeoutSnapshot = timeoutSimulation.step([makeInput(), makeInput()]);
  assert.equal(timeoutSnapshot.phase, 'roundEnd');
  assert.equal(timeoutSnapshot.winner, 0);
  assert.equal(timeoutSnapshot.wins[0], 1);
  assert.ok(timeoutSnapshot.events.some((event) => event.type === 'timeout'));

  const drawSimulation = makeRetailSim();
  drawSimulation.fighters[0].x = drawSimulation.stage.left + 10 * 128;
  drawSimulation.fighters[1].x = drawSimulation.stage.right - 10 * 128;
  drawSimulation.roundTimer = 1;
  drawSimulation.fighters[0].hp = 5000;
  drawSimulation.fighters[1].hp = 5000;
  const drawSnapshot = drawSimulation.step([makeInput(), makeInput()]);
  assert.equal(drawSnapshot.phase, 'roundEnd');
  assert.equal(drawSnapshot.winner, null);
  assert.equal(drawSnapshot.draw, true);
  assert.deepEqual(drawSnapshot.wins, [0, 0]);

  const tradeSimulation = makeRetailSim({ rules: { roundsToWin: 2 } });
  tradeSimulation.fighters[0].hp = 100;
  tradeSimulation.fighters[0].redHp = 100;
  tradeSimulation.fighters[1].hp = 100;
  tradeSimulation.fighters[1].redHp = 100;
  let tradeSnapshot = tradeSimulation.snapshot();
  for (let tick = 1; tick <= 10; tick += 1) {
    tradeSnapshot = tradeSimulation.step([
      makeInput(5, tick === 1 ? INPUT_BUTTON.A : 0),
      makeInput(5, tick === 1 ? INPUT_BUTTON.A : 0),
    ]);
    if (tradeSnapshot.phase === 'ko') {
      break;
    }
  }
  assert.equal(tradeSnapshot.phase, 'ko');
  assert.equal(tradeSnapshot.draw, true);
  assert.equal(tradeSnapshot.winner, null);
  assert.deepEqual(tradeSnapshot.wins, [0, 0]);
  assert.equal(tradeSnapshot.fighters[0].ko, true);
  assert.equal(tradeSnapshot.fighters[1].ko, true);
});

test('replay recording reproduces identical simulation state and hash', () => {
  const header = {
    version: 1,
    tickRate: 60,
    stage: 'retail-test',
    p1Character: 'arc',
    p2Character: 'arc',
    p1Style: 0,
    p2Style: 0,
    roundsToWin: 2,
    roundSeconds: 99,
    seed: 7,
    configHash: 'retail-fight-v1',
  };
  const scripted = (tick) => {
    if (tick === 20) {
      return [makeInput(5, INPUT_BUTTON.A), makeInput()];
    }
    if (tick === 30) {
      return [makeInput(5, INPUT_BUTTON.A), makeInput(6, 0)];
    }
    if (tick === 50) {
      return [makeInput(8, 0), makeInput(6, 0)];
    }
    if (tick === 90) {
      return [makeInput(5, INPUT_BUTTON.B), makeInput(2, 0)];
    }
    if (tick === 130) {
      return [makeInput(6, 0), makeInput(4, 0)];
    }
    if (tick === 170) {
      return [makeInput(5, INPUT_BUTTON.C), makeInput(5, INPUT_BUTTON.A)];
    }
    return [makeInput(), makeInput()];
  };
  const recorder = new ReplayRecorder(header);
  const simulation = makeRetailSim();
  for (let tick = 1; tick <= 240; tick += 1) {
    const [p1, p2] = scripted(tick);
    recorder.record(tick, p1, p2);
    simulation.step([p1, p2]);
  }
  const replay = recorder.finish();
  const reloaded = deserializeReplay(serializeReplay(replay));
  const replaySimulation = makeRetailSim();
  const player = new ReplayPlayer(reloaded);
  for (let tick = 1; tick <= 240; tick += 1) {
    const [p1, p2] = player.inputAt(tick);
    replaySimulation.step([p1, p2]);
  }
  assert.equal(replaySimulation.stateHash(), simulation.stateHash());
  assert.deepEqual(replaySimulation.snapshot(), simulation.snapshot());
  assert.equal(player.done, true);
});

test('debug overlay exposes collision/hitbox rectangles and draws deterministically', () => {
  const simulation = makeRetailSim();
  let snapshot = simulation.snapshot();
  for (let tick = 1; tick <= 6; tick += 1) {
    snapshot = simulation.step([
      makeInput(5, tick === 1 ? INPUT_BUTTON.A : 0),
      makeInput(),
    ]);
  }
  const overlay = buildFightDebugOverlay(simulation);
  assert.ok(overlay.rects.some((rect) => rect.category === 'stage'));
  assert.ok(overlay.rects.some((rect) => rect.category === 'pushbox'));
  assert.ok(overlay.rects.some((rect) => rect.category === 'hurtbox'));
  assert.ok(overlay.rects.some((rect) => rect.category === 'hitbox'));
  const hitbox = overlay.rects.find((rect) => rect.category === 'hitbox');
  assert.match(hitbox.label, /ATGD=5/);
  assert.match(hitbox.label, /DMG=300/);
  assert.equal(overlay.attacks.length, 1);
  assert.equal(overlay.attacks[0].attack.atat, 300);

  const point = mapWorldToCanvas(overlay, overlay.stage.left, overlay.stage.groundY, {
    width: 640,
    height: 360,
    padding: 10,
  });
  assert.equal(point.x, 10);
  assert.equal(point.y, 350);
  const calls = [];
  const context = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    fillRect(x, y, width, height) {
      calls.push(['fillRect', x, y, width, height]);
    },
    strokeRect(x, y, width, height) {
      calls.push(['strokeRect', x, y, width, height]);
    },
    fillText(text, x, y) {
      calls.push(['fillText', text, x, y]);
    },
  };
  drawFightDebugOverlay(context, overlay, { width: 640, height: 360 });
  assert.ok(calls.filter((call) => call[0] === 'strokeRect').length >= overlay.rects.length);
  assert.ok(calls.some((call) => call[0] === 'fillText' && String(call[1]).includes('ATGD=5')));
});

test('synthetic characters support custom move maps and edge-case simulation', () => {
  const idleBlock = {
    index: 0,
    sourceOffset: 0,
    endOffset: 0,
    duration: 1,
    frameFlags: 2,
    flags: 0,
    spriteGroup: 1,
    spriteIndex: 0,
    offsetX: 0,
    offsetY: 0,
    scaleX: 1,
    scaleY: 1,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    nextAnimation: 0,
    jumpCondition: 0,
    loopCount: 0,
    loopTarget: 0,
    airState: 0,
    hasAs: true,
    moveFlags: 0,
    motion: { flags: 0x11, xImpulse: 0, yImpulse: 0, xAccel: 0, yAccel: 0 },
    xLimit: 0,
    asFlags0: 0,
    asFlags1: 0,
    curve: null,
    attack: null,
    hurtboxes: [null, { x1: -10, y1: -100, x2: 10, y2: 0 }],
    hitboxes: [],
    effects: [],
    conditions: [],
  };
  const strikeBlock = {
    ...idleBlock,
    duration: 2,
    frameFlags: 0,
    hurtboxes: [null, { x1: -10, y1: -100, x2: 10, y2: 0 }],
    hitboxes: [{ x1: 0, y1: -60, x2: 60, y2: 0 }],
    attack: {
      atgd: 7,
      athv: [0, 0, 0],
      atgv: [0, 0, 0],
      athe: null,
      atge: null,
      atsn: 0,
      atsu: 0,
      atkk: 0,
      atng: 0,
      atsp: 0,
      aths: 0,
      atht: 0,
      atgn: 0,
      atuh: 0,
      atf1: 0,
      atf2: 0,
      atat: 500,
      atca: 100,
      atgs: 250,
      atkz: 20,
      atbt: 0,
      atbg: 0,
    },
  };
  const idleAnimation = {
    id: 0,
    name: 'idle',
    recordIndex: 0,
    sourceOffset: 0,
    endOffset: 0,
    flags: 0,
    level: 0,
    status: 0,
    words: [],
    stateBlocks: [idleBlock],
    frameDurations: [1],
    totalFrames: 1,
    hrTemplateCount: 0,
  };
  const strikeAnimation = {
    ...idleAnimation,
    id: 1,
    name: 'strike',
    stateBlocks: [{ ...strikeBlock, index: 0 }, { ...strikeBlock, index: 1 }],
    frameDurations: [2, 2],
    totalFrames: 4,
  };
  const character = createCharacterFromAnimationSet([idleAnimation, strikeAnimation], 'test-character');
  const moveMap = {
    ...ARC_DEFAULT_MOVE_MAP,
    standAttacks: [1, 1, 1],
    crouchAttacks: [1, 1, 1],
    airAttacks: [1, 1, 1],
  };
  const simulation = new FightSimulation({
    p1: { character, styleIndex: 0, moveMap },
    p2: { character, styleIndex: 0, moveMap },
    config: FIGHT_CONFIG,
    rules: { ...TEST_RULES },
    moveMap,
  });
  simulation.fighters[0].x = simulation.fighters[1].x - 40 * 128;
  simulation.fighters[0].prevX = simulation.fighters[0].x;
  let snapshot = simulation.snapshot();
  let hit = null;
  for (let tick = 1; tick <= 12; tick += 1) {
    snapshot = simulation.step([
      makeInput(5, tick === 1 ? INPUT_BUTTON.A : 0),
      makeInput(),
    ]);
    hit = snapshot.events.find((event) => event.type === 'hit') ?? hit;
  }
  assert.ok(hit);
  assert.equal(hit.damage, 500);
  assert.equal(snapshot.fighters[1].hp, 10900);
  assert.equal(snapshot.fighters[1].redHp, 11150);
  assert.equal(simulation.fighters[0].meter, 100);
});
