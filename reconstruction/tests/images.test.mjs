import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBmp, decodeDds, decodePal } from '../dist/index.js';
import { readRaw, readReconJson, sha256Hex } from './helpers.mjs';

const fixtures = readReconJson('tests', 'fixtures', 'image_reference.json');

function writeDdsHeader(width, height, fourcc, bitsPerPixel = 0, masks = [0, 0, 0, 0]) {
  const header = Buffer.alloc(128);
  header.writeUInt32LE(0x20534444, 0);
  header.writeUInt32LE(124, 4);
  header.writeUInt32LE(0x00081007, 8);
  header.writeUInt32LE(height, 12);
  header.writeUInt32LE(width, 16);
  header.writeUInt32LE(32, 76);
  header.writeUInt32LE(4, 80);
  header.write(fourcc, 84, 4, 'ascii');
  header.writeUInt32LE(bitsPerPixel, 88);
  header.writeUInt32LE(masks[0] >>> 0, 92);
  header.writeUInt32LE(masks[1] >>> 0, 96);
  header.writeUInt32LE(masks[2] >>> 0, 100);
  header.writeUInt32LE(masks[3] >>> 0, 104);
  return header;
}

test('all retail DDS variants decode pixel-for-pixel to Python reference hashes', () => {
  for (const [variant, fixture] of Object.entries(fixtures.dds)) {
    const decoded = decodeDds(readRaw(fixture.file));
    assert.equal(decoded.width, fixture.width, variant);
    assert.equal(decoded.height, fixture.height, variant);
    assert.equal(sha256Hex(decoded.rgba), fixture.rgba_sha256, variant);
    assert.equal(fixture.pngs.length, 1, variant);
  }
  assert.equal(Object.keys(fixtures.dds).length, 6);
});

test('all retail BMP bit depths decode pixel-for-pixel to Python reference hashes', () => {
  for (const [variant, fixture] of Object.entries(fixtures.bmp)) {
    const decoded = decodeBmp(readRaw(fixture.file));
    assert.equal(decoded.width, fixture.width, variant);
    assert.equal(decoded.height, fixture.height, variant);
    assert.equal(sha256Hex(decoded.rgba), fixture.rgba_sha256, variant);
  }
  assert.equal(Object.keys(fixtures.bmp).length, 3);
});

test('retail PAL fixture matches Python swatch output', () => {
  const fixture = fixtures.pal;
  const decoded = decodePal(readRaw(fixture.file));
  assert.equal(decoded.width, fixture.width);
  assert.equal(decoded.height, fixture.height);
  assert.equal(sha256Hex(decoded.rgba), fixture.rgba_sha256);
});

test('DXT1 handles cropped 5x3 dimensions and the 3-color transparent index', () => {
  const blockRed = Buffer.alloc(8);
  blockRed.writeUInt16LE(0xf800, 0);
  blockRed.writeUInt16LE(0xf800, 2);
  const blockBlue = Buffer.alloc(8);
  blockBlue.writeUInt16LE(0x001f, 0);
  blockBlue.writeUInt16LE(0x001f, 2);
  const payload = Buffer.concat([blockRed, blockBlue]);
  const image = decodeDds(Buffer.concat([writeDdsHeader(5, 3, 'DXT1'), payload]));
  assert.equal(image.width, 5);
  assert.equal(image.height, 3);
  for (let y = 0; y < 3; y += 1) {
    for (let x = 0; x < 5; x += 1) {
      const offset = (y * 5 + x) * 4;
      const expected = x < 4 ? [255, 0, 0, 255] : [0, 0, 255, 255];
      assert.deepEqual(Array.from(image.rgba.subarray(offset, offset + 4)), expected);
    }
  }

  const transparentBlock = Buffer.alloc(8);
  transparentBlock.writeUInt16LE(0x0000, 0);
  transparentBlock.writeUInt16LE(0xffff, 2);
  transparentBlock.writeUInt32LE(0xffffffff, 4);
  const transparent = decodeDds(
    Buffer.concat([writeDdsHeader(4, 4, 'DXT1'), transparentBlock]),
  );
  assert.deepEqual(Array.from(transparent.rgba.subarray(0, 4)), [0, 0, 0, 0]);
});

test('DXT5 extracts 3-bit alpha indices across the 32-bit boundary', () => {
  const color = Buffer.alloc(8);
  color.writeUInt16LE(0xf800, 0);
  color.writeUInt16LE(0xf800, 2);
  const alpha = Buffer.alloc(8);
  alpha[0] = 255;
  alpha[1] = 0;
  alpha.writeUInt32LE(0xffffffff, 2);
  alpha.writeUInt16LE(0xffff, 6);
  const image = decodeDds(
    Buffer.concat([writeDdsHeader(4, 4, 'DXT5'), Buffer.concat([alpha, color])]),
  );
  for (let pixel = 0; pixel < 16; pixel += 1) {
    const offset = pixel * 4;
    assert.deepEqual(Array.from(image.rgba.subarray(offset, offset + 4)), [255, 0, 0, 36]);
  }
});

test('DDS unscaled masks extract shifted channels correctly', () => {
  const header = writeDdsHeader(
    1,
    1,
    '\0\0\0\0',
    32,
    [0x0000ff00, 0x00ff0000, 0xff000000, 0x000000ff],
  );
  const pixel = Buffer.alloc(4);
  pixel.writeUInt32LE((0x20000000 | 0x00400000 | 0x00008000 | 0x80) >>> 0, 0);
  const decoded = decodeDds(Buffer.concat([header, pixel]));
  assert.deepEqual(Array.from(decoded.rgba), [128, 64, 32, 128]);
});

test('BMP supports top-down 24-bit rows, 8-bit palettes, and 32-bit zero-alpha repair', () => {
  const header = Buffer.alloc(54);
  header.write('BM', 0, 2, 'ascii');
  header.writeUInt32LE(54 + 16, 2);
  header.writeUInt32LE(54, 10);
  header.writeUInt32LE(40, 14);
  header.writeInt32LE(2, 18);
  header.writeInt32LE(-2, 22);
  header.writeUInt16LE(1, 26);
  header.writeUInt16LE(24, 28);
  const pixels = Buffer.from([
    0, 0, 255, 0, 255, 0, 0, 0,
    255, 0, 0, 255, 255, 255, 0, 0,
  ]);
  const topDown = decodeBmp(Buffer.concat([header, pixels]));
  assert.deepEqual(Array.from(topDown.rgba), [
    255, 0, 0, 255, 0, 255, 0, 255,
    0, 0, 255, 255, 255, 255, 255, 255,
  ]);

  const header32 = Buffer.alloc(54);
  header32.write('BM', 0, 2, 'ascii');
  header32.writeUInt32LE(62, 2);
  header32.writeUInt32LE(54, 10);
  header32.writeUInt32LE(40, 14);
  header32.writeInt32LE(1, 18);
  header32.writeInt32LE(1, 22);
  header32.writeUInt16LE(1, 26);
  header32.writeUInt16LE(32, 28);
  const zeroAlpha = decodeBmp(Buffer.concat([header32, Buffer.from([10, 20, 30, 0])]));
  assert.deepEqual(Array.from(zeroAlpha.rgba), [30, 20, 10, 255]);

  const header8 = Buffer.alloc(54);
  header8.write('BM', 0, 2, 'ascii');
  header8.writeUInt32LE(66, 2);
  header8.writeUInt32LE(62, 10);
  header8.writeUInt32LE(40, 14);
  header8.writeInt32LE(2, 18);
  header8.writeInt32LE(1, 22);
  header8.writeUInt16LE(1, 26);
  header8.writeUInt16LE(8, 28);
  header8.writeUInt32LE(2, 46);
  const palette = Buffer.from([0, 0, 255, 0, 0, 255, 0, 0]);
  const indices = Buffer.from([1, 0, 0, 0]);
  const indexed = decodeBmp(Buffer.concat([header8, palette, indices]));
  assert.deepEqual(Array.from(indexed.rgba), [0, 255, 0, 255, 255, 0, 0, 255]);
});

test('BMP supports BITMAPCOREHEADER and rejects unsupported DIB sizes', () => {
  const header = Buffer.alloc(26);
  header.write('BM', 0, 2, 'ascii');
  header.writeUInt32LE(32, 2);
  header.writeUInt32LE(26, 10);
  header.writeUInt32LE(12, 14);
  header.writeUInt16LE(2, 18);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt16LE(24, 24);
  const pixels = Buffer.from([0, 0, 255, 0, 255, 0, 0, 0]);
  const decoded = decodeBmp(Buffer.concat([header, pixels]));
  assert.deepEqual(Array.from(decoded.rgba), [255, 0, 0, 255, 0, 255, 0, 255]);

  const unsupported = Buffer.from(header);
  unsupported.writeUInt32LE(16, 14);
  assert.throws(() => decodeBmp(unsupported), /unsupported BMP DIB header size/);
});

test('PAL fallback count recovers rows when the declared count is invalid', () => {
  const data = Buffer.alloc(4 + 2 * 1024);
  data.writeUInt32LE(0, 0);
  data[4] = 11;
  data[5] = 22;
  data[6] = 33;
  data[7] = 0;
  data[4 + 1024] = 44;
  data[4 + 1025] = 55;
  data[4 + 1026] = 66;
  const decoded = decodePal(data);
  assert.equal(decoded.width, 256);
  assert.equal(decoded.height, 2);
  assert.deepEqual(Array.from(decoded.rgba.subarray(0, 4)), [11, 22, 33, 255]);
  assert.deepEqual(Array.from(decoded.rgba.subarray(256 * 4, 256 * 4 + 4)), [44, 55, 66, 255]);
});
