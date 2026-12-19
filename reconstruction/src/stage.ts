import type { RgbaImage } from './atlas.js';

export interface StageDefinition {
  id: number;
  section: string;
  dataFile: string;
  selectable: boolean;
  infoFile: boolean;
  giantStage: boolean;
  stageColor: number;
}

export interface StageImageDescriptor {
  id: string;
  name?: string;
  path?: string;
  width: number;
  height: number;
  left?: number;
  top?: number;
  source?: unknown;
}

export interface StageLayerLayout extends StageImageDescriptor {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  visible: boolean;
}

export interface StageLayer extends RgbaImage {
  id: string;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  blendMode?: 'normal' | 'add';
  visible?: boolean;
  source?: unknown;
}

export interface StageCompositionOptions {
  width: number;
  height: number;
  background?: readonly [number, number, number, number];
}

export interface StageLayerOptions {
  width?: number;
  height?: number;
  anchorX?: number;
  anchorY?: number;
  fit?: 'cover' | 'contain' | 'stretch';
}

function stripIniComment(line: string): string {
  const comment = line.indexOf('//');
  return (comment >= 0 ? line.slice(0, comment) : line).trim();
}

function parseBoolean(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on';
}

function parseNumeric(value: string): number | null {
  const normalized = value.trim();
  if (normalized.length === 0) {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseBgList(input: string): StageDefinition[] {
  const text = input.replace(/^\ufeff/, '').replaceAll('\r\n', '\n').replaceAll('\r', '\n');
  const stages: StageDefinition[] = [];
  let current: StageDefinition | null = null;
  const flush = (): void => {
    if (current) {
      stages.push(current);
      current = null;
    }
  };
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//')) {
      continue;
    }
    const sectionMatch = line.match(/^\[([^\]]+)\]$/);
    if (sectionMatch) {
      flush();
      const section = sectionMatch[1].trim();
      const idMatch = section.match(/^Bg_(\d+)$/i);
      if (!idMatch) {
        continue;
      }
      current = {
        id: Number(idMatch[1]),
        section,
        dataFile: '',
        selectable: false,
        infoFile: false,
        giantStage: false,
        stageColor: 0,
      };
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
    const value = stripIniComment(line.slice(equals + 1));
    if (key === 'datafile') {
      current.dataFile = value.replace(/\.[^.]+$/, '');
    } else if (key === 'isselectable') {
      current.selectable = parseBoolean(value);
    } else if (key === 'infofile') {
      current.infoFile = parseBoolean(value);
    } else if (key === 'isgiantstage') {
      current.giantStage = parseBoolean(value);
    } else if (key === 'stagecolorval') {
      current.stageColor = parseNumeric(value) ?? 0;
    }
  }
  flush();
  return stages;
}

export function fitImageToCanvas(
  width: number,
  height: number,
  canvasWidth: number,
  canvasHeight: number,
  options: StageLayerOptions = {},
): { x: number; y: number; scaleX: number; scaleY: number } {
  if (
    !Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
    !Number.isSafeInteger(canvasWidth) || !Number.isSafeInteger(canvasHeight) ||
    width <= 0 || height <= 0 || canvasWidth <= 0 || canvasHeight <= 0
  ) {
    throw new RangeError(`invalid fit dimensions ${width}x${height} -> ${canvasWidth}x${canvasHeight}`);
  }
  const fit = options.fit ?? 'cover';
  const anchorX = Math.max(0, Math.min(1, options.anchorX ?? 0.5));
  const anchorY = Math.max(0, Math.min(1, options.anchorY ?? 0.5));
  let scaleX: number;
  let scaleY: number;
  if (fit === 'stretch') {
    scaleX = canvasWidth / width;
    scaleY = canvasHeight / height;
  } else {
    const uniform = fit === 'contain'
      ? Math.min(canvasWidth / width, canvasHeight / height)
      : Math.max(canvasWidth / width, canvasHeight / height);
    scaleX = uniform;
    scaleY = uniform;
  }
  const renderedWidth = width * scaleX;
  const renderedHeight = height * scaleY;
  return {
    x: Math.round((canvasWidth - renderedWidth) * anchorX),
    y: Math.round((canvasHeight - renderedHeight) * anchorY),
    scaleX,
    scaleY,
  };
}

export function buildStageLayerLayouts(
  images: readonly StageImageDescriptor[],
  options: StageLayerOptions = {},
): StageLayerLayout[] {
  const canvasWidth = options.width ?? 640;
  const canvasHeight = options.height ?? 480;
  if (images.length === 0) {
    return [];
  }
  let baseIndex = 0;
  let largestArea = -1;
  for (let index = 0; index < images.length; index += 1) {
    const area = images[index].width * images[index].height;
    if (area > largestArea) {
      largestArea = area;
      baseIndex = index;
    }
  }
  const fit = fitImageToCanvas(
    images[baseIndex].width,
    images[baseIndex].height,
    canvasWidth,
    canvasHeight,
    options,
  );
  const baseScaleX = fit.scaleX;
  const baseScaleY = fit.scaleY;
  return images.map((image, index) => {
    if (index === baseIndex) {
      return {
        ...image,
        x: fit.x,
        y: fit.y,
        scaleX: fit.scaleX,
        scaleY: fit.scaleY,
        opacity: 1,
        visible: true,
      };
    }
    const renderedWidth = image.width * baseScaleX;
    const renderedHeight = image.height * baseScaleY;
    const anchorX = options.anchorX ?? 0.5;
    const anchorY = options.anchorY ?? 0.5;
    return {
      ...image,
      x: Math.round((canvasWidth - renderedWidth) * anchorX),
      y: Math.round((canvasHeight - renderedHeight) * anchorY),
      scaleX: baseScaleX,
      scaleY: baseScaleY,
      opacity: 1,
      visible: false,
    };
  });
}

function blendPixel(
  destination: Uint8Array,
  destinationOffset: number,
  sourceRed: number,
  sourceGreen: number,
  sourceBlue: number,
  sourceAlpha: number,
  additive: boolean,
): void {
  if (sourceAlpha <= 0) {
    return;
  }
  if (additive) {
    destination[destinationOffset] = Math.min(255, destination[destinationOffset] + Math.round(sourceRed * sourceAlpha));
    destination[destinationOffset + 1] = Math.min(255, destination[destinationOffset + 1] + Math.round(sourceGreen * sourceAlpha));
    destination[destinationOffset + 2] = Math.min(255, destination[destinationOffset + 2] + Math.round(sourceBlue * sourceAlpha));
    destination[destinationOffset + 3] = Math.min(
      255,
      Math.round(destination[destinationOffset + 3] + 255 * sourceAlpha),
    );
    return;
  }
  const destinationAlpha = destination[destinationOffset + 3] / 255;
  const outputAlpha = sourceAlpha + destinationAlpha * (1 - sourceAlpha);
  if (outputAlpha <= 0) {
    return;
  }
  const destinationWeight = destinationAlpha * (1 - sourceAlpha);
  destination[destinationOffset] = Math.round(
    (sourceRed * sourceAlpha + destination[destinationOffset] * destinationWeight) / outputAlpha,
  );
  destination[destinationOffset + 1] = Math.round(
    (sourceGreen * sourceAlpha + destination[destinationOffset + 1] * destinationWeight) / outputAlpha,
  );
  destination[destinationOffset + 2] = Math.round(
    (sourceBlue * sourceAlpha + destination[destinationOffset + 2] * destinationWeight) / outputAlpha,
  );
  destination[destinationOffset + 3] = Math.round(outputAlpha * 255);
}

export function composeStageLayers(
  layers: readonly StageLayer[],
  options: StageCompositionOptions,
): RgbaImage {
  const width = options.width;
  const height = options.height;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError(`invalid stage canvas ${width}x${height}`);
  }
  const output = new Uint8Array(width * height * 4);
  const background = options.background ?? [0, 0, 0, 0];
  for (let offset = 0; offset < output.length; offset += 4) {
    output[offset] = background[0];
    output[offset + 1] = background[1];
    output[offset + 2] = background[2];
    output[offset + 3] = background[3];
  }
  for (const layer of layers) {
    if (layer.visible === false) {
      continue;
    }
    if (layer.rgba.length !== layer.width * layer.height * 4) {
      throw new RangeError(`stage layer ${layer.id} RGBA length does not match ${layer.width}x${layer.height}`);
    }
    const scaleX = Math.abs(layer.scaleX);
    const scaleY = Math.abs(layer.scaleY);
    if (scaleX <= 0 || scaleY <= 0) {
      continue;
    }
    const destinationWidth = Math.max(1, Math.round(layer.width * scaleX));
    const destinationHeight = Math.max(1, Math.round(layer.height * scaleY));
    const opacity = Math.max(0, Math.min(1, layer.opacity));
    const additive = layer.blendMode === 'add';
    for (let destinationY = 0; destinationY < destinationHeight; destinationY += 1) {
      const canvasY = layer.y + destinationY;
      if (canvasY < 0 || canvasY >= height) {
        continue;
      }
      const sourceY = Math.min(layer.height - 1, Math.floor((destinationY / destinationHeight) * layer.height));
      for (let destinationX = 0; destinationX < destinationWidth; destinationX += 1) {
        const canvasX = layer.x + destinationX;
        if (canvasX < 0 || canvasX >= width) {
          continue;
        }
        const sourceX = Math.min(layer.width - 1, Math.floor((destinationX / destinationWidth) * layer.width));
        const sourceOffset = (sourceY * layer.width + sourceX) * 4;
        const sourceAlpha = (layer.rgba[sourceOffset + 3] / 255) * opacity;
        if (sourceAlpha <= 0) {
          continue;
        }
        blendPixel(
          output,
          (canvasY * width + canvasX) * 4,
          layer.rgba[sourceOffset],
          layer.rgba[sourceOffset + 1],
          layer.rgba[sourceOffset + 2],
          sourceAlpha,
          additive,
        );
      }
    }
  }
  return { width, height, rgba: output };
}
