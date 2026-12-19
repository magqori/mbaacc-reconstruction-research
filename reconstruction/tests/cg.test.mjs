import test from 'node:test';
import assert from 'node:assert/strict';
import { CgReader, decodeCg } from '../dist/index.js';
import { computeCgDigest, readRaw, readReconJson, sha256Hex } from './helpers.mjs';

const fixtures = readReconJson('tests', 'fixtures', 'image_reference.json');

function buildCg(specs, unit = 2) {
  const frames = [];
  const records = [];
  for (const spec of specs) {
    const frameIndex = frames.length;
    const specFrames = spec.frames ?? [{ x: 0, y: 0, w: unit, h: unit, packed: 0 }];
    for (const frame of specFrames) {
      frames.push({
        x: frame.x ?? 0,
        y: frame.y ?? 0,
        w: frame.w ?? unit,
        h: frame.h ?? unit,
        packed: frame.packed ?? 0,
        extra: frame.extra ?? spec.slot,
      });
    }
    records.push({
      slot: spec.slot,
      name: spec.name,
      mode: spec.mode,
      bbox: spec.bbox ?? [0, 0, unit - 1, unit - 1],
      frameIndex,
      frameCount: specFrames.length,
      payload: Buffer.from(spec.payload ?? []),
    });
  }
  const frameTableOffset = 0x4f30;
  const recordStart = frameTableOffset + frames.length * 0x18;
  let cursor = recordStart;
  const recordBuffers = [];
  for (const record of records) {
    const buffer = Buffer.alloc(0x48 + record.payload.length);
    if (record.name) {
      buffer.write(record.name.slice(0, 31), 0, 'ascii');
    }
    buffer.writeUInt32LE(record.mode >>> 0, 0x20);
    buffer.writeInt32LE(record.bbox[0], 0x30);
    buffer.writeInt32LE(record.bbox[1], 0x34);
    buffer.writeInt32LE(record.bbox[2], 0x38);
    buffer.writeInt32LE(record.bbox[3], 0x3c);
    buffer.writeUInt32LE(record.frameIndex, 0x40);
    buffer.writeUInt16LE(record.frameCount, 0x44);
    record.payload.copy(buffer, 0x48);
    recordBuffers.push({ offset: cursor, buffer });
    cursor += buffer.length;
  }
  const file = Buffer.alloc(cursor);
  file.write('BMP Cutter3', 0, 'ascii');
  file.set([10, 20, 30, 255], 0x14 + 1 * 4);
  file.set([40, 50, 60, 255], 0x14 + 2 * 4);
  file.writeUInt32LE(unit, 0x2024);
  for (let index = 0; index < 3000; index += 1) {
    file.writeInt32LE(-1, 0x2044 + index * 4);
  }
  for (let index = 0; index < records.length; index += 1) {
    file.writeInt32LE(recordBuffers[index].offset, 0x2044 + records[index].slot * 4);
  }
  file.writeUInt32LE(frameTableOffset, 0x4f24);
  for (let index = 0; index < frames.length; index += 1) {
    const frame = frames[index];
    const offset = frameTableOffset + index * 0x18;
    file.writeInt32LE(frame.x, offset);
    file.writeInt32LE(frame.y, offset + 4);
    file.writeInt32LE(frame.w, offset + 8);
    file.writeInt32LE(frame.h, offset + 12);
    file.writeInt32LE(frame.packed, offset + 16);
    file.writeInt32LE(frame.extra, offset + 20);
  }
  for (const record of recordBuffers) {
    record.buffer.copy(file, record.offset);
  }
  return file;
}

function localPalette(entryIndex, rgba) {
  const palette = Buffer.alloc(1024);
  palette.set(rgba, entryIndex * 4);
  return palette;
}

test('BMP Cutter3 synthetic modes 0-5 decode exact pixels', () => {
  const mode2Palette = localPalette(1, [100, 110, 120, 200]);
  const mode4Palette = localPalette(1, [70, 80, 90, 0]);
  const file = buildCg([
    { slot: 0, name: 'm0.bmp', mode: 0, payload: [0, 1, 1, 0] },
    {
      slot: 1,
      name: 'm1.bmp',
      mode: 1,
      payload: [
        3, 2, 1, 4, 7, 6, 5, 8, 11, 10, 9, 12, 15, 14, 13, 16,
      ],
    },
    { slot: 2, name: 'm2.bmp', mode: 2, payload: Buffer.concat([mode2Palette, Buffer.from([1, 0, 0, 1])]) },
    { slot: 3, name: 'm3.bmp', mode: 3, payload: Buffer.from([30, 40, 50, 255, 0, 64, 128, 255]) },
    {
      slot: 4,
      name: 'm4.bmp',
      mode: 4,
      payload: Buffer.concat([mode4Palette, Buffer.from([1, 0, 1, 0, 10, 255, 200, 0])]),
    },
    {
      slot: 5,
      name: 'm5.bmp',
      mode: 5,
      payload: Buffer.from([1, 0, 1, 0, 255, 0, 128, 255]),
    },
  ], 2);
  const sprites = decodeCg(file);
  assert.equal(sprites.length, 6);
  assert.deepEqual(sprites.map((sprite) => sprite.name), ['m0', 'm1', 'm2', 'm3', 'm4', 'm5']);
  assert.deepEqual(Array.from(sprites[0].rgba), [0, 0, 0, 0, 10, 20, 30, 255, 10, 20, 30, 255, 0, 0, 0, 0]);
  assert.deepEqual(Array.from(sprites[1].rgba), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  assert.deepEqual(Array.from(sprites[2].rgba), [100, 110, 120, 255, 0, 0, 0, 0, 0, 0, 0, 0, 100, 110, 120, 255]);
  assert.deepEqual(Array.from(sprites[3].rgba), [30, 40, 50, 0, 30, 40, 50, 64, 30, 40, 50, 128, 30, 40, 50, 255]);
  assert.deepEqual(Array.from(sprites[4].rgba), [70, 80, 90, 10, 0, 0, 0, 255, 70, 80, 90, 200, 0, 0, 0, 0]);
  assert.deepEqual(Array.from(sprites[5].rgba), [10, 20, 30, 255, 0, 0, 0, 0, 10, 20, 30, 128, 0, 0, 0, 255]);
});

test('BMP Cutter3 handles no-pixel flags, placeholders, duplicate names, and frame scaling', () => {
  const wideRgba = Buffer.from([
    1, 0, 0, 255, 2, 0, 0, 255, 3, 0, 0, 255, 4, 0, 0, 255,
    5, 0, 0, 255, 6, 0, 0, 255, 7, 0, 0, 255, 8, 0, 0, 255,
  ]);
  const widePixels = Buffer.from(wideRgba);
  for (let index = 0; index < widePixels.length; index += 4) {
    const red = widePixels[index];
    widePixels[index] = widePixels[index + 2];
    widePixels[index + 2] = red;
  }
  const file = buildCg([
    { slot: 0, name: 'dup.bmp', mode: 0, payload: [1, 1, 1, 1] },
    { slot: 1, name: 'dup.bmp', mode: 0, payload: [1, 1, 1, 1] },
    {
      slot: 2,
      name: 'flag.bmp',
      mode: 0,
      frames: [{ x: 0, y: 0, w: 2, h: 2, extra: 1 << 16 }],
      payload: [],
    },
    { slot: 3, name: 'placeholder.bmp', mode: 0xffffffff, payload: [] },
    {
      slot: 4,
      name: 'wide.bmp',
      mode: 1,
      bbox: [0, 0, -5, -5],
      frames: [{ x: 10, y: 20, w: 4, h: 2, extra: 4 }],
      payload: widePixels,
    },
    {
      slot: 5,
      name: 'tall.bmp',
      mode: 1,
      bbox: [0, 0, 1, 3],
      frames: [{ x: 0, y: 0, w: 2, h: 4, extra: 5 }],
      payload: widePixels,
    },
  ], 2);
  const reader = new CgReader(file);
  const layouts = reader.readLayouts();
  const wideLayout = layouts.find((layout) => layout.name === 'wide');
  assert.ok(wideLayout);
  assert.equal(wideLayout.left, 10);
  assert.equal(wideLayout.top, 20);
  assert.equal(wideLayout.width, 4);
  assert.equal(wideLayout.height, 2);
  assert.equal(wideLayout.frames[0].pixelWidth, 4);
  assert.equal(wideLayout.frames[0].pixelHeight, 2);
  const tallLayout = layouts.find((layout) => layout.name === 'tall');
  assert.equal(tallLayout.frames[0].pixelWidth, 2);
  assert.equal(tallLayout.frames[0].pixelHeight, 4);

  const sprites = decodeCg(file);
  assert.deepEqual(sprites.map((sprite) => sprite.name), ['dup', 'dup__s0001', 'flag', 'wide', 'tall']);
  assert.equal(sprites[2].width, 2);
  assert.equal(sprites[2].height, 2);
  assert.deepEqual(Array.from(sprites[2].rgba), Array.from(sprites[0].rgba));
  assert.equal(sprites[3].width, 4);
  assert.equal(sprites[3].height, 2);
  assert.deepEqual(Array.from(sprites[3].rgba), Array.from(wideRgba));
});

test('BMP Cutter3 rejects a reference to a missing tile', () => {
  const file = buildCg([{
    slot: 0,
    name: 'missing.bmp',
    mode: 0,
    frames: [{ extra: (1 << 16) | 42 }],
  }]);
  assert.throws(() => decodeCg(file), /missing compatible CG tile/);
});

test('BMP Cutter3 reconstructs planar mode 5 tiles', () => {
  const file = buildCg([
    {
      slot: 0,
      name: 'tile.bmp',
      mode: 5,
      frames: [{ x: 0, y: 0, w: 2, h: 2, packed: 0, extra: 0 }],
      payload: [1, 2, 0, 1, 10, 20, 30, 40],
    },
    {
      slot: 1,
      name: 'copy.bmp',
      mode: 5,
      frames: [{ x: 0, y: 0, w: 2, h: 2, packed: 0, extra: 1 << 16 }],
      payload: [],
    },
  ], 2);
  const sprites = decodeCg(file);
  assert.equal(sprites.length, 2);
  assert.deepEqual(Array.from(sprites[1].rgba), Array.from(sprites[0].rgba));
});

test('BMP Cutter3 reused tiles keep their source palette', () => {
  const file = buildCg([
    {
      slot: 0,
      name: 'source.bmp',
      mode: 4,
      payload: Buffer.concat([
        localPalette(1, [100, 110, 120, 0]),
        Buffer.from([1, 1, 1, 1, 255, 255, 255, 255]),
      ]),
    },
    {
      slot: 1,
      name: 'reuse.bmp',
      mode: 4,
      frames: [{ x: 0, y: 0, w: 2, h: 2, packed: 0, extra: 1 << 16 }],
      payload: localPalette(1, [200, 210, 220, 0]),
    },
  ], 2);
  const sprites = decodeCg(file);
  assert.deepEqual(Array.from(sprites[1].rgba), Array.from(sprites[0].rgba));
  assert.deepEqual(Array.from(sprites[1].rgba.slice(0, 4)), [100, 110, 120, 255]);
});

test('real CG fixtures match reference sprite counts, modes, names, and RGBA hashes', { timeout: 120000 }, () => {
  for (const [filePath, fixture] of Object.entries(fixtures.cg)) {
    const sprites = decodeCg(readRaw(filePath));
    assert.equal(sprites.length, fixture.sprite_count, filePath);
    assert.deepEqual([...new Set(sprites.map((sprite) => sprite.mode))].sort(), fixture.modes, filePath);
    assert.equal(computeCgDigest(sprites), fixture.overall_sha256, filePath);
    for (const sample of fixture.samples) {
      const sprite = sprites.find((item) => item.slot === sample.slot);
      assert.ok(sprite, `${filePath} slot ${sample.slot}`);
      assert.equal(sprite.name, sample.name, `${filePath} sample name`);
      assert.equal(sprite.width, sample.width, `${filePath} sample width`);
      assert.equal(sprite.height, sample.height, `${filePath} sample height`);
      assert.equal(sprite.mode, sample.mode, `${filePath} sample mode`);
      assert.equal(sha256Hex(sprite.rgba), sample.rgba_sha256, `${filePath} sample rgba`);
    }
  }
});

test('retail copied tiles restore opaque pixels in Kohaku slot 2', () => {
  const sprite = decodeCg(readRaw('0002/data/kohaku_m.cg')).find((item) => item.slot === 2);
  assert.ok(sprite);
  assert.equal(sha256Hex(sprite.rgba), 'c6032abb29fc59c1369c05f418dfb2d8f4fce9f39a95e894b2c0c61656ffca15');
  assert.equal(sprite.rgba.filter((value, index) => index % 4 === 3 && value !== 0).length, 2629);
});
