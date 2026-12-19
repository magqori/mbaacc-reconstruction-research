import type {
  AssetManifest,
  AssetManifestIndex,
  AssetManifestRecord,
} from './asset-source.js';
import type { StageDefinition } from './stage.js';

export const ARCHIVE_PRECEDENCE = Object.freeze([
  '0008.p',
  '0003.p',
  '0005.p',
  '0002.p',
  '0007.p',
  '0000.p',
  '0004.p',
  '0006.p',
  '0001.p',
]);

export type ManifestSource = AssetManifest | AssetManifestIndex | readonly AssetManifestRecord[];

export interface IniSectionEntry {
  name: string;
  values: Record<string, string>;
  sourceLine: number;
}

export interface GameMenuEntry {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
}

export interface GameMenus {
  main: GameMenuEntry[];
  versus: GameMenuEntry[];
  entries: Record<string, GameMenuEntry>;
}

export interface InfoEntry {
  key: string;
  label: string;
  description: string;
}

export interface TrainingChoice {
  key: string;
  value: number;
  label: string;
  description: string;
}

export interface TrainingGroup {
  key: string;
  label: string;
  description: string;
  choices: TrainingChoice[];
}

export interface AppConfig {
  windowed: boolean;
  screenWidth: number;
  screenHeight: number;
  bitsPerPixel: number;
  posX: number;
  posY: number;
  debWindow: boolean;
  aspectRatio: number;
  noVsMovie: boolean;
}

export interface KeyConfigPlayer {
  num: number;
  name: string;
  values: number[];
}

export interface KeyConfig {
  noKeyboard: boolean;
  players: KeyConfigPlayer[];
}

export interface CharacterSelectEntry {
  slot: number;
  name: string;
  file1: string;
  file2: string;
  charaNum1: string;
  charaNum2: string;
  tagType: number;
  giantFlag: number;
}

export interface CharacterStyleAsset {
  index: number;
  label: string;
  ha6Path: string | null;
  ha6: AssetManifestRecord | null;
}

export interface CharacterEntry extends CharacterSelectEntry {
  key: string;
  displayName: string;
  kind: 'playable' | 'boss' | 'giant' | 'reserved';
  selectable: boolean;
  cgPath: string | null;
  cg: AssetManifestRecord | null;
  palPath: string | null;
  pal: AssetManifestRecord | null;
  ha6Path: string | null;
  ha6: AssetManifestRecord | null;
  patPath: string | null;
  pat: AssetManifestRecord | null;
  styles: CharacterStyleAsset[];
  cselImagePath: string | null;
  cselImage: AssetManifestRecord | null;
  paletteImagePath: string | null;
  paletteImage: AssetManifestRecord | null;
  cselKey: string | null;
  cselCgPath: string | null;
  cselCg: AssetManifestRecord | null;
  cselHa6Path: string | null;
  cselHa6: AssetManifestRecord | null;
  cselPalPath: string | null;
  cselPal: AssetManifestRecord | null;
  commandFiles: [string | null, string | null, string | null];
  winQuoteKey: string;
  storyTableKey: string | null;
  winPortraitPrefix: string | null;
  assetStatus: 'complete' | 'shared' | 'missing';
  assetNotes: string[];
}

export interface StageEntry {
  id: number;
  key: string;
  dataFile: string;
  definition: StageDefinition;
  record: AssetManifestRecord | null;
  images: AssetManifestRecord['converted_pngs'];
  selectable: boolean;
  giantStage: boolean;
  infoFile: boolean;
  stageColor: number;
  viewImagePath: string | null;
  viewImage: AssetManifestRecord | null;
  nameImagePath: string | null;
  nameImage: AssetManifestRecord | null;
  fallbackNameImagePath: string | null;
}

export interface WinQuote {
  opponent: number;
  fixedCpu: boolean;
  reserved: number;
  sound: string;
  soundFile: string;
  rawText: string;
  text: string;
  line: number;
}

export interface WinQuoteFile {
  quotes: WinQuote[];
  source: string;
}

export interface CommandListEntry {
  section: string;
  index: number;
  name: string;
  type: number;
  cmdSub: string;
  cmd: string;
  children: number[];
}

export interface StaffRollEntry {
  tPage: number;
  xShift: number;
  texV: number;
  texH: number;
  nextYPos: number;
  comment: string;
}

export interface StaffRoll {
  speed: number;
  entries: StaffRollEntry[];
}

export interface LoaderTextLike {
  manifest?: AssetManifestIndex;
  loadText(reference: AssetManifestRecord | string): Promise<{ text: string }>;
  readBytes?(reference: AssetManifestRecord | string): Promise<{ bytes: Uint8Array }>;
  loadImagePng?(reference: AssetManifestRecord | string, imageIndex?: number): Promise<unknown>;
}

export const GAME_MENU_LABELS: Record<string, string> = {
  ARCADE_MODE: 'ARCADE',
  VERSUS: 'VERSUS',
  VS_PLAYER: 'PLAYER VS PLAYER',
  VS_CPU: 'PLAYER VS CPU',
  VS_CvC: 'CPU VS CPU',
  VS_REPLAY: 'REPLAYS',
  VS_RETURN: 'RETURN',
  TRAINING_MODE: 'TRAINING',
  OPTION_MODE: 'OPTIONS',
  RANKING_VIEW: 'RANKINGS',
  NETWORK_MODE: 'NETWORK MODE',
  RETURN_TITLE: 'RETURN TO TITLE',
  EXIT_GAME: 'EXIT GAME',
};

export const PAUSE_LABELS: Record<string, string> = {
  CONTINUE: 'CONTINUE',
  COMMAND_LIST: 'COMMAND LIST',
  VIEW_SCREEN: 'VIEW SCREEN',
  CHARACTER_SELECT: 'CHARACTER SELECT',
  RETURN_TITLE: 'RETURN TO TITLE',
  RETURN_NET_MENU: 'RETURN TO NETWORK MENU',
  RESET_ROUND: 'RESET ROUND',
  NEXT_ROUND: 'NEXT ROUND',
  PREVIOUS_ROUND: 'PREVIOUS ROUND',
  RETURN_REPLAY_FILE_SELECT: 'REPLAY FILE SELECT',
};

export const VS_RESULT_LABELS: Record<string, string> = {
  ONCE_AGAIN: 'ONCE AGAIN',
  RETURN_TITLE: 'RETURN TO TITLE',
  EXIT_VS_GAME: 'RETURN TO NETWORK MENU',
  SAVE_REPLAY: 'SAVE REPLAY',
  CHARACTER_SELECT: 'CHARACTER SELECT',
  REPLAY_FILE_SELECT: 'REPLAY FILE SELECT',
};

export const TRAINING_LABELS: Record<string, string> = {
  PLAYER_SETTING: 'PLAYER SETTING',
  ENEMY_STATUS: 'ENEMY STATUS',
  ENEMY_SETTING: 'ENEMY SETTING',
  DUMMY_SETTING: 'DUMMY SETTING',
  DUMMY_RECORDING_SLOT: 'DUMMY RECORDING SLOT',
  DUMMY_RECORDING: 'DUMMY RECORDING',
  TRAINING_DISPLAY: 'TRAINING DISPLAY',
  COMMAND_LIST: 'COMMAND LIST',
  VIEW_SCREEN: 'VIEW SCREEN',
  CHARACTER_SELECT: 'CHARACTER SELECT',
  EXIT: 'EXIT',
  RESTART: 'RESTART',
  CONTINUE: 'CONTINUE',
  PS_LIFE: 'PLAYER LIFE',
  PS_MAGIC_CIRCUIT: 'MAGIC CIRCUIT',
  PS_GUARD_GAUGE: 'GUARD GAUGE',
  PS_GUARD_QUALITY: 'GUARD QUALITY',
  PS_COUNTER_HIT: 'COUNTER HIT',
  PS_CRITICAL_HIT: 'CRITICAL HIT',
  PS_DEFAULT: 'RESTORE PLAYER DEFAULTS',
  PS_RETURN: 'RETURN',
  ES_ENEMY_ACTION: 'ENEMY ACTION',
  ES_ENEMY_DEFENCE: 'ENEMY DEFENCE',
  ES_ENEMY_DEFENCETYPE: 'ENEMY DEFENCE TYPE',
  ES_AIR_RECOVERY: 'AIR RECOVERY',
  ES_DOWN_RECOVERY: 'DOWN RECOVERY',
  ES_THROW_RECOVERY: 'THROW RECOVERY',
  ES_REDUCE_DAMAGE: 'REDUCE DAMAGE',
  ES_DEFAULT: 'RESTORE ENEMY DEFAULTS',
  ES_RETURN: 'RETURN',
  TD_ATTACK_DISPLAY: 'ATTACK DISPLAY',
  TD_INPUT_DISPLAY: 'INPUT DISPLAY',
  TD_DEFAULT: 'RESTORE DISPLAY DEFAULTS',
  TD_RETURN: 'RETURN',
  DS_REPLAY_TIME_DISPLAY: 'REPLAY TIME DISPLAY',
  DS_REPLAY_TYPE: 'REPLAY TYPE',
  DS_REPLAY_SLOT: 'REPLAY SLOT',
  DS_DEFAULT: 'RESTORE DUMMY DEFAULTS',
  DS_RETURN: 'RETURN',
};

export const CHARACTER_DISPLAY_NAMES: Record<string, string> = {
  SION: 'Sion',
  ARC: 'Arcueid',
  CIEL: 'Ciel',
  AKIHA: 'Akiha',
  HISUI: 'Hisui',
  KOHAKU: 'Kohaku',
  HISUI_AND_KOHAKU: 'Hisui & Kohaku',
  SHIKI: 'Shiki',
  MIYAKO: 'Miyako',
  WARAKIA: 'Warakia',
  NERO: 'Nero Chaos',
  V_SION: 'V. Sion',
  WARC: 'Warcueid',
  AKAAKIHA: 'Red Akiha',
  M_HISUI: 'Mech Hisui',
  NANAYA: 'Nanaya',
  SATSUKI: 'Satsuki',
  LEN: 'Len',
  P_CIEL: 'Powered Ciel',
  NECO: 'Neco-Arc',
  AOKO: 'Aoko',
  WLEN: 'White Len',
  NECHAOS: 'Neco Chaos',
  G_CHAOS: 'Giant Chaos',
  KISHIMA: 'Kishima',
  S_AKIHA: 'School Akiha',
  RIES: 'Riesbyfe',
  ROA: 'Roa',
  HERMES: 'Hermes',
  MECH_AND_NECO: 'Mech & Neco',
  MECH_AND_KOHAKU: 'Mech & Kohaku',
  RYOUGI: 'Ryougi',
  G_AKIHA: 'Giant Akiha',
  P_ARC: 'Princess Arc',
  B_AKIHA: 'Boss Akiha',
  B_MIYAKO: 'Boss Miyako',
  B_WARAKIA: 'Boss Warakia',
  B_AOKO: 'Boss Aoko',
  B_WLEN: 'Boss White Len',
  B_MECH_AND_KOHAKU: 'Boss Mech & Kohaku',
};

const CSEL_KEYS: Record<number, string> = {
  0: 'sion', 1: 'arc', 2: 'ciel', 3: 'akiha', 4: 'hisui', 5: 'hisui', 6: 'kohaku',
  7: 'shiki', 8: 'miyako', 9: 'warakia', 10: 'nero', 11: 'v_sion', 12: 'warc',
  13: 'akaakiha', 14: 'm_hisui', 15: 'nanaya', 17: 'satsuki', 18: 'len', 19: 'p_ciel',
  20: 'neco', 22: 'aoko', 23: 'wlen', 25: 'nechaos', 28: 'kishima', 29: 's_akiha',
  30: 'ries', 31: 'roa', 32: 'nechaos', 33: 'ryougi', 34: 'm_hisui_m', 35: 'kohaku_m',
  16: 'akaakiha', 51: 'p_arc', 53: 'akiha', 58: 'miyako', 59: 'warakia', 72: 'aoko',
  73: 'wlen', 85: 'kohaku_m',
};

const CG_ALIASES: Record<string, string> = {
  g_akiha: 'akiha',
  b_akiha: 'akiha',
  b_miyako: 'miyako',
  b_warakia: 'warakia',
  b_aoko: 'aoko',
  b_wlen: 'wlen',
};

const PAL_ALIASES: Record<string, string> = {
  g_akiha: 'akiha',
};

const PAT_ALIASES: Record<string, string> = {
  b_akiha: 'akiha',
  b_miyako: 'miyako',
  b_warakia: 'warakia',
  b_aoko: 'aoko',
  b_wlen: 'wlen',
  b_kohaku_m: 'kohaku',
  b_m_hisui_p: 'm_hisui',
};

const WIN_QUOTE_ALIASES: Record<string, string> = {
  g_akiha: 'gakiha',
  g_chaos: 'g_chaos',
  b_akiha: 'akiha',
  b_miyako: 'miyako',
  b_warakia: 'warakia',
  b_aoko: 'aoko',
  b_wlen: 'wlen',
  b_mech_and_kohaku: 'mech_and_kohaku',
  hermes: 'hermes',
};

export function normalizeText(text: string): string {
  return text.replace(/^\ufeff/, '').replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}

export function manifestRecords(source: ManifestSource): AssetManifestRecord[] {
  if (Array.isArray(source)) {
    return [...source];
  }
  if (source && typeof (source as AssetManifestIndex).list === 'function') {
    return (source as AssetManifestIndex).list();
  }
  if (source && Array.isArray((source as AssetManifest).files)) {
    return [...(source as AssetManifest).files];
  }
  return [];
}

export function normalizeManifestPath(path: string): string {
  return path.replaceAll('\\', '/').replace(/^\.?\//, '').replace(/\/+/g, '/').toLowerCase();
}

export function buildManifestPathIndex(source: ManifestSource): Map<string, AssetManifestRecord[]> {
  const byPath = new Map<string, AssetManifestRecord[]>();
  for (const record of manifestRecords(source)) {
    const key = normalizeManifestPath(record.path);
    const list = byPath.get(key);
    if (list) {
      list.push(record);
    } else {
      byPath.set(key, [record]);
    }
  }
  return byPath;
}

export function choosePreferredRecord(
  records: readonly AssetManifestRecord[],
  precedence: readonly string[] = ARCHIVE_PRECEDENCE,
): AssetManifestRecord | null {
  if (records.length === 0) {
    return null;
  }
  for (const archive of precedence) {
    const found = records.find((record) => record.archive.toLowerCase() === archive.toLowerCase());
    if (found) {
      return found;
    }
  }
  return records[0] ?? null;
}

export function findPreferredRecord(
  index: Map<string, AssetManifestRecord[]>,
  path: string,
  precedence: readonly string[] = ARCHIVE_PRECEDENCE,
): AssetManifestRecord | null {
  return choosePreferredRecord(index.get(normalizeManifestPath(path)) ?? [], precedence);
}

export function parseIniText(input: string): IniSectionEntry[] {
  const text = normalizeText(input);
  const sections: IniSectionEntry[] = [];
  let current: IniSectionEntry | null = null;
  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index]!.trim();
    if (!raw || raw.startsWith('//') || raw.startsWith(';') || raw.startsWith('#')) {
      continue;
    }
    if (raw.startsWith('[') && raw.endsWith(']')) {
      current = {
        name: raw.slice(1, -1).trim(),
        values: {},
        sourceLine: index + 1,
      };
      sections.push(current);
      continue;
    }
    const equals = raw.indexOf('=');
    if (equals < 0 || !current) {
      continue;
    }
    const key = raw.slice(0, equals).trim();
    const value = raw.slice(equals + 1).trim();
    if (key) {
      current.values[key] = value;
    }
  }
  return sections;
}

export function iniSectionMap(input: string): Map<string, Record<string, string>> {
  const result = new Map<string, Record<string, string>>();
  for (const section of parseIniText(input)) {
    result.set(section.name, section.values);
  }
  return result;
}

function humanizeKey(key: string): string {
  const base = key.replace(/_\d+$/, '');
  return base.replaceAll('_', ' ').trim();
}

export function parseOptionInfo(input: string): Record<string, string> {
  const map = iniSectionMap(input);
  return { ...(map.get('Information') ?? {}) };
}

export function parsePauseInfo(input: string): InfoEntry[] {
  const map = iniSectionMap(input).get('Information') ?? {};
  return Object.entries(map).map(([key, description]) => ({
    key,
    label: PAUSE_LABELS[key] ?? humanizeKey(key),
    description,
  }));
}

export function parseVsResultInfo(input: string): InfoEntry[] {
  const map = iniSectionMap(input).get('Information') ?? {};
  return Object.entries(map).map(([key, description]) => ({
    key,
    label: VS_RESULT_LABELS[key] ?? humanizeKey(key),
    description,
  }));
}

export function parseTrainingInfo(input: string): TrainingGroup[] {
  const map = iniSectionMap(input).get('Information') ?? {};
  const groups = new Map<string, TrainingGroup>();
  const cleanMarkup = (value: string): string => value
    .replaceAll('\\n', ' ')
    .replace(/\\?@COLOR@<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [key, description] of Object.entries(map)) {
    const choiceMatch = /^(.*)_(\d+)$/.exec(key);
    if (choiceMatch) {
      const base = choiceMatch[1]!;
      const group = groups.get(base);
      if (group) {
        const value = Number(choiceMatch[2]);
        const cleaned = cleanMarkup(description);
        const marker = cleaned.indexOf('>');
        const label = (marker >= 0 ? cleaned.slice(marker + 1) : cleaned).trim();
        group.choices.push({ key, value, label, description: cleaned });
      }
      continue;
    }
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        label: TRAINING_LABELS[key] ?? humanizeKey(key),
        description: cleanMarkup(description),
        choices: [],
      });
    }
  }
  return [...groups.values()].map((group) => ({
    ...group,
    choices: group.choices.sort((left, right) => left.value - right.value),
  }));
}

export function buildGameMenus(input: string): GameMenus {
  const info = iniSectionMap(input).get('Information') ?? {};
  const make = (key: string, enabled = true): GameMenuEntry => ({
    key,
    label: GAME_MENU_LABELS[key] ?? humanizeKey(key),
    description: info[key] ?? '',
    enabled,
  });
  const mainKeys = ['ARCADE_MODE', 'VERSUS', 'TRAINING_MODE', 'OPTION_MODE', 'RANKING_VIEW', 'NETWORK_MODE', 'RETURN_TITLE', 'EXIT_GAME'];
  const versusKeys = ['VS_PLAYER', 'VS_CPU', 'VS_CvC', 'VS_REPLAY', 'VS_RETURN'];
  const entries: Record<string, GameMenuEntry> = {};
  for (const [key, description] of Object.entries(info)) {
    entries[key] = {
      key,
      label: GAME_MENU_LABELS[key] ?? humanizeKey(key),
      description,
      enabled: key !== 'NETWORK_MODE',
    };
  }
  return {
    main: mainKeys.filter((key) => key in info).map((key) => entries[key]!),
    versus: versusKeys.filter((key) => key in info).map((key) => entries[key]!),
    entries,
  };
}

export function parseAppConfig(input: string): AppConfig {
  const values = iniSectionMap(input).get('System') ?? {};
  const int = (key: string, fallback: number): number => {
    const parsed = Number.parseInt(values[key] ?? '', 10);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  const bool = (key: string, fallback: boolean): boolean => int(key, fallback ? 1 : 0) !== 0;
  return {
    windowed: bool('Windowed', true),
    screenWidth: int('ScreenW', 800),
    screenHeight: int('ScreenH', 600),
    bitsPerPixel: int('Bpp', 32),
    posX: int('PosX', 0),
    posY: int('PosY', 0),
    debWindow: bool('DebWindow', false),
    aspectRatio: int('AspectRatio', 0),
    noVsMovie: bool('NoVsMovie', false),
  };
}

export function defaultKeyConfig(): KeyConfig {
  const players: KeyConfigPlayer[] = [];
  for (let index = 0; index < 4; index += 1) {
    players.push({
      num: 0,
      name: '',
      values: new Array(24).fill(0),
    });
  }
  return { noKeyboard: false, players };
}

export function parseKeyConfig(input: string): KeyConfig {
  const values = iniSectionMap(input).get('KeyConfig') ?? {};
  const result = defaultKeyConfig();
  const noKeyboard = Number.parseInt(values.NoKeyboard ?? '0', 10);
  result.noKeyboard = Number.isFinite(noKeyboard) ? noKeyboard !== 0 : false;
  for (let player = 0; player < 4; player += 1) {
    const target = result.players[player]!;
    const num = Number.parseInt(values[`P${player}_Num`] ?? '0', 10);
    target.num = Number.isFinite(num) ? num : 0;
    target.name = values[`P${player}_Name`] ?? '';
    for (let valueIndex = 0; valueIndex < 24; valueIndex += 1) {
      const parsed = Number.parseInt(values[`P${player}_Val${String(valueIndex).padStart(2, '0')}`] ?? '0', 10);
      target.values[valueIndex] = Number.isFinite(parsed) ? parsed : 0;
    }
  }
  return result;
}

export function formatKeyConfig(config: KeyConfig): string {
  const lines: string[] = ['[KeyConfig]'];
  for (let player = 0; player < 4; player += 1) {
    const entry = config.players[player];
    lines.push(`P${player}_Num= ${entry?.num ?? 0}`);
    lines.push(`P${player}_Name= ${entry?.name ?? ''}`);
    for (let valueIndex = 0; valueIndex < 24; valueIndex += 1) {
      lines.push(`P${player}_Val${String(valueIndex).padStart(2, '0')}= ${entry?.values[valueIndex] ?? 0}`);
    }
  }
  lines.push(`NoKeyboard= ${config.noKeyboard ? 1 : 0}`);
  return `${lines.join('\n')}\n`;
}

export function parseCharacterSelect(input: string): CharacterSelectEntry[] {
  const text = normalizeText(input);
  const entries: CharacterSelectEntry[] = [];
  let current: CharacterSelectEntry | null = null;
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//') || line.startsWith(';')) {
      continue;
    }
    if (line.startsWith('[') && line.endsWith(']')) {
      const section = line.slice(1, -1).trim();
      const match = /^CharaNo_(\d+)$/i.exec(section);
      if (match) {
        current = {
          slot: Number(match[1]),
          name: '',
          file1: '',
          file2: '0',
          charaNum1: '',
          charaNum2: '',
          tagType: 0,
          giantFlag: 0,
        };
        entries.push(current);
      } else {
        current = null;
      }
      continue;
    }
    if (!current) {
      continue;
    }
    const equals = line.indexOf('=');
    if (equals < 0) {
      continue;
    }
    const key = line.slice(0, equals).trim().toLowerCase();
    let value = line.slice(equals + 1).trim();
    const comment = value.indexOf('//');
    if (comment >= 0) {
      value = value.slice(0, comment).trim();
    }
    if (key === 'name') current.name = value;
    else if (key === 'file1') current.file1 = value;
    else if (key === 'file2') current.file2 = value;
    else if (key === 'charanum1') current.charaNum1 = value;
    else if (key === 'charanum2') current.charaNum2 = value;
    else if (key === 'tagtype') current.tagType = Number.parseInt(value, 10) || 0;
    else if (key === 'giantflag') current.giantFlag = Number.parseInt(value, 10) || 0;
  }
  return entries.filter((entry) => entry.name.length > 0).sort((left, right) => left.slot - right.slot);
}

function pathRecord(byPath: Map<string, AssetManifestRecord[]>, path: string | null): AssetManifestRecord | null {
  if (!path) return null;
  return byPath.get(normalizeManifestPath(path))?.[0] ?? null;
}

function firstExisting(
  byPath: Map<string, AssetManifestRecord[]>,
  candidates: readonly (string | null | undefined)[],
): { path: string | null; record: AssetManifestRecord | null } {
  for (const candidate of candidates) {
    if (!candidate) continue;
    const record = pathRecord(byPath, candidate);
    if (record) return { path: record.path, record };
  }
  return { path: null, record: null };
}

export function buildCharacterRegistry(
  entries: readonly CharacterSelectEntry[],
  source: ManifestSource,
): CharacterEntry[] {
  const byPath = buildManifestPathIndex(source);
  const result: CharacterEntry[] = [];
  for (const entry of entries) {
    const key = entry.name.toLowerCase();
    const primary = entry.file1.toLowerCase();
    const secondary = entry.file2 && entry.file2 !== '0' ? entry.file2.toLowerCase() : null;
    const cgKey = CG_ALIASES[primary] ?? primary;
    const palKey = PAL_ALIASES[primary] ?? primary;
    const patKey = PAT_ALIASES[primary] ?? primary;
    const cg = firstExisting(byPath, [`data/${cgKey}.cg`, secondary ? `data/${secondary}.cg` : null]);
    const pal = firstExisting(byPath, [`data/${palKey}.pal`, secondary ? `data/${secondary}.pal` : null]);
    const ha6 = firstExisting(byPath, [`data/${primary}.HA6`, secondary ? `data/${secondary}.HA6` : null]);
    const pat = firstExisting(byPath, [`data/${patKey}.pat`, secondary ? `data/${secondary}.pat` : null]);
    const styles: CharacterStyleAsset[] = [0, 1, 2].map((index) => {
      const found = firstExisting(byPath, [
        `data/${primary}_${index}.HA6`,
        `data/${primary}.HA6`,
        secondary ? `data/${secondary}_${index}.HA6` : null,
        secondary ? `data/${secondary}.HA6` : null,
      ]);
      return {
        index,
        label: ['Crescent', 'Full', 'Half'][index]!,
        ha6Path: found.path,
        ha6: found.record,
      };
    });
    const cselKey = CSEL_KEYS[entry.slot] ?? null;
    const cselImage = firstExisting(byPath, [
      `grp/c_sel_AA/Chara/csel_c${String(entry.slot).padStart(2, '0')}.png`,
    ]);
    const paletteImage = cselKey
      ? firstExisting(byPath, [`grp/c_sel_AA/Palette/color_c${String(entry.slot).padStart(2, '0')}.png`])
      : { path: null, record: null };
    const cselCg = cselKey ? firstExisting(byPath, [`data/_csel/csel_${cselKey}.cg`]) : { path: null, record: null };
    const cselHa6 = cselKey ? firstExisting(byPath, [`data/_csel/csel_${cselKey}.HA6`]) : { path: null, record: null };
    const cselPal = cselKey ? firstExisting(byPath, [`data/_csel/${cselKey}.pal`]) : { path: null, record: null };
    const commandFiles: [string | null, string | null, string | null] = [0, 1, 2].map((style) => {
      const found = firstExisting(byPath, [
        `grp/Command/com_txt/_cl_${key}_${style}.txt`,
        `grp/Command/com_txt/_cl_${primary}_${style}.txt`,
      ]);
      return found.path;
    }) as [string | null, string | null, string | null];
    const selectable = cselImage.record !== null && cg.record !== null && ha6.record !== null;
    const kind: CharacterEntry['kind'] = selectable
      ? 'playable'
      : entry.giantFlag > 0
        ? 'giant'
        : entry.slot >= 50
          ? 'boss'
          : cg.record && ha6.record
            ? 'reserved'
            : 'reserved';
    const assetNotes: string[] = [];
    if (!cg.record) assetNotes.push('missing CG sprite pack');
    if (!ha6.record) assetNotes.push('missing HA6 script');
    if (!pal.record) assetNotes.push('missing PAL palette');
    if (!pat.record) assetNotes.push('missing PAT effect script');
    if (primary === 'g_akiha' && cg.record) assetNotes.push('shared akiha.cg with g_akiha.HA6/PAT');
    if (primary.startsWith('b_') && cg.record) assetNotes.push('shared base CG with boss palette/HA6');
    if (!cselImage.record) assetNotes.push('no character-select portrait (non-selectable slot)');
    let assetStatus: CharacterEntry['assetStatus'] = 'complete';
    if (!cg.record || !ha6.record) assetStatus = 'missing';
    else if (assetNotes.some((note) => note.startsWith('shared'))) assetStatus = 'shared';
    const winPortraitPrefix = `grp/win_AA/win_chara/win_chara_${String(entry.slot).padStart(2, '0')}`;
    result.push({
      ...entry,
      key,
      displayName: CHARACTER_DISPLAY_NAMES[entry.name] ?? entry.name,
      kind,
      selectable,
      cgPath: cg.path,
      cg: cg.record,
      palPath: pal.path,
      pal: pal.record,
      ha6Path: ha6.path,
      ha6: ha6.record,
      patPath: pat.path,
      pat: pat.record,
      styles,
      cselImagePath: cselImage.path,
      cselImage: cselImage.record,
      paletteImagePath: paletteImage.path,
      paletteImage: paletteImage.record,
      cselKey,
      cselCgPath: cselCg.path,
      cselCg: cselCg.record,
      cselHa6Path: cselHa6.path,
      cselHa6: cselHa6.record,
      cselPalPath: cselPal.path,
      cselPal: cselPal.record,
      commandFiles,
      winQuoteKey: WIN_QUOTE_ALIASES[key] ?? key,
      storyTableKey: entry.slot < 50 && entry.giantFlag === 0 ? key : null,
      winPortraitPrefix: pathRecord(byPath, `${winPortraitPrefix}00.png`) ? winPortraitPrefix : null,
      assetStatus,
      assetNotes,
    });
  }
  return result;
}

export function buildStageRegistry(
  definitions: readonly StageDefinition[],
  source: ManifestSource,
): StageEntry[] {
  const byPath = buildManifestPathIndex(source);
  return definitions
    .filter((definition) => definition.dataFile.length > 0)
    .map((definition) => {
      const key = definition.dataFile.toLowerCase();
      const record = pathRecord(byPath, `bg/${key}.dat`);
      const idText = String(definition.id).padStart(2, '0');
      const view = firstExisting(byPath, [
        `grp/BgSelect/stsel_view/chr_stsel_view${idText}.dds`,
        definition.id === 0 ? 'grp/BgSelect/stsel_view/chr_stsel_view00.dds' : null,
      ]);
      const name = firstExisting(byPath, [
        `grp/BgSelect/stsel_en/chr_stsel_en${idText}.dds`,
        `grp/BgSelect/stsel_jp/chr_stsel_jp${idText}.dds`,
      ]);
      const fallback = firstExisting(byPath, [
        `grp/nextstage_AA/bg_name/map_bg${String(definition.id).padStart(4, '0')}.dds`,
        `grp/nextstage_AA/bg_name/map_bg${idText}.dds`,
      ]);
      return {
        id: definition.id,
        key: definition.section,
        dataFile: definition.dataFile,
        definition,
        record,
        images: record?.converted_pngs ?? [],
        selectable: definition.selectable,
        giantStage: definition.giantStage,
        infoFile: definition.infoFile,
        stageColor: definition.stageColor,
        viewImagePath: view.path,
        viewImage: view.record,
        nameImagePath: name.path,
        nameImage: name.record,
        fallbackNameImagePath: fallback.path,
      };
    })
    .filter((entry) => entry.record !== null)
    .sort((left, right) => left.id - right.id);
}

export function findCharacterEntry(
  characters: readonly CharacterEntry[],
  reference: string | number,
): CharacterEntry | null {
  if (typeof reference === 'number') {
    return characters.find((entry) => entry.slot === reference) ?? null;
  }
  const lower = reference.trim().toLowerCase();
  return characters.find((entry) => entry.key === lower || entry.displayName.toLowerCase() === lower) ?? null;
}

export function findStageEntry(
  stages: readonly StageEntry[],
  reference: string | number,
): StageEntry | null {
  if (typeof reference === 'number') {
    return stages.find((entry) => entry.id === reference) ?? null;
  }
  const lower = reference.trim().toLowerCase();
  return stages.find((entry) => entry.key.toLowerCase() === lower || entry.dataFile.toLowerCase() === lower) ?? null;
}

export function parseWinQuotes(input: string, source = ''): WinQuoteFile {
  const text = normalizeText(input);
  const quotes: WinQuote[] = [];
  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index]!.trim();
    if (!raw || raw.startsWith('//')) {
      continue;
    }
    if (/^END\b/i.test(raw)) {
      break;
    }
    const match = /^(-?\d+)\s+(-?\d+)\s+(-?\d+)\s+(\S+?\.adx)\s*(.*)$/i.exec(raw);
    if (!match) {
      throw new Error(`malformed win quote at line ${index + 1}: ${raw}`);
    }
    const rawText = match[5] ?? '';
    quotes.push({
      opponent: Number(match[1]),
      fixedCpu: Number(match[2]) !== 0,
      reserved: Number(match[3]),
      soundFile: match[4]!,
      sound: match[4]!.replace(/\.adx$/i, ''),
      rawText,
      text: rawText.replaceAll('■', '\n').replace(/\s+\n/g, '\n').trim(),
      line: index + 1,
    });
  }
  return { quotes, source };
}

export function selectWinQuote(
  file: WinQuoteFile,
  opponentSlot: number,
  fixedCpu: boolean,
): WinQuote | null {
  if (file.quotes.length === 0) {
    return null;
  }
  const exact = file.quotes.find((quote) => quote.fixedCpu === fixedCpu && quote.opponent === opponentSlot);
  if (exact) return exact;
  const anyOpponent = file.quotes.find((quote) => quote.fixedCpu === fixedCpu && quote.opponent === 255);
  if (anyOpponent) return anyOpponent;
  const fallback = file.quotes.find((quote) => quote.fixedCpu === false && quote.opponent === opponentSlot);
  if (fallback) return fallback;
  return file.quotes.find((quote) => quote.fixedCpu === false) ?? file.quotes[0]!;
}

export function parseCommandList(input: string): CommandListEntry[] {
  const text = normalizeText(input);
  const entries: CommandListEntry[] = [];
  let current: CommandListEntry | null = null;
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//')) {
      continue;
    }
    const sectionMatch = /^\[cm_(\d+)\]$/i.exec(line);
    if (sectionMatch) {
      current = {
        section: line.slice(1, -1),
        index: Number(sectionMatch[1]),
        name: '',
        type: 0,
        cmdSub: '',
        cmd: '',
        children: [],
      };
      entries.push(current);
      continue;
    }
    if (!current) continue;
    const equals = line.indexOf('=');
    if (equals < 0) continue;
    const key = line.slice(0, equals).trim().toLowerCase();
    const value = line.slice(equals + 1).trim();
    if (key === 'name') current.name = value;
    else if (key === 'type') current.type = Number.parseInt(value, 10) || 0;
    else if (key === 'cmdsub') current.cmdSub = value;
    else if (key === 'cmd') current.cmd = value;
    else if (key === 'child') {
      const child = Number.parseInt(value, 10);
      if (Number.isFinite(child)) current.children.push(child);
    }
  }
  return entries.sort((left, right) => left.index - right.index || left.name.localeCompare(right.name));
}

export function parseStaffRoll(input: string): StaffRoll {
  const text = normalizeText(input);
  const entries: StaffRollEntry[] = [];
  let speed = 75;
  let current: StaffRollEntry | null = null;
  let lastComment = '';
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('//')) {
      lastComment = line.slice(2).trim();
      continue;
    }
    if (!line) continue;
    if (line.startsWith('[') && line.endsWith(']')) {
      if (current) entries.push(current);
      current = line.slice(1, -1).toLowerCase() === 'staff'
        ? { tPage: 0, xShift: 0, texV: 0, texH: 0, nextYPos: 0, comment: lastComment }
        : null;
      lastComment = '';
      continue;
    }
    const equals = line.indexOf('=');
    if (equals < 0) continue;
    const key = line.slice(0, equals).trim().toLowerCase();
    const valueText = line.slice(equals + 1).trim();
    const value = Number.parseFloat(valueText);
    if (key === 'speed' && Number.isFinite(value)) {
      speed = value;
    } else if (current) {
      if (key === 'tpage') current.tPage = value;
      else if (key === 'xshift') current.xShift = value;
      else if (key === 'texv') current.texV = value;
      else if (key === 'texh') current.texH = value;
      else if (key === 'nextypos') current.nextYPos = value;
    }
  }
  if (current) entries.push(current);
  return { speed, entries };
}

export interface StoryAssetRef {
  record: AssetManifestRecord | null;
  path: string | null;
  convertedImagePath: string | null;
}

export interface StoryAssetIndex {
  faces: Map<string, StoryAssetRef>;
  names: Map<number, StoryAssetRef>;
  windows: Map<number, StoryAssetRef>;
  sounds: Map<string, StoryAssetRef>;
  music: Map<number, StoryAssetRef>;
  backgrounds: Map<number, StoryAssetRef>;
}

function refFromRecord(record: AssetManifestRecord | null | undefined): StoryAssetRef {
  return {
    record: record ?? null,
    path: record?.path ?? null,
    convertedImagePath: record?.converted_pngs?.[0]?.path ?? null,
  };
}

export function buildStoryAssetIndex(source: ManifestSource): StoryAssetIndex {
  const records = manifestRecords(source);
  const faces = new Map<string, StoryAssetRef>();
  const names = new Map<number, StoryAssetRef>();
  const windows = new Map<number, StoryAssetRef>();
  const sounds = new Map<string, StoryAssetRef>();
  const music = new Map<number, StoryAssetRef>();
  const backgrounds = new Map<number, StoryAssetRef>();
  for (const record of records) {
    const normalized = normalizeManifestPath(record.path);
    const face = /^story\/st_face\/st_face(\d+)_(\d+)\./.exec(normalized);
    if (face) {
      faces.set(`${Number(face[1])}:${Number(face[2])}`, refFromRecord(record));
      continue;
    }
    const name = /^story\/st_name\/st_name00_(\d+)\./.exec(normalized);
    if (name) {
      names.set(Number(name[1]), refFromRecord(record));
      continue;
    }
    const window = /^story\/window\/(?:st_win|window)(\d+)\./.exec(normalized);
    if (window) {
      windows.set(Number(window[1]), refFromRecord(record));
      continue;
    }
    if (record.category === 'audio_ogg' || record.category === 'audio_wav') {
      const base = normalized.slice(normalized.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
      if (base && !sounds.has(base)) sounds.set(base, refFromRecord(record));
    }
    const bgm = /^bgm\/.+?(\d+)$/.exec(normalized.replace(/\.[^.]+$/, ''));
    if (bgm) {
      music.set(Number(bgm[1]), refFromRecord(record));
    }
    const bg = /^bg\/bg(\d+)\.dat$/.exec(normalized);
    if (bg) {
      backgrounds.set(Number(bg[1]), refFromRecord(record));
    }
  }
  return { faces, names, windows, sounds, music, backgrounds };
}

export function storyFacePath(characterNo: number, expression: number): string {
  return `story/st_face/st_face${String(characterNo).padStart(2, '0')}_${String(expression).padStart(2, '0')}`;
}

export function storyNamePath(characterNo: number): string {
  return `story/st_name/st_name00_${String(characterNo).padStart(2, '0')}`;
}

export function storyWindowPath(index: number): string {
  return index === 0 ? 'story/window/st_win00' : `story/window/window${String(index).padStart(2, '0')}`;
}

export function storySoundCandidates(name: string): string[] {
  const cleaned = name.replace(/\.(wav|ogg|adx)$/i, '');
  const candidates = [cleaned];
  if (cleaned.includes('+')) {
    candidates.push(cleaned.replaceAll('+', '_'));
  }
  if (cleaned.endsWith('_')) {
    candidates.push(cleaned.replace(/_+$/, ''));
  }
  if (/_b$|_c$|_m$/.test(cleaned)) {
    candidates.push(cleaned.slice(0, -2));
  }
  return [...new Set(candidates)];
}

export function findStorySound(index: StoryAssetIndex, name: string): StoryAssetRef | null {
  for (const candidate of storySoundCandidates(name)) {
    const found = index.sounds.get(candidate.toLowerCase());
    if (found) return found;
  }
  return null;
}

export function storyWinQuotePath(key: string): string {
  return `story/battle/${key}_win.txt`;
}

export async function loadPreferredText(
  loader: LoaderTextLike,
  path: string,
  precedence: readonly string[] = ARCHIVE_PRECEDENCE,
): Promise<{ text: string; record: AssetManifestRecord; provenance: unknown } | null> {
  const manifest = loader.manifest;
  if (!manifest) return null;
  const byPath = buildManifestPathIndex(manifest);
  const record = findPreferredRecord(byPath, path, precedence);
  if (!record) return null;
  const loaded = await loader.loadText(record);
  return { text: loaded.text, record, provenance: (loaded as { provenance?: unknown }).provenance };
}

export async function loadPreferredImage(
  loader: LoaderTextLike,
  path: string,
  imageIndex = 0,
  precedence: readonly string[] = ARCHIVE_PRECEDENCE,
): Promise<{ bytes: Uint8Array; record: AssetManifestRecord; info?: unknown } | null> {
  const manifest = loader.manifest;
  if (!manifest || typeof loader.loadImagePng !== 'function') return null;
  const byPath = buildManifestPathIndex(manifest);
  const record = findPreferredRecord(byPath, path, precedence);
  if (!record) return null;
  const loaded = await loader.loadImagePng(record, imageIndex) as { bytes: Uint8Array; info?: unknown };
  return { bytes: loaded.bytes, record, info: loaded.info };
}
