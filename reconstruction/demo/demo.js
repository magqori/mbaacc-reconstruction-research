import {
  AssetLoader,
  AssetSourceError,
  AudioEngine,
  AudioTimeline,
  CG_CANVAS_ANCHOR_X,
  CG_CANVAS_ANCHOR_Y,
  CharacterAnimationPlayer,
  buildBgmTimeline,
  buildStageLayerLayouts,
  createAnimationDrawList,
  createSeMarker,
  decodeBmp,
  decodeCg,
  decodeDds,
  decodePal,
  decodeTextFile,
  extractHa6Animations,
  extractPatRuntime,
  findAsciiStrings,
  getPaletteRowBytes,
  isBgmake,
  parseBgmake,
  parseFilePac,
  parseHa6,
  parseLst,
  parsePat,
  resolveCgFrameDraw,
  validatePng,
} from '../dist/index.js';

const VIEW_WIDTH = 640;
const VIEW_HEIGHT = 480;
const CHARACTER_ANCHOR_X = 320;
const CHARACTER_ANCHOR_Y = 400;
const ANIMATION_FPS = 60;

const viewerCanvas = document.getElementById('viewerCanvas');
const viewerCtx = viewerCanvas.getContext('2d');
const viewerStatus = document.getElementById('viewerStatus');
const sourceModeSelect = document.getElementById('sourceMode');
const stageSelect = document.getElementById('stageSelect');
const stageLayersElement = document.getElementById('stageLayers');
const characterSelect = document.getElementById('characterSelect');
const ha6Select = document.getElementById('ha6Select');
const animationSelect = document.getElementById('animationSelect');
const paletteSelect = document.getElementById('paletteSelect');
const prevFrameButton = document.getElementById('prevFrameButton');
const playButton = document.getElementById('playButton');
const nextFrameButton = document.getElementById('nextFrameButton');
const loopCheck = document.getElementById('loopCheck');
const frameReadout = document.getElementById('frameReadout');
const frameScrubber = document.getElementById('frameScrubber');
const speedReadout = document.getElementById('speedReadout');
const speedInput = document.getElementById('speedInput');
const bgmSelect = document.getElementById('bgmSelect');
const playBgmButton = document.getElementById('playBgmButton');
const stopBgmButton = document.getElementById('stopBgmButton');
const volumeReadout = document.getElementById('volumeReadout');
const volumeInput = document.getElementById('volumeInput');
const seSelect = document.getElementById('seSelect');
const playSeButton = document.getElementById('playSeButton');
const audioTimelineCanvas = document.getElementById('audioTimelineCanvas');
const audioTimelineCtx = audioTimelineCanvas.getContext('2d');
const audioStatus = document.getElementById('audioStatus');

const fileInput = document.getElementById('fileInput');
const entrySelect = document.getElementById('entrySelect');
const fileStatus = document.getElementById('fileStatus');
const previewElement = document.getElementById('preview');

let loader = null;
let characters = [];
let stages = [];
let bgmEntries = [];
let seLists = [];
let seCues = [];

let currentStage = null;
let currentStageLayers = [];
const stageCache = new Map();

let currentCharacter = null;
let currentHa6Record = null;
let currentAnimations = null;
let currentAnimation = null;
let currentPatRuntime = null;
let currentCgSprites = [];
let currentCgBySlot = new Map();
let currentCgKey = '';
const ha6Cache = new Map();
const patCache = new Map();
const palCache = new Map();
const spriteCanvasCache = new Map();
const patGraphicCanvasCache = new Map();
const patLayerCanvasCache = new Map();

let player = null;
let playing = false;
let accumulator = 0;
let lastAnimationTime = 0;
let animationLoadToken = 0;

let audioEngine = null;
let bgmPlayback = null;
let sePlayback = null;
let currentAudioTimeline = null;
let audioTimelineLabel = 'No audio loaded.';
let previewObjectUrls = [];
let currentPac = null;

function formatError(error) {
  if (error instanceof AssetSourceError) {
    return `${error.code}: ${error.message}`;
  }
  return error instanceof Error ? error.message : String(error);
}

function setViewerStatus(value) {
  viewerStatus.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function setAudioStatus(value) {
  audioStatus.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function sourceMode() {
  return sourceModeSelect.value === 'range' ? 'range' : 'pre-extracted';
}

function clearCanvas(canvas) {
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
}

function canvasFromSprite(sprite) {
  const canvas = document.createElement('canvas');
  canvas.width = sprite.width;
  canvas.height = sprite.height;
  const context = canvas.getContext('2d');
  const pixels = new Uint8ClampedArray(sprite.rgba);
  context.putImageData(new ImageData(pixels, sprite.width, sprite.height), 0, 0);
  return canvas;
}

function getCgSpriteCanvas(sprite) {
  const cacheKey = `${currentCgKey}:${sprite.slot}`;
  const cached = spriteCanvasCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const canvas = canvasFromSprite(sprite);
  spriteCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function getPatGraphicCanvas(graphic) {
  const key = `${currentPatRuntime?.header ?? 'none'}:${graphic.graphicIndex}:${graphic.width}x${graphic.height}`;
  const cached = patGraphicCanvasCache.get(key);
  if (cached) {
    return cached;
  }
  const canvas = document.createElement('canvas');
  canvas.width = graphic.width;
  canvas.height = graphic.height;
  const context = canvas.getContext('2d');
  context.putImageData(
    new ImageData(new Uint8ClampedArray(graphic.rgba), graphic.width, graphic.height),
    0,
    0,
  );
  patGraphicCanvasCache.set(key, canvas);
  return canvas;
}

function getPatLayerCanvas(layer, graphicCanvas) {
  const definition = layer.definition;
  const width = Math.max(1, Math.round(layer.targetWidth));
  const height = Math.max(1, Math.round(layer.targetHeight));
  const color = definition.color;
  const cacheKey = [
    layer.graphic.graphicIndex,
    layer.sourceRect.x,
    layer.sourceRect.y,
    layer.sourceRect.width,
    layer.sourceRect.height,
    width,
    height,
    color.join(','),
  ].join(':');
  const cached = patLayerCanvasCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = false;
  context.drawImage(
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
    context.globalCompositeOperation = 'source-atop';
    context.fillStyle = `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'source-over';
  }
  patLayerCanvasCache.set(cacheKey, canvas);
  return canvas;
}

function drawCharacter(drawList) {
  if (!drawList.character || !drawList.frame) {
    return;
  }
  const sprite = currentCgBySlot.get(drawList.character.slot);
  if (!sprite) {
    return;
  }
  const draw = resolveCgFrameDraw(sprite, drawList.frame);
  const spriteCanvas = getCgSpriteCanvas(sprite);
  viewerCtx.save();
  viewerCtx.translate(CHARACTER_ANCHOR_X, CHARACTER_ANCHOR_Y);
  if (draw.rotationZ) {
    viewerCtx.rotate(draw.rotationZ);
  }
  viewerCtx.scale(draw.flipX ? -draw.scaleX : draw.scaleX, draw.scaleY);
  viewerCtx.globalAlpha = draw.alpha;
  viewerCtx.drawImage(spriteCanvas, draw.x, draw.y, draw.width, draw.height);
  viewerCtx.restore();
}

function drawEffects(drawList) {
  for (const effect of drawList.effects) {
    for (const layer of effect.layers) {
      if (!layer.valid || !layer.graphic || !layer.sprite) {
        continue;
      }
      const definition = layer.definition;
      const scaleX = definition.scaleX || 1;
      const scaleY = definition.scaleY || 1;
      const graphicCanvas = getPatGraphicCanvas(layer.graphic);
      const layerCanvas = getPatLayerCanvas(layer, graphicCanvas);
      viewerCtx.save();
      viewerCtx.translate(CHARACTER_ANCHOR_X + definition.x, CHARACTER_ANCHOR_Y + definition.y);
      if (definition.rotationRadians) {
        viewerCtx.rotate(definition.rotationRadians);
      }
      viewerCtx.scale(scaleX, scaleY);
      viewerCtx.globalAlpha = Math.max(0, Math.min(1, definition.color[3] / 255));
      viewerCtx.drawImage(layerCanvas, -layer.pivotX, -layer.pivotY);
      viewerCtx.restore();
    }
  }
}

function renderViewer() {
  viewerCtx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  viewerCtx.imageSmoothingEnabled = false;
  viewerCtx.fillStyle = '#0d1118';
  viewerCtx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  for (const layer of currentStageLayers) {
    if (!layer.visible || !layer.image) {
      continue;
    }
    const layout = layer.layout;
    viewerCtx.drawImage(
      layer.image,
      layout.x,
      layout.y,
      Math.max(1, Math.round(layout.width * layout.scaleX)),
      Math.max(1, Math.round(layout.height * layout.scaleY)),
    );
  }
  if (player && currentAnimations) {
    const snapshot = player.snapshot();
    const drawList = createAnimationDrawList(
      currentAnimations,
      currentPatRuntime,
      snapshot.animation.id,
      snapshot.frameIndex,
    );
    drawCharacter(drawList);
    drawEffects(drawList);
  }
}

function stageCacheKey(stage) {
  return `${sourceMode()}|${stage.key}`;
}

function clearStageCaches() {
  for (const entry of stageCache.values()) {
    for (const image of entry.images.values()) {
      if (image && typeof image.close === 'function') {
        image.close();
      }
    }
  }
  stageCache.clear();
}

async function ensureStageLayerImage(layer) {
  if (layer.image) {
    return;
  }
  if (layer.descriptor.sprite) {
    layer.image = canvasFromSprite(layer.descriptor.sprite);
  } else {
    const png = await loader.loadImagePng(currentStage.record, layer.index);
    layer.image = await createImageBitmap(new Blob([png.bytes], { type: 'image/png' }));
  }
  layer.cacheEntry.images.set(layer.index, layer.image);
}

function renderStageLayerControls() {
  stageLayersElement.replaceChildren();
  if (!currentStage || currentStageLayers.length === 0) {
    return;
  }
  for (const layer of currentStageLayers) {
    const label = document.createElement('label');
    label.className = 'layer-item';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = layer.visible;
    checkbox.addEventListener('change', async () => {
      layer.visible = checkbox.checked;
      if (layer.visible && !layer.image) {
        try {
          await ensureStageLayerImage(layer);
        } catch (error) {
          setViewerStatus(`Stage layer ${layer.index} failed: ${formatError(error)}`);
        }
      }
      renderViewer();
    });
    const descriptor = layer.descriptor;
    const name = descriptor.name || descriptor.path || `layer ${layer.index}`;
    label.append(
      checkbox,
      document.createTextNode(`${layer.index}: ${name} (${descriptor.width}x${descriptor.height})`),
    );
    stageLayersElement.append(label);
  }
}

async function selectStage(key) {
  const stage = stages.find((entry) => entry.key === key);
  if (!stage || !loader) {
    currentStage = null;
    currentStageLayers = [];
    stageLayersElement.replaceChildren();
    return;
  }
  currentStage = stage;
  const cacheKey = stageCacheKey(stage);
  let loaded = stageCache.get(cacheKey);
  if (!loaded) {
    if (sourceMode() === 'range') {
      setViewerStatus(`Range-loading stage ${stage.key} from ${stage.record.archive}...`);
      const decoded = await loader.loadBgmake(stage.record, { mode: 'range' });
      const descriptors = decoded.data.sprites.map((sprite) => ({
        id: String(sprite.slot),
        name: sprite.name,
        width: sprite.width,
        height: sprite.height,
        left: sprite.left,
        top: sprite.top,
        sprite,
      }));
      const layouts = buildStageLayerLayouts(descriptors, { width: VIEW_WIDTH, height: VIEW_HEIGHT });
      loaded = { descriptors, layouts, images: new Map() };
    } else {
      const descriptors = stage.images.map((image, index) => ({
        id: String(index),
        name: image.name,
        path: image.path,
        width: image.width,
        height: image.height,
      }));
      const layouts = buildStageLayerLayouts(descriptors, { width: VIEW_WIDTH, height: VIEW_HEIGHT });
      loaded = { descriptors, layouts, images: new Map() };
    }
    stageCache.set(cacheKey, loaded);
  }
  currentStageLayers = loaded.layouts.map((layout, index) => ({
    index,
    layout,
    descriptor: loaded.descriptors[index],
    cacheEntry: loaded,
    image: loaded.images.get(index) ?? null,
    visible: layout.visible,
  }));
  renderStageLayerControls();
  for (const layer of currentStageLayers) {
    if (layer.visible && !layer.image) {
      await ensureStageLayerImage(layer);
    }
  }
  renderViewer();
}

function sortHa6Records(records, characterKey) {
  const basePath = `data/${characterKey}.ha6`.toLowerCase();
  return [...records].sort((left, right) => {
    const leftBase = left.path.toLowerCase() === basePath ? 0 : 1;
    const rightBase = right.path.toLowerCase() === basePath ? 0 : 1;
    if (leftBase !== rightBase) {
      return leftBase - rightBase;
    }
    return left.path.localeCompare(right.path);
  });
}

function populateHa6Select(character) {
  ha6Select.replaceChildren();
  const records = sortHa6Records(character.ha6, character.key);
  for (const record of records) {
    const option = document.createElement('option');
    option.value = record.path;
    option.textContent = record.path;
    ha6Select.append(option);
  }
  ha6Select.disabled = records.length === 0;
  if (records.length > 0) {
    ha6Select.value = records[0].path;
  } else {
    ha6Select.append(new Option('No HA6 scripts', ''));
  }
}

async function loadPalFile(character) {
  if (!character.pal) {
    return null;
  }
  const cacheKey = `${sourceMode()}|${character.pal.path}`;
  const cached = palCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const decoded = await loader.loadPal(character.pal);
  const file = decoded.data.file;
  palCache.set(cacheKey, file);
  return file;
}

async function populatePaletteSelect(character) {
  const previous = paletteSelect.value;
  paletteSelect.replaceChildren();
  const defaultOption = new Option('CG default', '-1');
  paletteSelect.append(defaultOption);
  if (!character.pal) {
    paletteSelect.disabled = true;
    return;
  }
  try {
    const palFile = await loadPalFile(character);
    for (let row = 0; row < palFile.count; row += 1) {
      paletteSelect.append(new Option(`Palette ${row}`, String(row)));
    }
    paletteSelect.disabled = false;
    if (previous !== '' && [...paletteSelect.options].some((option) => option.value === previous)) {
      paletteSelect.value = previous;
    } else {
      paletteSelect.value = '-1';
    }
  } catch (error) {
    paletteSelect.disabled = true;
    setViewerStatus(`Palette load failed: ${formatError(error)}`);
  }
}

async function loadCgSprites(character, paletteRow) {
  const cacheKey = `${sourceMode()}|${character.cg.path}|${paletteRow}`;
  if (cacheKey === currentCgKey && currentCgSprites.length > 0) {
    return { cacheKey, sprites: currentCgSprites };
  }
  const options = {};
  if (paletteRow >= 0) {
    const palFile = await loadPalFile(character);
    if (!palFile) {
      throw new Error(`character ${character.key} has no PAL file for palette ${paletteRow}`);
    }
    options.palette = getPaletteRowBytes(palFile, paletteRow);
    options.paletteMode = 'global';
  }
  const decoded = await loader.loadCg(character.cg, options);
  return { cacheKey, sprites: decoded.data };
}

async function loadHa6File(record) {
  const cacheKey = `${sourceMode()}|${record.path}`;
  const cached = ha6Cache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const decoded = await loader.loadHa6(record);
  ha6Cache.set(cacheKey, decoded.data.file);
  return decoded.data.file;
}

async function loadPatRuntime(character) {
  if (!character.pat) {
    return null;
  }
  const cacheKey = `${sourceMode()}|${character.pat.path}`;
  const cached = patCache.get(cacheKey);
  if (cached) {
    return cached;
  }
  const decoded = await loader.loadPat(character.pat);
  const runtime = extractPatRuntime(decoded.data.file);
  patCache.set(cacheKey, runtime);
  return runtime;
}

function populateAnimationSelect(animations, preferredId) {
  animationSelect.replaceChildren();
  const playable = animations.animations.filter((animation) => animation.frameCount > 0 && animation.nonempty);
  const choices = playable.length > 0 ? playable : animations.animations.filter((animation) => animation.frameCount > 0);
  for (const animation of choices) {
    const option = document.createElement('option');
    option.value = String(animation.id);
    const effectText = animation.effectIndices.length > 0 ? `, fx ${animation.effectIndices.join('/')}` : '';
    option.textContent = `${animation.id}: ${animation.name} (${animation.frameCount}f${effectText})`;
    animationSelect.append(option);
  }
  animationSelect.disabled = choices.length === 0;
  if (choices.length === 0) {
    animationSelect.append(new Option('No playable animations', ''));
    currentAnimation = null;
    player = null;
    return;
  }
  const selected = choices.find((animation) => animation.id === preferredId)
    ?? choices.find((animation) => animation.id === 0)
    ?? choices[0];
  animationSelect.value = String(selected.id);
  currentAnimation = selected;
}

function updateAnimationControls() {
  if (!player || !currentAnimation) {
    prevFrameButton.disabled = true;
    nextFrameButton.disabled = true;
    playButton.disabled = true;
    frameScrubber.disabled = true;
    frameScrubber.max = '0';
    frameScrubber.value = '0';
    frameReadout.textContent = '0 / 0';
    playButton.textContent = playing ? 'Pause' : 'Play';
    return;
  }
  const frameCount = player.animation.frames.length;
  const snapshot = player.snapshot();
  prevFrameButton.disabled = frameCount === 0;
  nextFrameButton.disabled = frameCount === 0;
  playButton.disabled = frameCount === 0;
  frameScrubber.disabled = frameCount === 0;
  frameScrubber.max = String(Math.max(0, frameCount - 1));
  frameScrubber.value = String(snapshot.frameIndex);
  frameReadout.textContent = frameCount > 0 ? `${snapshot.frameIndex + 1} / ${frameCount}` : '0 / 0';
  playButton.textContent = playing ? 'Pause' : 'Play';
}

function describeViewerState() {
  const parts = [`source=${sourceMode()}`];
  if (currentStage) {
    parts.push(`stage=${currentStage.key}`);
  }
  if (currentCharacter) {
    parts.push(`character=${currentCharacter.key}`);
  }
  if (currentHa6Record) {
    parts.push(`ha6=${currentHa6Record.path}`);
  }
  if (currentAnimation && player) {
    const snapshot = player.snapshot();
    const frame = snapshot.frame;
    const spriteText = frame?.hasSprite ? ` sprite=${frame.spriteIndex}` : '';
    const effectText = frame?.effects?.length ? ` effects=${frame.effects.map((effect) => effect.effectIndex).join(',')}` : '';
    parts.push(`animation=${currentAnimation.id}:${currentAnimation.name} frame=${snapshot.frameIndex + 1}/${currentAnimation.frameCount}${spriteText}${effectText}`);
  }
  if (currentCgSprites.length > 0) {
    parts.push(`cg=${currentCgSprites.length} sprites`);
  }
  if (currentPatRuntime) {
    parts.push(`pat=${currentPatRuntime.patterns.length} patterns`);
  }
  return parts.join(' | ');
}

async function loadCharacterAssets(character, ha6Record, paletteRow) {
  const token = ++animationLoadToken;
  setViewerStatus(`Loading ${character.key} (${ha6Record.path}, palette ${paletteRow < 0 ? 'CG default' : paletteRow})...`);
  try {
    const cgPromise = loadCgSprites(character, paletteRow);
    const ha6Promise = loadHa6File(ha6Record);
    const patPromise = loadPatRuntime(character);
    const [cgResult, ha6File, patRuntime] = await Promise.all([cgPromise, ha6Promise, patPromise]);
    if (token !== animationLoadToken) {
      return;
    }
    if (currentCgKey !== cgResult.cacheKey) {
      spriteCanvasCache.clear();
    }
    currentCgKey = cgResult.cacheKey;
    currentCgSprites = cgResult.sprites;
    currentCgBySlot = new Map(currentCgSprites.map((sprite) => [sprite.slot, sprite]));
    currentHa6Record = ha6Record;
    currentAnimations = extractHa6Animations(ha6File);
    currentPatRuntime = patRuntime;
    patGraphicCanvasCache.clear();
    patLayerCanvasCache.clear();
    const preferredAnimation = currentAnimation?.id;
    populateAnimationSelect(currentAnimations, preferredAnimation);
    if (currentAnimation) {
      player = new CharacterAnimationPlayer(currentAnimation, {
        fps: ANIMATION_FPS,
        loop: loopCheck.checked,
      });
      playing = true;
      accumulator = 0;
    } else {
      player = null;
      playing = false;
    }
    updateAnimationControls();
    setViewerStatus(describeViewerState());
    renderViewer();
  } catch (error) {
    if (token === animationLoadToken) {
      setViewerStatus(`Character load failed: ${formatError(error)}`);
    }
  }
}

async function selectCharacter(key) {
  const character = characters.find((entry) => entry.key === key);
  if (!character || !loader) {
    return;
  }
  currentCharacter = character;
  currentHa6Record = null;
  currentAnimations = null;
  currentAnimation = null;
  currentPatRuntime = null;
  player = null;
  playing = false;
  await populatePaletteSelect(character);
  populateHa6Select(character);
  await loadSeListForCharacter(character);
  const record = character.ha6.find((entry) => entry.path === ha6Select.value) ?? sortHa6Records(character.ha6, character.key)[0] ?? null;
  if (!record) {
    currentCharacter = null;
    animationSelect.replaceChildren(new Option('No HA6 scripts', ''));
    animationSelect.disabled = true;
    updateAnimationControls();
    renderViewer();
    return;
  }
  ha6Select.value = record.path;
  await loadCharacterAssets(character, record, Number(paletteSelect.value));
}

let currentAudioPlayback = null;

function clampNumber(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

function ensureAudioEngine() {
  if (!audioEngine) {
    audioEngine = new AudioEngine({ volume: Number(volumeInput.value) });
  }
  audioEngine.setVolume(Number(volumeInput.value));
  return audioEngine;
}

function drawAudioTimelineCanvas() {
  const width = audioTimelineCanvas.width;
  const height = audioTimelineCanvas.height;
  audioTimelineCtx.clearRect(0, 0, width, height);
  audioTimelineCtx.fillStyle = '#14171c';
  audioTimelineCtx.fillRect(0, 0, width, height);
  audioTimelineCtx.fillStyle = '#e8ebf2';
  audioTimelineCtx.font = '12px system-ui, sans-serif';
  audioTimelineCtx.fillText(audioTimelineLabel.slice(0, 92), 12, 17);
  if (!currentAudioTimeline) {
    audioTimelineCtx.fillStyle = '#aab2c5';
    audioTimelineCtx.fillText('Load a BGM or SE cue to populate timeline markers.', 12, 48);
    return;
  }
  const timeline = currentAudioTimeline;
  const duration = Math.max(0.001, timeline.duration);
  const left = 16;
  const right = width - 16;
  const top = 34;
  const barHeight = 24;
  const span = right - left;
  const timeAt = (seconds) => left + clampNumber(seconds / duration, 0, 1) * span;
  audioTimelineCtx.fillStyle = '#252a34';
  audioTimelineCtx.fillRect(left, top, span, barHeight);
  if (timeline.loopStart !== null && timeline.loopEnd !== null) {
    const loopLeft = timeAt(timeline.loopStart);
    const loopRight = timeAt(Math.min(timeline.loopEnd, duration));
    audioTimelineCtx.fillStyle = 'rgba(124, 196, 255, 0.24)';
    audioTimelineCtx.fillRect(loopLeft, top, Math.max(1, loopRight - loopLeft), barHeight);
  }
  for (const marker of timeline.markers) {
    const x = Math.round(timeAt(marker.time));
    audioTimelineCtx.fillStyle = marker.kind === 'loop'
      ? '#ffd166'
      : marker.kind === 'se'
        ? '#7cffb2'
        : '#aab2c5';
    audioTimelineCtx.fillRect(x, top - 5, 1, barHeight + 10);
  }
  const currentTime = currentAudioPlayback && currentAudioPlayback.playing
    ? currentAudioPlayback.currentTime
    : 0;
  const progressX = Math.round(timeAt(currentTime));
  audioTimelineCtx.fillStyle = '#ff8b8b';
  audioTimelineCtx.fillRect(progressX, top - 7, 2, barHeight + 14);
  audioTimelineCtx.fillStyle = '#aab2c5';
  audioTimelineCtx.font = '11px monospace';
  audioTimelineCtx.fillText(`${currentTime.toFixed(3)}s / ${timeline.duration.toFixed(3)}s`, left, height - 8);
  if (timeline.loopStart !== null) {
    audioTimelineCtx.fillText(`loop ${timeline.loopStart.toFixed(3)}s`, right - 110, 17);
  }
}

function populateBgmSelect(entries) {
  bgmSelect.replaceChildren();
  entries.forEach((entry, index) => {
    const title = entry.definition.title ? ` - ${entry.definition.title}` : '';
    bgmSelect.append(new Option(`${entry.definition.id}: ${entry.definition.file}${title}`, String(index)));
  });
  const defaultIndex = Math.max(0, entries.findIndex((entry) => entry.definition.id === 1));
  bgmSelect.value = String(defaultIndex);
}

function populateSeSelect(cues) {
  seSelect.replaceChildren();
  if (cues.length === 0) {
    seSelect.append(new Option('No SE cues for this character', ''));
    seSelect.disabled = true;
    return;
  }
  cues.forEach((cue, index) => {
    const suffix = cue.description ? ` - ${cue.description}` : '';
    seSelect.append(new Option(`${cue.index}: ${cue.name}${suffix}`, String(index)));
  });
  seSelect.disabled = false;
  seSelect.value = '0';
}

async function loadSeListForCharacter(character) {
  seCues = [];
  seSelect.replaceChildren();
  const key = character.key.toLowerCase();
  const listAsset = seLists.find((entry) => entry.key.toLowerCase() === key);
  if (!listAsset || !loader) {
    populateSeSelect([]);
    return;
  }
  try {
    seCues = await loader.loadSeList(listAsset.record);
    populateSeSelect(seCues);
  } catch (error) {
    seCues = [];
    populateSeSelect([]);
    setAudioStatus(`SE list load failed: ${formatError(error)}`);
  }
}

async function playSelectedBgm() {
  if (!loader || bgmEntries.length === 0) {
    return;
  }
  const entry = bgmEntries[Number(bgmSelect.value)];
  if (!entry || !entry.record) {
    setAudioStatus(`BGM entry has no OGG asset: ${bgmSelect.value}`);
    return;
  }
  try {
    const audio = ensureAudioEngine();
    await audio.resume();
    setAudioStatus(`Loading ${entry.record.path}...`);
    const loaded = await loader.readBytes(entry.record);
    const buffer = await audio.decodeAudioData(loaded.bytes);
    const bgmTimeline = buildBgmTimeline(entry.definition, buffer.duration);
    currentAudioTimeline = AudioTimeline.fromBgm(bgmTimeline);
    audioTimelineLabel = `BGM ${entry.definition.id}: ${entry.definition.title || entry.definition.file}`;
    if (bgmPlayback) {
      bgmPlayback.stop();
    }
    bgmPlayback = audio.playBuffer(buffer, {
      loop: entry.definition.loop,
      loopStart: bgmTimeline.loopStart ?? 0,
      loopEnd: bgmTimeline.loopEnd ?? buffer.duration,
      volume: 0.9,
    }, 'bgm');
    currentAudioPlayback = bgmPlayback;
    drawAudioTimelineCanvas();
    const loopText = entry.definition.loop
      ? `loop at ${(bgmTimeline.loopStart ?? 0).toFixed(3)}s`
      : 'no loop';
    setAudioStatus(`Playing BGM ${entry.definition.id}: ${entry.definition.title || entry.definition.file}\n` +
      `asset=${entry.record.path}\nduration=${buffer.duration.toFixed(3)}s | ${loopText}\n` +
      `markers=${currentAudioTimeline.markers.length} | source=${loaded.provenance.source}`);
  } catch (error) {
    setAudioStatus(`BGM playback failed: ${formatError(error)}`);
  }
}

function stopBgmPlayback() {
  const wasCurrent = currentAudioPlayback && currentAudioPlayback === bgmPlayback;
  if (bgmPlayback) {
    bgmPlayback.stop();
    bgmPlayback = null;
  }
  if (wasCurrent) {
    currentAudioPlayback = null;
  }
  setAudioStatus('BGM stopped.');
  drawAudioTimelineCanvas();
}

async function playSelectedSe() {
  if (!loader) {
    return;
  }
  const cue = seCues[Number(seSelect.value)];
  if (!cue) {
    setAudioStatus('No SE cue selected.');
    return;
  }
  const record = loader.getRecord(`se/battle_se/${cue.name}.wav`);
  if (!record) {
    setAudioStatus(`SE cue ${cue.index} (${cue.name}) does not have a matching WAV in the manifest.`);
    return;
  }
  try {
    const audio = ensureAudioEngine();
    await audio.resume();
    const loaded = await loader.readBytes(record);
    const buffer = await audio.decodeAudioData(loaded.bytes);
    if (sePlayback) {
      sePlayback.stop();
    }
    sePlayback = audio.playBuffer(buffer, { volume: 0.85 }, 'se');
    currentAudioTimeline = new AudioTimeline(buffer.duration, [
      createSeMarker(cue, 0, { frame: 0, duration: buffer.duration }),
    ]);
    audioTimelineLabel = `SE ${cue.index}: ${cue.name}`;
    currentAudioPlayback = sePlayback;
    drawAudioTimelineCanvas();
    setAudioStatus(`Playing SE ${cue.index}: ${cue.name}\nasset=${record.path}\n` +
      `duration=${buffer.duration.toFixed(3)}s | markers=${currentAudioTimeline.markers.length}`);
  } catch (error) {
    setAudioStatus(`SE playback failed: ${formatError(error)}`);
  }
}

function updateVolumeUI() {
  const volume = Number(volumeInput.value);
  volumeReadout.textContent = `${Math.round(volume * 100)}%`;
  if (audioEngine) {
    audioEngine.setVolume(volume);
  }
}

function handleAnimationForward(now) {
  const delta = lastAnimationTime === 0 ? 0 : Math.min(100, now - lastAnimationTime);
  lastAnimationTime = now;
  if (player && playing && currentAnimation && currentAnimation.frameCount > 0) {
    const speed = Number(speedInput.value) || 1;
    accumulator += (delta * ANIMATION_FPS * speed) / 1000;
    const steps = Math.min(12, Math.floor(accumulator));
    if (steps > 0) {
      accumulator -= steps;
      player.advance(steps);
      updateAnimationControls();
      setViewerStatus(describeViewerState());
      renderViewer();
    }
  }
  if (currentAudioPlayback && currentAudioPlayback.playing) {
    drawAudioTimelineCanvas();
  }
  requestAnimationFrame(handleAnimationForward);
}

function handleAnimationSelect() {
  if (!currentAnimations) {
    return;
  }
  const animation = currentAnimations.byId.get(Number(animationSelect.value));
  if (!animation) {
    return;
  }
  currentAnimation = animation;
  player = new CharacterAnimationPlayer(animation, {
    fps: ANIMATION_FPS,
    loop: loopCheck.checked,
  });
  playing = true;
  accumulator = 0;
  updateAnimationControls();
  setViewerStatus(describeViewerState());
  renderViewer();
}

function stepAnimation(delta) {
  if (!player || !currentAnimation || currentAnimation.frameCount === 0) {
    return;
  }
  playing = false;
  const count = currentAnimation.frameCount;
  const nextFrame = (player.frameIndex + delta + count) % count;
  player.seekFrame(nextFrame, true);
  updateAnimationControls();
  setViewerStatus(describeViewerState());
  renderViewer();
}

stageSelect.addEventListener('change', async () => {
  try {
    await selectStage(stageSelect.value);
    setViewerStatus(describeViewerState());
  } catch (error) {
    setViewerStatus(`Stage load failed: ${formatError(error)}`);
  }
});

characterSelect.addEventListener('change', async () => {
  try {
    await selectCharacter(characterSelect.value);
  } catch (error) {
    setViewerStatus(`Character load failed: ${formatError(error)}`);
  }
});

ha6Select.addEventListener('change', async () => {
  if (!currentCharacter) {
    return;
  }
  const record = currentCharacter.ha6.find((entry) => entry.path === ha6Select.value);
  if (record) {
    await loadCharacterAssets(currentCharacter, record, Number(paletteSelect.value));
  }
});

animationSelect.addEventListener('change', handleAnimationSelect);

paletteSelect.addEventListener('change', async () => {
  if (currentCharacter && currentHa6Record) {
    await loadCharacterAssets(currentCharacter, currentHa6Record, Number(paletteSelect.value));
  }
});

sourceModeSelect.addEventListener('change', async () => {
  if (!loader) {
    return;
  }
  loader.source.preferPreExtracted = sourceModeSelect.value !== 'range';
  clearStageCaches();
  try {
    if (currentStage) {
      await selectStage(currentStage.key);
    }
    if (currentCharacter) {
      currentAnimation = null;
      await selectCharacter(currentCharacter.key);
    }
  } catch (error) {
    setViewerStatus(`Source mode switch failed: ${formatError(error)}`);
  }
});

prevFrameButton.addEventListener('click', () => stepAnimation(-1));
nextFrameButton.addEventListener('click', () => stepAnimation(1));

playButton.addEventListener('click', () => {
  if (!player) {
    return;
  }
  playing = !playing;
  accumulator = 0;
  updateAnimationControls();
});

loopCheck.addEventListener('change', () => {
  if (player) {
    player.loop = loopCheck.checked;
    if (player.loop && player.finished) {
      player.reset(0);
    }
    updateAnimationControls();
    renderViewer();
  }
});

frameScrubber.addEventListener('input', () => {
  if (!player) {
    return;
  }
  playing = false;
  player.seekFrame(Number(frameScrubber.value), player.loop);
  updateAnimationControls();
  setViewerStatus(describeViewerState());
  renderViewer();
});

speedInput.addEventListener('input', () => {
  speedReadout.textContent = `${Number(speedInput.value).toFixed(2)}x`;
});

volumeInput.addEventListener('input', updateVolumeUI);
playBgmButton.addEventListener('click', playSelectedBgm);
stopBgmButton.addEventListener('click', stopBgmPlayback);
playSeButton.addEventListener('click', playSelectedSe);

async function initializeViewer() {
  try {
    const baseUrl = new URL('../../', import.meta.url).href;
    const manifestUrl = new URL('../assets/asset_manifest.json', import.meta.url).href;
    setViewerStatus('Loading manifest and indexes...');
    loader = await AssetLoader.open({
      manifestUrl,
      baseUrl,
      archiveBaseUrl: baseUrl,
      preferPreExtracted: true,
      verifyHashes: false,
    });
    const [characterList, stageList, bgmList] = await Promise.all([
      loader.resolveCharacters(),
      loader.resolveStages(),
      loader.resolveBgm(),
    ]);
    characters = characterList;
    stages = stageList.filter((stage) => stage.images.length > 0 || stage.record);
    bgmEntries = bgmList.filter((entry) => entry.record);
    seLists = loader.resolveSeLists();

    stageSelect.replaceChildren();
    for (const stage of stages) {
      const label = stage.definition
        ? `#${stage.id} ${stage.definition.dataFile || stage.key}`
        : stage.key;
      stageSelect.append(new Option(`${label} (${stage.images.length} layers)`, stage.key));
    }
    characterSelect.replaceChildren();
    for (const character of characters) {
      const scripts = character.ha6.length > 0 ? ` - ${character.ha6.length} HA6` : '';
      const pat = character.pat ? ' + PAT' : '';
      characterSelect.append(new Option(`${character.key}${scripts}${pat}`, character.key));
    }
    populateBgmSelect(bgmEntries);
    populateSeSelect([]);
    updateVolumeUI();
    speedReadout.textContent = `${Number(speedInput.value).toFixed(2)}x`;
    drawAudioTimelineCanvas();

    if (stages.length > 0) {
      const defaultStage = stages.find((stage) => stage.key === 'bg01') ?? stages[0];
      stageSelect.value = defaultStage.key;
      await selectStage(defaultStage.key);
    }
    if (characters.length > 0) {
      const defaultCharacter = characters.find((character) => character.key === 'arc') ?? characters[0];
      characterSelect.value = defaultCharacter.key;
      await selectCharacter(defaultCharacter.key);
    }
    setViewerStatus(describeViewerState());
    requestAnimationFrame(handleAnimationForward);
  } catch (error) {
    setViewerStatus(`Viewer initialization failed: ${formatError(error)}`);
  }
}

function setFileStatus(value) {
  fileStatus.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function clearPreview() {
  for (const url of previewObjectUrls) {
    URL.revokeObjectURL(url);
  }
  previewObjectUrls = [];
  while (previewElement.firstChild) {
    previewElement.removeChild(previewElement.firstChild);
  }
}

function bytesToHex(bytes, limit = 128) {
  const shown = bytes.subarray(0, Math.min(bytes.length, limit));
  return Array.from(shown, (value) => value.toString(16).padStart(2, '0')).join(' ');
}

function appendImage(decoded, caption) {
  const figure = document.createElement('figure');
  const canvas = document.createElement('canvas');
  canvas.width = decoded.width;
  canvas.height = decoded.height;
  const context = canvas.getContext('2d');
  const pixels = new Uint8ClampedArray(decoded.rgba);
  context.putImageData(new ImageData(pixels, decoded.width, decoded.height), 0, 0);
  const label = document.createElement('figcaption');
  label.textContent = `${caption} - ${decoded.width}x${decoded.height}`;
  figure.append(canvas, label);
  previewElement.append(figure);
}

function appendTextBlock(title, text) {
  const details = document.createElement('details');
  details.open = true;
  const summary = document.createElement('summary');
  summary.textContent = title;
  const pre = document.createElement('pre');
  pre.textContent = text;
  details.append(summary, pre);
  previewElement.append(details);
}

function appendSprites(sprites, label, limit = 80) {
  const shown = sprites.slice(0, limit);
  for (const sprite of shown) {
    appendImage(sprite, `${label} slot ${sprite.slot} ${sprite.name} mode ${sprite.mode}`);
  }
  if (sprites.length > limit) {
    const notice = document.createElement('div');
    notice.className = 'notice';
    notice.textContent = `Showing ${limit} of ${sprites.length} sprites.`;
    previewElement.append(notice);
  }
}

async function previewPng(bytes, name) {
  const info = validatePng(bytes);
  setFileStatus({
    file: name,
    kind: 'png',
    width: info.width,
    height: info.height,
    bitDepth: info.bitDepth,
    colorType: info.colorType,
    chunks: info.chunkCount,
  });
  const blob = new Blob([bytes], { type: 'image/png' });
  const bitmap = await createImageBitmap(blob);
  const figure = document.createElement('figure');
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close();
  const caption = document.createElement('figcaption');
  caption.textContent = `${name} - ${info.width}x${info.height}`;
  figure.append(canvas, caption);
  previewElement.append(figure);
}

async function previewAsset(name, bytes) {
  clearPreview();
  const lower = name.toLowerCase();
  if (lower.endsWith('.dds')) {
    const decoded = decodeDds(bytes);
    setFileStatus({ file: name, kind: 'dds', width: decoded.width, height: decoded.height });
    appendImage(decoded, name);
    return;
  }
  if (lower.endsWith('.bmp')) {
    const decoded = decodeBmp(bytes);
    setFileStatus({ file: name, kind: 'bmp', width: decoded.width, height: decoded.height });
    appendImage(decoded, name);
    return;
  }
  if (lower.endsWith('.pal')) {
    const decoded = decodePal(bytes);
    setFileStatus({ file: name, kind: 'pal', width: decoded.width, height: decoded.height });
    appendImage(decoded, name);
    return;
  }
  if (lower.endsWith('.png')) {
    await previewPng(bytes, name);
    return;
  }
  if (lower.endsWith('.cg')) {
    const sprites = decodeCg(bytes);
    setFileStatus({
      file: name,
      kind: 'cg',
      sprites: sprites.length,
      modes: [...new Set(sprites.map((sprite) => sprite.mode))].sort(),
    });
    appendSprites(sprites, name);
    return;
  }
  if (lower.endsWith('.dat') && isBgmake(bytes)) {
    const archive = parseBgmake(bytes);
    const sprites = archive.cg.length > 0 ? decodeCg(archive.cg) : [];
    setFileStatus({
      file: name,
      kind: 'bgmake',
      size: archive.size,
      secondaryOffset: archive.secondaryOffset,
      secondarySize: archive.secondarySize,
      cgOffset: archive.cgOffset,
      cgSize: archive.cgSize,
      strings: archive.strings.length,
      sprites: sprites.length,
    });
    if (archive.strings.length > 0) {
      appendTextBlock('Secondary strings', archive.strings.join('\n'));
    }
    appendSprites(sprites, name);
    return;
  }
  if (lower.endsWith('.lst')) {
    const list = parseLst(bytes);
    setFileStatus({ file: name, kind: 'lst', declaredCount: list.declaredCount, count: list.count });
    appendTextBlock('Names', list.names.join('\n'));
    return;
  }
  if (lower.endsWith('.ha6')) {
    const parsed = parseHa6(bytes);
    setFileStatus({
      file: name,
      kind: 'ha6',
      declaredCount: parsed.declaredCount,
      records: parsed.records.length,
      nonemptyCount: parsed.nonemptyCount,
      endOffset: parsed.endOffset,
    });
    const lines = [];
    for (const entry of parsed.records) {
      if (!entry.nonempty) {
        continue;
      }
      lines.push(`PSTR id=${entry.id} offset=0x${entry.offset.toString(16)} content=${entry.contentLength} bytes instructions=${entry.instructions.length}`);
      for (const instruction of entry.instructions.slice(0, 16)) {
        lines.push(`  +0x${instruction.offset.toString(16)} ${instruction.tag} [${instruction.operandLength}]`);
      }
      if (lines.length > 400) {
        break;
      }
    }
    appendTextBlock('Non-empty HA6 entries', lines.join('\n') || '(none)');
    return;
  }
  if (lower.endsWith('.pat')) {
    const parsed = parsePat(bytes);
    setFileStatus({
      file: name,
      kind: 'pat',
      records: parsed.records.length,
      patterns: parsed.patterns.length,
      sprites: parsed.sprites.length,
      graphics: parsed.graphics.length,
    });
    const lines = parsed.patterns.slice(0, 200).map((pattern) => `+0x${pattern.offset.toString(16)} ${pattern.name}`);
    appendTextBlock('PANM patterns', lines.join('\n') || '(none)');
    return;
  }
  if (lower.endsWith('.wav') || lower.endsWith('.ogg')) {
    const blob = new Blob([bytes], { type: lower.endsWith('.wav') ? 'audio/wav' : 'audio/ogg' });
    const url = URL.createObjectURL(blob);
    previewObjectUrls.push(url);
    const audio = document.createElement('audio');
    audio.controls = true;
    audio.src = url;
    previewElement.append(audio);
    setFileStatus({ file: name, kind: lower.endsWith('.wav') ? 'wav' : 'ogg', bytes: bytes.length });
    return;
  }
  if (lower.endsWith('.txt') || lower.endsWith('.ini') || !lower.includes('.')) {
    const text = decodeTextFile(bytes);
    setFileStatus({ file: name, kind: 'text', bytes: bytes.length, characters: text.length });
    appendTextBlock('UTF-8 text preview', text.slice(0, 30000));
    return;
  }
  const strings = findAsciiStrings(bytes, 4).slice(0, 200);
  setFileStatus({
    file: name,
    kind: 'binary',
    bytes: bytes.length,
    headerHex: bytesToHex(bytes, 128),
    asciiStrings: strings.length,
  });
  appendTextBlock(
    'ASCII strings',
    strings.map((item) => `0x${item.offset.toString(16).padStart(8, '0')} ${item.value}`).join('\n'),
  );
}

async function loadPac(file) {
  clearPreview();
  const prefix = new Uint8Array(await file.slice(0, 0x34).arrayBuffer());
  if (prefix.length < 0x34) {
    throw new Error('File is too short for a FilePac header');
  }
  const headerSize = new DataView(prefix.buffer).getUint32(0x18, true);
  if (headerSize < 0x34 || headerSize > file.size) {
    throw new Error(`Invalid FilePac header size ${headerSize} for ${file.size}-byte file`);
  }
  const tableBytes = new Uint8Array(await file.slice(0, headerSize).arrayBuffer());
  const archive = parseFilePac(tableBytes, { fileSize: file.size });
  const uniqueEntries = archive.uniqueEntries();
  const byIndex = new Map(uniqueEntries.map((item) => [item.entry.index, item]));
  currentPac = { file, archive, byIndex };
  entrySelect.disabled = false;
  entrySelect.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = `Select one of ${archive.files.length} entries`;
  entrySelect.append(placeholder);
  for (const item of uniqueEntries) {
    const option = document.createElement('option');
    option.value = String(item.entry.index);
    option.textContent = `${item.relativePath} (${item.entry.size.toLocaleString()} bytes)`;
    entrySelect.append(option);
  }
  setFileStatus({
    file: file.name,
    kind: 'filepac',
    version: archive.header.version,
    headerSize: archive.header.headerSize,
    payloadSize: archive.header.payloadSize,
    directories: archive.header.directoryCount,
    files: archive.header.fileCount,
    payloadStep: archive.header.payloadStep,
    blockSize: archive.header.blockSize,
  });
  const notice = document.createElement('div');
  notice.className = 'notice';
  notice.textContent = 'Archive tables loaded. Pick an entry above to range-read and decrypt it locally.';
  previewElement.append(notice);
}

fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  if (!file) {
    return;
  }
  currentPac = null;
  entrySelect.disabled = true;
  entrySelect.replaceChildren(new Option('Select a .p archive first'));
  try {
    if (file.name.toLowerCase().endsWith('.p')) {
      await loadPac(file);
    } else {
      const bytes = new Uint8Array(await file.arrayBuffer());
      await previewAsset(file.name, bytes);
    }
  } catch (error) {
    clearPreview();
    setFileStatus(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
});

entrySelect.addEventListener('change', async () => {
  if (!currentPac || entrySelect.value === '') {
    return;
  }
  const index = Number(entrySelect.value);
  const { file, archive } = currentPac;
  try {
    const entry = archive.files[index];
    if (!entry) {
      throw new RangeError(`Archive entry index out of range: ${index}`);
    }
    const relative = currentPac.byIndex.get(index)?.relativePath ?? entry.name;
    const start = archive.header.headerSize + entry.payloadOffset;
    const payload = new Uint8Array(await file.slice(start, start + entry.size).arrayBuffer());
    const decrypted = archive.extractEntry(entry, payload);
    await previewAsset(relative, decrypted);
  } catch (error) {
    clearPreview();
    setFileStatus(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
});

initializeViewer();
