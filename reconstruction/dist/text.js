import { decodeCStringAscii, decodeCp932, decodeCp932Strict } from './encoding.js';
import { toUint8Array,                } from './binary.js';

                                    
                 
                
 

export function isTextBlob(input           )          {
  const bytes = toUint8Array(input);
  if (bytes.length === 0) {
    return false;
  }
  const prefixLength = Math.min(bytes.length, 4096);
  for (let index = 0; index < prefixLength; index += 1) {
    if (bytes[index] === 0) {
      return false;
    }
  }
  let text        ;
  try {
    text = decodeCp932Strict(bytes);
  } catch {
    return false;
  }
  if (!text) {
    return true;
  }
  let printable = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    const character = text[index];
    if (character === '\r' || character === '\n' || character === '\t') {
      printable += 1;
    } else if (code >= 0x20 && code !== 0x7f && !(code >= 0x80 && code <= 0x9f)) {
      if (character.trim().length > 0 || character === ' ') {
        printable += 1;
      }
    }
  }
  return printable / text.length > 0.88;
}

export function findAsciiStrings(input           , minimumLength = 4)                      {
  const bytes = toUint8Array(input);
  const results                      = [];
  let runStart = -1;
  for (let index = 0; index <= bytes.length; index += 1) {
    const value = index < bytes.length ? bytes[index] : 0;
    const printable = value >= 0x20 && value <= 0x7e;
    if (printable) {
      if (runStart < 0) {
        runStart = index;
      }
    } else if (runStart >= 0) {
      const length = index - runStart;
      if (length >= minimumLength) {
        results.push({
          offset: runStart,
          value: decodeCStringAscii(bytes, runStart, index),
        });
      }
      runStart = -1;
    }
  }
  return results;
}

export function decodeTextFile(input           )         {
  return decodeCp932(toUint8Array(input));
}
