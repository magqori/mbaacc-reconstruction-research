import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decodeCp932, decodeCStringCp932, isTextBlob, parseLst } from '../dist/index.js';
import { normalizeNewlines, projectPath, readProjectJson } from './helpers.mjs';

test('CP932 decoder handles ASCII, kana, fullwidth tilde, and NUL-terminated fields', () => {
  assert.equal(decodeCp932(Uint8Array.from([0x41, 0x42, 0x82, 0xa0])), 'ABあ');
  assert.equal(decodeCp932(Uint8Array.from([0x81, 0x60])), '\uff5e');
  assert.equal(
    decodeCp932(Uint8Array.from([0x1a, 0x1c, 0x7f, 0x80, 0xa0, 0xfd, 0xfe, 0xff])),
    '\u001a\u001c\u007f\u0080\uf8f0\uf8f1\uf8f2\uf8f3',
  );
  const field = Uint8Array.from([0x82, 0xa0, 0x00, 0x82, 0xa2]);
  assert.equal(decodeCStringCp932(field), 'あ');
  assert.throws(() => decodeCStringCp932(field, -1), RangeError);
});

test('all retail LST name lists decode to the exact reference text', () => {
  const manifest = readProjectJson('extracted', 'raw', 'manifest.json');
  let checked = 0;
  for (const record of manifest.files) {
    if (!record.path.toLowerCase().endsWith('.lst')) {
      continue;
    }
    const archiveStem = record.archive.replace(/\.[^.]+$/, '');
    const rawPath = projectPath('extracted', 'raw', archiveStem, ...record.path.split('/'));
    const referencePath = projectPath(
      'extracted', 'readable', 'lists', archiveStem, ...`${record.path}.txt`.split('/'),
    );
    const parsed = parseLst(fs.readFileSync(rawPath));
    const expected = normalizeNewlines(fs.readFileSync(referencePath, 'utf8'));
    assert.equal(parsed.names.join('\n') + '\n', expected, record.path);
    checked += 1;
  }
  assert.equal(checked, 305);
});

test('all retail text files match UTF-8 CP932 reference conversions', () => {
  const manifest = readProjectJson('extracted', 'raw', 'manifest.json');
  let checked = 0;
  let blobTrue = 0;
  for (const record of manifest.files) {
    const fileName = record.path.split('/').at(-1) ?? '';
    const extension = fileName.includes('.') ? fileName.slice(fileName.lastIndexOf('.')).toLowerCase() : '';
    const candidate = extension === '.txt' || extension === '.ini' || extension === '' || fileName === '_sysfont.ini';
    if (!candidate) {
      continue;
    }
    checked += 1;
    const archiveStem = record.archive.replace(/\.[^.]+$/, '');
    const rawBytes = fs.readFileSync(
      projectPath('extracted', 'raw', archiveStem, ...record.path.split('/')),
    );
    const referencePath = projectPath(
      'extracted', 'readable', 'text', archiveStem, ...`${record.path}.utf8.txt`.split('/'),
    );
    const isText = isTextBlob(rawBytes);
    if (isText) {
      blobTrue += 1;
      assert.equal(fs.existsSync(referencePath), true, `missing reference for ${record.path}`);
      const expected = normalizeNewlines(fs.readFileSync(referencePath, 'utf8'));
      const decoded = normalizeNewlines(decodeCp932(rawBytes));
      assert.equal(decoded, expected, record.path);
    } else {
      assert.equal(fs.existsSync(referencePath), false, `unexpected reference for ${record.path}`);
    }
  }
  assert.equal(checked, 1228);
  assert.equal(blobTrue, 1228);
});
