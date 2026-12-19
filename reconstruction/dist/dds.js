import { BinaryReader, toUint8Array,                } from './binary.js';

                               
                
                 
                   
 

                            
                
                 
                
                      
                          
                           
                 
                     
                       
                
                
                
                
                                                                
 

const DDS_FOURCC_DXT1 = 0x31545844;
const DDS_FOURCC_DXT2 = 0x32545844;
const DDS_FOURCC_DXT3 = 0x33545844;
const DDS_FOURCC_DXT4 = 0x34545844;
const DDS_FOURCC_DXT5 = 0x35545844;

function fourccToString(code        )         {
  return String.fromCharCode(
    code & 0xff,
    (code >>> 8) & 0xff,
    (code >>> 16) & 0xff,
    (code >>> 24) & 0xff,
  );
}

export function parseDdsHeader(input           )            {
  const bytes = toUint8Array(input);
  if (bytes.length < 128) {
    throw new RangeError('truncated DDS file');
  }
  const reader = new BinaryReader(bytes);
  const magic = reader.u32();
  if (magic !== 0x20534444) {
    throw new Error('not a DDS file');
  }
  const headerSize = reader.u32();
  if (headerSize !== 124) {
    throw new Error(`unsupported DDS header size ${headerSize}`);
  }
  const flags = reader.u32();
  const height = reader.u32();
  const width = reader.u32();
  reader.u32();
  reader.u32();
  const mipMapCount = reader.u32();
  for (let index = 0; index < 11; index += 1) {
    reader.u32();
  }
  const pixelFormatSize = reader.u32();
  const pixelFormatFlags = reader.u32();
  const fourccCode = reader.u32();
  const bitsPerPixel = reader.u32();
  const rMask = reader.u32();
  const gMask = reader.u32();
  const bMask = reader.u32();
  const aMask = reader.u32();
  const fourcc = fourccToString(fourccCode);
  if (pixelFormatSize !== 32) {
    throw new Error(`unsupported DDS pixel format size ${pixelFormatSize}`);
  }
  let format                     ;
  if (fourccCode === 0) {
    format = 'rgba32';
  } else if (fourccCode === DDS_FOURCC_DXT1) {
    format = 'DXT1';
  } else if (fourccCode === DDS_FOURCC_DXT2) {
    format = 'DXT2';
  } else if (fourccCode === DDS_FOURCC_DXT3) {
    format = 'DXT3';
  } else if (fourccCode === DDS_FOURCC_DXT4) {
    format = 'DXT4';
  } else if (fourccCode === DDS_FOURCC_DXT5) {
    format = 'DXT5';
  } else {
    throw new Error(`unsupported DDS fourcc ${JSON.stringify(fourcc)}`);
  }
  if (width === 0 || height === 0 || width > 0x7fffffff || height > 0x7fffffff) {
    throw new Error(`invalid DDS dimensions ${width}x${height}`);
  }
  return {
    width,
    height,
    flags,
    mipMapCount,
    pixelFormatSize,
    pixelFormatFlags,
    fourcc,
    fourccCode,
    bitsPerPixel,
    rMask,
    gMask,
    bMask,
    aMask,
    format,
  };
}

function rgb565(value        )                           {
  const red = (((value >> 11) & 0x1f) * 255 / 31) | 0;
  const green = (((value >> 5) & 0x3f) * 255 / 63) | 0;
  const blue = ((value & 0x1f) * 255 / 31) | 0;
  return [red, green, blue];
}

function buildColorPalette(c0        , c1        , allowOneBitAlpha         )             {
  const p0 = rgb565(c0);
  const p1 = rgb565(c1);
  if (allowOneBitAlpha && c0 <= c1) {
    return [
      [p0[0], p0[1], p0[2], 255],
      [p1[0], p1[1], p1[2], 255],
      [(p0[0] + p1[0]) >> 1, (p0[1] + p1[1]) >> 1, (p0[2] + p1[2]) >> 1, 255],
      [0, 0, 0, 0],
    ];
  }
  return [
    [p0[0], p0[1], p0[2], 255],
    [p1[0], p1[1], p1[2], 255],
    [
      ((2 * p0[0] + p1[0]) / 3) | 0,
      ((2 * p0[1] + p1[1]) / 3) | 0,
      ((2 * p0[2] + p1[2]) / 3) | 0,
      255,
    ],
    [
      ((p0[0] + 2 * p1[0]) / 3) | 0,
      ((p0[1] + 2 * p1[1]) / 3) | 0,
      ((p0[2] + 2 * p1[2]) / 3) | 0,
      255,
    ],
  ];
}

function buildAlphaPalette(a0        , a1        )           {
  if (a0 > a1) {
    const alphas = [a0, a1];
    for (let index = 1; index <= 6; index += 1) {
      alphas.push(Math.floor(((7 - index) * a0 + index * a1) / 7));
    }
    return alphas;
  }
  const alphas = [a0, a1];
  for (let index = 1; index <= 4; index += 1) {
    alphas.push(Math.floor(((5 - index) * a0 + index * a1) / 5));
  }
  alphas.push(0, 255);
  return alphas;
}

function extractMaskedChannel(pixel        , mask        )         {
  const unsignedMask = mask >>> 0;
  if (unsignedMask === 0) {
    return 0;
  }
  const lowBit = (unsignedMask & -unsignedMask) >>> 0;
  const shift = 31 - Math.clz32(lowBit);
  const maxValue = unsignedMask >>> shift;
  const value = ((pixel & unsignedMask) >>> 0) >>> shift;
  return Math.floor(value * 255 / maxValue);
}

function decodeUncompressed(bytes            , header           )             {
  if (header.bitsPerPixel !== 32) {
    throw new Error(`unsupported DDS bit depth ${header.bitsPerPixel}`);
  }
  const pixelCount = header.width * header.height;
  if (bytes.length < 128 + pixelCount * 4) {
    throw new RangeError('truncated DDS payload');
  }
  const rgba = new Uint8Array(pixelCount * 4);
  const standardBgra =
    header.rMask === 0x00ff0000 &&
    header.gMask === 0x0000ff00 &&
    header.bMask === 0x000000ff &&
    header.aMask === 0xff000000;
  if (standardBgra) {
    for (let index = 0; index < pixelCount; index += 1) {
      const source = 128 + index * 4;
      const destination = index * 4;
      rgba[destination] = bytes[source + 2];
      rgba[destination + 1] = bytes[source + 1];
      rgba[destination + 2] = bytes[source];
      rgba[destination + 3] = bytes[source + 3];
    }
    return rgba;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let index = 0; index < pixelCount; index += 1) {
    const pixel = view.getUint32(128 + index * 4, true);
    const destination = index * 4;
    rgba[destination] = extractMaskedChannel(pixel, header.rMask);
    rgba[destination + 1] = extractMaskedChannel(pixel, header.gMask);
    rgba[destination + 2] = extractMaskedChannel(pixel, header.bMask);
    rgba[destination + 3] = header.aMask
      ? extractMaskedChannel(pixel, header.aMask)
      : 255;
  }
  return rgba;
}

function decodeDxt(bytes            , header           )             {
  const blockSize = header.format === 'DXT1' ? 8 : 16;
  const blocksX = Math.max(1, Math.ceil(header.width / 4));
  const blocksY = Math.max(1, Math.ceil(header.height / 4));
  const payloadLength = blocksX * blocksY * blockSize;
  if (bytes.length < 128 + payloadLength) {
    throw new RangeError('truncated DDS compressed payload');
  }
  const rgba = new Uint8Array(header.width * header.height * 4);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  for (let blockY = 0; blockY < blocksY; blockY += 1) {
    for (let blockX = 0; blockX < blocksX; blockX += 1) {
      const blockOffset = 128 + (blockY * blocksX + blockX) * blockSize;
      let colorOffset = blockOffset;
      let alphaLow = 0;
      let alphaHigh = 0;
      let alphas           = [];
      let mode                             = 'dxt1';

      if (header.format === 'DXT1') {
        mode = 'dxt1';
      } else if (header.format === 'DXT2' || header.format === 'DXT3') {
        mode = 'nibble';
        alphaLow = view.getUint32(blockOffset, true);
        alphaHigh = view.getUint32(blockOffset + 4, true);
        colorOffset = blockOffset + 8;
      } else {
        mode = 'dxt5';
        const a0 = bytes[blockOffset];
        const a1 = bytes[blockOffset + 1];
        alphaLow = view.getUint32(blockOffset + 2, true);
        alphaHigh = view.getUint16(blockOffset + 6, true);
        alphas = buildAlphaPalette(a0, a1);
        colorOffset = blockOffset + 8;
      }

      const c0 = view.getUint16(colorOffset, true);
      const c1 = view.getUint16(colorOffset + 2, true);
      const indexBits = view.getUint32(colorOffset + 4, true);
      const palette = buildColorPalette(c0, c1, header.format === 'DXT1');

      for (let pixelY = 0; pixelY < 4; pixelY += 1) {
        const destinationY = blockY * 4 + pixelY;
        if (destinationY >= header.height) {
          break;
        }
        for (let pixelX = 0; pixelX < 4; pixelX += 1) {
          const destinationX = blockX * 4 + pixelX;
          if (destinationX >= header.width) {
            break;
          }
          const pixelIndex = pixelY * 4 + pixelX;
          const colorIndex = (indexBits >>> (2 * pixelIndex)) & 3;
          const color = palette[colorIndex];
          let alpha = color[3];
          if (mode === 'nibble') {
            const nibble = pixelIndex < 8
              ? (alphaLow >>> (4 * pixelIndex)) & 0xf
              : (alphaHigh >>> (4 * (pixelIndex - 8))) & 0xf;
            alpha = nibble * 17;
          } else if (mode === 'dxt5') {
            const bit = 3 * pixelIndex;
            let alphaIndex        ;
            if (bit < 32) {
              alphaIndex = (alphaLow >>> bit) & 7;
              if (bit > 29) {
                alphaIndex |= (alphaHigh << (32 - bit)) & 7;
              }
            } else {
              alphaIndex = (alphaHigh >>> (bit - 32)) & 7;
            }
            alpha = alphas[alphaIndex];
          }
          const destination = (destinationY * header.width + destinationX) * 4;
          rgba[destination] = color[0];
          rgba[destination + 1] = color[1];
          rgba[destination + 2] = color[2];
          rgba[destination + 3] = alpha;
        }
      }
    }
  }
  return rgba;
}

export function decodeDds(input           )               {
  const bytes = toUint8Array(input);
  const header = parseDdsHeader(bytes);
  const rgba = header.format === 'rgba32'
    ? decodeUncompressed(bytes, header)
    : decodeDxt(bytes, header);
  return { width: header.width, height: header.height, rgba };
}
