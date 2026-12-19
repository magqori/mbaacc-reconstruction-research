import {
  deserializeReplay,
  hashReplayData,
  serializeReplay,
  type FightReplay,
} from './fight-input.js';
import { createBrowserStorage, type StorageLike } from './game-options.js';

export const RECORDS_STORAGE_KEY = 'mbaacc.records.v1';
export const REPLAYS_STORAGE_KEY = 'mbaacc.replays.v1';
export const RECORDS_SCHEMA_VERSION = 1;
export const MAX_RANKING_ROWS = 32;
export const REPLAY_SLOT_COUNT = 16;

export interface RankingRecord {
  id: string;
  name: string;
  characterSlot: number;
  characterKey: string;
  characterName: string;
  difficulty: number;
  score: number;
  wins: number;
  totalTicks: number;
  stageCount: number;
  completedAt: string;
}

export interface RankingInput {
  name: string;
  characterSlot: number;
  characterKey: string;
  characterName: string;
  difficulty: number;
  wins: number;
  totalTicks: number;
  stageCount: number;
  perfectRounds?: number;
  continues?: number;
  completedAt?: string;
}

export interface ReplayListEntry {
  slot: number;
  name: string;
  savedAt: string;
  hash: string;
  characterP1: string;
  characterP2: string;
  stage: string;
  styleP1: number;
  styleP2: number;
  roundsToWin: number;
  roundSeconds: number;
  frameCount: number;
  durationTicks: number;
}

export interface StoredReplay {
  slot: number;
  name: string;
  savedAt: string;
  serialized: string;
}

export interface RecordsExport {
  version: 1;
  rankings: RankingRecord[];
  replays: StoredReplay[];
}

export interface GameRecordsStoreOptions {
  recordsKey?: string;
  replaysKey?: string;
  now?: () => string;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function validateRankingRecord(raw: unknown, index: number): RankingRecord {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`invalid ranking row ${index}`);
  }
  const value = raw as Partial<RankingRecord>;
  const numeric = (field: keyof RankingRecord): number => {
    const candidate = value[field];
    if (typeof candidate !== 'number' || !Number.isFinite(candidate)) {
      throw new Error(`ranking row ${index} field ${String(field)} is invalid`);
    }
    return candidate;
  };
  const text = (field: keyof RankingRecord): string => {
    const candidate = value[field];
    if (typeof candidate !== 'string') {
      throw new Error(`ranking row ${index} field ${String(field)} is invalid`);
    }
    return candidate;
  };
  return {
    id: text('id'),
    name: text('name').slice(0, 32),
    characterSlot: numeric('characterSlot'),
    characterKey: text('characterKey'),
    characterName: text('characterName'),
    difficulty: numeric('difficulty'),
    score: numeric('score'),
    wins: numeric('wins'),
    totalTicks: numeric('totalTicks'),
    stageCount: numeric('stageCount'),
    completedAt: text('completedAt'),
  };
}

function validateStoredReplay(raw: unknown, index: number): StoredReplay {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`invalid replay row ${index}`);
  }
  const value = raw as Partial<StoredReplay>;
  if (
    typeof value.slot !== 'number' || !Number.isInteger(value.slot) ||
    value.slot < 1 || value.slot > REPLAY_SLOT_COUNT ||
    typeof value.name !== 'string' ||
    typeof value.savedAt !== 'string' ||
    typeof value.serialized !== 'string'
  ) {
    throw new Error(`invalid replay row ${index}`);
  }
  deserializeReplay(value.serialized);
  return {
    slot: value.slot,
    name: value.name.slice(0, 48),
    savedAt: value.savedAt,
    serialized: value.serialized,
  };
}

export function calculateArcadeScore(input: {
  difficulty: number;
  wins: number;
  totalTicks: number;
  perfectRounds?: number;
  continues?: number;
}): number {
  const difficulty = clamp(Math.trunc(input.difficulty), 0, 4);
  const wins = Math.max(0, Math.trunc(input.wins));
  const ticks = Math.max(0, Math.trunc(input.totalTicks));
  const perfect = Math.max(0, Math.trunc(input.perfectRounds ?? 0));
  const continues = Math.max(0, Math.trunc(input.continues ?? 0));
  const base = 5000 * (difficulty + 1);
  const winBonus = wins * 1000;
  const timeBonus = Math.max(0, 60000 - Math.floor(ticks / 6));
  const perfectBonus = perfect * 1500;
  const continuePenalty = continues * 2500;
  return Math.max(0, Math.round(base + winBonus + timeBonus + perfectBonus - continuePenalty));
}

export function describeReplay(replay: FightReplay, slot: number, name: string, savedAt: string): ReplayListEntry {
  const frames = replay.frames;
  const durationTicks = frames.length === 0 ? 0 : Math.max(0, frames[frames.length - 1]!.tick - frames[0]!.tick + 1);
  return {
    slot,
    name,
    savedAt,
    hash: replay.hash,
    characterP1: replay.header.p1Character,
    characterP2: replay.header.p2Character,
    stage: replay.header.stage,
    styleP1: replay.header.p1Style,
    styleP2: replay.header.p2Style,
    roundsToWin: replay.header.roundsToWin,
    roundSeconds: replay.header.roundSeconds,
    frameCount: frames.length,
    durationTicks,
  };
}

export class GameRecordsStore {
  storage: StorageLike;
  recordsKey: string;
  replaysKey: string;
  now: () => string;
  rankings: RankingRecord[];
  replays: Map<number, StoredReplay>;
  recovered: boolean;

  constructor(storage: StorageLike = createBrowserStorage(), options: GameRecordsStoreOptions = {}) {
    this.storage = storage;
    this.recordsKey = options.recordsKey ?? RECORDS_STORAGE_KEY;
    this.replaysKey = options.replaysKey ?? REPLAYS_STORAGE_KEY;
    this.now = options.now ?? (() => new Date().toISOString());
    this.rankings = [];
    this.replays = new Map();
    this.recovered = false;
    this.load();
  }

  private load(): void {
    try {
      const rawRecords = this.storage.getItem(this.recordsKey);
      if (rawRecords) {
        const parsed = JSON.parse(rawRecords) as { version?: number; rankings?: unknown[] };
        if (parsed.version === RECORDS_SCHEMA_VERSION && Array.isArray(parsed.rankings)) {
          this.rankings = parsed.rankings.map(validateRankingRecord);
        } else {
          this.recovered = true;
        }
      }
    } catch {
      this.rankings = [];
      this.recovered = true;
    }
    try {
      const rawReplays = this.storage.getItem(this.replaysKey);
      if (rawReplays) {
        const parsed = JSON.parse(rawReplays) as { version?: number; replays?: unknown[] };
        if (parsed.version === RECORDS_SCHEMA_VERSION && Array.isArray(parsed.replays)) {
          for (let index = 0; index < parsed.replays.length; index += 1) {
            const replay = validateStoredReplay(parsed.replays[index], index);
            this.replays.set(replay.slot, replay);
          }
        } else {
          this.recovered = true;
        }
      }
    } catch {
      this.replays = new Map();
      this.recovered = true;
    }
  }

  private saveRankings(): void {
    this.storage.setItem(this.recordsKey, JSON.stringify({
      version: RECORDS_SCHEMA_VERSION,
      rankings: this.rankings,
    }));
  }

  private saveReplays(): void {
    this.storage.setItem(this.replaysKey, JSON.stringify({
      version: RECORDS_SCHEMA_VERSION,
      replays: [...this.replays.values()].sort((left, right) => left.slot - right.slot),
    }));
  }

  addRanking(input: RankingInput): RankingRecord {
    const completedAt = input.completedAt ?? this.now();
    const score = calculateArcadeScore({
      difficulty: input.difficulty,
      wins: input.wins,
      totalTicks: input.totalTicks,
      perfectRounds: input.perfectRounds,
      continues: input.continues,
    });
    const record: RankingRecord = {
      id: `${completedAt}:${input.characterSlot}:${score}:${this.rankings.length}`,
      name: input.name.trim().slice(0, 32) || input.characterName,
      characterSlot: input.characterSlot,
      characterKey: input.characterKey,
      characterName: input.characterName,
      difficulty: clamp(Math.trunc(input.difficulty), 0, 4),
      score,
      wins: Math.max(0, Math.trunc(input.wins)),
      totalTicks: Math.max(0, Math.trunc(input.totalTicks)),
      stageCount: Math.max(0, Math.trunc(input.stageCount)),
      completedAt,
    };
    this.rankings.push(record);
    this.rankings.sort((left, right) => right.score - left.score || left.completedAt.localeCompare(right.completedAt));
    this.rankings = this.rankings.slice(0, MAX_RANKING_ROWS);
    this.saveRankings();
    return record;
  }

  listRankings(): RankingRecord[] {
    return this.rankings.map((record) => ({ ...record }));
  }

  clearRankings(): void {
    this.rankings = [];
    this.saveRankings();
  }

  saveReplay(slot: number, name: string, replay: FightReplay, savedAt?: string): ReplayListEntry {
    if (!Number.isInteger(slot) || slot < 1 || slot > REPLAY_SLOT_COUNT) {
      throw new RangeError(`replay slot must be 1..${REPLAY_SLOT_COUNT}`);
    }
    const serialized = serializeReplay(replay);
    const parsed = deserializeReplay(serialized);
    const expected = hashReplayData(parsed.header, parsed.frames);
    if (expected !== parsed.hash) {
      throw new Error('replay hash validation failed');
    }
    const stored: StoredReplay = {
      slot,
      name: (name || `Replay ${slot}`).trim().slice(0, 48),
      savedAt: savedAt ?? this.now(),
      serialized,
    };
    this.replays.set(slot, stored);
    this.saveReplays();
    return describeReplay(parsed, slot, stored.name, stored.savedAt);
  }

  listReplays(): ReplayListEntry[] {
    const result: ReplayListEntry[] = [];
    for (const stored of [...this.replays.values()].sort((left, right) => left.slot - right.slot)) {
      const replay = deserializeReplay(stored.serialized);
      result.push(describeReplay(replay, stored.slot, stored.name, stored.savedAt));
    }
    return result;
  }

  loadReplay(slot: number): FightReplay | null {
    const stored = this.replays.get(slot);
    if (!stored) return null;
    return deserializeReplay(stored.serialized);
  }

  getReplayName(slot: number): string | null {
    return this.replays.get(slot)?.name ?? null;
  }

  deleteReplay(slot: number): boolean {
    const deleted = this.replays.delete(slot);
    if (deleted) this.saveReplays();
    return deleted;
  }

  nextFreeReplaySlot(): number {
    for (let slot = 1; slot <= REPLAY_SLOT_COUNT; slot += 1) {
      if (!this.replays.has(slot)) return slot;
    }
    return REPLAY_SLOT_COUNT;
  }

  clearAll(): void {
    this.rankings = [];
    this.replays.clear();
    this.saveRankings();
    this.saveReplays();
  }

  exportRecords(): string {
    const document: RecordsExport = {
      version: RECORDS_SCHEMA_VERSION,
      rankings: this.listRankings(),
      replays: [...this.replays.values()]
        .sort((left, right) => left.slot - right.slot)
        .map((stored) => ({ ...stored })),
    };
    return JSON.stringify(document, null, 2);
  }

  importRecords(text: string): void {
    const parsed = JSON.parse(text) as Partial<RecordsExport>;
    if (!parsed || parsed.version !== RECORDS_SCHEMA_VERSION) {
      throw new Error('unsupported records schema version');
    }
    const rankings = Array.isArray(parsed.rankings)
      ? parsed.rankings.map(validateRankingRecord)
      : [];
    const replays = new Map<number, StoredReplay>();
    if (Array.isArray(parsed.replays)) {
      for (let index = 0; index < parsed.replays.length; index += 1) {
        const replay = validateStoredReplay(parsed.replays[index], index);
        replays.set(replay.slot, replay);
      }
    }
    this.rankings = rankings
      .sort((left, right) => right.score - left.score || left.completedAt.localeCompare(right.completedAt))
      .slice(0, MAX_RANKING_ROWS);
    this.replays = replays;
    this.recovered = false;
    this.saveRankings();
    this.saveReplays();
  }
}
