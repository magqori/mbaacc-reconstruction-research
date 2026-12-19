export const INPUT_DIRECTION_NEUTRAL = 5;
export const INPUT_BUTTON = Object.freeze({
  A: 1,
  B: 2,
  C: 4,
  D: 8,
  E: 16,
});

export const INPUT_BUTTON_NAMES = Object.freeze({
  A: INPUT_BUTTON.A,
  B: INPUT_BUTTON.B,
  C: INPUT_BUTTON.C,
  D: INPUT_BUTTON.D,
  E: INPUT_BUTTON.E,
});

export interface FightInput {
  direction: number;
  buttons: number;
}

export interface FightInputFrame extends FightInput {
  tick: number;
}

export function makeInput(
  direction = INPUT_DIRECTION_NEUTRAL,
  buttons = 0,
): FightInput {
  if (!Number.isSafeInteger(direction) || direction < 0 || direction > 9) {
    throw new RangeError(`invalid fight direction ${direction}; expected 0..9`);
  }
  if (!Number.isSafeInteger(buttons) || buttons < 0) {
    throw new RangeError(`invalid fight buttons ${buttons}`);
  }
  return { direction, buttons };
}

export function directionFromAxes(
  up: boolean,
  down: boolean,
  left: boolean,
  right: boolean,
): number {
  const horizontal = left === right ? 0 : left ? -1 : 1;
  const vertical = up === down ? 0 : up ? 1 : -1;
  if (horizontal === 0 && vertical === 0) {
    return 5;
  }
  const row = vertical > 0 ? 0 : vertical < 0 ? 2 : 1;
  const column = horizontal < 0 ? 0 : horizontal > 0 ? 2 : 1;
  return (2 - row) * 3 + (column + 1);
}

export function directionVector(direction: number): { x: number; y: number } {
  const bounded = Math.max(0, Math.min(9, Math.trunc(direction)));
  if (bounded === 5) {
    return { x: 0, y: 0 };
  }
  const column = (bounded - 1) % 3;
  const row = Math.floor((bounded - 1) / 3);
  return { x: column - 1, y: row === 0 ? -1 : row === 2 ? 1 : 0 };
}

export function isBackDirection(direction: number, facing: 1 | -1): boolean {
  const vector = directionVector(direction);
  return facing > 0 ? vector.x < 0 : vector.x > 0;
}

export function isForwardDirection(direction: number, facing: 1 | -1): boolean {
  const vector = directionVector(direction);
  return facing > 0 ? vector.x > 0 : vector.x < 0;
}

export function isDownDirection(direction: number): boolean {
  return directionVector(direction).y < 0;
}

export function isUpDirection(direction: number): boolean {
  return directionVector(direction).y > 0;
}

export class InputBuffer {
  readonly capacity: number;
  readonly frames: FightInputFrame[];
  tick: number;

  constructor(capacity = 120) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) {
      throw new RangeError(`invalid input buffer capacity: ${capacity}`);
    }
    this.capacity = capacity;
    this.frames = [];
    this.tick = 0;
  }

  get length(): number {
    return this.frames.length;
  }

  clear(): void {
    this.frames.length = 0;
    this.tick = 0;
  }

  push(input: FightInput, tick = this.tick): FightInputFrame {
    const frame: FightInputFrame = {
      tick,
      direction: input.direction,
      buttons: input.buttons,
    };
    this.frames.push(frame);
    this.tick = tick + 1;
    if (this.frames.length > this.capacity) {
      this.frames.splice(0, this.frames.length - this.capacity);
    }
    return frame;
  }

  latest(ago = 0): FightInputFrame | null {
    if (!Number.isSafeInteger(ago) || ago < 0) {
      throw new RangeError(`invalid input age: ${ago}`);
    }
    const index = this.frames.length - 1 - ago;
    return index >= 0 ? this.frames[index]! : null;
  }

  previous(): FightInputFrame | null {
    return this.latest(1);
  }

  held(buttons: number, ago = 0): boolean {
    const frame = this.latest(ago);
    return frame !== null && (frame.buttons & buttons) === buttons;
  }

  pressed(buttons: number): boolean {
    const frame = this.latest(0);
    const prev = this.latest(1);
    if (!frame || (frame.buttons & buttons) !== buttons) {
      return false;
    }
    return !prev || (prev.buttons & buttons) !== buttons;
  }

  released(buttons: number): boolean {
    const frame = this.latest(0);
    const prev = this.latest(1);
    if (!frame || (frame.buttons & buttons) !== 0) {
      return false;
    }
    return prev !== null && (prev.buttons & buttons) === buttons;
  }

  heldFrames(buttons: number): number {
    let count = 0;
    for (let index = this.frames.length - 1; index >= 0; index -= 1) {
      if ((this.frames[index]!.buttons & buttons) !== buttons) {
        break;
      }
      count += 1;
    }
    return count;
  }

  directionHeldFrames(direction: number): number {
    let count = 0;
    for (let index = this.frames.length - 1; index >= 0; index -= 1) {
      if (this.frames[index]!.direction !== direction) {
        break;
      }
      count += 1;
    }
    return count;
  }

  directionHistory(count: number): number[] {
    const limit = Math.min(this.frames.length, Math.max(0, Math.trunc(count)));
    const output: number[] = [];
    for (let index = this.frames.length - limit; index < this.frames.length; index += 1) {
      output.push(this.frames[index]!.direction);
    }
    return output;
  }

  hasMotion(pattern: string, windowFrames = 20): boolean {
    if (typeof pattern !== 'string' || pattern.length === 0 || !/^[1-9]+$/.test(pattern)) {
      throw new RangeError(`invalid motion pattern: ${pattern}`);
    }
    const required = Array.from(pattern, (digit) => Number(digit));
    const frameWindow = Math.max(1, Math.trunc(windowFrames));
    const history = this.directionHistory(frameWindow);
    let cursor = required.length - 1;
    for (let index = history.length - 1; index >= 0 && cursor >= 0; index -= 1) {
      if (history[index] === required[cursor]) {
        cursor -= 1;
      }
    }
    return cursor < 0;
  }
}

export interface CommandDefinition {
  id: string;
  motion: string;
  buttons: number;
  windowFrames?: number;
  priority?: number;
}

export interface MatchedCommand {
  command: CommandDefinition;
  motion: string;
}

export function matchCommand(
  buffer: InputBuffer,
  commands: readonly CommandDefinition[],
): MatchedCommand | null {
  let best: MatchedCommand | null = null;
  let bestScore = -Infinity;
  for (const command of commands) {
    if (command.buttons !== 0 && !buffer.pressed(command.buttons)) {
      continue;
    }
    if (!buffer.hasMotion(command.motion, command.windowFrames ?? 20)) {
      continue;
    }
    const score = (command.priority ?? 0) * 1000 + command.motion.length;
    if (score > bestScore) {
      bestScore = score;
      best = { command, motion: command.motion };
    }
  }
  return best;
}

export interface ReplayHeader {
  version: 1;
  tickRate: number;
  stage: string;
  p1Character: string;
  p2Character: string;
  p1Style: number;
  p2Style: number;
  roundsToWin: number;
  roundSeconds: number;
  seed: number;
  configHash: string;
}

export interface ReplayFrame {
  tick: number;
  p1: FightInput;
  p2: FightInput;
}

export interface FightReplay {
  header: ReplayHeader;
  frames: ReplayFrame[];
  hash: string;
}

export function hashReplayData(
  header: ReplayHeader,
  frames: readonly ReplayFrame[],
): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  const feed = (value: number): void => {
    hash ^= BigInt(value >>> 0);
    hash = (hash * prime) & mask;
  };
  const feedText = (text: string): void => {
    for (let index = 0; index < text.length; index += 1) {
      feed(text.charCodeAt(index));
    }
    feed(0);
  };
  feedText(header.stage);
  feedText(header.p1Character);
  feedText(header.p2Character);
  feed(header.p1Style);
  feed(header.p2Style);
  feed(header.roundsToWin);
  feed(header.roundSeconds);
  feed(header.seed);
  feedText(header.configHash);
  feed(frames.length);
  for (const frame of frames) {
    feed(frame.tick);
    feed(frame.p1.direction);
    feed(frame.p1.buttons);
    feed(frame.p2.direction);
    feed(frame.p2.buttons);
  }
  return hash.toString(16).padStart(16, '0');
}

export class ReplayRecorder {
  header: ReplayHeader | null;
  frames: ReplayFrame[];
  private open: boolean;

  constructor(header: ReplayHeader | null = null) {
    this.header = header;
    this.frames = [];
    this.open = header !== null;
  }

  start(header: ReplayHeader): void {
    this.header = header;
    this.frames = [];
    this.open = true;
  }

  record(tick: number, p1: FightInput, p2: FightInput): ReplayFrame {
    if (!this.open || !this.header) {
      throw new Error('replay recorder is not recording');
    }
    if (this.frames.length > 0 && tick <= this.frames[this.frames.length - 1]!.tick) {
      throw new RangeError(`replay ticks must increase: ${tick}`);
    }
    const frame: ReplayFrame = {
      tick,
      p1: makeInput(p1.direction, p1.buttons),
      p2: makeInput(p2.direction, p2.buttons),
    };
    this.frames.push(frame);
    return frame;
  }

  finish(): FightReplay {
    if (!this.header) {
      throw new Error('replay recorder has no header');
    }
    this.open = false;
    return {
      header: { ...this.header },
      frames: this.frames.map((frame) => ({
        tick: frame.tick,
        p1: { ...frame.p1 },
        p2: { ...frame.p2 },
      })),
      hash: hashReplayData(this.header, this.frames),
    };
  }
}

export function serializeReplay(replay: FightReplay): string {
  return JSON.stringify({
    header: replay.header,
    frames: replay.frames,
    hash: replay.hash,
  });
}

export function deserializeReplay(text: string): FightReplay {
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || !parsed.header || !Array.isArray(parsed.frames)) {
    throw new Error('invalid replay document');
  }
  const header = parsed.header as ReplayHeader;
  if (header.version !== 1) {
    throw new Error(`unsupported replay version ${String(header.version)}`);
  }
  const frames: ReplayFrame[] = parsed.frames.map((frame: unknown, index: number) => {
    const value = frame as { tick?: number; p1?: FightInput; p2?: FightInput };
    if (typeof value.tick !== 'number' || !value.p1 || !value.p2) {
      throw new Error(`invalid replay frame at index ${index}`);
    }
    return {
      tick: value.tick,
      p1: makeInput(value.p1.direction, value.p1.buttons),
      p2: makeInput(value.p2.direction, value.p2.buttons),
    };
  });
  const hash = hashReplayData(header, frames);
  if (typeof parsed.hash === 'string' && parsed.hash !== hash) {
    throw new Error(`replay hash mismatch: expected ${hash}, received ${parsed.hash}`);
  }
  return { header, frames, hash };
}

export class ReplayPlayer {
  readonly replay: FightReplay;
  cursor: number;

  constructor(replay: FightReplay) {
    this.replay = replay;
    this.cursor = 0;
  }

  get done(): boolean {
    return this.cursor >= this.replay.frames.length;
  }

  reset(): void {
    this.cursor = 0;
  }

  inputAt(tick: number): [FightInput, FightInput] {
    while (this.cursor < this.replay.frames.length) {
      const frame = this.replay.frames[this.cursor]!;
      if (frame.tick === tick) {
        this.cursor += 1;
        return [{ ...frame.p1 }, { ...frame.p2 }];
      }
      if (frame.tick > tick) {
        break;
      }
      this.cursor += 1;
    }
    return [makeInput(), makeInput()];
  }
}

export type MoveKind = 'idle' | 'walk' | 'crouch' | 'jump' | 'attack' | 'guard';

export interface MoveMapEntry {
  animationId: number;
  kind: MoveKind;
}

export interface MoveMap {
  idle: number;
  crouch: number;
  walkForward: number;
  walkBack: number;
  jumpNeutral: number;
  jumpForward: number;
  jumpBack: number;
  landing: number;
  guardStand: number;
  guardCrouch: number;
  guardAir: number;
  standAttacks: readonly [number, number, number];
  crouchAttacks: readonly [number, number, number];
  airAttacks: readonly [number, number, number];
  specialMoves: readonly CommandDefinition[];
}

export const ARC_DEFAULT_MOVE_MAP: MoveMap = {
  idle: 0,
  crouch: 13,
  walkForward: 10,
  walkBack: 11,
  jumpNeutral: 36,
  jumpForward: 35,
  jumpBack: 37,
  landing: 20,
  guardStand: 17,
  guardCrouch: 18,
  guardAir: 19,
  standAttacks: [1, 2, 3],
  crouchAttacks: [4, 5, 6],
  airAttacks: [7, 8, 9],
  specialMoves: [],
};

function attackIndexFromButtons(buttons: number): number {
  if ((buttons & INPUT_BUTTON.A) !== 0) {
    return 0;
  }
  if ((buttons & INPUT_BUTTON.B) !== 0) {
    return 1;
  }
  if ((buttons & INPUT_BUTTON.C) !== 0) {
    return 2;
  }
  return -1;
}

export interface ResolvedMove {
  animationId: number;
  kind: MoveKind;
  isNewPress: boolean;
}

export function resolveMoveInput(
  buffer: InputBuffer,
  facing: 1 | -1,
  map: MoveMap = ARC_DEFAULT_MOVE_MAP,
  options: { grounded?: boolean; currentKind?: MoveKind | null; allowGuard?: boolean } = {},
): ResolvedMove | null {
  const grounded = options.grounded !== false;
  const currentKind = options.currentKind ?? null;
  const frame = buffer.latest();
  if (!frame) {
    return null;
  }
  const direction = frame.direction;
  const buttons = frame.buttons;
  const pressedButtons = buffer.pressed(INPUT_BUTTON.A) ||
    buffer.pressed(INPUT_BUTTON.B) ||
    buffer.pressed(INPUT_BUTTON.C);
  const anyAttackPressed = pressedButtons;

  if (options.allowGuard !== false && buffer.pressed(INPUT_BUTTON.D)) {
    const guardId = !grounded
      ? map.guardAir
      : isDownDirection(direction) ? map.guardCrouch : map.guardStand;
    return { animationId: guardId, kind: 'guard', isNewPress: true };
  }

  if (!grounded) {
    const attackIndex = attackIndexFromButtons(buttons);
    if (attackIndex >= 0 && anyAttackPressed) {
      return {
        animationId: map.airAttacks[attackIndex]!,
        kind: 'attack',
        isNewPress: true,
      };
    }
    return null;
  }

  if (anyAttackPressed) {
    const attackIndex = attackIndexFromButtons(buttons);
    if (attackIndex >= 0) {
      const table = isDownDirection(direction) ? map.crouchAttacks : map.standAttacks;
      return {
        animationId: table[attackIndex]!,
        kind: 'attack',
        isNewPress: true,
      };
    }
  }

  if (currentKind === 'attack' || currentKind === 'guard') {
    return null;
  }

  if (isUpDirection(direction)) {
    const vector = directionVector(direction);
    const x = facing > 0 ? vector.x : -vector.x;
    const jumpId = x > 0 ? map.jumpForward : x < 0 ? map.jumpBack : map.jumpNeutral;
    return { animationId: jumpId, kind: 'jump', isNewPress: true };
  }

  if (isDownDirection(direction)) {
    if (currentKind === 'crouch') {
      return { animationId: map.crouch, kind: 'crouch', isNewPress: false };
    }
    return { animationId: map.crouch, kind: 'crouch', isNewPress: true };
  }

  if (isForwardDirection(direction, facing)) {
    return { animationId: map.walkForward, kind: 'walk', isNewPress: currentKind !== 'walk' };
  }
  if (isBackDirection(direction, facing)) {
    return { animationId: map.walkBack, kind: 'walk', isNewPress: currentKind !== 'walk' };
  }
  if (currentKind === 'crouch') {
    return { animationId: map.idle, kind: 'idle', isNewPress: true };
  }
  return null;
}

export class FixedStepClock {
  readonly tickRate: number;
  readonly maxCatchUpTicks: number;
  tick: number;
  accumulator: number;

  constructor(tickRate = 60, maxCatchUpTicks = 8) {
    if (!Number.isFinite(tickRate) || tickRate <= 0) {
      throw new RangeError(`invalid tick rate: ${tickRate}`);
    }
    this.tickRate = tickRate;
    this.maxCatchUpTicks = Math.max(1, Math.trunc(maxCatchUpTicks));
    this.tick = 0;
    this.accumulator = 0;
  }

  reset(tick = 0): void {
    this.tick = tick;
    this.accumulator = 0;
  }

  advance(
    elapsedSeconds: number,
    callback: (tick: number) => void,
  ): number {
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) {
      throw new RangeError(`invalid elapsed time: ${elapsedSeconds}`);
    }
    const step = 1 / this.tickRate;
    this.accumulator += elapsedSeconds;
    let steps = 0;
    while (this.accumulator + 1e-12 >= step && steps < this.maxCatchUpTicks) {
      this.accumulator -= step;
      callback(this.tick);
      this.tick += 1;
      steps += 1;
    }
    if (steps === this.maxCatchUpTicks && this.accumulator > step) {
      this.accumulator %= step;
    }
    return steps;
  }
}
