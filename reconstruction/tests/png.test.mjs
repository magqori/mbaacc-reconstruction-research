import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import {
  crc32,
  encodePngFromCompressed,
  encodePngRgba,
  encodePngRgbaAsync,
  validatePng,
  validatePngData,
} from '../dist/index.js';
import { projectPath } from './helpers.mjs';

function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === ',' && !quoted) {
      fields.push(current);
      current = '';
    } else {
      current += character;
    }
  }
  fields.push(current);
  return fields;
}

function rawChunk(type, data) {
  const output = Buffer.alloc(12 + data.length);
  output.writeUInt32BE(data.length, 0);
  output.write(type, 4, 4, 'ascii');
  data.copy(output, 8);
  output.writeUInt32BE(crc32(output.subarray(4, 8 + data.length)), 8 + data.length);
  return output;
}

function pngWith(chunks) {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ...chunks,
  ]);
}

function ihdrData(width, height, bitDepth, colorType) {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, 4);
  data[8] = bitDepth;
  data[9] = colorType;
  return data;
}

function decodeRgbaPng(buffer) {
  const info = validatePng(buffer);
  assert.equal(info.bitDepth, 8);
  assert.equal(info.colorType, 6);
  assert.equal(info.interlace, 0);
  const idatParts = [];
  let position = 8;
  while (position + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(position);
    const type = buffer.toString('ascii', position + 4, position + 8);
    const dataStart = position + 8;
    if (type === 'IDAT') {
      idatParts.push(buffer.subarray(dataStart, dataStart + length));
    }
    position = dataStart + length + 4;
    if (type === 'IEND') {
      break;
    }
  }
  const raw = inflateSync(Buffer.concat(idatParts));
  const stride = info.width * 4;
  assert.equal(raw.length, (stride + 1) * info.height);
  const rgba = Buffer.alloc(stride * info.height);
  for (let y = 0; y < info.height; y += 1) {
    const source = y * (stride + 1);
    assert.equal(raw[source], 0);
    raw.copy(rgba, y * stride, source + 1, source + 1 + stride);
  }
  return { width: info.width, height: info.height, rgba };
}

test('CRC32 matches the standard PNG IEND check value', () => {
  assert.equal(crc32(new TextEncoder().encode('IEND')), 0xae426082);
});

test('RGBA PNG encoder round-trips pixels synchronously and asynchronously', async () => {
  const width = 3;
  const height = 2;
  const rgba = Uint8Array.from([
    255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0,
    10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120,
  ]);
  const encoded = encodePngRgba(width, height, rgba, (raw) => new Uint8Array(deflateSync(raw, { level: 3 })));
  const info = validatePng(encoded);
  assert.equal(info.width, width);
  assert.equal(info.height, height);
  assert.equal(info.bitDepth, 8);
  assert.equal(info.colorType, 6);
  assert.equal(info.trailingBytes, 0);
  const decoded = decodeRgbaPng(Buffer.from(encoded));
  assert.deepEqual(Array.from(decoded.rgba), Array.from(rgba));

  const encodedAsync = await encodePngRgbaAsync(width, height, rgba);
  const decodedAsync = decodeRgbaPng(Buffer.from(encodedAsync));
  assert.deepEqual(Array.from(decodedAsync.rgba), Array.from(rgba));
});

test('validatePng rejects corrupted chunk CRCs', () => {
  const rgba = Uint8Array.from([1, 2, 3, 255]);
  const encoded = encodePngRgba(1, 1, rgba, (raw) => new Uint8Array(deflateSync(raw)));
  const corrupted = Buffer.from(encoded);
  const idatOffset = corrupted.indexOf(Buffer.from('IDAT', 'ascii'));
  corrupted[idatOffset + 5] ^= 0xff;
  assert.throws(() => validatePng(corrupted), /CRC mismatch/);
});

test('validatePng enforces chunk types, critical chunks, and PLTE rules', () => {
  const ihdr = rawChunk('IHDR', ihdrData(1, 1, 8, 6));
  const idat = rawChunk('IDAT', Buffer.from([0]));
  const iend = rawChunk('IEND', Buffer.alloc(0));
  assert.doesNotThrow(() => validatePng(pngWith([ihdr, idat, iend])));

  const invalidType = Buffer.alloc(12);
  invalidType.writeUInt32BE(0, 0);
  invalidType.write('IEN1', 4, 4, 'ascii');
  assert.throws(
    () => validatePng(pngWith([ihdr, idat, invalidType])),
    /invalid PNG chunk type/,
  );

  const unknownCritical = rawChunk('ABCD', Buffer.alloc(0));
  assert.throws(
    () => validatePng(pngWith([ihdr, unknownCritical, idat, iend])),
    /unknown critical PNG chunk ABCD/,
  );

  const text = rawChunk('tEXt', Buffer.from('a\0b', 'ascii'));
  assert.throws(
    () => validatePng(pngWith([
      ihdr,
      rawChunk('IDAT', Buffer.from([0])),
      text,
      rawChunk('IDAT', Buffer.from([0])),
      iend,
    ])),
    /IDAT chunks must be consecutive/,
  );

  const indexedHeader = rawChunk('IHDR', ihdrData(1, 1, 8, 3));
  const plte = rawChunk('PLTE', Buffer.from([0, 0, 0]));
  assert.throws(
    () => validatePng(pngWith([indexedHeader, idat, iend])),
    /no PLTE chunk/,
  );
  assert.doesNotThrow(() => validatePng(pngWith([indexedHeader, plte, idat, iend])));
  assert.throws(
    () => validatePng(pngWith([indexedHeader, idat, plte, iend])),
    /PLTE chunk must precede IDAT/,
  );
  const grayPlte = pngWith([
    rawChunk('IHDR', ihdrData(1, 1, 8, 0)),
    plte,
    idat,
    iend,
  ]);
  assert.throws(() => validatePng(grayPlte), /not allowed for grayscale/);
});

test('PNG encoder rejects invalid dimensions and empty compressed data', () => {
  assert.throws(
    () => encodePngFromCompressed(0, 1, Uint8Array.of(1)),
    /invalid PNG dimensions/,
  );
  assert.throws(
    () => encodePngFromCompressed(1, 1, new Uint8Array(0)),
    /must not be empty/,
  );
});

test('validatePngData rejects invalid deflate streams and scanlines with valid CRCs', () => {
  const decompress = (bytes, maxOutputLength) => inflateSync(bytes, { maxOutputLength });
  const encoded = Buffer.from(encodePngRgba(1, 1, Uint8Array.from([1, 2, 3, 255]), deflateSync));
  const typeOffset = encoded.indexOf(Buffer.from('IDAT', 'ascii'));
  const length = encoded.readUInt32BE(typeOffset - 4);
  encoded[typeOffset + 4] = 0;
  encoded.writeUInt32BE(crc32(encoded.subarray(typeOffset, typeOffset + 4 + length)), typeOffset + 4 + length);
  assert.doesNotThrow(() => validatePng(encoded));
  assert.throws(() => validatePngData(encoded, decompress));

  const invalidFilter = encodePngRgba(1, 1, Uint8Array.from([1, 2, 3, 255]), (raw) => {
    raw[0] = 5;
    return deflateSync(raw);
  });
  assert.throws(() => validatePngData(invalidFilter, decompress), /invalid PNG filter/);
});

test('extracted PNG samples across every category validate with matching dimensions', () => {
  const indexPath = projectPath('extracted', 'assets', 'image_index.csv');
  const lines = fs.readFileSync(indexPath, 'utf8').replace(/^\ufeff/, '').split(/\r?\n/).filter(Boolean);
  const header = parseCsvLine(lines[0]);
  const column = Object.fromEntries(header.map((name, index) => [name, index]));
  const rowsByCategory = new Map();
  for (let index = 1; index < lines.length; index += 1) {
    const fields = parseCsvLine(lines[index]);
    const category = fields[column.category];
    if (!rowsByCategory.has(category)) {
      rowsByCategory.set(category, []);
    }
    rowsByCategory.get(category).push(fields);
  }
  let checked = 0;
  for (const [category, rows] of rowsByCategory) {
    const picks = [rows[0], rows[Math.floor(rows.length / 2)], rows.at(-1)];
    for (const fields of picks) {
      const pngRelative = fields[column.png];
      const bytes = fs.readFileSync(projectPath('extracted', 'assets', pngRelative));
      const info = validatePng(bytes);
      assert.equal(info.width, Number(fields[column.width]), `${category} ${pngRelative} width`);
      assert.equal(info.height, Number(fields[column.height]), `${category} ${pngRelative} height`);
      checked += 1;
    }
  }
  assert.ok(checked >= 18);
  assert.equal(rowsByCategory.size, 6);
});
