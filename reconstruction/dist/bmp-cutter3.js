import {
  BinaryReader,
  bytesEqual,
  readI32LE,
  readU32LE,
  toUint8Array,
                 
} from './binary.js';
import { decodeCStringAscii } from './encoding.js';
import { normalizePaletteColors,                   } from './pal.js';

export const CG_MINIMUM_SIZE = 0x4f30;
export const CG_SLOT_COUNT = 3000;
export const CG_RECORD_SIZE = 0x48;
export const CG_FRAME_SIZE = 0x18;
export const CG_GLOBAL_PALETTE_OFFSET = 0x14;
export const CG_UNIT_OFFSET = 0x2024;
export const CG_SLOT_TABLE_OFFSET = 0x2044;
export const CG_FRAME_TABLE_POINTER_OFFSET = 0x4f24;

                          
            
            
                
                 
                 
                
                      
                     
                      
 

                           
               
               
                
                 
                   
               
                     
               
              
                
                 
                     
                    
 

                                  
                         
                                 
 

                                 
               
               
               
               
              
                
                 
                     
                     
                    
 

                  
                 
                    
               
                      
                                                          
                                              
 

function resolveCgPaletteOverride(
  options                             ,
)                                                 {
  if (!options || options.palette === undefined) {
    return null;
  }
  return normalizePaletteColors(options.palette)                                           ;
}

function cgBytesPerPixel(mode        )         {
  return mode === 0 || mode === 2 || mode === 3
    ? 1
    : mode === 1
      ? 4
      : mode === 4 || mode === 5
        ? 2
        : 0;
}

function isPlanarCgMode(mode        )          {
  return mode === 4 || mode === 5;
}

function cgTileKey(frame         , tileX        , tileY        , unit        )         {
  const sourceX = (frame.packed << 16) >> 16;
  const sourceY = frame.packed >> 16;
  const sourceImage = (frame.extra << 16) >> 16;
  return `${sourceImage}:${Math.floor(sourceX / unit) + tileX}:${Math.floor(sourceY / unit) + tileY}`;
}

function sanitizeCgName(name        )         {
  const trimmed = name.trim().replaceAll('\\', '/');
  const baseName = trimmed.slice(trimmed.lastIndexOf('/') + 1);
  let output = '';
  for (const character of baseName) {
    const code = character.codePointAt(0) ?? 0;
    if (character === '<' || character === '>' || character === ':' || character === '"' ||
        character === '|' || character === '?' || character === '*' || code < 32) {
      output += '_';
    } else {
      output += character;
    }
  }
  const cleaned = output.replace(/[ .]+$/u, '');
  return cleaned || 'unnamed';
}

export class CgReader {
           bytes            ;
           unit        ;
           frameTable        ;
           slots            ;
           globalPalette                                         ;

  constructor(input           ) {
    const bytes = toUint8Array(input);
    if (bytes.length < CG_MINIMUM_SIZE || !bytesEqual(bytes, 0, 'BMP Cutter3')) {
      throw new Error('invalid BMP Cutter3 file');
    }
    this.bytes = bytes;
    this.unit = readU32LE(bytes, CG_UNIT_OFFSET) || 16;
    this.frameTable = readU32LE(bytes, CG_FRAME_TABLE_POINTER_OFFSET);
    const slots = new Int32Array(CG_SLOT_COUNT);
    for (let index = 0; index < CG_SLOT_COUNT; index += 1) {
      slots[index] = readI32LE(bytes, CG_SLOT_TABLE_OFFSET + index * 4);
    }
    this.slots = slots;
    this.globalPalette = [];
    for (let index = 0; index < 256; index += 1) {
      const offset = CG_GLOBAL_PALETTE_OFFSET + index * 4;
      this.globalPalette.push([
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3],
      ]);
    }
  }

  readLayouts()                   {
    const layouts                   = [];
    const bytes = this.bytes;
    const unit = this.unit;
    for (let slot = 0; slot < this.slots.length; slot += 1) {
      const recordOffset = this.slots[slot];
      if (recordOffset < 0 || recordOffset + CG_RECORD_SIZE > bytes.length) {
        continue;
      }
      const mode = readU32LE(bytes, recordOffset + 0x20);
      if (mode === 0xffffffff || mode > 5) {
        continue;
      }
      const frameIndex = readU32LE(bytes, recordOffset + 0x40);
      const frameCount = bytes[recordOffset + 0x44] | (bytes[recordOffset + 0x45] << 8);
      const rawName = decodeCStringAscii(bytes, recordOffset, recordOffset + 32);
      let name = rawName.toLowerCase().endsWith('.bmp') ? rawName.slice(0, -4) : rawName;
      name = sanitizeCgName(name || `slot_${String(slot).padStart(4, '0')}`);

      const frames            = [];
      for (let frameNumber = 0; frameNumber < frameCount; frameNumber += 1) {
        const frameOffset = this.frameTable + (frameIndex + frameNumber) * CG_FRAME_SIZE;
        if (frameOffset < 0 || frameOffset + CG_FRAME_SIZE > bytes.length) {
          break;
        }
        const x = readI32LE(bytes, frameOffset);
        const y = readI32LE(bytes, frameOffset + 4);
        const widthValue = readI32LE(bytes, frameOffset + 8);
        const heightValue = readI32LE(bytes, frameOffset + 12);
        const packed = readI32LE(bytes, frameOffset + 16);
        const extra = readI32LE(bytes, frameOffset + 20);
        const noPixelFlag = (extra >> 16) & 0xff;
        let pixelWidth = 0;
        let pixelHeight = 0;
        if (heightValue >= widthValue) {
          const scale = Math.floor(heightValue / unit);
          if (scale >= 1) {
            pixelWidth = unit;
            pixelHeight = scale * unit;
          }
        } else {
          const scale = -Math.floor(widthValue / unit);
          if (scale < 0) {
            pixelWidth = -scale * unit;
            pixelHeight = unit;
          }
        }
        frames.push({
          x,
          y,
          width: widthValue,
          height: heightValue,
          packed,
          extra,
          noPixelFlag,
          pixelWidth,
          pixelHeight,
        });
      }

      let left = readI32LE(bytes, recordOffset + 0x30);
      let top = readI32LE(bytes, recordOffset + 0x34);
      const right = readI32LE(bytes, recordOffset + 0x38);
      const bottom = readI32LE(bytes, recordOffset + 0x3c);
      let width = right - left + 1;
      let height = bottom - top + 1;
      if (width <= 0 || height <= 0 || width > 4096 || height > 4096) {
        if (frames.length === 0) {
          continue;
        }
        const xs = frames.map((frame) => frame.x);
        const ys = frames.map((frame) => frame.y);
        const x2s = frames.map((frame) => frame.x + frame.pixelWidth);
        const y2s = frames.map((frame) => frame.y + frame.pixelHeight);
        left = Math.min(...xs);
        top = Math.min(...ys);
        width = Math.max(...x2s) - left;
        height = Math.max(...y2s) - top;
      }
      if (width <= 0 || height <= 0) {
        continue;
      }
      layouts.push({
        slot,
        name,
        mode,
        left,
        top,
        width,
        height,
        frameIndex,
        frameCount,
        frames,
      });
    }

    const usedNames = new Map                ();
    for (const layout of layouts) {
      const key = layout.name.toLowerCase();
      if (usedNames.has(key)) {
        layout.name = `${layout.name}__s${String(layout.slot).padStart(4, '0')}`;
      }
      usedNames.set(key, layout.slot);
    }
    return layouts;
  }

  *iterSprites(options                  = {})                      {
    const bytes = this.bytes;
    const layouts = this.readLayouts();
    const tiles = new Map                ();
    const paletteOverride = resolveCgPaletteOverride(options);
    const overrideLocalPalettes = options.paletteMode === 'all' && paletteOverride !== null;
    for (const layout of layouts) {
      const bytesPerPixel = cgBytesPerPixel(layout.mode);
      if (bytesPerPixel === 0) {
        continue;
      }
      const planar = isPlanarCgMode(layout.mode);
      let dataOffset = this.slots[layout.slot] + CG_RECORD_SIZE;
      let tilePalette                                                 =
        layout.mode === 1 || layout.mode === 3
          ? null
          : ((layout.mode === 0 || layout.mode === 5) && paletteOverride !== null)
            ? paletteOverride
            : this.globalPalette;
      let tileSolidColor                                  = null;
      if (layout.mode === 2 || layout.mode === 4) {
        if (dataOffset + 1024 > bytes.length) {
          throw new RangeError(`truncated CG palette in slot ${layout.slot}`);
        }
        tilePalette = [];
        for (let index = 0; index < 256; index += 1) {
          const offset = dataOffset + index * 4;
          tilePalette.push([bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]]);
        }
        if (overrideLocalPalettes) {
          tilePalette = paletteOverride;
        }
        dataOffset += 1024;
      } else if (layout.mode === 3) {
        if (dataOffset + 4 > bytes.length) {
          throw new RangeError(`truncated CG color in slot ${layout.slot}`);
        }
        tileSolidColor = [bytes[dataOffset], bytes[dataOffset + 1], bytes[dataOffset + 2]];
        dataOffset += 4;
      }
      for (const frame of layout.frames) {
        if (frame.noPixelFlag !== 0) {
          continue;
        }
        const size = frame.pixelWidth * frame.pixelHeight * bytesPerPixel;
        if (dataOffset + size > bytes.length) {
          throw new RangeError(`truncated CG pixel data in slot ${layout.slot}`);
        }
        const pixelCount = frame.pixelWidth * frame.pixelHeight;
        for (let tileY = 0; tileY < frame.pixelHeight / this.unit; tileY += 1) {
          for (let tileX = 0; tileX < frame.pixelWidth / this.unit; tileX += 1) {
            const pixelOffset = tileY * this.unit * frame.pixelWidth + tileX * this.unit;
            tiles.set(cgTileKey(frame, tileX, tileY, this.unit), {
              offset: planar
                ? dataOffset + pixelOffset
                : dataOffset + pixelOffset * bytesPerPixel,
              alphaOffset: planar ? dataOffset + pixelCount + pixelOffset : -1,
              rowStride: planar ? frame.pixelWidth : frame.pixelWidth * bytesPerPixel,
              mode: layout.mode,
              palette: tilePalette,
              solidColor: tileSolidColor,
            });
          }
        }
        dataOffset += size;
      }
    }
    for (const layout of layouts) {
      const { slot, name, mode, left, top, width, height, frames } = layout;
      const rgba = new Uint8Array(width * height * 4);
      let dataOffset = this.slots[slot] + CG_RECORD_SIZE;
      let palette                                          =
        (mode === 0 || mode === 5) && paletteOverride !== null
          ? paletteOverride
          : this.globalPalette;
      let solidColor                           = [0, 0, 0];

      if (mode === 2 || mode === 4) {
        if (dataOffset + 1024 > bytes.length) {
          throw new RangeError(`truncated CG palette in slot ${slot}`);
        }
        palette = [];
        for (let index = 0; index < 256; index += 1) {
          const offset = dataOffset + index * 4;
          palette.push([bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]]);
        }
        if (overrideLocalPalettes) {
          palette = paletteOverride;
        }
        dataOffset += 1024;
      } else if (mode === 3) {
        if (dataOffset + 4 > bytes.length) {
          throw new RangeError(`truncated CG color in slot ${slot}`);
        }
        solidColor = [bytes[dataOffset], bytes[dataOffset + 1], bytes[dataOffset + 2]];
        dataOffset += 4;
      }

      const bytesPerPixel = cgBytesPerPixel(mode);
      if (bytesPerPixel === 0) {
        continue;
      }
      const planar = isPlanarCgMode(mode);

      for (const frame of frames) {
        const pixelCount = frame.pixelWidth * frame.pixelHeight;
        const size = pixelCount * bytesPerPixel;
        const baseX = frame.x - left;
        const baseY = frame.y - top;
        if (frame.noPixelFlag !== 0) {
          for (let tileY = 0; tileY < frame.pixelHeight / this.unit; tileY += 1) {
            for (let tileX = 0; tileX < frame.pixelWidth / this.unit; tileX += 1) {
              const tile = tiles.get(cgTileKey(frame, tileX, tileY, this.unit));
              if (!tile || tile.mode !== mode) {
                throw new Error(`missing compatible CG tile in slot ${slot}`);
              }
              for (let row = 0; row < this.unit; row += 1) {
                for (let column = 0; column < this.unit; column += 1) {
                  const destinationX = baseX + tileX * this.unit + column;
                  const destinationY = baseY + tileY * this.unit + row;
                  if (destinationX < 0 || destinationX >= width ||
                      destinationY < 0 || destinationY >= height) {
                    continue;
                  }
                  const destination = (destinationY * width + destinationX) * 4;
                  const sourceOffset = tile.offset + row * tile.rowStride;
                  if (mode === 0 || mode === 2) {
                    const colorIndex = bytes[sourceOffset + column];
                    if (colorIndex === 0) {
                      continue;
                    }
                    const color = tile.palette [colorIndex];
                    rgba[destination] = color[0];
                    rgba[destination + 1] = color[1];
                    rgba[destination + 2] = color[2];
                    rgba[destination + 3] = 255;
                  } else if (mode === 1) {
                    const source = sourceOffset + column * 4;
                    rgba[destination] = bytes[source + 2];
                    rgba[destination + 1] = bytes[source + 1];
                    rgba[destination + 2] = bytes[source];
                    rgba[destination + 3] = bytes[source + 3];
                  } else if (mode === 3) {
                    const color = tile.solidColor ;
                    rgba[destination] = color[0];
                    rgba[destination + 1] = color[1];
                    rgba[destination + 2] = color[2];
                    rgba[destination + 3] = bytes[sourceOffset + column];
                  } else {
                    const colorIndex = bytes[sourceOffset + column];
                    const alpha = bytes[tile.alphaOffset + row * tile.rowStride + column];
                    const color = tile.palette [colorIndex];
                    rgba[destination] = color[0];
                    rgba[destination + 1] = color[1];
                    rgba[destination + 2] = color[2];
                    rgba[destination + 3] = alpha;
                  }
                }
              }
            }
          }
          continue;
        }
        if (dataOffset + size > bytes.length) {
          throw new RangeError(`truncated CG pixel data in slot ${slot}`);
        }
        const raw = bytes.subarray(dataOffset, dataOffset + size);
        dataOffset += size;
        const rowBytes = planar ? frame.pixelWidth : frame.pixelWidth * bytesPerPixel;
        for (let pixelY = 0; pixelY < frame.pixelHeight; pixelY += 1) {
          const destinationY = baseY + pixelY;
          if (destinationY < 0 || destinationY >= height) {
            continue;
          }
          const rowOffset = pixelY * rowBytes;
          for (let pixelX = 0; pixelX < frame.pixelWidth; pixelX += 1) {
            const destinationX = baseX + pixelX;
            if (destinationX < 0 || destinationX >= width) {
              continue;
            }
            const destination = (destinationY * width + destinationX) * 4;
            if (mode === 0 || mode === 2) {
              const colorIndex = raw[rowOffset + pixelX];
              if (colorIndex === 0) {
                continue;
              }
              const color = palette[colorIndex];
              rgba[destination] = color[0];
              rgba[destination + 1] = color[1];
              rgba[destination + 2] = color[2];
              rgba[destination + 3] = 255;
            } else if (mode === 1) {
              const source = rowOffset + pixelX * 4;
              rgba[destination] = raw[source + 2];
              rgba[destination + 1] = raw[source + 1];
              rgba[destination + 2] = raw[source];
              rgba[destination + 3] = raw[source + 3];
            } else if (mode === 3) {
              rgba[destination] = solidColor[0];
              rgba[destination + 1] = solidColor[1];
              rgba[destination + 2] = solidColor[2];
              rgba[destination + 3] = raw[rowOffset + pixelX];
            } else {
              const pixelIndex = rowOffset + pixelX;
              const color = palette[raw[pixelIndex]];
              rgba[destination] = color[0];
              rgba[destination + 1] = color[1];
              rgba[destination + 2] = color[2];
              rgba[destination + 3] = raw[pixelCount + pixelIndex];
            }
          }
        }
      }
      yield {
        slot,
        name,
        width,
        height,
        rgba,
        mode,
        frameCount: layout.frameCount,
        left,
        top,
        right: left + width - 1,
        bottom: top + height - 1,
        frameIndex: layout.frameIndex,
        frames: frames.map((frame) => ({ ...frame })),
      };
    }
  }
}

export function decodeCg(input           , options                  = {})             {
  return Array.from(new CgReader(input).iterSprites(options));
}
