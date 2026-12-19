import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ARC_DEFAULT_MOVE_MAP,
  FightSimulation,
  GameAudioMixer,
  GameRecordsStore,
  GameShell,
  INPUT_BUTTON,
  OPTIONS_STORAGE_KEY,
  OPTION_DEFINITIONS,
  OptionsStore,
  ReplayRecorder,
  StoryPlayer,
  StoryScriptError,
  TransitionController,
  STORY_OPCODES,
  arcadeEndingScriptCandidates,
  arcadeStartScriptCandidates,
  arcadeStageScriptCandidates,
  arcadeTableKey,
  arcadeWinQuoteCandidates,
  buildCharacterRegistry,
  buildGameMenus,
  buildStageRegistry,
  buildStoryAssetIndex,
  calculateArcadeScore,
  choosePreferredRecord,
  compileHa6Character,
  createArcadeSession,
  createDefaultOptions,
  createMemoryStorage,
  cycleOptionValue,
  decodeCg,
  getOptionChoiceLabel,
  getResolution,
  makeInput,
  optionsDamageMultiplier,
  optionsRoundSeconds,
  parseAppConfig,
  parseBgList,
  parseCharacterSelect,
  parseCommandList,
  parseFightConfig,
  parseHa6,
  parseKeyConfig,
  parseOptionInfo,
  parsePauseInfo,
  parseStaffRoll,
  parseStoryScript,
  parseStoryTable,
  parseTrainingInfo,
  parseVsResultInfo,
  parseWinQuotes,
  selectWinQuote,
  volumeLevelToGain,
  validateOptions,
} from '../dist/index.js';
import { projectPath, readProject, readProjectJson, readProjectText, readRaw } from './helpers.mjs';

const MANIFEST = readProjectJson('reconstruction', 'assets', 'asset_manifest.json');
const CHAR_SELECT = parseCharacterSelect(readProjectText('extracted', 'readable', 'text', '0004', 'charaselect.txt.utf8.txt'));
const CHARACTERS = buildCharacterRegistry(CHAR_SELECT, MANIFEST);
const STAGES = buildStageRegistry(parseBgList(readProjectText('extracted', 'readable', 'text', '0000', 'bg', 'BgList.ini.utf8.txt')), MANIFEST);
const FIGHT_CONFIG = parseFightConfig(readRaw('0002/data/_type.txt'), readRaw('0002/data/vector.txt'));
const ARC_HA6 = parseHa6(readRaw('0002/data/arc.HA6'));
const ARC_COMPILED = compileHa6Character(ARC_HA6);
const MENUS = buildGameMenus(readProjectText('Information', 'GameMenuInfo.ini'));
const OPTION_INFO = parseOptionInfo(readProjectText('Information', 'OptionInfo.ini'));
const TRAINING_GROUPS = parseTrainingInfo(readProjectText('Information', 'Training.ini'));
const STORY_ASSETS = buildStoryAssetIndex(MANIFEST);


function findReadable(archive, relative) {
  return path.join('extracted', 'readable', 'text', archive, ...relative.split('/'));
}

function readArtifact(archive, relative) {
  return readProjectText('extracted', 'readable', 'text', archive, ...relative.split('/'));
}

function existsProject(...parts) {
  return fs.existsSync(projectPath(...parts));
}

function makeStoryProvider() {
  return {
    async loadStoryTable(tableKey) {
      for (const archive of ['0008', '0007']) {
        const fileName = `${tableKey}_table.txt.utf8.txt`;
        if (existsProject('extracted', 'readable', 'text', archive, 'story', 'battle', fileName)) {
          const text = readArtifact(archive, `story/battle/${fileName}`);
          return parseStoryTable(text, `${archive}:${tableKey}_table`);
        }
      }
      return null;
    },
    async loadStoryScript(scriptKey) {
      for (const archive of ['0008', '0007']) {
        const fileName = `${scriptKey}.txt.utf8.txt`;
        if (existsProject('extracted', 'readable', 'text', archive, 'story', 'battle', fileName)) {
          const text = readArtifact(archive, `story/battle/${fileName}`);
          return parseStoryScript(text, `${archive}:${scriptKey}`);
        }
      }
      return null;
    },
    async loadWinQuotes(winKey) {
      for (const archive of ['0008', '0007']) {
        const fileName = `${winKey}.txt.utf8.txt`;
        if (existsProject('extracted', 'readable', 'text', archive, 'story', 'battle', fileName)) {
          const text = readArtifact(archive, `story/battle/${fileName}`);
          return parseWinQuotes(text, `${archive}:${winKey}`);
        }
      }
      return null;
    },
    async loadStaffRoll() {
      const text = readProjectText('extracted', 'readable', 'text', '0003', 'grp', 'ending', 'staffroll.txt.utf8.txt');
      return parseStaffRoll(text);
    },
  };
}

function makeShell(overrides = {}) {
  const storage = createMemoryStorage();
  const optionsStore = new OptionsStore(storage);
  const recordsStore = new GameRecordsStore(storage);
  return new GameShell({
    characters: CHARACTERS,
    stages: STAGES,
    menus: MENUS,
    optionsStore,
    recordsStore,
    fightConfig: FIGHT_CONFIG,
    characterProvider: () => ARC_COMPILED,
    storyProvider: makeStoryProvider(),
    rng: () => 0,
    now: () => '2026-01-01T00:00:00.000Z',
    ...overrides,
  });
}

function makeReplayHeader(overrides = {}) {
  return {
    version: 1,
    tickRate: 60,
    stage: 'Bg_001',
    p1Character: 'arc',
    p2Character: 'arc',
    p1Style: 0,
    p2Style: 0,
    roundsToWin: 1,
    roundSeconds: 99,
    seed: 11,
    configHash: 'test-replay',
    ...overrides,
  };
}

function createSampleReplay(frameCount = 12) {
  const header = makeReplayHeader();
  const recorder = new ReplayRecorder(header);
  for (let tick = 1; tick <= frameCount; tick += 1) {
    recorder.record(tick, makeInput(6, tick === 3 ? INPUT_BUTTON.A : 0), makeInput(4, 0));
  }
  return recorder.finish();
}

class FakeAudioParam {
  constructor() {
    this.value = 1;
  }
}

class FakeGainNode {
  constructor() {
    this.gain = new FakeAudioParam();
    this.connected = [];
  }
  connect(target) {
    this.connected.push(target);
  }
  disconnect() {
    this.connected = [];
  }
}

class FakeBufferSource {
  constructor() {
    this.buffer = null;
    this.loop = false;
    this.loopStart = 0;
    this.loopEnd = 0;
    this.playbackRate = new FakeAudioParam();
    this.connected = [];
    this.started = null;
    this.stopped = false;
    this.onended = null;
  }
  connect(target) {
    this.connected.push(target);
  }
  disconnect() {
    this.connected = [];
  }
  start(when, offset) {
    this.started = { when, offset };
  }
  stop() {
    this.stopped = true;
    if (this.onended) this.onended();
  }
}

class FakeAudioContext {
  constructor() {
    this.state = 'running';
    this.currentTime = 0;
    this.destination = {};
    this.gains = [];
    this.sources = [];
    this.resumed = false;
    this.closed = false;
  }
  createGain() {
    const gain = new FakeGainNode();
    this.gains.push(gain);
    return gain;
  }
  createBufferSource() {
    const source = new FakeBufferSource();
    this.sources.push(source);
    return source;
  }
  async decodeAudioData() {
    return { duration: 2 };
  }
  async resume() {
    this.resumed = true;
  }
  close() {
    this.closed = true;
  }
}

test('game content parsers and complete character/stage registry', () => {
  assert.equal(OPTION_INFO.Difficulty, 'Set difficulty level.');
  assert.equal(Object.keys(OPTION_INFO).length, 19);
  assert.equal(MENUS.main.length, 8);
  assert.equal(MENUS.versus.length, 5);
  assert.deepEqual(MENUS.main.map((entry) => entry.label), ['ARCADE', 'VERSUS', 'TRAINING', 'OPTIONS', 'RANKINGS', 'NETWORK MODE', 'RETURN TO TITLE', 'EXIT GAME']);
  assert.equal(MENUS.entries.NETWORK_MODE.enabled, false);
  const pause = parsePauseInfo(readProjectText('Information', 'PauseInfo.ini'));
  assert.equal(pause.length, 10);
  assert.ok(pause.some((entry) => entry.key === 'RESET_ROUND'));
  const result = parseVsResultInfo(readProjectText('Information', 'VSResultInfo.ini'));
  assert.equal(result.length, 6);
  assert.equal(result.find((entry) => entry.key === 'ONCE_AGAIN').label, 'ONCE AGAIN');
  assert.ok(TRAINING_GROUPS.length >= 20);
  assert.equal(TRAINING_GROUPS.find((group) => group.key === 'ENEMY_STATUS').choices.length, 6);
  assert.equal(TRAINING_GROUPS.find((group) => group.key === 'ENEMY_STATUS').choices[0].label, 'Standing.');
  assert.equal(TRAINING_GROUPS.find((group) => group.key === 'PS_LIFE').choices.length, 5);
  assert.equal(TRAINING_GROUPS.find((group) => group.key === 'DS_REPLAY_SLOT').choices.length, 2);
  const keyConfig = parseKeyConfig(readProjectText('System', '_KeyConfig.ini'));
  assert.equal(keyConfig.players.length, 4);
  assert.equal(keyConfig.players[0].values.length, 24);
  const app = parseAppConfig(readProjectText('System', '_App.ini'));
  assert.equal(app.windowed, true);
  assert.equal(app.screenWidth, 800);
  assert.equal(app.screenHeight, 600);

  assert.equal(CHAR_SELECT.length, 40);
  assert.equal(CHARACTERS.length, 40);
  const selectable = CHARACTERS.filter((entry) => entry.selectable);
  assert.equal(selectable.length, 32);
  assert.ok(selectable.some((entry) => entry.name === 'HERMES'));
  assert.ok(selectable.some((entry) => entry.name === 'P_ARC'));
  for (const character of selectable) {
    assert.ok(character.cg, `${character.name} CG`);
    assert.ok(character.pal, `${character.name} PAL`);
    assert.ok(character.ha6, `${character.name} HA6`);
    assert.ok(character.cselImage, `${character.name} csel portrait`);
    assert.ok(character.cselCg, `${character.name} csel CG`);
    assert.ok(character.cselHa6, `${character.name} csel HA6`);
    assert.equal(character.styles.length, 3);
    for (const style of character.styles) {
      assert.ok(style.ha6, `${character.name} style ${style.index}`);
      assert.ok(style.ha6Path);
    }
  }
  const giantChaos = CHARACTERS.find((entry) => entry.name === 'G_CHAOS');
  assert.equal(giantChaos.selectable, false);
  assert.equal(giantChaos.assetStatus, 'missing');
  assert.equal(giantChaos.kind, 'giant');
  const giantAkiha = CHARACTERS.find((entry) => entry.name === 'G_AKIHA');
  assert.equal(giantAkiha.selectable, false);
  assert.equal(giantAkiha.assetStatus, 'shared');
  assert.ok(giantAkiha.cg);
  assert.ok(giantAkiha.ha6);
  assert.ok(giantAkiha.pat);
  for (const boss of CHARACTERS.filter((entry) => entry.kind === 'boss')) {
    assert.equal(boss.selectable, false);
    assert.ok(boss.cg, `${boss.name} shared CG`);
    assert.ok(boss.ha6, `${boss.name} HA6`);
    assert.ok(boss.pal, `${boss.name} PAL`);
  }

  assert.equal(STAGES.length, 55);
  assert.equal(STAGES.filter((stage) => stage.selectable).length, 55);
  assert.equal(STAGES.filter((stage) => stage.viewImage).length, 52);
  assert.equal(STAGES.find((stage) => stage.id === 44).giantStage, true);
  assert.equal(STAGES.find((stage) => stage.id === 41).infoFile, true);
  assert.equal(STAGES.find((stage) => stage.id === 55).viewImage, null);
  assert.ok(STAGES.find((stage) => stage.id === 1).images.length > 0);

  assert.equal(STORY_ASSETS.windows.size, 2);
  assert.ok(STORY_ASSETS.faces.has('1:0'));
  assert.ok(STORY_ASSETS.names.has(1));
  assert.ok(STORY_ASSETS.sounds.has('arc_s0aa000'));
  assert.ok(STORY_ASSETS.backgrounds.has(2));
  assert.ok(STORY_ASSETS.music.has(73));

  const winQuotes = parseWinQuotes(readArtifact('0008', 'story/battle/sion_win.txt.utf8.txt'), 'sion_win');
  assert.equal(winQuotes.quotes.length, 22);
  assert.equal(winQuotes.quotes[0].sound, 'Sion_W0AA03');
  assert.match(winQuotes.quotes[0].text, /Combat finished/);
  assert.match(selectWinQuote(winQuotes, 17, true).text, /TATARI/);
  const commands = parseCommandList(readArtifact('0003', 'grp/Command/com_txt/_cl_arc_0.txt.utf8.txt'));
  assert.ok(commands.length > 20);
  assert.ok(commands.some((entry) => entry.name === '邪魔よ！' && entry.cmd === '236AoBoC'));
  const staffRoll = parseStaffRoll(readArtifact('0003', 'grp/ending/staffroll.txt.utf8.txt'));
  assert.equal(staffRoll.speed, 75);
  assert.ok(staffRoll.entries.length > 50);
  assert.ok(staffRoll.entries.some((entry) => entry.texH === 48));

  const records = [
    { archive: '0007.p', path: 'story/battle/sion_win.txt' },
    { archive: '0008.p', path: 'story/battle/sion_win.txt' },
  ];
  assert.equal(choosePreferredRecord(records).archive, '0008.p');
});

test('option definitions match retail labels, validation, cycling, and persistence', () => {
  assert.equal(OPTION_DEFINITIONS.length, 16);
  assert.equal(getOptionChoiceLabel('difficulty', 0), 'EASIEST');
  assert.equal(getOptionChoiceLabel('difficulty', 4), 'HARDEST');
  assert.equal(getOptionChoiceLabel('damageLevel', 0), 'LOWEST');
  assert.equal(getOptionChoiceLabel('damageLevel', 3), 'HIGHEST');
  assert.equal(getOptionChoiceLabel('winCount', 2), '2');
  assert.equal(getOptionChoiceLabel('timeSpeed', 0), 'INFINITY');
  assert.equal(getOptionChoiceLabel('timeSpeed', 4), 'FASTEST');
  assert.equal(getOptionChoiceLabel('charaFilter', 0), 'EDGE');
  assert.equal(getOptionChoiceLabel('charaFilter', 2), 'LINEAR');
  assert.equal(getOptionChoiceLabel('replaySave', 0), 'MANUAL');
  assert.equal(getOptionChoiceLabel('replaySave', 1), 'AUTO');
  assert.equal(getOptionChoiceLabel('frameSkip', 0), 'NORMAL');
  assert.equal(getOptionChoiceLabel('frameSkip', 1), '1/2');
  assert.equal(getOptionChoiceLabel('aspectRatio', 0), '4:3');
  assert.equal(getOptionChoiceLabel('aspectRatio', 4), '15:9');
  assert.equal(getOptionChoiceLabel('screenMode', 1), 'WINDOW');
  assert.equal(getOptionChoiceLabel('resolution', 1), '800x600');
  assert.deepEqual(getResolution(1), { value: 1, width: 800, height: 600, label: '800x600' });

  const defaults = createDefaultOptions();
  assert.equal(defaults.difficulty, 2);
  assert.equal(defaults.winCount, 2);
  assert.equal(defaults.winCountVs, 2);
  assert.equal(defaults.bgmVolume, 14);
  assert.equal(defaults.seVolume, 14);
  assert.equal(optionsRoundSeconds(defaults), 99);
  assert.equal(optionsRoundSeconds({ ...defaults, timeSpeed: 0 }), Number.POSITIVE_INFINITY);
  assert.equal(optionsDamageMultiplier({ ...defaults, damageLevel: 2 }), 1);
  assert.equal(volumeLevelToGain(0), 0);
  assert.equal(volumeLevelToGain(10), 0.5);
  assert.equal(volumeLevelToGain(20), 1);
  assert.equal(cycleOptionValue('difficulty', 0, -1), 4);
  assert.equal(cycleOptionValue('difficulty', 4, 1), 0);
  assert.equal(cycleOptionValue('resolution', 12, 1), 0);
  assert.throws(() => validateOptions({ difficulty: 99 }), /out of range/);
  assert.throws(() => validateOptions({ difficulty: 1.5 }), /integer/);

  const storage = createMemoryStorage();
  const store = new OptionsStore(storage);
  store.setOption('difficulty', 4);
  store.setOption('bgmVolume', 9);
  store.setKeyBinding(0, 2, 42);
  assert.equal(store.options.difficulty, 4);
  assert.equal(store.keyConfig.players[0].values[2], 42);
  const reloaded = new OptionsStore(storage);
  assert.equal(reloaded.options.difficulty, 4);
  assert.equal(reloaded.options.bgmVolume, 9);
  assert.equal(reloaded.keyConfig.players[0].values[2], 42);
  assert.equal(reloaded.recovered, false);
  const exported = reloaded.exportDocument();
  const imported = new OptionsStore(createMemoryStorage());
  imported.importDocument(exported);
  assert.equal(imported.options.difficulty, 4);
  assert.throws(() => reloaded.setOption('difficulty', 9), /out of range/);
  assert.match(reloaded.exportKeyConfigText(), /P0_Val02= 42/);
  reloaded.reset();
  assert.equal(reloaded.options.difficulty, 2);
  assert.equal(reloaded.keyConfig.players[0].values[2], 42);

  const corruptStorage = createMemoryStorage();
  corruptStorage.setItem(OPTIONS_STORAGE_KEY, '{not json');
  const corrupted = new OptionsStore(corruptStorage);
  assert.equal(corrupted.recovered, true);
  assert.equal(corrupted.options.difficulty, 2);
});

test('transition controller handles deterministic fades, story effects, and screen swaps', () => {
  const transitions = new TransitionController();
  assert.equal(transitions.busy, false);
  transitions.fadeOut('black', 10);
  assert.equal(transitions.busy, true);
  assert.equal(transitions.overlayAlpha, 0);
  transitions.update(5);
  assert.ok(Math.abs(transitions.fade.alpha - 0.5) < 1e-9);
  transitions.update(5);
  assert.equal(transitions.fade.active, false);
  assert.equal(transitions.fade.alpha, 1);
  assert.equal(transitions.blackAlpha, 1);

  transitions.fadeIn('black', 10);
  assert.equal(transitions.fade.alpha, 1);
  transitions.update(5);
  assert.ok(Math.abs(transitions.fade.alpha - 0.5) < 1e-9);
  transitions.update(5);
  assert.equal(transitions.fade.active, false);
  assert.equal(transitions.blackAlpha, 0);

  transitions.flash('white', 4);
  assert.equal(transitions.fade.alpha, 1);
  transitions.update(2);
  assert.ok(Math.abs(transitions.fade.alpha - 0.5) < 1e-9);
  transitions.update(2);
  assert.equal(transitions.whiteAlpha, 0);

  transitions.applyStoryEffect(0, 1, 1);
  assert.equal(transitions.fade.active, true);
  transitions.update(1);
  assert.equal(transitions.whiteAlpha, 1);
  transitions.applyStoryEffect(0, 0, 60);
  assert.equal(transitions.fade.alpha, 1);
  transitions.update(30);
  assert.ok(Math.abs(transitions.fade.alpha - 0.5) < 1e-9);
  transitions.update(30);
  assert.equal(transitions.whiteAlpha, 0);
  assert.equal(transitions.fade.active, false);

  transitions.transitionScreen('a', 'b', 20, 'black');
  assert.equal(transitions.screen.active, true);
  assert.equal(transitions.screen.phase, 'out');
  transitions.update(5);
  assert.equal(transitions.screen.phase, 'out');
  assert.equal(transitions.screen.covered, false);
  transitions.update(5);
  assert.equal(transitions.screen.phase, 'in');
  assert.equal(transitions.screen.covered, true);
  assert.equal(transitions.overlayAlpha, 1);
  transitions.update(10);
  assert.equal(transitions.screen.completed, true);
  assert.equal(transitions.screen.phase, 'done');
  assert.equal(transitions.screen.active, false);
  assert.throws(() => transitions.update(-1), /invalid/);
  transitions.clear();
  assert.equal(transitions.busy, false);
});

test('audio mixer separates buses, crossfades BGM, ducks, and applies option volumes', () => {
  const context = new FakeAudioContext();
  const mixer = new GameAudioMixer({ context });
  mixer.ensureContext();
  assert.equal(context.gains.length, 5);
  assert.equal(mixer.masterGain.gain.value, 1);
  assert.equal(mixer.busGains.bgm.connected[0], mixer.masterGain);
  assert.equal(mixer.masterGain.connected[0], context.destination);
  mixer.applyOptionVolumes(10, 20);
  assert.equal(mixer.busVolumes.bgm, 0.5);
  assert.equal(mixer.busVolumes.se, 1);
  assert.equal(mixer.busVolumes.voice, 1);
  assert.equal(mixer.busGains.bgm.gain.value, 0.5);
  mixer.setMasterVolume(0.8);
  assert.equal(mixer.masterGain.gain.value, 0.8);

  const first = mixer.playBgm({ duration: 2, name: 'first' }, { id: 'bgm-1', loop: true, loopStart: 0.25, loopEnd: 1.75 });
  assert.equal(first.id, 'bgm-1');
  const firstSource = context.sources[0];
  assert.equal(firstSource.loop, true);
  assert.equal(firstSource.loopStart, 0.25);
  assert.equal(firstSource.loopEnd, 1.75);
  assert.deepEqual(firstSource.started, { when: 0, offset: 0 });
  assert.equal(mixer.currentBgm.playback, first);

  const second = mixer.crossfadeBgm({ duration: 2, name: 'second' }, { id: 'bgm-2', durationTicks: 20 });
  assert.equal(second.id, 'bgm-2');
  assert.equal(mixer.snapshot().tracks.length, 2);
  mixer.update(5);
  let snapshot = mixer.snapshot();
  const firstTrack = snapshot.tracks.find((track) => track.id === 'bgm-1');
  const secondTrack = snapshot.tracks.find((track) => track.id === 'bgm-2');
  assert.ok(Math.abs(firstTrack.volume - 0.75) < 1e-9);
  assert.ok(Math.abs(secondTrack.volume - 0.25) < 1e-9);
  mixer.update(15);
  snapshot = mixer.snapshot();
  assert.equal(snapshot.tracks.some((track) => track.id === 'bgm-1'), false);
  assert.equal(snapshot.bgmId, 'bgm-2');
  assert.ok(Math.abs(snapshot.tracks[0].volume - 1) < 1e-9);

  const se = mixer.playSe({ duration: 0.5 }, { id: 'se-1', volume: 0.75 });
  assert.equal(se.id, 'se-1');
  assert.equal(context.sources[2].connected[0].connected[0], mixer.busGains.se);
  assert.equal(context.sources[2].connected.length, 1);

  mixer.duckBus('bgm', 0.25, 10);
  mixer.update(5);
  assert.ok(Math.abs(mixer.busDuckScale.bgm - 0.625) < 1e-9);
  assert.ok(Math.abs(mixer.busGains.bgm.gain.value - 0.3125) < 1e-9);
  mixer.update(5);
  assert.ok(Math.abs(mixer.busDuckScale.bgm - 0.25) < 1e-9);
  assert.ok(Math.abs(mixer.busGains.bgm.gain.value - 0.125) < 1e-9);
  mixer.releaseDuck('bgm', 10);
  mixer.update(10);
  assert.equal(mixer.busDuckScale.bgm, 1);
  assert.equal(mixer.busGains.bgm.gain.value, 0.5);

  mixer.stopBgm(5);
  mixer.update(5);
  assert.equal(mixer.currentBgm, null);
  assert.equal(mixer.snapshot().tracks.some((track) => track.bus === 'bgm'), false);
  mixer.stopAll();
  assert.equal(mixer.snapshot().tracks.length, 0);
  assert.equal(mixer.update(0).tick, 45);
});

test('records store ranks arcade scores, persists verified replays, and imports/exports', () => {
  assert.equal(calculateArcadeScore({ difficulty: 0, wins: 0, totalTicks: 0 }), 65000);
  assert.equal(calculateArcadeScore({ difficulty: 4, wins: 9, totalTicks: 36000, perfectRounds: 2 }), 91000);
  const storage = createMemoryStorage();
  const store = new GameRecordsStore(storage, { now: () => '2026-02-02T00:00:00.000Z' });
  const low = store.addRanking({
    name: 'Sion',
    characterSlot: 0,
    characterKey: 'sion',
    characterName: 'Sion',
    difficulty: 1,
    wins: 9,
    totalTicks: 9000,
    stageCount: 9,
  });
  const high = store.addRanking({
    name: 'Arcueid',
    characterSlot: 1,
    characterKey: 'arc',
    characterName: 'Arcueid',
    difficulty: 3,
    wins: 9,
    totalTicks: 6000,
    stageCount: 9,
    perfectRounds: 3,
  });
  assert.ok(high.score > low.score);
  assert.deepEqual(store.listRankings().map((row) => row.name), ['Arcueid', 'Sion']);
  assert.equal(store.nextFreeReplaySlot(), 1);
  const replay = createSampleReplay(16);
  const saved = store.saveReplay(1, 'Arc vs Arc', replay);
  assert.equal(saved.slot, 1);
  assert.equal(saved.frameCount, 16);
  assert.equal(saved.durationTicks, 16);
  assert.equal(saved.hash, replay.hash);
  assert.equal(store.nextFreeReplaySlot(), 2);
  const listed = store.listReplays();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].characterP1, 'arc');
  const loaded = store.loadReplay(1);
  assert.equal(loaded.hash, replay.hash);
  assert.deepEqual(loaded.frames[2], replay.frames[2]);
  assert.throws(() => store.saveReplay(99, 'bad', replay), /slot/);
  assert.throws(() => store.saveReplay(2, 'bad', { ...replay, hash: '0000000000000000' }), /hash mismatch|invalid/i);
  const exported = store.exportRecords();
  const importedStore = new GameRecordsStore(createMemoryStorage());
  importedStore.importRecords(exported);
  assert.equal(importedStore.listRankings().length, 2);
  assert.equal(importedStore.listReplays().length, 1);
  assert.equal(importedStore.loadReplay(1).hash, replay.hash);
  assert.equal(store.deleteReplay(1), true);
  assert.equal(store.loadReplay(1), null);
  const corrupt = new GameRecordsStore(createMemoryStorage());
  corrupt.storage.setItem('mbaacc.records.v1', '{bad');
  const recovered = new GameRecordsStore(corrupt.storage);
  assert.equal(recovered.recovered, true);
  assert.deepEqual(recovered.listRankings(), []);
});

test('story table and script parsers cover the full retail corpus and validate errors', () => {
  const tableDir = projectPath('extracted', 'readable', 'text', '0007', 'story', 'battle');
  const tableFiles = fs.readdirSync(tableDir).filter((file) => file.endsWith('_table.txt.utf8.txt'));
  assert.equal(tableFiles.length, 38);
  let tableCount = 0;
  let rowCount = 0;
  for (const file of tableFiles) {
    const parsed = parseStoryTable(fs.readFileSync(path.join(tableDir, file), 'utf8'), file);
    tableCount += parsed.tables.length;
    rowCount += parsed.tables.reduce((total, table) => total + table.stages.length, 0);
  }
  assert.equal(tableCount, 221);
  assert.equal(rowCount, 1993);
  const arcTable = parseStoryTable(readArtifact('0007', 'story/battle/arc_table.txt.utf8.txt'), 'arc_table');
  assert.equal(arcTable.tableCount, 6);
  assert.equal(arcTable.tables[0].stages.length, 9);
  assert.deepEqual(
    {
      characterNo: arcTable.tables[0].stages[0].characterNo,
      bgNo: arcTable.tables[0].stages[0].bgNo,
      scriptFlag: arcTable.tables[0].stages[0].scriptFlag,
      cameraMove: arcTable.tables[0].stages[0].cameraMove,
    },
    { characterNo: 28, bgNo: 41, scriptFlag: 0, cameraMove: true },
  );
  const boss = parseStoryTable(readArtifact('0007', 'story/battle/boss_rash_table.txt.utf8.txt'), 'boss_rash');
  assert.equal(boss.tables.length, 1);
  assert.equal(boss.tables[0].stages.length, 8);
  assert.equal(boss.tables[0].stages[7].characterNo, 16);
  assert.equal(boss.tables[0].stages[7].bgNo, 58);
  assert.throws(() => parseStoryTable('2\n\n9\n00, 01, 0, 0, -1, 0\nED\n'), /ended after/);
  assert.throws(() => parseStoryTable('1\n\n1\n00, 01, 0, 0, -1, 0\n'), /expected ED/);
  assert.throws(() => parseStoryTable('1\n1\nBAD ROW\nED\n'), /malformed stage row/);

  const scriptDirs = ['0007', '0008'];
  let scriptFileCount = 0;
  let commandCount = 0;
  let dialogueCount = 0;
  const opcodes = new Set();
  const scripts = [];
  for (const archive of scriptDirs) {
    const directory = projectPath('extracted', 'readable', 'text', archive, 'story', 'battle');
    const files = fs.readdirSync(directory).filter((file) => file.endsWith('.txt.utf8.txt') && !file.includes('_table') && !file.includes('_win'));
    for (const file of files) {
      const script = parseStoryScript(fs.readFileSync(path.join(directory, file), 'utf8'), `${archive}/${file}`);
      scripts.push(script);
      scriptFileCount += 1;
      commandCount += script.commands.length;
      dialogueCount += script.dialogueBlocks.length;
      for (const command of script.commands) opcodes.add(command.opcode);
    }
  }
  assert.equal(scriptFileCount, 343);
  assert.equal(commandCount, 14518);
  assert.ok(dialogueCount > 4000);
  assert.equal(opcodes.size, 39);
  for (const opcode of opcodes) assert.ok(STORY_OPCODES.includes(opcode), opcode);
  assert.ok(STORY_OPCODES.includes('AF'));
  assert.ok(STORY_OPCODES.includes('END'));
  const allObserved = new Set(scripts.flatMap((script) => script.commands.map((command) => command.opcode)));
  assert.equal(allObserved.size, 39);
  assert.ok(scripts.every((script) => script.nodes.length > 0));

  const badOffset = '// note\nSW 1\nZZ 1\n';
  assert.throws(
    () => parseStoryScript(badOffset, 'bad.txt'),
    (error) => error instanceof StoryScriptError &&
      error.line === 3 &&
      error.column === 1 &&
      error.offset === badOffset.indexOf('ZZ') &&
      /unknown story command "ZZ"/.test(error.message),
  );
  const parsed = parseStoryScript('// comment\nMD 0 1\nFirst line\nSecond line\\\nMC//hidden\n', 'sample.txt');
  assert.equal(parsed.comments.length, 1);
  assert.equal(parsed.nodes[0].kind, 'command');
  assert.equal(parsed.nodes[0].opcode, 'MD');
  assert.equal(parsed.nodes[1].kind, 'dialogue');
  assert.equal(parsed.nodes[1].text, 'First line\nSecond line');
  assert.equal(parsed.nodes[2].kind, 'command');
  assert.equal(parsed.nodes[2].opcode, 'MC');
  assert.equal(parsed.nodes[2].comment, 'hidden');
});

test('story interpreter steps retail scripts and resolves faces, names, windows, sounds, backgrounds', () => {
  const arcScript = parseStoryScript(readArtifact('0008', 'story/battle/arc01.txt.utf8.txt'), 'arc01');
  assert.equal(arcScript.source, 'arc01');
  const player = new StoryPlayer(arcScript, { assets: STORY_ASSETS });
  player.update(0);
  assert.equal(player.state.blockingTicks, 100);
  assert.equal(player.state.tick, 0);
  player.update(60);
  assert.equal(player.state.tick, 60);
  assert.equal(player.state.blockingTicks, 40);
  assert.equal(player.waitingForAdvance, false);
  player.update(40);
  assert.equal(player.state.tick, 100);
  assert.equal(player.waitingForAdvance, true);
  assert.equal(player.state.bgmId, 73);
  assert.equal(player.state.backgroundId, null);
  assert.equal(player.state.faces[0].characterNo, 1);
  assert.equal(player.state.faces[0].expression, 0);
  assert.equal(player.state.lastSe.name, 'Arc_S0AA000');
  assert.match(player.state.dialogue.text, /ｔｏｎｉｇｈｔ/);
  assert.ok(player.state.window.visible);
  assert.equal(player.state.window.growTicks, 15);
  assert.equal(player.resolveFaceAsset(0).path, 'story/st_face/st_face01_00.dds');
  assert.equal(player.resolveNameAsset(0).path, 'story/st_name/st_name00_01.dds');
  assert.equal(player.resolveWindowAsset().path, 'story/window/st_win00.dds');
  assert.equal(player.resolveSoundAsset('Arc_S0AA000').path, 'se/story_se/Arc_S0AA000.ogg');
  assert.equal(player.resolveBgmAsset().path, 'Bgm/bgmme73.ogg');
  assert.ok(player.drainEvents().length > 0);
  assert.equal(player.drainEvents().length, 0);
  player.advance();
  assert.equal(player.waitingForAdvance, true);
  assert.match(player.state.dialogue.text, /ｃｈｅｒｒｙ　ｂｌｏｓｓｏｍｓ/);
  let guard = 0;
  while (!player.ended && guard < 2000) {
    if (player.waitingForAdvance) player.advance();
    else player.update(1000);
    guard += 1;
  }
  assert.equal(player.ended, true);
  assert.equal(player.state.history.length, 11);
  assert.equal(player.state.lastSe.name, 'Arc_S0AA010');

  const ending = parseStoryScript(readArtifact('0008', 'story/battle/akiha_ending.txt.utf8.txt'), 'akiha_ending');
  const endingPlayer = new StoryPlayer(ending, { assets: STORY_ASSETS });
  endingPlayer.update(0);
  endingPlayer.update(1);
  assert.equal(endingPlayer.state.creditsRequested, false);
  assert.equal(endingPlayer.state.fade.active, true);
  assert.equal(endingPlayer.state.bgmId, 90);
  assert.equal(endingPlayer.state.backgroundFlags, 300);
  endingPlayer.update(60);
  assert.equal(endingPlayer.state.creditsRequested, true);
  assert.equal(endingPlayer.state.creditsSpeed, 75);
  assert.equal(endingPlayer.state.fade.active, false);
  assert.ok(endingPlayer.state.window.visible);

  const synthetic = parseStoryScript([
    'EF 0 1 2',
    'SW 3',
    'FC 1 28 4',
    'WI 1 50 60 1',
    'SE Arc_S0AA001',
    'XM 1',
    'Synthetic line\\',
    'QS 8',
    'QE',
    'FD',
    'FD',
    'XW 0 5',
    'CG iv_bossG',
    'WS 1 0',
    'WT 2',
    'YS 16 6',
    'GW 0',
    'END',
  ].join('\n'), 'synthetic');
  const syntheticPlayer = new StoryPlayer(synthetic);
  syntheticPlayer.update(0);
  assert.equal(syntheticPlayer.state.blockingTicks, 2);
  syntheticPlayer.update(5);
  assert.equal(syntheticPlayer.waitingForAdvance, true);
  assert.equal(syntheticPlayer.state.faces[1].characterNo, 28);
  assert.equal(syntheticPlayer.state.faces[1].x, 50);
  assert.match(syntheticPlayer.state.dialogue.text, /Synthetic line/);
  syntheticPlayer.advance();
  assert.equal(syntheticPlayer.state.shake.active, false);
  assert.deepEqual(syntheticPlayer.state.faces, {});
  assert.equal(syntheticPlayer.state.window.alpha, 0);
  assert.ok(syntheticPlayer.state.effects.some((entry) => entry.startsWith('CG')));
  syntheticPlayer.update(100);
  assert.equal(syntheticPlayer.ended, true);
  assert.ok(syntheticPlayer.state.effects.some((entry) => entry.startsWith('YS')));

  for (const script of scriptsForInterpreter()) {
    const runtime = new StoryPlayer(script);
    runtime.update(0);
    let loops = 0;
    while (!runtime.ended && loops < 100000) {
      if (runtime.waitingForAdvance) runtime.advance();
      else runtime.update(1000);
      loops += 1;
    }
    assert.equal(runtime.ended, true, script.source);
  }
});

function scriptsForInterpreter() {
  const result = [];
  for (const archive of ['0007', '0008']) {
    const directory = projectPath('extracted', 'readable', 'text', archive, 'story', 'battle');
    for (const file of fs.readdirSync(directory).filter((name) => name.endsWith('.txt.utf8.txt') && !name.includes('_table') && !name.includes('_win'))) {
      result.push(parseStoryScript(fs.readFileSync(path.join(directory, file), 'utf8'), `${archive}/${file}`));
    }
  }
  return result;
}

test('arcade sessions resolve tables, stages, script candidates, and boss rush rows', () => {
  const tables = parseStoryTable(readArtifact('0007', 'story/battle/arc_table.txt.utf8.txt'), 'arc_table');
  const session = createArcadeSession({ tables, rng: () => 0 });
  assert.equal(session.tableIndex, 0);
  assert.equal(session.battles.length, 9);
  assert.equal(session.current.stageNumber, 1);
  assert.equal(session.current.opponentNo, 28);
  assert.equal(session.current.backgroundNo, 41);
  assert.equal(session.current.scriptFlag, 0);
  assert.equal(session.progress.current, 1);
  session.advance();
  assert.equal(session.current.stageNumber, 2);
  assert.equal(session.current.opponentNo, 0);
  session.seek(9);
  assert.equal(session.complete, true);
  assert.equal(session.current, null);
  session.reset();
  assert.equal(session.current.stageNumber, 1);
  const lastTable = createArcadeSession({ tables, rng: () => 0.999 });
  assert.equal(lastTable.tableIndex, 5);
  assert.throws(() => createArcadeSession({ tables, tableIndex: 99 }), /out of range/);
  assert.throws(() => createArcadeSession({ tables, rng: () => Number.NaN }), /finite/);

  const sion = CHARACTERS.find((entry) => entry.name === 'SION');
  assert.equal(arcadeTableKey(sion, 'arcade'), 'sion');
  assert.equal(arcadeTableKey(sion, 'bossRush'), 'boss_rash');
  assert.deepEqual(arcadeStartScriptCandidates('sion'), ['sion_start']);
  assert.deepEqual(arcadeStartScriptCandidates('sion', 'bossRush'), ['boss_rash_start00', 'sion_start']);
  assert.deepEqual(arcadeEndingScriptCandidates('ries'), ['ries_ending', 'riesEX_ending']);
  assert.deepEqual(arcadeEndingScriptCandidates('neco'), ['necoEx_ending', 'neco_ending']);
  assert.deepEqual(arcadeWinQuoteCandidates(sion), ['sion_win']);
  assert.deepEqual(arcadeStageScriptCandidates('sion', session.current), ['sion01', 'sion01_1']);
  assert.deepEqual(arcadeStageScriptCandidates('sion', { ...session.current, scriptFlag: -1 }), []);
  assert.deepEqual(arcadeStageScriptCandidates('sion', session.current, 'bossRush'), ['boss_rash_start00', 'boss_rash01']);

  const bossTable = parseStoryTable(readArtifact('0007', 'story/battle/boss_rash_table.txt.utf8.txt'), 'boss_rash');
  const bossSession = createArcadeSession({ tables: bossTable, tableIndex: 0 });
  assert.equal(bossSession.battles.length, 8);
  assert.deepEqual(bossSession.battles.map((battle) => battle.opponentNo), [59, 58, 73, 72, 85, 82, 53, 16]);
  assert.equal(
    bossSession.battles.filter((battle) => {
      const character = CHARACTERS.find((entry) => entry.slot === battle.opponentNo);
      return !character || character.assetStatus === 'missing';
    }).length,
    1,
  );
});

async function winCurrentBattle(shell, limit = 500) {
  const battle = shell.battle;
  assert.ok(battle, 'battle runtime exists');
  const simulation = battle.simulation;
  const p1 = simulation.fighters[0];
  const p2 = simulation.fighters[1];
  p2.hp = 1;
  p2.redHp = 1;
  p1.x = p2.x - 40 * 128;
  p1.prevX = p1.x;
  for (let tick = 0; tick < limit && shell.screen === 'battle'; tick += 1) {
    shell.inputs = [makeInput(5, tick % 16 === 0 ? INPUT_BUTTON.A : 0), makeInput()];
    await shell.update(1);
  }
  return simulation.snapshot();
}

test('complete offline versus flow navigates menus, selects characters/stages, fights, and saves replay', async () => {
  const shell = makeShell();
  shell.optionsStore.setOption('winCountVs', 1);
  assert.equal(shell.screen, 'title');
  await shell.press('confirm');
  assert.equal(shell.screen, 'mainMenu');
  shell.mainCursor = shell.mainMenuRows.findIndex((row) => row.id === 'VERSUS');
  await shell.press('confirm');
  assert.equal(shell.screen, 'versusMenu');
  assert.deepEqual(shell.versusMenuRows.map((row) => row.id), ['VS_PLAYER', 'VS_CPU', 'VS_CvC', 'VS_REPLAY', 'VS_RETURN']);
  await shell.press('confirm');
  assert.equal(shell.screen, 'charSelect');
  assert.equal(shell.charSelect.mode, 'pvp');
  assert.equal(shell.selectableCharacters.length, 32);
  assert.equal(shell.charSelect.selections[0].characterNo, 1);
  await shell.press('styleNext');
  await shell.press('paletteNext');
  assert.equal(shell.charSelect.selections[0].styleIndex, 1);
  assert.equal(shell.charSelect.selections[0].paletteIndex, 1);
  await shell.press('stylePrev');
  await shell.press('palettePrev');
  assert.equal(shell.charSelect.selections[0].styleIndex, 0);
  assert.equal(shell.charSelect.selections[0].paletteIndex, 0);
  await shell.press('right');
  await shell.press('left');
  assert.equal(shell.charSelect.selections[0].characterNo, 1);
  await shell.press('confirm');
  assert.equal(shell.charSelect.activePlayer, 1);
  assert.equal(shell.charSelect.locked[0], true);
  await shell.press('confirm');
  assert.equal(shell.screen, 'stageSelect');
  assert.equal(shell.selectableStages.length, 55);
  assert.equal(shell.selectableStages[shell.stageCursor].id, 1);
  await shell.press('confirm');
  assert.equal(shell.screen, 'battle');
  assert.equal(shell.battle.mode, 'pvp');
  assert.equal(shell.battle.stage.id, 1);
  assert.ok(shell.battle.header);
  assert.ok(shell.battle.recorder);
  const snapshot = await winCurrentBattle(shell);
  assert.equal(snapshot.phase, 'matchEnd');
  assert.equal(snapshot.matchWinner, 0);
  assert.equal(shell.screen, 'result');
  assert.equal(shell.result.matchWinner, 0);
  assert.equal(shell.result.matchDraw, false);
  assert.deepEqual(shell.result.actions.map((action) => action.id), ['onceAgain', 'saveReplay', 'characterSelect', 'returnTitle']);
  assert.ok(shell.result.replay);
  assert.ok(shell.result.header);
  assert.ok(shell.result.winQuote, 'retail ARC win quote loaded');
  assert.match(shell.result.winQuote.text, /Arcueid|Arcuied|world|battle|fight|Master|my|I/i);
  const saved = shell.saveCurrentReplay();
  assert.equal(saved.slot, 1);
  assert.equal(shell.result.savedSlot, 1);
  assert.equal(shell.recordsStore.listReplays().length, 1);
  assert.match(shell.message, /REPLAY SAVED TO SLOT 1/);
  await shell.press('confirm');
  assert.equal(shell.screen, 'battle');
  assert.equal(shell.result, null);
  assert.equal(shell.battle.mode, 'pvp');
  await winCurrentBattle(shell);
  assert.equal(shell.screen, 'result');
  const returnIndex = shell.result.actions.findIndex((action) => action.id === 'returnTitle');
  shell.result.cursor = returnIndex;
  await shell.press('confirm');
  assert.equal(shell.screen, 'mainMenu');
  assert.equal(shell.battle, null);
});

test('options and key-config screens cycle values and persist through the shell', async () => {
  const shell = makeShell();
  await shell.press('confirm');
  shell.mainCursor = shell.mainMenuRows.findIndex((row) => row.id === 'OPTION_MODE');
  await shell.press('confirm');
  assert.equal(shell.screen, 'options');
  const rows = shell.optionRows();
  assert.equal(rows.length, 20);
  assert.equal(shell.optionsCursor, 0);
  await shell.press('right');
  assert.equal(shell.optionsStore.options.difficulty, 3);
  assert.equal(shell.optionRows()[0].value, 'HARD');
  await shell.press('left');
  assert.equal(shell.optionsStore.options.difficulty, 2);
  const stored = new OptionsStore(shell.optionsStore.storage);
  assert.equal(stored.options.difficulty, 2);
  shell.optionsCursor = rows.findIndex((row) => row.id === 'KeyConfig');
  await shell.press('confirm');
  assert.equal(shell.screen, 'keyConfig');
  assert.equal(shell.keyConfigRows().length, 96);
  await shell.press('right');
  assert.equal(shell.keyConfig.players[0].values[0], 1);
  await shell.press('switchPlayer');
  await shell.press('right');
  assert.equal(shell.keyConfig.players[1].values[0], 1);
  await shell.press('left');
  assert.equal(shell.keyConfig.players[1].values[0], 0);
  await shell.press('cancel');
  assert.equal(shell.screen, 'options');
  shell.optionsCursor = shell.optionRows().findIndex((row) => row.id === 'Default');
  await shell.press('confirm');
  assert.equal(shell.optionsStore.options.difficulty, 2);
  assert.match(shell.message, /DEFAULT/);
  shell.optionsCursor = shell.optionRows().findIndex((row) => row.id === 'Exit');
  await shell.press('confirm');
  assert.equal(shell.screen, 'mainMenu');
});

test('training menu applies settings, supports dummy controls, and resets KO rounds', async () => {
  const shell = makeShell();
  await shell.startTraining(
    { characterNo: 1, styleIndex: 0, paletteIndex: 0 },
    { characterNo: 1, styleIndex: 0, paletteIndex: 0 },
    STAGES[0],
  );
  assert.equal(shell.screen, 'battle');
  assert.equal(shell.battle.mode, 'training');
  assert.equal(shell.battle.rules.roundSeconds, 9999);
  await shell.press('pause');
  assert.equal(shell.screen, 'trainingMenu');
  assert.equal(shell.battle.paused, true);
  const trainingRows = shell.trainingRows();
  assert.ok(trainingRows.length > 20);
  const lifeIndex = trainingRows.findIndex((row) => row.id === 'PS_LIFE');
  shell.trainingCursor = lifeIndex;
  await shell.press('right');
  assert.equal(shell.trainingSettings.playerLife, 1);
  const enemyIndex = trainingRows.findIndex((row) => row.id === 'ENEMY_STATUS');
  shell.trainingCursor = enemyIndex;
  await shell.press('right');
  assert.equal(shell.trainingSettings.enemyStatus, 1);
  const recordingIndex = trainingRows.findIndex((row) => row.id === 'DUMMY_RECORDING');
  shell.trainingCursor = recordingIndex;
  await shell.press('confirm');
  assert.equal(shell.trainingSettings.dummyRecording, true);
  const viewIndex = trainingRows.findIndex((row) => row.id === 'VIEW_SCREEN');
  shell.trainingCursor = viewIndex;
  await shell.press('confirm');
  assert.equal(shell.screen, 'battle');
  assert.equal(shell.battle.paused, false);

  shell.trainingSettings.enemyStatus = 0;
  shell.battle.simulation.fighters[1].hp = 1;
  shell.battle.simulation.fighters[1].redHp = 1;
  shell.battle.simulation.fighters[0].x = shell.battle.simulation.fighters[1].x - 40 * 128;
  for (let tick = 0; tick < 400; tick += 1) {
    shell.inputs = [makeInput(5, tick % 16 === 0 ? INPUT_BUTTON.A : 0), makeInput()];
    await shell.update(1);
  }
  assert.equal(shell.screen, 'battle');
  assert.equal(shell.result, null);
  assert.ok(shell.battle.simulation.tick > 100);
  await shell.press('pause');
  const selectIndex = shell.trainingRows().findIndex((row) => row.id === 'CHARACTER_SELECT');
  shell.trainingCursor = selectIndex;
  await shell.press('confirm');
  assert.equal(shell.screen, 'charSelect');
  assert.equal(shell.charSelect.mode, 'training');
});

test('arcade mode runs all battles, story scenes, ending, credits, and writes a ranking', async () => {
  const shell = makeShell({ rng: () => 0 });
  await shell.startArcade({ characterNo: 0, styleIndex: 0, paletteIndex: 0 }, 'arcade');
  assert.equal(shell.screen, 'story');
  assert.equal(shell.storyContext.kind, 'arcadeStart');
  await shell.skipStory();
  assert.equal(shell.screen, 'battle');
  assert.equal(shell.battle.mode, 'arcade');
  assert.equal(shell.arcade.session.battles.length, 9);
  let battlesWon = 0;
  for (let guard = 0; guard < 80 && shell.screen !== 'ranking'; guard += 1) {
    if (shell.screen === 'story') {
      await shell.skipStory();
      continue;
    }
    if (shell.screen === 'battle') {
      await winCurrentBattle(shell);
      continue;
    }
    if (shell.screen === 'result') {
      assert.equal(shell.result.arcadeWin, true);
      assert.equal(shell.result.matchWinner, 0);
      assert.ok(shell.result.winQuote, 'arcade win quote loaded');
      const next = shell.result.actions[0];
      assert.equal(next.id, 'next');
      const finalStage = shell.arcade.session.cursor + 1 >= shell.arcade.session.battles.length;
      assert.equal(next.label, finalStage ? 'ENDING' : 'NEXT BATTLE');
      if (!finalStage) {
        assert.equal(shell.saveCurrentReplay(1).slot, 1);
      }
      battlesWon += 1;
      await shell.press('confirm');
      continue;
    }
    if (shell.screen === 'credits') {
      assert.ok(shell.credits.staffRoll);
      assert.ok(shell.credits.staffRoll.entries.length > 50);
      assert.ok(shell.credits.duration >= 240);
      await shell.press('confirm');
      continue;
    }
    assert.fail(`unexpected arcade screen ${shell.screen}`);
  }
  assert.equal(shell.screen, 'ranking');
  assert.equal(battlesWon, 9);
  const rankings = shell.recordsStore.listRankings();
  assert.equal(rankings.length, 1);
  assert.equal(rankings[0].characterKey, 'sion');
  assert.equal(rankings[0].wins, 9);
  assert.equal(rankings[0].stageCount, 9);
  assert.ok(rankings[0].score > 0);
  assert.match(shell.message, /ARCADE CLEAR/);
  assert.equal(shell.arcade, null);
});

test('replay select plays a saved replay and pause returns to replay selection', async () => {
  const shell = makeShell();
  shell.optionsStore.setOption('winCountVs', 1);
  await shell.startVersusMatch(
    'pvp',
    { characterNo: 1, styleIndex: 0, paletteIndex: 0 },
    { characterNo: 1, styleIndex: 0, paletteIndex: 0 },
    STAGES[0],
  );
  await winCurrentBattle(shell);
  assert.equal(shell.screen, 'result');
  const saved = shell.saveCurrentReplay();
  assert.equal(saved.slot, 1);
  assert.ok(saved.frameCount > 10);
  shell.recordsStore.saveReplay(2, 'Second Replay', shell.result.replay, '2026-01-02T00:00:00.000Z');
  shell.openReplaySelect('versusMenu');
  assert.equal(shell.screen, 'replaySelect');
  assert.equal(shell.replayRows().length, 3);
  assert.equal(shell.replayRows()[0].id, '1');
  assert.match(shell.replayRows()[1].label, /Second Replay/);
  await shell.press('confirm');
  assert.equal(shell.screen, 'battle');
  assert.equal(shell.battle.mode, 'replay');
  assert.ok(shell.battle.replayPlayer);
  assert.equal(shell.battle.recorder, null);
  await shell.update(60);
  assert.ok(shell.battle.simulation.tick >= 60);
  await shell.press('pause');
  assert.equal(shell.screen, 'pause');
  const pauseRows = shell.pause.rows;
  assert.deepEqual(pauseRows.map((row) => row.id), [
    'CONTINUE',
    'COMMAND_LIST',
    'VIEW_SCREEN',
    'RETURN_REPLAY_FILE_SELECT',
    'RETURN_TITLE',
  ]);
  shell.pause.cursor = pauseRows.findIndex((row) => row.id === 'RETURN_REPLAY_FILE_SELECT');
  await shell.press('confirm');
  assert.equal(shell.screen, 'replaySelect');
  assert.equal(shell.battle, null);
});

test('every selectable character has decodable sprites, compilable scripts, and a deterministic simulation', { timeout: 120000 }, () => {
  const selectable = CHARACTERS.filter((entry) => entry.selectable);
  assert.equal(selectable.length, 32);
  let spritesDecoded = 0;
  for (const character of selectable) {
    const sprites = decodeCg(readRaw(`0002/${character.cgPath}`));
    assert.ok(sprites.length > 0, `${character.name} sprites`);
    spritesDecoded += sprites.length;
    const ha6 = parseHa6(readRaw(`0002/${character.ha6Path}`));
    const compiled = compileHa6Character(ha6);
    assert.equal(compiled.animations.length, 1000, `${character.name} animations`);
    const simulation = new FightSimulation({
      p1: { character: compiled, styleIndex: 0, name: character.key },
      p2: { character: ARC_COMPILED, styleIndex: 0, name: 'arc' },
      config: FIGHT_CONFIG,
      rules: { introTicks: 0, roundsToWin: 1 },
      moveMap: ARC_DEFAULT_MOVE_MAP,
    });
    for (let tick = 0; tick < 8; tick += 1) {
      const snapshot = simulation.step([makeInput(), makeInput()]);
      assert.ok(Number.isFinite(snapshot.fighters[0].x));
      assert.ok(Number.isFinite(snapshot.fighters[0].y));
      assert.ok(Number.isFinite(snapshot.fighters[0].hp));
    }
    assert.match(simulation.stateHash(), /^[0-9a-f]{16}$/);
  }
  assert.ok(spritesDecoded > 30000);

  for (const special of CHARACTERS.filter((entry) => entry.name !== 'G_CHAOS' && !entry.selectable)) {
    assert.ok(special.cg, `${special.name} has a sprite source`);
    assert.ok(special.ha6, `${special.name} has HA6`);
    const compiled = compileHa6Character(parseHa6(readRaw(`0002/${special.ha6Path}`)));
    assert.equal(compiled.animations.length, 1000, `${special.name} animations`);
  }
  const giantChaos = CHARACTERS.find((entry) => entry.name === 'G_CHAOS');
  assert.equal(giantChaos.cg, null);
  assert.equal(giantChaos.ha6, null);
  assert.equal(giantChaos.assetStatus, 'missing');
});

test('repeated 5A attacks reset hit targets and can KO a passive opponent', () => {
  const simulation = new FightSimulation({
    p1: { character: ARC_COMPILED, styleIndex: 0 },
    p2: { character: ARC_COMPILED, styleIndex: 0 },
    config: FIGHT_CONFIG,
    rules: { introTicks: 0, koTicks: 2, roundEndTicks: 5, roundsToWin: 1 },
  });
  simulation.fighters[0].x = simulation.fighters[1].x - 40 * 128;
  simulation.fighters[0].prevX = simulation.fighters[0].x;
  let hits = 0;
  let snapshot = simulation.snapshot();
  for (let tick = 1; tick <= 2400 && snapshot.phase !== 'matchEnd'; tick += 1) {
    const distance = Math.abs(simulation.fighters[0].x - simulation.fighters[1].x) / 128;
    const direction = distance > 45 ? 6 : 5;
    const press = distance <= 50 && tick % 16 === 0;
    snapshot = simulation.step([
      makeInput(direction, press ? INPUT_BUTTON.A : 0),
      makeInput(),
    ]);
    hits += snapshot.events.filter((event) => event.type === 'hit').length;
  }
  assert.ok(hits >= 2, `expected at least 2 hits, received ${hits}`);
  assert.equal(snapshot.phase, 'matchEnd');
  assert.equal(snapshot.matchWinner, 0);
});
