import { readU32BE, toUint8Array,                } from './binary.js';

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CRC_TABLE = new Uint32Array(256);

for (let index = 0; index < 256; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = (value & 1) !== 0 ? (0xedb88320 ^ (value >>> 1)) >>> 0 : value >>> 1;
  }
  CRC_TABLE[index] = value >>> 0;
}

export function crc32(input           )         {
  const bytes = toUint8Array(input);
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

                          
                
                 
                   
                    
                    
                     
                     
                        
 

function fourccAt(bytes            , offset        )         {
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
}

export function validatePng(input           )          {
  const bytes = toUint8Array(input);
  if (bytes.length < 8) {
    throw new RangeError('truncated PNG signature');
  }
  for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
    if (bytes[index] !== PNG_SIGNATURE[index]) {
      throw new Error('invalid PNG signature');
    }
  }
  let position = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let chunkCount = 0;
  let idatChunks = 0;
  let sawHeader = false;
  let sawEnd = false;
  let sawPlte = false;
  let sawIdat = false;
  let idatEnded = false;
  const knownCriticalChunks = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND']);

  while (position + 12 <= bytes.length) {
    const length = readU32BE(bytes, position);
    const typeOffset = position + 4;
    const dataStart = position + 8;
    const dataEnd = dataStart + length;
    const crcOffset = dataEnd;
    if (dataEnd + 4 > bytes.length) {
      throw new RangeError(`truncated PNG chunk at 0x${position.toString(16)}`);
    }
    const type = fourccAt(bytes, typeOffset);
    for (let index = 0; index < 4; index += 1) {
      const value = bytes[typeOffset + index];
      const isLetter = (value >= 0x41 && value <= 0x5a) || (value >= 0x61 && value <= 0x7a);
      if (!isLetter) {
        throw new Error(`invalid PNG chunk type bytes at 0x${position.toString(16)}`);
      }
    }
    if ((bytes[typeOffset] & 0x20) === 0 && !knownCriticalChunks.has(type)) {
      throw new Error(`unknown critical PNG chunk ${type}`);
    }
    const expectedCrc = readU32BE(bytes, crcOffset);
    const actualCrc = crc32(bytes.subarray(typeOffset, dataEnd));
    if (expectedCrc !== actualCrc) {
      throw new Error(
        `PNG chunk ${type} CRC mismatch at 0x${position.toString(16)}: ` +
        `expected 0x${expectedCrc.toString(16)}, got 0x${actualCrc.toString(16)}`,
      );
    }
    chunkCount += 1;
    if (chunkCount === 1) {
      if (type !== 'IHDR' || length !== 13) {
        throw new Error('PNG must begin with a 13-byte IHDR chunk');
      }
      width = readU32BE(bytes, dataStart);
      height = readU32BE(bytes, dataStart + 4);
      bitDepth = bytes[dataStart + 8];
      colorType = bytes[dataStart + 9];
      const depths                           = {
        0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16],
      };
      if (width === 0 || height === 0 || width > 0x7fffffff || height > 0x7fffffff ||
          !depths[colorType]?.includes(bitDepth)) {
        throw new Error('invalid PNG dimensions, color type, or bit depth');
      }
      if (bytes[dataStart + 10] !== 0 || bytes[dataStart + 11] !== 0) {
        throw new Error('unsupported PNG compression or filter method');
      }
      interlace = bytes[dataStart + 12];
      if (interlace > 1) {
        throw new Error('invalid PNG interlace method');
      }
      sawHeader = true;
    } else if (type === 'IHDR') {
      throw new Error('PNG contains multiple IHDR chunks');
    }
    if (type === 'IDAT') {
      if (idatEnded) {
        throw new Error('PNG IDAT chunks must be consecutive');
      }
      sawIdat = true;
      idatChunks += 1;
    } else if (sawIdat) {
      idatEnded = true;
    }
    if (type === 'PLTE') {
      if (sawPlte) {
        throw new Error('PNG contains multiple PLTE chunks');
      }
      if (sawIdat) {
        throw new Error('PNG PLTE chunk must precede IDAT');
      }
      if (colorType === 0 || colorType === 4) {
        throw new Error('PNG PLTE chunk is not allowed for grayscale images');
      }
      if (length === 0 || length % 3 !== 0 || length / 3 > 256) {
        throw new Error('invalid PNG PLTE chunk length');
      }
      sawPlte = true;
    }
    position = crcOffset + 4;
    if (type === 'IEND') {
      if (length !== 0) {
        throw new Error('IEND chunk must be empty');
      }
      sawEnd = true;
      break;
    }
  }

  if (!sawHeader) {
    throw new Error('PNG has no IHDR chunk');
  }
  if (!sawEnd) {
    throw new Error('PNG has no IEND chunk');
  }
  if (idatChunks === 0) {
    throw new Error('PNG has no IDAT chunk');
  }
  if (colorType === 3 && !sawPlte) {
    throw new Error('indexed PNG has no PLTE chunk');
  }
  return {
    width,
    height,
    bitDepth,
    colorType,
    interlace,
    chunkCount,
    idatChunks,
    trailingBytes: bytes.length - position,
  };
}

export function validatePngData(
  input           ,
  decompress                                                                 ,
)          {
  const bytes = toUint8Array(input);
  const info = validatePng(bytes);
  const channels                         = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const passes = info.interlace === 0
    ? [[0, 0, 1, 1]]
    : [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4],
      [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];
  const rows                                           = [];
  let expectedLength = 0;
  for (const [startX, startY, stepX, stepY] of passes) {
    const width = Math.max(0, Math.ceil((info.width - startX) / stepX));
    const height = Math.max(0, Math.ceil((info.height - startY) / stepY));
    if (width === 0 || height === 0) {
      continue;
    }
    const stride = Math.ceil(width * channels[info.colorType] * info.bitDepth / 8) + 1;
    rows.push({ stride, count: height });
    expectedLength += stride * height;
  }
  if (!Number.isSafeInteger(expectedLength)) {
    throw new RangeError('PNG image data exceeds safe size');
  }
  const chunks               = [];
  let position = 8;
  while (position + 12 <= bytes.length) {
    const length = readU32BE(bytes, position);
    const type = fourccAt(bytes, position + 4);
    if (type === 'IDAT') {
      chunks.push(bytes.subarray(position + 8, position + 8 + length));
    }
    position += length + 12;
    if (type === 'IEND') {
      break;
    }
  }
  const raw = decompress(concatBytes(chunks), expectedLength);
  if (raw.length !== expectedLength) {
    throw new Error(`invalid PNG decompressed length: ${raw.length} instead of ${expectedLength}`);
  }
  let offset = 0;
  for (const pass of rows) {
    for (let row = 0; row < pass.count; row += 1) {
      if (raw[offset] > 4) {
        throw new Error(`invalid PNG filter at decompressed offset ${offset}`);
      }
      offset += pass.stride;
    }
  }
  return info;
}

function makeChunk(type        , data            )             {
  const typeBytes = new TextEncoder().encode(type);
  const output = new Uint8Array(12 + data.length);
  const view = new DataView(output.buffer);
  view.setUint32(0, data.length, false);
  output.set(typeBytes, 4);
  output.set(data, 8);
  const crcInput = output.subarray(4, 8 + data.length);
  view.setUint32(8 + data.length, crc32(crcInput), false);
  return output;
}

function concatBytes(parts              )             {
  let total = 0;
  for (const part of parts) {
    total += part.length;
  }
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

export function buildPngScanlines(width        , height        , rgba            )             {
  if (width <= 0 || height <= 0 || rgba.length !== width * height * 4) {
    throw new RangeError(`invalid PNG buffer ${width}x${height} len=${rgba.length}`);
  }
  const stride = width * 4;
  const rowLength = stride + 1;
  const raw = new Uint8Array(rowLength * height);
  for (let y = 0; y < height; y += 1) {
    const destination = y * rowLength;
    raw[destination] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), destination + 1);
  }
  return raw;
}

export function encodePngFromCompressed(
  width        ,
  height        ,
  compressedIdat            ,
)             {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
      width <= 0 || height <= 0 || width > 0x7fffffff || height > 0x7fffffff) {
    throw new RangeError(`invalid PNG dimensions ${width}x${height}`);
  }
  if (compressedIdat.length === 0) {
    throw new RangeError('PNG IDAT payload must not be empty');
  }
  const header = new Uint8Array(13);
  const headerView = new DataView(header.buffer);
  headerView.setUint32(0, width, false);
  headerView.setUint32(4, height, false);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;
  return concatBytes([
    PNG_SIGNATURE,
    makeChunk('IHDR', header),
    makeChunk('IDAT', compressedIdat),
    makeChunk('IEND', new Uint8Array(0)),
  ]);
}

export function encodePngRgba(
  width        ,
  height        ,
  rgba            ,
  compress                                 ,
)             {
  const raw = buildPngScanlines(width, height, rgba);
  const compressed = compress(raw);
  return encodePngFromCompressed(width, height, compressed);
}

export async function encodePngRgbaAsync(
  width        ,
  height        ,
  rgba            ,
)                      {
  const raw = buildPngScanlines(width, height, rgba);
  const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  return encodePngFromCompressed(width, height, compressed);
}
