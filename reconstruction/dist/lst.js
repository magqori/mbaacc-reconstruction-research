import { readU32LE, toUint8Array,                } from './binary.js';
import { decodeCStringCp932 } from './encoding.js';

                          
                        
                
                  
 

export function parseLst(input           )          {
  const bytes = toUint8Array(input);
  if (bytes.length < 4) {
    throw new RangeError('truncated lst');
  }
  const declaredCount = readU32LE(bytes, 0);
  const available = Math.max(0, Math.floor((bytes.length - 4) / 32));
  const count = Math.min(declaredCount, available);
  const names           = [];
  for (let index = 0; index < count; index += 1) {
    const offset = 4 + index * 32;
    names.push(decodeCStringCp932(bytes, offset, offset + 32));
  }
  return { declaredCount, count, names };
}
