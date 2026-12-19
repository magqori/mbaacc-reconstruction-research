import { BinaryReader, toUint8Array,                } from './binary.js';
                                             

                            
                
                 
                   
                 
                       
                      
                      
                  
 

export function parseBmpHeader(input           )            {
  const bytes = toUint8Array(input);
  if (bytes.length < 18 || bytes[0] !== 0x42 || bytes[1] !== 0x4d) {
    throw new Error('not a BMP file');
  }
  const reader = new BinaryReader(bytes);
  reader.seek(10);
  const pixelOffset = reader.u32();
  const dibSize = reader.u32();
  let rawWidth        ;
  let rawHeight        ;
  let planes        ;
  let bitsPerPixel        ;
  let compression        ;
  if (dibSize === 12) {
    if (bytes.length < 26) {
      throw new RangeError('truncated BMP core header');
    }
    rawWidth = reader.u16();
    rawHeight = reader.u16();
    planes = reader.u16();
    bitsPerPixel = reader.u16();
    compression = 0;
  } else {
    if (dibSize < 40) {
      throw new Error(`unsupported BMP DIB header size ${dibSize}`);
    }
    if (bytes.length < 54 || 14 + dibSize > bytes.length) {
      throw new RangeError('truncated BMP header');
    }
    rawWidth = reader.i32();
    rawHeight = reader.i32();
    planes = reader.u16();
    bitsPerPixel = reader.u16();
    compression = reader.u32();
  }
  const topDown = dibSize !== 12 && rawHeight < 0;
  return {
    width: rawWidth,
    height: dibSize === 12 ? rawHeight : Math.abs(rawHeight),
    topDown,
    planes,
    bitsPerPixel,
    compression,
    pixelOffset,
    dibSize,
  };
}

export function decodeBmp(input           )               {
  const bytes = toUint8Array(input);
  const header = parseBmpHeader(bytes);
  if (header.compression !== 0 || header.planes !== 1) {
    throw new Error(
      `unsupported BMP header bpp=${header.bitsPerPixel} compression=${header.compression} dib=${header.dibSize}`,
    );
  }
  if (header.width <= 0 || header.height <= 0) {
    throw new Error(`invalid BMP dimensions ${header.width}x${header.height}`);
  }
  if (header.bitsPerPixel !== 8 && header.bitsPerPixel !== 24 && header.bitsPerPixel !== 32) {
    throw new Error(`unsupported BMP bpp ${header.bitsPerPixel}`);
  }

  const palette                                  = [];
  const paletteOffset = 14 + header.dibSize;
  let paletteEntrySize = 4;
  if (header.bitsPerPixel <= 8) {
    const maxColors = 1 << header.bitsPerPixel;
    let colorCount = maxColors;
    if (header.dibSize === 12) {
      paletteEntrySize = 3;
    } else {
      const declaredColors = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(46, true);
      if (declaredColors > maxColors) {
        throw new RangeError(`BMP palette declares ${declaredColors} colors for ${header.bitsPerPixel} bpp`);
      }
      colorCount = declaredColors || maxColors;
    }
    if (paletteOffset + colorCount * paletteEntrySize > bytes.length) {
      throw new RangeError('truncated BMP palette');
    }
    for (let index = 0; index < colorCount; index += 1) {
      const offset = paletteOffset + index * paletteEntrySize;
      palette.push([bytes[offset + 2], bytes[offset + 1], bytes[offset]]);
    }
    if (header.pixelOffset < paletteOffset + colorCount * paletteEntrySize) {
      throw new RangeError('BMP pixel data overlaps palette');
    }
  } else if (header.pixelOffset < paletteOffset) {
    throw new RangeError('BMP pixel data overlaps header');
  }

  const rowStride = Math.floor((header.width * header.bitsPerPixel + 31) / 32) * 4;
  const rgba = new Uint8Array(header.width * header.height * 4);
  let anyAlpha = false;

  for (let row = 0; row < header.height; row += 1) {
    const sourceRow = header.topDown ? row : header.height - 1 - row;
    const rowStart = header.pixelOffset + sourceRow * rowStride;
    const destinationRow = row * header.width * 4;
    const bytesPerPixel = header.bitsPerPixel / 8;
    if (rowStart + header.width * bytesPerPixel > bytes.length) {
      throw new RangeError('truncated BMP pixel data');
    }
    if (header.bitsPerPixel === 32) {
      for (let x = 0; x < header.width; x += 1) {
        const source = rowStart + x * 4;
        const destination = destinationRow + x * 4;
        const alpha = bytes[source + 3];
        if (alpha !== 0) {
          anyAlpha = true;
        }
        rgba[destination] = bytes[source + 2];
        rgba[destination + 1] = bytes[source + 1];
        rgba[destination + 2] = bytes[source];
        rgba[destination + 3] = alpha;
      }
    } else if (header.bitsPerPixel === 24) {
      for (let x = 0; x < header.width; x += 1) {
        const source = rowStart + x * 3;
        const destination = destinationRow + x * 4;
        rgba[destination] = bytes[source + 2];
        rgba[destination + 1] = bytes[source + 1];
        rgba[destination + 2] = bytes[source];
        rgba[destination + 3] = 255;
      }
    } else {
      for (let x = 0; x < header.width; x += 1) {
        const colorIndex = bytes[rowStart + x];
        const color = palette[colorIndex];
        if (!color) {
          throw new RangeError(`BMP palette index ${colorIndex} out of range`);
        }
        const destination = destinationRow + x * 4;
        rgba[destination] = color[0];
        rgba[destination + 1] = color[1];
        rgba[destination + 2] = color[2];
        rgba[destination + 3] = 255;
      }
    }
  }

  if (header.bitsPerPixel === 32 && !anyAlpha) {
    for (let index = 3; index < rgba.length; index += 4) {
      rgba[index] = 255;
    }
  }
  return { width: header.width, height: header.height, rgba };
}
