import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { FilePacArchive, parseFilePac } from '../dist/index.js';
import { projectPath, readProjectJson, sha256Hex } from './helpers.mjs';

const manifest = readProjectJson('extracted', 'raw', 'manifest.json');
const archiveNames = manifest.archives.map((item) => item.archive).sort();

function readArchiveTable(archiveName) {
  const filePath = projectPath(archiveName);
  const fd = fs.openSync(filePath, 'r');
  try {
    const prefix = Buffer.alloc(52);
    fs.readSync(fd, prefix, 0, 52, 0);
    const headerSize = prefix.readUInt32LE(0x18);
    const tableBytes = Buffer.alloc(headerSize);
    fs.readSync(fd, tableBytes, 0, headerSize, 0);
    const fileSize = fs.fstatSync(fd).size;
    const archive = parseFilePac(tableBytes, { fileSize });
    return { archive, tableBytes, filePath, fileSize };
  } finally {
    fs.closeSync(fd);
  }
}

test('all nine .p archive headers and 11,420 table entries match the extracted manifest', () => {
  let totalEntries = 0;
  for (const archiveName of archiveNames) {
    const expectedHeader = manifest.archives.find((item) => item.archive === archiveName);
    const { archive, tableBytes, fileSize } = readArchiveTable(archiveName);
    assert.equal(archive.fileSize, expectedHeader.file_size, archiveName);
    assert.equal(archive.header.version, expectedHeader.version, archiveName);
    assert.equal(archive.header.keySeed, Number.parseInt(expectedHeader.key_seed, 16), archiveName);
    assert.equal(archive.header.headerSize, expectedHeader.header_size, archiveName);
    assert.equal(archive.header.payloadSize, expectedHeader.payload_size, archiveName);
    assert.equal(archive.header.directoryCount, expectedHeader.directory_count, archiveName);
    assert.equal(archive.header.fileCount, expectedHeader.file_count, archiveName);
    assert.equal(archive.header.headerFlags, tableBytes.readUInt32LE(0x28), archiveName);
    assert.equal(archive.header.headerFlags, 1, archiveName);
    assert.equal(archive.header.payloadStep, expectedHeader.payload_step, archiveName);
    assert.equal(archive.header.blockSize, expectedHeader.block_size, archiveName);
    assert.equal(archive.fileSize, fileSize, archiveName);

    const expectedFiles = manifest.files.filter((item) => item.archive === archiveName);
    const unique = archive.uniqueEntries();
    assert.equal(unique.length, expectedFiles.length, archiveName);
    for (let index = 0; index < unique.length; index += 1) {
      const actual = unique[index];
      const expected = expectedFiles[index];
      assert.equal(actual.entry.index, expected.index, `${archiveName} index ${index}`);
      assert.equal(actual.relativePath, expected.path, `${archiveName} path ${index}`);
      assert.equal(actual.entry.payloadOffset, expected.payload_offset, `${archiveName} offset ${expected.path}`);
      assert.equal(actual.entry.size, expected.size, `${archiveName} size ${expected.path}`);
      totalEntries += 1;
    }
  }
  assert.equal(totalEntries, 11420);
});

test('all entries of small archives decrypt byte-for-byte to manifest SHA-256', () => {
  const smallArchives = ['0004.p', '0006.p', '0008.p'];
  let checked = 0;
  for (const archiveName of smallArchives) {
    const { archive } = readArchiveTable(archiveName);
    const fileBytes = fs.readFileSync(projectPath(archiveName));
    const expectedFiles = manifest.files.filter((item) => item.archive === archiveName);
    for (let index = 0; index < archive.files.length; index += 1) {
      const extracted = archive.extractFile(index, fileBytes);
      assert.equal(sha256Hex(extracted), expectedFiles[index].sha256, `${archiveName}:${expectedFiles[index].path}`);
      checked += 1;
    }
  }
  assert.equal(checked, 380);
});

test('representative large-archive entries decrypt to manifest SHA-256 including long tails', () => {
  let checked = 0;
  let longChecked = 0;
  for (const archiveName of archiveNames.filter((name) => !['0004.p', '0006.p', '0008.p'].includes(name))) {
    const { archive, filePath } = readArchiveTable(archiveName);
    const expectedFiles = manifest.files.filter((item) => item.archive === archiveName);
    const blockSize = archive.header.blockSize;
    const eligible = archive.files.filter((entry) => entry.size > 0 && entry.size <= 2_000_000);
    const selected = [];
    const add = (entry) => {
      if (entry && !selected.some((item) => item.index === entry.index)) {
        selected.push(entry);
      }
    };
    add(eligible[0]);
    add(eligible.at(-1));
    add(eligible.find((entry) => entry.size > blockSize));
    add(eligible.find((entry) => entry.size <= blockSize));
    add([...eligible].sort((a, b) => a.size - b.size)[0]);
    add(eligible.find((entry) => (entry.size & 0xff) !== 0));
    for (const fraction of [0.25, 0.5, 0.75]) {
      add(eligible[Math.floor(eligible.length * fraction)]);
    }
    const fd = fs.openSync(filePath, 'r');
    try {
      for (const entry of selected.slice(0, 8)) {
        const buffer = Buffer.alloc(entry.size);
        const position = archive.header.headerSize + entry.payloadOffset;
        fs.readSync(fd, buffer, 0, entry.size, position);
        const extracted = archive.extractEntry(entry, buffer);
        assert.equal(
          sha256Hex(extracted),
          expectedFiles[entry.index].sha256,
          `${archiveName}:${expectedFiles[entry.index].path}`,
        );
        checked += 1;
        if (entry.size > blockSize) {
          longChecked += 1;
        }
      }
    } finally {
      fs.closeSync(fd);
    }
  }
  assert.ok(checked >= 36, `only checked ${checked} representative large entries`);
  assert.ok(longChecked >= 6, `only checked ${longChecked} long entries`);
});

test('virtual path lookup is normalized and case-insensitive', () => {
  const { archive } = readArchiveTable('0000.p');
  const entry = archive.findFile('bg/bg00.dat');
  assert.ok(entry);
  assert.equal(entry.size, 5096908);
  assert.equal(archive.findFile('BG/BG00.DAT')?.index, entry.index);
  assert.ok(archive.findFile('bg/bg28Info.txt', false));
  assert.equal(archive.findFile('bg/bg28info.txt', false), undefined);
  assert.equal(archive.findFile('missing/file.bin'), undefined);
});

test('browser range-loading guide validates partial responses and extracts an entry', async () => {
  const guide = fs.readFileSync(projectPath('reconstruction', 'docs', 'BROWSER_LOADING.md'), 'utf8');
  const source = guide.match(/```js\s+(const HEADER_SIZE = 0x34;[\s\S]*?)```/);
  assert.ok(source);
  const archiveInfo = readArchiveTable('0000.p');
  const fetchRange = async (_url, options) => {
    const match = options.headers.Range.match(/^bytes=(\d+)-(\d+)$/);
    assert.ok(match);
    const start = Number(match[1]);
    const end = Number(match[2]);
    const bytes = Buffer.alloc(end - start + 1);
    const fd = fs.openSync(archiveInfo.filePath, 'r');
    try {
      assert.equal(fs.readSync(fd, bytes, 0, bytes.length, start), bytes.length);
    } finally {
      fs.closeSync(fd);
    }
    return {
      status: 206,
      headers: { get: (name) => name === 'Content-Range' ? `bytes ${start}-${end}/${archiveInfo.fileSize}` : null },
      arrayBuffer: async () => Uint8Array.from(bytes).buffer,
    };
  };
  const load = (fetch) => vm.runInNewContext(
    `(function () { ${source[1]}\nreturn { openFilePac, readEntry }; })()`,
    { fetch, parseFilePac, Uint8Array, DataView, Number, Error },
  );
  const loader = load(fetchRange);
  const opened = await loader.openFilePac('/0000.p');
  const entry = opened.archive.findFile('bg/bg28Info.txt', false);
  const expected = manifest.files.find((record) => record.archive === '0000.p' && record.index === entry.index);
  assert.equal(sha256Hex(await loader.readEntry(opened, entry)), expected.sha256);
  const ignoredRange = load(async () => ({ status: 200, headers: { get: () => null } }));
  await assert.rejects(ignoredRange.openFilePac('/0000.p'), /valid partial response/);
});

test('duplicate archive paths use extractor-compatible __dupN suffixes', () => {
  const header = {
    version: 1,
    keySeed: 0,
    headerSize: 0x34,
    payloadSize: 1,
    directoryCount: 1,
    fileCount: 3,
    headerFlags: 0,
    payloadStep: 3,
    blockSize: 4096,
  };
  const directories = [{
    index: 0,
    name: 'dir',
    normalizedName: 'dir',
    payloadOffset: 0,
    firstFileIndex: 0,
    payloadSpan: 1,
    step: 1,
  }];
  const files = [
    {
      index: 0, name: 'a.bin', normalizedName: 'a.bin', payloadOffset: 0,
      directoryIndex: 0, size: 0, step: 1,
    },
    {
      index: 1, name: 'A.BIN', normalizedName: 'A.BIN', payloadOffset: 0,
      directoryIndex: 0, size: 0, step: 1,
    },
    {
      index: 2, name: 'a.bin', normalizedName: 'a.bin', payloadOffset: 0,
      directoryIndex: 0, size: 0, step: 1,
    },
  ];
  const archive = new FilePacArchive(header, directories, files, 0x34 + 1);
  assert.deepEqual(
    archive.uniqueEntries().map((item) => [item.relativePath, item.duplicateIndex]),
    [
      ['dir/a.bin', 0],
      ['dir/A__dup2.BIN', 2],
      ['dir/a__dup3.bin', 3],
    ],
  );
});

test('entry extraction rejects payload offsets outside the declared archive payload', () => {
  const header = {
    version: 1,
    keySeed: 0,
    headerSize: 0x34,
    payloadSize: 1,
    directoryCount: 0,
    fileCount: 1,
    headerFlags: 0,
    payloadStep: 3,
    blockSize: 4096,
  };
  const files = [{
    index: 0, name: 'x.bin', normalizedName: 'x.bin', payloadOffset: 1,
    directoryIndex: 0, size: 1, step: 1,
  }];
  const archive = new FilePacArchive(header, [], files, 0x34 + 1);
  assert.throws(
    () => archive.extractEntry(0, Uint8Array.of(0)),
    /exceeds declared archive payload/,
  );
});
