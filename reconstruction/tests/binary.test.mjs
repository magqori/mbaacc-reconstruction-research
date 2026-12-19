import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BinaryReader,
  bytesEqual,
  gcd,
  indexOfBytes,
  keyPeriod,
  normalizeArchivePath,
  readI32LE,
  readU32LE,
  sanitizePathComponent,
} from '../dist/index.js';

test('BinaryReader reads little-endian integers and bounds-checks', () => {
  const bytes = Uint8Array.from([0x78, 0x56, 0x34, 0x12, 0xff, 0x00, 0x00, 0x80]);
  const reader = new BinaryReader(bytes);
  assert.equal(reader.u16(), 0x5678);
  assert.equal(reader.u16(), 0x1234);
  assert.equal(reader.i32(), -2147483393);
  assert.equal(reader.remaining, 0);
  assert.throws(() => reader.u8(), RangeError);
  assert.throws(() => new BinaryReader(bytes, -1), RangeError);
  assert.throws(() => new BinaryReader(bytes, bytes.length + 1), RangeError);
  assert.throws(() => new BinaryReader(bytes).seek(1.5), RangeError);
  assert.throws(() => new BinaryReader(bytes).ensure(-1), RangeError);
  assert.equal(readU32LE(bytes, 0), 0x12345678);
  assert.equal(readI32LE(bytes, 4), -2147483393);
});

test('byte helpers find strings, compare ranges, and reject out-of-bounds reads', () => {
  const bytes = new TextEncoder().encode('xxPSTR_PENDxx');
  assert.equal(bytesEqual(bytes, 2, 'PSTR'), true);
  assert.equal(bytesEqual(bytes, 2, 'XSTR'), false);
  assert.equal(bytesEqual(bytes, bytes.length, 'x'), false);
  assert.equal(indexOfBytes(bytes, 'PEND'), 7);
  assert.equal(indexOfBytes(bytes, 'MISSING'), -1);
  assert.throws(() => readU32LE(bytes, bytes.length - 2), RangeError);
});

test('archive path normalization matches the extractor rules', () => {
  assert.equal(sanitizePathComponent(' . '), '');
  assert.equal(sanitizePathComponent('..'), '');
  assert.equal(sanitizePathComponent('a<b>:c|d?e*f'), 'a_b__c_d_e_f');
  assert.equal(sanitizePathComponent('name. . '), 'name');
  assert.equal(normalizeArchivePath('.\\bg'), 'bg');
  assert.equal(normalizeArchivePath('data/_csel/../file.ha6'), 'data/_csel/file.ha6');
  assert.equal(normalizeArchivePath('/data//sub\\file.bin'), 'data/sub/file.bin');
});

test('rolling XOR key period follows the recovered 4-byte stepping rule', () => {
  assert.equal(gcd(3, 256), 1);
  const period = keyPeriod(0x4e845266, 3);
  assert.equal(period.length, 1024);
  assert.deepEqual(Array.from(period.subarray(0, 8)), [
    0x66, 0x52, 0x84, 0x4e, 0x69, 0x55, 0x87, 0x51,
  ]);
  assert.equal(period[0], 0x66);
  assert.equal(period[1020], (0x66 + 255 * 3) & 0xff);
});
