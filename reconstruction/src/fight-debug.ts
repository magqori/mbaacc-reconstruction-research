import { FIGHT_POSITION_SCALE } from './fight-config.js';
import type { CompiledAttack, CompiledRect } from './fight-script.js';
import type { FightSimulation } from './fight-simulation.js';

export type DebugRectCategory = 'stage' | 'pushbox' | 'hurtbox' | 'hitbox';

export interface FightDebugRect {
  category: DebugRectCategory;
  player: number | null;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  height: number;
  color: string;
  label: string;
}

export interface FightDebugMarker {
  player: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface FightDebugHitboxInfo {
  player: number;
  animationId: number;
  stateIndex: number;
  attack: CompiledAttack;
  rectCount: number;
}

export interface FightDebugOverlay {
  tick: number;
  round: number;
  phase: string;
  stage: {
    left: number;
    right: number;
    groundY: number;
  };
  rects: FightDebugRect[];
  markers: FightDebugMarker[];
  attacks: FightDebugHitboxInfo[];
  worldVerticalRange: {
    top: number;
    bottom: number;
  };
}

function makeRect(
  category: DebugRectCategory,
  player: number | null,
  rect: CompiledRect,
  color: string,
  label: string,
): FightDebugRect {
  const x1 = Math.min(rect.x1, rect.x2);
  const y1 = Math.min(rect.y1, rect.y2);
  const x2 = Math.max(rect.x1, rect.x2);
  const y2 = Math.max(rect.y1, rect.y2);
  return {
    category,
    player,
    x1,
    y1,
    x2,
    y2,
    width: x2 - x1,
    height: y2 - y1,
    color,
    label,
  };
}

export function buildFightDebugOverlay(simulation: FightSimulation): FightDebugOverlay {
  const rects: FightDebugRect[] = [];
  const markers: FightDebugMarker[] = [];
  const attacks: FightDebugHitboxInfo[] = [];
  const verticalTop = simulation.stage.groundY - 260 * FIGHT_POSITION_SCALE;
  const verticalBottom = simulation.stage.groundY;

  rects.push(makeRect(
    'stage',
    null,
    {
      x1: simulation.stage.left,
      y1: verticalTop,
      x2: simulation.stage.right,
      y2: simulation.stage.groundY,
    },
    '#6b7280',
    'stage bounds',
  ));

  for (const fighter of simulation.fighters) {
    const playerColor = fighter.index === 0 ? '#22d3ee' : '#f472b6';
    rects.push(makeRect(
      'pushbox',
      fighter.index,
      fighter.pushboxRect(),
      '#f59e0b',
      `P${fighter.index + 1} pushbox`,
    ));
    for (const hurtbox of fighter.hurtboxRects()) {
      rects.push(makeRect(
        'hurtbox',
        fighter.index,
        hurtbox,
        '#34d399',
        `P${fighter.index + 1} hurtbox`,
      ));
    }
    const block = fighter.vm.stateBlock;
    if (block?.attack) {
      const hitboxes = fighter.hitboxRects();
      attacks.push({
        player: fighter.index,
        animationId: fighter.vm.animationId,
        stateIndex: fighter.vm.stateIndex,
        attack: block.attack,
        rectCount: hitboxes.length,
      });
      for (const hitbox of hitboxes) {
        rects.push(makeRect(
          'hitbox',
          fighter.index,
          hitbox,
          '#ef4444',
          `P${fighter.index + 1} ATGD=${block.attack.atgd} DMG=${block.attack.atat}`,
        ));
      }
    }
    markers.push({
      player: fighter.index,
      x: fighter.x,
      y: fighter.y,
      text: `P${fighter.index + 1} HP ${fighter.hp}/${fighter.maxHp} MC ${fighter.meter} STUN ${fighter.stun} HS ${fighter.hitstop}`,
      color: playerColor,
    });
  }

  return {
    tick: simulation.tick,
    round: simulation.round,
    phase: simulation.phase,
    stage: {
      left: simulation.stage.left,
      right: simulation.stage.right,
      groundY: simulation.stage.groundY,
    },
    rects,
    markers,
    attacks,
    worldVerticalRange: {
      top: verticalTop,
      bottom: verticalBottom,
    },
  };
}

export interface Canvas2DContextLike {
  fillStyle: string | object;
  strokeStyle: string | object;
  lineWidth: number;
  font: string;
  fillRect(x: number, y: number, width: number, height: number): void;
  strokeRect(x: number, y: number, width: number, height: number): void;
  fillText(text: string, x: number, y: number): void;
}

export interface FightDebugDrawOptions {
  width: number;
  height: number;
  padding?: number;
  showLabels?: boolean;
  background?: string;
}

export function mapWorldToCanvas(
  overlay: FightDebugOverlay,
  x: number,
  y: number,
  options: FightDebugDrawOptions,
): { x: number; y: number } {
  const padding = options.padding ?? 12;
  const width = Math.max(1, options.width - padding * 2);
  const height = Math.max(1, options.height - padding * 2);
  const worldWidth = Math.max(1, overlay.stage.right - overlay.stage.left);
  const worldHeight = Math.max(1, overlay.worldVerticalRange.bottom - overlay.worldVerticalRange.top);
  const scaleX = width / worldWidth;
  const scaleY = height / worldHeight;
  return {
    x: padding + (x - overlay.stage.left) * scaleX,
    y: padding + (y - overlay.worldVerticalRange.top) * scaleY,
  };
}

export function drawFightDebugOverlay(
  context: Canvas2DContextLike,
  overlay: FightDebugOverlay,
  options: FightDebugDrawOptions,
): void {
  const showLabels = options.showLabels !== false;
  context.fillStyle = options.background ?? '#0f172a';
  context.fillRect(0, 0, options.width, options.height);
  context.font = '12px monospace';
  context.lineWidth = 1;

  for (const rect of overlay.rects) {
    const topLeft = mapWorldToCanvas(overlay, rect.x1, rect.y1, options);
    const bottomRight = mapWorldToCanvas(overlay, rect.x2, rect.y2, options);
    const width = Math.max(1, bottomRight.x - topLeft.x);
    const height = Math.max(1, bottomRight.y - topLeft.y);
    context.strokeStyle = rect.color;
    context.strokeRect(topLeft.x, topLeft.y, width, height);
    if (rect.category === 'hitbox') {
      context.fillStyle = 'rgba(239, 68, 68, 0.16)';
      context.fillRect(topLeft.x, topLeft.y, width, height);
    } else if (rect.category === 'hurtbox') {
      context.fillStyle = 'rgba(52, 211, 153, 0.08)';
      context.fillRect(topLeft.x, topLeft.y, width, height);
    }
    if (showLabels && rect.category === 'hitbox') {
      context.fillStyle = rect.color;
      context.fillText(rect.label, topLeft.x, Math.max(10, topLeft.y - 3));
    }
  }

  for (const marker of overlay.markers) {
    const point = mapWorldToCanvas(overlay, marker.x, marker.y, options);
    context.strokeStyle = marker.color;
    context.strokeRect(point.x - 3, point.y - 3, 6, 6);
    if (showLabels) {
      context.fillStyle = marker.color;
      context.fillText(marker.text, Math.min(options.width - 220, point.x + 6), Math.max(12, point.y - 8));
    }
  }
}
