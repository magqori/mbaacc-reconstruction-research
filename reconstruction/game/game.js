import {
  AssetLoader,
  AssetSourceError,
  CgReader,
  GameAudioMixer,
  GameRecordsStore,
  GameShell,
  INPUT_BUTTON,
  OfflineDiagnostics,
  OfflineError,
  OptionsStore,
  TransitionController,
  buildCharacterRegistry,
  buildFightDebugOverlay,
  buildGameMenus,
  buildManifestPathIndex,
  buildStageRegistry,
  buildStoryAssetIndex,
  collectOfflineEnvironmentDiagnostics,
  compileHa6Character,
  createAnimationDrawList,
  directionFromAxes,
  extractHa6Animations,
  extractPatRuntime,
  findCharacterEntry,
  findStageEntry,
  findStorySound,
  getOptionChoiceLabel,
  getPaletteRowBytes,
  getResolution,
  loadPreferredText,
  makeInput,
  mapWorldToCanvas,
  mergeHa6Layers,
  normalizeManifestPath,
  openInstalledOfflineAssetRuntime,
  parseAppConfig,
  parseBgList,
  parseCharacterSelect,
  parseCommandList,
  parseFightConfig,
  parseKeyConfig,
  parseBgmake,
  parseOptionInfo,
  parsePauseInfo,
  parseSeList,
  parseStaffRoll,
  parseStoryScript,
  parseStoryTable,
  parseTrainingInfo,
  parseVsResultInfo,
  parseWinQuotes,
  resolveCgFrameDraw,
  resolvePatPatternLayers,
} from '../dist/index.js';

const WIDTH = 800;
const HEIGHT = 600;
const NATIVE_WIDTH = 640;
const NATIVE_HEIGHT = 480;
const SCENE_SCALE = WIDTH / NATIVE_WIDTH;
const FIGHT_SPRITE_ANCHOR_Y = 217;
const CHARACTER_ANCHOR_X = WIDTH / 2;
const CHARACTER_ANCHOR_Y = 500;
const FONT_FAMILY = '"DejaVu Sans Condensed", "Arial Narrow", "Meiryo", "Yu Gothic", "MS Gothic", "Segoe UI", Tahoma, sans-serif';
const SERIF_FAMILY = 'Georgia, "Times New Roman", "Yu Mincho", "MS Mincho", serif';
const MONO_FAMILY = '"DejaVu Sans Mono", Consolas, monospace';
const diagnostics = new OfflineDiagnostics({ scope: 'MBAACC game' });

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const openingMovie = document.getElementById('openingMovie');
const loadingOverlay = document.getElementById('loadingOverlay');
const loadingText = document.getElementById('loadingText');
const statusBar = document.getElementById('statusBar');
const toastElement = document.getElementById('toast');
const pauseButton = document.getElementById('pauseButton');
const skipButton = document.getElementById('skipButton');
const debugButton = document.getElementById('debugButton');
const confirmButton = document.getElementById('confirmButton');
const cancelButton = document.getElementById('cancelButton');

const FALLBACK_GAME_MENU = `[Information]
ARCADE_MODE = Follow a story and fight computer opponents.
VERSUS = Fight another player or the computer.
VS_PLAYER = Fight another player.
VS_CPU = Fight the computer.
VS_CvC = Spectate a fight between computer opponents.
VS_REPLAY = View replays.
VS_RETURN = Return to previous screen.
TRAINING_MODE = Practice special moves and combos.
OPTION_MODE = Change game settings.
RANKING_VIEW = View arcade mode rankings.
NETWORK_MODE = Fight an opponent over a network.
RETURN_TITLE = Return to title.
EXIT_GAME = Exit game.
`;

const FALLBACK_OPTION_INFO = `[Information]
Difficulty = Set difficulty level.
DamageLevel = Set damage level.
WinCount = Set win count for arcade mode.
WinCount(VS) = Set win count for versus mode.
TimeSpeed = Set timer speed.
SeVolume = Set sound effects and voice volume.
BgmVolume = Set music volume.
StageAnimation = Set stage animations.
CharaFilter = Set filter for character sprites.
ReplaySave = Set replay save method.
ViewFPS = Set frame rate indicator.
FrameSkip = Set frame skipping.
ASPECT_RATIO = Set full screen aspect ratio.
SCREEN_FILTER = Set filter for entire screen.
Resolution = Set screen resolution.
ScreenMode = Set screen mode.
ChangeScreen = Run screen settings.
Default = Restore default settings.
Exit = Return to main menu.
`;

const FALLBACK_PAUSE = `[Information]
CONTINUE = Return to game.
COMMAND_LIST = View command list.
VIEW_SCREEN = View game screen.
CHARACTER_SELECT = Return to character selection.
RETURN_TITLE = Return to main menu.
RESET_ROUND = Play from beginning of round.
NEXT_ROUND = Play from beginning of next round.
PREVIOUS_ROUND = Play from beginning of previous round.
RETURN_REPLAY_FILE_SELECT = Return to replay selection.
`;

const FALLBACK_VS_RESULT = `[Information]
ONCE_AGAIN = Fight once again.
RETURN_TITLE = Return to main menu.
EXIT_VS_GAME = Return to network menu.
SAVE_REPLAY = Save replay.
CHARACTER_SELECT = Return to character selection.
REPLAY_FILE_SELECT = Return to replay selection.
`;

const FALLBACK_TRAINING = `[Information]
ENEMY_STATUS = Set enemy status.
ENEMY_STATUS_0 = >Standing.
ENEMY_STATUS_1 = >Jumping.
ENEMY_STATUS_2 = >Crouching.
ENEMY_STATUS_3 = >Computer controlled.
ENEMY_STATUS_4 = >Player controlled.
ENEMY_STATUS_5 = >Dummy recording.
PS_LIFE = Set life gauge.
PS_LIFE_0 = >Recover to 100%.
PS_LIFE_1 = >Recover to 75%.
PS_LIFE_2 = >Recover to 50%.
PS_LIFE_3 = >Recover to 25%.
PS_LIFE_4 = >No recovery. A KO will occur.
PS_MAGIC_CIRCUIT = Set magic circuit gauge.
PS_MAGIC_CIRCUIT_0 = >Normal.
PS_MAGIC_CIRCUIT_1 = >Increase until MAX.
PS_MAGIC_CIRCUIT_2 = >Increase until just before MAX.
PS_MAGIC_CIRCUIT_3 = >No decrease after MAX.
PS_GUARD_GAUGE = Set guard gauge maximum value.
PS_GUARD_GAUGE_0 = >100%.
PS_GUARD_GAUGE_1 = >75%.
PS_GUARD_GAUGE_2 = >50%.
PS_GUARD_GAUGE_3 = >25%.
PS_GUARD_GAUGE_4 = >0%.
PS_GUARD_QUALITY = Set guard gauge defense value.
PS_GUARD_QUALITY_0 = >100%.
PS_GUARD_QUALITY_1 = >75%.
PS_GUARD_QUALITY_2 = >50%.
PS_GUARD_QUALITY_3 = >25%.
PS_GUARD_QUALITY_4 = >0%.
PS_COUNTER_HIT = Set counter hit.
PS_COUNTER_HIT_0 = >Normal.
PS_COUNTER_HIT_1 = >Attacks become counters.
PS_COUNTER_HIT_2 = >Attacks become low counters.
PS_COUNTER_HIT_3 = >Attacks become high counters.
PS_COUNTER_HIT_4 = >Attacks become random counters.
PS_COUNTER_HIT_5 = >Attacks become random low counters.
PS_COUNTER_HIT_6 = >Attacks become random high counters.
PS_CRITICAL_HIT = Set critical hit.
PS_CRITICAL_HIT_0 = >Critical hits will occur.
PS_CRITICAL_HIT_1 = >Critical hits will not occur.
ES_ENEMY_ACTION = Set enemy action.
ES_ENEMY_ACTION_0 = >No action.
ES_ENEMY_ACTION_1 = >Use A button at fixed intervals.
ES_ENEMY_ACTION_2 = >Use B button at fixed intervals.
ES_ENEMY_ACTION_3 = >Use C button at fixed intervals.
ES_ENEMY_ACTION_4 = >Use D button at fixed intervals.
ES_ENEMY_ACTION_5 = >Counterattack with A button.
ES_ENEMY_ACTION_6 = >Counterattack with B button.
ES_ENEMY_ACTION_7 = >Counterattack with C button.
ES_ENEMY_ACTION_8 = >Counterattack with D button.
ES_ENEMY_DEFENCE = Set enemy defense.
ES_ENEMY_DEFENCE_0 = >No defense.
ES_ENEMY_DEFENCE_1 = >Guard all attacks.
ES_ENEMY_DEFENCE_2 = >Guard with assigned status.
ES_ENEMY_DEFENCE_3 = >Shield all attacks.
ES_ENEMY_DEFENCE_4 = >Shield all attacks with assigned status.
ES_ENEMY_DEFENCE_5 = >Dodge all attacks.
ES_ENEMY_DEFENCETYPE = Set enemy defense type.
ES_ENEMY_DEFENCETYPE_0 = >Normal.
ES_ENEMY_DEFENCETYPE_1 = >Use assigned defense directly after attacks.
ES_ENEMY_DEFENCETYPE_2 = >Use assigned defense at random.
ES_AIR_RECOVERY = Set air recovery.
ES_AIR_RECOVERY_0 = >Recover vertically.
ES_AIR_RECOVERY_1 = >Recover backwards.
ES_AIR_RECOVERY_2 = >Recover forwards.
ES_AIR_RECOVERY_3 = >Recover in a random direction.
ES_AIR_RECOVERY_4 = >Recover at random in a random direction.
ES_AIR_RECOVERY_5 = >No recovery.
ES_DOWN_RECOVERY = Set down recovery.
ES_DOWN_RECOVERY_0 = >Recover vertically.
ES_DOWN_RECOVERY_1 = >Recover backwards.
ES_DOWN_RECOVERY_2 = >Recover forwards.
ES_DOWN_RECOVERY_3 = >Recover in a random direction.
ES_DOWN_RECOVERY_4 = >Recover at random in a random direction.
ES_DOWN_RECOVERY_5 = >No recovery.
ES_THROW_RECOVERY = Set throw recovery.
ES_THROW_RECOVERY_0 = >Normal.
ES_THROW_RECOVERY_1 = >Throw recover.
ES_THROW_RECOVERY_2 = >Throw recover with late timing.
ES_THROW_RECOVERY_3 = >Throw recover with random timing.
ES_THROW_RECOVERY_4 = >Throw recover at random.
ES_THROW_RECOVERY_5 = >Throw recover at random with late timing.
ES_THROW_RECOVERY_6 = >Throw recover at random with random timing.
ES_REDUCE_DAMAGE = Set reduce damage.
ES_REDUCE_DAMAGE_0 = >Normal.
ES_REDUCE_DAMAGE_1 = >All attacks.
ES_REDUCE_DAMAGE_2 = >Random.
TD_ATTACK_DISPLAY = Set attack display.
TD_ATTACK_DISPLAY_0 = >No display.
TD_ATTACK_DISPLAY_1 = >Display combo and damage information.
TD_ATTACK_DISPLAY_2 = >Display hit attack information.
TD_INPUT_DISPLAY = Set input display.
TD_INPUT_DISPLAY_0 = >No display.
TD_INPUT_DISPLAY_1 = >Display.
TD_INPUT_DISPLAY_2 = >Display.
DS_REPLAY_TIME_DISPLAY = Set replay time display.
DS_REPLAY_TIME_DISPLAY_0 = >Display.
DS_REPLAY_TIME_DISPLAY_1 = >No display.
DS_REPLAY_TYPE = Set replay type.
DS_REPLAY_TYPE_0 = >Replay automatically or when Function Button 2 is pressed.
DS_REPLAY_TYPE_1 = >Replay when possible or when Function Button 2 is pressed.
DS_REPLAY_TYPE_2 = >Replay when Function Button 2 is pressed.
DS_REPLAY_SLOT = Set replay slot.
DS_REPLAY_SLOT_0 = >Select current slot.
DS_REPLAY_SLOT_1 = >Select at random.
`;

const FALLBACK_KEY_CONFIG = `[KeyConfig]
P0_Num= 0
P0_Name=
P1_Num= 0
P1_Name=
P2_Num= 0
P2_Name=
P3_Num= 0
P3_Name=
NoKeyboard= 0
`;

const state = {
  loader: null,
  offlineRuntime: null,
  rootFetch: null,
  baseUrl: null,
  manifest: null,
  pathIndex: null,
  recordLookup: new Map(),
  characters: [],
  stages: [],
  stageById: new Map(),
  storyAssets: null,
  bgmEntries: [],
  bgmById: new Map(),
  optionsStore: null,
  recordsStore: null,
  audioMixer: null,
  shell: null,
  optionsInfo: {},
  trainingGroups: [],
  storyProvider: null,
  imageCache: new Map(),
  tintCache: new Map(),
  chromaCache: new Map(),
  characterBundles: new Map(),
  cselPreviews: new Map(),
  stageImageState: new Map(),
  stageLayouts: new Map(),
  activeScreen: null,
  previousSnapshot: null,
  clickTargets: [],
  keys: new Set(),
  keyCodes: new Set(),
  frameTime: 0,
  lastFrameTimestamp: 0,
  fps: 60,
  actionBusy: false,
  toastTimer: 0,
  audioStarted: false,
  currentBgmId: null,
  currentStorySeKey: null,
  currentStoryBgmKey: null,
  storyAudioToken: 0,
  storyVoiceRequest: 0,
  storyVoicePlayback: null,
  normalSeBuffers: new Map(),
  bgmBuffers: new Map(),
  characterSeLists: new Map(),
  characterSeBuffers: new Map(),
  battleAttackSoundKeys: ['', ''],
  battleVoiceRequest: 0,
  lastUiSoundKey: '',
  lastUiSoundAt: 0,
  debugOverlayVisible: false,
  lastBattleBgmId: 1,
  lastCharCursor: -1,
  lastStyleIndex: 0,
  lastPaletteIndex: 0,
  charPanelMode: 'character',
  charPanelUntil: 0,
  versusSplashUntil: 0,
  routeMapUntil: 0,
  movieStarted: false,
  movieVisible: false,
};

function errorMessage(error) {
  if (error instanceof AssetSourceError) return `${error.code}: ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}

function setLoading(text, hidden = false) {
  if (loadingText) loadingText.textContent = text;
  if (loadingOverlay) loadingOverlay.classList.toggle('hidden', hidden);
}

function showToast(text) {
  if (!toastElement) return;
  toastElement.textContent = text;
  toastElement.classList.add('visible');
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => toastElement.classList.remove('visible'), 2600);
}

function hideOpeningMovie() {
  state.movieStarted = true;
  state.movieVisible = false;
  if (!openingMovie) return;
  openingMovie.classList.remove('visible');
  try {
    if (!openingMovie.paused) openingMovie.pause();
  } catch {
    // The browser may reject pause before metadata is available.
  }
  if (state.audioStarted && state.shell?.screen === 'title') playPreferredBgm([99, 1]);
}

function startOpeningMovie() {
  if (!openingMovie || state.movieStarted) return;
  state.movieStarted = true;
  state.movieVisible = true;
  openingMovie.classList.add('visible');
  openingMovie.muted = false;
  openingMovie.currentTime = 0;
  openingMovie.addEventListener('ended', hideOpeningMovie, { once: true });
  openingMovie.addEventListener('error', hideOpeningMovie, { once: true });
  const attempt = openingMovie.play();
  if (attempt && typeof attempt.catch === 'function') {
    attempt.catch(() => {
      if (!state.movieVisible) return;
      openingMovie.muted = true;
      const retry = openingMovie.play();
      if (retry && typeof retry.catch === 'function') retry.catch(hideOpeningMovie);
    });
  }
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function cleanGameText(text) {
  return String(text ?? '')
    .replaceAll('\\n', ' ')
    .replace(/\\?@COLOR@<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapText(context, text, maxWidth) {
  const lines = [];
  const paragraphs = String(text ?? '').split('\n');
  for (const paragraph of paragraphs) {
    if (paragraph === '') {
      lines.push('');
      continue;
    }
    let current = '';
    for (const character of Array.from(paragraph)) {
      const next = current + character;
      if (current && context.measureText(next).width > maxWidth) {
        lines.push(current);
        current = character;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawOutlinedText(context, text, x, y, options = {}) {
  context.save();
  context.font = options.font ?? `16px ${FONT_FAMILY}`;
  context.textAlign = options.align ?? 'left';
  context.textBaseline = options.baseline ?? 'alphabetic';
  context.lineWidth = options.strokeWidth ?? 3;
  context.strokeStyle = options.stroke ?? 'rgba(0,0,0,0.8)';
  context.fillStyle = options.fill ?? '#ffffff';
  if (options.alpha !== undefined) context.globalAlpha = options.alpha;
  context.strokeText(String(text), x, y);
  context.fillText(String(text), x, y);
  context.restore();
}

function drawNativeItalicText(context, text, x, y, options = {}) {
  const value = String(text ?? '');
  if (!value) return;
  context.save();
  context.font = options.font ?? `700 22px ${FONT_FAMILY}`;
  context.textAlign = options.align ?? 'left';
  context.textBaseline = options.baseline ?? 'alphabetic';
  context.translate(x, y);
  context.transform(1, 0, options.skew ?? -0.165, 1, 0, 0);
  if (options.alpha !== undefined) context.globalAlpha = options.alpha;
  if (options.shadow) {
    context.shadowColor = options.shadow;
    context.shadowBlur = options.shadowBlur ?? 8;
  }
  if (options.stroke) {
    context.lineJoin = 'round';
    context.lineWidth = options.strokeWidth ?? 3;
    context.strokeStyle = options.stroke;
    context.strokeText(value, 0, 0);
  }
  context.fillStyle = options.fill ?? '#ffffff';
  context.fillText(value, 0, 0);
  context.restore();
}

function drawNativeMonoText(context, text, x, y, options = {}) {
  const value = String(text ?? '');
  if (!value) return;
  context.save();
  context.font = options.font ?? `500 18px ${MONO_FAMILY}`;
  context.textAlign = options.align ?? 'left';
  context.textBaseline = options.baseline ?? 'alphabetic';
  if (options.alpha !== undefined) context.globalAlpha = options.alpha;
  if (options.shadow) {
    context.shadowColor = options.shadow;
    context.shadowBlur = options.shadowBlur ?? 6;
  }
  if (options.stroke) {
    context.lineJoin = 'round';
    context.lineWidth = options.strokeWidth ?? 3;
    context.strokeStyle = options.stroke;
    context.strokeText(value, x, y);
  }
  context.fillStyle = options.fill ?? '#ffffff';
  context.fillText(value, x, y);
  context.restore();
}

function drawNativeSelectionBar(context, y, height = 18, strength = 1) {
  const pulse = strength * (0.94 + 0.06 * Math.sin(state.frameTime / 170));
  const gradient = context.createLinearGradient(0, 0, WIDTH, 0);
  gradient.addColorStop(0, `rgba(202, 24, 38, ${0.94 * pulse})`);
  gradient.addColorStop(0.38, `rgba(170, 22, 36, ${0.86 * pulse})`);
  gradient.addColorStop(0.76, `rgba(106, 20, 32, ${0.44 * pulse})`);
  gradient.addColorStop(1, 'rgba(40, 8, 14, 0)');
  context.save();
  context.fillStyle = gradient;
  context.fillRect(0, y, WIDTH, height);
  context.beginPath();
  context.rect(0, y, WIDTH, height);
  context.clip();
  const shimmerX = ((state.frameTime * 0.23) % (WIDTH + 180)) - 180;
  const shimmer = context.createLinearGradient(shimmerX, 0, shimmerX + 110, 0);
  shimmer.addColorStop(0, 'rgba(255,255,255,0)');
  shimmer.addColorStop(0.5, `rgba(255, 208, 214, ${0.18 * strength})`);
  shimmer.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = shimmer;
  context.fillRect(shimmerX, y, 110, height);
  context.restore();
  context.save();
  context.fillStyle = `rgba(255, 154, 164, ${0.46 * strength})`;
  context.fillRect(0, y, WIDTH, 1);
  context.fillStyle = `rgba(60, 0, 8, ${0.52 * strength})`;
  context.fillRect(0, y + height - 1, WIDTH, 1);
  context.restore();
}

function drawNativeHeader(context, title, options = {}) {
  const y = options.y ?? 55;
  const lineY = options.lineY ?? 64;
  const x = options.x ?? 42;
  drawNativeItalicText(context, title, x, y, {
    font: `800 25px ${FONT_FAMILY}`,
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.75)',
    strokeWidth: 3,
  });
  context.save();
  context.fillStyle = options.lineColor ?? 'rgba(214, 216, 236, 0.76)';
  context.fillRect(0, lineY, WIDTH, 1);
  if (options.topLine !== false) {
    context.fillStyle = 'rgba(80, 86, 116, 0.5)';
    context.fillRect(0, lineY + 1, WIDTH, 1);
  }
  context.restore();
}

function drawNativeInfoPanel(context, description, options = {}) {
  const topLine = options.topLine ?? 486;
  const bottomLine = options.bottomLine ?? 566;
  const label = options.label ?? 'Information';
  const text = cleanGameText(description ?? '');
  const alpha = options.alpha ?? 1;
  context.save();
  const shade = context.createLinearGradient(0, topLine - 22, 0, bottomLine + 18);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0.18)');
  shade.addColorStop(0.22, `rgba(0, 0, 0, ${0.48 * alpha})`);
  shade.addColorStop(0.78, `rgba(0, 0, 0, ${0.52 * alpha})`);
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.26)');
  context.fillStyle = shade;
  context.fillRect(0, topLine - 22, WIDTH, HEIGHT - (topLine - 22));
  context.fillStyle = `rgba(2, 3, 8, ${0.64 * alpha})`;
  context.fillRect(0, bottomLine + 6, WIDTH, HEIGHT - bottomLine - 6);
  context.fillStyle = `rgba(235, 235, 245, ${0.9 * alpha})`;
  context.fillRect(0, topLine, WIDTH, 2);
  context.fillRect(0, bottomLine, WIDTH, 2);
  context.fillStyle = `rgba(95, 98, 112, ${0.65 * alpha})`;
  context.fillRect(0, topLine - 1, WIDTH, 1);
  context.fillRect(0, bottomLine + 2, WIDTH, 1);
  drawNativeItalicText(context, label, 48, topLine - 2, {
    font: `italic 600 19px ${SERIF_FAMILY}`,
    fill: '#ffffff',
    alpha,
    skew: -0.08,
  });
  if (text) {
    context.font = `500 18px ${MONO_FAMILY}`;
    const lines = wrapText(context, text, WIDTH - 126).slice(0, 2);
    lines.forEach((line, index) => {
      drawNativeMonoText(context, line, 64, topLine + 34 + index * 22, {
        font: `500 18px ${MONO_FAMILY}`,
        fill: '#ffffff',
        alpha,
      });
    });
  }
  context.restore();
}

function drawNativeBackground(context, pathOrStem, options = {}) {
  context.save();
  context.fillStyle = options.fill ?? '#000000';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const image = getUiImage(pathOrStem);
  if (image) {
    context.globalAlpha = options.alpha ?? 1;
    if (options.contain) drawImageContain(context, image, 0, 0, WIDTH, HEIGHT);
    else if (options.nativeScale) context.drawImage(image, 0, 0, WIDTH, HEIGHT);
    else if (options.animate) {
      const seconds = state.frameTime / 1000;
      const zoom = 1.035 + 0.012 * Math.sin(seconds * 0.47 + (options.phase ?? 0));
      const panX = Math.sin(seconds * 0.31 + (options.phase ?? 0)) * 9;
      const panY = Math.cos(seconds * 0.24) * 5;
      const drawWidth = WIDTH * zoom;
      const drawHeight = HEIGHT * zoom;
      context.drawImage(image, (WIDTH - drawWidth) / 2 + panX, (HEIGHT - drawHeight) / 2 + panY, drawWidth, drawHeight);
    }
    else drawImageCover(context, image, 0, 0, WIDTH, HEIGHT);
  }
  context.globalAlpha = 1;
  if (options.particles) drawAmbientParticles(context, options);
  if (options.dim) {
    context.globalAlpha = 1;
    context.fillStyle = `rgba(0, 0, 0, ${options.dim})`;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }
  context.restore();
}

function drawAmbientParticles(context, options = {}) {
  const count = options.count ?? 26;
  const color = options.color ?? '122, 196, 255';
  const seconds = state.frameTime / 1000;
  context.save();
  for (let index = 0; index < count; index += 1) {
    const x = ((index * 97.31 + seconds * (7 + (index % 5) * 3.5)) % (WIDTH + 50)) - 25;
    const y = HEIGHT + 30 - ((index * 53.73 + seconds * (11 + (index % 4) * 5.2)) % (HEIGHT + 90));
    const twinkle = 0.5 + 0.5 * Math.sin(seconds * 1.8 + index * 1.37);
    const alpha = (options.particleAlpha ?? 1) * (0.12 + twinkle * 0.34);
    const size = 1.5 + (index % 3) * 0.8;
    context.fillStyle = `rgba(${color}, ${alpha})`;
    context.fillRect(x, y, size, size * (2.2 + (index % 4) * 0.8));
  }
  context.restore();
}

function drawNativeMenuList(context, rows, cursor, options = {}) {
  const x = options.x ?? 80;
  const y = options.y ?? 117;
  const width = options.width ?? WIDTH;
  const rowHeight = options.rowHeight ?? 26;
  const fontSize = options.fontSize ?? 22;
  const rowLimit = options.visibleRows ?? rows.length;
  const scroll = options.scroll ?? Math.max(0, Math.min(cursor - Math.floor(rowLimit / 2), rows.length - rowLimit));
  const barHeight = options.barHeight ?? Math.round(fontSize * 0.78);
  const barOffset = options.barOffset ?? Math.round(fontSize * 0.7);
  const labelX = options.centered ? x + width / 2 : x;
  const textAlign = options.centered ? 'center' : 'left';
  for (let view = 0; view < Math.min(rowLimit, Math.max(0, rows.length - scroll)); view += 1) {
    const index = scroll + view;
    const row = rows[index];
    const rowY = options.rowPositions?.[index] ?? y + view * rowHeight;
    const selected = index === cursor;
    if (selected) drawNativeSelectionBar(context, rowY - barOffset, barHeight, options.barStrength ?? 1);
    const fill = !row.enabled ? 'rgba(150,150,165,0.46)' : '#ffffff';
    drawNativeItalicText(context, row.label, labelX, rowY, {
      font: `${selected ? 800 : 700} ${fontSize}px ${FONT_FAMILY}`,
      fill,
      align: textAlign,
      stroke: 'rgba(0,0,0,0.78)',
      strokeWidth: options.strokeWidth ?? 3,
    });
    if (row.value !== undefined && row.value !== null) {
      const valueText = String(row.value);
      if (options.bracketValues) {
        const valueCenter = options.valueCenter ?? x + width * 0.62;
        drawNativeItalicText(context, '<', valueCenter - 92, rowY, {
          font: `800 ${Math.max(14, fontSize - 1)}px ${FONT_FAMILY}`,
          fill: '#ffffff',
          align: 'center',
          stroke: 'rgba(0,0,0,0.78)',
        });
        drawNativeItalicText(context, valueText, valueCenter, rowY, {
          font: `800 ${Math.max(14, fontSize - 1)}px ${FONT_FAMILY}`,
          fill: '#ffffff',
          align: 'center',
          stroke: 'rgba(0,0,0,0.78)',
        });
        drawNativeItalicText(context, '>', valueCenter + 92, rowY, {
          font: `800 ${Math.max(14, fontSize - 1)}px ${FONT_FAMILY}`,
          fill: '#ffffff',
          align: 'center',
          stroke: 'rgba(0,0,0,0.78)',
        });
      } else {
        drawNativeItalicText(context, valueText, options.valueX ?? x + width - 12, rowY, {
          font: `700 ${Math.max(13, fontSize - 2)}px ${FONT_FAMILY}`,
          fill: selected ? '#ffffff' : '#d8dbe8',
          align: options.valueAlign ?? 'right',
          stroke: 'rgba(0,0,0,0.75)',
          strokeWidth: 2,
        });
      }
    }
    if (row.enabled && options.clickable !== false) {
      registerClickTarget(0, rowY - barOffset - 3, width, rowHeight, {
        type: 'row',
        rowIndex: index,
        cursorProperty: options.cursorProperty,
      });
    }
  }
  return scroll;
}

function getChromaKeyedImage(pathOrStem, image) {
  if (!image) return null;
  const cached = state.chromaCache.get(pathOrStem);
  if (cached) return cached;
  const keyed = document.createElement('canvas');
  keyed.width = image.width;
  keyed.height = image.height;
  const keyContext = keyed.getContext('2d');
  keyContext.drawImage(image, 0, 0);
  const pixels = keyContext.getImageData(0, 0, keyed.width, keyed.height);
  const data = pixels.data;
  for (let index = 0; index < data.length; index += 4) {
    const red = data[index];
    const green = data[index + 1];
    const blue = data[index + 2];
    const greenDominance = green - Math.max(red, blue);
    if (green > 52 && greenDominance > 18) {
      data[index + 3] = greenDominance > 55 ? 0 : Math.max(0, 255 - greenDominance * 5);
      data[index] = Math.min(red, 160);
      data[index + 1] = Math.min(green, 160);
    }
  }
  keyContext.putImageData(pixels, 0, 0);
  state.chromaCache.set(pathOrStem, keyed);
  return keyed;
}

function fillRoundRect(context, x, y, width, height, radius, fill, stroke = null) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke) {
    context.strokeStyle = stroke;
    context.stroke();
  }
}

function pngBytesToImage(bytes) {
  const blob = new Blob([bytes], { type: 'image/png' });
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(blob);
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image decode failed'));
    };
    image.src = url;
  });
}

function spriteToCanvas(sprite) {
  const imageCanvas = document.createElement('canvas');
  imageCanvas.width = Math.max(1, sprite.width);
  imageCanvas.height = Math.max(1, sprite.height);
  const imageContext = imageCanvas.getContext('2d');
  const pixels = new Uint8ClampedArray(sprite.rgba);
  imageContext.putImageData(new ImageData(pixels, sprite.width, sprite.height), 0, 0);
  return imageCanvas;
}

async function loadRootText(relativePath, fallback) {
  try {
    const baseUrl = state.baseUrl ?? new URL('../../', import.meta.url).href;
    const url = new URL(relativePath, baseUrl).href;
    const fetchImpl = state.rootFetch ?? fetch;
    const response = await fetchImpl(url);
    const status = Number(response.status ?? 0);
    if (status < 200 || status >= 300) {
      diagnostics.debug('root-text', 'root text file not available; using fallback', {
        relativePath,
        url,
        status,
        offline: Boolean(state.offlineRuntime),
      });
      return fallback;
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    return new TextDecoder().decode(bytes);
  } catch (error) {
    diagnostics.warn('root-text', 'root text fetch failed; using fallback', {
      relativePath,
      errorName: error?.name,
      errorMessage: error?.message,
      offline: Boolean(state.offlineRuntime),
    });
    return fallback;
  }
}

function recordKey(record, imageIndex = 0) {
  return `${record.archive}:${record.path}:${imageIndex}`;
}

function ensureImageForRecord(record, imageIndex = 0) {
  if (!record) return Promise.resolve(null);
  const key = recordKey(record, imageIndex);
  const existing = state.imageCache.get(key);
  if (existing) return existing.promise;
  const entry = { image: null, error: null, promise: null };
  entry.promise = (async () => {
    try {
      const loaded = await state.loader.loadImagePng(record, imageIndex);
      entry.image = await pngBytesToImage(loaded.bytes);
      return entry.image;
    } catch (error) {
      entry.error = error;
      return null;
    }
  })();
  state.imageCache.set(key, entry);
  return entry.promise;
}

function getImageForRecord(record, imageIndex = 0) {
  if (!record) return null;
  const key = recordKey(record, imageIndex);
  const entry = state.imageCache.get(key);
  if (!entry) {
    void ensureImageForRecord(record, imageIndex);
    return null;
  }
  return entry.image;
}

function buildRecordLookup() {
  state.recordLookup = new Map();
  for (const [path, records] of state.pathIndex) {
    const record = records[0];
    if (!record) continue;
    if (!state.recordLookup.has(path)) state.recordLookup.set(path, record);
    const dot = path.lastIndexOf('.');
    if (dot > 0) {
      const stemKey = path.slice(0, dot);
      if (!state.recordLookup.has(stemKey)) state.recordLookup.set(stemKey, record);
    }
  }
}

function resolveUiRecord(pathOrStem) {
  const key = normalizeManifestPath(pathOrStem);
  const records = state.pathIndex.get(key);
  if (records?.length) return pickPreferredRecord(records, LOCAL_ARCHIVE_PRECEDENCE);
  const dot = key.lastIndexOf('.');
  if (dot > 0) {
    const stemRecords = state.pathIndex.get(key.slice(0, dot));
    if (stemRecords?.length) return pickPreferredRecord(stemRecords, LOCAL_ARCHIVE_PRECEDENCE);
  }
  return null;
}

function ensureUiImage(pathOrStem, imageIndex = 0) {
  const record = resolveUiRecord(pathOrStem);
  if (!record) return Promise.resolve(null);
  return ensureImageForRecord(record, imageIndex);
}

function getUiImage(pathOrStem, imageIndex = 0) {
  const record = resolveUiRecord(pathOrStem);
  if (!record) return null;
  return getImageForRecord(record, imageIndex);
}

function makeTintedImage(key, image, startColor, endColor) {
  if (!image) return null;
  const cached = state.tintCache.get(key);
  if (cached) return cached;
  const tinted = document.createElement('canvas');
  tinted.width = image.width;
  tinted.height = image.height;
  const tintCtx = tinted.getContext('2d');
  tintCtx.drawImage(image, 0, 0);
  tintCtx.globalCompositeOperation = 'source-atop';
  const gradient = tintCtx.createLinearGradient(0, 0, image.width, image.height);
  gradient.addColorStop(0, startColor);
  gradient.addColorStop(0.55, endColor);
  gradient.addColorStop(1, startColor);
  tintCtx.fillStyle = gradient;
  tintCtx.fillRect(0, 0, tinted.width, tinted.height);
  state.tintCache.set(key, tinted);
  return tinted;
}

function drawUiImage(context, pathOrStem, x, y, width, height, options = {}) {
  let image = options.image ?? getUiImage(pathOrStem, options.index ?? 0);
  if (!image) return false;
  if (options.tint) {
    image = makeTintedImage(`${pathOrStem}:${options.tint[0]}:${options.tint[1]}`, image, options.tint[0], options.tint[1]);
  }
  context.save();
  if (options.alpha !== undefined) context.globalAlpha = options.alpha;
  if (options.flipX) {
    context.translate(x + width, y);
    context.scale(-1, 1);
    context.drawImage(image, 0, 0, width, height);
  } else {
    context.drawImage(image, x, y, width, height);
  }
  context.restore();
  return true;
}

function stageImageSpec(stage) {
  if (!stage || !stage.record || !stage.images || stage.images.length === 0) return null;
  let bestIndex = 0;
  let bestArea = -1;
  for (let index = 0; index < stage.images.length; index += 1) {
    const image = stage.images[index];
    const area = image.width * image.height;
    if (area > bestArea) {
      bestArea = area;
      bestIndex = index;
    }
  }
  return { record: stage.record, index: bestIndex };
}

function ensureStageImage(stage) {
  if (!stage || !stage.record || !stage.images || stage.images.length === 0) return Promise.resolve(null);
  const existing = state.stageImageState.get(stage.id);
  if (existing) return existing.promise;
  const cacheEntry = { layouts: null, promise: null };
  cacheEntry.promise = (async () => {
    try {
      const loaded = await state.loader.readBytes(stage.record);
      const archive = parseBgmake(loaded.bytes);
      const layouts = new CgReader(archive.cg).readLayouts();
      cacheEntry.layouts = stage.images.map((image, index) => ({
        index,
        left: layouts[index]?.left ?? 0,
        top: layouts[index]?.top ?? 0,
        width: layouts[index]?.width ?? image.width,
        height: layouts[index]?.height ?? image.height,
      }));
    } catch {
      cacheEntry.layouts = stage.images.map((image, index) => ({
        index,
        left: 0,
        top: 0,
        width: image.width,
        height: image.height,
      }));
    }
    state.stageLayouts.set(stage.id, cacheEntry.layouts);
    await Promise.allSettled(stage.images.map((_, index) => ensureImageForRecord(stage.record, index)));
    return cacheEntry.layouts;
  })();
  state.stageImageState.set(stage.id, cacheEntry);
  return cacheEntry.promise;
}

function getStageImage(stage) {
  const spec = stageImageSpec(stage);
  if (!spec) return null;
  return getImageForRecord(spec.record, spec.index);
}

function getStageLayouts(stage) {
  if (!stage) return null;
  const cached = state.stageLayouts.get(stage.id);
  if (cached) return cached;
  void ensureStageImage(stage);
  return null;
}

function reactionHa6Path(path) {
  if (!path) return null;
  return /\.HA6$/i.test(path) ? path.replace(/\.HA6$/i, '_r.HA6') : `${path}_r.HA6`;
}

function ensureCharacterBundle(entry, styleIndex = 0) {
  const key = `${entry.slot}:${styleIndex}`;
  const existing = state.characterBundles.get(key);
  if (existing) return existing.promise;
  const cacheEntry = { bundle: null, error: null, promise: null };
  cacheEntry.promise = (async () => {
    const style = entry.styles[styleIndex] ?? entry.styles[0];
    const basePath = entry.ha6Path ?? entry.ha6?.path ?? null;
    const stylePath = style?.ha6Path ?? style?.ha6?.path ?? basePath;
    if (!basePath && !stylePath) throw new Error(`no HA6 script for ${entry.name} style ${styleIndex}`);
    const layerPaths = [];
    const pushPath = (path) => {
      if (!path) return;
      const normalized = normalizeManifestPath(path);
      if (!layerPaths.includes(normalized)) layerPaths.push(normalized);
    };
    pushPath(basePath);
    pushPath(reactionHa6Path(basePath));
    if (stylePath && normalizeManifestPath(stylePath) !== normalizeManifestPath(basePath ?? '')) {
      pushPath(stylePath);
      pushPath(reactionHa6Path(stylePath));
    }
    const layerRecords = layerPaths
      .map((path) => resolveUiRecord(path))
      .filter(Boolean);
    if (layerRecords.length === 0) throw new Error(`no HA6 script for ${entry.name} style ${styleIndex}`);
    const decodedLayers = await Promise.all(layerRecords.map((record) => state.loader.loadHa6(record)));
    const ha6File = mergeHa6Layers(decodedLayers.map((decoded) => decoded.data.file));
    const compiled = compileHa6Character(ha6File);
    const animations = extractHa6Animations(ha6File);
    let patRuntime = null;
    if (entry.pat) {
      try {
        const patDecoded = await state.loader.loadPat(entry.pat);
        patRuntime = extractPatRuntime(patDecoded.data.file);
      } catch {
        patRuntime = null;
      }
    }
    const bundle = {
      key,
      entry,
      styleIndex,
      compiled,
      animations,
      patRuntime,
      spritesByPalette: new Map(),
      patGraphicCache: new Map(),
      patLayerCache: new Map(),
    };
    cacheEntry.bundle = bundle;
    return bundle;
  })();
  state.characterBundles.set(key, cacheEntry);
  return cacheEntry.promise;
}

async function ensureCharacterSprites(bundle, paletteIndex) {
  const entry = bundle.entry;
  if (!entry.cg) return null;
  const cached = bundle.spritesByPalette.get(paletteIndex);
  if (cached) return cached;
  let decodeOptions = {};
  if (entry.pal) {
    try {
      const palDecoded = await state.loader.loadPal(entry.pal);
      const palFile = palDecoded.data.file;
      const row = ((paletteIndex % palFile.count) + palFile.count) % palFile.count;
      decodeOptions = { palette: getPaletteRowBytes(palFile, row), paletteMode: 'global' };
    } catch {
      decodeOptions = {};
    }
  }
  const decoded = await state.loader.loadCg(entry.cg, decodeOptions);
  const sprites = decoded.data;
  const result = {
    sprites,
    bySlot: new Map(sprites.map((sprite) => [sprite.slot, sprite])),
    canvases: new Map(),
  };
  bundle.spritesByPalette.set(paletteIndex, result);
  return result;
}

function getBundleSpritesSync(bundle, paletteIndex) {
  return bundle?.spritesByPalette?.get(paletteIndex) ?? null;
}

function ensureCselPreview(entry, paletteIndex) {
  if (!entry?.cselCg || !entry.cselHa6) return Promise.resolve(null);
  const key = `${entry.slot}:${paletteIndex}`;
  const existing = state.cselPreviews.get(key);
  if (existing) return existing.promise;
  const cacheEntry = { preview: null, promise: null };
  cacheEntry.promise = (async () => {
    let decodeOptions = {};
    if (entry.cselPal) {
      try {
        const palDecoded = await state.loader.loadPal(entry.cselPal);
        const palFile = palDecoded.data.file;
        const row = ((paletteIndex % palFile.count) + palFile.count) % palFile.count;
        decodeOptions = { palette: getPaletteRowBytes(palFile, row), paletteMode: 'global' };
      } catch {
        decodeOptions = {};
      }
    }
    const [cgDecoded, ha6Decoded] = await Promise.all([
      state.loader.loadCg(entry.cselCg, decodeOptions),
      state.loader.loadHa6(entry.cselHa6),
    ]);
    const animations = extractHa6Animations(ha6Decoded.data.file);
    const animation = animations.animations.find((item) => item.frameCount > 0 && item.frames.some((frame) => frame.hasSprite))
      ?? animations.animations.find((item) => item.frameCount > 0)
      ?? null;
    const preview = {
      sprites: cgDecoded.data,
      bySlot: new Map(cgDecoded.data.map((sprite) => [sprite.slot, sprite])),
      animations,
      animation,
      canvases: new Map(),
    };
    cacheEntry.preview = preview;
    return preview;
  })();
  state.cselPreviews.set(key, cacheEntry);
  return cacheEntry.promise;
}

const LOCAL_ARCHIVE_PRECEDENCE = ['0008.p', '0003.p', '0005.p', '0002.p', '0007.p', '0000.p', '0004.p', '0006.p', '0001.p'];

function pickPreferredRecord(records, precedence = LOCAL_ARCHIVE_PRECEDENCE) {
  if (!records || records.length === 0) return null;
  for (const archive of precedence) {
    const found = records.find((record) => record.archive.toLowerCase() === archive.toLowerCase());
    if (found) return found;
  }
  return records[0] ?? null;
}

async function loadPreferredGameText(path, precedence = LOCAL_ARCHIVE_PRECEDENCE) {
  const records = state.pathIndex.get(normalizeManifestPath(path)) ?? [];
  const record = pickPreferredRecord(records, precedence);
  if (!record) return null;
  const loaded = await state.loader.loadText(record);
  return { text: loaded.text, record };
}

function createStoryProvider() {
  return {
    async loadStoryTable(tableKey) {
      const path = `story/battle/${tableKey}_table.txt`;
      const loaded = await loadPreferredGameText(path, ['0007.p', '0008.p']);
      return loaded ? parseStoryTable(loaded.text, `${loaded.record.archive}:${path}`) : null;
    },
    async loadStoryScript(scriptKey) {
      const path = `story/battle/${scriptKey}.txt`;
      const loaded = await loadPreferredGameText(path, ['0008.p', '0007.p']);
      return loaded ? parseStoryScript(loaded.text, `${loaded.record.archive}:${path}`) : null;
    },
    async loadWinQuotes(winKey) {
      const path = `story/battle/${winKey}.txt`;
      const loaded = await loadPreferredGameText(path, ['0008.p', '0007.p']);
      return loaded ? parseWinQuotes(loaded.text, `${loaded.record.archive}:${path}`) : null;
    },
    async loadCommandList(character, styleIndex) {
      const path = character.commandFiles?.[styleIndex]
        ?? character.commandFiles?.find(Boolean)
        ?? null;
      if (!path) return null;
      const loaded = await loadPreferredGameText(path, ['0003.p']);
      return loaded ? parseCommandList(loaded.text) : null;
    },
    async loadStaffRoll() {
      const loaded = await loadPreferredGameText('grp/ending/staffroll.txt', ['0003.p']);
      return loaded ? parseStaffRoll(loaded.text) : null;
    },
  };
}

let bgmRequestToken = 0;

async function ensureAudioStarted() {
  if (state.audioStarted) return;
  state.audioStarted = true;
  try {
    await state.audioMixer?.resume();
  } catch {
    // Audio may be blocked by autoplay policy until the next gesture.
  }
}

async function playBgmById(id, options = {}) {
  if (!state.audioMixer || !id) return;
  const numeric = Number.parseInt(String(id), 10);
  if (!Number.isFinite(numeric) || numeric <= 0) return;
  if (!options.force && state.currentBgmId === numeric) return;
  const entry = state.bgmById.get(numeric);
  if (!entry || !entry.record) return;
  const token = ++bgmRequestToken;
  try {
    await ensureAudioStarted();
    let bufferPromise = state.bgmBuffers.get(numeric);
    if (!bufferPromise) {
      bufferPromise = (async () => {
        const loaded = await state.loader.readBytes(entry.record);
        return state.audioMixer.decodeAudioData(loaded.bytes);
      })();
      state.bgmBuffers.set(numeric, bufferPromise);
    }
    const buffer = await bufferPromise;
    if (token !== bgmRequestToken) return;
    state.audioMixer.crossfadeBgm(buffer, {
      id: `bgm-${numeric}`,
      loop: entry.definition.loop,
      loopStart: entry.definition.loopPosition,
      loopEnd: Math.max(entry.definition.loopPosition, Number(buffer.duration ?? 0)),
      volume: 1,
      durationTicks: options.fadeTicks ?? 30,
    });
    state.currentBgmId = numeric;
  } catch {
    // Missing/undecodable audio should not interrupt play.
    state.bgmBuffers.delete(numeric);
  }
}

async function playStorySoundByName(name) {
  if (!state.audioMixer || !name) return;
  const ref = findStorySound(state.storyAssets, name);
  if (!ref?.record) return;
  const request = ++state.storyVoiceRequest;
  state.audioMixer.stopBus('voice');
  try {
    const loaded = await state.loader.readBytes(ref.record);
    const buffer = await state.audioMixer.decodeAudioData(loaded.bytes);
    if (request !== state.storyVoiceRequest) return;
    state.storyVoicePlayback = state.audioMixer.playVoice(buffer, { volume: 1, id: `voice-${ref.record.path}` });
  } catch {
    // Voice/SE playback failure is non-fatal.
  }
}

function stopStoryVoice() {
  state.storyVoiceRequest += 1;
  state.storyVoicePlayback = null;
  state.audioMixer?.stopBus('voice');
}

function resolveBattleBgmId(stageId) {
  const numeric = Number(stageId);
  const entry = Number.isFinite(numeric) ? state.bgmById.get(numeric) : null;
  return entry?.record ? numeric : 1;
}

function playPreferredBgm(ids, options = {}) {
  for (const id of ids) {
    const numeric = Number(id);
    const entry = Number.isFinite(numeric) ? state.bgmById.get(numeric) : null;
    if (entry?.record) {
      void playBgmById(numeric, options);
      return;
    }
  }
}

async function ensureNormalSeBuffer(index) {
  if (!state.audioMixer) return null;
  const padded = String(Math.max(0, Math.trunc(index))).padStart(3, '0');
  const record = resolveUiRecord(`se/normal_se/SE${padded}.wav`);
  if (!record) return null;
  const key = recordKey(record);
  let promise = state.normalSeBuffers.get(key);
  if (!promise) {
    promise = (async () => {
      const loaded = await state.loader.readBytes(record);
      return state.audioMixer.decodeAudioData(loaded.bytes);
    })();
    state.normalSeBuffers.set(key, promise);
  }
  return promise;
}

function playNormalSe(index, volume = 0.75) {
  if (!state.audioMixer || !state.audioStarted) return;
  ensureNormalSeBuffer(index).then((buffer) => {
    if (buffer) state.audioMixer.playSe(buffer, { volume, id: `normal-se-${index}` });
  }).catch(() => {});
}

async function ensureCharacterSeList(character) {
  const key = character.key.toLowerCase();
  const existing = state.characterSeLists.get(key);
  if (existing) return existing;
  const promise = (async () => {
    const candidates = [
      `data/${character.key}_SeList.txt`,
      `data/${key}_SeList.txt`,
      `data/${character.name.toLowerCase()}_SeList.txt`,
    ];
    for (const candidate of candidates) {
      const loaded = await loadPreferredGameText(candidate, ['0002.p']);
      if (!loaded) continue;
      const cues = parseSeList(loaded.text);
      const byIndex = new Map(cues.map((cue) => [cue.index, cue]));
      return { cues, byIndex, record: loaded.record };
    }
    return { cues: [], byIndex: new Map(), record: null };
  })();
  state.characterSeLists.set(key, promise);
  return promise;
}

async function playCharacterSeCue(character, cueIndex, volume = 0.85, bus = 'se') {
  if (!state.audioMixer || !character || cueIndex <= 0) return;
  const list = await ensureCharacterSeList(character);
  const cue = list.byIndex.get(cueIndex);
  if (!cue) return;
  let record = resolveUiRecord(`se/battle_se/${cue.name}.wav`)
    ?? resolveUiRecord(`se/battle_se/${cue.name}.ogg`);
  if (!record) return;
  const cacheKey = recordKey(record);
  let promise = state.characterSeBuffers.get(cacheKey);
  if (!promise) {
    promise = (async () => {
      const loaded = await state.loader.readBytes(record);
      return state.audioMixer.decodeAudioData(loaded.bytes);
    })();
    state.characterSeBuffers.set(cacheKey, promise);
  }
  try {
    const buffer = await promise;
    if (buffer) state.audioMixer.playBufferOnBus(bus, buffer, { volume, id: `character-${bus}-${cue.name}` });
  } catch {
    // Missing or unsupported battle SE must not interrupt the fight.
  }
}

function chooseCharacterVoiceCue(seList, category) {
  const cues = seList?.cues ?? [];
  if (cues.length === 0) return null;
  const findWord = (words) => cues.find((cue) => words.some((word) => cue.description.includes(word)));
  const hitCue = () => findWord(['やられ', 'ダメージ', 'くっ', 'ぐっ', 'あっ', 'うっ', 'つっ', 'ちぃ']);
  if (category === 'guard') return findWord(['ガード', 'シールド', 'shield']) ?? hitCue();
  if (category === 'ko') return findWord(['KO', 'ＫＯ', 'やられ', 'ダウン', 'レアKO']) ?? hitCue();
  return hitCue();
}

async function playBattleVoiceCue(character, category) {
  if (!state.audioMixer || !character) return;
  const request = ++state.battleVoiceRequest;
  state.audioMixer.stopBus('voice');
  const seList = await ensureCharacterSeList(character);
  if (request !== state.battleVoiceRequest) return;
  const cue = chooseCharacterVoiceCue(seList, category);
  if (!cue) return;
  await playCharacterSeCue(character, cue.index, 0.96, 'voice');
}

function syncBattleAudio() {
  const battle = state.shell?.battle;
  if (!battle || !state.audioMixer || !state.audioStarted) return;
  const simulation = battle.simulation;
  for (const event of simulation.events ?? []) {
    if (event.type !== 'hit' && event.type !== 'guard' && event.type !== 'ko') continue;
    const defenderIndex = event.defender ?? (event.attacker === 0 ? 1 : event.attacker === 1 ? 0 : -1);
    if (defenderIndex !== 0 && defenderIndex !== 1) continue;
    const participant = defenderIndex === 0 ? battle.p1 : battle.p2;
    void playBattleVoiceCue(participant.character, event.type);
  }
  for (const fighter of simulation.fighters) {
    const block = fighter.vm.stateBlock;
    const attack = block?.attack;
    const soundKey = attack
      ? `${fighter.vm.animationId}:${fighter.vm.stateIndex}:${block?.sourceOffset ?? -1}`
      : '';
    if (state.battleAttackSoundKeys[fighter.index] === soundKey) continue;
    state.battleAttackSoundKeys[fighter.index] = soundKey;
    if (!attack) continue;
    const participant = fighter.index === 0 ? battle.p1 : battle.p2;
    if (attack.atsu > 0) void playCharacterSeCue(participant.character, attack.atsu, 0.86, 'se');
    else if (attack.atsn > 0) playNormalSe(attack.atsn, 0.78);
  }
}

function stopBgm(fadeTicks = 30) {
  state.currentBgmId = null;
  state.audioMixer?.stopBgm(fadeTicks);
}

function preloadUiList(paths) {
  for (const path of paths) {
    void ensureUiImage(path);
  }
}

function winPortraitPath(character, variant = 0) {
  const slotText = String(character.slot).padStart(2, '0');
  return `grp/win_AA/win_chara/win_chara_${slotText}${String(variant).padStart(2, '0')}.png`;
}

async function ensureBattleRenderAssets() {
  const battle = state.shell?.battle;
  if (!battle) return;
  const jobs = [];
  for (const participant of [battle.p1, battle.p2]) {
    jobs.push((async () => {
      const bundle = await ensureCharacterBundle(participant.character, participant.selection.styleIndex);
      await ensureCharacterSprites(bundle, participant.selection.paletteIndex);
    })());
  }
  jobs.push(ensureStageImage(battle.stage));
  await Promise.allSettled(jobs);
}

async function syncStoryMedia(snapshot) {
  const story = snapshot.story;
  if (!story) return;
  const storyState = story.state;
  const dialogueKey = storyState.dialogue
    ? `${storyState.dialogue.nodeIndex}:${storyState.dialogue.text}`
    : '';
  if (state.currentStoryDialogueKey !== dialogueKey) {
    state.currentStoryDialogueKey = dialogueKey;
    stopStoryVoice();
  }
  if (storyState.bgmId !== state.currentStoryBgmKey) {
    state.currentStoryBgmKey = storyState.bgmId;
    if (storyState.bgmId) {
      void playBgmById(storyState.bgmId, { force: true, fadeTicks: 24 });
    } else {
      stopBgm(18);
    }
  }
  if (storyState.lastSe) {
    const seKey = `${storyState.lastSe.tick}:${storyState.lastSe.name}`;
    if (seKey !== state.currentStorySeKey) {
      state.currentStorySeKey = seKey;
      void playStorySoundByName(storyState.lastSe.name);
    }
  }
  if (storyState.backgroundId !== null && storyState.backgroundId !== undefined) {
    const stage = state.stageById.get(storyState.backgroundId) ?? findStageEntry(state.stages, storyState.backgroundId);
    if (stage) void ensureStageImage(stage);
  }
  for (const face of Object.values(storyState.faces)) {
    const faceRef = state.storyAssets.faces.get(`${face.characterNo}:${face.expression}`);
    if (faceRef?.record) void ensureImageForRecord(faceRef.record);
    const nameRef = state.storyAssets.names.get(face.characterNo);
    if (nameRef?.record) void ensureImageForRecord(nameRef.record);
  }
  const windowRef = state.storyAssets.windows.get(storyState.window.index) ?? state.storyAssets.windows.get(0);
  if (windowRef?.record) void ensureImageForRecord(windowRef.record);
}

async function prepareScreenAssets() {
  if (!state.shell) return;
  const snapshot = state.shell.snapshot();
  const screen = snapshot.screen;
  if (screen === 'title') {
    preloadUiList([
      'grp/MainMenu/Menu_BG.dds',
      'grp/title_AA/title_mainlogo00.png',
      'grp/title_AA/title_mainlogo01.png',
      'grp/title_AA/title_manu00.png',
      'grp/system/MBAACC_AOU.png',
      'grp/logo/ring_logo00.bmp',
      'grp/ranking_AA/rank_circle00.dds',
    ]);
    if (state.audioStarted) playPreferredBgm([99, 1]);
  } else if (screen === 'mainMenu' || screen === 'versusMenu') {
    preloadUiList([
      'grp/MainMenu/Menu_BG.dds',
      'grp/system/menu_sel.png',
      'grp/system/menu_window00.png',
      'grp/system/MBAACC_AOU.png',
    ]);
    if (state.audioStarted) playPreferredBgm([99, 1]);
  } else if (screen === 'charSelect') {
    preloadUiList([
      'grp/c_sel_AA/csel_bg00.png',
      'grp/c_sel_AA/csel_bg01.png',
      'grp/c_sel_AA/csel_icon00.png',
      'grp/c_sel_AA/csel_Chain00.png',
      'grp/c_sel_AA/csel_Chain01.png',
      'grp/c_sel_AA/csel_Disk00.png',
      'grp/c_sel_AA/csel_Disk01.png',
      'grp/c_sel_AA/csel_Cursor00.png',
      'grp/c_sel_AA/csel_style00.png',
      'grp/c_sel_AA/csel_name00_0.png',
      'grp/c_sel_AA/csel_Eg00.png',
      'grp/system/menu_sel.png',
    ]);
    const active = state.shell.charSelect.activePlayer;
    const entry = findCharacterEntry(state.characters, state.shell.charSelect.selections[active].characterNo);
    if (entry) {
      if (entry.cselImage) void ensureImageForRecord(entry.cselImage);
      if (entry.paletteImage) void ensureImageForRecord(entry.paletteImage);
      void ensureCselPreview(entry, state.shell.charSelect.selections[active].paletteIndex);
    }
    if (state.audioStarted) playPreferredBgm([99, 1]);
  } else if (screen === 'stageSelect') {
    preloadUiList([
      'grp/c_sel_AA/csel_bg00.png',
      'grp/c_sel_AA/csel_icon00.png',
      'grp/c_sel_AA/csel_Chain00.png',
      'grp/c_sel_AA/csel_Chain01.png',
      'grp/c_sel_AA/csel_Disk00.png',
      'grp/c_sel_AA/csel_Disk01.png',
      'grp/BgSelect/stsel_cursor00.dds',
      'grp/system/menu_window00.png',
      'grp/system/menu_sel.png',
    ]);
    const pageStart = Math.max(0, state.shell.stageCursor - 9);
    for (let index = pageStart; index < Math.min(state.shell.selectableStages.length, pageStart + 18); index += 1) {
      const stage = state.shell.selectableStages[index];
      if (stage.viewImage) void ensureImageForRecord(stage.viewImage);
      if (stage.nameImage) void ensureImageForRecord(stage.nameImage);
      const id = String(stage.id).padStart(2, '0');
      void ensureUiImage(`grp/BgSelect/stsel_jp/chr_stsel_jp${id}.dds`);
      void ensureUiImage(`grp/BgSelect/stsel_en/chr_stsel_en${id}.dds`);
    }
    const selected = state.shell.selectableStages[state.shell.stageCursor];
    if (selected) void ensureStageImage(selected);
    if (state.audioStarted) playPreferredBgm([99, 1]);
  } else if (screen === 'options' || screen === 'keyConfig') {
    preloadUiList([
      'grp/option/opt_BG.dds',
      'grp/option/op_c/ren_option00.bmp',
      'grp/option/op_c/ren_option01.bmp',
      'grp/option/op_c/ren_option02.bmp',
      'grp/option/op_c/ren_option03.bmp',
      'grp/option/op_c/ren_option04.bmp',
      'grp/option/op_c/ren_option05.bmp',
      'grp/option/op_c/ren_option06.bmp',
      'grp/option/op_c/ren_option07.bmp',
      'grp/option/op_c/ren_option08.bmp',
      'grp/option/op_c/ren_option09.bmp',
      'grp/option/op_c/ren_option10.bmp',
      'grp/option/op_c/ren_option11.bmp',
      'grp/system/menu_window00.png',
      'grp/system/menu_sel.png',
    ]);
    if (state.audioStarted) playPreferredBgm([86, 99, 1]);
  } else if (screen === 'trainingMenu' || screen === 'pause' || screen === 'commandList') {
    preloadUiList(['grp/system/menu_window00.png', 'grp/system/menu_sel.png', 'grp/option/opt_BG.dds', 'grp/gauge_AA/gauge06.png', 'grp/gauge_AA/gauge08.png']);
    await ensureBattleRenderAssets();
  } else if (screen === 'story') {
    await syncStoryMedia(snapshot);
  } else if (screen === 'battle') {
    preloadUiList(['grp/gauge_AA/gauge06.png', 'grp/gauge_AA/gauge08.png', 'grp/ranking_AA/rank_circle00.dds']);
    if (state.shell?.battle) {
      const p1Slot = String(state.shell.battle.p1.character.slot).padStart(2, '0');
      const p2Slot = String(state.shell.battle.p2.character.slot).padStart(2, '0');
      void ensureUiImage(`grp/gauge_AA/face/face${p1Slot}_00.png`);
      void ensureUiImage(`grp/gauge_AA/face/face${p2Slot}_00.png`);
      if (state.shell.battle.p1.character.cselImage) void ensureImageForRecord(state.shell.battle.p1.character.cselImage);
      if (state.shell.battle.p2.character.cselImage) void ensureImageForRecord(state.shell.battle.p2.character.cselImage);
      if (state.shell.battle.mode === 'arcade') {
        preloadUiList(['grp/nextstage_AA/map_BG01.dds', 'grp/nextstage_AA/map_BG02.dds']);
      }
    }
    await ensureBattleRenderAssets();
    if (state.audioStarted) playPreferredBgm([state.lastBattleBgmId, 1]);
  } else if (screen === 'result') {
    preloadUiList([
      'grp/win_AA/win_win01.dds',
      'grp/win_AA/win_win02.dds',
      'grp/win_AA/win_wave00.dds',
      'grp/win_AA/win_light00.png',
      'grp/win_AA/win_player00.png',
      'grp/win_AA/win_font00.png',
      'grp/win_AA/win_name/win_name00.dds',
      'grp/ranking_AA/rank_circle00.dds',
      'grp/gauge_AA/gauge06.png',
    ]);
    if (state.shell.result) {
      const winner = state.shell.result.matchWinner === 1 ? state.shell.result.p2 : state.shell.result.p1;
      void ensureUiImage(winPortraitPath(winner.character, 0));
    }
    await ensureBattleRenderAssets();
    if (state.audioStarted) {
      const p1Won = state.shell.result?.matchWinner === 0;
      playPreferredBgm([p1Won ? 98 : 82, 98, 1], { force: true });
    }
  } else if (screen === 'ranking') {
    preloadUiList([
      'grp/ranking_AA/rank_black00.dds',
      'grp/ranking_AA/rank_line00.dds',
      'grp/ranking_AA/rank_name00.dds',
      'grp/ranking_AA/rank_circle00.dds',
      'grp/ranking_AA/rank_circle01.dds',
      'grp/ranking_AA/rank_chara/rank_ch0000.png',
      'grp/c_sel_AA/csel_bg00.png',
      'grp/system/menu_window00.png',
    ]);
    const rankings = getRankingRowsForDisplay();
    const top = rankings[Math.max(0, Math.min(rankings.length - 1, state.shell.rankingCursor))] ?? rankings[0];
    if (top) void ensureUiImage(`grp/ranking_AA/rank_chara/rank_ch00${String(top.characterSlot).padStart(2, '0')}.png`);
    if (state.audioStarted) playPreferredBgm([99, 1]);
  } else if (screen === 'replaySelect') {
    preloadUiList([
      'grp/replay/rep_BG.dds',
      'grp/replay/rep_icon00.png',
      'grp/replay/rep_info00.png',
      'grp/system/menu_sel.png',
    ]);
    if (state.audioStarted) playPreferredBgm([99, 1]);
  } else if (screen === 'credits') {
    preloadUiList([
      'grp/ending/ed_staff00.png',
      'grp/ending/ed_staff01.png',
      'grp/ending/ed_stafflogo.bmp',
      'grp/title_AA/title_mainlogo00.png',
    ]);
    if (state.audioStarted) playPreferredBgm([101, 102, 1]);
  }
}

function updateStatusBar(snapshot) {
  if (!state.shell || !statusBar) return;
  const shell = state.shell;
  const screenLabels = {
    title: 'Title',
    mainMenu: 'Main Menu',
    versusMenu: 'Versus Menu',
    charSelect: 'Character Select',
    stageSelect: 'Stage Select',
    options: 'Options',
    keyConfig: 'Key Config',
    trainingMenu: 'Training Menu',
    ranking: 'Rankings',
    replaySelect: 'Replay Select',
    story: 'Story',
    battle: 'Battle',
    pause: 'Pause',
    commandList: 'Command List',
    result: 'Result',
    ending: 'Ending',
    credits: 'Credits',
    gameOver: 'Game Over',
    continue: 'Continue',
  };
  let text = screenLabels[snapshot.screen] ?? snapshot.screen;
  if (snapshot.screen === 'charSelect') {
    const active = shell.charSelect.activePlayer;
    const entry = findCharacterEntry(state.characters, shell.charSelect.selections[active].characterNo);
    const selection = shell.charSelect.selections[active];
    text += ` — P${active + 1}${shell.charSelect.locked[active] ? ' LOCKED' : ''}: ${entry?.displayName ?? '?'} · ${['Crescent', 'Full', 'Half'][selection.styleIndex] ?? 'Crescent'} · Palette ${selection.paletteIndex}`;
  } else if (snapshot.screen === 'stageSelect') {
    const stage = shell.selectableStages[shell.stageCursor];
    if (stage) text += ` — Stage ${String(stage.id).padStart(2, '0')} (${stage.dataFile})`;
  } else if (snapshot.screen === 'battle' && shell.battle) {
    const sim = shell.battle.simulation;
    text += ` — ${shell.battle.p1.character.displayName} (${shell.battle.p1.styleLabel}) vs ${shell.battle.p2.character.displayName} (${shell.battle.p2.styleLabel}) — ${shell.battle.stage.dataFile}`;
    if (shell.battle.mode === 'training') text += ' — TRAINING';
  } else if (snapshot.screen === 'result' && shell.result) {
    const winner = shell.result.matchWinner === 0 ? shell.result.p1 : shell.result.matchWinner === 1 ? shell.result.p2 : null;
    text += ` — ${winner ? `${winner.character.displayName} wins` : 'Draw'}`;
  } else if (snapshot.screen === 'story' && shell.storyContext) {
    text += ` — ${shell.storyContext.kind.replaceAll('_', ' ')}`;
    if (shell.arcade) text += ` — Stage ${shell.arcade.session.progress.current}/${shell.arcade.session.progress.total}`;
  } else if (shell.optionsCursor !== undefined && snapshot.screen === 'options') {
    const row = shell.optionRows()[shell.optionsCursor];
    if (row) text += ` — ${row.label}${row.value ? `: ${row.value}` : ''}`;
  }
  if (shell.message) text += ` · ${shell.message}`;
  statusBar.textContent = text;
}

async function afterShellAction() {
  const snapshot = state.shell.snapshot();
  const previous = state.activeScreen;
  state.activeScreen = snapshot.screen;
  if (snapshot.screen === 'story' && previous !== 'story') {
    state.currentStoryBgmKey = null;
    state.currentStorySeKey = null;
    state.currentStoryDialogueKey = '';
    stopStoryVoice();
  }
  if (previous === 'story' && snapshot.screen !== 'story') {
    stopStoryVoice();
    state.audioMixer?.stopBus('se');
  }
  if (snapshot.screen === 'battle' && previous !== 'battle') {
    state.lastBattleBgmId = resolveBattleBgmId(state.shell.battle?.stage.id ?? 1);
    state.battleAttackSoundKeys = ['', ''];
    const mode = state.shell.battle?.mode ?? null;
    if (mode === 'arcade' && state.shell.arcade) {
      state.routeMapUntil = state.frameTime + 2600;
      state.versusSplashUntil = 0;
    } else if (mode && mode !== 'training' && mode !== 'replay') {
      state.versusSplashUntil = state.frameTime + 2600;
      state.routeMapUntil = 0;
    }
  }
  await prepareScreenAssets();
  updateStatusBar(snapshot);
}

async function performShellAction(action) {
  if (state.actionBusy || !state.shell) return;
  state.actionBusy = true;
  try {
    await ensureAudioStarted();
    await state.shell.press(action);
    await afterShellAction();
  } catch (error) {
    console.error(error);
    showToast(errorMessage(error));
  } finally {
    state.actionBusy = false;
  }
}

function registerClickTarget(x, y, width, height, action) {
  state.clickTargets.push({ x, y, width, height, action });
}

function drawPanel(context, x, y, width, height, options = {}) {
  context.save();
  const bg = options.background ?? 'rgba(8, 11, 22, 0.82)';
  fillRoundRect(context, x, y, width, height, options.radius ?? 10, bg, options.stroke ?? 'rgba(125, 151, 220, 0.42)');
  const windowImage = getUiImage('grp/system/menu_window00.png');
  if (windowImage && options.useAsset !== false) {
    context.globalAlpha = options.assetAlpha ?? 0.16;
    drawImageCover(context, windowImage, x, y, width, height);
  }
  context.restore();
}

function drawImageCover(context, image, x, y, width, height) {
  if (!image) return;
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  context.drawImage(
    image,
    x + (width - drawWidth) / 2,
    y + (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
}

function drawImageContain(context, image, x, y, width, height) {
  if (!image) return;
  const scale = Math.min(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  context.drawImage(
    image,
    x + (width - drawWidth) / 2,
    y + (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
}

function drawScreenBackdrop(context, options = {}) {
  const gradient = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
  gradient.addColorStop(0, options.start ?? '#060812');
  gradient.addColorStop(0.52, options.mid ?? '#10172b');
  gradient.addColorStop(1, options.end ?? '#05060c');
  context.fillStyle = gradient;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const menuBg = getUiImage('grp/MainMenu/Menu_BG.dds');
  if (menuBg && options.menuBackground !== false) {
    context.save();
    context.globalAlpha = options.backgroundAlpha ?? 0.5;
    drawImageCover(context, menuBg, 0, 0, WIDTH, HEIGHT);
    context.restore();
  }
  const vignette = context.createRadialGradient(WIDTH / 2, HEIGHT / 2, 120, WIDTH / 2, HEIGHT / 2, 400);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.72)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawMenuList(context, rows, cursor, options = {}) {
  const x = options.x ?? 34;
  const y = options.y ?? 150;
  const width = options.width ?? 360;
  const rowHeight = options.rowHeight ?? 38;
  const visibleRows = options.visibleRows ?? rows.length;
  const scroll = options.scroll ?? Math.max(0, Math.min(cursor - Math.floor(visibleRows / 2), rows.length - visibleRows));
  const selectionImage = getUiImage('grp/system/menu_sel.png');
  for (let visible = 0; visible < Math.min(visibleRows, rows.length - scroll); visible += 1) {
    const index = scroll + visible;
    const row = rows[index];
    const rowY = y + visible * rowHeight;
    const selected = index === cursor;
    if (selected) {
      if (selectionImage) {
        context.save();
        context.globalAlpha = 0.62;
        context.drawImage(selectionImage, x - 12, rowY - rowHeight + 5, width + 24, rowHeight);
        context.restore();
      } else {
        fillRoundRect(context, x - 8, rowY - rowHeight + 5, width + 16, rowHeight - 4, 6, 'rgba(255,49,91,0.35)');
      }
      fillRoundRect(context, x - 12, rowY - rowHeight + 5, 4, rowHeight - 4, 2, '#ff315b');
    }
    const labelColor = !row.enabled ? 'rgba(160,170,200,0.55)' : selected ? '#ffffff' : '#d6def8';
    drawOutlinedText(context, row.label, x + 4, rowY, {
      font: `${selected ? '700' : '500'} ${options.fontSize ?? 18}px ${FONT_FAMILY}`,
      fill: labelColor,
      stroke: 'rgba(0,0,0,0.75)',
      strokeWidth: 3,
    });
    if (row.value !== undefined) {
      drawOutlinedText(context, String(row.value), x + width - 8, rowY, {
        font: `600 ${options.fontSize ? options.fontSize - 2 : 16}px ${FONT_FAMILY}`,
        fill: selected ? '#ffd166' : '#aebbe0',
        align: 'right',
        stroke: 'rgba(0,0,0,0.75)',
      });
    }
    if (row.enabled && options.clickable !== false) {
      registerClickTarget(x - 10, rowY - rowHeight + 6, width + 20, rowHeight - 4, {
        type: 'row',
        rowIndex: index,
        cursorProperty: options.cursorProperty,
      });
    }
  }
  if (rows.length > visibleRows) {
    drawOutlinedText(context, `${cursor + 1} / ${rows.length}`, x + width, y + visibleRows * rowHeight + 12, {
      font: `12px ${MONO_FAMILY}`,
      fill: '#95a3ca',
      align: 'right',
    });
  }
}

function getSpriteCanvas(sprites, sprite) {
  let cached = sprites.canvases.get(sprite.slot);
  if (!cached) {
    cached = spriteToCanvas(sprite);
    sprites.canvases.set(sprite.slot, cached);
  }
  return cached;
}

function getPatGraphicCanvas(bundle, graphic) {
  const key = `${graphic.graphicIndex}:${graphic.width}x${graphic.height}`;
  let cached = bundle.patGraphicCache.get(key);
  if (!cached) {
    cached = document.createElement('canvas');
    cached.width = graphic.width;
    cached.height = graphic.height;
    const graphicContext = cached.getContext('2d');
    graphicContext.putImageData(new ImageData(new Uint8ClampedArray(graphic.rgba), graphic.width, graphic.height), 0, 0);
    bundle.patGraphicCache.set(key, cached);
  }
  return cached;
}

function getPatLayerCanvas(bundle, layer, graphicCanvas) {
  const width = Math.max(1, Math.round(layer.targetWidth));
  const height = Math.max(1, Math.round(layer.targetHeight));
  const color = layer.definition.color;
  const key = [
    layer.graphic.graphicIndex,
    layer.sourceRect.x,
    layer.sourceRect.y,
    layer.sourceRect.width,
    layer.sourceRect.height,
    width,
    height,
    color.join(','),
  ].join(':');
  let cached = bundle.patLayerCache.get(key);
  if (cached) return cached;
  cached = document.createElement('canvas');
  cached.width = width;
  cached.height = height;
  const layerContext = cached.getContext('2d');
  layerContext.imageSmoothingEnabled = false;
  layerContext.drawImage(
    graphicCanvas,
    layer.sourceRect.x,
    layer.sourceRect.y,
    layer.sourceRect.width,
    layer.sourceRect.height,
    0,
    0,
    width,
    height,
  );
  if (!(color[0] === 255 && color[1] === 255 && color[2] === 255)) {
    layerContext.globalCompositeOperation = 'source-atop';
    layerContext.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
    layerContext.fillRect(0, 0, width, height);
    layerContext.globalCompositeOperation = 'source-over';
  }
  bundle.patLayerCache.set(key, cached);
  return cached;
}

function drawPatEffects(context, bundle, drawList, originX, originY, flipX) {
  if (!bundle?.patRuntime || !drawList?.effects?.length) return;
  for (const effect of drawList.effects) {
    for (const layer of effect.layers) {
      if (!layer.valid || !layer.graphic || !layer.sprite) continue;
      const definition = layer.definition;
      const graphicCanvas = getPatGraphicCanvas(bundle, layer.graphic);
      const layerCanvas = getPatLayerCanvas(bundle, layer, graphicCanvas);
      const scaleX = (definition.scaleX || 1) * (flipX ? -1 : 1);
      const scaleY = definition.scaleY || 1;
      context.save();
      context.translate(originX + definition.x * (flipX ? -1 : 1), originY + definition.y);
      if (definition.rotationRadians) context.rotate(definition.rotationRadians * (flipX ? -1 : 1));
      context.scale(scaleX, scaleY);
      context.globalAlpha = clamp(definition.color[3] / 255, 0, 1);
      if (definition.blendMode === 1) context.globalCompositeOperation = 'screen';
      else if (definition.blendMode === 2) context.globalCompositeOperation = 'lighter';
      context.drawImage(layerCanvas, -layer.pivotX, -layer.pivotY);
      context.restore();
    }
  }
}

function drawCharacterSprite(context, bundle, sprites, animationId, stateIndex, facing, screenX, screenY, options = {}) {
  if (!bundle || !sprites) return false;
  const animation = bundle.animations.byId.get(animationId) ?? bundle.animations.byId.get(0);
  const frame = animation?.frames?.[stateIndex] ?? animation?.frames?.[0] ?? null;
  const slot = frame?.hasSprite ? frame.spriteIndex : 0;
  const sprite = sprites.bySlot.get(slot) ?? sprites.bySlot.get(0);
  if (!sprite) return false;
  const draw = resolveCgFrameDraw(sprite, frame, { flipX: facing < 0, anchorY: FIGHT_SPRITE_ANCHOR_Y });
  const spriteCanvas = getSpriteCanvas(sprites, sprite);
  context.save();
  context.translate(screenX, screenY);
  if (options.scale) context.scale(options.scale, options.scale);
  if (draw.rotationZ) context.rotate(draw.rotationZ);
  context.scale(draw.flipX ? -draw.scaleX : draw.scaleX, draw.scaleY);
  context.globalAlpha = draw.alpha * (options.alpha ?? 1);
  context.drawImage(spriteCanvas, draw.x, draw.y, draw.width, draw.height);
  context.restore();
  if (bundle.patRuntime && frame) {
    try {
      const drawList = createAnimationDrawList(bundle.animations, bundle.patRuntime, animationId, stateIndex);
      drawPatEffects(context, bundle, drawList, screenX, screenY, facing < 0);
    } catch {
      // Effects are optional visual polish.
    }
  }
  return true;
}

function drawCselPreview(context, preview, centerX, baseY, time, scale = 2) {
  if (!preview?.animation) return false;
  const frames = preview.animation.frames;
  if (!frames || frames.length === 0) return false;
  const frameIndex = Math.floor(time / 85) % frames.length;
  const frame = frames[frameIndex];
  if (!frame?.hasSprite) return false;
  const sprite = preview.bySlot.get(frame.spriteIndex);
  if (!sprite) return false;
  const draw = resolveCgFrameDraw(sprite, frame, { flipX: false });
  const spriteCanvas = getSpriteCanvas(preview, sprite);
  context.save();
  context.translate(centerX, baseY);
  context.shadowColor = 'rgba(105, 130, 255, 0.45)';
  context.shadowBlur = 14;
  if (draw.rotationZ) context.rotate(draw.rotationZ);
  context.scale(draw.scaleX * scale, draw.scaleY * scale);
  context.drawImage(spriteCanvas, draw.x, draw.y, draw.width, draw.height);
  context.restore();
  return true;
}

function drawStageBackground(context, stage, options = {}) {
  const layouts = getStageLayouts(stage);
  let drewAny = false;
  if (layouts && stage?.record) {
    const sceneWidth = Math.max(WIDTH, ...layouts.map((layer) => (layer.left + layer.width) * SCENE_SCALE));
    const sceneHeight = Math.max(HEIGHT, ...layouts.map((layer) => (layer.top + layer.height) * SCENE_SCALE));
    const normalized = clamp(options.scrollX ?? 0.5, 0, 1);
    const scrollX = normalized * Math.max(0, sceneWidth - WIDTH);
    const scrollY = options.scrollY ?? 0;
    context.save();
    context.beginPath();
    context.rect(0, 0, WIDTH, HEIGHT);
    context.clip();
    for (let index = layouts.length - 1; index >= 0; index -= 1) {
      const layer = layouts[index];
      const image = getImageForRecord(stage.record, layer.index);
      if (!image) {
        void ensureImageForRecord(stage.record, layer.index);
        continue;
      }
      drewAny = true;
      const layerLeft = layer.left * SCENE_SCALE;
      const layerTop = layer.top * SCENE_SCALE;
      const layerWidth = layer.width * SCENE_SCALE;
      const layerHeight = layer.height * SCENE_SCALE;
      if (layerWidth < WIDTH * 0.65 && layerHeight >= sceneHeight * 0.99) {
        for (let tileX = layerLeft; tileX < sceneWidth; tileX += layerWidth) {
          const drawX = Math.round(tileX - scrollX);
          if (drawX + layerWidth < 0 || drawX > WIDTH) continue;
          context.drawImage(image, drawX, Math.round(layerTop - scrollY), layerWidth, layerHeight);
        }
      } else {
        context.drawImage(
          image,
          Math.round(layerLeft - scrollX),
          Math.round(layerTop - scrollY),
          layerWidth,
          layerHeight,
        );
      }
    }
    context.restore();
  }
  if (drewAny) {
    if (stage?.stageColor) {
      const amount = clamp(Math.abs(stage.stageColor), 0, 0.6);
      context.fillStyle = stage.stageColor > 0 ? `rgba(255,255,255,${amount * 0.22})` : `rgba(0,0,0,${amount * 0.65})`;
      context.fillRect(0, 0, WIDTH, HEIGHT);
    }
  } else {
    const gradient = context.createLinearGradient(0, 0, 0, HEIGHT);
    gradient.addColorStop(0, '#101b3f');
    gradient.addColorStop(0.55, '#231632');
    gradient.addColorStop(1, '#070912');
    context.fillStyle = gradient;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    drawOutlinedText(context, stage ? `Loading ${stage.dataFile}...` : 'STAGE', WIDTH / 2, HEIGHT / 2, {
      font: `20px ${FONT_FAMILY}`,
      align: 'center',
      fill: 'rgba(255,255,255,0.48)',
    });
  }
  const bottomFade = context.createLinearGradient(0, HEIGHT - 150, 0, HEIGHT);
  bottomFade.addColorStop(0, 'rgba(0,0,0,0)');
  bottomFade.addColorStop(1, 'rgba(0,0,0,0.58)');
  context.fillStyle = bottomFade;
  context.fillRect(0, HEIGHT - 150, WIDTH, 150);
}

function drawBattleImpacts(context, simSnapshot, toScreen) {
  const seconds = state.frameTime / 1000;
  for (const fighter of simSnapshot.fighters) {
    const hitstop = Number(fighter.hitstop ?? 0);
    if (hitstop <= 0) continue;
    const isGuard = fighter.currentKind === 'guard';
    const center = toScreen(fighter.x, fighter.y + 58 * 128);
    const life = clamp(hitstop / 7, 0.25, 1);
    context.save();
    context.translate(center.x, center.y);
    const glow = context.createRadialGradient(0, 0, 4, 0, 0, isGuard ? 58 : 86);
    glow.addColorStop(0, isGuard ? `rgba(130, 214, 255, ${0.52 * life})` : `rgba(255, 255, 255, ${0.68 * life})`);
    glow.addColorStop(0.35, isGuard ? `rgba(45, 118, 255, ${0.30 * life})` : `rgba(208, 160, 255, ${0.38 * life})`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(0, 0, isGuard ? 58 : 86, 0, Math.PI * 2);
    context.fill();
    if (isGuard) {
      context.strokeStyle = `rgba(150, 224, 255, ${0.82 * life})`;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(0, 0, 36 + Math.sin(seconds * 22) * 2, -1.15, 1.15);
      context.stroke();
      context.beginPath();
      context.arc(0, 0, 36 + Math.sin(seconds * 22) * 2, Math.PI - 1.15, Math.PI + 1.15);
      context.stroke();
    } else {
      for (let ray = 0; ray < 12; ray += 1) {
        const angle = (ray / 12) * Math.PI * 2 + seconds * 4.5;
        const inner = 16 + (ray % 3) * 5;
        const outer = inner + 34 + (ray % 4) * 12;
        context.strokeStyle = ray % 2 === 0
          ? `rgba(255, 255, 255, ${0.80 * life})`
          : `rgba(207, 142, 255, ${0.62 * life})`;
        context.lineWidth = ray % 3 === 0 ? 4 : 2;
        context.beginPath();
        context.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        context.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        context.stroke();
      }
    }
    context.restore();
  }
}

function drawBattle(context, snapshot) {
  const battle = state.shell?.battle;
  if (!battle || !snapshot.battle) return;
  const simulation = battle.simulation;
  const simSnapshot = snapshot.battle.simulation;

  const fighters = simulation.fighters;
  const midpoint = (fighters[0].x + fighters[1].x) / 2;
  const halfWorld = (NATIVE_WIDTH * 128) / 2;
  const cameraX = clamp(midpoint, simulation.stage.left + halfWorld, simulation.stage.right - halfWorld);
  const normalizedCamera = clamp(
    (cameraX - simulation.stage.left) / Math.max(1, simulation.stage.right - simulation.stage.left),
    0,
    1,
  );
  drawStageBackground(context, battle.stage, { scrollX: normalizedCamera });
  const toScreen = (worldX, worldY) => ({
    x: WIDTH / 2 + ((worldX - cameraX) / 128) * SCENE_SCALE,
    y: CHARACTER_ANCHOR_Y - (worldY / 128) * SCENE_SCALE,
  });

  const drawOrder = [0, 1].sort((left, right) => fighters[left].y - fighters[right].y);
  for (const index of drawOrder) {
    const fighter = simSnapshot.fighters[index];
    const participant = index === 0 ? battle.p1 : battle.p2;
    const bundleEntry = state.characterBundles.get(`${participant.character.slot}:${participant.selection.styleIndex}`);
    const bundle = bundleEntry?.bundle ?? null;
    const sprites = bundle ? getBundleSpritesSync(bundle, participant.selection.paletteIndex) : null;
    const position = toScreen(fighter.x, fighter.y);
    const ground = toScreen(fighter.x, 0);
    context.save();
    context.beginPath();
    context.ellipse(position.x, ground.y + 4, 34, 9, 0, 0, Math.PI * 2);
    context.fillStyle = 'rgba(0,0,0,0.42)';
    context.fill();
    context.restore();
    let drew = false;
    if (bundle && sprites) {
      drew = drawCharacterSprite(
        context,
        bundle,
        sprites,
        fighter.animationId,
        fighter.stateIndex,
        fighter.facing,
        position.x,
        position.y,
        { scale: SCENE_SCALE },
      );
    }
    if (!drew) {
      context.save();
      context.fillStyle = index === 0 ? 'rgba(72,201,255,0.5)' : 'rgba(255,49,91,0.5)';
      fillRoundRect(context, position.x - 27, position.y - 115, 54, 115, 14, context.fillStyle, 'rgba(255,255,255,0.4)');
      context.restore();
      drawOutlinedText(context, participant.character.displayName, position.x, position.y - 124, {
        font: `600 15px ${FONT_FAMILY}`,
        align: 'center',
      });
    }
  }

  drawBattleImpacts(context, simSnapshot, toScreen);

  if (battle.debug) {
    const overlay = buildFightDebugOverlay(simulation);
    for (const rect of overlay.rects) {
      const topLeft = toScreen(rect.x1, rect.y1);
      const bottomRight = toScreen(rect.x2, rect.y2);
      const width = Math.max(1, bottomRight.x - topLeft.x);
      const height = Math.max(1, bottomRight.y - topLeft.y);
      context.save();
      context.strokeStyle = rect.color;
      context.lineWidth = rect.category === 'hitbox' ? 2 : 1;
      context.strokeRect(topLeft.x, topLeft.y, width, height);
      if (rect.category === 'hitbox') context.fillStyle = 'rgba(239,68,68,0.18)';
      else if (rect.category === 'hurtbox') context.fillStyle = 'rgba(52,211,153,0.08)';
      else if (rect.category === 'pushbox') context.fillStyle = 'rgba(245,158,11,0.08)';
      else context.fillStyle = 'rgba(107,114,128,0.05)';
      context.fillRect(topLeft.x, topLeft.y, width, height);
      context.restore();
    }
  }

  drawBattleHud(context, simulation, simSnapshot);
}

function drawArc(context, x, y, radius, startAngle, endAngle, color, width = 1) {
  context.save();
  context.beginPath();
  context.arc(x, y, radius, startAngle, endAngle);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke();
  context.restore();
}

function drawNativeLifeBar(context, side, hpRatio, redRatio, guardRatio, guardBroken) {
  const mirror = side === 'right';
  const x = mirror ? 434 : 46;
  const y = 79;
  const width = 320;
  const height = 19;
  context.save();
  context.beginPath();
  if (!mirror) {
    context.moveTo(x + 12, y);
    context.lineTo(x + width, y);
    context.lineTo(x + width - 14, y + height);
    context.lineTo(x, y + height);
  } else {
    context.moveTo(x, y);
    context.lineTo(x + width - 12, y);
    context.lineTo(x + width, y + height);
    context.lineTo(x + 14, y + height);
  }
  context.closePath();
  context.fillStyle = 'rgba(2, 6, 18, 0.92)';
  context.fill();
  context.strokeStyle = 'rgba(137, 188, 255, 0.95)';
  context.lineWidth = 2;
  context.stroke();

  const innerX = x + 3;
  const innerY = y + 3;
  const innerWidth = width - 6;
  const innerHeight = height - 6;
  const drawFill = (ratio, gradientStops) => {
    const clamped = clamp(ratio, 0, 1);
    if (clamped <= 0) return;
    const fillWidth = innerWidth * clamped;
    const fillX = mirror ? innerX + innerWidth - fillWidth : innerX;
    const gradient = context.createLinearGradient(mirror ? innerX + innerWidth : innerX, 0, mirror ? innerX : innerX + innerWidth, 0);
    for (const [stop, color] of gradientStops) gradient.addColorStop(stop, color);
    context.fillStyle = gradient;
    context.fillRect(fillX, innerY, fillWidth, innerHeight);
  };

  drawFill(redRatio, [[0, '#6d101e'], [1, '#c92a2f']]);
  drawFill(hpRatio, mirror
    ? [[0, '#ffd45b'], [0.35, '#f39a24'], [1, '#ffbb2f']]
    : [[0, '#ffde4c'], [0.55, '#f6a322'], [1, '#f2c63b']]);
  context.fillStyle = 'rgba(255,255,255,0.22)';
  context.fillRect(innerX, innerY + 1, innerWidth, 2);

  const guardY = y + height + 4;
  const guardWidth = 166;
  const guardX = mirror ? x + width - guardWidth : x;
  context.fillStyle = 'rgba(5, 12, 30, 0.9)';
  context.fillRect(guardX, guardY, guardWidth, 7);
  const guardFill = clamp(guardRatio, 0, 1) * (guardWidth - 4);
  const guardGradient = context.createLinearGradient(guardX, 0, guardX + guardWidth, 0);
  guardGradient.addColorStop(0, guardBroken ? '#ff3f4f' : '#2c9cff');
  guardGradient.addColorStop(1, guardBroken ? '#ffb36b' : '#a1e8ff');
  context.fillStyle = guardGradient;
  context.fillRect(mirror ? guardX + guardWidth - 2 - guardFill : guardX + 2, guardY + 2, guardFill, 3);
  context.strokeStyle = 'rgba(122, 177, 255, 0.75)';
  context.lineWidth = 1;
  context.strokeRect(guardX + 0.5, guardY + 0.5, guardWidth - 1, 6);
  context.restore();
}

function drawHudMoon(context, x, y, styleIndex, heatMode) {
  context.save();
  const glow = context.createRadialGradient(x, y, 12, x, y, 44);
  glow.addColorStop(0, 'rgba(50, 160, 255, 0.38)');
  glow.addColorStop(0.65, 'rgba(28, 112, 255, 0.18)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = glow;
  context.beginPath();
  context.arc(x, y, 44, 0, Math.PI * 2);
  context.fill();
  const moonSheet = getUiImage('grp/gauge_AA/gauge06.png');
  if (moonSheet) {
    const srcX = Math.max(0, Math.min(3, styleIndex)) * 48;
    context.drawImage(moonSheet, srcX, 0, 48, 48, x - 24, y - 24, 48, 48);
  } else {
    context.beginPath();
    context.arc(x, y, 20, 0, Math.PI * 2);
    context.fillStyle = heatMode ? '#ffd45b' : '#e8f6ff';
    context.fill();
  }
  drawArc(context, x, y, 29, 0, Math.PI * 2, 'rgba(255,255,255,0.72)', 2);
  drawArc(context, x, y, 34, -0.8, 1.0, heatMode ? '#ffb42d' : '#2e8dff', 3);
  drawArc(context, x, y, 34, 2.35, 4.15, heatMode ? '#ffe66b' : '#6ad2ff', 3);
  context.restore();
}

function formatHudScore(value) {
  return String(Math.max(0, Math.floor(value))).padStart(10, '0');
}

function drawBattleHud(context, simulation, snapshot) {
  const battle = state.shell?.battle;
  if (!battle) return;
  const p1 = snapshot.fighters[0];
  const p2 = snapshot.fighters[1];
  const face1Image = getUiImage(`grp/gauge_AA/face/face${String(battle.p1.character.slot).padStart(2, '0')}_00.png`)
    ?? getUiImage('grp/gauge_AA/face/face00_00.png');
  const face2Image = getUiImage(`grp/gauge_AA/face/face${String(battle.p2.character.slot).padStart(2, '0')}_00.png`)
    ?? getUiImage('grp/gauge_AA/face/face01_00.png');
  if (face1Image) context.drawImage(face1Image, 0, 0, 256, 128);
  if (face2Image) {
    context.save();
    context.translate(WIDTH, 0);
    context.scale(-1, 1);
    context.drawImage(face2Image, 0, 0, 256, 128);
    context.restore();
  }

  const elapsedSeconds = Math.floor((battle.ticksPlayed ?? 0) / 60);
  const score1 = (snapshot.wins[0] * 250000) + Math.max(0, (p1.comboDamage || 0) * 10) + elapsedSeconds * 10;
  const score2 = (snapshot.wins[1] * 250000) + Math.max(0, (p2.comboDamage || 0) * 10) + elapsedSeconds * 7;
  drawNativeItalicText(context, `1P SCORE ${formatHudScore(score1)}`, 178, 31, {
    font: `700 18px ${FONT_FAMILY}`,
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.75)',
    strokeWidth: 3,
  });
  drawNativeItalicText(context, `2P SCORE ${formatHudScore(score2)}`, WIDTH - 178, 31, {
    font: `700 18px ${FONT_FAMILY}`,
    fill: '#ffffff',
    align: 'right',
    stroke: 'rgba(0,0,0,0.75)',
    strokeWidth: 3,
  });

  const p1Hp = clamp(p1.hp / Math.max(1, p1.maxHp), 0, 1);
  const p2Hp = clamp(p2.hp / Math.max(1, p2.maxHp), 0, 1);
  const p1Red = clamp(p1.redHp / Math.max(1, p1.maxHp), 0, 1);
  const p2Red = clamp(p2.redHp / Math.max(1, p2.maxHp), 0, 1);
  const p1Guard = clamp(p1.guardGauge / Math.max(1, simulation.fighters[0].style.ggMaxVal), 0, 1);
  const p2Guard = clamp(p2.guardGauge / Math.max(1, simulation.fighters[1].style.ggMaxVal), 0, 1);
  drawNativeLifeBar(context, 'left', p1Hp, p1Red, p1Guard, p1.guardBroken);
  drawNativeLifeBar(context, 'right', p2Hp, p2Red, p2Guard, p2.guardBroken);

  const timerValue = state.shell?.options?.timeSpeed === 0
    ? '∞'
    : String(Math.max(0, Math.ceil(snapshot.roundTimer / 60)));
  context.save();
  const centerX = WIDTH / 2;
  const centerY = 94;
  const timerGlow = context.createRadialGradient(centerX, centerY, 20, centerX, centerY, 62);
  timerGlow.addColorStop(0, 'rgba(47, 151, 255, 0.55)');
  timerGlow.addColorStop(0.66, 'rgba(17, 87, 220, 0.28)');
  timerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = timerGlow;
  context.beginPath();
  context.arc(centerX, centerY, 62, 0, Math.PI * 2);
  context.fill();
  const disc = context.createRadialGradient(centerX - 12, centerY - 16, 8, centerX, centerY, 48);
  disc.addColorStop(0, 'rgba(33, 126, 255, 0.95)');
  disc.addColorStop(0.7, 'rgba(8, 52, 164, 0.94)');
  disc.addColorStop(1, 'rgba(2, 20, 78, 0.98)');
  context.fillStyle = disc;
  context.beginPath();
  context.arc(centerX, centerY, 48, 0, Math.PI * 2);
  context.fill();
  drawArc(context, centerX, centerY, 49, 0, Math.PI * 2, 'rgba(188, 227, 255, 0.92)', 2.5);
  drawArc(context, centerX, centerY, 44, -1.2, 1.8, 'rgba(255,255,255,0.78)', 2);
  drawArc(context, centerX, centerY, 44, 2.1, 4.8, 'rgba(77, 190, 255, 0.9)', 2);
  drawNativeItalicText(context, `STAGE ${battle.stage.id}`, centerX, 65, {
    font: `800 16px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.75)',
    strokeWidth: 2,
  });
  drawOutlinedText(context, timerValue, centerX, centerY + 14, {
    font: `800 43px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(11, 39, 119, 0.92)',
    strokeWidth: 5,
  });
  drawNativeItalicText(context, `ROUND ${snapshot.round}`, centerX, 127, {
    font: `800 15px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.8)',
    strokeWidth: 2,
  });
  context.restore();

  drawHudMoon(context, 35, 108, battle.p1.selection.styleIndex, p1.heatMode > 0);
  drawHudMoon(context, WIDTH - 35, 108, battle.p2.selection.styleIndex, p2.heatMode > 0);

  const meterMax1 = Math.max(1, simulation.fighters[0].style.magicCircuitMax);
  const meterMax2 = Math.max(1, simulation.fighters[1].style.magicCircuitMax);
  const meter1 = clamp(p1.meter / meterMax1, 0, 1);
  const meter2 = clamp(p2.meter / meterMax2, 0, 1);
  context.save();
  context.fillStyle = 'rgba(4, 10, 26, 0.86)';
  context.fillRect(24, 554, 304, 32);
  context.fillRect(WIDTH - 328, 554, 304, 32);
  context.strokeStyle = 'rgba(165, 202, 255, 0.9)';
  context.lineWidth = 2;
  context.strokeRect(24.5, 554.5, 303, 31);
  context.strokeRect(WIDTH - 327.5, 554.5, 303, 31);
  const meterGradient1 = context.createLinearGradient(24, 0, 328, 0);
  meterGradient1.addColorStop(0, '#2b65e9');
  meterGradient1.addColorStop(0.72, '#69b8ff');
  meterGradient1.addColorStop(1, p1.heatMode > 0 ? '#fff06c' : '#ffb32c');
  context.fillStyle = meterGradient1;
  context.fillRect(27, 558, 298 * meter1, 24);
  const meterGradient2 = context.createLinearGradient(WIDTH - 24, 0, WIDTH - 328, 0);
  meterGradient2.addColorStop(0, '#2b65e9');
  meterGradient2.addColorStop(0.72, '#69b8ff');
  meterGradient2.addColorStop(1, p2.heatMode > 0 ? '#fff06c' : '#ffb32c');
  context.fillStyle = meterGradient2;
  context.fillRect(WIDTH - 27 - 298 * meter2, 558, 298 * meter2, 24);
  context.restore();
  const percent1 = meter1 >= 0.999 ? 300 : Math.round(meter1 * 300);
  const percent2 = meter2 >= 0.999 ? 300 : Math.round(meter2 * 300);
  drawNativeItalicText(context, `${percent1}%`, 176, 579, {
    font: `800 27px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(9, 28, 100, 0.9)',
    strokeWidth: 4,
  });
  drawNativeItalicText(context, `${percent2}%`, WIDTH - 176, 579, {
    font: `800 27px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(9, 28, 100, 0.9)',
    strokeWidth: 4,
  });
  drawNativeItalicText(context, 'MAGIC CIRCUIT', 30, 598, {
    font: `700 12px ${FONT_FAMILY}`,
    fill: '#e4edff',
  });
  drawNativeItalicText(context, 'MAGIC CIRCUIT', WIDTH - 30, 598, {
    font: `700 12px ${FONT_FAMILY}`,
    fill: '#e4edff',
    align: 'right',
  });

  for (const fighter of snapshot.fighters) {
    if (fighter.hitCount > 1) {
      const isP1 = fighter.index === 0;
      const baseX = isP1 ? 72 : WIDTH - 72;
      drawNativeItalicText(context, `${fighter.hitCount}`, baseX, 196, {
        font: `800 38px ${FONT_FAMILY}`,
        align: isP1 ? 'left' : 'right',
        fill: '#ffffff',
        stroke: 'rgba(29, 70, 181, 0.95)',
        strokeWidth: 5,
      });
      drawNativeItalicText(context, 'Hits', baseX + (isP1 ? 34 : -34), 188, {
        font: `800 26px ${FONT_FAMILY}`,
        align: isP1 ? 'left' : 'right',
        fill: '#ffffff',
        stroke: 'rgba(29, 70, 181, 0.95)',
        strokeWidth: 4,
      });
      context.save();
      context.strokeStyle = 'rgba(255,255,255,0.9)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(isP1 ? 68 : WIDTH - 68, 204);
      context.lineTo(isP1 ? 230 : WIDTH - 230, 204);
      context.stroke();
      context.restore();
      drawNativeItalicText(context, String(Math.round(fighter.comboDamage || 0)), isP1 ? 72 : WIDTH - 72, 228, {
        font: `700 25px ${FONT_FAMILY}`,
        align: isP1 ? 'left' : 'right',
        fill: '#f4f8ff',
        stroke: 'rgba(0,0,0,0.8)',
        strokeWidth: 3,
      });
    }
    if (fighter.hitstop > 0 && fighter.index === 1) {
      drawNativeItalicText(context, 'Reduce!', 72, 462, {
        font: `800 24px ${FONT_FAMILY}`,
        fill: '#eef5ff',
        stroke: 'rgba(26, 60, 170, 0.95)',
        strokeWidth: 4,
      });
    }
  }

  if (snapshot.phase === 'intro') {
    const showFight = snapshot.roundTimer > 0 && simulation.introTicksLeft <= 30;
    const circle = getUiImage('grp/ranking_AA/rank_circle00.dds');
    if (circle) {
      context.save();
      context.globalAlpha = 0.30;
      context.translate(showFight ? 400 : 360, showFight ? 362 : 305);
      context.rotate(state.frameTime / 1800);
      context.drawImage(circle, -230, -230, 460, 460);
      context.restore();
    }
    if (showFight) {
      context.save();
      const banner = context.createLinearGradient(0, 365, 0, 480);
      banner.addColorStop(0, 'rgba(12, 12, 14, 0)');
      banner.addColorStop(0.18, 'rgba(12, 12, 14, 0.82)');
      banner.addColorStop(0.82, 'rgba(12, 12, 14, 0.82)');
      banner.addColorStop(1, 'rgba(12, 12, 14, 0)');
      context.fillStyle = banner;
      context.fillRect(0, 365, WIDTH, 115);
      for (let y = 378; y < 476; y += 9) {
        context.fillStyle = 'rgba(255,255,255,0.035)';
        context.fillRect(0, y, WIDTH, 1);
      }
      context.restore();
      drawOutlinedText(context, 'FIGHT', WIDTH / 2, 456, {
        font: `700 92px ${SERIF_FAMILY}`,
        align: 'center',
        fill: '#ffffff',
        stroke: 'rgba(12, 10, 18, 0.98)',
        strokeWidth: 7,
      });
    } else {
      context.save();
      const banner = context.createLinearGradient(0, 246, 0, 350);
      banner.addColorStop(0, 'rgba(8, 10, 18, 0)');
      banner.addColorStop(0.2, 'rgba(8, 10, 18, 0.78)');
      banner.addColorStop(0.82, 'rgba(8, 10, 18, 0.78)');
      banner.addColorStop(1, 'rgba(8, 10, 18, 0)');
      context.fillStyle = banner;
      context.fillRect(0, 246, WIDTH, 104);
      context.fillStyle = 'rgba(240, 240, 250, 0.65)';
      context.fillRect(0, 258, WIDTH, 2);
      context.fillRect(0, 338, WIDTH, 2);
      context.restore();
      drawOutlinedText(context, `Round ${snapshot.round}`, 322, 323, {
        font: `italic 700 72px ${SERIF_FAMILY}`,
        align: 'center',
        fill: '#ffffff',
        stroke: 'rgba(160, 18, 30, 0.95)',
        strokeWidth: 6,
      });
      drawOutlinedText(context, String(Math.max(0, Math.ceil(snapshot.roundTimer / 60))), 584, 326, {
        font: `italic 700 88px ${SERIF_FAMILY}`,
        align: 'center',
        fill: '#ffffff',
        stroke: 'rgba(170, 20, 32, 0.95)',
        strokeWidth: 6,
      });
    }
  } else if (snapshot.phase === 'ko' && snapshot.draw) {
    drawOutlinedText(context, 'DOUBLE K.O.', WIDTH / 2, HEIGHT / 2, {
      font: `700 56px ${SERIF_FAMILY}`,
      align: 'center',
      fill: '#ffffff',
      stroke: 'rgba(100, 12, 22, 0.95)',
      strokeWidth: 6,
    });
  } else if (snapshot.phase === 'ko') {
    drawOutlinedText(context, 'K.O.', WIDTH / 2, HEIGHT / 2, {
      font: `700 76px ${SERIF_FAMILY}`,
      align: 'center',
      fill: '#ffffff',
      stroke: 'rgba(110, 12, 22, 0.95)',
      strokeWidth: 7,
    });
  }

  const training = battle.training;
  if (battle.mode === 'training' && training) {
    if (training.inputDisplay > 0) {
      const input = state.shell.inputs[0];
      drawNativeMonoText(context, `P1 INPUT ${input.direction} / ${input.buttons.toString(2).padStart(4, '0')}`, 22, 547, {
        font: `600 13px ${MONO_FAMILY}`,
        fill: '#dbe7ff',
        stroke: 'rgba(0,0,0,0.8)',
      });
    }
    if (training.statusDisplay > 0) {
      const frame = simulation.fighters[0].vm.frame;
      drawNativeMonoText(context, `STATE ${p1.stateIndex}  FRAME ${frame}  P2 HP ${p2.hp}`, WIDTH - 22, 547, {
        font: `600 13px ${MONO_FAMILY}`,
        fill: '#dbe7ff',
        stroke: 'rgba(0,0,0,0.8)',
        align: 'right',
      });
    }
  }
}

const CHARACTER_JP_NAMES = {
  0: 'シオン', 1: 'アルクェイド', 2: 'シエル', 3: '遠野秋葉', 4: '翡翠＆琥珀', 5: '翡翠', 6: '琥珀',
  7: '遠野志貴', 8: '有間都古', 9: 'ワラキアの夜', 10: 'ネロ・カオス', 11: '吸血鬼シオン',
  12: '暴走アルクェイド', 13: '赤主秋葉', 14: 'メカヒスイ', 15: '七夜志貴', 17: '弓塚さつき',
  18: 'レン', 19: '完全武装シエル', 20: 'ネコアルク', 22: '蒼崎青子', 23: '白レン',
  25: 'ネコ＆メカヒスイ', 27: 'ネコ＆メカヒスイ', 28: '軋間紅摩', 29: '遠野秋葉',
  30: 'リーズバイフェ', 31: 'ロア', 32: 'オシリスの砂', 33: '両儀式', 34: 'ネコ＆メカヒスイ',
  35: '琥珀＆メカヒスイ', 51: '真祖アルクェイド',
};

const STYLE_NAMES = [
  { jp: 'クレセントムーンスタイル', en: 'Crescent-MoonStyle', short: 'Crescent-MoonStyle', description: 'Speed style that focuses on combos. Long-lasting shield, has evasion and reverse beat.' },
  { jp: 'フルムーンスタイル', en: 'Full-MoonStyle', short: 'Full-MoonStyle', description: 'Power style that focuses on damage. Short-lasting shield, has evasion and reverse beat.' },
  { jp: 'ハーフムーンスタイル', en: 'Half-MoonStyle', short: 'Half-MoonStyle', description: 'Technical style that focuses on tactics. Long-lasting shield, has evasion and reverse beat.' },
];

const OPTION_INFO_KEYS = {
  difficulty: 'Difficulty', damageLevel: 'DamageLevel', winCount: 'WinCount', winCountVs: 'WinCount(VS)',
  timeSpeed: 'TimeSpeed', seVolume: 'SeVolume', bgmVolume: 'BgmVolume', stageAnimation: 'StageAnimation',
  charaFilter: 'CharaFilter', replaySave: 'ReplaySave', viewFps: 'ViewFPS', frameSkip: 'FrameSkip',
  aspectRatio: 'ASPECT_RATIO', screenFilter: 'SCREEN_FILTER', resolution: 'Resolution', screenMode: 'ScreenMode',
  ChangeScreen: 'ChangeScreen', Default: 'Default', KeyConfig: 'KeyConfig', Exit: 'Exit',
};

const SAMPLE_RANKINGS = [
  { id: 'sample-1', name: 'SION', characterSlot: 0, characterKey: 'sion', characterName: 'SION ELTNAM ATLASIA', difficulty: 4, score: 856000, wins: 9, totalTicks: 0, stageCount: 9, completedAt: '' },
  { id: 'sample-2', name: 'ARCUEID-BRUNESTUD', characterSlot: 1, characterKey: 'arc', characterName: 'ARCUEID-BRUNESTUD', difficulty: 4, score: 666600, wins: 8, totalTicks: 0, stageCount: 9, completedAt: '' },
  { id: 'sample-3', name: 'CIEL', characterSlot: 2, characterKey: 'ciel', characterName: 'CIEL', difficulty: 3, score: 270000, wins: 6, totalTicks: 0, stageCount: 9, completedAt: '' },
  { id: 'sample-4', name: 'TOHNO AKIHA', characterSlot: 3, characterKey: 'akiha', characterName: 'TOHNO AKIHA', difficulty: 3, score: 255000, wins: 5, totalTicks: 0, stageCount: 8, completedAt: '' },
  { id: 'sample-5', name: 'HISUI&KOHAKU', characterSlot: 4, characterKey: 'hisui_and_kohaku', characterName: 'HISUI&KOHAKU', difficulty: 2, score: 240000, wins: 4, totalTicks: 0, stageCount: 7, completedAt: '' },
  { id: 'sample-6', name: 'HISUI', characterSlot: 5, characterKey: 'hisui', characterName: 'HISUI', difficulty: 2, score: 225000, wins: 3, totalTicks: 0, stageCount: 6, completedAt: '' },
];

function drawNativePressStart(context, text = 'PRESS START BUTTON', x = WIDTH / 2, y = 33, align = 'center') {
  const pulse = 0.82 + 0.18 * Math.sin(state.frameTime / 280);
  drawNativeItalicText(context, text, x, y, {
    font: `800 22px ${FONT_FAMILY}`,
    fill: '#356dff',
    stroke: '#edf4ff',
    strokeWidth: 4,
    align,
    alpha: pulse,
    shadow: 'rgba(47, 111, 255, 0.95)',
    shadowBlur: 9,
  });
}

function optionDescriptionForRow(row) {
  const infoKey = OPTION_INFO_KEYS[row.id] ?? row.id;
  const info = state.optionsInfo ?? {};
  if (info[infoKey]) return cleanGameText(info[infoKey]);
  const foundKey = Object.keys(info).find((key) => key.toLowerCase() === String(infoKey).toLowerCase());
  if (foundKey) return cleanGameText(info[foundKey]);
  return cleanGameText(row.description || row.label);
}

function getNativeCselEntry(index) {
  const available = state.shell?.selectableCharacters ?? [];
  if (!available.length) return null;
  return available[((index % available.length) + available.length) % available.length];
}

function cselIconIndexForSlot(slot) {
  if (slot <= 19) return slot;
  if (slot === 20) return 20;
  if (slot === 22) return 21;
  if (slot === 23) return 22;
  if (slot === 25) return 23;
  if (slot === 28) return 24;
  if (slot === 29) return 25;
  if (slot === 30) return 26;
  if (slot === 31) return 27;
  if (slot === 32) return 28;
  if (slot === 33) return 31;
  if (slot === 34) return 32;
  if (slot === 35) return 33;
  if (slot === 51) return 34;
  return 0;
}

function drawCselPortrait(context, sheet, index, x, y, width, height, selected, fallbackEntry) {
  context.save();
  context.fillStyle = selected ? 'rgba(12, 10, 40, 0.86)' : 'rgba(4, 2, 10, 0.74)';
  context.fillRect(x, y, width, height);
  context.restore();
  if (sheet) {
    const col = index % 10;
    const row = Math.floor(index / 10);
    context.save();
    const sx = col * 48 + 7;
    const sy = row * 64 + 11;
    context.drawImage(sheet, sx, sy, 34, 42, x, y, width, height);
    context.restore();
  } else {
    const portrait = fallbackEntry?.cselImage ? getImageForRecord(fallbackEntry.cselImage) : null;
    if (portrait) drawImageCover(context, portrait, x, y, width, height);
  }
  context.save();
  context.strokeStyle = selected ? 'rgba(255,255,255,0.92)' : 'rgba(10, 4, 12, 0.92)';
  context.lineWidth = selected ? 2 : 1.5;
  context.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  context.restore();
}

function drawCselFloorRing(context, centerX, centerY) {
  const seconds = state.frameTime / 1000;
  context.save();
  const pulse = 0.78 + 0.22 * Math.sin(state.frameTime / 500);
  const glow = context.createRadialGradient(centerX, centerY, 14, centerX, centerY, 158);
  glow.addColorStop(0, `rgba(197, 48, 255, ${0.32 * pulse})`);
  glow.addColorStop(0.55, `rgba(139, 16, 255, ${0.25 * pulse})`);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = glow;
  context.beginPath();
  context.ellipse(centerX, centerY, 166, 38, 0, 0, Math.PI * 2);
  context.fill();
  const diskA = getUiImage('grp/c_sel_AA/csel_Disk00.png');
  const diskB = getUiImage('grp/c_sel_AA/csel_Disk01.png');
  if (diskA) {
    context.save();
    context.translate(centerX, centerY);
    context.scale(1, 0.25);
    context.rotate(seconds * 0.52);
    context.globalAlpha = 0.86 * pulse;
    context.drawImage(diskA, -146, -146, 292, 292);
    context.restore();
  }
  if (diskB) {
    context.save();
    context.translate(centerX, centerY - 1);
    context.scale(1, 0.25);
    context.rotate(-seconds * 0.78);
    context.globalAlpha = 0.76 * pulse;
    context.drawImage(diskB, -118, -118, 236, 236);
    context.restore();
  }
  context.save();
  context.translate(centerX, centerY);
  for (let spoke = 0; spoke < 8; spoke += 1) {
    const angle = seconds * 0.35 + (spoke / 8) * Math.PI * 2;
    const sx = Math.cos(angle) * 132;
    const sy = Math.sin(angle) * 25;
    const alpha = 0.22 + 0.28 * (0.5 + 0.5 * Math.sin(seconds * 2.4 + spoke));
    context.fillStyle = `rgba(224, 144, 255, ${alpha})`;
    context.beginPath();
    context.arc(sx, sy, 2.4, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
  for (const [rx, ry, width, alpha] of [[136, 27, 4, 0.78], [108, 20, 3, 0.58], [80, 14, 2, 0.42]]) {
    context.beginPath();
    context.ellipse(centerX, centerY, rx, ry, 0, 0, Math.PI * 2);
    context.strokeStyle = `rgba(175, 49, 255, ${alpha * pulse})`;
    context.lineWidth = width;
    context.shadowColor = 'rgba(249, 32, 255, 0.85)';
    context.shadowBlur = 12;
    context.stroke();
  }
  context.restore();
}

function drawCharacterSelectComposition(context, snapshot, options = {}) {
  const shell = state.shell;
  const charState = shell.charSelect;
  const active = charState.activePlayer;
  const index = charState.cursor[active];
  const available = shell.selectableCharacters;
  const entry = available[index] ?? available[0] ?? null;
  const selection = charState.selections[active];
  const iconSheet = getUiImage('grp/c_sel_AA/csel_icon00.png');

  drawNativeBackground(context, 'grp/c_sel_AA/csel_bg00.png', { fill: '#160016' });
  const chainA = getUiImage('grp/c_sel_AA/csel_Chain00.png');
  const chainB = getUiImage('grp/c_sel_AA/csel_Chain01.png');
  const chainScrollA = (state.frameTime * 0.055) % 704;
  const chainScrollB = (state.frameTime * 0.041) % 704;
  if (chainA) {
    context.save();
    context.globalAlpha = options.stageMode ? 0.34 : 0.62;
    for (const x of [-18, 72, 655, 730]) {
      for (let y = -704 + chainScrollA; y < HEIGHT + 704; y += 704) {
        context.drawImage(chainA, x, y, 44, 704);
      }
    }
    context.restore();
  }
  if (chainB) {
    context.save();
    context.globalAlpha = options.stageMode ? 0.28 : 0.5;
    for (const x of [132, 610]) {
      for (let y = -704 + chainScrollB; y < HEIGHT + 704; y += 704) {
        context.drawImage(chainB, x, y, 22, 704);
      }
    }
    context.restore();
  }
  context.save();
  context.fillStyle = 'rgba(11, 0, 18, 0.20)';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.restore();

  drawCselFloorRing(context, WIDTH / 2, 518);

  const gridX = 288;
  const gridY = 55;
  const cellWidth = 37;
  const cellHeight = 42;
  const gapX = 7;
  const gapY = 3;
  const columns = 6;
  context.save();
  if (options.stageMode) context.globalAlpha = 0.62;
  for (let cellIndex = 0; cellIndex < available.length; cellIndex += 1) {
    const character = available[cellIndex];
    const column = cellIndex % columns;
    const row = Math.floor(cellIndex / columns);
    const x = gridX + column * (cellWidth + gapX);
    const y = gridY + row * (cellHeight + gapY);
    const p1Selected = cellIndex === charState.cursor[0];
    const p2Selected = cellIndex === charState.cursor[1];
    const selected = cellIndex === index || p1Selected || p2Selected;
    drawCselPortrait(context, iconSheet, cselIconIndexForSlot(character.slot), x, y, cellWidth, cellHeight, selected, character);
    if (!options.stageMode && cellIndex === index) {
      context.save();
      const color = active === 0 ? '#ff2735' : '#4a68ff';
      const cursorPulse = 0.5 + 0.5 * Math.sin(state.frameTime / 130);
      context.strokeStyle = color;
      context.lineWidth = 3.5 + cursorPulse * 1.3;
      context.shadowColor = active === 0 ? 'rgba(255, 39, 53, 0.9)' : 'rgba(74, 104, 255, 0.9)';
      context.shadowBlur = 5 + cursorPulse * 7;
      context.strokeRect(x - 3, y - 3, cellWidth + 6, cellHeight + 6);
      context.fillStyle = color;
      const tag = active === 0 ? '1P' : '2P';
      const tagWidth = 31;
      const tagX = active === 0 ? x - 2 : x + cellWidth - tagWidth + 2;
      const tagY = active === 0 ? y + cellHeight + 1 : y - 23;
      context.fillRect(tagX, tagY, tagWidth, 21);
      drawNativeItalicText(context, tag, tagX + tagWidth / 2, tagY + 17, {
        font: `800 18px ${FONT_FAMILY}`,
        align: 'center',
        fill: '#ffffff',
        stroke: 'rgba(0,0,0,0.45)',
        strokeWidth: 2,
      });
      context.restore();
    }
    if (p1Selected && p2Selected && charState.locked[1] && !options.stageMode) {
      context.save();
      context.strokeStyle = 'rgba(74, 104, 255, 0.95)';
      context.lineWidth = 3;
      context.strokeRect(x - 2, y - 2, cellWidth + 4, cellHeight + 4);
      context.restore();
    }
    if (!options.stageMode) {
      registerClickTarget(x, y, cellWidth, cellHeight, { type: 'char', index: cellIndex });
    }
  }

  const randomX = 378;
  const randomY = 335;
  context.fillStyle = '#09020d';
  context.fillRect(randomX, randomY, 44, 44);
  context.strokeStyle = 'rgba(230, 220, 255, 0.7)';
  context.lineWidth = 1;
  context.strokeRect(randomX + 0.5, randomY + 0.5, 43, 43);
  drawOutlinedText(context, '?', randomX + 22, randomY + 34, {
    font: `800 35px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.9)',
    strokeWidth: 3,
  });
  drawNativeItalicText(context, 'RANDOM', randomX + 22, randomY + 58, {
    font: `700 16px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.8)',
    strokeWidth: 2,
  });
  if (!options.stageMode) {
    registerClickTarget(randomX, randomY, 44, 62, async () => {
      const active = state.shell.charSelect.activePlayer;
      const count = state.shell.selectableCharacters.length;
      if (count <= 0) return;
      const next = Math.floor(Math.random() * count);
      state.shell.charSelect.cursor[active] = next;
      state.shell.charSelect.selections[active].characterNo = state.shell.selectableCharacters[next].slot;
      await afterShellAction();
    });
  }
  context.restore();

  context.save();
  if (options.stageMode) context.globalAlpha = 0.5;
  const loreAlpha = 0.18;
  drawNativeItalicText(context, '...circuit, and choose your partner.', -6, 323, {
    font: `700 19px ${SERIF_FAMILY}`,
    fill: '#e9d5ff',
    alpha: loreAlpha,
    skew: -0.08,
  });
  drawNativeItalicText(context, 'There are internal images that develop one of thoughts,', -4, 348, {
    font: `700 18px ${SERIF_FAMILY}`,
    fill: '#e9d5ff',
    alpha: loreAlpha,
    skew: -0.08,
  });
  drawNativeItalicText(context, 'and from the mind, the heart and the soul.', 4, 372, {
    font: `700 18px ${SERIF_FAMILY}`,
    fill: '#e9d5ff',
    alpha: loreAlpha,
    skew: -0.08,
  });
  context.restore();

  const portrait = entry?.cselImage ? getImageForRecord(entry.cselImage) : null;
  if (entry?.cselImage && !portrait) void ensureImageForRecord(entry.cselImage);
  const seconds = state.frameTime / 1000;
  const previewEntry = entry
    ? state.cselPreviews.get(`${entry.slot}:${selection.paletteIndex}`)?.preview ?? null
    : null;
  if (entry && !previewEntry && !options.stageMode) void ensureCselPreview(entry, selection.paletteIndex);
  if (portrait) {
    context.save();
    if (options.stageMode) context.globalAlpha = 0.44;
    const hover = Math.sin(seconds * 1.3) * 3.5;
    context.drawImage(portrait, 424, -34 + hover, 560, 560);
    let drewPreview = false;
    if (!options.stageMode && previewEntry) {
      drewPreview = drawCselPreview(context, previewEntry, 702, 501, state.frameTime, 1.25);
    }
    if (!drewPreview) {
      context.globalAlpha = options.stageMode ? 0.32 : 0.86;
      context.drawImage(portrait, 676, 334 + hover * 0.5, 142, 142);
    }
    context.restore();
  }

  drawNativeItalicText(context, '1PLAYER SIDE', 18, 40, {
    font: `800 18px ${FONT_FAMILY}`,
    fill: '#4e72ff',
    stroke: '#eef4ff',
    strokeWidth: 3,
    shadow: 'rgba(40, 91, 255, 0.8)',
    shadowBlur: 6,
  });
  drawNativeItalicText(context, '2PLAYER SIDE', WIDTH - 18, 40, {
    font: `800 18px ${FONT_FAMILY}`,
    fill: '#4e72ff',
    stroke: '#eef4ff',
    strokeWidth: 3,
    align: 'right',
    shadow: 'rgba(40, 91, 255, 0.8)',
    shadowBlur: 6,
  });
  drawNativeItalicText(context, '—Character Select—', WIDTH / 2, 44, {
    font: `800 21px ${FONT_FAMILY}`,
    fill: '#ffd0a2',
    stroke: 'rgba(145, 34, 12, 0.9)',
    strokeWidth: 3,
    align: 'center',
    shadow: 'rgba(255, 98, 34, 0.8)',
    shadowBlur: 7,
  });
  context.save();
  context.strokeStyle = 'rgba(236, 236, 250, 0.88)';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, 53);
  context.lineTo(224, 53);
  context.lineTo(238, 62);
  context.lineTo(206, 68);
  context.moveTo(WIDTH, 53);
  context.lineTo(WIDTH - 224, 53);
  context.lineTo(WIDTH - 238, 62);
  context.lineTo(WIDTH - 206, 68);
  context.stroke();
  context.restore();

  drawNativeItalicText(context, 'TIME LIMIT', WIDTH / 2, 407, {
    font: `800 23px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(175, 24, 34, 0.95)',
    strokeWidth: 4,
  });
  drawOutlinedText(context, '∞', WIDTH / 2, 452, {
    font: `800 44px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(168, 20, 30, 0.98)',
    strokeWidth: 5,
  });

  if (entry && !options.stageMode) {
    const style = STYLE_NAMES[selection.styleIndex] ?? STYLE_NAMES[0];
    drawNativeItalicText(context, CHARACTER_JP_NAMES[entry.slot] ?? entry.displayName, 700, 535, {
      font: `800 31px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(42, 38, 158, 0.95)',
      strokeWidth: 5,
      shadow: 'rgba(92, 64, 255, 0.9)',
      shadowBlur: 8,
    });
    drawNativeItalicText(context, entry.displayName.toUpperCase(), 664, 567, {
      font: `800 20px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(42, 38, 158, 0.95)',
      strokeWidth: 4,
    });
    drawNativeItalicText(context, `${style.short}   Color ${String(selection.paletteIndex + 1).padStart(2, '0')}`, 674, 590, {
      font: `700 14px ${FONT_FAMILY}`,
      fill: '#f3f4ff',
      stroke: 'rgba(32, 22, 120, 0.9)',
      strokeWidth: 3,
    });
  }
}

function drawTitle(context) {
  const introTime = state.frameTime % 18000;
  const seconds = state.frameTime / 1000;
  if (introTime < 2500) {
    const gradient = context.createLinearGradient(0, 0, 0, HEIGHT);
    gradient.addColorStop(0, '#7b0ac6');
    gradient.addColorStop(0.48, '#bd25f0');
    gradient.addColorStop(0.5, '#7a10cb');
    gradient.addColorStop(1, '#6810b4');
    context.fillStyle = gradient;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.save();
    for (let band = 0; band < 12; band += 1) {
      const x = ((band * 68 + seconds * 24) % (WIDTH + 68)) - 68;
      context.fillStyle = band % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(25,0,54,0.16)';
      context.fillRect(x, 0, 62, HEIGHT);
    }
    const glowX = 395 + Math.sin(seconds * 1.4) * 12;
    const glowY = 222 + Math.cos(seconds * 1.1) * 6;
    const glowPulse = 238 + Math.sin(seconds * 2.2) * 12;
    const glow = context.createRadialGradient(glowX, glowY, 8, glowX, glowY, glowPulse);
    glow.addColorStop(0, 'rgba(255,255,255,0.96)');
    glow.addColorStop(0.18, 'rgba(255,234,255,0.64)');
    glow.addColorStop(0.55, 'rgba(255,88,255,0.18)');
    glow.addColorStop(1, 'rgba(255,0,255,0)');
    context.fillStyle = glow;
    context.fillRect(90, 0, 620, 440);
    context.restore();
    drawNativePressStart(context, 'PRESS START BUTTON', 114, 40, 'left');
    drawNativePressStart(context, 'PRESS START BUTTON', 652, 40, 'right');
    const logo = getUiImage('grp/title_AA/title_mainlogo00.png');
    if (logo) context.drawImage(logo, 34, 82 + Math.sin(seconds * 1.9) * 4, 732, 293);
    context.fillStyle = '#ffffff';
    context.fillRect(132, 328, 536, 2);
    context.fillRect(132, 382, 536, 2);
    context.fillRect(132, 391, 536, 2);
    context.save();
    context.textAlign = 'center';
    context.font = `700 38px ${FONT_FAMILY}`;
    context.fillStyle = '#ffffff';
    context.strokeStyle = 'rgba(96, 14, 133, 0.85)';
    context.lineWidth = 2;
    context.strokeText('A c t r e s s   A g a i n', 398, 371, 540);
    context.fillText('A c t r e s s   A g a i n', 398, 371, 540);
    context.restore();
    registerClickTarget(0, 0, WIDTH, HEIGHT, 'confirm');
    return;
  }
  if (introTime < 5000) {
    const crestBg = context.createRadialGradient(400, 260, 30, 400, 260, 520);
    crestBg.addColorStop(0, '#8b8d96');
    crestBg.addColorStop(0.45, '#4f515a');
    crestBg.addColorStop(1, '#191a20');
    context.fillStyle = crestBg;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    const crest = getUiImage('grp/logo/ring_logo00.bmp');
    if (crest) {
      context.save();
      const zoom = 1.025 + 0.014 * Math.sin(seconds * 0.8);
      const dw = WIDTH * zoom;
      const dh = HEIGHT * zoom;
      context.globalAlpha = 0.70 + 0.10 * Math.sin(seconds * 1.6);
      context.drawImage(crest, (WIDTH - dw) / 2, (HEIGHT - dh) / 2, dw, dh);
      context.restore();
    }
    context.fillStyle = 'rgba(0, 0, 0, 0.24)';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    const logo = getUiImage('grp/title_AA/title_mainlogo00.png');
    if (logo) {
      context.save();
      context.globalAlpha = 0.82 + 0.10 * Math.sin(seconds * 2);
      context.drawImage(logo, 40, 116 + Math.sin(seconds * 1.7) * 3, 720, 288);
      context.restore();
    }
    drawNativePressStart(context, 'PRESS ANY BUTTON', WIDTH / 2, 512, 'center');
    registerClickTarget(0, 0, WIDTH, HEIGHT, 'confirm');
    return;
  }

  const bg = context.createRadialGradient(400, 265, 35, 400, 265, 520);
  bg.addColorStop(0, '#5c5e68');
  bg.addColorStop(0.38, '#3c3d45');
  bg.addColorStop(0.76, '#24242a');
  bg.addColorStop(1, '#16161a');
  context.fillStyle = bg;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const halo = context.createRadialGradient(400, 276, 20, 400, 276, 260);
  halo.addColorStop(0, 'rgba(87, 139, 255, 0.52)');
  halo.addColorStop(0.38, 'rgba(47, 75, 186, 0.2)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = halo;
  context.fillRect(100, 40, 600, 470);
  const circle = getUiImage('grp/ranking_AA/rank_circle00.dds');
  if (circle) {
    context.save();
    context.globalAlpha = 0.22 + 0.07 * Math.sin(seconds * 1.2);
    context.translate(400, 270);
    context.rotate(seconds * 0.14);
    context.drawImage(circle, -196, -196, 392, 392);
    context.restore();
  }
  drawAmbientParticles(context, { count: 22, particleAlpha: 0.5 });
  const logo = getUiImage('grp/title_AA/title_mainlogo00.png');
  if (logo) context.drawImage(logo, 18, -18, 764, 306);
  context.fillStyle = '#ffffff';
  context.fillRect(128, 249, 544, 2);
  context.fillRect(128, 292, 544, 2);
  drawNativeItalicText(context, 'Actress Again', 400, 281, {
    font: `700 40px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#f7f4fb',
    stroke: 'rgba(216, 38, 146, 0.9)',
    strokeWidth: 2,
    shadow: 'rgba(234, 35, 180, 0.95)',
    shadowBlur: 11,
    skew: 0,
  });
  context.save();
  context.fillStyle = '#db202e';
  context.fillRect(358, 297, 126, 20);
  context.restore();
  drawNativeItalicText(context, 'Current Code', 421, 314, {
    font: `800 18px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(82, 8, 14, 0.75)',
    strokeWidth: 2,
  });
  drawOutlinedText(context, 'Hologram Summer Again, Tri Hermes Black Land.', 425, 345, {
    font: `600 18px ${SERIF_FAMILY}`,
    align: 'center',
    fill: '#e4e4e8',
    stroke: 'rgba(0,0,0,0.9)',
    strokeWidth: 4,
  });
  drawNativePressStart(context, 'PRESS ANY BUTTON', 400, 428, 'center');
  drawNativeItalicText(context, 'Rev.1.4.0', 8, 592, {
    font: `800 22px ${FONT_FAMILY}`,
    fill: '#d7e5ff',
    stroke: 'rgba(18, 39, 111, 0.92)',
    strokeWidth: 4,
  });
  drawOutlinedText(context, '©TYPE-MOON/ECOLE, 1999-2012', WIDTH - 12, 590, {
    font: `700 20px ${SERIF_FAMILY}`,
    align: 'right',
    fill: '#e2e2e6',
    stroke: 'rgba(0,0,0,0.9)',
    strokeWidth: 3,
  });
  registerClickTarget(0, 0, WIDTH, HEIGHT, 'confirm');
}

function drawMainMenu(context, snapshot) {
  drawNativeBackground(context, 'grp/MainMenu/Menu_BG.dds', { animate: true, particles: true, particleAlpha: 0.7 });
  context.save();
  const leftShade = context.createLinearGradient(0, 0, 560, 0);
  leftShade.addColorStop(0, 'rgba(0, 2, 8, 0.72)');
  leftShade.addColorStop(0.62, 'rgba(0, 2, 8, 0.34)');
  leftShade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = leftShade;
  context.fillRect(0, 0, 590, HEIGHT);
  context.restore();
  drawNativeHeader(context, 'MAIN MENU', { y: 54, lineY: 64 });
  drawNativePressStart(context, 'PRESS START BUTTON', WIDTH / 2, 27, 'center');
  const displayRows = snapshot.mainRows.map((row) => ({ ...row, enabled: true }));
  drawNativeMenuList(context, displayRows, state.shell.mainCursor, {
    x: 82, y: 117, width: WIDTH, rowHeight: 26, fontSize: 22,
    barHeight: 17, barOffset: 17, cursorProperty: 'mainCursor',
    rowPositions: [117, 143, 169, 195, 221, 247, 299, 325],
  });
  const row = snapshot.mainRows[state.shell.mainCursor];
  drawNativeInfoPanel(context, row?.description ?? '');
}

function drawVersusMenu(context, snapshot) {
  drawNativeBackground(context, 'grp/MainMenu/Menu_BG.dds', { animate: true, particles: true, particleAlpha: 0.7, phase: 1.4 });
  context.save();
  const shade = context.createLinearGradient(0, 0, 600, 0);
  shade.addColorStop(0, 'rgba(0, 2, 8, 0.76)');
  shade.addColorStop(0.7, 'rgba(0, 2, 8, 0.34)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = shade;
  context.fillRect(0, 0, 620, HEIGHT);
  context.restore();
  drawNativeHeader(context, 'MAIN MENU', { y: 54, lineY: 64 });
  drawNativePressStart(context, 'PRESS START BUTTON', WIDTH / 2, 27, 'center');
  drawNativeMenuList(context, snapshot.versusRows, state.shell.versusCursor, {
    x: 74, y: 113, width: WIDTH, rowHeight: 26, fontSize: 22,
    barHeight: 17, barOffset: 17, cursorProperty: 'versusCursor',
    rowPositions: [113, 139, 165, 191, 243],
  });
  const row = snapshot.versusRows[state.shell.versusCursor];
  drawNativeInfoPanel(context, row?.description ?? '');
}

function drawStyleOverlay(context, entry, selection) {
  const style = STYLE_NAMES[selection.styleIndex] ?? STYLE_NAMES[0];
  context.save();
  const panelX = 118;
  const panelY = 148;
  const panelW = 430;
  const panelH = 258;
  const panelGradient = context.createLinearGradient(panelX, panelY, panelX + panelW, panelY + panelH);
  panelGradient.addColorStop(0, 'rgba(4, 6, 18, 0.92)');
  panelGradient.addColorStop(0.55, 'rgba(7, 10, 34, 0.88)');
  panelGradient.addColorStop(1, 'rgba(2, 4, 14, 0.92)');
  context.fillStyle = panelGradient;
  context.beginPath();
  context.moveTo(panelX + 26, panelY);
  context.lineTo(panelX + panelW, panelY);
  context.lineTo(panelX + panelW - 26, panelY + panelH);
  context.lineTo(panelX, panelY + panelH);
  context.closePath();
  context.fill();
  context.strokeStyle = '#dce4ff';
  context.lineWidth = 2;
  context.stroke();
  drawNativeItalicText(context, 'Style Select  ▲▼', panelX + 238, panelY + 34, {
    font: `800 27px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#416dff',
    stroke: '#ffffff',
    strokeWidth: 3,
    shadow: 'rgba(53, 101, 255, 0.9)',
    shadowBlur: 7,
  });
  for (let index = 0; index < STYLE_NAMES.length; index += 1) {
    const item = STYLE_NAMES[index];
    const selected = index === selection.styleIndex;
    const rowY = panelY + 82 + index * 43;
    context.fillStyle = selected ? 'rgba(31, 51, 159, 0.84)' : 'rgba(2, 4, 14, 0.65)';
    context.fillRect(panelX + 22, rowY - 25, panelW - 56, 35);
    context.strokeStyle = selected ? '#6b8bff' : 'rgba(130, 140, 180, 0.45)';
    context.lineWidth = 1;
    context.strokeRect(panelX + 22.5, rowY - 24.5, panelW - 57, 34);
    drawNativeItalicText(context, item.jp, panelX + 34, rowY - 1, {
      font: `800 20px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(0,0,0,0.8)',
      strokeWidth: 3,
    });
    drawNativeItalicText(context, item.en, panelX + 40, rowY + 14, {
      font: `700 13px ${FONT_FAMILY}`,
      fill: selected ? '#dce8ff' : '#afb8d7',
    });
  }
  context.fillStyle = 'rgba(0, 0, 0, 0.78)';
  context.fillRect(panelX + 34, panelY + 207, panelW - 80, 43);
  context.font = `500 14px ${FONT_FAMILY}`;
  const lines = wrapText(context, style.description, panelW - 94).slice(0, 2);
  lines.forEach((line, index) => {
    drawNativeItalicText(context, line, panelX + 44, panelY + 224 + index * 16, {
      font: `600 14px ${FONT_FAMILY}`,
      fill: '#eef2ff',
      stroke: 'rgba(0,0,0,0.8)',
      strokeWidth: 2,
    });
  });
  context.restore();
}

function drawColorOverlay(context, entry, selection) {
  const palette = entry?.paletteImage ? getImageForRecord(entry.paletteImage) : null;
  if (entry?.paletteImage && !palette) void ensureImageForRecord(entry.paletteImage);
  context.save();
  const panelX = 150;
  const panelY = 160;
  const panelW = 390;
  const panelH = 230;
  context.fillStyle = 'rgba(4, 5, 18, 0.90)';
  context.fillRect(panelX, panelY, panelW, panelH);
  context.strokeStyle = '#dce4ff';
  context.lineWidth = 2;
  context.strokeRect(panelX + 0.5, panelY + 0.5, panelW - 1, panelH - 1);
  drawNativeItalicText(context, 'Color Select', panelX + panelW / 2, panelY + 32, {
    font: `800 28px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#4c73ff',
    stroke: '#ffffff',
    strokeWidth: 3,
    shadow: 'rgba(53, 101, 255, 0.9)',
    shadowBlur: 7,
  });
  const number = String(selection.paletteIndex + 1).padStart(2, '0');
  context.fillStyle = '#272d69';
  context.fillRect(panelX + 34, panelY + 48, 176, 28);
  drawNativeItalicText(context, `Color ${number}`, panelX + 122, panelY + 70, {
    font: `800 21px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.75)',
    strokeWidth: 2,
  });
  if (palette) {
    const gridX = panelX + 26;
    const gridY = panelY + 88;
    const sw = 28;
    const sh = 11;
    const gap = 4;
    for (let index = 0; index < 64; index += 1) {
      const col = index % 8;
      const row = Math.floor(index / 8);
      const x = gridX + col * (sw + gap);
      const y = gridY + row * (sh + gap);
      const sourceCol = index % 8;
      const sourceRow = Math.floor(index / 8);
      context.drawImage(palette, sourceCol * 32 + 2, sourceRow * 12 + 1, 28, 10, x, y, sw, sh);
      if (index === selection.paletteIndex % 64) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 2;
        context.strokeRect(x - 1, y - 1, sw + 2, sh + 2);
      }
    }
  }
  drawNativeItalicText(context, 'RANDOM COLOR', panelX + panelW / 2, panelY + panelH - 17, {
    font: `800 17px ${FONT_FAMILY}`,
    align: 'center',
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.8)',
    strokeWidth: 2,
  });
  context.restore();
}

function drawCharacterSelect(context, snapshot) {
  drawCharacterSelectComposition(context, snapshot);
  const shell = state.shell;
  const charState = shell.charSelect;
  const active = charState.activePlayer;
  const selection = charState.selections[active];
  const entry = getNativeCselEntry(charState.cursor[active]);
  if (entry && state.frameTime < state.charPanelUntil) {
    if (state.charPanelMode === 'style') drawStyleOverlay(context, entry, selection);
    else if (state.charPanelMode === 'color') drawColorOverlay(context, entry, selection);
  }
}

function stageNameImage(stage, lang = 'en') {
  if (!stage) return null;
  const id = String(stage.id).padStart(2, '0');
  return getUiImage(`grp/BgSelect/stsel_${lang}/chr_stsel_${lang}${id}.dds`);
}

function stageViewImage(stage) {
  if (!stage) return null;
  return stage.viewImage ? getImageForRecord(stage.viewImage) : null;
}

function drawStageSelect(context, snapshot) {
  const shell = state.shell;
  const stages = shell.selectableStages;
  const cursor = shell.stageCursor;
  const selected = stages[cursor] ?? stages[0];
  drawCharacterSelectComposition(context, snapshot, { stageMode: true });
  context.fillStyle = 'rgba(0, 0, 0, 0.38)';
  context.fillRect(0, 0, WIDTH, HEIGHT);

  drawNativeItalicText(context, '1PLAYER SIDE', 18, 40, {
    font: `800 18px ${FONT_FAMILY}`, fill: '#4e72ff', stroke: '#eef4ff', strokeWidth: 3,
  });
  drawNativeItalicText(context, '2PLAYER SIDE', WIDTH - 18, 40, {
    font: `800 18px ${FONT_FAMILY}`, fill: '#4e72ff', stroke: '#eef4ff', strokeWidth: 3, align: 'right',
  });
  drawNativeItalicText(context, '—Character Select—', WIDTH / 2, 44, {
    font: `800 21px ${FONT_FAMILY}`, fill: '#ffd0a2', stroke: 'rgba(145, 34, 12, 0.9)', strokeWidth: 3, align: 'center',
  });
  context.fillStyle = 'rgba(235, 235, 246, 0.85)';
  context.fillRect(0, 53, 224, 2);
  context.fillRect(WIDTH - 224, 53, 224, 2);

  const p1Entry = shell.characterForSelection(shell.charSelect.selections[0]);
  const p2Entry = shell.characterForSelection(shell.charSelect.selections[1]);
  const p1Style = STYLE_NAMES[shell.charSelect.selections[0].styleIndex] ?? STYLE_NAMES[0];
  const p2Style = STYLE_NAMES[shell.charSelect.selections[1].styleIndex] ?? STYLE_NAMES[0];
  if (p1Entry) {
    drawNativeItalicText(context, p1Style.short, 18, 61, { font: `700 14px ${FONT_FAMILY}`, fill: '#b9c9ff', stroke: 'rgba(0,0,0,0.65)', strokeWidth: 2 });
    drawNativeItalicText(context, CHARACTER_JP_NAMES[p1Entry.slot] ?? p1Entry.displayName, 18, 78, { font: `800 18px ${FONT_FAMILY}`, fill: '#ffffff', stroke: 'rgba(0,0,0,0.75)', strokeWidth: 3 });
  }
  if (p2Entry) {
    drawNativeItalicText(context, p2Style.short, WIDTH - 18, 61, { font: `700 14px ${FONT_FAMILY}`, fill: '#b9c9ff', stroke: 'rgba(0,0,0,0.65)', strokeWidth: 2, align: 'right' });
    drawNativeItalicText(context, CHARACTER_JP_NAMES[p2Entry.slot] ?? p2Entry.displayName, WIDTH - 18, 78, { font: `800 18px ${FONT_FAMILY}`, fill: '#ffffff', stroke: 'rgba(0,0,0,0.75)', strokeWidth: 3, align: 'right' });
  }

  const visibleRows = 17;
  const scroll = Math.max(0, Math.min(cursor - Math.floor(visibleRows / 2), stages.length - visibleRows));
  const listY = 104;
  const rowHeight = 21;
  for (let view = 0; view < Math.min(visibleRows, stages.length - scroll); view += 1) {
    const index = scroll + view;
    const stage = stages[index];
    if (!stage) continue;
    const rowY = listY + view * rowHeight;
    const isSelected = index === cursor;
    if (isSelected) drawNativeSelectionBar(context, rowY - 17, 18, 0.94);
    const nameImage = stageNameImage(stage, 'en');
    if (nameImage) {
      context.save();
      context.globalAlpha = isSelected ? 1 : 0.84;
      context.drawImage(nameImage, 42, rowY - 16, 168, 19);
      context.restore();
    } else {
      drawNativeItalicText(context, stage.dataFile.toUpperCase(), 42, rowY, {
        font: `700 15px ${FONT_FAMILY}`,
        fill: isSelected ? '#ffffff' : '#d7d8e5',
        stroke: 'rgba(0,0,0,0.8)',
        strokeWidth: 2,
      });
    }
    registerClickTarget(0, rowY - 17, WIDTH, rowHeight, { type: 'stage', index });
  }

  if (selected) {
    const view = stageViewImage(selected);
    if (view) {
      context.fillStyle = 'rgba(0, 0, 0, 0.68)';
      context.fillRect(476, 334, 264, 106);
      const seconds = state.frameTime / 1000;
      context.save();
      context.beginPath();
      context.rect(480, 338, 256, 98);
      context.clip();
      const zoom = 1.07 + 0.035 * Math.sin(seconds * 0.7);
      const panX = Math.sin(seconds * 0.42) * 7;
      const panY = Math.cos(seconds * 0.36) * 3;
      const drawWidth = 256 * zoom;
      const drawHeight = 98 * zoom;
      context.drawImage(view, 480 + (256 - drawWidth) / 2 + panX, 338 + (98 - drawHeight) / 2 + panY, drawWidth, drawHeight);
      const glintX = 480 + ((state.frameTime * 0.055) % 340) - 40;
      const glint = context.createLinearGradient(glintX - 30, 0, glintX + 30, 0);
      glint.addColorStop(0, 'rgba(255,255,255,0)');
      glint.addColorStop(0.5, 'rgba(255,255,255,0.18)');
      glint.addColorStop(1, 'rgba(255,255,255,0)');
      context.fillStyle = glint;
      context.fillRect(glintX - 30, 338, 60, 98);
      context.restore();
      context.strokeStyle = 'rgba(238, 238, 250, 0.78)';
      context.lineWidth = 1;
      context.strokeRect(476.5, 334.5, 263, 105);
    }
    const jpName = stageNameImage(selected, 'jp');
    if (jpName) context.drawImage(jpName, 654, 303, 132, 24);
  }

  const leftArt = p1Entry?.cselImage ? getImageForRecord(p1Entry.cselImage) : null;
  const rightArt = p2Entry?.cselImage ? getImageForRecord(p2Entry.cselImage) : null;
  if (leftArt) {
    context.save();
    context.globalAlpha = 0.42;
    context.drawImage(leftArt, -42, 236, 330, 330);
    context.restore();
  }
  if (rightArt && p2Entry?.slot !== p1Entry?.slot) {
    context.save();
    context.globalAlpha = 0.38;
    context.drawImage(rightArt, 512, 234, 330, 330);
    context.restore();
  }
  if (p1Entry) {
    drawNativeItalicText(context, CHARACTER_JP_NAMES[p1Entry.slot] ?? p1Entry.displayName, 38, 548, {
      font: `800 24px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(43, 39, 142, 0.95)',
      strokeWidth: 4,
    });
    drawNativeItalicText(context, p1Entry.displayName.toUpperCase(), 38, 574, {
      font: `800 16px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(43, 39, 142, 0.95)',
      strokeWidth: 3,
    });
  }
  if (p2Entry) {
    drawNativeItalicText(context, CHARACTER_JP_NAMES[p2Entry.slot] ?? p2Entry.displayName, WIDTH - 38, 548, {
      font: `800 24px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(43, 39, 142, 0.95)',
      strokeWidth: 4,
      align: 'right',
    });
    drawNativeItalicText(context, p2Entry.displayName.toUpperCase(), WIDTH - 38, 574, {
      font: `800 16px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(43, 39, 142, 0.95)',
      strokeWidth: 3,
      align: 'right',
    });
  }
}

function drawOptions(context, snapshot) {
  drawNativeBackground(context, 'grp/option/opt_BG.dds', { dim: 0.3, animate: true, particles: true, particleAlpha: 0.35 });
  drawNativeHeader(context, 'OPTIONS', { y: 53, lineY: 64 });
  const rows = snapshot.optionRows;
  const cursor = state.shell.optionsCursor;
  const rowCount = Math.max(1, rows.length);
  const top = 87;
  const bottom = 468;
  const rowHeight = (bottom - top) / Math.max(1, rowCount - 1);
  drawNativeMenuList(context, rows, cursor, {
    x: 122,
    y: top,
    width: WIDTH,
    rowHeight,
    fontSize: rowCount > 19 ? 15.5 : 16,
    barHeight: 15,
    barOffset: 14,
    bracketValues: true,
    valueCenter: 514,
    cursorProperty: 'optionsCursor',
    rowPositions: [81, 101, 121, 141, 161, 186, 206, 230, 250, 270, 290, 310, 334, 354, 378, 398, 420, 435, 450, 465],
  });
  const frame = Math.floor(state.frameTime / 110) % 12;
  const renPath = `grp/option/op_c/ren_option${String(frame).padStart(2, '0')}.bmp`;
  const renImage = getUiImage(renPath);
  if (renImage) {
    const keyed = getChromaKeyedImage(renPath, renImage);
    context.drawImage(keyed, 548, 166, 320, 386);
  } else {
    void ensureUiImage(renPath);
  }
  const row = rows[cursor];
  drawNativeInfoPanel(context, row ? optionDescriptionForRow(row) : '');
}

function keyCodeName(value) {
  if (!value) return '---';
  const names = {
    8: 'BACK', 9: 'TAB', 13: 'ENTER', 16: 'SHIFT', 17: 'CTRL', 18: 'ALT', 27: 'ESC', 32: 'SPACE',
    37: 'LEFT', 38: 'UP', 39: 'RIGHT', 40: 'DOWN', 45: 'INS', 46: 'DEL', 186: ';', 187: '=', 188: ',',
    189: '-', 190: '.', 191: '/', 192: '`', 219: '[', 220: '\\', 221: ']', 222: "'",
  };
  if (names[value]) return names[value];
  if ((value >= 48 && value <= 57) || (value >= 65 && value <= 90)) return String.fromCharCode(value);
  if (value >= 96 && value <= 105) return `NUM${value - 96}`;
  if (value >= 112 && value <= 123) return `F${value - 111}`;
  return String(value).padStart(3, '0');
}

const KEY_CONFIG_ACTION_LABELS = [
  'UP', 'DOWN', 'LEFT', 'RIGHT', 'A / WEAK', 'B / MEDIUM', 'C / STRONG', 'D / SHIELD', 'QUICK ACTION', 'START',
  'FUNCTION 1', 'FUNCTION 2',
];

const DEFAULT_KEY_LABELS = [
  ['W', 'S', 'A', 'D', 'C', 'V', 'B', 'F', 'E', 'Q', 'F1', 'F2'],
  ['I', 'K', 'J', 'L', '←', '↓', '→', '↑', 'O', 'U', 'F1', 'F2'],
];

function keyConfigDisplayName(playerIndex, valueIndex, storedValue) {
  if (storedValue > 0) return keyCodeName(storedValue);
  const defaults = DEFAULT_KEY_LABELS[playerIndex];
  if (defaults && valueIndex < defaults.length) return defaults[valueIndex];
  return '---';
}

function drawKeyConfig(context, snapshot) {
  drawNativeBackground(context, 'grp/option/opt_BG.dds', { dim: 0.4 });
  drawNativeHeader(context, 'KEY CONFIG', { y: 53, lineY: 64 });
  const cursor = state.shell.keyConfigCursor;
  const keyConfig = state.shell.keyConfig;
  for (let player = 0; player < 4; player += 1) {
    const tabX = 62 + player * 166;
    const selected = player === cursor.player;
    context.fillStyle = selected ? 'rgba(152, 28, 38, 0.86)' : 'rgba(4, 6, 14, 0.76)';
    context.fillRect(tabX, 74, 150, 28);
    context.strokeStyle = selected ? '#ffffff' : 'rgba(132, 145, 185, 0.6)';
    context.lineWidth = 1;
    context.strokeRect(tabX + 0.5, 74.5, 149, 27);
    drawNativeItalicText(context, `PLAYER ${player + 1}`, tabX + 75, 95, {
      font: `800 17px ${FONT_FAMILY}`,
      align: 'center',
      fill: '#ffffff',
      stroke: 'rgba(0,0,0,0.7)',
      strokeWidth: 2,
    });
  }
  const playerData = keyConfig.players[cursor.player];
  context.fillStyle = 'rgba(3, 5, 12, 0.76)';
  context.fillRect(56, 112, 688, 350);
  context.strokeStyle = 'rgba(202, 209, 235, 0.75)';
  context.lineWidth = 1;
  context.strokeRect(56.5, 112.5, 687, 349);
  for (let valueIndex = 0; valueIndex < 24; valueIndex += 1) {
    const column = valueIndex < 12 ? 0 : 1;
    const row = valueIndex % 12;
    const x = 84 + column * 332;
    const y = 139 + row * 26;
    const selected = valueIndex === cursor.value;
    if (selected) drawNativeSelectionBar(context, y - 18, 23, 0.78);
    const actionLabel = KEY_CONFIG_ACTION_LABELS[valueIndex] ?? `EXTRA ${String(valueIndex - 9).padStart(2, '0')}`;
    drawNativeItalicText(context, actionLabel, x, y, {
      font: `700 17px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(0,0,0,0.8)',
      strokeWidth: 2,
    });
    drawNativeItalicText(context, keyConfigDisplayName(cursor.player, valueIndex, playerData?.values?.[valueIndex] ?? 0), x + 268, y, {
      font: `800 17px ${FONT_FAMILY}`,
      fill: selected ? '#ffe27b' : '#dfe6ff',
      stroke: 'rgba(0,0,0,0.8)',
      strokeWidth: 2,
    });
    registerClickTarget(x - 8, y - 20, 292, 25, { type: 'keyConfig', player: cursor.player, value: valueIndex });
  }
  drawNativeInfoPanel(context, 'Arrow keys select a binding. Press a key to assign it directly, or use Left/Right to cycle key codes. Tab switches player; Escape returns.', {
    topLine: 486, bottomLine: 566,
  });
}

function drawOverlayInfoStrip(context, description, topLine = 486, labelY = 480, descY = 523, bottomLine = 566) {
  context.save();
  const shade = context.createLinearGradient(0, topLine - 30, 0, bottomLine + 12);
  shade.addColorStop(0, 'rgba(0,0,0,0.12)');
  shade.addColorStop(0.35, 'rgba(0,0,0,0.56)');
  shade.addColorStop(1, 'rgba(0,0,0,0.34)');
  context.fillStyle = shade;
  context.fillRect(0, topLine - 30, WIDTH, bottomLine - topLine + 42);
  context.fillStyle = 'rgba(235, 235, 245, 0.9)';
  context.fillRect(0, topLine, WIDTH, 2);
  context.fillRect(0, topLine + 30, WIDTH, 1);
  context.fillRect(0, bottomLine, WIDTH, 2);
  drawNativeItalicText(context, 'Information', 48, labelY, {
    font: `italic 600 19px ${SERIF_FAMILY}`, fill: '#ffffff', skew: -0.08,
  });
  drawNativeMonoText(context, cleanGameText(description), 62, descY, {
    font: `500 18px ${MONO_FAMILY}`, fill: '#ffffff',
  });
  context.restore();
}

function drawTrainingMenu(context, snapshot) {
  if (state.shell?.battle) drawBattle(context, snapshot);
  context.fillStyle = 'rgba(0, 0, 0, 0.55)';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  drawNativeItalicText(context, 'TRAINING MENU', 50, 34, {
    font: `800 17px ${FONT_FAMILY}`, fill: '#ffffff', stroke: 'rgba(0,0,0,0.8)', strokeWidth: 2,
  });
  context.fillStyle = 'rgba(230, 232, 246, 0.77)';
  context.fillRect(0, 43, WIDTH, 2);
  const rows = snapshot.trainingRows;
  const cursor = state.shell.trainingCursor;
  const visibleRows = 18;
  drawNativeMenuList(context, rows, cursor, {
    x: 158,
    y: 76,
    width: WIDTH,
    rowHeight: 21.5,
    fontSize: 16,
    visibleRows,
    barHeight: 17,
    barOffset: 16,
    valueX: 508,
    valueAlign: 'left',
    cursorProperty: 'trainingCursor',
  });
  const row = rows[cursor];
  drawOverlayInfoStrip(context, row?.description ?? '', 476, 471, 514, 554);
}

function drawPause(context, snapshot) {
  if (state.shell?.battle) drawBattle(context, snapshot);
  context.fillStyle = 'rgba(0, 0, 0, 0.58)';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  drawNativeItalicText(context, '1P PAUSE MENU', 50, 196, {
    font: `800 19px ${FONT_FAMILY}`, fill: '#ffffff', stroke: 'rgba(0,0,0,0.85)', strokeWidth: 2,
  });
  context.fillStyle = 'rgba(232, 234, 247, 0.8)';
  context.fillRect(0, 202, WIDTH, 2);
  const rows = state.shell.pause.rows;
  drawNativeMenuList(context, rows, state.shell.pause.cursor, {
    x: 0,
    y: 218,
    width: WIDTH,
    rowHeight: 22,
    fontSize: 21,
    visibleRows: 4,
    barHeight: 18,
    barOffset: 16,
    centered: true,
    cursorProperty: 'pause.cursor',
  });
  drawOverlayInfoStrip(context, rows[state.shell.pause.cursor]?.description ?? '', 310, 331, 373, 431);
}

function drawCommandText(context, text, rightX, baseline, options = {}) {
  const tokens = Array.from(String(text ?? '')).filter((character) => character !== ' ');
  const arrowMap = {
    '1': '↙', '2': '↓', '3': '↘', '4': '←', '5': '•', '6': '→', '7': '↖', '8': '↑', '9': '↗',
  };
  const buttonColors = { A: '#f060bf', B: '#f2d14a', C: '#53b5f5', D: '#e27759' };
  let x = rightX;
  const items = [];
  for (const token of tokens) {
    if (arrowMap[token]) {
      items.push({ type: 'arrow', text: arrowMap[token], width: 27 });
    } else if (token === 'o' || token === 'O') {
      items.push({ type: 'or', text: 'or', width: 25 });
    } else if (buttonColors[token]) {
      items.push({ type: 'button', text: token, width: 31 });
    } else if (token === '+') {
      items.push({ type: 'plus', text: '+', width: 18 });
    } else if (token === '#') {
      items.push({ type: 'label', text: 'AIR', width: 28 });
    }
  }
  let drawX = x;
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    drawX -= item.width;
    if (item.type === 'arrow') {
      drawNativeItalicText(context, item.text, drawX + item.width / 2, baseline, {
        font: `800 25px ${FONT_FAMILY}`,
        align: 'center',
        fill: '#ffffff',
        stroke: 'rgba(13, 30, 90, 0.95)',
        strokeWidth: 4,
        skew: 0,
      });
    } else if (item.type === 'button') {
      const cx = drawX + item.width / 2;
      const cy = baseline - 8;
      context.save();
      context.beginPath();
      context.arc(cx, cy, 11.5, 0, Math.PI * 2);
      context.fillStyle = 'rgba(8, 16, 44, 0.95)';
      context.fill();
      context.strokeStyle = buttonColors[item.text];
      context.lineWidth = 2.5;
      context.stroke();
      drawNativeItalicText(context, item.text, cx, cy + 6, {
        font: `800 17px ${FONT_FAMILY}`,
        align: 'center',
        fill: '#ffffff',
        stroke: 'rgba(0,0,0,0.75)',
        strokeWidth: 2,
        skew: 0,
      });
      context.restore();
    } else if (item.type === 'or') {
      drawNativeItalicText(context, 'or', drawX + item.width / 2, baseline - 1, {
        font: `700 16px ${FONT_FAMILY}`,
        align: 'center',
        fill: '#d7e2ff',
        stroke: 'rgba(0,0,0,0.75)',
        strokeWidth: 2,
        skew: 0,
      });
    } else {
      drawNativeItalicText(context, item.text, drawX + item.width / 2, baseline - 1, {
        font: `800 15px ${FONT_FAMILY}`,
        align: 'center',
        fill: '#ffffff',
        stroke: 'rgba(0,0,0,0.75)',
        strokeWidth: 2,
        skew: 0,
      });
    }
  }
  return drawX;
}

function drawCommandList(context, snapshot) {
  if (state.shell?.battle) drawBattle(context, snapshot);
  context.fillStyle = 'rgba(0, 0, 0, 0.52)';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  drawNativePressStart(context, 'PRESS START BUTTON', WIDTH - 18, 26, 'right');
  const battle = state.shell?.battle;
  const entry = battle?.p1.character ?? null;
  const cursor = state.shell.pause.commandCursor;
  const list = state.shell.pause.commandList;
  drawNativeItalicText(context, '◀  1 Player  ▶', 18, 94, {
    font: `800 20px ${FONT_FAMILY}`, fill: '#ffffff', stroke: 'rgba(0,0,0,0.8)', strokeWidth: 3,
  });
  drawNativeItalicText(context, CHARACTER_JP_NAMES[entry?.slot] ?? entry?.displayName ?? 'COMMAND', WIDTH - 22, 87, {
    font: `800 28px ${FONT_FAMILY}`, fill: '#ffffff', stroke: 'rgba(0,0,0,0.8)', strokeWidth: 4, align: 'right',
  });
  drawNativeItalicText(context, STYLE_NAMES[battle?.p1.selection.styleIndex ?? 0].short, WIDTH - 22, 108, {
    font: `800 17px ${FONT_FAMILY}`, fill: '#f0f1ff', stroke: 'rgba(0,0,0,0.8)', strokeWidth: 3, align: 'right',
  });
  const visible = 7;
  const scroll = Math.max(0, Math.min(cursor - Math.floor(visible / 2), list.length - visible));
  for (let rowIndex = 0; rowIndex < Math.min(visible, Math.max(0, list.length - scroll)); rowIndex += 1) {
    const index = scroll + rowIndex;
    const row = list[index];
    const y = 140 + rowIndex * 46;
    const selected = index === cursor;
    const gradient = context.createLinearGradient(30, y, WIDTH - 30, y);
    gradient.addColorStop(0, selected ? 'rgba(15, 28, 92, 0.95)' : 'rgba(13, 23, 72, 0.88)');
    gradient.addColorStop(1, selected ? 'rgba(36, 72, 178, 0.95)' : 'rgba(24, 49, 132, 0.88)');
    context.fillStyle = gradient;
    context.fillRect(30, y, WIDTH - 60, 41);
    context.strokeStyle = selected ? '#a8c8ff' : '#5581dc';
    context.lineWidth = selected ? 2 : 1.5;
    context.strokeRect(30.5, y + 0.5, WIDTH - 61, 40);
    drawNativeItalicText(context, row.name, 46, y + 27, {
      font: `700 18px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(0,0,0,0.8)',
      strokeWidth: 2,
      skew: -0.08,
    });
    const isEx = row.type === 1 || /ex/i.test(row.cmdSub ?? '');
    if (isEx) {
      drawNativeItalicText(context, 'EX-Edge', WIDTH - 46, y + 27, {
        font: `800 17px ${FONT_FAMILY}`,
        align: 'right',
        fill: '#73a3ee',
        stroke: 'rgba(6, 18, 55, 0.9)',
        strokeWidth: 2,
      });
    } else {
      const commandStart = 408;
      if (row.cmdSub && !/ex/i.test(row.cmdSub)) {
        drawNativeItalicText(context, cleanGameText(row.cmdSub), commandStart - 12, y + 27, {
          font: `700 14px ${FONT_FAMILY}`,
          align: 'right',
          fill: '#ffffff',
          stroke: 'rgba(0,0,0,0.8)',
          strokeWidth: 2,
        });
      }
      drawCommandText(context, row.cmd, WIDTH - 42, y + 30, {});
    }
  }
  context.fillStyle = 'rgba(235, 235, 246, 0.88)';
  context.fillRect(WIDTH - 18, 140, 4, 317);
  const thumbHeight = list.length > visible ? Math.max(28, (visible / list.length) * 317) : 317;
  const thumbY = 140 + (list.length > visible ? (cursor / Math.max(1, list.length - 1)) * (317 - thumbHeight) : 0);
  context.fillStyle = '#d9ddf0';
  context.fillRect(WIDTH - 18, thumbY, 4, thumbHeight);
}

function getRankingRowsForDisplay() {
  const stored = state.shell?.recordsStore?.listRankings?.() ?? [];
  if (stored.length) return stored;
  return SAMPLE_RANKINGS;
}

function drawRanking(context, snapshot) {
  const rankings = getRankingRowsForDisplay();
  drawNativeBackground(context, 'grp/c_sel_AA/csel_bg00.png', { fill: '#170012', dim: 0.56, animate: true, phase: 2.1 });
  const circle = getUiImage('grp/ranking_AA/rank_circle01.dds');
  if (circle) {
    context.save();
    context.globalAlpha = 0.82;
    context.drawImage(circle, -52, 48, 278, 506);
    context.restore();
  }
  const cursor = Math.max(0, Math.min(rankings.length - 1, state.shell.rankingCursor));
  const top = rankings[cursor] ?? rankings[0];
  const charSlot = top?.characterSlot ?? 0;
  const charArt = getUiImage(`grp/ranking_AA/rank_chara/rank_ch00${String(charSlot).padStart(2, '0')}.png`)
    ?? getUiImage('grp/ranking_AA/rank_chara/rank_ch0000.png');
  if (charArt) {
    context.save();
    context.globalAlpha = 0.96;
    context.drawImage(charArt, 402, -12, 430, 430);
    context.restore();
  }
  drawNativePressStart(context, 'PRESS START BUTTON', 404, 27, 'center');
  drawNativeItalicText(context, 'RANKING RECORDS', 26, 59, {
    font: `700 36px ${FONT_FAMILY}`,
    fill: '#f8f7ff',
    stroke: 'rgba(0,0,0,0.9)',
    strokeWidth: 5,
    shadow: 'rgba(255,255,255,0.5)',
    shadowBlur: 5,
  });
  context.fillStyle = 'rgba(240, 240, 250, 0.9)';
  context.fillRect(0, 72, WIDTH, 2);

  const lineImage = getUiImage('grp/ranking_AA/rank_line00.dds');
  const drawRankBar = (y, width = WIDTH) => {
    if (lineImage) context.drawImage(lineImage, 0, y, width, 10);
    else {
      const grad = context.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, '#0a7ee6');
      grad.addColorStop(1, 'rgba(18, 14, 178, 0)');
      context.fillStyle = grad;
      context.fillRect(0, y, width, 10);
    }
  };

  const visible = 6;
  const scroll = Math.max(0, Math.min(cursor - 2, rankings.length - visible));
  const rows = rankings.slice(scroll, scroll + visible);
  rows.forEach((record, rowIndex) => {
    const actualIndex = scroll + rowIndex;
    const isFirst = actualIndex === 0;
    if (isFirst) {
      const y = 229;
      drawOutlinedText(context, '1ST', 24, y, {
        font: `italic 700 52px ${SERIF_FAMILY}`,
        fill: '#ffffff',
        stroke: 'rgba(0,0,0,0.95)',
        strokeWidth: 5,
      });
      drawNativeItalicText(context, formatHudScore(record.score), 112, y, {
        font: `800 50px ${FONT_FAMILY}`,
        fill: '#ffffff',
        stroke: 'rgba(0,0,0,0.95)',
        strokeWidth: 5,
      });
      drawNativeItalicText(context, 'MBA', 428, y, {
        font: `800 27px ${FONT_FAMILY}`,
        fill: '#ffffff',
        stroke: 'rgba(0,0,0,0.95)',
        strokeWidth: 4,
      });
      drawRankBar(277, WIDTH);
      drawNativeItalicText(context, record.characterName, 28, 206, {
        font: `700 20px ${FONT_FAMILY}`,
        fill: '#ffffff',
        stroke: 'rgba(0,0,0,0.9)',
        strokeWidth: 4,
      });
      drawNativeItalicText(context, 'Color 01', WIDTH - 122, 276, {
        font: `700 15px ${FONT_FAMILY}`,
        fill: '#f4f4ff',
        stroke: 'rgba(0,0,0,0.9)',
        strokeWidth: 2,
        align: 'right',
      });
      drawNativeItalicText(context, 'Crescent-MoonStyle', WIDTH - 26, 276, {
        font: `700 15px ${FONT_FAMILY}`,
        fill: '#ffffff',
        stroke: 'rgba(0,0,0,0.9)',
        strokeWidth: 2,
        align: 'right',
      });
      return;
    }
    const y = 300 + (rowIndex - 1) * 50;
    const ordinals = ['2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
    drawOutlinedText(context, ordinals[Math.min(ordinals.length - 1, actualIndex - 1)], 92, y, {
      font: `italic 700 29px ${SERIF_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(0,0,0,0.95)',
      strokeWidth: 4,
    });
    drawNativeItalicText(context, formatHudScore(record.score), 144, y, {
      font: `800 25px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(0,0,0,0.95)',
      strokeWidth: 4,
    });
    drawNativeItalicText(context, 'MBA', 326, y, {
      font: `800 20px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(0,0,0,0.95)',
      strokeWidth: 3,
    });
    drawNativeItalicText(context, record.characterName, 464, y - 2, {
      font: `700 16px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(0,0,0,0.9)',
      strokeWidth: 3,
    });
    drawNativeItalicText(context, 'Color 01', 492, y + 15, {
      font: `700 13px ${FONT_FAMILY}`,
      fill: '#c8c9dd',
      stroke: 'rgba(0,0,0,0.9)',
      strokeWidth: 2,
    });
    drawNativeItalicText(context, 'Full-MoonStyle', 664, y + 13, {
      font: `700 13px ${FONT_FAMILY}`,
      fill: '#4568ff',
      stroke: 'rgba(0,0,0,0.9)',
      strokeWidth: 2,
    });
    drawRankBar(y + 18, WIDTH - 180);
  });
}

function drawReplaySelect(context, snapshot) {
  drawNativeBackground(context, 'grp/replay/rep_BG.dds', { fill: '#000000', dim: 0.28, animate: true });
  drawNativeHeader(context, 'REPLAY FILE SELECT', { y: 54, lineY: 64 });
  drawNativeMenuList(context, snapshot.replayRows, state.shell.replayCursor, {
    x: 76, y: 118, width: WIDTH, rowHeight: 29, fontSize: 20, visibleRows: 10,
    barHeight: 18, barOffset: 16, cursorProperty: 'replayCursor',
  });
  const row = snapshot.replayRows[state.shell.replayCursor];
  drawNativeInfoPanel(context, row?.description ?? '');
}

function drawResult(context, snapshot) {
  if (state.shell?.battle) drawBattle(context, snapshot);
  const result = state.shell.result;
  context.fillStyle = 'rgba(0, 0, 0, 0.35)';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  if (!result) return;
  const winner = result.matchWinner === 1 ? result.p2 : result.matchWinner === 0 ? result.p1 : null;
  const loser = result.matchWinner === 1 ? result.p1 : result.matchWinner === 0 ? result.p2 : null;
  const circle = getUiImage('grp/ranking_AA/rank_circle00.dds');
  if (circle) {
    context.save();
    context.globalAlpha = 0.42;
    context.translate(586, 506);
    context.rotate(state.frameTime / 5000);
    context.drawImage(circle, -220, -220, 440, 440);
    context.restore();
    context.save();
    context.globalAlpha = 0.28;
    context.drawImage(circle, -75, -48, 250, 250);
    context.restore();
  }
  const title = result.matchDraw ? 'Draw Game' : winner === result.p1 ? 'You Win' : 'You Lose';
  drawOutlinedText(context, result.matchDraw ? 'Draw Game' : title, 42, 112, {
    font: `italic 700 48px ${SERIF_FAMILY}`,
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.94)',
    strokeWidth: 6,
  });
  context.fillStyle = '#ffffff';
  context.fillRect(0, 139, 404, 2);
  drawNativeItalicText(context, 'Winner', 58, 173, {
    font: `800 24px ${FONT_FAMILY}`,
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.95)',
    strokeWidth: 4,
  });
  drawNativeItalicText(context, winner?.character.displayName.toUpperCase() ?? 'DRAW', 74, 203, {
    font: `800 28px ${FONT_FAMILY}`,
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.95)',
    strokeWidth: 5,
  });
  drawNativePressStart(context, 'PLEASE WAIT', WIDTH - 54, 27, 'right');
  const quote = result.winQuote?.text ?? (result.matchDraw ? 'The battle ended in a draw.' : 'Match complete.');
  context.font = `500 11px ${SERIF_FAMILY}`;
  const quoteLines = wrapText(context, quote, 280).slice(0, 5);
  quoteLines.forEach((line, index) => {
    drawOutlinedText(context, line, 492, 46 + index * 14, {
      font: `500 11px ${SERIF_FAMILY}`,
      fill: '#f1f1f5',
      stroke: 'rgba(0,0,0,0.9)',
      strokeWidth: 2,
    });
  });
  if (winner) {
    drawNativeItalicText(context, `${winner.selection.paletteIndex + 1}`, WIDTH - 112, 101, {
      font: `700 16px ${FONT_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(0,0,0,0.9)',
      strokeWidth: 2,
    });
    drawNativeItalicText(context, STYLE_NAMES[winner.selection.styleIndex].short, WIDTH - 108, 119, {
      font: `700 15px ${FONT_FAMILY}`,
      fill: '#4a76ff',
      stroke: 'rgba(0,0,0,0.9)',
      strokeWidth: 2,
    });
  }
  context.fillStyle = 'rgba(0, 0, 0, 0.62)';
  context.fillRect(0, 548, WIDTH, 52);
  context.fillStyle = 'rgba(236, 237, 248, 0.84)';
  context.fillRect(0, 548, WIDTH, 1);
  const rows = snapshot.resultRows;
  const rowWidth = Math.floor((WIDTH - 40) / Math.max(1, rows.length));
  rows.forEach((row, index) => {
    const x = 20 + index * rowWidth;
    const selected = index === result.cursor;
    if (selected) drawNativeSelectionBar(context, 555, 17, 0.88);
    drawNativeItalicText(context, row.label, x + (rowWidth - 8) / 2, 580, {
      font: `800 ${rows.length > 4 ? 15 : 18}px ${FONT_FAMILY}`,
      align: 'center',
      fill: row.enabled ? '#ffffff' : '#858697',
      stroke: 'rgba(0,0,0,0.85)',
      strokeWidth: 3,
    });
    registerClickTarget(x, 550, rowWidth - 8, 42, { type: 'result', index });
  });
  if (snapshot.message) {
    drawNativeMonoText(context, snapshot.message, 26, 579, {
      font: `600 14px ${MONO_FAMILY}`, fill: '#ffe37b', stroke: 'rgba(0,0,0,0.85)',
    });
  }
}

function drawStory(context, snapshot) {
  const shell = state.shell;
  const story = snapshot.story;
  if (!story || !shell.storyPlayer) {
    drawNativeBackground(context, 'grp/MainMenu/Menu_BG.dds', { dim: 0.4 });
    return;
  }
  const storyState = story.state;
  const stage = storyState.backgroundId !== null && storyState.backgroundId !== undefined
    ? state.stageById.get(storyState.backgroundId) ?? findStageEntry(state.stages, storyState.backgroundId)
    : null;
  if (stage) drawStageBackground(context, stage);
  else drawNativeBackground(context, 'grp/option/opt_BG.dds');

  context.save();
  if (storyState.shake.active && storyState.shake.remaining > 0) {
    const strength = storyState.shake.intensity * 0.5;
    context.translate(Math.sin(storyState.tick * 1.7) * strength, Math.cos(storyState.tick * 2.3) * strength);
  }
  const windowVisible = storyState.window.visible || storyState.dialogue !== null;
  if (windowVisible && storyState.dialogue) {
    const alpha = clamp(storyState.window.alpha || 1, 0, 1);
    const boxGradient = context.createLinearGradient(0, 0, 0, 210);
    boxGradient.addColorStop(0, `rgba(7, 20, 50, ${0.88 * alpha})`);
    boxGradient.addColorStop(0.55, `rgba(5, 17, 44, ${0.72 * alpha})`);
    boxGradient.addColorStop(1, `rgba(4, 13, 35, ${0.34 * alpha})`);
    context.fillStyle = boxGradient;
    context.fillRect(0, 0, WIDTH, 210);
    context.fillStyle = `rgba(238, 242, 255, ${0.94 * alpha})`;
    context.fillRect(0, 30, WIDTH, 2);
    context.fillRect(0, 209, WIDTH, 2);
    context.strokeStyle = `rgba(238, 242, 255, ${0.9 * alpha})`;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(80, 210);
    context.lineTo(80, 276);
    context.lineTo(114, 210);
    context.stroke();
    context.save();
    context.font = `500 20px ${MONO_FAMILY}`;
    const lines = wrapText(context, storyState.dialogue.text, WIDTH - 54).slice(0, 5);
    lines.forEach((line, index) => {
      drawNativeMonoText(context, line, 18, 83 + index * 31, {
        font: `500 20px ${MONO_FAMILY}`,
        fill: '#ffffff',
        stroke: 'rgba(0, 0, 0, 0.85)',
        strokeWidth: 3,
        alpha,
      });
    });
    context.restore();
  }

  const speakerSlot = storyState.dialogue?.slot ?? -1;
  const faces = Object.values(storyState.faces).sort((left, right) => {
    if (left.slot === speakerSlot) return 1;
    if (right.slot === speakerSlot) return -1;
    return left.slot - right.slot;
  });
  for (const face of faces) {
    if (!face.visible) continue;
    const ref = state.storyAssets.faces.get(`${face.characterNo}:${face.expression}`);
    const image = ref?.record ? getImageForRecord(ref.record) : null;
    if (!image) {
      if (ref?.record) void ensureImageForRecord(ref.record);
      continue;
    }
    context.save();
    context.globalAlpha = face.slot === speakerSlot || speakerSlot < 0 ? 0.98 : 0.55;
    context.drawImage(image, face.x * SCENE_SCALE, face.y * SCENE_SCALE, image.width * SCENE_SCALE, image.height * SCENE_SCALE);
    context.restore();
  }
  if (windowVisible && storyState.dialogue) {
    const speakerFace = storyState.faces[storyState.dialogue.slot];
    const speakerNo = speakerFace?.characterNo;
    const nameRef = speakerNo !== undefined ? state.storyAssets.names.get(speakerNo) : null;
    const nameImage = nameRef?.record ? getImageForRecord(nameRef.record) : null;
    if (nameImage) {
      context.drawImage(nameImage, 164, 552, nameImage.width * 1.1, nameImage.height * 1.1);
    } else {
      drawNativeItalicText(context, speakerFace ? (CHARACTER_JP_NAMES[speakerNo] ?? `CHARACTER ${speakerNo}`) : 'NARRATION', 168, 570, {
        font: `800 24px ${FONT_FAMILY}`,
        fill: '#ffffff',
        stroke: 'rgba(0,0,0,0.88)',
        strokeWidth: 4,
      });
    }
  }
  drawNativePressStart(context, 'PRESS START BUTTON', WIDTH - 36, 27, 'right');
  context.restore();

  if (storyState.blackout) {
    context.fillStyle = 'rgba(0,0,0,0.94)';
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }
  if (storyState.fade.alpha > 0) {
    context.fillStyle = storyState.fade.color === 'white'
      ? `rgba(255,255,255,${storyState.fade.alpha})`
      : `rgba(0,0,0,${storyState.fade.alpha})`;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }
}

function drawCredits(context, snapshot) {
  drawNativeBackground(context, 'grp/ending/ed_staff00.png', { fill: '#03040a' });
  context.fillStyle = 'rgba(0,0,0,0.65)';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const staffRoll = state.shell.credits?.staffRoll ?? null;
  const entries = staffRoll?.entries?.length ? staffRoll.entries : [
    { comment: 'MELTY BLOOD ACTRESS AGAIN CURRENT CODE', tPage: 0, texV: 0, texH: 32, nextYPos: 0 },
    { comment: 'RECONSTRUCTION STAFF', tPage: 0, texV: 0, texH: 32, nextYPos: 0 },
    { comment: 'THANK YOU FOR PLAYING', tPage: 0, texV: 0, texH: 32, nextYPos: 0 },
  ];
  const tick = state.shell.credits?.tick ?? 0;
  const speed = (staffRoll?.speed ?? 75) / 60;
  const scroll = tick * Math.max(0.6, speed * 0.4);
  entries.forEach((entry, index) => {
    const y = HEIGHT - 18 + index * 34 - scroll;
    if (y < 98 || y > HEIGHT - 20) return;
    const alpha = clamp((y - 98) / 70, 0, 1) * clamp((HEIGHT - 20 - y) / 70, 0, 1);
    drawNativeItalicText(context, entry.comment || `STAFF ${String(index + 1).padStart(2, '0')}`, WIDTH / 2, y, {
      font: `700 18px ${FONT_FAMILY}`, align: 'center', fill: '#f2f4ff', alpha, stroke: 'rgba(0,0,0,0.75)', strokeWidth: 2,
    });
  });
  drawNativeItalicText(context, 'STAFF ROLL', WIDTH / 2, 58, {
    font: `800 34px ${FONT_FAMILY}`, align: 'center', fill: '#ffffff', stroke: 'rgba(0,0,0,0.85)', strokeWidth: 4,
  });
  drawNativePressStart(context, 'PRESS START BUTTON', WIDTH - 30, 28, 'right');
}

function drawVersusSplash(context, snapshot) {
  const battle = state.shell?.battle;
  if (!battle) return;
  registerClickTarget(0, 0, WIDTH, HEIGHT, () => { state.versusSplashUntil = 0; });
  const elapsed = clamp(2600 - (state.versusSplashUntil - state.frameTime), 0, 2600);
  const introPhase = elapsed < 900;
  const seconds = elapsed / 1000;
  const p1Art = battle.p1.character.cselImage ? getImageForRecord(battle.p1.character.cselImage) : null;
  const p2Art = battle.p2.character.cselImage ? getImageForRecord(battle.p2.character.cselImage) : null;
  if (battle.p1.character.cselImage && !p1Art) void ensureImageForRecord(battle.p1.character.cselImage);
  if (battle.p2.character.cselImage && !p2Art) void ensureImageForRecord(battle.p2.character.cselImage);
  const slide = introPhase ? clamp(1 - elapsed / 520, 0, 1) : 0;
  const p1X = -38 - slide * 170;
  const p2X = 248 + slide * 170;
  const bob = Math.sin(state.frameTime / 260) * 3;

  if (introPhase) {
    const bg = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
    bg.addColorStop(0, '#f7f7fb');
    bg.addColorStop(0.48, '#d8d9e2');
    bg.addColorStop(0.5, '#8e909d');
    bg.addColorStop(1, '#f3f3f7');
    context.fillStyle = bg;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.save();
    for (let stripe = -4; stripe < 18; stripe += 1) {
      context.fillStyle = stripe % 2 === 0 ? 'rgba(20,20,26,0.055)' : 'rgba(255,255,255,0.08)';
      context.beginPath();
      context.moveTo(stripe * 62 + ((state.frameTime * 0.05) % 62), 0);
      context.lineTo(stripe * 62 + 30 + ((state.frameTime * 0.05) % 62), 0);
      context.lineTo(stripe * 62 - 190 + ((state.frameTime * 0.05) % 62), HEIGHT);
      context.lineTo(stripe * 62 - 220 + ((state.frameTime * 0.05) % 62), HEIGHT);
      context.closePath();
      context.fill();
    }
    context.restore();
    context.save();
    context.shadowColor = 'rgba(20,20,30,0.32)';
    context.shadowBlur = 24;
    if (p1Art) context.drawImage(p1Art, p1X, 22 + bob, 590, 590);
    if (p2Art) context.drawImage(p2Art, p2X, 22 - bob, 590, 590);
    context.restore();
    context.fillStyle = 'rgba(8, 9, 14, 0.90)';
    context.fillRect(0, 0, WIDTH, 74);
    context.fillRect(0, 526, WIDTH, 74);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 74, WIDTH, 2);
    context.fillRect(0, 524, WIDTH, 2);
    drawNativeItalicText(context, battle.p1.character.displayName.toUpperCase(), WIDTH / 2, 48, {
      font: `800 43px ${FONT_FAMILY}`, align: 'center', fill: '#ffffff', stroke: 'rgba(0,0,0,0.9)', strokeWidth: 5,
    });
    drawNativeItalicText(context, battle.p2.character.displayName.toUpperCase(), WIDTH / 2, 578, {
      font: `800 43px ${FONT_FAMILY}`, align: 'center', fill: '#ffffff', stroke: 'rgba(0,0,0,0.9)', strokeWidth: 5,
    });
    drawNativePressStart(context, 'PLEASE WAIT', WIDTH - 82, 29, 'right');
    const slashX = 160 + ((state.frameTime * 0.7) % 520);
    const slash = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
    slash.addColorStop(0, 'rgba(255,255,255,0)');
    slash.addColorStop(0.48, 'rgba(255,255,255,0.62)');
    slash.addColorStop(0.52, 'rgba(255,210,225,0.72)');
    slash.addColorStop(1, 'rgba(255,255,255,0)');
    context.save();
    context.strokeStyle = slash;
    context.lineWidth = 12;
    context.beginPath();
    context.moveTo(slashX - 210, 520);
    context.lineTo(slashX + 210, 80);
    context.stroke();
    context.restore();
    return;
  }

  drawNativeBackground(context, 'grp/c_sel_AA/csel_bg00.png', { fill: '#08060e', dim: 0.42, animate: true, phase: 0.8 });
  context.save();
  for (let band = 0; band < 20; band += 1) {
    const x = ((band * 48 + state.frameTime * 0.035) % (WIDTH + 64)) - 64;
    context.fillStyle = band % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.18)';
    context.fillRect(x, 0, 30, HEIGHT);
  }
  const circle = getUiImage('grp/ranking_AA/rank_circle00.dds');
  if (circle) {
    context.save();
    context.globalAlpha = 0.24 + 0.06 * Math.sin(seconds * 8);
    context.translate(WIDTH / 2, 292);
    context.rotate(seconds * 1.5);
    context.drawImage(circle, -205, -205, 410, 410);
    context.restore();
  }
  context.save();
  context.shadowColor = 'rgba(80, 118, 255, 0.5)';
  context.shadowBlur = 20;
  if (p1Art) context.drawImage(p1Art, p1X, 30 + bob, 590, 590);
  if (p2Art) context.drawImage(p2Art, p2X, 30 - bob, 590, 590);
  context.restore();
  context.restore();
  context.fillStyle = 'rgba(0, 0, 0, 0.92)';
  context.fillRect(0, 0, WIDTH, 76);
  context.fillRect(0, 522, WIDTH, 78);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 76, WIDTH, 2);
  context.fillRect(0, 520, WIDTH, 2);
  drawNativeItalicText(context, battle.p1.character.displayName.toUpperCase(), WIDTH / 2, 49, {
    font: `800 44px ${FONT_FAMILY}`, align: 'center', fill: '#ffffff', stroke: 'rgba(0,0,0,0.86)', strokeWidth: 5,
  });
  drawNativeItalicText(context, battle.p2.character.displayName.toUpperCase(), WIDTH / 2, 577, {
    font: `800 44px ${FONT_FAMILY}`, align: 'center', fill: '#ffffff', stroke: 'rgba(0,0,0,0.86)', strokeWidth: 5,
  });
  drawNativePressStart(context, 'PLEASE WAIT', WIDTH - 70, 29, 'right');
  const versusPulse = 1 + Math.sin(elapsed / 85) * 0.045;
  context.save();
  context.translate(WIDTH / 2, 324);
  context.scale(versusPulse, versusPulse);
  drawNativeItalicText(context, 'VERSUS', 0, 0, {
    font: `800 46px ${FONT_FAMILY}`, align: 'center', fill: '#ffffff', stroke: 'rgba(0,0,0,0.95)', strokeWidth: 6,
    shadow: 'rgba(108, 130, 255, 0.9)', shadowBlur: 12,
  });
  context.restore();
  drawNativeMonoText(context, battle.stage.dataFile.toUpperCase(), WIDTH / 2, 350, {
    font: `700 13px ${MONO_FAMILY}`, align: 'center', fill: '#c8d4ff', stroke: 'rgba(0,0,0,0.85)',
  });
}

function drawArcadeRouteMap(context, snapshot) {
  const arcade = state.shell?.arcade;
  const battle = state.shell?.battle;
  if (!arcade || !battle) return;
  registerClickTarget(0, 0, WIDTH, HEIGHT, () => { state.routeMapUntil = 0; });
  drawNativeBackground(context, 'grp/nextstage_AA/map_BG01.dds', { fill: '#05060a', animate: true, particles: true, particleAlpha: 0.35 });
  context.fillStyle = 'rgba(5, 4, 16, 0.30)';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = 'rgba(0, 0, 0, 0.88)';
  context.fillRect(0, 0, WIDTH, 65);
  context.fillStyle = 'rgba(235, 235, 247, 0.86)';
  context.fillRect(0, 65, WIDTH, 2);
  drawNativePressStart(context, 'PRESS START BUTTON', WIDTH - 46, 29, 'right');

  const p1Art = battle.p1.character.cselImage ? getImageForRecord(battle.p1.character.cselImage) : null;
  if (battle.p1.character.cselImage && !p1Art) void ensureImageForRecord(battle.p1.character.cselImage);
  if (p1Art) {
    context.save();
    context.globalAlpha = 0.96;
    context.drawImage(p1Art, -38, 34, 450, 450);
    context.restore();
  }
  drawNativeItalicText(context, CHARACTER_JP_NAMES[battle.p1.character.slot] ?? battle.p1.character.displayName, 62, 535, {
    font: `800 29px ${FONT_FAMILY}`,
    fill: '#ffffff',
    stroke: 'rgba(35, 28, 124, 0.95)',
    strokeWidth: 5,
  });
  drawNativeItalicText(context, battle.p1.character.displayName.toUpperCase(), 62, 561, {
    font: `800 18px ${FONT_FAMILY}`,
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.90)',
    strokeWidth: 4,
  });

  const nodes = [
    [498, 292, 'Prairie'], [566, 310, 'Blossom park'], [644, 332, 'Sky gate'], [626, 377, 'Night avenue'],
    [474, 414, 'Midnight park'], [398, 456, 'Back alley'], [604, 462, 'Shrine'], [468, 518, 'Temple'],
    [338, 364, 'Library'], [350, 486, 'Night home'],
  ];
  context.save();
  context.strokeStyle = 'rgba(18, 19, 24, 0.9)';
  context.lineWidth = 7;
  context.beginPath();
  for (let index = 0; index < nodes.length - 1; index += 1) {
    context.moveTo(nodes[index][0], nodes[index][1]);
    context.lineTo(nodes[index + 1][0], nodes[index + 1][1]);
  }
  context.moveTo(474, 414); context.lineTo(398, 456); context.lineTo(338, 364);
  context.moveTo(398, 456); context.lineTo(350, 486);
  context.moveTo(604, 462); context.lineTo(644, 332);
  context.stroke();
  context.strokeStyle = '#c9ccd5';
  context.lineWidth = 3;
  context.stroke();
  context.restore();
  const progress = arcade.session.progress;
  const activeNode = Math.min(nodes.length - 1, Math.max(0, progress.stageNumber - 1));
  nodes.forEach(([x, y, label], index) => {
    context.save();
    context.beginPath();
    context.arc(x, y, index === activeNode ? 6 : 5, 0, Math.PI * 2);
    context.fillStyle = index === activeNode ? '#f02b9e' : '#1a1a20';
    context.fill();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 1.5;
    context.stroke();
    context.restore();
    drawOutlinedText(context, label, x + 11, y + 4, {
      font: `600 13px ${SERIF_FAMILY}`,
      fill: '#ffffff',
      stroke: 'rgba(0,0,0,0.95)',
      strokeWidth: 3,
    });
  });

  const plans = arcade.session.battles.slice(0, 5);
  context.fillStyle = 'rgba(5, 7, 18, 0.74)';
  context.fillRect(650, 82, 136, 186);
  context.strokeStyle = 'rgba(205, 214, 255, 0.65)';
  context.lineWidth = 1;
  context.strokeRect(650.5, 82.5, 135, 185);
  plans.forEach((plan, index) => {
    const y = 108 + index * 32;
    const isActive = index === arcade.session.cursor;
    const opponent = findCharacterEntry(state.characters, plan.opponentNo);
    if (isActive) drawNativeSelectionBar(context, y - 17, 20, 0.82);
    drawNativeItalicText(context, `STAGE ${plan.stageNumber}`, 662, y, {
      font: `800 15px ${FONT_FAMILY}`,
      fill: isActive ? '#ffffff' : '#b8c0df',
      stroke: 'rgba(0,0,0,0.85)',
      strokeWidth: 2,
    });
    drawNativeItalicText(context, opponent?.displayName ?? `CPU ${plan.opponentNo}`, 662, y + 13, {
      font: `600 11px ${FONT_FAMILY}`,
      fill: '#dce3ff',
      stroke: 'rgba(0,0,0,0.85)',
      strokeWidth: 2,
    });
  });
  drawNativeItalicText(context, 'NEXT STAGE', WIDTH - 22, 570, {
    font: `800 20px ${FONT_FAMILY}`,
    align: 'right',
    fill: '#ffffff',
    stroke: 'rgba(0,0,0,0.9)',
    strokeWidth: 3,
  });
}

function drawTransitionOverlay(context) {
  const transitions = state.shell?.transitions;
  if (!transitions) return;
  if (transitions.screen.active) {
    const alpha = transitions.overlayAlpha;
    if (alpha > 0) {
      context.fillStyle = `rgba(0,0,0,${alpha})`;
      context.fillRect(0, 0, WIDTH, HEIGHT);
    }
    return;
  }
  if (transitions.fade.active && transitions.fade.alpha > 0) {
    const color = transitions.fade.color === 'white' ? '255,255,255' : '0,0,0';
    context.fillStyle = `rgba(${color},${transitions.fade.alpha})`;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }
}

function drawFrame(snapshot) {
  state.clickTargets = [];
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  ctx.imageSmoothingEnabled = true;
  const screen = snapshot.screen;
  if (screen === 'title') drawTitle(ctx);
  else if (screen === 'mainMenu') drawMainMenu(ctx, snapshot);
  else if (screen === 'versusMenu') drawVersusMenu(ctx, snapshot);
  else if (screen === 'charSelect') drawCharacterSelect(ctx, snapshot);
  else if (screen === 'stageSelect') drawStageSelect(ctx, snapshot);
  else if (screen === 'options') drawOptions(ctx, snapshot);
  else if (screen === 'keyConfig') drawKeyConfig(ctx, snapshot);
  else if (screen === 'trainingMenu') drawTrainingMenu(ctx, snapshot);
  else if (screen === 'pause') drawPause(ctx, snapshot);
  else if (screen === 'commandList') drawCommandList(ctx, snapshot);
  else if (screen === 'ranking') drawRanking(ctx, snapshot);
  else if (screen === 'replaySelect') drawReplaySelect(ctx, snapshot);
  else if (screen === 'story') drawStory(ctx, snapshot);
  else if (screen === 'battle') {
    if (state.routeMapUntil > state.frameTime) drawArcadeRouteMap(ctx, snapshot);
    else if (state.versusSplashUntil > state.frameTime) drawVersusSplash(ctx, snapshot);
    else drawBattle(ctx, snapshot);
  }
  else if (screen === 'result') drawResult(ctx, snapshot);
  else if (screen === 'credits') drawCredits(ctx, snapshot);
  else {
    drawScreenBackdrop(ctx);
    drawOutlinedText(ctx, screen.toUpperCase(), WIDTH / 2, 220, { font: `800 32px ${FONT_FAMILY}`, align: 'center' });
    drawOutlinedText(ctx, 'Press Enter or Escape to return to the main menu.', WIDTH / 2, 260, { font: `15px ${FONT_FAMILY}`, align: 'center', fill: '#c1cef0' });
    registerClickTarget(0, 0, WIDTH, HEIGHT, 'confirm');
  }
  drawTransitionOverlay(ctx);
  if (state.shell?.options?.viewFps) {
    drawOutlinedText(ctx, `${Math.round(state.fps)} FPS`, WIDTH - 10, 14, {
      font: `11px ${MONO_FAMILY}`,
      align: 'right',
      fill: '#ffd166',
    });
  }
  canvas.style.cursor = state.clickTargets.length > 0 ? 'pointer' : 'default';
}

function setCursorProperty(property, index) {
  if (!state.shell || !property) return;
  if (property === 'pause.cursor') {
    state.shell.pause.cursor = index;
  } else if (property in state.shell) {
    state.shell[property] = index;
  }
}

function canvasPointFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (WIDTH / rect.width),
    y: (event.clientY - rect.top) * (HEIGHT / rect.height),
  };
}

canvas.addEventListener('click', async (event) => {
  if (state.movieVisible) {
    hideOpeningMovie();
    return;
  }
  await ensureAudioStarted();
  const point = canvasPointFromEvent(event);
  const target = [...state.clickTargets].reverse().find((candidate) =>
    point.x >= candidate.x && point.x <= candidate.x + candidate.width &&
    point.y >= candidate.y && point.y <= candidate.y + candidate.height);
  if (!target || !state.shell) return;
  const action = target.action;
  if (typeof action === 'string') {
    await performShellAction(action);
    return;
  }
  if (action && typeof action === 'object') {
    if (action.type === 'row') {
      setCursorProperty(action.cursorProperty, action.rowIndex);
      await performShellAction(action.confirmAction ?? 'confirm');
    } else if (action.type === 'char') {
      const active = state.shell.charSelect.activePlayer;
      const entry = state.shell.selectableCharacters[action.index];
      if (entry) {
        state.shell.charSelect.cursor[active] = action.index;
        state.shell.charSelect.selections[active].characterNo = entry.slot;
        await afterShellAction();
      }
    } else if (action.type === 'stage') {
      state.shell.stageCursor = action.index;
      await afterShellAction();
    } else if (action.type === 'result' && state.shell.result) {
      state.shell.result.cursor = action.index;
      await performShellAction('confirm');
    } else if (action.type === 'keyConfig') {
      state.shell.keyConfigCursor = { player: action.player, value: action.value };
      await performShellAction('confirm');
    }
    return;
  }
  if (typeof action === 'function') {
    await action();
  }
});

const MENU_KEY_ACTIONS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Enter: 'confirm',
  Space: 'confirm',
  KeyZ: 'confirm',
  KeyC: 'confirm',
  KeyQ: 'confirm',
  KeyU: 'confirm',
  Escape: 'cancel',
  Backspace: 'cancel',
  KeyX: 'cancel',
  KeyP: 'pause',
  BracketLeft: 'stylePrev',
  BracketRight: 'styleNext',
  KeyR: 'palettePrev',
  KeyT: 'paletteNext',
  Tab: 'switchPlayer',
  F1: 'debug',
  F2: 'skip',
};

const KEY_CONFIG_NAV_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', 'Tab']);

window.addEventListener('keydown', (event) => {
  if (state.movieVisible) {
    event.preventDefault();
    void ensureAudioStarted();
    hideOpeningMovie();
    return;
  }
  state.keys.add(event.code);
  state.keyCodes.add(event.keyCode);
  if (!state.shell) return;
  const screen = state.shell.screen;
  if (screen === 'battle') {
    if (state.versusSplashUntil > state.frameTime || state.routeMapUntil > state.frameTime) {
      event.preventDefault();
      if (!event.repeat && ['Enter', 'Space', 'KeyZ', 'KeyQ', 'KeyU', 'Escape', 'KeyX', 'KeyP'].includes(event.code)) {
        state.versusSplashUntil = 0;
        state.routeMapUntil = 0;
      }
      return;
    }
    if (event.code === 'Escape' || event.code === 'KeyP' || event.code === 'KeyQ' || event.code === 'KeyU' || event.code === 'Enter') {
      if (!event.repeat) {
        event.preventDefault();
        void ensureAudioStarted();
        void performShellAction('pause');
      }
      return;
    }
    if (event.code === 'F1') {
      event.preventDefault();
      if (!event.repeat) void performShellAction('debug');
      return;
    }
    if (event.code === 'F2') {
      event.preventDefault();
      if (!event.repeat) void performShellAction('skip');
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    return;
  }
  if (screen === 'keyConfig' && !event.repeat && !KEY_CONFIG_NAV_CODES.has(event.code) && event.keyCode > 0 && state.shell) {
    state.shell.optionsStore.setKeyBinding(
      state.shell.keyConfigCursor.player,
      state.shell.keyConfigCursor.value,
      event.keyCode,
    );
    event.preventDefault();
    void afterShellAction();
    return;
  }
  if (event.repeat) return;
  if (screen === 'charSelect' && state.shell) {
    const active = state.shell.charSelect.activePlayer;
    let playerAction = null;
    if (active === 0) {
      if (event.code === 'KeyC') playerAction = 'confirm';
    } else {
      if (event.code === 'ArrowLeft' || event.code === 'KeyU') playerAction = 'confirm';
      else if (event.code === 'KeyI') playerAction = 'up';
      else if (event.code === 'KeyK') playerAction = 'down';
      else if (event.code === 'KeyJ') playerAction = 'left';
      else if (event.code === 'KeyL') playerAction = 'right';
      else if (event.code === 'KeyC' || event.code === 'KeyQ') {
        event.preventDefault();
        return;
      }
      else if (['ArrowDown', 'ArrowRight', 'ArrowUp'].includes(event.code)) {
        event.preventDefault();
        return;
      }
    }
    if (playerAction) {
      event.preventDefault();
      void ensureAudioStarted();
      void performShellAction(playerAction);
      return;
    }
  } else if (screen === 'stageSelect' && state.shell) {
    let playerAction = null;
    if (event.code === 'KeyC' || event.code === 'ArrowLeft') playerAction = 'confirm';
    else if (event.code === 'KeyW' || event.code === 'KeyI') playerAction = 'up';
    else if (event.code === 'KeyS' || event.code === 'KeyK') playerAction = 'down';
    else if (event.code === 'KeyA' || event.code === 'KeyJ') playerAction = 'left';
    else if (event.code === 'KeyD' || event.code === 'KeyL') playerAction = 'right';
    if (playerAction) {
      event.preventDefault();
      void ensureAudioStarted();
      void performShellAction(playerAction);
      return;
    }
  }
  const action = MENU_KEY_ACTIONS[event.code];
  if (!action) return;
  if (action === 'debug' && screen !== 'battle') {
    event.preventDefault();
    return;
  }
  event.preventDefault();
  void ensureAudioStarted();
  if (screen === 'charSelect' && (action === 'stylePrev' || action === 'styleNext')) {
    state.charPanelMode = 'style';
    state.charPanelUntil = state.frameTime + 3000;
  } else if (screen === 'charSelect' && (action === 'palettePrev' || action === 'paletteNext')) {
    state.charPanelMode = 'color';
    state.charPanelUntil = state.frameTime + 3000;
  }
  void performShellAction(action);
});

window.addEventListener('keyup', (event) => {
  state.keys.delete(event.code);
  state.keyCodes.delete(event.keyCode);
});

window.addEventListener('blur', () => {
  state.keys.clear();
  state.keyCodes.clear();
});

function readGamepad(index) {
  if (typeof navigator.getGamepads !== 'function') return null;
  const pads = navigator.getGamepads();
  return pads ? pads[index] ?? null : null;
}

function gamepadDirection(pad) {
  if (!pad) return { up: false, down: false, left: false, right: false };
  const axisX = pad.axes?.[0] ?? 0;
  const axisY = pad.axes?.[1] ?? 0;
  const pressed = (index) => Boolean(pad.buttons?.[index]?.pressed);
  return {
    up: axisY < -0.45 || pressed(12),
    down: axisY > 0.45 || pressed(13),
    left: axisX < -0.45 || pressed(14),
    right: axisX > 0.45 || pressed(15),
  };
}

function gamepadButtons(pad) {
  if (!pad) return 0;
  const pressed = (index) => Boolean(pad.buttons?.[index]?.pressed);
  let buttons = 0;
  if (pressed(0)) buttons |= INPUT_BUTTON.A;
  if (pressed(1)) buttons |= INPUT_BUTTON.B;
  if (pressed(2)) buttons |= INPUT_BUTTON.C;
  if (pressed(3)) buttons |= INPUT_BUTTON.D;
  if (pressed(4)) buttons |= INPUT_BUTTON.E;
  return buttons;
}

function updateBattleInputsFromHardware() {
  if (!state.shell) return;
  const keys = state.keys;
  const pad1 = readGamepad(0);
  const pad2 = readGamepad(1);
  const pad1Dir = gamepadDirection(pad1);
  const pad2Dir = gamepadDirection(pad2);
  const keyCodes = state.keyCodes;
  const configured = (player, slot, fallbackCodes) => {
    const value = state.shell.keyConfig?.players?.[player]?.values?.[slot] ?? 0;
    if (value > 0) return keyCodes.has(value);
    return fallbackCodes.some((code) => keys.has(code));
  };
  const p1Up = configured(0, 0, ['KeyW']) || pad1Dir.up;
  const p1Down = configured(0, 1, ['KeyS']) || pad1Dir.down;
  const p1Left = configured(0, 2, ['KeyA']) || pad1Dir.left;
  const p1Right = configured(0, 3, ['KeyD']) || pad1Dir.right;
  let p1Buttons = gamepadButtons(pad1);
  if (configured(0, 4, ['KeyC'])) p1Buttons |= INPUT_BUTTON.A;
  if (configured(0, 5, ['KeyV'])) p1Buttons |= INPUT_BUTTON.B;
  if (configured(0, 6, ['KeyB'])) p1Buttons |= INPUT_BUTTON.C;
  if (configured(0, 7, ['KeyF'])) p1Buttons |= INPUT_BUTTON.D;
  if (configured(0, 8, ['KeyE'])) p1Buttons |= INPUT_BUTTON.E;
  const p2Up = configured(1, 0, ['KeyI']) || pad2Dir.up;
  const p2Down = configured(1, 1, ['KeyK']) || pad2Dir.down;
  const p2Left = configured(1, 2, ['KeyJ']) || pad2Dir.left;
  const p2Right = configured(1, 3, ['KeyL']) || pad2Dir.right;
  let p2Buttons = gamepadButtons(pad2);
  if (configured(1, 4, ['ArrowLeft'])) p2Buttons |= INPUT_BUTTON.A;
  if (configured(1, 5, ['ArrowDown'])) p2Buttons |= INPUT_BUTTON.B;
  if (configured(1, 6, ['ArrowRight'])) p2Buttons |= INPUT_BUTTON.C;
  if (configured(1, 7, ['ArrowUp'])) p2Buttons |= INPUT_BUTTON.D;
  if (configured(1, 8, ['KeyO'])) p2Buttons |= INPUT_BUTTON.E;
  state.shell.inputs = [
    makeInput(directionFromAxes(p1Up, p1Down, p1Left, p1Right), p1Buttons),
    makeInput(directionFromAxes(p2Up, p2Down, p2Left, p2Right), p2Buttons),
  ];
}

const gamepadMenuState = { lastAction: null };

function pollMenuGamepad() {
  if (!state.shell || state.shell.screen === 'battle') return;
  const pad = readGamepad(0);
  if (!pad) return;
  const pressed = (index) => Boolean(pad.buttons?.[index]?.pressed);
  const direction = gamepadDirection(pad);
  let action = null;
  if (pressed(0) || pressed(9)) action = 'confirm';
  else if (pressed(1) || pressed(8)) action = 'cancel';
  else if (direction.up) action = 'up';
  else if (direction.down) action = 'down';
  else if (direction.left) action = 'left';
  else if (direction.right) action = 'right';
  if (action !== gamepadMenuState.lastAction) {
    gamepadMenuState.lastAction = action;
    if (action) void performShellAction(action);
  }
}

pauseButton?.addEventListener('click', () => {
  void ensureAudioStarted();
  if (!state.shell) return;
  void performShellAction(state.shell.screen === 'battle' ? 'pause' : 'cancel');
});
skipButton?.addEventListener('click', () => {
  void ensureAudioStarted();
  void performShellAction('skip');
});
debugButton?.addEventListener('click', () => {
  void performShellAction('debug');
});
confirmButton?.addEventListener('click', () => {
  void ensureAudioStarted();
  void performShellAction('confirm');
});
cancelButton?.addEventListener('click', () => {
  void performShellAction('cancel');
});

let simulationAccumulator = 0;

async function frameLoop(timestamp) {
  requestAnimationFrame(frameLoop);
  if (!state.shell) return;
  if (!state.lastFrameTimestamp) state.lastFrameTimestamp = timestamp;
  const delta = Math.min(0.15, Math.max(0, (timestamp - state.lastFrameTimestamp) / 1000));
  state.lastFrameTimestamp = timestamp;
  state.frameTime = timestamp;
  if (delta > 0) state.fps = state.fps * 0.9 + (1 / delta) * 0.1;
  pollMenuGamepad();

  if (!state.actionBusy) {
    const screen = state.shell.screen;
    const holdBattleOverlay = screen === 'battle'
      && (state.versusSplashUntil > state.frameTime || state.routeMapUntil > state.frameTime);
    if ((screen === 'battle' && !holdBattleOverlay) || screen === 'story' || screen === 'credits') {
      simulationAccumulator += delta;
      let steps = 0;
      while (simulationAccumulator >= 1 / 60 && steps < 4 && !state.actionBusy) {
        simulationAccumulator -= 1 / 60;
        steps += 1;
        if (state.shell.screen === 'battle') updateBattleInputsFromHardware();
        state.actionBusy = true;
        try {
          await state.shell.update(1);
          if (state.shell.screen === 'battle') syncBattleAudio();
          const after = state.shell.snapshot();
          if (after.screen !== state.activeScreen) {
            await afterShellAction();
          }
        } catch (error) {
          console.error(error);
          showToast(errorMessage(error));
        } finally {
          state.actionBusy = false;
        }
      }
      if (steps >= 4) simulationAccumulator = 0;
    } else {
      const transitionStep = Math.min(4, Math.max(1, Math.round(delta * 60)));
      if (state.shell.transitions.busy) state.shell.transitions.update(transitionStep);
      simulationAccumulator = 0;
    }
  }

  const snapshot = state.shell.snapshot();
  if (snapshot.screen === 'story') {
    void syncStoryMedia(snapshot);
  }
  if (snapshot.message && snapshot.message !== state.lastMessage) {
    state.lastMessage = snapshot.message;
    showToast(snapshot.message);
  } else if (!snapshot.message) {
    state.lastMessage = '';
  }
  drawFrame(snapshot);
  updateStatusBar(snapshot);
}

async function openGameAssetLoader() {
  try {
    const offline = await openInstalledOfflineAssetRuntime({
      diagnostics,
      enableWorker: true,
    });
    if (offline) {
      state.offlineRuntime = offline;
      state.rootFetch = offline.runtime.fetch;
      state.baseUrl = 'https://offline.invalid/';
      diagnostics.info('startup', 'loaded installed offline bundle', {
        bundleId: offline.bundleId,
        storageKind: offline.storage.kind,
        chunks: offline.manifest.chunks.length,
        totalBytes: offline.manifest.totalBytes,
        persistent: offline.inspection.ok,
      });
      return offline.runtime.loader;
    }
  } catch (error) {
    if (error instanceof OfflineError && error.code !== 'not-installed') {
      diagnostics.error('offline-runtime', error, {
        href: window.location.href,
        online: navigator.onLine,
        secureContext: window.isSecureContext,
      });
      throw error;
    }
    if (!(error instanceof OfflineError && error.code === 'not-installed')) {
      diagnostics.warn('offline-runtime', 'installed bundle probe failed; trying static assets', {
        errorName: error?.name,
        errorCode: error?.code,
        errorMessage: error?.message,
        details: error?.details,
      });
    }
  }
  const baseUrl = new URL('../../', import.meta.url).href;
  const manifestUrl = new URL('../assets/asset_manifest.json', import.meta.url).href;
  state.baseUrl = baseUrl;
  state.rootFetch = null;
  try {
    const response = await fetch(manifestUrl, { cache: 'no-store' });
    if (!response.ok) {
      throw new OfflineError('asset-manifest-missing', `asset manifest returned HTTP ${response.status}`, {
        manifestUrl,
        status: response.status,
      }, 'static-manifest');
    }
  } catch (error) {
    let installerAvailable = false;
    let installerStatus = null;
    try {
      const installerResponse = await fetch(new URL('../install-manifest.json', import.meta.url), { cache: 'no-store' });
      installerAvailable = installerResponse.ok;
      installerStatus = installerResponse.status;
    } catch {
      installerAvailable = false;
    }
    if (installerAvailable) {
      throw new OfflineError(
        'offline-install-required',
        'No offline bundle is installed. Open the installer to install this release bundle before launching the game.',
        {
          installerUrl: new URL('../', import.meta.url).href,
          manifestUrl,
        },
        'startup',
        error,
      );
    }
    diagnostics.error('static-manifest', error, {
      manifestUrl,
      baseUrl,
      installerAvailable,
      installerStatus,
    });
    throw error;
  }
  diagnostics.info('startup', 'using static development asset manifest', { manifestUrl, baseUrl });
  return AssetLoader.open({
    manifestUrl,
    baseUrl,
    archiveBaseUrl: baseUrl,
    preferPreExtracted: true,
    verifyHashes: false,
  });
}

async function initializeGame() {
  try {
    setLoading('Loading asset manifest...');
    diagnostics.info('startup', 'game initialization starting', {
      href: window.location.href,
      online: navigator.onLine,
      secureContext: window.isSecureContext,
    });
    const loader = await openGameAssetLoader();
    state.loader = loader;
    state.manifest = loader.manifest;
    diagnostics.assert(
      Boolean(state.manifest),
      'game-manifest-missing',
      'asset loader did not expose an asset manifest',
      { offlineRuntime: Boolean(state.offlineRuntime), baseUrl: state.baseUrl },
      'startup',
    );
    state.pathIndex = buildManifestPathIndex(loader.manifest);
    buildRecordLookup();

    setLoading('Loading configuration and extracted indexes...');
    const [gameMenuText, optionInfoText, trainingText, keyConfigText, appText] = await Promise.all([
      loadRootText('Information/GameMenuInfo.ini', FALLBACK_GAME_MENU),
      loadRootText('Information/OptionInfo.ini', FALLBACK_OPTION_INFO),
      loadRootText('Information/Training.ini', FALLBACK_TRAINING),
      loadRootText('System/_KeyConfig.ini', FALLBACK_KEY_CONFIG),
      loadRootText('System/_App.ini', '[System]\nWindowed=1\nScreenW=800\nScreenH=600\n'),
    ]);
    const charSelectRecord = resolveUiRecord('charaselect.txt');
    const [charSelectText, bgListText, typeBytes, vectorBytes, bgmList] = await Promise.all([
      (async () => (charSelectRecord ? (await loader.loadText(charSelectRecord)).text : ''))(),
      (async () => (await loadPreferredGameText('bg/BgList.ini', ['0000.p']))?.text ?? '')() ,
      loader.readBytes('data/_type.txt'),
      loader.readBytes('data/vector.txt'),
      loader.resolveBgm(),
    ]);
    state.characters = buildCharacterRegistry(parseCharacterSelect(charSelectText), loader.manifest);
    state.stages = buildStageRegistry(parseBgList(bgListText), loader.manifest);
    diagnostics.assert(
      state.characters.length > 0,
      'game-characters-empty',
      'character registry is empty after loading manifests',
      { manifestUrl: state.baseUrl, offlineBundleId: state.offlineRuntime?.bundleId ?? null },
      'startup',
    );
    diagnostics.assert(
      state.stages.length > 0,
      'game-stages-empty',
      'stage registry is empty after loading manifests',
      { manifestUrl: state.baseUrl, offlineBundleId: state.offlineRuntime?.bundleId ?? null },
      'startup',
    );
    state.stageById = new Map(state.stages.map((stage) => [stage.id, stage]));
    state.storyAssets = buildStoryAssetIndex(loader.manifest);
    state.bgmEntries = bgmList;
    state.bgmById = new Map(bgmList.map((entry) => [entry.definition.id, entry]));
    state.optionsInfo = parseOptionInfo(optionInfoText);
    state.trainingGroups = parseTrainingInfo(trainingText);
    state.optionsStore = new OptionsStore();
    state.recordsStore = new GameRecordsStore();
    state.audioMixer = new GameAudioMixer();
    state.storyProvider = createStoryProvider();
    const appConfig = parseAppConfig(appText);
    const keyConfigSeed = parseKeyConfig(keyConfigText);
    if (state.optionsStore.keyConfig.players.every((player) => player.name === '' && player.values.every((value) => value === 0))) {
      state.optionsStore.setKeyConfig(keyConfigSeed);
    }
    const fightConfig = parseFightConfig(typeBytes.bytes, vectorBytes.bytes);
    const characterProvider = async (entry, styleIndex) => {
      const bundle = await ensureCharacterBundle(entry, styleIndex);
      return bundle.compiled;
    };
    state.shell = new GameShell({
      characters: state.characters,
      stages: state.stages,
      menus: buildGameMenus(gameMenuText),
      optionsStore: state.optionsStore,
      recordsStore: state.recordsStore,
      fightConfig,
      characterProvider,
      storyProvider: state.storyProvider,
      transition: new TransitionController(),
      audio: state.audioMixer,
      trainingGroups: state.trainingGroups.length > 0 ? state.trainingGroups : undefined,
    });
    state.activeScreen = state.shell.screen;
    state.optionsInfo.appConfig = appConfig;
    await prepareScreenAssets();
    const snapshot = state.shell.snapshot();
    updateStatusBar(snapshot);
    drawFrame(snapshot);
    setLoading('Ready.', true);
    openingMovie?.addEventListener('click', () => {
      void ensureAudioStarted();
      hideOpeningMovie();
    });
    startOpeningMovie();
    canvas.focus();
    requestAnimationFrame(frameLoop);
  } catch (error) {
    diagnostics.error('initialize', error, {
      href: window.location.href,
      online: navigator.onLine,
      secureContext: window.isSecureContext,
      offlineRuntime: Boolean(state.offlineRuntime),
      baseUrl: state.baseUrl,
    });
    const environment = await collectOfflineEnvironmentDiagnostics();
    const recentDiagnostics = diagnostics.snapshot().slice(-120);
    console.error('[MBAACC game] initialization failed', {
      stage: 'initialize',
      errorName: error?.name,
      errorCode: error?.code,
      errorMessage: error?.message,
      details: error?.details,
      stack: error?.stack,
      offlineRuntime: Boolean(state.offlineRuntime),
      href: window.location.href,
      manifestBaseUrl: state.baseUrl,
      loadedCharacters: state.characters?.length ?? 0,
      loadedStages: state.stages?.length ?? 0,
      recentDiagnostics,
      environment,
    });
    const message = errorMessage(error);
    setLoading(`Initialization failed:\n${message}`);
    if (statusBar) statusBar.textContent = `Initialization failed: ${message}`;
  }
}

window.addEventListener('error', (event) => {
  const record = diagnostics.error('window-error', event.error ?? new Error(event.message), {
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
  });
  console.error('[MBAACC game] window error snapshot', {
    record,
    href: window.location.href,
    offlineRuntime: Boolean(state.offlineRuntime),
    recent: diagnostics.snapshot().slice(-80),
  });
});

window.addEventListener('unhandledrejection', (event) => {
  diagnostics.error('unhandled-rejection', event.reason, {});
  console.error('[MBAACC game] unhandled rejection snapshot', {
    reason: event.reason,
    href: window.location.href,
    offlineRuntime: Boolean(state.offlineRuntime),
    recent: diagnostics.snapshot().slice(-80),
  });
});

window.__MBAACC_GAME_DIAGNOSTICS = { diagnostics, state };

void initializeGame();
