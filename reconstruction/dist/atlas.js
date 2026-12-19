                            
                
                 
                   
 

                                                    
             
                  
                  
                   
 

                             
             
            
            
                
                 
                 
                 
                  
 

                                              
                        
                                
                    
                     
                  
 

                               
                    
                   
                       
 

                                   
                    
            
            
                  
                  
                  
                  
                 
 

function requirePositiveInteger(value        , label        )         {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive integer, received ${value}`);
  }
  return value;
}

export function validateRgbaImage(image           , label = 'image')       {
  requirePositiveInteger(image.width, `${label} width`);
  requirePositiveInteger(image.height, `${label} height`);
  const expected = image.width * image.height * 4;
  if (!Number.isSafeInteger(expected) || image.rgba.length !== expected) {
    throw new RangeError(
      `${label} RGBA length ${image.rgba.length} does not match ${image.width}x${image.height}`,
    );
  }
}

function nextPowerOfTwo(value        )         {
  if (value <= 1) {
    return 1;
  }
  let result = 1;
  while (result < value) {
    result *= 2;
  }
  return result;
}

function copyRgbaRect(
  source           ,
  destination            ,
  destinationWidth        ,
  destinationX        ,
  destinationY        ,
)       {
  const rowBytes = source.width * 4;
  for (let row = 0; row < source.height; row += 1) {
    const sourceStart = row * rowBytes;
    const destinationStart = ((destinationY + row) * destinationWidth + destinationX) * 4;
    destination.set(source.rgba.subarray(sourceStart, sourceStart + rowBytes), destinationStart);
  }
}

export function packAtlas(
  items                            ,
  options               = {},
)            {
  const padding = options.padding ?? 1;
  if (!Number.isSafeInteger(padding) || padding < 0) {
    throw new RangeError(`atlas padding must be a non-negative integer, received ${padding}`);
  }
  let maxWidth = options.maxWidth ?? 2048;
  if (!Number.isSafeInteger(maxWidth) || maxWidth <= 0) {
    throw new RangeError(`atlas maxWidth must be a positive integer, received ${maxWidth}`);
  }
  const powerOfTwo = options.powerOfTwo !== false;
  const seenIds = new Set        ();
  for (const item of items) {
    if (typeof item.id !== 'string' || item.id.length === 0) {
      throw new Error('atlas item id must be a non-empty string');
    }
    if (seenIds.has(item.id)) {
      throw new Error(`duplicate atlas item id: ${item.id}`);
    }
    seenIds.add(item.id);
    validateRgbaImage(item, `atlas item ${item.id}`);
    maxWidth = Math.max(maxWidth, item.width + padding * 2);
  }

  const ordered = [...items].sort((left, right) => {
    if (right.height !== left.height) {
      return right.height - left.height;
    }
    if (right.width !== left.width) {
      return right.width - left.width;
    }
    return left.id.localeCompare(right.id);
  });
  const placements = new Map                    ();
  let cursorX = padding;
  let cursorY = padding;
  let rowHeight = 0;
  let usedWidth = padding;
  let usedHeight = padding;
  for (const item of ordered) {
    if (cursorX > padding && cursorX + item.width + padding > maxWidth) {
      cursorX = padding;
      cursorY += rowHeight + padding;
      rowHeight = 0;
    }
    const entry             = {
      id: item.id,
      x: cursorX,
      y: cursorY,
      width: item.width,
      height: item.height,
      pivotX: item.pivotX ?? 0,
      pivotY: item.pivotY ?? 0,
      source: item.source ?? null,
    };
    placements.set(item.id, entry);
    cursorX += item.width + padding;
    rowHeight = Math.max(rowHeight, item.height);
    usedWidth = Math.max(usedWidth, entry.x + entry.width + padding);
    usedHeight = Math.max(usedHeight, entry.y + entry.height + padding);
  }
  const width = powerOfTwo ? nextPowerOfTwo(usedWidth) : usedWidth;
  const height = powerOfTwo ? nextPowerOfTwo(usedHeight) : usedHeight;
  const rgba = new Uint8Array(width * height * 4);
  for (const item of items) {
    const entry = placements.get(item.id) ;
    copyRgbaRect(item, rgba, width, entry.x, entry.y);
  }
  const entries = items.map((item) => placements.get(item.id) );
  return {
    width,
    height,
    rgba,
    entries,
    byId: new Map(entries.map((entry) => [entry.id, entry])),
    usedWidth,
    usedHeight,
    padding,
  };
}

export function cropRgba(
  image           ,
  x        ,
  y        ,
  width        ,
  height        ,
)            {
  validateRgbaImage(image);
  if (
    !Number.isSafeInteger(x) || !Number.isSafeInteger(y) ||
    !Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
    width <= 0 || height <= 0 || x < 0 || y < 0 ||
    x + width > image.width || y + height > image.height
  ) {
    throw new RangeError(
      `crop 0x${x.toString(16)}+0x${width.toString(16)} at 0x${y.toString(16)}+0x${height.toString(16)} outside ${image.width}x${image.height}`,
    );
  }
  const rgba = new Uint8Array(width * height * 4);
  const rowBytes = width * 4;
  for (let row = 0; row < height; row += 1) {
    const sourceStart = ((y + row) * image.width + x) * 4;
    rgba.set(image.rgba.subarray(sourceStart, sourceStart + rowBytes), row * rowBytes);
  }
  return { width, height, rgba };
}

export function flipRgba(image           , horizontal = true, vertical = false)            {
  validateRgbaImage(image);
  const output = new Uint8Array(image.rgba.length);
  for (let y = 0; y < image.height; y += 1) {
    const destinationY = vertical ? image.height - 1 - y : y;
    for (let x = 0; x < image.width; x += 1) {
      const destinationX = horizontal ? image.width - 1 - x : x;
      const source = (y * image.width + x) * 4;
      const destination = (destinationY * image.width + destinationX) * 4;
      output[destination] = image.rgba[source];
      output[destination + 1] = image.rgba[source + 1];
      output[destination + 2] = image.rgba[source + 2];
      output[destination + 3] = image.rgba[source + 3];
    }
  }
  return { width: image.width, height: image.height, rgba: output };
}

export function drawAtlasCmd(
  page           ,
  command                  ,
)            {
  validateRgbaImage(page, 'atlas page');
  const entry = page.byId.get(command.entry.id) ?? command.entry;
  const flipX = command.flipX === true;
  const flipY = command.flipY === true;
  const scaleX = command.scaleX ?? 1;
  const scaleY = command.scaleY ?? 1;
  const outputWidth = Math.max(1, Math.ceil(entry.width * scaleX));
  const outputHeight = Math.max(1, Math.ceil(entry.height * scaleY));
  const output = new Uint8Array(outputWidth * outputHeight * 4);
  const alphaScale = Math.max(0, Math.min(1, command.alpha ?? 1));
  for (let y = 0; y < outputHeight; y += 1) {
    const sourceY = Math.min(entry.height - 1, Math.floor(y / Math.abs(scaleY)));
    const localY = flipY ? entry.height - 1 - sourceY : sourceY;
    for (let x = 0; x < outputWidth; x += 1) {
      const sourceX = Math.min(entry.width - 1, Math.floor(x / Math.abs(scaleX)));
      const localX = flipX ? entry.width - 1 - sourceX : sourceX;
      const source = ((entry.y + localY) * page.width + entry.x + localX) * 4;
      const destination = (y * outputWidth + x) * 4;
      output[destination] = page.rgba[source];
      output[destination + 1] = page.rgba[source + 1];
      output[destination + 2] = page.rgba[source + 2];
      output[destination + 3] = Math.round(page.rgba[source + 3] * alphaScale);
    }
  }
  return { width: outputWidth, height: outputHeight, rgba: output };
}
