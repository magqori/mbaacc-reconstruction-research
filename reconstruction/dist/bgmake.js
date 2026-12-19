import { BinaryReader, bytesEqual, toUint8Array,                } from './binary.js';
import { CgReader,               } from './bmp-cutter3.js';
import { findAsciiStrings } from './text.js';

export const BGMAKE_MAGIC = 'bgmake\0\0';

                                
               
                          
                        
                   
                 
                        
                 
                    
 

export function isBgmake(input           )          {
  const bytes = toUint8Array(input);
  return bytes.length >= 0x24 && bytesEqual(bytes, 0, BGMAKE_MAGIC);
}

export function parseBgmake(input           )                {
  const bytes = toUint8Array(input);
  if (bytes.length < 0x24 || !bytesEqual(bytes, 0, BGMAKE_MAGIC)) {
    throw new Error('invalid bgmake file');
  }
  const reader = new BinaryReader(bytes, 0x14);
  const secondaryOffset = reader.u32();
  const secondarySize = reader.u32();
  const cgOffset = reader.u32();
  const cgSize = reader.u32();

  let secondary = new Uint8Array(0);
  if (secondarySize > 0) {
    if (secondaryOffset < 0x24) {
      throw new RangeError('bgmake secondary section overlaps header');
    }
    if (secondaryOffset + secondarySize > bytes.length) {
      throw new RangeError('bgmake secondary section exceeds file size');
    }
    secondary = bytes.subarray(secondaryOffset, secondaryOffset + secondarySize);
  }
  let cg = new Uint8Array(0);
  if (cgSize > 0) {
    if (cgOffset < 0x24) {
      throw new RangeError('bgmake CG section overlaps header');
    }
    if (cgOffset + cgSize > bytes.length) {
      throw new RangeError('bgmake CG section exceeds file size');
    }
    cg = bytes.subarray(cgOffset, cgOffset + cgSize);
  }
  const strings = findAsciiStrings(secondary, 4).slice(0, 500).map((record) => record.value);
  return {
    size: bytes.length,
    secondaryOffset,
    secondarySize,
    cgOffset,
    cgSize,
    secondary,
    cg,
    strings,
  };
}

export function decodeBgmakeCg(input           )             {
  const archive = parseBgmake(input);
  if (archive.cg.length === 0) {
    return [];
  }
  return Array.from(new CgReader(archive.cg).iterSprites());
}
