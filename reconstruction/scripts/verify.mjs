import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { validatePngData } from '../dist/index.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const projectRoot = path.resolve(root, '..');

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

async function hashFile(filePath) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(filePath)) {
    hash.update(chunk);
  }
  return hash.digest('hex');
}

async function verifyRawFiles() {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(projectRoot, 'extracted', 'raw', 'manifest.json'), 'utf8'),
  );
  const failures = [];
  let checked = 0;
  let bytes = 0;
  for (const record of manifest.files) {
    const archiveStem = record.archive.replace(/\.[^.]+$/, '');
    const filePath = path.join(
      projectRoot, 'extracted', 'raw', archiveStem, ...record.path.split('/'),
    );
    try {
      const stat = fs.statSync(filePath);
      bytes += stat.size;
      const digest = await hashFile(filePath);
      if (digest !== record.sha256) {
        failures.push({ file: record.path, expected: record.sha256, actual: digest });
      }
    } catch (error) {
      failures.push({ file: record.path, error: String(error) });
    }
    checked += 1;
  }
  return { checked, bytes, failures };
}

function verifyPngs() {
  const indexFile = path.join(projectRoot, 'extracted', 'assets', 'image_index.csv');
  const lines = fs.readFileSync(indexFile, 'utf8').replace(/^\ufeff/, '').split(/\r?\n/).filter(Boolean);
  const header = parseCsvLine(lines[0]);
  const column = Object.fromEntries(header.map((name, index) => [name, index]));
  const categoryCounts = {};
  const failures = [];
  let checked = 0;
  let bytes = 0;
  for (let index = 1; index < lines.length; index += 1) {
    const fields = parseCsvLine(lines[index]);
    const pngRelative = fields[column.png];
    const filePath = path.join(projectRoot, 'extracted', 'assets', pngRelative);
    try {
      const data = fs.readFileSync(filePath);
      bytes += data.length;
      const info = validatePngData(data, (compressed, maxOutputLength) =>
        inflateSync(compressed, { maxOutputLength }));
      if (info.width !== Number(fields[column.width]) || info.height !== Number(fields[column.height])) {
        failures.push({
          file: pngRelative,
          expected: [Number(fields[column.width]), Number(fields[column.height])],
          actual: [info.width, info.height],
        });
      }
      const category = fields[column.category];
      categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;
    } catch (error) {
      failures.push({ file: pngRelative, error: String(error) });
    }
    checked += 1;
  }
  return { checked, bytes, categoryCounts, failures };
}

const started = Date.now();
const pngResult = verifyPngs();
const rawResult = await verifyRawFiles();
const report = {
  pngs: {
    checked: pngResult.checked,
    bytes: pngResult.bytes,
    categories: pngResult.categoryCounts,
    failure_count: pngResult.failures.length,
    failures: pngResult.failures.slice(0, 20),
  },
  raw_files: {
    checked: rawResult.checked,
    bytes: rawResult.bytes,
    failure_count: rawResult.failures.length,
    failures: rawResult.failures.slice(0, 20),
  },
  elapsed_ms: Date.now() - started,
};
console.log(JSON.stringify(report, null, 2));
if (pngResult.failures.length > 0 || rawResult.failures.length > 0) {
  process.exitCode = 1;
}
