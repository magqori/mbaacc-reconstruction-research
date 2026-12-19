import {
  defaultKeyConfig,
  formatKeyConfig,
  parseKeyConfig,
  type KeyConfig,
} from './game-content.js';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type OptionValue = number;

export interface GameOptions {
  difficulty: number;
  damageLevel: number;
  winCount: number;
  winCountVs: number;
  timeSpeed: number;
  seVolume: number;
  bgmVolume: number;
  stageAnimation: number;
  charaFilter: number;
  replaySave: number;
  viewFps: number;
  frameSkip: number;
  aspectRatio: number;
  screenFilter: number;
  resolution: number;
  screenMode: number;
}

export type GameOptionKey = keyof GameOptions;

export interface OptionChoice {
  value: number;
  label: string;
}

export interface OptionDefinition {
  key: GameOptionKey;
  infoKey: string;
  label: string;
  group: 'game' | 'audio' | 'display' | 'video';
  defaultValue: number;
  choices: OptionChoice[];
}

export interface ResolutionChoice {
  value: number;
  width: number;
  height: number;
  label: string;
}

export interface OptionsDocument {
  version: 1;
  options: GameOptions;
  keyConfig: KeyConfig;
}

export const VOLUME_MAX = 20;
export const OPTIONS_STORAGE_KEY = 'mbaacc.options.v1';
export const OPTIONS_SCHEMA_VERSION = 1;

export const RESOLUTION_CHOICES: readonly ResolutionChoice[] = Object.freeze([
  { value: 0, width: 640, height: 480, label: '640x480' },
  { value: 1, width: 800, height: 600, label: '800x600' },
  { value: 2, width: 1024, height: 768, label: '1024x768' },
  { value: 3, width: 1280, height: 720, label: '1280x720' },
  { value: 4, width: 1280, height: 800, label: '1280x800' },
  { value: 5, width: 1280, height: 960, label: '1280x960' },
  { value: 6, width: 1366, height: 768, label: '1366x768' },
  { value: 7, width: 1440, height: 900, label: '1440x900' },
  { value: 8, width: 1600, height: 900, label: '1600x900' },
  { value: 9, width: 1600, height: 1200, label: '1600x1200' },
  { value: 10, width: 1680, height: 1050, label: '1680x1050' },
  { value: 11, width: 1920, height: 1080, label: '1920x1080' },
  { value: 12, width: 1920, height: 1200, label: '1920x1200' },
]);

const DIFFICULTY_CHOICES: readonly OptionChoice[] = Object.freeze([
  { value: 0, label: 'EASIEST' },
  { value: 1, label: 'EASY' },
  { value: 2, label: 'NORMAL' },
  { value: 3, label: 'HARD' },
  { value: 4, label: 'HARDEST' },
]);

const DAMAGE_CHOICES: readonly OptionChoice[] = Object.freeze([
  { value: 0, label: 'LOWEST' },
  { value: 1, label: 'LOW' },
  { value: 2, label: 'HIGH' },
  { value: 3, label: 'HIGHEST' },
]);

const WIN_COUNT_CHOICES: readonly OptionChoice[] = Object.freeze([
  { value: 1, label: '1' },
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
]);

const TIMER_CHOICES: readonly OptionChoice[] = Object.freeze([
  { value: 0, label: 'INFINITY' },
  { value: 1, label: 'SLOW' },
  { value: 2, label: 'NORMAL' },
  { value: 3, label: 'FAST' },
  { value: 4, label: 'FASTEST' },
]);

const VOLUME_CHOICES: readonly OptionChoice[] = Object.freeze(
  Array.from({ length: VOLUME_MAX + 1 }, (_, value) => ({
    value,
    label: value === 0 ? 'OFF' : String(value),
  })),
);

const ON_OFF_CHOICES: readonly OptionChoice[] = Object.freeze([
  { value: 0, label: 'OFF' },
  { value: 1, label: 'ON' },
]);

const STAGE_ANIMATION_CHOICES: readonly OptionChoice[] = Object.freeze([
  { value: 0, label: 'OFF' },
  { value: 1, label: 'ON' },
]);

const CHARA_FILTER_CHOICES: readonly OptionChoice[] = Object.freeze([
  { value: 0, label: 'EDGE' },
  { value: 1, label: 'FULL' },
  { value: 2, label: 'LINEAR' },
]);

const REPLAY_SAVE_CHOICES: readonly OptionChoice[] = Object.freeze([
  { value: 0, label: 'MANUAL' },
  { value: 1, label: 'AUTO' },
]);

const FRAME_SKIP_CHOICES: readonly OptionChoice[] = Object.freeze([
  { value: 0, label: 'NORMAL' },
  { value: 1, label: '1/2' },
]);

const ASPECT_CHOICES: readonly OptionChoice[] = Object.freeze([
  { value: 0, label: '4:3' },
  { value: 1, label: '16:9' },
  { value: 2, label: '16:10' },
  { value: 3, label: '5:4' },
  { value: 4, label: '15:9' },
]);

const SCREEN_MODE_CHOICES: readonly OptionChoice[] = Object.freeze([
  { value: 0, label: 'FULL SCREEN' },
  { value: 1, label: 'WINDOW' },
]);

const RESOLUTION_OPTION_CHOICES: readonly OptionChoice[] = Object.freeze(
  RESOLUTION_CHOICES.map((choice) => ({ value: choice.value, label: choice.label })),
);

export const OPTION_DEFINITIONS: readonly OptionDefinition[] = Object.freeze([
  {
    key: 'difficulty', infoKey: 'Difficulty', label: 'DIFFICULTY', group: 'game', defaultValue: 2,
    choices: DIFFICULTY_CHOICES,
  },
  {
    key: 'damageLevel', infoKey: 'DamageLevel', label: 'DAMAGE LEVEL', group: 'game', defaultValue: 1,
    choices: DAMAGE_CHOICES,
  },
  {
    key: 'winCount', infoKey: 'WinCount', label: 'WIN COUNT', group: 'game', defaultValue: 2,
    choices: WIN_COUNT_CHOICES,
  },
  {
    key: 'winCountVs', infoKey: 'WinCount(VS)', label: 'WIN COUNT (VS)', group: 'game', defaultValue: 2,
    choices: WIN_COUNT_CHOICES,
  },
  {
    key: 'timeSpeed', infoKey: 'TimeSpeed', label: 'TIMER SPEED', group: 'game', defaultValue: 2,
    choices: TIMER_CHOICES,
  },
  {
    key: 'seVolume', infoKey: 'SeVolume', label: 'SE VOLUME', group: 'audio', defaultValue: 14,
    choices: VOLUME_CHOICES,
  },
  {
    key: 'bgmVolume', infoKey: 'BgmVolume', label: 'BGM VOLUME', group: 'audio', defaultValue: 14,
    choices: VOLUME_CHOICES,
  },
  {
    key: 'stageAnimation', infoKey: 'StageAnimation', label: 'STAGE ANIMATION', group: 'video', defaultValue: 1,
    choices: STAGE_ANIMATION_CHOICES,
  },
  {
    key: 'charaFilter', infoKey: 'CharaFilter', label: 'CHARACTER FILTER', group: 'video', defaultValue: 2,
    choices: CHARA_FILTER_CHOICES,
  },
  {
    key: 'replaySave', infoKey: 'ReplaySave', label: 'REPLAY SAVE', group: 'game', defaultValue: 0,
    choices: REPLAY_SAVE_CHOICES,
  },
  {
    key: 'viewFps', infoKey: 'ViewFPS', label: 'VIEW FPS', group: 'display', defaultValue: 0,
    choices: ON_OFF_CHOICES,
  },
  {
    key: 'frameSkip', infoKey: 'FrameSkip', label: 'FRAME RATE', group: 'display', defaultValue: 0,
    choices: FRAME_SKIP_CHOICES,
  },
  {
    key: 'aspectRatio', infoKey: 'ASPECT_RATIO', label: 'ASPECT RATIO', group: 'display', defaultValue: 0,
    choices: ASPECT_CHOICES,
  },
  {
    key: 'screenFilter', infoKey: 'SCREEN_FILTER', label: 'SCREEN FILTER', group: 'display', defaultValue: 0,
    choices: ON_OFF_CHOICES,
  },
  {
    key: 'resolution', infoKey: 'Resolution', label: 'RESOLUTION', group: 'display', defaultValue: 1,
    choices: RESOLUTION_OPTION_CHOICES,
  },
  {
    key: 'screenMode', infoKey: 'ScreenMode', label: 'SCREEN MODE', group: 'display', defaultValue: 1,
    choices: SCREEN_MODE_CHOICES,
  },
]);

export const OPTION_DEFINITION_MAP: ReadonlyMap<GameOptionKey, OptionDefinition> = new Map(
  OPTION_DEFINITIONS.map((definition) => [definition.key, definition]),
);

export function createDefaultOptions(): GameOptions {
  const options = {} as GameOptions;
  for (const definition of OPTION_DEFINITIONS) {
    options[definition.key] = definition.defaultValue;
  }
  return options;
}

export function createMemoryStorage(): StorageLike {
  const values = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return values.has(key) ? values.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      values.set(key, String(value));
    },
    removeItem(key: string): void {
      values.delete(key);
    },
  };
}

export function createBrowserStorage(): StorageLike {
  try {
    const storage = (globalThis as any).localStorage;
    if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
      return storage as StorageLike;
    }
  } catch {
    // Accessing localStorage can throw in private or sandboxed windows.
  }
  return createMemoryStorage();
}

export function volumeLevelToGain(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.max(0, Math.min(1, level / VOLUME_MAX));
}

export function validateOptions(raw: unknown): GameOptions {
  const defaults = createDefaultOptions();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('options document must be an object');
  }
  const input = raw as Record<string, unknown>;
  const result = { ...defaults };
  for (const definition of OPTION_DEFINITIONS) {
    if (!(definition.key in input) || input[definition.key] === undefined) {
      continue;
    }
    const value = input[definition.key];
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      throw new Error(`option ${definition.key} must be an integer`);
    }
    if (!definition.choices.some((choice) => choice.value === value)) {
      throw new RangeError(`option ${definition.key} value ${value} is out of range`);
    }
    result[definition.key] = value;
  }
  return result;
}

export function validateKeyConfig(raw: unknown): KeyConfig {
  const fallback = defaultKeyConfig();
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }
  const input = raw as { noKeyboard?: unknown; players?: unknown };
  const result: KeyConfig = {
    noKeyboard: Boolean(input.noKeyboard),
    players: [],
  };
  const list = Array.isArray(input.players) ? input.players : [];
  for (let index = 0; index < 4; index += 1) {
    const source = (list[index] ?? {}) as { num?: unknown; name?: unknown; values?: unknown };
    const num = typeof source.num === 'number' && Number.isInteger(source.num) ? source.num : 0;
    const name = typeof source.name === 'string' ? source.name.slice(0, 255) : '';
    const values: number[] = [];
    const sourceValues = Array.isArray(source.values) ? source.values : [];
    for (let valueIndex = 0; valueIndex < 24; valueIndex += 1) {
      const value = sourceValues[valueIndex];
      if (typeof value !== 'number' || !Number.isInteger(value) || value < -1 || value > 255) {
        values.push(0);
      } else {
        values.push(value);
      }
    }
    result.players.push({ num, name, values });
  }
  return result;
}

export function getOptionDefinition(key: string): OptionDefinition {
  const definition = OPTION_DEFINITION_MAP.get(key as GameOptionKey);
  if (!definition) {
    throw new RangeError(`unknown option: ${key}`);
  }
  return definition;
}

export function getOptionChoiceLabel(key: GameOptionKey, value: number): string {
  const definition = getOptionDefinition(key);
  return definition.choices.find((choice) => choice.value === value)?.label ?? String(value);
}

export function getOptionIndex(key: GameOptionKey, value: number): number {
  const definition = getOptionDefinition(key);
  const index = definition.choices.findIndex((choice) => choice.value === value);
  return index >= 0 ? index : 0;
}

export function cycleOptionValue(key: GameOptionKey, current: number, delta: number): number {
  const definition = getOptionDefinition(key);
  const choices = definition.choices;
  if (choices.length === 0) return current;
  let index = choices.findIndex((choice) => choice.value === current);
  if (index < 0) index = 0;
  const next = ((index + Math.trunc(delta)) % choices.length + choices.length) % choices.length;
  return choices[next]!.value;
}

export function getResolution(choiceIndex: number): ResolutionChoice {
  return RESOLUTION_CHOICES.find((choice) => choice.value === choiceIndex) ?? RESOLUTION_CHOICES[1]!;
}

export function optionsRoundSeconds(options: GameOptions): number {
  switch (options.timeSpeed) {
    case 0: return Number.POSITIVE_INFINITY;
    case 1: return 120;
    case 2: return 99;
    case 3: return 60;
    case 4: return 30;
    default: return 99;
  }
}

export function optionsDamageMultiplier(options: GameOptions): number {
  return [0.5, 0.75, 1, 1.25][options.damageLevel] ?? 1;
}

export class OptionsStore {
  storage: StorageLike;
  storageKey: string;
  options: GameOptions;
  keyConfig: KeyConfig;
  recovered: boolean;

  constructor(storage: StorageLike = createBrowserStorage(), storageKey = OPTIONS_STORAGE_KEY) {
    this.storage = storage;
    this.storageKey = storageKey;
    this.options = createDefaultOptions();
    this.keyConfig = defaultKeyConfig();
    this.recovered = false;
    this.load();
  }

  load(): OptionsDocument {
    let text: string | null = null;
    try {
      text = this.storage.getItem(this.storageKey);
    } catch {
      this.recovered = true;
    }
    if (!text) {
      this.options = createDefaultOptions();
      this.keyConfig = defaultKeyConfig();
      return this.document();
    }
    try {
      const parsed = JSON.parse(text) as Partial<OptionsDocument> & { keyConfigText?: string };
      if (!parsed || parsed.version !== OPTIONS_SCHEMA_VERSION) {
        throw new Error(`unsupported options schema version ${String(parsed?.version)}`);
      }
      this.options = validateOptions(parsed.options);
      if (parsed.keyConfig && typeof parsed.keyConfig === 'object') {
        this.keyConfig = validateKeyConfig(parsed.keyConfig);
      } else if (typeof parsed.keyConfigText === 'string') {
        this.keyConfig = parseKeyConfig(parsed.keyConfigText);
      } else {
        this.keyConfig = defaultKeyConfig();
      }
      this.recovered = false;
    } catch {
      this.options = createDefaultOptions();
      this.keyConfig = defaultKeyConfig();
      this.recovered = true;
    }
    return this.document();
  }

  document(): OptionsDocument {
    return {
      version: OPTIONS_SCHEMA_VERSION,
      options: { ...this.options },
      keyConfig: {
        noKeyboard: this.keyConfig.noKeyboard,
        players: this.keyConfig.players.map((player) => ({
          num: player.num,
          name: player.name,
          values: [...player.values],
        })),
      },
    };
  }

  save(): void {
    this.storage.setItem(this.storageKey, JSON.stringify(this.document()));
  }

  setOption(key: GameOptionKey, value: number): GameOptions {
    const definition = getOptionDefinition(key);
    if (!Number.isInteger(value) || !definition.choices.some((choice) => choice.value === value)) {
      throw new RangeError(`option ${key} value ${value} is out of range`);
    }
    this.options = { ...this.options, [key]: value };
    this.save();
    return { ...this.options };
  }

  cycleOption(key: GameOptionKey, delta: number): number {
    const next = cycleOptionValue(key, this.options[key], delta);
    this.setOption(key, next);
    return next;
  }

  updateOptions(patch: Partial<GameOptions>): GameOptions {
    this.options = validateOptions({ ...this.options, ...patch });
    this.save();
    return { ...this.options };
  }

  reset(): GameOptions {
    this.options = createDefaultOptions();
    this.save();
    return { ...this.options };
  }

  setKeyConfig(config: KeyConfig): KeyConfig {
    this.keyConfig = validateKeyConfig(config);
    this.save();
    return this.keyConfig;
  }

  setKeyBinding(playerIndex: number, valueIndex: number, value: number): KeyConfig {
    if (!Number.isInteger(playerIndex) || playerIndex < 0 || playerIndex >= 4) {
      throw new RangeError(`invalid key-config player ${playerIndex}`);
    }
    if (!Number.isInteger(valueIndex) || valueIndex < 0 || valueIndex >= 24) {
      throw new RangeError(`invalid key-config value ${valueIndex}`);
    }
    if (!Number.isInteger(value) || value < -1 || value > 255) {
      throw new RangeError(`invalid key code ${value}`);
    }
    const players = this.keyConfig.players.map((player) => ({
      num: player.num,
      name: player.name,
      values: [...player.values],
    }));
    players[playerIndex]!.values[valueIndex] = value;
    this.keyConfig = { noKeyboard: this.keyConfig.noKeyboard, players };
    this.save();
    return this.keyConfig;
  }

  exportDocument(pretty = true): string {
    return JSON.stringify(this.document(), null, pretty ? 2 : 0);
  }

  exportKeyConfigText(): string {
    return formatKeyConfig(this.keyConfig);
  }

  importDocument(text: string): OptionsDocument {
    const parsed = JSON.parse(text);
    this.options = validateOptions(parsed.options ?? parsed);
    if (parsed.keyConfig) {
      this.keyConfig = validateKeyConfig(parsed.keyConfig);
    }
    this.recovered = false;
    this.save();
    return this.document();
  }
}
