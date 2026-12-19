import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decodeBgmakeCg, isBgmake, parseBgmake } from '../dist/index.js';
import { computeCgDigest, projectPath, readProjectJson, readRaw, readReconJson, sha256Hex } from './helpers.mjs';

const fixtures = readReconJson('tests', 'fixtures', 'image_reference.json');

test('all 56 bgmake .dat files match reference section offsets, sizes, and strings', () => {
  const reference = readProjectJson('extracted', 'readable', 'bgmake', 'bgmake_index.json');
  const byFile = new Map(reference.map((item) => [item.file.replaceAll('\\', '/'), item]));
  const manifest = readProjectJson('extracted', 'raw', 'manifest.json');
  let checked = 0;
  for (const record of manifest.files) {
    if (!record.path.toLowerCase().endsWith('.dat')) {
      continue;
    }
    const archiveStem = record.archive.replace(/\.[^.]+$/, '');
    const rel = `${archiveStem}/${record.path}`;
    const bytes = fs.readFileSync(projectPath('extracted', 'raw', archiveStem, ...record.path.split('/')));
    assert.equal(isBgmake(bytes), true, rel);
    const parsed = parseBgmake(bytes);
    const expected = byFile.get(rel);
    assert.ok(expected, rel);
    assert.equal(parsed.size, expected.size, rel);
    assert.equal(parsed.secondaryOffset, expected.secondary_offset, rel);
    assert.equal(parsed.secondarySize, expected.secondary_size, rel);
    assert.equal(parsed.cgOffset, expected.cg_offset, rel);
    assert.equal(parsed.cgSize, expected.cg_size, rel);
    assert.deepEqual(parsed.strings, expected.strings, rel);
    checked += 1;
  }
  assert.equal(checked, 56);
});

test('bgmake embedded CG fixture matches reference pixels and metadata', () => {
  const fixture = fixtures.bgmake;
  const bytes = readRaw(fixture.file);
  const parsed = parseBgmake(bytes);
  assert.equal(parsed.size, fixture.size);
  assert.equal(parsed.secondaryOffset, fixture.secondary_offset);
  assert.equal(parsed.secondarySize, fixture.secondary_size);
  assert.equal(parsed.cgOffset, fixture.cg_offset);
  assert.equal(parsed.cgSize, fixture.cg_size);
  assert.deepEqual(parsed.strings.slice(0, 50), fixture.strings);
  const sprites = decodeBgmakeCg(bytes);
  assert.equal(sprites.length, fixture.sprites.sprite_count);
  assert.deepEqual([...new Set(sprites.map((sprite) => sprite.mode))].sort(), fixture.sprites.modes);
  assert.equal(computeCgDigest(sprites), fixture.sprites.overall_sha256);
  for (const sample of fixture.sprites.samples) {
    const sprite = sprites.find((item) => item.slot === sample.slot);
    assert.ok(sprite);
    assert.equal(sha256Hex(sprite.rgba), sample.rgba_sha256);
  }
});

test('non-bgmake files are rejected', () => {
  assert.equal(isBgmake(Buffer.from('not a background pack')), false);
  assert.throws(() => parseBgmake(Buffer.from('not a background pack')), /invalid bgmake/);
  const malformed = Buffer.alloc(0x24);
  malformed.write('bgmake');
  malformed.writeUInt32LE(0x1000, 0x1c);
  malformed.writeUInt32LE(100, 0x20);
  assert.throws(() => parseBgmake(malformed), /CG section exceeds file size/);
  malformed.writeUInt32LE(0, 0x20);
  malformed.writeUInt32LE(0x1000, 0x14);
  malformed.writeUInt32LE(100, 0x18);
  assert.throws(() => parseBgmake(malformed), /secondary section exceeds file size/);
  malformed.writeUInt32LE(0, 0x18);
  malformed.writeUInt32LE(0x10, 0x1c);
  malformed.writeUInt32LE(1, 0x20);
  assert.throws(() => parseBgmake(malformed), /CG section overlaps header/);
  malformed.writeUInt32LE(0, 0x20);
  malformed.writeUInt32LE(0x10, 0x14);
  malformed.writeUInt32LE(1, 0x18);
  assert.throws(() => parseBgmake(malformed), /secondary section overlaps header/);
});
