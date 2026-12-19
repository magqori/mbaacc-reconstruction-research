import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  AssetLoader,
  AssetSource,
  AssetSourceError,
  AudioEngine,
  AudioPlayback,
  AudioTimeline,
  CharacterAnimationPlayer,
  CgReader,
  AssetManifestIndex,
  buildBgmTimeline,
  buildStageLayerLayouts,
  composeStageLayers,
  createAnimationDrawList,
  createCgSpriteLayouts,
  createSeMarker,
  cropRgba,
  decodeAssetBytes,
  decodeBgmakeCg,
  decodeCg,
  decodeTextFile,
  decodeWavToFloat32,
  decodePatGraphic,
  drawAtlasCmd,
  executeDecodeRequest,
  extractHa6Animations,
  extractPatRuntime,
  findHa6Animation,
  findPatPattern,
  fitImageToCanvas,
  flipRgba,
  frameAtTick,
  getPaletteRowBytes,
  getPaletteRowColors,
  makeDecodeResponse,
  normalizeFrameIndex,
  normalizePaletteColors,
  packAtlas,
  parseBgList,
  parseBgmake,
  parseBgmList,
  parseHa6,
  parsePal,
  parsePat,
  parseSeList,
  parseWavHeader,
  remapRgbaByPalette,
  resolveCgFrameDraw,
  resolvePatPatternLayers,
} from '../dist/index.js';
import { projectPath, readProject, readProjectJson, readRaw, sha256Hex } from './helpers.mjs';

const manifest = readProjectJson('reconstruction', 'assets', 'asset_manifest.json');
const manifestByPath = new Map(manifest.files.map((record) => [record.path, record]));

function bytesOf(value) {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (typeof value === 'string') {
    return Buffer.from(value);
  }
  return new Uint8Array(value);
}

function arrayBufferCopy(bytes) {
  const copy = Uint8Array.from(bytesOf(bytes));
  return copy.buffer;
}

function makeHttpResponse(status, bytes, headers = {}) {
  const normalized = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
  );
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      get(name) {
        return normalized[String(name).toLowerCase()] ?? null;
      },
    },
    async arrayBuffer() {
      return arrayBufferCopy(bytes);
    },
  };
}

function resolveProjectFilePath(url) {
  const parsed = new URL(String(url), 'https://example.test/');
  const pathname = decodeURIComponent(parsed.pathname);
  if (pathname === '/reconstruction/assets/asset_manifest.json') {
    return projectPath('reconstruction', 'assets', 'asset_manifest.json');
  }
  if (pathname.startsWith('/extracted/')) {
    return projectPath(...pathname.slice(1).split('/'));
  }
  if (/^\/000\d\.p$/.test(pathname)) {
    return projectPath(pathname.slice(1));
  }
  return null;
}

function createMockFetch(options = {}) {
  const requests = [];
  const fetch = async (url, init = {}) => {
    const rangeHeader = init.headers?.Range ?? null;
    requests.push({ url: String(url), range: rangeHeader });
    if (options.failUrl && String(url).includes(options.failUrl)) {
      throw new Error('simulated network failure');
    }
    if (options.resolve) {
      const resolved = options.resolve(String(url));
      if (resolved === null || resolved === undefined) {
        return makeHttpResponse(404, new Uint8Array(0));
      }
      const bytes = bytesOf(resolved);
      if (rangeHeader && !options.ignoreRange) {
        const match = rangeHeader.match(/^bytes=(\d+)-(\d+)$/);
        const start = Number(match[1]);
        const end = Math.min(Number(match[2]), bytes.length - 1);
        const contentRange = options.badContentRange
          ? `bytes 0-0/${bytes.length}`
          : `bytes ${start}-${end}/${bytes.length}`;
        return makeHttpResponse(206, bytes.subarray(start, end + 1), { 'Content-Range': contentRange });
      }
      return makeHttpResponse(200, bytes);
    }
    const filePath = resolveProjectFilePath(url);
    if (!filePath || !fs.existsSync(filePath)) {
      return makeHttpResponse(404, new Uint8Array(0));
    }
    if (!rangeHeader) {
      return makeHttpResponse(200, fs.readFileSync(filePath));
    }
    if (options.ignoreRange) {
      return makeHttpResponse(200, fs.readFileSync(filePath));
    }
    const match = rangeHeader.match(/^bytes=(\d+)-(\d+)$/);
    assert.ok(match, `unexpected Range header: ${rangeHeader}`);
    const total = fs.statSync(filePath).size;
    const start = Number(match[1]);
    const end = Math.min(Number(match[2]), total - 1);
    if (start > end || start >= total) {
      return makeHttpResponse(416, new Uint8Array(0));
    }
    const slice = Buffer.alloc(end - start + 1);
    const fd = fs.openSync(filePath, 'r');
    try {
      assert.equal(fs.readSync(fd, slice, 0, slice.length, start), slice.length);
    } finally {
      fs.closeSync(fd);
    }
    const contentRange = options.badContentRange
      ? `bytes 0-0/${total}`
      : `bytes ${start}-${end}/${total}`;
    return makeHttpResponse(206, slice, { 'Content-Range': contentRange });
  };
  return { fetch, requests };
}

function buildTinyCg() {
  const unit = 1;
  const frameTable = 0x4f30;
  const recordSize = 0x48;
  const localPalette = Buffer.alloc(1024);
  localPalette.set([40, 50, 60, 255], 4);
  const slots = [
    { slot: 0, name: 'global.bmp', mode: 0, payload: Buffer.from([1]) },
    { slot: 1, name: 'local.bmp', mode: 2, payload: Buffer.concat([localPalette, Buffer.from([1])]) },
  ];
  let cursor = frameTable + slots.length * 0x18;
  const records = slots.map((slot) => {
    const record = Buffer.alloc(recordSize + slot.payload.length);
    record.write(slot.name, 0, 'ascii');
    record.writeUInt32LE(slot.mode, 0x20);
    record.writeInt32LE(0, 0x30);
    record.writeInt32LE(0, 0x34);
    record.writeInt32LE(0, 0x38);
    record.writeInt32LE(0, 0x3c);
    record.writeUInt32LE(slots.indexOf(slot), 0x40);
    record.writeUInt16LE(1, 0x44);
    slot.payload.copy(record, 0x48);
    const offset = cursor;
    cursor += record.length;
    return { offset, record };
  });
  const file = Buffer.alloc(cursor);
  file.write('BMP Cutter3', 0, 'ascii');
  file.set([0, 0, 0, 255], 0x14);
  file.set([10, 20, 30, 255], 0x14 + 4);
  file.writeUInt32LE(unit, 0x2024);
  for (let index = 0; index < 3000; index += 1) {
    file.writeInt32LE(-1, 0x2044 + index * 4);
  }
  file.writeInt32LE(records[0].offset, 0x2044);
  file.writeInt32LE(records[1].offset, 0x2044 + 4);
  file.writeUInt32LE(frameTable, 0x4f24);
  for (let index = 0; index < slots.length; index += 1) {
    const offset = frameTable + index * 0x18;
    file.writeInt32LE(0, offset);
    file.writeInt32LE(0, offset + 4);
    file.writeInt32LE(1, offset + 8);
    file.writeInt32LE(1, offset + 12);
    file.writeInt32LE(0, offset + 16);
    file.writeInt32LE(index, offset + 20);
    records[index].record.copy(file, records[index].offset);
  }
  return file;
}

function buildPcmWav8(samples, sampleRate = 8000) {
  const data = Buffer.from(samples.map((sample) => Math.max(0, Math.min(255, Math.round((sample + 1) * 127.5)))));
  const fmt = Buffer.alloc(24);
  fmt.write('fmt ', 0, 'ascii');
  fmt.writeUInt32LE(16, 4);
  fmt.writeUInt16LE(1, 8);
  fmt.writeUInt16LE(1, 10);
  fmt.writeUInt32LE(sampleRate, 12);
  fmt.writeUInt32LE(sampleRate, 16);
  fmt.writeUInt16LE(1, 20);
  fmt.writeUInt16LE(8, 22);
  const dataHeader = Buffer.alloc(8);
  dataHeader.write('data', 0, 'ascii');
  dataHeader.writeUInt32LE(data.length, 4);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 'ascii');
  riff.writeUInt32LE(4 + fmt.length + dataHeader.length + data.length, 4);
  riff.write('WAVE', 8, 'ascii');
  return Buffer.concat([riff, fmt, dataHeader, data]);
}

class FakeAudioParam {
  constructor() {
    this.value = 1;
  }
}

class FakeGainNode {
  constructor() {
    this.gain = new FakeAudioParam();
    this.connected = [];
  }

  connect(target) {
    this.connected.push(target);
  }

  disconnect() {
    this.connected = [];
  }
}

class FakeBufferSource {
  constructor() {
    this.buffer = null;
    this.loop = false;
    this.loopStart = 0;
    this.loopEnd = 0;
    this.playbackRate = new FakeAudioParam();
    this.onended = null;
    this.started = [];
    this.stopped = [];
    this.connected = [];
  }

  connect(target) {
    this.connected.push(target);
  }

  disconnect() {
    this.connected = [];
  }

  start(when, offset) {
    this.started.push([when, offset]);
  }

  stop(when) {
    this.stopped.push(when);
    if (this.onended) {
      this.onended();
    }
  }
}

class FakeAudioContext {
  constructor() {
    this.currentTime = 10;
    this.state = 'running';
    this.destination = { id: 'destination' };
    this.sources = [];
    this.gains = [];
  }

  createBufferSource() {
    const source = new FakeBufferSource();
    this.sources.push(source);
    return source;
  }

  createGain() {
    const gain = new FakeGainNode();
    this.gains.push(gain);
    return gain;
  }

  async decodeAudioData(buffer) {
    return { duration: 1.25, byteLength: buffer.byteLength };
  }
}

test('palette rows, remapping, and CG palette overrides behave deterministically', () => {
  const pal = parsePal(readRaw('0002/data/arc.pal'));
  assert.equal(pal.count, 64);
  const row = getPaletteRowBytes(pal, 1);
  assert.equal(row.length, 1024);
  assert.equal(getPaletteRowColors(pal, 1).length, 256);
  assert.deepEqual(Array.from(row.subarray(4, 8)), [248, 222, 208, 255]);
  assert.throws(() => getPaletteRowBytes(pal, 64), /out of range/);
  assert.throws(() => getPaletteRowBytes(pal, -1), /out of range/);

  const source = [[10, 20, 30, 255], [40, 50, 60, 255]];
  const target = [[11, 21, 31, 255], [41, 51, 61, 128]];
  const remapped = remapRgbaByPalette(
    Uint8Array.of(10, 20, 30, 77, 99, 99, 99, 255),
    source,
    target,
  );
  assert.deepEqual(Array.from(remapped), [11, 21, 31, 77, 99, 99, 99, 255]);
  const black = remapRgbaByPalette(
    Uint8Array.of(10, 20, 30, 77, 99, 99, 99, 255),
    source,
    target,
    { unmatched: 'black' },
  );
  assert.deepEqual(Array.from(black), [11, 21, 31, 77, 0, 0, 0, 255]);
  assert.equal(normalizePaletteColors(row).length, 256);

  const tiny = buildTinyCg();
  const defaultSprites = decodeCg(tiny);
  assert.deepEqual(Array.from(defaultSprites[0].rgba), [10, 20, 30, 255]);
  assert.deepEqual(Array.from(defaultSprites[1].rgba), [40, 50, 60, 255]);
  assert.equal(defaultSprites[0].left, 0);
  assert.equal(defaultSprites[0].top, 0);
  assert.equal(defaultSprites[0].frameCount, 1);

  const overrideRow = new Uint8Array(1024);
  overrideRow.set([100, 110, 120, 255], 4);
  const swapped = decodeCg(tiny, { palette: overrideRow });
  assert.deepEqual(Array.from(swapped[0].rgba), [100, 110, 120, 255]);
  assert.deepEqual(Array.from(swapped[1].rgba), [40, 50, 60, 255]);
  const allSwapped = decodeCg(tiny, { palette: overrideRow, paletteMode: 'all' });
  assert.deepEqual(Array.from(allSwapped[1].rgba), [100, 110, 120, 255]);
});

test('atlas packing preserves pixels, pivots, crops, flips, and deterministic layout', () => {
  const red = { id: 'red', width: 4, height: 2, rgba: new Uint8Array(32), pivotX: 1, pivotY: 2 };
  const blue = { id: 'blue', width: 2, height: 4, rgba: new Uint8Array(32), pivotX: 0.5, pivotY: 1.5 };
  const green = { id: 'green', width: 2, height: 2, rgba: new Uint8Array(16) };
  for (let offset = 0; offset < red.rgba.length; offset += 4) {
    red.rgba.set([255, 0, 0, 255], offset);
  }
  for (let offset = 0; offset < blue.rgba.length; offset += 4) {
    blue.rgba.set([0, 0, 255, 255], offset);
  }
  for (let offset = 0; offset < green.rgba.length; offset += 4) {
    green.rgba.set([0, 255, 0, 255], offset);
  }
  const page = packAtlas([red, blue, green], { maxWidth: 8, padding: 1, powerOfTwo: true });
  assert.equal(page.width & (page.width - 1), 0);
  assert.equal(page.height & (page.height - 1), 0);
  assert.deepEqual(page.entries.map((entry) => entry.id), ['red', 'blue', 'green']);
  assert.equal(page.byId.get('red').x, 1);
  assert.equal(page.byId.get('red').pivotX, 1);
  assert.equal(page.byId.get('red').pivotY, 2);
  for (const entry of page.entries) {
    const offset = (entry.y * page.width + entry.x) * 4;
    assert.ok(page.rgba[offset + 3] > 0, entry.id);
  }
  const redOffset = (page.byId.get('red').y * page.width + page.byId.get('red').x) * 4;
  assert.deepEqual(Array.from(page.rgba.subarray(redOffset, redOffset + 4)), [255, 0, 0, 255]);
  const deterministic = packAtlas([green, blue, red], { maxWidth: 8, padding: 1, powerOfTwo: true });
  assert.deepEqual(deterministic.entries.map((entry) => entry.id), ['green', 'blue', 'red']);
  assert.throws(() => packAtlas([red, { ...blue, id: 'red' }]), /duplicate atlas item id/);
  assert.throws(() => packAtlas([{ ...red, rgba: new Uint8Array(0) }]), /RGBA length/);

  const cropped = cropRgba(page, page.byId.get('red').x, page.byId.get('red').y, 4, 2);
  assert.deepEqual(Array.from(cropped.rgba.subarray(0, 4)), [255, 0, 0, 255]);
  assert.deepEqual(Array.from(flipRgba(cropped).rgba.subarray(0, 4)), [255, 0, 0, 255]);
  assert.throws(() => cropRgba(page, page.width - 1, 0, 2, 1), /outside/);
  const drawn = drawAtlasCmd(page, { entry: page.byId.get('blue'), scaleX: 2, scaleY: 2, alpha: 0.5 });
  assert.equal(drawn.width, 4);
  assert.equal(drawn.height, 8);
  assert.equal(drawn.rgba[3], 128);
});

test('bgmake stage definitions and background layer composition work from retail data', () => {
  const definitions = parseBgList(decodeTextFile(readRaw('0000/bg/BgList.ini')));
  assert.equal(definitions.length, 56);
  const bg02 = definitions.find((entry) => entry.id === 2);
  assert.equal(bg02.dataFile, 'bg02');
  assert.equal(bg02.selectable, true);
  assert.equal(definitions.find((entry) => entry.id === 3).stageColor, 0.5);
  assert.equal(definitions.find((entry) => entry.id === 44).giantStage, true);

  const fit = fitImageToCanvas(200, 100, 100, 100, { fit: 'cover' });
  assert.equal(fit.scaleX, 1);
  assert.equal(fit.scaleY, 1);
  assert.equal(fit.x, -50);
  const contained = fitImageToCanvas(200, 100, 100, 100, { fit: 'contain' });
  assert.equal(contained.scaleX, 0.5);
  assert.equal(contained.x, 0);
  assert.equal(contained.y, 25);

  const layouts = buildStageLayerLayouts([
    { id: 'a', width: 200, height: 100 },
    { id: 'b', width: 100, height: 50 },
  ], { width: 100, height: 100 });
  assert.equal(layouts[0].visible, true);
  assert.equal(layouts[1].visible, false);
  assert.equal(layouts[1].x, 0);
  assert.equal(layouts[1].y, 25);

  const red = new Uint8Array(2 * 2 * 4);
  for (let offset = 0; offset < red.length; offset += 4) {
    red.set([255, 0, 0, 255], offset);
  }
  const blue = Uint8Array.of(0, 0, 255, 255);
  const composed = composeStageLayers([
    { id: 'red', width: 2, height: 2, rgba: red, x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1 },
    { id: 'blue', width: 1, height: 1, rgba: blue, x: 1, y: 1, scaleX: 1, scaleY: 1, opacity: 1 },
  ], { width: 2, height: 2 });
  assert.deepEqual(Array.from(composed.rgba.subarray(0, 4)), [255, 0, 0, 255]);
  assert.deepEqual(Array.from(composed.rgba.subarray(12, 16)), [0, 0, 255, 255]);
  const additive = composeStageLayers([
    { id: 'red', width: 1, height: 1, rgba: Uint8Array.of(100, 10, 10, 255), x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1 },
    { id: 'blue', width: 1, height: 1, rgba: Uint8Array.of(10, 10, 100, 128), x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1, blendMode: 'add' },
  ], { width: 1, height: 1 });
  assert.ok(additive.rgba[0] > 100);
  assert.ok(additive.rgba[2] > 10);
});

test('HA6 animation extraction and PAT runtime resolve retail frames and effect layers', () => {
  const ha6 = parseHa6(readRaw('0002/data/arc.HA6'));
  const animations = extractHa6Animations(ha6);
  assert.equal(animations.animations.length, 1000);
  assert.equal(animations.nonemptyCount, 342);
  const idle = findHa6Animation(animations, '立ち');
  assert.equal(idle.id, 0);
  assert.equal(idle.frameCount, 24);
  assert.deepEqual(idle.frames.slice(0, 4).map((frame) => frame.spriteIndex), [0, 1, 2, 3]);
  const weak = findHa6Animation(animations, 1);
  assert.equal(weak.name, '立ち弱攻撃');
  assert.equal(weak.frameCount, 8);
  assert.deepEqual(weak.frames.map((frame) => frame.spriteIndex), [24, 25, 26, 27, 28, 29, 30, 31]);
  assert.equal(weak.frames[1].offsetX, 3);
  assert.equal(weak.frames[1].offsetY, 8);
  assert.equal(weak.frames[2].effects[0].effectIndex, 1);
  assert.equal(normalizeFrameIndex(8, 9, true), 1);
  assert.equal(normalizeFrameIndex(8, 9, false), 7);
  assert.equal(frameAtTick(weak, 8, true).spriteIndex, 24);
  assert.throws(() => findHa6Animation(animations, 'missing animation'), /not found/);

  const player = new CharacterAnimationPlayer(weak, { fps: 60, loop: true });
  assert.equal(player.snapshot().frame.spriteIndex, 24);
  assert.equal(player.advance(1).frame.spriteIndex, 25);
  assert.equal(player.advance(7).frame.spriteIndex, 24);
  player.loop = false;
  player.reset(10);
  assert.equal(player.snapshot().finished, true);
  assert.equal(player.snapshot().frame.spriteIndex, 31);
  assert.throws(() => player.advance(-1), /invalid advance ticks/);
  assert.throws(() => player.seekFrame(-1), /invalid frame index/);

  const layouts = createCgSpriteLayouts([{
    slot: 24,
    name: 'arc0100',
    width: 64,
    height: 128,
    rgba: new Uint8Array(64 * 128 * 4),
    mode: 0,
    frameCount: 4,
    left: 96,
    top: 112,
    right: 159,
    bottom: 239,
    frameIndex: 0,
    frames: [],
  }]);
  assert.equal(layouts.get(24).offsetX, -32);
  assert.equal(layouts.get(24).offsetY, -128);
  const draw = resolveCgFrameDraw(layouts.get(24).sprite, weak.frames[1]);
  assert.equal(draw.x, -29);
  assert.equal(draw.y, -120);

  const pat = parsePat(readRaw('0002/data/arc.pat'));
  const patRuntime = extractPatRuntime(pat);
  assert.equal(patRuntime.patterns.length, 1000);
  assert.equal(patRuntime.sprites.length, 5);
  assert.equal(patRuntime.graphics.length, 1);
  assert.equal(patRuntime.graphics[0].width, 512);
  assert.deepEqual(Array.from(patRuntime.graphics[0].rgba.subarray(0, 4)), [255, 255, 255, 255]);
  const layers = resolvePatPatternLayers(patRuntime, 1);
  assert.equal(layers.length, 2);
  assert.equal(layers.every((layer) => layer.valid), true);
  assert.equal(layers[0].graphic.name, 'kusari02.bmp');
  assert.deepEqual(layers[0].sourceRect, { x: 116, y: 0, width: 24, height: 256 });
  assert.equal(layers[0].targetWidth, 48);
  assert.equal(layers[0].pivotX, 24);
  assert.equal(layers[0].definition.y, -198);
  assert.equal(layers[1].definition.y, -710);

  const drawList = createAnimationDrawList(animations, patRuntime, 1, 2);
  assert.equal(drawList.frame.spriteIndex, 26);
  assert.equal(drawList.effects.length, 1);
  assert.equal(drawList.effects[0].pattern.patternIndex, 1);
  assert.equal(drawList.effects[0].layers.length, 2);
  assert.equal(findPatPattern(patRuntime, 9999), null);
  assert.deepEqual(resolvePatPatternLayers(patRuntime, 9999), []);

  const gAkiha = extractPatRuntime(parsePat(readRaw('0002/data/g_akiha.pat')));
  const bodyLayers = resolvePatPatternLayers(gAkiha, 0);
  assert.ok(bodyLayers.length > 0);
  assert.equal(bodyLayers.every((layer) => layer.valid), true);
  assert.ok(bodyLayers.some((layer) => layer.graphic.name === 'gn_akiha10.bmp'));
  assert.ok(bodyLayers.some((layer) => Math.abs(layer.definition.rotationRadians) > 1));
});

test('audio list parsing, timeline markers, WAV decoding, and playback state are deterministic', async () => {
  const bgmText = decodeTextFile(readRaw('0001/Bgm/bgm.txt'));
  const bgm = parseBgmList(bgmText);
  assert.ok(bgm.length >= 74);
  const encounter = bgm.find((entry) => entry.id === 1);
  assert.equal(encounter.file, 'bgmme01');
  assert.equal(encounter.loop, true);
  assert.equal(encounter.loopPosition, 5.305);
  assert.match(encounter.title, /Encount/);
  assert.equal(bgm.find((entry) => entry.id === 0).loop, false);

  const bgmTimeline = buildBgmTimeline(encounter, 120);
  assert.equal(bgmTimeline.loopStart, 5.305);
  assert.equal(bgmTimeline.loopEnd, 120);
  assert.equal(bgmTimeline.markers.length, 3);
  assert.equal(bgmTimeline.markers[1].kind, 'loop');
  const timeline = AudioTimeline.fromBgm(bgmTimeline);
  assert.equal(timeline.snapshot(0).nextMarker.kind, 'loop');
  assert.equal(timeline.snapshot(10).inLoopRegion, true);
  assert.equal(timeline.markersInRange(0, 10).length, 2);
  assert.equal(timeline.markerAt(5.305).kind, 'loop');
  assert.equal(timeline.removeMarker('bgm-1-loop'), true);
  assert.equal(timeline.removeMarker('missing'), false);
  assert.throws(() => timeline.setLoop(10, 5), /invalid loop region/);

  const seCues = parseSeList(decodeTextFile(readRaw('0002/data/arc_SeList.txt')));
  assert.ok(seCues.length > 100);
  const cue = seCues.find((entry) => entry.index === 5);
  assert.equal(cue.name, 'Arc_B0AA004');
  assert.ok(cue.description.length > 0);
  const seMarker = createSeMarker(cue, 0.5, { frame: 30 });
  assert.equal(seMarker.kind, 'se');
  assert.equal(seMarker.frame, 30);
  assert.equal(seMarker.assetPath, 'se/battle_se/Arc_B0AA004.wav');
  timeline.addMarker(seMarker);
  assert.equal(timeline.markerAt(0.5).id, 'se-5');

  const retailWav = readRaw('0005/se/battle_se/akaakiha80.wav');
  const info = parseWavHeader(retailWav);
  assert.equal(info.format, 1);
  assert.equal(info.channels, 1);
  assert.equal(info.sampleRate, 22050);
  assert.equal(info.bitsPerSample, 8);
  assert.equal(info.frames, 89600);
  assert.ok(Math.abs(info.duration - 4.063492) < 0.0001);
  const decodedRetail = decodeWavToFloat32(retailWav);
  assert.equal(decodedRetail.channels.length, 1);
  assert.equal(decodedRetail.frames, 89600);
  assert.ok(decodedRetail.channels[0][0] >= -1 && decodedRetail.channels[0][0] <= 1);

  const synthetic = buildPcmWav8([-1, 0, 0.5, 1, -0.5], 8000);
  const syntheticInfo = parseWavHeader(synthetic);
  assert.equal(syntheticInfo.frames, 5);
  assert.equal(syntheticInfo.duration, 5 / 8000);
  const syntheticDecoded = decodeWavToFloat32(synthetic);
  assert.ok(Math.abs(syntheticDecoded.channels[0][0] - (-1)) < 0.01);
  assert.ok(Math.abs(syntheticDecoded.channels[0][1] - 0) < 0.01);
  assert.ok(Math.abs(syntheticDecoded.channels[0][3] - 1) < 0.01);
  assert.throws(() => parseWavHeader(Buffer.from('not a wav')), /RIFF/);

  const context = new FakeAudioContext();
  const engine = new AudioEngine({ context, volume: 0.75 });
  const buffer = await engine.decodeAudioData(Uint8Array.of(1, 2, 3, 4));
  assert.equal(buffer.duration, 1.25);
  const playback = engine.playBuffer({ duration: 10 }, {
    loop: true,
    loopStart: 2,
    loopEnd: 5,
    offset: 0,
    volume: 0.5,
  });
  assert.ok(playback instanceof AudioPlayback);
  assert.equal(context.sources[0].loop, true);
  assert.equal(context.sources[0].loopStart, 2);
  assert.equal(context.sources[0].loopEnd, 5);
  assert.deepEqual(context.sources[0].started, [[10, 0]]);
  context.currentTime = 17;
  assert.equal(playback.currentTime, 4);
  playback.setVolume(0.25);
  assert.equal(playback.gain.gain.value, 0.25);
  playback.stop();
  assert.equal(playback.ended, true);
  assert.equal(playback.playing, false);
  assert.equal(engine.handles.size, 0);
});

test('AssetSource range-loads individual FilePac entries and reports byte provenance', async () => {
  const mock = createMockFetch();
  const source = await AssetSource.open({
    manifest,
    baseUrl: 'https://example.test/',
    archiveBaseUrl: 'https://example.test/',
    fetch: mock.fetch,
    enableWorker: false,
  });
  const record = manifestByPath.get('bg/bg28Info.txt');
  assert.ok(record);
  const loaded = await source.readRecordBytes(record, { mode: 'range', verifyHash: true });
  assert.equal(loaded.provenance.source, 'filepac-range');
  assert.equal(loaded.provenance.archive, '0000.p');
  assert.equal(loaded.provenance.archivePath, record.path);
  assert.equal(loaded.provenance.entryIndex, record.index);
  assert.equal(loaded.provenance.byteLength, record.size);
  assert.equal(loaded.provenance.archiveOffset, loaded.provenance.byteOffset);
  assert.equal(loaded.provenance.archiveSize, 495755548);
  assert.equal(loaded.provenance.verifiedSha256, record.sha256);
  assert.equal(sha256Hex(loaded.bytes), record.sha256);
  assert.ok(mock.requests.some((request) => request.range === 'bytes=0-51'));
  assert.ok(mock.requests.every((request) => request.range !== null));
  assert.ok(mock.requests.every((request) => !request.range.match(/^bytes=0-\d{6,}$/)));

  const archive = await source.openArchive('0000.p');
  assert.equal(archive.archive.files.length, 70);
  assert.equal(archive.fileSize, 495755548);
  const entry = archive.archive.findFile('bg/bg28Info.txt');
  assert.ok(entry);
  const direct = await archive.readEntry(entry);
  assert.equal(sha256Hex(direct.bytes), record.sha256);

  const preExtracted = await source.readRecordBytes('data/arc.HA6', { mode: 'pre-extracted', verifyHash: true });
  assert.equal(preExtracted.provenance.source, 'pre-extracted');
  assert.equal(preExtracted.provenance.verifiedSha256, manifestByPath.get('data/arc.HA6').sha256);
  assert.equal(preExtracted.bytes.length, manifestByPath.get('data/arc.HA6').size);

  const image = await source.readConvertedImage('bg/bg00.dat', 0);
  assert.equal(image.provenance.source, 'converted-png');
  assert.equal(image.image.width, 1152);
  assert.deepEqual(Array.from(image.bytes.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(image.provenance.manifestRecord.path, 'bg/bg00.dat');

  const decodedText = await source.decodeRecord('0000.p:bg/bg28Info.txt', 'text', { mode: 'range' });
  assert.equal(typeof decodedText.data.text, 'string');
  assert.equal(decodedText.provenance.source, 'filepac-range');
  source.close();
});

test('AssetSource rejects unsupported ranges, bad Content-Range, missing assets, and size mismatches', async () => {
  const manifestIndex = new AssetManifestIndex(manifest);
  const ignored = createMockFetch({ ignoreRange: true });
  const noRange = new AssetSource({
    manifest: manifestIndex,
    baseUrl: 'https://example.test/',
    archiveBaseUrl: 'https://example.test/',
    fetch: ignored.fetch,
    preferPreExtracted: false,
    enableWorker: false,
  });
  await assert.rejects(
    () => noRange.openArchive('0000.p'),
    (error) => error instanceof AssetSourceError && error.code === 'range-unsupported',
  );

  const badHeader = createMockFetch({ badContentRange: true });
  const badRange = new AssetSource({
    manifest: manifestIndex,
    baseUrl: 'https://example.test/',
    archiveBaseUrl: 'https://example.test/',
    fetch: badHeader.fetch,
    preferPreExtracted: false,
    enableWorker: false,
  });
  await assert.rejects(
    () => badRange.openArchive('0000.p'),
    (error) => error instanceof AssetSourceError && error.code === 'range-invalid',
  );

  const missing = new AssetSource({ manifest, enableWorker: false });
  await assert.rejects(
    () => missing.readRecordBytes('does/not/exist.bin'),
    (error) => error instanceof AssetSourceError && error.code === 'asset-not-found',
  );

  const wrongSizeManifest = structuredClone(manifest);
  const arcRecord = wrongSizeManifest.files.find((record) => record.path === 'data/arc.HA6');
  arcRecord.size += 1;
  const mock = createMockFetch();
  const sized = new AssetSource({
    manifest: wrongSizeManifest,
    baseUrl: 'https://example.test/',
    fetch: mock.fetch,
    enableWorker: false,
  });
  await assert.rejects(
    () => sized.readRecordBytes('data/arc.HA6', { mode: 'pre-extracted' }),
    (error) => error instanceof AssetSourceError && error.code === 'size-mismatch',
  );
  await assert.rejects(
    () => sized.readConvertedImage('bg/bg00.dat', 99),
    (error) => error instanceof AssetSourceError && error.code === 'image-not-found',
  );
});

test('decode worker protocol and worker-backed AssetSource return typed decoded results', async () => {
  const tiny = buildTinyCg();
  const request = { id: 7, kind: 'cg', bytes: tiny, options: {} };
  const { response, transfer } = makeDecodeResponse(request);
  assert.equal(response.ok, true);
  assert.equal(response.kind, 'cg');
  assert.equal(response.result.length, 2);
  assert.ok(transfer.length >= 2);
  const direct = executeDecodeRequest('cg', tiny, {});
  assert.equal(direct.result.length, 2);
  assert.ok(direct.transfer.length >= 2);
  assert.equal(decodeAssetBytes('text', Buffer.from('abc')).text, 'abc');

  class FakeWorker {
    constructor() {
      this.onmessage = null;
      this.onerror = null;
      this.requests = [];
      this.transfers = [];
      this.terminated = false;
    }

    postMessage(message, transfer) {
      this.requests.push(message);
      this.transfers.push(transfer);
      const { response: reply } = makeDecodeResponse(message);
      queueMicrotask(() => {
        if (this.onmessage) {
          this.onmessage({ data: reply });
        }
      });
    }

    terminate() {
      this.terminated = true;
    }
  }

  let worker = null;
  const mock = createMockFetch();
  const source = await AssetSource.open({
    manifest,
    baseUrl: 'https://example.test/',
    fetch: mock.fetch,
    workerFactory: () => {
      worker = new FakeWorker();
      return worker;
    },
  });
  const cgRecord = manifestByPath.get('data/akiha.cg');
  const decoded = await source.decodeRecord(cgRecord, 'cg', { mode: 'pre-extracted' });
  assert.equal(decoded.kind, 'cg');
  assert.equal(decoded.data.length, 1424);
  assert.equal(worker.requests.length, 1);
  assert.equal(worker.requests[0].kind, 'cg');
  assert.equal(worker.transfers[0].length, 1);
  assert.equal(worker.requests[0].bytes.buffer.byteLength, cgRecord.size);
  assert.equal(decoded.provenance.source, 'pre-extracted');
  source.close();
  assert.equal(worker.terminated, true);
});

test('manifest loader resolves characters, stages, BGM, SE lists, and decodes retail scripts', async () => {
  const mock = createMockFetch();
  const loader = await AssetLoader.open({
    manifestUrl: 'https://example.test/reconstruction/assets/asset_manifest.json',
    baseUrl: 'https://example.test/',
    archiveBaseUrl: 'https://example.test/',
    fetch: mock.fetch,
    enableWorker: false,
  });
  const characters = await loader.resolveCharacters();
  assert.equal(characters.length, 39);
  const arc = await loader.findCharacter('arc');
  assert.equal(arc.cg.path, 'data/arc.cg');
  assert.equal(arc.pal.path, 'data/arc.pal');
  assert.equal(arc.pat.path, 'data/arc.pat');
  assert.ok(arc.ha6.some((record) => record.path === 'data/arc.HA6'));

  const stages = await loader.resolveStages();
  assert.equal(stages.length, 56);
  const stage = await loader.findStage('bg01');
  assert.equal(stage.definition.id, 1);
  assert.equal(stage.images.length, 6);
  assert.equal(stage.images[0].width, 288);

  const bgm = await loader.resolveBgm();
  assert.ok(bgm.length >= 74);
  const encounter = bgm.find((entry) => entry.definition.id === 1);
  assert.equal(encounter.path, 'Bgm/bgmme01.ogg');
  assert.equal(encounter.record.path, 'Bgm/bgmme01.ogg');

  const seLists = loader.resolveSeLists();
  assert.equal(seLists.length, 45);
  assert.ok(seLists.some((entry) => entry.key === 'arc'));
  const cues = await loader.loadSeList(seLists.find((entry) => entry.key === 'arc').record);
  assert.ok(cues.length > 100);

  const bgmText = await loader.loadText('Bgm/bgm.txt');
  assert.match(bgmText.text, /Encount/);
  assert.equal(bgmText.provenance.source, 'pre-extracted');

  const ha6 = await loader.loadHa6('data/arc.HA6');
  assert.equal(ha6.data.file.records.length, 1000);
  assert.deepEqual(ha6.data.issues, []);
  const pat = await loader.loadPat('data/arc.pat');
  assert.equal(pat.data.file.patterns.length, 1000);
  assert.deepEqual(pat.data.issues, []);
  const png = await loader.loadImagePng('bg/bg00.dat', 0);
  assert.equal(png.image.width, 1152);
  assert.equal(png.info.info.width, 1152);
  loader.close();
});
