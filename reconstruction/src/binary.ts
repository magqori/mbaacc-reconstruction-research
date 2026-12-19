export type ByteInput = ArrayBuffer | ArrayBufferView;

export function toUint8Array(input: ByteInput): Uint8Array {
  if (input instanceof Uint8Array) {
    return input;
  }
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  return new Uint8Array(input);
}

export function readU16LE(bytes: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 2 > bytes.length) {
    throw new RangeError(`u16 read out of bounds at 0x${offset.toString(16)}`);
  }
  return bytes[offset] | (bytes[offset + 1] << 8);
}

export function readI16LE(bytes: Uint8Array, offset: number): number {
  const value = readU16LE(bytes, offset);
  return value & 0x8000 ? value - 0x10000 : value;
}

export function readU32LE(bytes: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 4 > bytes.length) {
    throw new RangeError(`u32 read out of bounds at 0x${offset.toString(16)}`);
  }
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

export function readI32LE(bytes: Uint8Array, offset: number): number {
  const value = readU32LE(bytes, offset);
  return value > 0x7fffffff ? value - 0x100000000 : value;
}

export function readU32BE(bytes: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 4 > bytes.length) {
    throw new RangeError(`u32be read out of bounds at 0x${offset.toString(16)}`);
  }
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

export function readF32LE(bytes: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 4 > bytes.length) {
    throw new RangeError(`f32 read out of bounds at 0x${offset.toString(16)}`);
  }
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getFloat32(0, true);
}

export function bytesEqual(bytes: Uint8Array, offset: number, expected: string | Uint8Array): boolean {
  const expectedBytes = typeof expected === 'string'
    ? new TextEncoder().encode(expected)
    : expected;
  if (offset < 0 || offset + expectedBytes.length > bytes.length) {
    return false;
  }
  for (let index = 0; index < expectedBytes.length; index += 1) {
    if (bytes[offset + index] !== expectedBytes[index]) {
      return false;
    }
  }
  return true;
}

export function indexOfBytes(haystack: Uint8Array, needle: string | Uint8Array, fromIndex = 0): number {
  const target = typeof needle === 'string' ? new TextEncoder().encode(needle) : needle;
  if (target.length === 0) {
    return Math.max(0, Math.min(fromIndex, haystack.length));
  }
  const limit = haystack.length - target.length;
  for (let index = Math.max(0, fromIndex); index <= limit; index += 1) {
    let matched = true;
    for (let inner = 0; inner < target.length; inner += 1) {
      if (haystack[index + inner] !== target[inner]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return index;
    }
  }
  return -1;
}

export function findNul(bytes: Uint8Array, start: number, end: number): number {
  const stop = Math.min(end, bytes.length);
  for (let index = start; index < stop; index += 1) {
    if (bytes[index] === 0) {
      return index;
    }
  }
  return -1;
}

export function hex32(value: number): string {
  return `0x${(value >>> 0).toString(16).padStart(8, '0')}`;
}

export class BinaryReader {
  readonly bytes: Uint8Array;
  readonly view: DataView;
  offset: number;

  constructor(input: ByteInput, offset = 0) {
    this.bytes = toUint8Array(input);
    this.view = new DataView(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > this.bytes.length) {
      throw new RangeError(`reader offset out of bounds: ${offset}`);
    }
    this.offset = offset;
  }

  get length(): number {
    return this.bytes.length;
  }

  get remaining(): number {
    return this.bytes.length - this.offset;
  }

  ensure(size: number): void {
    if (!Number.isSafeInteger(size) || size < 0 || this.offset < 0 || this.offset + size > this.bytes.length) {
      throw new RangeError(
        `read of ${size} bytes at 0x${this.offset.toString(16)} exceeds ${this.bytes.length} bytes`,
      );
    }
  }

  seek(position: number): void {
    if (!Number.isSafeInteger(position) || position < 0 || position > this.bytes.length) {
      throw new RangeError(`seek out of bounds: 0x${position.toString(16)}`);
    }
    this.offset = position;
  }

  skip(size: number): void {
    this.ensure(size);
    this.offset += size;
  }

  u8(): number {
    this.ensure(1);
    const value = this.bytes[this.offset];
    this.offset += 1;
    return value;
  }

  i8(): number {
    const value = this.u8();
    return value & 0x80 ? value - 0x100 : value;
  }

  u16(): number {
    this.ensure(2);
    const value = this.view.getUint16(this.offset, true);
    this.offset += 2;
    return value;
  }

  i16(): number {
    this.ensure(2);
    const value = this.view.getInt16(this.offset, true);
    this.offset += 2;
    return value;
  }

  u32(): number {
    this.ensure(4);
    const value = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return value;
  }

  i32(): number {
    this.ensure(4);
    const value = this.view.getInt32(this.offset, true);
    this.offset += 4;
    return value;
  }

  f32(): number {
    this.ensure(4);
    const value = this.view.getFloat32(this.offset, true);
    this.offset += 4;
    return value;
  }

  readBytes(size: number): Uint8Array {
    this.ensure(size);
    const value = this.bytes.subarray(this.offset, this.offset + size);
    this.offset += size;
    return value;
  }

  ascii(size: number): string {
    const value = this.readBytes(size);
    let output = '';
    for (let index = 0; index < value.length; index += 1) {
      output += String.fromCharCode(value[index]);
    }
    return output;
  }

  cstring(maxLength: number): string {
    const raw = this.readBytes(maxLength);
    const nul = raw.indexOf(0);
    const end = nul < 0 ? raw.length : nul;
    let output = '';
    for (let index = 0; index < end; index += 1) {
      output += String.fromCharCode(raw[index]);
    }
    return output;
  }

  slice(offset: number, length: number): Uint8Array {
    if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) ||
        offset < 0 || length < 0 || offset + length > this.bytes.length) {
      throw new RangeError(
        `slice 0x${offset.toString(16)}+0x${length.toString(16)} outside ${this.bytes.length} bytes`,
      );
    }
    return this.bytes.subarray(offset, offset + length);
  }
}
