export type TransitionColor = 'black' | 'white';

export interface FadeState {
  active: boolean;
  color: TransitionColor;
  direction: 'in' | 'out';
  duration: number;
  elapsed: number;
  fromAlpha: number;
  toAlpha: number;
  alpha: number;
}

export interface ScreenTransitionState {
  active: boolean;
  from: string;
  to: string;
  duration: number;
  elapsed: number;
  progress: number;
  phase: 'out' | 'in' | 'done';
  color: TransitionColor;
  covered: boolean;
  completed: boolean;
}

export interface TransitionSnapshot {
  fade: FadeState;
  screen: ScreenTransitionState;
  whiteAlpha: number;
  blackAlpha: number;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function integerTicks(ticks: number): number {
  if (!Number.isFinite(ticks) || ticks < 0) {
    throw new RangeError(`invalid transition duration: ${ticks}`);
  }
  return Math.floor(ticks);
}

function inactiveFade(): FadeState {
  return {
    active: false,
    color: 'black',
    direction: 'out',
    duration: 0,
    elapsed: 0,
    fromAlpha: 0,
    toAlpha: 0,
    alpha: 0,
  };
}

function inactiveScreen(): ScreenTransitionState {
  return {
    active: false,
    from: '',
    to: '',
    duration: 0,
    elapsed: 0,
    progress: 1,
    phase: 'done',
    color: 'black',
    covered: false,
    completed: true,
  };
}

export class TransitionController {
  fade: FadeState;
  screen: ScreenTransitionState;
  whiteAlpha: number;
  blackAlpha: number;

  constructor() {
    this.fade = inactiveFade();
    this.screen = inactiveScreen();
    this.whiteAlpha = 0;
    this.blackAlpha = 0;
  }

  get busy(): boolean {
    return this.fade.active || this.screen.active;
  }

  get overlayAlpha(): number {
    if (this.screen.active) {
      const midpoint = this.screen.duration / 2;
      if (this.screen.phase === 'out') {
        return clamp(this.screen.elapsed / Math.max(1, midpoint), 0, 1);
      }
      if (this.screen.phase === 'in') {
        return clamp(1 - (this.screen.elapsed - midpoint) / Math.max(1, this.screen.duration - midpoint), 0, 1);
      }
      return 0;
    }
    return this.fade.active ? this.fade.alpha : 0;
  }

  get overlayColor(): TransitionColor {
    if (this.screen.active) {
      return this.screen.color;
    }
    return this.fade.color;
  }

  startFade(
    color: TransitionColor,
    fromAlpha: number,
    toAlpha: number,
    ticks: number,
    direction: 'in' | 'out',
  ): FadeState {
    const duration = integerTicks(ticks);
    this.fade = {
      active: duration > 0,
      color,
      direction,
      duration,
      elapsed: 0,
      fromAlpha: clamp(fromAlpha, 0, 1),
      toAlpha: clamp(toAlpha, 0, 1),
      alpha: clamp(fromAlpha, 0, 1),
    };
    if (color === 'white') this.whiteAlpha = this.fade.alpha;
    else this.blackAlpha = this.fade.alpha;
    if (duration === 0) {
      this.fade.alpha = this.fade.toAlpha;
      if (color === 'white') this.whiteAlpha = this.fade.toAlpha;
      else this.blackAlpha = this.fade.toAlpha;
    }
    return { ...this.fade };
  }

  fadeOut(color: TransitionColor = 'black', ticks = 20): FadeState {
    const current = color === 'white' ? this.whiteAlpha : this.blackAlpha;
    return this.startFade(color, current, 1, ticks, 'out');
  }

  fadeIn(color: TransitionColor = 'black', ticks = 20): FadeState {
    const current = color === 'white' ? this.whiteAlpha : this.blackAlpha;
    return this.startFade(color, current, 0, ticks, 'in');
  }

  flash(color: TransitionColor = 'white', ticks = 8): FadeState {
    return this.startFade(color, 1, 0, ticks, 'in');
  }

  applyStoryEffect(channel: number, direction: number, ticks: number): FadeState {
    const color: TransitionColor = channel === 0 ? 'white' : 'black';
    const current = color === 'white' ? this.whiteAlpha : this.blackAlpha;
    if (direction === 1) {
      return this.startFade(color, current, 1, ticks, 'out');
    }
    return this.startFade(color, current > 0 ? current : 1, 0, ticks, 'in');
  }

  transitionScreen(
    from: string,
    to: string,
    ticks = 24,
    color: TransitionColor = 'black',
  ): ScreenTransitionState {
    const duration = integerTicks(ticks);
    this.screen = {
      active: duration > 0,
      from,
      to,
      duration,
      elapsed: 0,
      progress: 0,
      phase: duration > 0 ? 'out' : 'done',
      color,
      covered: false,
      completed: duration === 0,
    };
    return { ...this.screen };
  }

  update(ticks = 1): TransitionSnapshot {
    if (!Number.isFinite(ticks) || ticks < 0) {
      throw new RangeError(`invalid transition advance: ${ticks}`);
    }
    const remaining = Math.floor(ticks);
    if (remaining > 0) {
      if (this.fade.active) {
        this.fade.elapsed = Math.min(this.fade.duration, this.fade.elapsed + remaining);
        const progress = this.fade.duration > 0 ? this.fade.elapsed / this.fade.duration : 1;
        this.fade.alpha = this.fade.fromAlpha + (this.fade.toAlpha - this.fade.fromAlpha) * progress;
        if (this.fade.color === 'white') this.whiteAlpha = this.fade.alpha;
        else this.blackAlpha = this.fade.alpha;
        if (this.fade.elapsed >= this.fade.duration) {
          this.fade.active = false;
          this.fade.alpha = this.fade.toAlpha;
          if (this.fade.color === 'white') this.whiteAlpha = this.fade.toAlpha;
          else this.blackAlpha = this.fade.toAlpha;
        }
      }
      if (this.screen.active) {
        this.screen.elapsed = Math.min(this.screen.duration, this.screen.elapsed + remaining);
        const midpoint = this.screen.duration / 2;
        this.screen.progress = this.screen.duration > 0 ? this.screen.elapsed / this.screen.duration : 1;
        if (this.screen.elapsed < midpoint) {
          this.screen.phase = 'out';
          this.screen.covered = false;
        } else if (this.screen.elapsed < this.screen.duration) {
          this.screen.phase = 'in';
          this.screen.covered = true;
        } else {
          this.screen.phase = 'done';
          this.screen.covered = true;
          this.screen.completed = true;
          this.screen.active = false;
        }
      }
    }
    return this.snapshot();
  }

  clear(): void {
    this.fade = inactiveFade();
    this.screen = inactiveScreen();
    this.whiteAlpha = 0;
    this.blackAlpha = 0;
  }

  snapshot(): TransitionSnapshot {
    return {
      fade: { ...this.fade },
      screen: { ...this.screen },
      whiteAlpha: this.whiteAlpha,
      blackAlpha: this.blackAlpha,
    };
  }
}
