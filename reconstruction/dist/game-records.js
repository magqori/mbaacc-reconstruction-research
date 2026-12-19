import {
  deserializeReplay,
  hashReplayData,
  serializeReplay,
                   
} from './fight-input.js';
import { createBrowserStorage,                  } from './game-options.js';

export const RECORDS_STORAGE_KEY = 'mbaacc.records.v1';
export const REPLAYS_STORAGE_KEY = 'mbaacc.replays.v1';
export const RECORDS_SCHEMA_VERSION = 1;
export const MAX_RANKING_ROWS = 32;
export const REPLAY_SLOT_COUNT = 16;

                                
             
               
                        
                       
                        
                     
                
               
                     
                     
                      
 

                               
               
                        
                       
                        
                     
               
                     
                     
                         
                     
                       
 

                                  
               
               
                  
               
                      
                      
                
                  
                  
                      
                       
                     
                        
 

                               
               
               
                  
                     
 

                                
             
                            
                          
 

                                          
                      
                      
                     
 

function clamp(value        , minimum        , maximum        )         {
  return Math.max(minimum, Math.min(maximum, value));
}

function validateRankingRecord(raw         , index        )                {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`invalid ranking row ${index}`);
  }
  const value = raw                          ;
  const numeric = (field                     )         => {
    const candidate = value[field];
    if (typeof candidate !== 'number' || !Number.isFinite(candidate)) {
      throw new Error(`ranking row ${index} field ${String(field)} is invalid`);
    }
    return candidate;
  };
  const text = (field                     )         => {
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

function validateStoredReplay(raw         , index        )               {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`invalid replay row ${index}`);
  }
  const value = raw                         ;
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

export function calculateArcadeScore(input   
                     
               
                     
                         
                     
 )         {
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

export function describeReplay(replay             , slot        , name        , savedAt        )                  {
  const frames = replay.frames;
  const durationTicks = frames.length === 0 ? 0 : Math.max(0, frames[frames.length - 1] .tick - frames[0] .tick + 1);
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
  storage             ;
  recordsKey        ;
  replaysKey        ;
  now              ;
  rankings                 ;
  replays                           ;
  recovered         ;

  constructor(storage              = createBrowserStorage(), options                          = {}) {
    this.storage = storage;
    this.recordsKey = options.recordsKey ?? RECORDS_STORAGE_KEY;
    this.replaysKey = options.replaysKey ?? REPLAYS_STORAGE_KEY;
    this.now = options.now ?? (() => new Date().toISOString());
    this.rankings = [];
    this.replays = new Map();
    this.recovered = false;
    this.load();
  }

          load()       {
    try {
      const rawRecords = this.storage.getItem(this.recordsKey);
      if (rawRecords) {
        const parsed = JSON.parse(rawRecords)                                              ;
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
        const parsed = JSON.parse(rawReplays)                                             ;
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

          saveRankings()       {
    this.storage.setItem(this.recordsKey, JSON.stringify({
      version: RECORDS_SCHEMA_VERSION,
      rankings: this.rankings,
    }));
  }

          saveReplays()       {
    this.storage.setItem(this.replaysKey, JSON.stringify({
      version: RECORDS_SCHEMA_VERSION,
      replays: [...this.replays.values()].sort((left, right) => left.slot - right.slot),
    }));
  }

  addRanking(input              )                {
    const completedAt = input.completedAt ?? this.now();
    const score = calculateArcadeScore({
      difficulty: input.difficulty,
      wins: input.wins,
      totalTicks: input.totalTicks,
      perfectRounds: input.perfectRounds,
      continues: input.continues,
    });
    const record                = {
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

  listRankings()                  {
    return this.rankings.map((record) => ({ ...record }));
  }

  clearRankings()       {
    this.rankings = [];
    this.saveRankings();
  }

  saveReplay(slot        , name        , replay             , savedAt         )                  {
    if (!Number.isInteger(slot) || slot < 1 || slot > REPLAY_SLOT_COUNT) {
      throw new RangeError(`replay slot must be 1..${REPLAY_SLOT_COUNT}`);
    }
    const serialized = serializeReplay(replay);
    const parsed = deserializeReplay(serialized);
    const expected = hashReplayData(parsed.header, parsed.frames);
    if (expected !== parsed.hash) {
      throw new Error('replay hash validation failed');
    }
    const stored               = {
      slot,
      name: (name || `Replay ${slot}`).trim().slice(0, 48),
      savedAt: savedAt ?? this.now(),
      serialized,
    };
    this.replays.set(slot, stored);
    this.saveReplays();
    return describeReplay(parsed, slot, stored.name, stored.savedAt);
  }

  listReplays()                    {
    const result                    = [];
    for (const stored of [...this.replays.values()].sort((left, right) => left.slot - right.slot)) {
      const replay = deserializeReplay(stored.serialized);
      result.push(describeReplay(replay, stored.slot, stored.name, stored.savedAt));
    }
    return result;
  }

  loadReplay(slot        )                     {
    const stored = this.replays.get(slot);
    if (!stored) return null;
    return deserializeReplay(stored.serialized);
  }

  getReplayName(slot        )                {
    return this.replays.get(slot)?.name ?? null;
  }

  deleteReplay(slot        )          {
    const deleted = this.replays.delete(slot);
    if (deleted) this.saveReplays();
    return deleted;
  }

  nextFreeReplaySlot()         {
    for (let slot = 1; slot <= REPLAY_SLOT_COUNT; slot += 1) {
      if (!this.replays.has(slot)) return slot;
    }
    return REPLAY_SLOT_COUNT;
  }

  clearAll()       {
    this.rankings = [];
    this.replays.clear();
    this.saveRankings();
    this.saveReplays();
  }

  exportRecords()         {
    const document                = {
      version: RECORDS_SCHEMA_VERSION,
      rankings: this.listRankings(),
      replays: [...this.replays.values()]
        .sort((left, right) => left.slot - right.slot)
        .map((stored) => ({ ...stored })),
    };
    return JSON.stringify(document, null, 2);
  }

  importRecords(text        )       {
    const parsed = JSON.parse(text)                          ;
    if (!parsed || parsed.version !== RECORDS_SCHEMA_VERSION) {
      throw new Error('unsupported records schema version');
    }
    const rankings = Array.isArray(parsed.rankings)
      ? parsed.rankings.map(validateRankingRecord)
      : [];
    const replays = new Map                      ();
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
