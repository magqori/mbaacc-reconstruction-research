import {
  FIGHT_DEFAULT_ROUND_SECONDS,
  FIGHT_DEFAULT_ROUNDS_TO_WIN,
  FIGHT_DEFAULT_STAGE_LEFT,
  FIGHT_DEFAULT_STAGE_RIGHT,
  FIGHT_GROUND_Y,
  FIGHT_MAX_HP,
  FIGHT_POSITION_SCALE,
  FIGHT_TICK_RATE,
  canAttackPosture,
  postureIndexFromAirState,
  resolveHitReaction,
  resolveHitstopFrames,
  selectHitReactionId,
  selectReactionEntry,
  type FightConfig,
  type FighterPosture,
  type HitReaction,
  type HitReactionEntry,
  type MoonStyleConfig,
  type KnockbackVector,
} from './fight-config.js';
import {
  ARC_DEFAULT_MOVE_MAP,
  INPUT_BUTTON,
  InputBuffer,
  isBackDirection,
  isDownDirection,
  makeInput,
  resolveMoveInput,
  type FightInput,
  type MoveKind,
  type MoveMap,
} from './fight-input.js';
import {
  ScriptVm,
  scaledRect,
  type CompiledAnimation,
  type CompiledAttack,
  type CompiledCharacter,
  type CompiledRect,
  type CompiledStateBlock,
} from './fight-script.js';

export interface StageBounds {
  left: number;
  right: number;
  groundY: number;
}

export interface FightRules {
  tickRate: number;
  roundSeconds: number;
  roundsToWin: number;
  introTicks: number;
  koTicks: number;
  roundEndTicks: number;
  resetMeterOnRound: boolean;
}

export const DEFAULT_FIGHT_RULES: FightRules = {
  tickRate: FIGHT_TICK_RATE,
  roundSeconds: FIGHT_DEFAULT_ROUND_SECONDS,
  roundsToWin: FIGHT_DEFAULT_ROUNDS_TO_WIN,
  introTicks: 60,
  koTicks: 45,
  roundEndTicks: 90,
  resetMeterOnRound: false,
};

export const DEFAULT_STAGE_BOUNDS: StageBounds = {
  left: FIGHT_DEFAULT_STAGE_LEFT,
  right: FIGHT_DEFAULT_STAGE_RIGHT,
  groundY: FIGHT_GROUND_Y,
};

export type RoundPhase = 'intro' | 'fighting' | 'ko' | 'roundEnd' | 'matchEnd';

export interface FighterSetup {
  character: CompiledCharacter;
  styleIndex?: number;
  name?: string;
  startAnimation?: number;
  moveMap?: MoveMap;
  maxHp?: number;
}

export interface FightSimulationOptions {
  p1: FighterSetup;
  p2: FighterSetup;
  config: FightConfig;
  rules?: Partial<FightRules>;
  stage?: Partial<StageBounds>;
  moveMap?: MoveMap;
}

export interface FighterSnapshot {
  index: number;
  name: string;
  x: number;
  y: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  redHp: number;
  meter: number;
  guardGauge: number;
  guardQuality: number;
  guardBroken: boolean;
  guardBreakTimer: number;
  heatMode: number;
  heatTimer: number;
  stun: number;
  hitstop: number;
  grounded: boolean;
  airState: number;
  animationId: number;
  stateIndex: number;
  frame: number;
  currentKind: MoveKind | null;
  hitCount: number;
  comboDamage: number;
  floatPct: number;
  ko: boolean;
}

export interface FightEvent {
  type: 'hit' | 'guard' | 'ko' | 'timeout' | 'roundEnd' | 'land' | 'wall' | 'heat' | 'guardBreak';
  tick: number;
  attacker?: number;
  defender?: number;
  damage?: number;
  redDamage?: number;
  hitstop?: number;
  reactionId?: number;
}

export interface FightSimulationSnapshot {
  tick: number;
  round: number;
  phase: RoundPhase;
  roundTimer: number;
  roundEndTicksLeft: number;
  wins: [number, number];
  winner: number | null;
  draw: boolean;
  matchWinner: number | null;
  matchDraw: boolean;
  stage: StageBounds;
  fighters: [FighterSnapshot, FighterSnapshot];
  events: FightEvent[];
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

export class FighterSim {
  readonly index: number;
  readonly character: CompiledCharacter;
  readonly name: string;
  readonly styleIndex: number;
  readonly style: MoonStyleConfig;
  readonly config: FightConfig;
  readonly moveMap: MoveMap;
  readonly vm: ScriptVm;
  readonly inputBuffer: InputBuffer;
  readonly maxHp: number;

  facing: 1 | -1;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  xDisp: number;
  yDisp: number;
  xAccel: number;
  yAccel: number;
  xLimit: number;
  pendingX: number;
  pendingY: number;
  pendingAddX: number;
  pendingAddY: number;
  hasPendingKnockback: boolean;

  hp: number;
  redHp: number;
  meter: number;
  guardGauge: number;
  guardQuality: number;
  guardQualityTimer: number;
  guardGaugeStop: number;
  guardHealFrames: number;
  heatMode: number;
  heatTimer: number;
  heatMaxTimer: number;
  stun: number;
  hitstop: number;
  ukemiTime: number;
  hitCount: number;
  comboDamage: number;
  floatPct: number;
  guardBroken: boolean;
  guardBreakTimer: number;
  grounded: boolean;
  airState: number;
  currentKind: MoveKind | null;
  wins: number;
  ko: boolean;
  lastHitBy: number | null;
  lastHitFrame: number;
  invulnerable: number;
  reactionId: number;
  reactionVecTime: number;
  reactionFlags: number;
  attackKey: string;
  attackHitTargets: Set<number>;

  constructor(
    index: number,
    setup: FighterSetup,
    config: FightConfig,
    defaultMoveMap: MoveMap,
  ) {
    this.index = index;
    this.character = setup.character;
    this.name = setup.name ?? setup.character.header;
    this.styleIndex = setup.styleIndex ?? 0;
    const style = config.styles[this.styleIndex];
    if (!style) {
      throw new RangeError(`style index ${this.styleIndex} is out of range`);
    }
    this.style = style;
    this.config = config;
    this.moveMap = setup.moveMap ?? defaultMoveMap;
    this.maxHp = setup.maxHp ?? FIGHT_MAX_HP;
    this.vm = new ScriptVm(this.character, setup.startAnimation ?? 0);
    this.inputBuffer = new InputBuffer(120);
    this.facing = 1;
    this.x = 0;
    this.y = 0;
    this.prevX = 0;
    this.prevY = 0;
    this.xDisp = 0;
    this.yDisp = 0;
    this.xAccel = 0;
    this.yAccel = 0;
    this.xLimit = 0;
    this.pendingX = 0;
    this.pendingY = 0;
    this.pendingAddX = 0;
    this.pendingAddY = 0;
    this.hasPendingKnockback = false;
    this.hp = this.maxHp;
    this.redHp = this.maxHp;
    this.meter = 0;
    this.guardGauge = style.ggMaxVal;
    this.guardQuality = 0;
    this.guardQualityTimer = 0;
    this.guardGaugeStop = 0;
    this.guardHealFrames = 0;
    this.heatMode = 0;
    this.heatTimer = 0;
    this.heatMaxTimer = 0;
    this.stun = 0;
    this.hitstop = 0;
    this.ukemiTime = 0;
    this.hitCount = 0;
    this.comboDamage = 0;
    this.floatPct = 100;
    this.guardBroken = false;
    this.guardBreakTimer = 0;
    this.grounded = true;
    this.airState = 0;
    this.currentKind = 'idle';
    this.wins = 0;
    this.ko = false;
    this.lastHitBy = null;
    this.lastHitFrame = -1;
    this.invulnerable = 0;
    this.reactionId = -1;
    this.reactionVecTime = 0;
    this.reactionFlags = 0;
    this.attackKey = '';
    this.attackHitTargets = new Set();
  }

  get styleGgMax(): number {
    return this.style.ggMaxVal;
  }

  resetForRound(startX: number, startY: number, facing: 1 | -1, preserveMeter: boolean): void {
    const keptMeter = preserveMeter ? this.meter : 0;
    this.facing = facing;
    this.x = startX;
    this.y = startY;
    this.prevX = startX;
    this.prevY = startY;
    this.xDisp = 0;
    this.yDisp = 0;
    this.xAccel = 0;
    this.yAccel = 0;
    this.xLimit = 0;
    this.pendingX = 0;
    this.pendingY = 0;
    this.pendingAddX = 0;
    this.pendingAddY = 0;
    this.hasPendingKnockback = false;
    this.hp = this.maxHp;
    this.redHp = this.maxHp;
    this.meter = clamp(keptMeter, 0, this.style.magicCircuitMax);
    this.guardGauge = this.style.ggMaxVal;
    this.guardQuality = 0;
    this.guardQualityTimer = 0;
    this.guardGaugeStop = 0;
    this.guardHealFrames = 0;
    this.heatMode = 0;
    this.heatTimer = 0;
    this.heatMaxTimer = 0;
    this.stun = 0;
    this.hitstop = 0;
    this.ukemiTime = 0;
    this.hitCount = 0;
    this.comboDamage = 0;
    this.floatPct = 100;
    this.guardBroken = false;
    this.guardBreakTimer = 0;
    this.grounded = true;
    this.airState = 0;
    this.currentKind = 'idle';
    this.ko = false;
    this.lastHitBy = null;
    this.lastHitFrame = -1;
    this.invulnerable = 0;
    this.reactionId = -1;
    this.reactionVecTime = 0;
    this.reactionFlags = 0;
    this.attackKey = '';
    this.attackHitTargets.clear();
    this.inputBuffer.clear();
    this.vm.enterAnimation(this.moveMap.idle, 0);
  }

  worldRect(rect: CompiledRect, spriteGroup: number): CompiledRect {
    const scaled = scaledRect(rect, spriteGroup, this.facing);
    return {
      x1: this.x + scaled.x1,
      y1: this.y + scaled.y1,
      x2: this.x + scaled.x2,
      y2: this.y + scaled.y2,
    };
  }

  hurtboxRects(): CompiledRect[] {
    const block = this.vm.stateBlock;
    if (!block) {
      return [];
    }
    const output: CompiledRect[] = [];
    for (let index = 1; index < block.hurtboxes.length; index += 1) {
      const rect = block.hurtboxes[index];
      if (rect) {
        output.push(this.worldRect(rect, block.spriteGroup));
      }
    }
    if (output.length === 0 && block.hurtboxes[0]) {
      output.push(this.worldRect(block.hurtboxes[0]!, block.spriteGroup));
    }
    return output;
  }

  hitboxRects(): CompiledRect[] {
    const block = this.vm.stateBlock;
    if (!block || !block.attack) {
      return [];
    }
    const output: CompiledRect[] = [];
    for (const rect of block.hitboxes) {
      if (rect) {
        output.push(this.worldRect(rect, block.spriteGroup));
      }
    }
    return output;
  }

  pushboxRect(): CompiledRect {
    const block = this.vm.stateBlock;
    if (block?.hurtboxes[9]) {
      return this.worldRect(block.hurtboxes[9]!, block.spriteGroup);
    }
    const height = this.airState === 2 ? 64 : this.airState === 1 ? 80 : 96;
    const halfWidth = 24;
    const scale = FIGHT_POSITION_SCALE;
    return {
      x1: this.x - halfWidth * scale,
      y1: this.y - height * scale,
      x2: this.x + halfWidth * scale,
      y2: this.y,
    };
  }

  applyStateEntry(block: CompiledStateBlock): void {
    if (block.motion) {
      const flags = block.motion.flags;
      if ((flags & 0xf0) === 0x10) {
        this.xDisp = 0;
        this.xAccel = 0;
        this.xLimit = 0;
      }
      if ((flags & 0xf0) !== 0) {
        this.xDisp += block.motion.xImpulse * this.facing;
        this.xAccel = block.motion.xAccel * this.facing;
        this.xLimit = block.xLimit * this.facing;
      }
      if ((flags & 0x0f) === 1) {
        this.yDisp = 0;
        this.yAccel = 0;
      }
      if ((flags & 0x0f) !== 0) {
        this.yDisp += block.motion.yImpulse;
        this.yAccel = block.motion.yAccel;
      }
    }
    if (block.hasAs) {
      this.airState = block.airState;
    }
    if (this.hasPendingKnockback) {
      this.xDisp += this.pendingX;
      if (this.pendingAddX !== 0) {
        this.xAccel = this.pendingAddX;
      }
      this.yDisp += this.pendingY;
      if (this.pendingAddY !== 0) {
        this.yAccel = this.pendingAddY;
      }
      this.hasPendingKnockback = false;
    }
  }

  applyTimers(): void {
    if (this.guardQualityTimer > 0) {
      this.guardQualityTimer -= 1;
    } else if (this.guardQuality > 0) {
      this.guardQuality = Math.max(0, this.guardQuality - this.style.gqRecoverVal);
    }
    if (this.guardBreakTimer > 0) {
      this.guardBreakTimer -= 1;
      if (this.guardBreakTimer === 0) {
        this.guardBroken = false;
        this.guardGauge = this.style.ggMaxVal;
      }
    }
    if (this.guardGaugeStop > 0) {
      this.guardGaugeStop -= 1;
    } else if (this.guardGauge < this.style.ggMaxVal) {
      this.guardHealFrames += 1;
      const heal = this.style.ggHealVal + this.style.ggHealPlusVal * Math.min(600, this.guardHealFrames);
      this.guardGauge = Math.min(this.style.ggMaxVal, this.guardGauge + heal);
    }
    if (this.heatTimer > 0) {
      if (this.heatTimer % 60 === 0) {
        const recovery = this.heatMode === 2 ? this.style.bloodHeatHpPlus : this.style.heatHpPlus;
        if (recovery > 0) {
          this.hp = Math.min(this.redHp, this.hp + recovery);
        }
      }
      this.heatTimer -= 1;
      if (this.heatTimer === 0) {
        this.heatMode = 0;
        this.heatMaxTimer = 0;
      }
    }
    if (this.meter >= this.style.magicCircuitMax && this.heatMode === 0) {
      this.activateHeat();
    }
  }

  activateHeat(): void {
    this.heatMode = this.style.sparkType === 0 ? 2 : 1;
    this.heatTimer = 600;
    this.heatMaxTimer = 600;
    const spent = this.style.sparkType === 1
      ? Math.floor(this.style.magicCircuitMax / 3)
      : 10000;
    this.meter = Math.max(0, this.meter - spent);
  }

  gainMeter(amount: number): void {
    if (!Number.isFinite(amount) || amount === 0) {
      return;
    }
    this.meter = clamp(
      this.meter + Math.trunc(amount),
      0,
      this.style.magicCircuitMax,
    );
    if (this.meter >= this.style.magicCircuitMax && this.heatMode === 0) {
      this.activateHeat();
    }
  }

  setReaction(
    reaction: HitReaction,
    entry: HitReactionEntry,
    guarding: boolean,
    attacker: FighterSim,
    hitstopFrames: number,
  ): void {
    const towardAttacker: 1 | -1 = attacker.x < this.x ? -1 : attacker.x > this.x ? 1 : (attacker.facing === 1 ? -1 : 1);
    this.facing = towardAttacker;
    this.stun = entry.time >= 0 ? entry.time : 20;
    this.hitstop = Math.max(0, hitstopFrames);
    this.reactionId = reaction.id;
    this.reactionVecTime = entry.vecTime;
    this.reactionFlags = entry.flags;
    this.ukemiTime = reaction.ukemiTime;
    this.attackKey = '';
    this.attackHitTargets.clear();
    const animationId = guarding ? entry.guardAni : entry.hitAni;
    this.vm.enterAnimation(animationId, 0);
    this.currentKind = guarding ? 'guard' : 'hit';
    const vector: KnockbackVector = this.config.knockbackVectors.get(entry.vecNum) ?? {
      id: entry.vecNum,
      x: 0,
      y: 0,
      addX: 0,
      addY: 0,
    };
    const direction = attacker.facing;
    this.pendingX = vector.x * direction;
    this.pendingY = vector.y;
    this.pendingAddX = vector.addX * direction;
    this.pendingAddY = vector.addY;
    this.hasPendingKnockback = true;
    this.lastHitBy = attacker.index;
  }

  updatePhysics(
    block: CompiledStateBlock,
    moveMap: MoveMap,
    stage: StageBounds,
  ): { landed: boolean; wallHit: boolean } {
    void block;
    const wasGrounded = this.grounded;
    this.prevX = this.x;
    this.prevY = this.y;
    this.xDisp += this.xAccel;
    this.yDisp += this.yAccel;
    let stepX = this.xDisp;
    let stepY = this.yDisp;
    if (this.xLimit !== 0) {
      const nextX = this.x + stepX;
      const crossing = (this.x < this.xLimit && nextX >= this.xLimit) ||
        (this.x > this.xLimit && nextX <= this.xLimit);
      if (crossing) {
        stepX = this.xLimit - this.x;
        this.xDisp = 0;
        this.xAccel = 0;
      }
    }
    this.x += stepX;
    this.y += stepY;
    let landed = false;
    let wallHit = false;
    if (this.y > stage.groundY && stepY !== 0) {
      const span = this.y - this.prevY;
      const t = span === 0 ? 0 : clamp((stage.groundY - this.prevY) / span, 0, 1);
      this.x = Math.round(this.prevX + (this.x - this.prevX) * t);
      this.y = stage.groundY;
      landed = true;
      this.yDisp = 0;
      this.yAccel = 0;
      this.airState = 0;
      if (this.currentKind !== 'hit' && this.currentKind !== 'guard') {
        if (!wasGrounded && this.character.byId.has(moveMap.landing)) {
          this.currentKind = 'idle';
          this.vm.enterAnimation(moveMap.landing, 0);
        }
      }
    }
    if (this.x < stage.left) {
      this.x = stage.left;
      wallHit = true;
      if (this.xDisp < 0) {
        this.xDisp = 0;
        this.xAccel = 0;
      }
    } else if (this.x > stage.right) {
      this.x = stage.right;
      wallHit = true;
      if (this.xDisp > 0) {
        this.xDisp = 0;
        this.xAccel = 0;
      }
    }
    this.grounded = this.y === stage.groundY && this.yDisp >= 0;
    if (this.y < stage.groundY) {
      this.grounded = false;
    }
    return { landed, wallHit };
  }
}

function rectsOverlap(left: CompiledRect, right: CompiledRect): boolean {
  return left.x1 < right.x2 &&
    right.x1 < left.x2 &&
    left.y1 < right.y2 &&
    right.y1 < left.y2;
}

export interface HitCandidate {
  attackerIndex: number;
  defenderIndex: number;
  attack: CompiledAttack;
  block: CompiledStateBlock;
  overlap: CompiledRect;
}

function selectRatio(
  ratios: { bloodHeat: number; heat: number; max: number },
  heatMode: number,
): number {
  if (heatMode === 2) {
    return ratios.bloodHeat;
  }
  if (heatMode === 1) {
    return ratios.heat;
  }
  return ratios.max;
}

export class FightSimulation {
  readonly config: FightConfig;
  readonly rules: FightRules;
  readonly stage: StageBounds;
  readonly moveMap: MoveMap;
  readonly fighters: [FighterSim, FighterSim];

  tick: number;
  round: number;
  phase: RoundPhase;
  roundTimer: number;
  introTicksLeft: number;
  koTicksLeft: number;
  roundEndTicksLeft: number;
  wins: [number, number];
  winner: number | null;
  draw: boolean;
  roundResultReason: 'ko' | 'timeout' | 'doubleKo' | null;
  matchWinner: number | null;
  matchDraw: boolean;
  events: FightEvent[];

  constructor(options: FightSimulationOptions) {
    this.config = options.config;
    this.rules = {
      ...DEFAULT_FIGHT_RULES,
      ...(options.rules ?? {}),
    };
    if (!Number.isFinite(this.rules.tickRate) || this.rules.tickRate <= 0) {
      throw new RangeError(`invalid tick rate ${this.rules.tickRate}`);
    }
    if (!Number.isSafeInteger(this.rules.roundsToWin) || this.rules.roundsToWin < 1) {
      throw new RangeError(`invalid roundsToWin ${this.rules.roundsToWin}`);
    }
    this.stage = {
      ...DEFAULT_STAGE_BOUNDS,
      ...(options.stage ?? {}),
    };
    if (this.stage.right <= this.stage.left) {
      throw new RangeError('stage.right must be greater than stage.left');
    }
    this.moveMap = options.moveMap ?? ARC_DEFAULT_MOVE_MAP;
    this.fighters = [
      new FighterSim(0, options.p1, this.config, this.moveMap),
      new FighterSim(1, options.p2, this.config, this.moveMap),
    ];
    this.tick = 0;
    this.round = 1;
    this.phase = 'intro';
    this.roundTimer = 0;
    this.introTicksLeft = 0;
    this.koTicksLeft = 0;
    this.roundEndTicksLeft = 0;
    this.wins = [0, 0];
    this.winner = null;
    this.draw = false;
    this.roundResultReason = null;
    this.matchWinner = null;
    this.matchDraw = false;
    this.events = [];
    this.resetMatch();
  }

  resetMatch(): void {
    this.tick = 0;
    this.round = 1;
    this.wins = [0, 0];
    this.winner = null;
    this.draw = false;
    this.roundResultReason = null;
    this.matchWinner = null;
    this.matchDraw = false;
    this.events = [];
    this.fighters[0].wins = 0;
    this.fighters[1].wins = 0;
    this.startRound(false);
  }

  startRound(preserveMeter: boolean): void {
    const center = Math.round((this.stage.left + this.stage.right) / 2);
    const spacing = 94 * FIGHT_POSITION_SCALE;
    this.phase = this.rules.introTicks > 0 ? 'intro' : 'fighting';
    this.introTicksLeft = Math.max(0, Math.trunc(this.rules.introTicks));
    this.roundTimer = Math.max(1, Math.round(this.rules.roundSeconds * this.rules.tickRate));
    this.koTicksLeft = 0;
    this.roundEndTicksLeft = 0;
    this.winner = null;
    this.draw = false;
    this.roundResultReason = null;
    this.fighters[0].resetForRound(center - Math.round(spacing / 2), this.stage.groundY, 1, preserveMeter);
    this.fighters[1].resetForRound(center + Math.round(spacing / 2), this.stage.groundY, -1, preserveMeter);
    for (const fighter of this.fighters) {
      const block = fighter.vm.ensureEntered();
      if (block) {
        fighter.applyStateEntry(block);
      }
    }
  }

  step(inputs: readonly [FightInput, FightInput]): FightSimulationSnapshot {
    if (!Array.isArray(inputs) || inputs.length !== 2) {
      throw new RangeError('fight step requires exactly two player inputs');
    }
    this.events = [];
    this.tick += 1;
    const p1Input = makeInput(inputs[0].direction, inputs[0].buttons);
    const p2Input = makeInput(inputs[1].direction, inputs[1].buttons);
    this.fighters[0].inputBuffer.push(p1Input, this.tick);
    this.fighters[1].inputBuffer.push(p2Input, this.tick);

    if (this.phase === 'intro') {
      this.stepNonCombat();
      this.introTicksLeft -= 1;
      if (this.introTicksLeft <= 0) {
        this.introTicksLeft = 0;
        this.phase = 'fighting';
      }
    } else if (this.phase === 'fighting') {
      this.roundTimer = Math.max(0, this.roundTimer - 1);
      this.updateFighter(this.fighters[0], this.fighters[1], true);
      this.updateFighter(this.fighters[1], this.fighters[0], true);
      this.resolvePushboxes();
      const hits = this.detectHits();
      for (const hit of hits) {
        this.applyHit(hit);
      }
      this.updateKoFlags();
      if (this.fighters[0].hp <= 0 || this.fighters[1].hp <= 0) {
        this.resolveKo();
      } else if (this.roundTimer <= 0) {
        this.resolveTimeout();
      }
    } else if (this.phase === 'ko') {
      this.stepNonCombat();
      this.koTicksLeft -= 1;
      if (this.koTicksLeft <= 0) {
        this.koTicksLeft = 0;
        this.phase = 'roundEnd';
        this.roundEndTicksLeft = Math.max(0, Math.trunc(this.rules.roundEndTicks));
      }
    } else if (this.phase === 'roundEnd') {
      this.stepNonCombat();
      this.roundEndTicksLeft -= 1;
      if (this.roundEndTicksLeft <= 0) {
        this.roundEndTicksLeft = 0;
        this.finalizeRound();
      }
    }
    this.advanceTimelines();
    return this.snapshot();
  }

  private advanceTimelines(): void {
    for (const fighter of this.fighters) {
      const transition = fighter.vm.advanceTick();
      if (transition && transition.kind === 'finish') {
        if (fighter.currentKind === 'attack' || fighter.currentKind === 'jump') {
          fighter.currentKind = null;
        }
      }
    }
  }

  private stepNonCombat(): void {
    for (const fighter of this.fighters) {
      if (fighter.hitstop > 0) {
        fighter.hitstop -= 1;
        continue;
      }
      fighter.applyTimers();
      if (fighter.stun > 0) {
        fighter.stun -= 1;
      }
      const wasEntered = fighter.vm.entered;
      const block = fighter.vm.ensureEntered();
      if (block && !wasEntered) {
        fighter.applyStateEntry(block);
      }
      if (block) {
        fighter.updatePhysics(block, this.moveMap, this.stage);
      }
    }
  }

  private characterHasAnimation(fighter: FighterSim, animationId: number): boolean {
    return fighter.character.byId.has(animationId);
  }

  private updateFighter(fighter: FighterSim, opponent: FighterSim, allowInput: boolean): void {
    if (fighter.hitstop > 0) {
      fighter.hitstop -= 1;
      return;
    }
    fighter.applyTimers();
    if (fighter.invulnerable > 0) {
      fighter.invulnerable -= 1;
    }
    if (fighter.stun > 0) {
      fighter.stun -= 1;
      if (fighter.stun === 0 && (fighter.currentKind === 'hit' || fighter.currentKind === 'guard')) {
        if (fighter.currentKind === 'hit') {
          fighter.hitCount = 0;
          fighter.comboDamage = 0;
          fighter.floatPct = 100;
        }
        fighter.currentKind = null;
        if (fighter.grounded) {
          const latest = fighter.inputBuffer.latest();
          const idleId = latest && isDownDirection(latest.direction)
            ? this.moveMap.crouch
            : this.moveMap.idle;
          fighter.vm.enterAnimation(this.characterHasAnimation(fighter, idleId) ? idleId : this.moveMap.idle, 0);
        }
      }
    }
    if (allowInput && fighter.stun === 0) {
      this.updateActionSelection(fighter, opponent);
    }
    const wasEntered = fighter.vm.entered;
    const block = fighter.vm.ensureEntered();
    if (block && !wasEntered) {
      fighter.applyStateEntry(block);
    }
    if (block) {
      const physics = fighter.updatePhysics(block, this.moveMap, this.stage);
      if (physics.landed) {
        this.events.push({ type: 'land', tick: this.tick, defender: fighter.index });
      }
      if (physics.wallHit) {
        this.events.push({ type: 'wall', tick: this.tick, defender: fighter.index });
      }
    }
  }

  private updateActionSelection(fighter: FighterSim, opponent: FighterSim): void {
    const latest = fighter.inputBuffer.latest();
    if (
      fighter.grounded &&
      (fighter.currentKind === 'idle' || fighter.currentKind === null || fighter.currentKind === 'walk' || fighter.currentKind === 'crouch') &&
      opponent.x !== fighter.x
    ) {
      fighter.facing = opponent.x > fighter.x ? 1 : -1;
    }
    if (fighter.currentKind === 'guard') {
      const shieldHeld = latest !== null && (latest.buttons & INPUT_BUTTON.D) !== 0;
      const backHeld = latest !== null && isBackDirection(latest.direction, fighter.facing);
      if (!shieldHeld && !backHeld && fighter.stun === 0) {
        fighter.currentKind = null;
        fighter.vm.enterAnimation(this.moveMap.idle, 0);
      }
      return;
    }
    if (fighter.currentKind === 'attack') {
      const finished = fighter.vm.finished || fighter.vm.animationId === this.moveMap.idle;
      if (!finished) {
        return;
      }
      fighter.currentKind = null;
    }
    if (fighter.currentKind === 'jump' && fighter.grounded) {
      fighter.currentKind = null;
    }
    const resolved = resolveMoveInput(fighter.inputBuffer, fighter.facing, this.moveMap, {
      grounded: fighter.grounded,
      currentKind: fighter.currentKind,
      allowGuard: true,
    });
    if (!resolved) {
      if (
        (fighter.currentKind === 'walk' || fighter.currentKind === 'crouch') &&
        fighter.grounded &&
        latest !== null &&
        !isDownDirection(latest.direction)
      ) {
        fighter.currentKind = 'idle';
        fighter.vm.enterAnimation(this.moveMap.idle, 0);
      }
      return;
    }
    const available = this.characterHasAnimation(fighter, resolved.animationId);
    if (resolved.kind === 'attack') {
      fighter.currentKind = 'attack';
      if (available) {
        fighter.vm.enterAnimation(resolved.animationId, 0);
      }
      return;
    }
    if (resolved.kind === 'guard') {
      fighter.currentKind = 'guard';
      if (available) {
        fighter.vm.enterAnimation(resolved.animationId, 0);
      }
      return;
    }
    if (resolved.kind === 'jump') {
      if (!fighter.grounded) {
        return;
      }
      fighter.currentKind = 'jump';
      fighter.grounded = false;
      fighter.airState = 1;
      if (available) {
        fighter.vm.enterAnimation(resolved.animationId, 0);
      }
      return;
    }
    if (resolved.kind === 'walk') {
      if (fighter.currentKind !== 'walk' || fighter.vm.animationId !== resolved.animationId) {
        fighter.currentKind = 'walk';
        if (available) {
          fighter.vm.enterAnimation(resolved.animationId, 0);
        }
      }
      return;
    }
    if (resolved.kind === 'crouch') {
      if (fighter.currentKind !== 'crouch' || fighter.vm.animationId !== resolved.animationId) {
        fighter.currentKind = 'crouch';
        if (available) {
          fighter.vm.enterAnimation(resolved.animationId, 0);
        }
      }
      return;
    }
    if (resolved.kind === 'idle') {
      if (fighter.currentKind !== 'idle' || fighter.vm.animationId !== resolved.animationId) {
        fighter.currentKind = 'idle';
        if (available) {
          fighter.vm.enterAnimation(resolved.animationId, 0);
        }
      }
    }
  }

  private resolvePushboxes(): void {
    const left = this.fighters[0];
    const right = this.fighters[1];
    const leftBox = left.pushboxRect();
    const rightBox = right.pushboxRect();
    if (!rectsOverlap(leftBox, rightBox)) {
      return;
    }
    if ((left.reactionFlags & 8) !== 0 || (right.reactionFlags & 8) !== 0) {
      return;
    }
    const overlapX = Math.min(leftBox.x2, rightBox.x2) - Math.max(leftBox.x1, rightBox.x1);
    if (overlapX <= 0) {
      return;
    }
    const leftAtWall = left.x <= this.stage.left;
    const rightAtWall = right.x >= this.stage.right;
    if (leftAtWall && rightAtWall) {
      return;
    }
    if (leftAtWall) {
      right.x += overlapX;
    } else if (rightAtWall) {
      left.x -= overlapX;
    } else {
      const half = Math.ceil(overlapX / 2);
      left.x -= half;
      right.x += overlapX - half;
    }
    left.x = clamp(left.x, this.stage.left, this.stage.right);
    right.x = clamp(right.x, this.stage.left, this.stage.right);
  }

  private postureOf(fighter: FighterSim): FighterPosture {
    if (fighter.airState === 1 || fighter.airState === 2) {
      return fighter.airState;
    }
    if (!fighter.grounded && fighter.y < this.stage.groundY) {
      return 1;
    }
    return 0;
  }

  private detectHits(): HitCandidate[] {
    const hits: HitCandidate[] = [];
    for (let attackerIndex = 0; attackerIndex < 2; attackerIndex += 1) {
      const attacker = this.fighters[attackerIndex]!;
      const defender = this.fighters[1 - attackerIndex]!;
      if (attacker.ko || attacker.hitstop > 0 || attacker.stun > 0) {
        continue;
      }
      const block = attacker.vm.stateBlock;
      const attackKey = `${attacker.vm.animationId}:${attacker.vm.stateIndex}:${block?.sourceOffset ?? -1}`;
      if (attacker.attackKey !== attackKey) {
        attacker.attackKey = attackKey;
        attacker.attackHitTargets.clear();
      }
      if (defender.ko || defender.invulnerable > 0) {
        continue;
      }
      if (!block || !block.attack) {
        continue;
      }
      const hitboxes = attacker.hitboxRects();
      if (hitboxes.length === 0) {
        continue;
      }
      if (attacker.attackHitTargets.has(defender.index)) {
        continue;
      }
      const posture = this.postureOf(defender);
      if (!canAttackPosture(block.attack, posture)) {
        continue;
      }
      const hurtboxes = defender.hurtboxRects();
      if (hurtboxes.length === 0) {
        continue;
      }
      let overlap: CompiledRect | null = null;
      for (const hitbox of hitboxes) {
        for (const hurtbox of hurtboxes) {
          if (rectsOverlap(hitbox, hurtbox)) {
            overlap = {
              x1: Math.max(hitbox.x1, hurtbox.x1),
              y1: Math.max(hitbox.y1, hurtbox.y1),
              x2: Math.min(hitbox.x2, hurtbox.x2),
              y2: Math.min(hitbox.y2, hurtbox.y2),
            };
            break;
          }
        }
        if (overlap) {
          break;
        }
      }
      if (overlap) {
        hits.push({
          attackerIndex,
          defenderIndex: 1 - attackerIndex,
          attack: block.attack,
          block,
          overlap,
        });
      }
    }
    return hits;
  }

  private isDefenderGuarding(
    defender: FighterSim,
    attack: CompiledAttack,
  ): boolean {
    if (defender.guardBroken || defender.guardGauge <= 0) {
      return false;
    }
    if (attack.atng !== 0 || attack.atkk === 1) {
      return false;
    }
    if (defender.currentKind === 'attack') {
      return false;
    }
    if (defender.currentKind === 'guard') {
      return true;
    }
    if (defender.stun > 0) {
      return false;
    }
    const input = defender.inputBuffer.latest();
    if (!input) {
      return false;
    }
    const shieldHeld = (input.buttons & INPUT_BUTTON.D) !== 0;
    const backHeld = isBackDirection(input.direction, defender.facing);
    return shieldHeld || backHeld;
  }

  private applyHit(hit: HitCandidate): void {
    const attacker = this.fighters[hit.attackerIndex]!;
    const defender = this.fighters[hit.defenderIndex]!;
    const attack = hit.attack;
    const posture = this.postureOf(defender);
    const postureKey = posture === 1 ? 'air' : posture === 2 ? 'crouch' : 'ground';
    const postureDamage = defender.style.damageVal[postureKey];
    const postureGuard = defender.style.guardVal[postureKey];
    const attackRatio = selectRatio(attacker.style.attackRatio, defender.heatMode);
    const defenceRatio = selectRatio(defender.style.defenceRatio, defender.heatMode);
    const guarding = this.isDefenderGuarding(defender, attack);
    const reactionId = selectHitReactionId(attack, posture, guarding);
    const reaction = resolveHitReaction(this.config, reactionId);
    const entry = selectReactionEntry(reaction, 0);
    const hitstop = resolveHitstopFrames(this.config, attack, defender.hitCount);
    const scale = defender.floatPct / 100;

    if (guarding) {
      const guardAni = entry.guardAni > 0
        ? entry.guardAni
        : posture === 1
          ? this.moveMap.guardAir
          : posture === 2 ? this.moveMap.guardCrouch : this.moveMap.guardStand;
      const chipBase = (attack.atf1 & 1) !== 0 ? Math.trunc((attack.atat || attack.atgs) / 8) : 0;
      const chip = Math.max(
        0,
        Math.trunc(((chipBase >> 1) * postureDamage * attackRatio / defenceRatio) * scale),
      );
      if (chip > 0) {
        defender.hp = Math.max(0, defender.hp - chip);
        defender.redHp = clamp(Math.max(defender.hp, defender.redHp - chip), defender.hp, defender.maxHp);
      }
      const guardDamage = Math.max(0, Math.round(attack.atkz * postureGuard));
      defender.guardGauge = Math.max(0, defender.guardGauge - guardDamage);
      defender.guardGaugeStop = defender.style.ggStopVal;
      defender.guardHealFrames = 0;
      defender.guardQualityTimer = defender.style.gqStopVal;
      const qualityAdd = (attack.aths / 100) * (1 + defender.guardQuality * 0.25);
      defender.guardQuality = clamp(defender.guardQuality + qualityAdd, 0, defender.style.gqMaxVal);
      let guardBroke = false;
      if (defender.guardGauge <= 0) {
        guardBroke = true;
        defender.guardBroken = true;
        defender.guardBreakTimer = Math.max(1, defender.style.ggRecoverVal);
        defender.guardQuality = 0;
        this.events.push({
          type: 'guardBreak',
          tick: this.tick,
          attacker: attacker.index,
          defender: defender.index,
        });
      }
      if (attacker.style.mcGuardPlus) {
        attacker.gainMeter(Math.trunc(attack.atca * attacker.style.mcPlusVal));
      }
      defender.hitCount = 0;
      defender.floatPct = 100;
      defender.comboDamage = 0;
      const guardEntry: HitReactionEntry = { ...entry, guardAni };
      defender.setReaction(reaction, guardEntry, true, attacker, hitstop);
      if (guardBroke) {
        defender.stun = Math.max(defender.stun, 60);
      }
      attacker.hitstop = Math.max(attacker.hitstop, hitstop);
      attacker.attackHitTargets.add(defender.index);
      this.events.push({
        type: 'guard',
        tick: this.tick,
        attacker: attacker.index,
        defender: defender.index,
        damage: chip,
        hitstop,
        reactionId,
      });
      return;
    }

    let baseTotal = attack.atat;
    if (baseTotal === 0) {
      baseTotal = attack.atgs;
    }
    if (baseTotal === 0) {
      baseTotal = (attack.atgd & 7) * 100;
    }
    let redBase = attack.atgs > 0 ? attack.atgs : baseTotal;
    if (redBase > baseTotal) {
      redBase = baseTotal;
    }
    const damage = Math.max(
      1,
      Math.trunc(baseTotal * postureDamage * attackRatio / defenceRatio * scale),
    );
    const redDamage = clamp(
      Math.trunc(redBase * postureDamage * attackRatio / defenceRatio * scale),
      0,
      damage,
    );
    defender.hp = Math.max(0, defender.hp - damage);
    defender.redHp = clamp(
      Math.min(defender.redHp - redDamage, defender.maxHp),
      defender.hp,
      defender.maxHp,
    );
    defender.comboDamage += damage;
    defender.hitCount += 1;
    const proration = attack.aths !== 0 && (attack.atf1 & 4) === 0
      ? Math.max(1, attack.atht)
      : 0;
    defender.floatPct = Math.max(1, defender.floatPct - proration);

    attacker.gainMeter(Math.trunc(attack.atca * attacker.style.mcPlusVal));
    defender.gainMeter(Math.trunc(damage * 0.05));
    defender.hitstop = Math.max(defender.hitstop, hitstop);
    attacker.hitstop = Math.max(attacker.hitstop, hitstop);
    if (defender.hp > 0) {
      defender.setReaction(reaction, entry, false, attacker, hitstop);
      const comboScale = Math.max(0.2, 1 - Math.max(0, defender.hitCount - 1) * 0.14);
      defender.stun = Math.max(1, Math.round(defender.stun * comboScale));
    } else {
      defender.ko = true;
      defender.stun = 0;
      defender.setReaction(reaction, entry, false, attacker, hitstop);
      defender.stun = 0;
    }
    defender.lastHitFrame = this.tick;
    attacker.attackHitTargets.add(defender.index);
    this.events.push({
      type: 'hit',
      tick: this.tick,
      attacker: attacker.index,
      defender: defender.index,
      damage,
      redDamage,
      hitstop,
      reactionId,
    });
  }

  private updateKoFlags(): void {
    for (const fighter of this.fighters) {
      if (fighter.hp <= 0) {
        fighter.ko = true;
      }
    }
  }

  private resolveKo(): void {
    const leftDead = this.fighters[0].hp <= 0;
    const rightDead = this.fighters[1].hp <= 0;
    this.phase = 'ko';
    this.koTicksLeft = Math.max(0, Math.trunc(this.rules.koTicks));
    if (leftDead && rightDead) {
      this.winner = null;
      this.draw = true;
      this.roundResultReason = 'doubleKo';
      this.events.push({ type: 'ko', tick: this.tick });
      return;
    }
    const winner = leftDead ? 1 : 0;
    this.winner = winner;
    this.draw = false;
    this.roundResultReason = 'ko';
    this.wins[winner] += 1;
    this.fighters[winner].wins = this.wins[winner];
    this.events.push({ type: 'ko', tick: this.tick, defender: winner === 0 ? 1 : 0 });
  }

  private resolveTimeout(): void {
    const leftHp = this.fighters[0].hp;
    const rightHp = this.fighters[1].hp;
    this.phase = 'roundEnd';
    this.roundEndTicksLeft = Math.max(0, Math.trunc(this.rules.roundEndTicks));
    if (leftHp === rightHp) {
      this.winner = null;
      this.draw = true;
      this.roundResultReason = 'timeout';
      this.events.push({ type: 'timeout', tick: this.tick });
      return;
    }
    const winner = leftHp > rightHp ? 0 : 1;
    this.winner = winner;
    this.draw = false;
    this.roundResultReason = 'timeout';
    this.wins[winner] += 1;
    this.fighters[winner].wins = this.wins[winner];
    this.events.push({ type: 'timeout', tick: this.tick, defender: winner === 0 ? 1 : 0 });
  }

  private finalizeRound(): void {
    if (this.wins[0] >= this.rules.roundsToWin || this.wins[1] >= this.rules.roundsToWin) {
      this.phase = 'matchEnd';
      if (this.wins[0] >= this.rules.roundsToWin && this.wins[1] >= this.rules.roundsToWin) {
        this.matchWinner = null;
        this.matchDraw = true;
      } else {
        this.matchWinner = this.wins[0] >= this.rules.roundsToWin ? 0 : 1;
        this.matchDraw = false;
      }
      this.events.push({ type: 'roundEnd', tick: this.tick });
      return;
    }
    this.round += 1;
    this.events.push({ type: 'roundEnd', tick: this.tick });
    this.startRound(!this.rules.resetMeterOnRound);
  }

  snapshot(): FightSimulationSnapshot {
    return {
      tick: this.tick,
      round: this.round,
      phase: this.phase,
      roundTimer: this.roundTimer,
      roundEndTicksLeft: this.roundEndTicksLeft,
      wins: [this.wins[0], this.wins[1]],
      winner: this.winner,
      draw: this.draw,
      matchWinner: this.matchWinner,
      matchDraw: this.matchDraw,
      stage: { ...this.stage },
      fighters: [
        this.fighterSnapshot(this.fighters[0]),
        this.fighterSnapshot(this.fighters[1]),
      ],
      events: this.events.map((event) => ({ ...event })),
    };
  }

  private fighterSnapshot(fighter: FighterSim): FighterSnapshot {
    return {
      index: fighter.index,
      name: fighter.name,
      x: fighter.x,
      y: fighter.y,
      facing: fighter.facing,
      hp: fighter.hp,
      maxHp: fighter.maxHp,
      redHp: fighter.redHp,
      meter: fighter.meter,
      guardGauge: fighter.guardGauge,
      guardQuality: fighter.guardQuality,
      guardBroken: fighter.guardBroken,
      guardBreakTimer: fighter.guardBreakTimer,
      heatMode: fighter.heatMode,
      heatTimer: fighter.heatTimer,
      stun: fighter.stun,
      hitstop: fighter.hitstop,
      grounded: fighter.grounded,
      airState: fighter.airState,
      animationId: fighter.vm.animationId,
      stateIndex: fighter.vm.stateIndex,
      frame: fighter.vm.frame,
      currentKind: fighter.currentKind,
      hitCount: fighter.hitCount,
      comboDamage: fighter.comboDamage,
      floatPct: fighter.floatPct,
      ko: fighter.ko,
    };
  }

  stateHash(): string {
    let hash = 0xcbf29ce484222325n;
    const prime = 0x100000001b3n;
    const mask = 0xffffffffffffffffn;
    const feed = (value: number): void => {
      hash ^= BigInt((value | 0) >>> 0);
      hash = (hash * prime) & mask;
    };
    feed(this.tick);
    feed(this.round);
    feed(this.phase.length);
    for (let index = 0; index < this.phase.length; index += 1) {
      feed(this.phase.charCodeAt(index));
    }
    feed(this.roundTimer);
    feed(this.wins[0]);
    feed(this.wins[1]);
    feed(this.winner === null ? -1 : this.winner);
    feed(this.draw ? 1 : 0);
    for (const fighter of this.fighters) {
      feed(fighter.x);
      feed(fighter.y);
      feed(fighter.facing);
      feed(fighter.hp);
      feed(fighter.redHp);
      feed(fighter.meter);
      feed(Math.round(fighter.guardGauge));
      feed(Math.round(fighter.guardQuality * 1000));
      feed(fighter.heatMode);
      feed(fighter.heatTimer);
      feed(fighter.stun);
      feed(fighter.hitstop);
      feed(fighter.hitCount);
      feed(fighter.floatPct);
      feed(fighter.ko ? 1 : 0);
      feed(fighter.grounded ? 1 : 0);
      feed(fighter.airState);
      feed(fighter.vm.animationId);
      feed(fighter.vm.stateIndex);
      feed(fighter.vm.frame);
      feed(fighter.currentKind ? fighter.currentKind.length : 0);
      if (fighter.currentKind) {
        for (let index = 0; index < fighter.currentKind.length; index += 1) {
          feed(fighter.currentKind.charCodeAt(index));
        }
      }
    }
    return hash.toString(16).padStart(16, '0');
  }
}

export function createFightSimulation(options: FightSimulationOptions): FightSimulation {
  return new FightSimulation(options);
}

export function createCharacterFromAnimationSet(
  animations: readonly CompiledAnimation[],
  header = 'character',
): CompiledCharacter {
  const byId = new Map<number, CompiledAnimation>();
  const byName = new Map<string, CompiledAnimation[]>();
  for (const animation of animations) {
    byId.set(animation.id, animation);
    const list = byName.get(animation.name);
    if (list) {
      list.push(animation);
    } else {
      byName.set(animation.name, [animation]);
    }
  }
  return {
    header,
    animations: animations.slice().sort((left, right) => left.id - right.id),
    byId,
    byName,
    duplicateRecordCount: 0,
  };
}
