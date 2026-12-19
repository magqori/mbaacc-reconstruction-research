import { readU32LE, toUint8Array,                } from './binary.js';
                                             

                          
                
                 
                
                        
                   
 

                                                                     
                                                                                                                                   

                                      
                          
                               
 

export function decodePal(input           )               {
  const parsed = parsePal(input);
  return { width: parsed.width, height: parsed.height, rgba: parsed.rgba };
}

export function parsePal(input           )          {
  const bytes = toUint8Array(input);
  if (bytes.length < 4) {
    throw new RangeError('truncated pal');
  }
  const declaredCount = readU32LE(bytes, 0);
  let count = declaredCount;
  if (count <= 0 || count > 256 || 4 + count * 1024 > bytes.length) {
    count = Math.min(254, Math.max(0, Math.floor((bytes.length - 4) / 1024)));
  }
  if (count === 0) {
    throw new Error('invalid pal');
  }
  const rgba = new Uint8Array(count * 256 * 4);
  for (let row = 0; row < count; row += 1) {
    const base = 4 + row * 1024;
    for (let column = 0; column < 256; column += 1) {
      const source = base + column * 4;
      const destination = (row * 256 + column) * 4;
      rgba[destination] = bytes[source];
      rgba[destination + 1] = bytes[source + 1];
      rgba[destination + 2] = bytes[source + 2];
      rgba[destination + 3] = 255;
    }
  }
  return {
    width: 256,
    height: count,
    count,
    declaredCount,
    rgba,
  };
}

export function getPaletteRowBytes(pal         , rowIndex        )             {
  if (!Number.isSafeInteger(rowIndex) || rowIndex < 0 || rowIndex >= pal.count) {
    throw new RangeError(`palette row out of range: ${rowIndex} (available 0-${pal.count - 1})`);
  }
  const start = rowIndex * 256 * 4;
  return pal.rgba.slice(start, start + 256 * 4);
}

export function getPaletteRowColors(pal         , rowIndex        )                 {
  const bytes = getPaletteRowBytes(pal, rowIndex);
  const colors                 = [];
  for (let index = 0; index < 256; index += 1) {
    const offset = index * 4;
    colors.push([bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]]);
  }
  return colors;
}

function clampColorChannel(value        )         {
  if (!Number.isFinite(value)) {
    throw new RangeError(`invalid palette color channel: ${value}`);
  }
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function normalizePaletteColors(input              , rowIndex = 0)                 {
  const colors                 = [];
  if (input instanceof Uint8Array) {
    let offset = 0;
    let available = 0;
    if (input.length >= 1024 && input.length % 1024 === 0) {
      available = input.length / 1024;
      if (!Number.isSafeInteger(rowIndex) || rowIndex < 0 || rowIndex >= available) {
        throw new RangeError(`packed palette row out of range: ${rowIndex} (available ${available})`);
      }
      offset = rowIndex * 1024;
      for (let index = 0; index < 256; index += 1) {
        const source = offset + index * 4;
        colors.push([input[source], input[source + 1], input[source + 2], input[source + 3]]);
      }
      return colors;
    }
    if (input.length === 0 || input.length % 4 !== 0) {
      throw new RangeError(`packed palette must contain RGBA bytes, received ${input.length}`);
    }
    const count = input.length / 4;
    if (count > 256) {
      throw new RangeError(`packed palette contains ${count} colors (maximum 256)`);
    }
    for (let index = 0; index < 256; index += 1) {
      if (index < count) {
        const source = index * 4;
        colors.push([input[source], input[source + 1], input[source + 2], input[source + 3]]);
      } else {
        colors.push([0, 0, 0, 0]);
      }
    }
    return colors;
  }
  if (!Array.isArray(input)) {
    throw new TypeError('palette input must be packed RGBA bytes or an array of colors');
  }
  if (input.length > 256) {
    throw new RangeError(`palette contains ${input.length} colors (maximum 256)`);
  }
  for (let index = 0; index < 256; index += 1) {
    const entry = input[index];
    if (entry === undefined) {
      colors.push([0, 0, 0, 0]);
      continue;
    }
    if (!Array.isArray(entry) || (entry.length !== 3 && entry.length !== 4)) {
      throw new RangeError(`palette color ${index} must contain three or four channels`);
    }
    colors.push([
      clampColorChannel(entry[0]),
      clampColorChannel(entry[1]),
      clampColorChannel(entry[2]),
      entry.length === 4 ? clampColorChannel(entry[3]) : 255,
    ]);
  }
  return colors;
}

function rgbKey(red        , green        , blue        )         {
  return (red << 16) | (green << 8) | blue;
}

export function remapRgbaByPalette(
  rgba            ,
  source              ,
  target              ,
  options                      = {},
)             {
  if (rgba.length % 4 !== 0) {
    throw new RangeError(`RGBA buffer length ${rgba.length} is not divisible by four`);
  }
  const sourceColors = normalizePaletteColors(source);
  const targetColors = normalizePaletteColors(target);
  const replacements = new Map                      ();
  for (let index = 0; index < 256; index += 1) {
    const from = sourceColors[index];
    if (from[3] === 0 && from[0] === 0 && from[1] === 0 && from[2] === 0) {
      continue;
    }
    const key = rgbKey(from[0], from[1], from[2]);
    if (!replacements.has(key)) {
      replacements.set(key, targetColors[index]);
    }
  }
  const output = rgba.slice();
  const preserveAlpha = options.preserveAlpha !== false;
  const unmatched = options.unmatched ?? 'keep';
  for (let offset = 0; offset < output.length; offset += 4) {
    const key = rgbKey(output[offset], output[offset + 1], output[offset + 2]);
    const replacement = replacements.get(key);
    if (replacement) {
      output[offset] = replacement[0];
      output[offset + 1] = replacement[1];
      output[offset + 2] = replacement[2];
      if (!preserveAlpha) {
        output[offset + 3] = replacement[3];
      }
    } else if (unmatched === 'black') {
      output[offset] = 0;
      output[offset + 1] = 0;
      output[offset + 2] = 0;
      if (!preserveAlpha) {
        output[offset + 3] = 0;
      }
    }
  }
  return output;
}
