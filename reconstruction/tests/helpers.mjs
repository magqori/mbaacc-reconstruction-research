import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const TESTS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const RECON_ROOT = path.resolve(TESTS_DIR, '..');
export const PROJECT_ROOT = path.resolve(RECON_ROOT, '..');

export function projectPath(...parts) {
  return path.join(PROJECT_ROOT, ...parts);
}

export function reconPath(...parts) {
  return path.join(RECON_ROOT, ...parts);
}

export function readProject(...parts) {
  return fs.readFileSync(projectPath(...parts));
}

export function readRaw(relativePath) {
  return fs.readFileSync(projectPath('extracted', 'raw', ...relativePath.split('/')));
}

export function readProjectText(...parts) {
  return fs.readFileSync(projectPath(...parts), 'utf8');
}

export function readProjectJson(...parts) {
  return JSON.parse(readProjectText(...parts));
}

export function readReconJson(...parts) {
  return JSON.parse(fs.readFileSync(reconPath(...parts), 'utf8'));
}

export function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex');
}

export function u32le(value) {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value >>> 0, 0);
  return buffer;
}

export function normalizeNewlines(text) {
  return text.replaceAll('\r\n', '\n');
}

export function computeCgDigest(sprites) {
  const digest = createHash('sha256');
  for (const sprite of sprites) {
    digest.update(u32le(sprite.slot));
    digest.update(Buffer.from(sprite.name, 'utf8'));
    digest.update(Buffer.from([0]));
    digest.update(u32le(sprite.width));
    digest.update(u32le(sprite.height));
    digest.update(Buffer.from([sprite.mode & 0xff]));
    digest.update(createHash('sha256').update(sprite.rgba).digest());
  }
  return digest.digest('hex');
}
