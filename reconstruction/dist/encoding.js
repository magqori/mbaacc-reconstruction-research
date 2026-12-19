import { findNul } from './binary.js';

const shiftJisDecoder = new TextDecoder('shift_jis', { fatal: false });
const shiftJisStrictDecoder = new TextDecoder('shift_jis', { fatal: true });

const CP932_SINGLE_BYTE_OVERRIDES = new Map                ([
  [0x1a, '\u001a'],
  [0x1c, '\u001c'],
  [0x7f, '\u007f'],
  [0x80, '\u0080'],
  [0xa0, '\uf8f0'],
  [0xfd, '\uf8f1'],
  [0xfe, '\uf8f2'],
  [0xff, '\uf8f3'],
]);

function isCp932LeadByte(value        )          {
  return (value >= 0x81 && value <= 0x9f) || (value >= 0xe0 && value <= 0xfc);
}

function isCp932TrailByte(value        )          {
  return (value >= 0x40 && value <= 0x7e) || (value >= 0x80 && value <= 0xfc);
}

function decodeCp932Internal(bytes            , fatal         )         {
  if (bytes.length === 0) {
    return '';
  }
  const decoder = fatal ? shiftJisStrictDecoder : shiftJisDecoder;
  let output = '';
  let segmentStart = 0;
  let index = 0;
  const flushSegment = (end        )       => {
    if (end > segmentStart) {
      output += decoder.decode(bytes.subarray(segmentStart, end));
    }
    segmentStart = end;
  };
  while (index < bytes.length) {
    const value = bytes[index];
    if (isCp932LeadByte(value)) {
      const next = index + 1 < bytes.length ? bytes[index + 1] : -1;
      if (next >= 0 && isCp932TrailByte(next)) {
        index += 2;
        continue;
      }
      flushSegment(index);
      if (fatal) {
        throw new TypeError(`invalid CP932 lead byte 0x${value.toString(16)} at offset ${index}`);
      }
      output += '\ufffd';
      index += 1;
      segmentStart = index;
      continue;
    }
    const override = CP932_SINGLE_BYTE_OVERRIDES.get(value);
    if (override !== undefined) {
      flushSegment(index);
      output += override;
      index += 1;
      segmentStart = index;
      continue;
    }
    index += 1;
  }
  flushSegment(bytes.length);
  return output;
}

export function decodeCp932(bytes            )         {
  return decodeCp932Internal(bytes, false);
}

export function decodeCp932Strict(bytes            )         {
  return decodeCp932Internal(bytes, true);
}

export function decodeAscii(bytes            )         {
  let output = '';
  for (let index = 0; index < bytes.length; index += 1) {
    const value = bytes[index];
    output += value <= 0x7f ? String.fromCharCode(value) : '\ufffd';
  }
  return output;
}

export function decodeCStringCp932(bytes            , start = 0, end = bytes.length)         {
  if (!Number.isSafeInteger(start) || start < 0) {
    throw new RangeError(`invalid string start offset: ${start}`);
  }
  const stop = Math.min(end, bytes.length);
  if (start >= stop) {
    return '';
  }
  const nul = findNul(bytes, start, stop);
  const sliceEnd = nul < 0 ? stop : nul;
  if (sliceEnd <= start) {
    return '';
  }
  return decodeCp932(bytes.subarray(start, sliceEnd));
}

export function decodeCStringAscii(bytes            , start = 0, end = bytes.length)         {
  if (!Number.isSafeInteger(start) || start < 0) {
    throw new RangeError(`invalid string start offset: ${start}`);
  }
  const stop = Math.min(end, bytes.length);
  if (start >= stop) {
    return '';
  }
  const nul = findNul(bytes, start, stop);
  const sliceEnd = nul < 0 ? stop : nul;
  if (sliceEnd <= start) {
    return '';
  }
  return decodeAscii(bytes.subarray(start, sliceEnd));
}

export function encodeAscii(text        )             {
  const output = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code > 0x7f) {
      throw new RangeError(`non-ASCII character at index ${index}: U+${code.toString(16).padStart(4, '0')}`);
    }
    output[index] = code;
  }
  return output;
}
