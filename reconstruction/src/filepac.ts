import {
  BinaryReader,
  bytesEqual,
  readU32LE,
  toUint8Array,
  type ByteInput,
} from './binary.js';
import { decodeCStringCp932 } from './encoding.js';

export const FILEPAC_MAGIC = 'FilePacHeaderA\0\0';
export const FILEPAC_HEADER_SIZE = 0x34;
export const FILEPAC_DIRECTORY_RECORD_SIZE = 0x10c;
export const FILEPAC_FILE_RECORD_SIZE = 0x2c;
export const FILEPAC_DIRECTORY_NAME_SIZE = 0x100;
export const FILEPAC_FILE_NAME_SIZE = 0x20;

export interface FilePacHeader {
  version: number;
  keySeed: number;
  headerSize: number;
  payloadSize: number;
  directoryCount: number;
  fileCount: number;
  headerFlags: number;
  payloadStep: number;
  blockSize: number;
}

export interface FilePacDirectoryEntry {
  index: number;
  name: string;
  normalizedName: string;
  payloadOffset: number;
  firstFileIndex: number;
  payloadSpan: number;
  step: number;
}

export interface FilePacFileEntry {
  index: number;
  name: string;
  normalizedName: string;
  payloadOffset: number;
  directoryIndex: number;
  size: number;
  step: number;
}

export interface FilePacParseOptions {
  fileSize?: number;
}

export interface FilePacUniqueEntry {
  entry: FilePacFileEntry;
  relativePath: string;
  duplicateIndex: number;
}

export function gcd(a: number, b: number): number {
  let left = Math.abs(a);
  let right = Math.abs(b);
  while (right !== 0) {
    const remainder = left % right;
    left = right;
    right = remainder;
  }
  return left;
}

export function keyPeriod(seed: number, stepInput: number): Uint8Array {
  const step = (stepInput & 0xff) || 1;
  const seedBytes = [
    seed & 0xff,
    (seed >>> 8) & 0xff,
    (seed >>> 16) & 0xff,
    (seed >>> 24) & 0xff,
  ];
  const cycle = 256 / gcd(step, 256);
  const period = new Uint8Array(4 * cycle);
  for (let index = 0; index < period.length; index += 1) {
    period[index] = (seedBytes[index & 3] + (index >> 2) * step) & 0xff;
  }
  return period;
}

export class RollingXorCipher {
  readonly seed: number;
  readonly step: number;
  readonly period: Uint8Array;

  constructor(seed: number, step: number) {
    this.seed = seed >>> 0;
    this.step = (step & 0xff) || 1;
    this.period = keyPeriod(this.seed, this.step);
  }

  decrypt(input: Uint8Array, offset = 0, output = new Uint8Array(input.length)): Uint8Array {
    if (output.length !== input.length) {
      throw new RangeError(`output length ${output.length} does not match input ${input.length}`);
    }
    if (input.length === 0) {
      return output;
    }
    const period = this.period;
    const periodLength = period.length;
    let keyIndex = ((offset % periodLength) + periodLength) % periodLength;
    for (let index = 0; index < input.length; index += 1) {
      output[index] = input[index] ^ period[keyIndex];
      keyIndex += 1;
      if (keyIndex === periodLength) {
        keyIndex = 0;
      }
    }
    return output;
  }

  decryptInPlace(input: Uint8Array, offset = 0): Uint8Array {
    return this.decrypt(input, offset, input);
  }
}

export function decryptRollingXor(
  input: ByteInput,
  seed: number,
  step: number,
  offset = 0,
): Uint8Array {
  const bytes = toUint8Array(input);
  return new RollingXorCipher(seed, step).decrypt(bytes, offset);
}

export function sanitizePathComponent(component: string): string {
  const trimmed = component.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..') {
    return '';
  }
  let cleaned = '';
  for (const character of trimmed) {
    const code = character.codePointAt(0) ?? 0;
    if (character === '<' || character === '>' || character === ':' || character === '"' ||
        character === '|' || character === '?' || character === '*' || code < 32) {
      cleaned += '_';
    } else {
      cleaned += character;
    }
  }
  return cleaned.replace(/[ .]+$/u, '');
}

export function normalizeArchivePath(path: string): string {
  const parts: string[] = [];
  for (const rawPart of path.replaceAll('\\', '/').split('/')) {
    const part = sanitizePathComponent(rawPart);
    if (part) {
      parts.push(part);
    }
  }
  return parts.join('/');
}

function splitExtension(path: string): [string, string] {
  const slash = path.lastIndexOf('/');
  const dot = path.lastIndexOf('.');
  if (dot > slash + 1 && dot < path.length - 1) {
    return [path.slice(0, dot), path.slice(dot)];
  }
  return [path, ''];
}

function archivePathKey(path: string): string {
  return path.toUpperCase().toLowerCase();
}

function readHeader(bytes: Uint8Array, fileSize: number): FilePacHeader {
  if (bytes.length < FILEPAC_HEADER_SIZE) {
    throw new RangeError('truncated FilePac header');
  }
  if (!bytesEqual(bytes, 0, FILEPAC_MAGIC)) {
    throw new Error('invalid FilePac magic');
  }
  const version = readU32LE(bytes, 0x10);
  const keySeed = readU32LE(bytes, 0x14);
  const headerSize = readU32LE(bytes, 0x18);
  const payloadSize = readU32LE(bytes, 0x1c);
  const directoryCount = readU32LE(bytes, 0x20);
  const fileCount = readU32LE(bytes, 0x24);
  const headerFlags = readU32LE(bytes, 0x28);
  const payloadStep = readU32LE(bytes, 0x2c);
  const blockSize = readU32LE(bytes, 0x30);
  if (headerSize < FILEPAC_HEADER_SIZE || headerSize > fileSize) {
    throw new RangeError(`invalid FilePac header size 0x${headerSize.toString(16)} for ${fileSize} bytes`);
  }
  if (headerSize + payloadSize > fileSize) {
    throw new RangeError(
      `FilePac payload extends past file size (${headerSize + payloadSize} > ${fileSize})`,
    );
  }
  return {
    version,
    keySeed,
    headerSize,
    payloadSize,
    directoryCount,
    fileCount,
    headerFlags,
    payloadStep,
    blockSize,
  };
}

export class FilePacArchive {
  readonly header: FilePacHeader;
  readonly directories: FilePacDirectoryEntry[];
  readonly files: FilePacFileEntry[];
  readonly fileSize: number;
  private readonly payloadCipher: RollingXorCipher;
  private readonly tableCiphers = new Map<number, RollingXorCipher>();

  constructor(
    header: FilePacHeader,
    directories: FilePacDirectoryEntry[],
    files: FilePacFileEntry[],
    fileSize: number,
  ) {
    this.header = header;
    this.directories = directories;
    this.files = files;
    this.fileSize = fileSize;
    this.payloadCipher = new RollingXorCipher(header.keySeed, header.payloadStep);
  }

  static parse(input: ByteInput, options: FilePacParseOptions = {}): FilePacArchive {
    const bytes = toUint8Array(input);
    const fileSize = options.fileSize ?? bytes.length;
    const header = readHeader(bytes, fileSize);
    if (bytes.length < header.headerSize) {
      throw new RangeError(
        `FilePac header/tables need ${header.headerSize} bytes, received ${bytes.length}`,
      );
    }
    const reader = new BinaryReader(bytes, FILEPAC_HEADER_SIZE);
    const tableEnd = header.headerSize;
    const directories: FilePacDirectoryEntry[] = [];
    const files: FilePacFileEntry[] = [];
    const tableCiphers = new Map<number, RollingXorCipher>();
    const cipherForStep = (step: number): RollingXorCipher => {
      const normalizedStep = (step & 0xff) || 1;
      let cipher = tableCiphers.get(normalizedStep);
      if (!cipher) {
        cipher = new RollingXorCipher(header.keySeed, normalizedStep);
        tableCiphers.set(normalizedStep, cipher);
      }
      return cipher;
    };

    for (let index = 0; index < header.directoryCount; index += 1) {
      if (reader.offset + FILEPAC_DIRECTORY_RECORD_SIZE > tableEnd) {
        throw new RangeError(`truncated FilePac directory table at entry ${index}`);
      }
      const payloadOffset = reader.u32();
      const firstFileIndex = reader.u32();
      const payloadSpan = reader.u32();
      const encryptedName = reader.readBytes(FILEPAC_DIRECTORY_NAME_SIZE);
      const step = (payloadSpan & 0xff) || 1;
      const plainName = cipherForStep(step).decrypt(encryptedName);
      const name = decodeCStringCp932(plainName);
      directories.push({
        index,
        name,
        normalizedName: normalizeArchivePath(name),
        payloadOffset,
        firstFileIndex,
        payloadSpan,
        step,
      });
    }

    for (let index = 0; index < header.fileCount; index += 1) {
      if (reader.offset + FILEPAC_FILE_RECORD_SIZE > tableEnd) {
        throw new RangeError(`truncated FilePac file table at entry ${index}`);
      }
      const payloadOffset = reader.u32();
      const directoryIndex = reader.u32();
      const size = reader.u32();
      const encryptedName = reader.readBytes(FILEPAC_FILE_NAME_SIZE);
      const step = (size & 0xff) || 1;
      const plainName = cipherForStep(step).decrypt(encryptedName);
      const name = decodeCStringCp932(plainName);
      files.push({
        index,
        name,
        normalizedName: normalizeArchivePath(name),
        payloadOffset,
        directoryIndex,
        size,
        step,
      });
    }

    return new FilePacArchive(header, directories, files, fileSize);
  }

  relativePathFor(entry: FilePacFileEntry): string {
    const directoryPath = entry.directoryIndex >= 0 && entry.directoryIndex < this.directories.length
      ? this.directories[entry.directoryIndex].normalizedName
      : '';
    const fileName = entry.normalizedName || `unnamed_${String(entry.index).padStart(5, '0')}.bin`;
    return directoryPath ? `${directoryPath}/${fileName}` : fileName;
  }

  uniqueEntries(): FilePacUniqueEntry[] {
    const usedPaths = new Map<string, number>();
    const result: FilePacUniqueEntry[] = [];
    for (const entry of this.files) {
      const basePath = this.relativePathFor(entry).replaceAll('\\', '/');
      const key = archivePathKey(basePath);
      const previous = usedPaths.get(key) ?? 0;
      let relativePath = basePath;
      let duplicateIndex = 0;
      if (previous > 0) {
        duplicateIndex = previous + 1;
        const [stem, suffix] = splitExtension(basePath);
        relativePath = `${stem}__dup${duplicateIndex}${suffix}`;
      }
      usedPaths.set(key, previous + 1);
      result.push({ entry, relativePath, duplicateIndex });
    }
    return result;
  }

  findFile(path: string, caseInsensitive = true): FilePacFileEntry | undefined {
    const normalized = normalizeArchivePath(path);
    const wanted = caseInsensitive ? archivePathKey(normalized) : normalized;
    for (const entry of this.files) {
      const relativePath = this.relativePathFor(entry);
      const candidate = caseInsensitive ? archivePathKey(relativePath) : relativePath;
      if (candidate === wanted) {
        return entry;
      }
    }
    return undefined;
  }

  extractEntry(entryOrIndex: number | FilePacFileEntry, payloadBytes: ByteInput): Uint8Array {
    const entry = typeof entryOrIndex === 'number' ? this.files[entryOrIndex] : entryOrIndex;
    if (!entry) {
      throw new RangeError(`FilePac entry index out of range: ${entryOrIndex}`);
    }
    if (
      entry.payloadOffset > this.header.payloadSize ||
      entry.size > this.header.payloadSize - entry.payloadOffset
    ) {
      throw new RangeError(`FilePac entry ${entry.index} exceeds declared archive payload`);
    }
    const input = toUint8Array(payloadBytes);
    if (input.length < entry.size) {
      throw new RangeError(
        `FilePac entry ${entry.index} needs ${entry.size} bytes, received ${input.length}`,
      );
    }
    const output = input.slice(0, entry.size);
    const encryptedPrefix = this.header.headerFlags
      ? Math.min(entry.size, this.header.blockSize)
      : 0;
    if (encryptedPrefix > 0) {
      this.payloadCipher.decryptInPlace(output.subarray(0, encryptedPrefix), 0);
    }
    return output;
  }

  extractFile(entryOrIndex: number | FilePacFileEntry, archiveBytes: ByteInput): Uint8Array {
    const entry = typeof entryOrIndex === 'number' ? this.files[entryOrIndex] : entryOrIndex;
    if (!entry) {
      throw new RangeError(`FilePac entry index out of range: ${entryOrIndex}`);
    }
    const bytes = toUint8Array(archiveBytes);
    const absoluteOffset = this.header.headerSize + entry.payloadOffset;
    if (absoluteOffset + entry.size > this.header.headerSize + this.header.payloadSize) {
      throw new RangeError(`FilePac entry ${entry.index} exceeds declared payload`);
    }
    if (absoluteOffset + entry.size > bytes.length) {
      throw new RangeError(`FilePac entry ${entry.index} exceeds available archive bytes`);
    }
    return this.extractEntry(entry, bytes.subarray(absoluteOffset, absoluteOffset + entry.size));
  }
}

export function parseFilePac(input: ByteInput, options?: FilePacParseOptions): FilePacArchive {
  return FilePacArchive.parse(input, options);
}
