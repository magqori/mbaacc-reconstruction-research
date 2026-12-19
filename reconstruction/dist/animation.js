import { resolveHa6Records,                              } from './ha6.js';
                                                                           
                                                        
                                                 
                                            

export const CG_CANVAS_ANCHOR_X = 128;
export const CG_CANVAS_ANCHOR_Y = 240;

                                   
                      
                     
                      
                        
                   
                       
 

                                
                     
                       
                     
                      
                      
                  
                  
                 
                 
                    
                    
                    
                    
                     
                    
                              
 

                               
             
               
                      
                    
                       
                    
                            
                       
                       
                        
                  
                          
                     
                          
 

                                        
                 
                             
                                  
                                      
                        
 

                                         
               
                 
                     
 

                                    
                          
               
                     
                              
                    
 

                                                    
                
               
                       
                       
                          
                       
 

                                      
                
               
                      
                  
                  
                      
                       
                
                 
                  
                  
                       
                
                        
                         
                   
                     
                       
 

                                     
             
                       
                   
                   
            
            
                 
                 
                        
                          
                
                    
                                                   
                                                            
                    
 

                                       
                
                       
               
                       
                               
 

                                
                 
                                   
                                                     
                                 
                                                   
                              
                                                
 

                                   
                                 
                                     
                                  
                                                                      
                      
                       
                 
                 
                 
                        
 

                                 
               
               
                
                 
                  
                  
                 
                 
                   
 

                                    
               
            
            
                
                 
                 
                 
                    
                
                 
 

                                          
                            
                                       
                             
 

                                    
                          
                     
                              
                                      
                                     
 

function findInstruction(
  instructions                              ,
  tag        ,
)                                {
  return instructions.find((instruction) => instruction.tag === tag);
}

function numberValue(instruction                               , key = 'value')                {
  if (!instruction) {
    return null;
  }
  const value = instruction.fields[key];
  return typeof value === 'number' ? value : null;
}

function numberArrayValue(instruction                               , key = 'values')           {
  if (!instruction) {
    return [];
  }
  const value = instruction.fields[key];
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((entry) => Number(entry));
}

function signed32(value        )         {
  const normalized = value >>> 0;
  return normalized > 0x7fffffff ? normalized - 0x100000000 : normalized;
}

function pushUnique(target          , value        )       {
  if (!target.includes(value)) {
    target.push(value);
  }
}

function extractEffectTrigger(instruction                   , blockIndex        )                   {
  const effectIndex = Number(instruction.fields.value ?? -1);
  const typeInstruction = findInstruction(instruction.children, 'EFTP');
  const numberInstruction = findInstruction(instruction.children, 'EFNO');
  const paramsInstruction = findInstruction(instruction.children, 'EFPR');
  return {
    effectIndex: Number.isFinite(effectIndex) ? effectIndex : -1,
    blockIndex,
    type: numberValue(typeInstruction),
    number: numberValue(numberInstruction),
    params: numberArrayValue(paramsInstruction),
    sourceOffset: instruction.offset,
  };
}

function extractFrameState(block                   , stateIndex        )                {
  const afBlock = block.children.find((child) => child.tag === 'AFST');
  let hasSprite = false;
  let spriteGroup = 0;
  let spriteIndex = -1;
  let offsetX = 0;
  let offsetY = 0;
  let scaleX = 1;
  let scaleY = 1;
  let rotationX = 0;
  let rotationY = 0;
  let rotationZ = 0;
  let direction = 0;
  let frameFlags = 0;
  const actions           = [];
  const effects                     = [];

  if (afBlock) {
    for (const instruction of afBlock.children) {
      if (instruction.tag === 'AFGP') {
        const values = numberArrayValue(instruction);
        if (values.length >= 2) {
          hasSprite = true;
          spriteGroup = values[0];
          spriteIndex = values[1];
        }
      } else if (instruction.tag === 'AFOF') {
        const values = numberArrayValue(instruction);
        if (values.length >= 2) {
          offsetX = signed32(values[0]);
          offsetY = signed32(values[1]);
        }
      } else if (instruction.tag === 'AFZM') {
        const x = numberValue(instruction, 'x');
        const y = numberValue(instruction, 'y');
        if (x !== null) {
          scaleX = x;
        }
        if (y !== null) {
          scaleY = y;
        }
      } else if (instruction.tag === 'AFAX') {
        rotationX = numberValue(instruction) ?? rotationX;
      } else if (instruction.tag === 'AFAY') {
        rotationY = numberValue(instruction) ?? rotationY;
      } else if (instruction.tag === 'AFAZ') {
        rotationZ = numberValue(instruction) ?? rotationZ;
      } else if (/^AFD[1-9]$/.test(instruction.tag)) {
        direction = Number(instruction.tag.slice(3));
        actions.push(instruction.tag);
      } else if (instruction.tag === 'AFF1') {
        frameFlags |= 1;
        actions.push(instruction.tag);
      } else if (instruction.tag === 'AFF2') {
        frameFlags |= 2;
        actions.push(instruction.tag);
      } else if (instruction.tag !== 'AFED') {
        actions.push(instruction.tag);
      }
    }
  }

  let effectBlock = 0;
  for (const child of block.children) {
    if (child.tag === 'EFST') {
      effects.push(extractEffectTrigger(child, effectBlock));
      effectBlock += 1;
    }
  }

  return {
    stateIndex,
    sourceOffset: block.offset,
    hasSprite,
    spriteGroup,
    spriteIndex,
    offsetX,
    offsetY,
    scaleX,
    scaleY,
    rotationX,
    rotationY,
    rotationZ,
    direction,
    frameFlags,
    actions,
    effects,
  };
}

function extractHa6Animation(record           )               {
  const nameInstruction = findInstruction(record.instructions, 'PTT2');
  const rawName = nameInstruction?.fields.name;
  const name = typeof rawName === 'string' && rawName.length > 0 ? rawName : `PSTR:${record.id}`;
  const pds2 = findInstruction(record.instructions, 'PDS2') ?? findInstruction(record.instructions, 'PDST');
  const words = numberArrayValue(pds2, 'words');
  const frames                  = [];
  for (const instruction of record.instructions) {
    if (instruction.tag !== 'PDS2' && instruction.tag !== 'PDST') {
      continue;
    }
    for (const stateBlock of instruction.children) {
      frames.push(extractFrameState(stateBlock, frames.length));
    }
  }
  const effectIndices           = [];
  for (const frame of frames) {
    for (const effect of frame.effects) {
      pushUnique(effectIndices, effect.effectIndex);
    }
  }
  return {
    id: record.id,
    name,
    recordIndex: record.index,
    nonempty: record.nonempty,
    sourceOffset: record.offset,
    endOffset: record.endOffset,
    nameOffset: nameInstruction ? nameInstruction.operandOffset : null,
    flags: numberValue(findInstruction(record.instructions, 'PFLG')),
    level: numberValue(findInstruction(record.instructions, 'PLVL')),
    status: numberValue(findInstruction(record.instructions, 'PSTS')),
    words,
    frames,
    frameCount: frames.length,
    effectIndices,
  };
}

export function extractHa6Animations(file         )                        {
  const resolution = resolveHa6Records(file);
  const animations = resolution.records
    .map((record) => extractHa6Animation(record))
    .sort((left, right) => left.id - right.id);
  const byId = new Map                      ();
  const byName = new Map                        ();
  for (const animation of animations) {
    byId.set(animation.id, animation);
    const list = byName.get(animation.name);
    if (list) {
      list.push(animation);
    } else {
      byName.set(animation.name, [animation]);
    }
  }
  return {
    header: file.header,
    animations,
    byId,
    byName,
    nonemptyCount: file.nonemptyCount,
  };
}

export function findHa6Animation(
  animations                       ,
  reference                 ,
)               {
  if (typeof reference === 'number') {
    const animation = animations.byId.get(reference);
    if (!animation) {
      throw new RangeError(`HA6 animation id ${reference} was not found`);
    }
    return animation;
  }
  const trimmed = reference.trim();
  if (/^\d+$/.test(trimmed)) {
    const numeric = animations.byId.get(Number(trimmed));
    if (numeric) {
      return numeric;
    }
  }
  const exact = animations.byName.get(reference);
  if (exact && exact.length > 0) {
    return exact[0];
  }
  const lowered = reference.toLowerCase();
  const caseInsensitive = animations.animations.find((animation) => animation.name.toLowerCase() === lowered);
  if (caseInsensitive) {
    return caseInsensitive;
  }
  throw new RangeError(`HA6 animation "${reference}" was not found`);
}

export function normalizeFrameIndex(frameCount        , tick        , loop = true)         {
  if (!Number.isSafeInteger(frameCount) || frameCount < 0) {
    throw new RangeError(`invalid frame count: ${frameCount}`);
  }
  if (!Number.isFinite(tick) || tick < 0) {
    throw new RangeError(`invalid animation tick: ${tick}`);
  }
  if (frameCount === 0) {
    return 0;
  }
  const wholeTick = Math.floor(tick);
  return loop ? wholeTick % frameCount : Math.min(wholeTick, frameCount - 1);
}

export function frameAtTick(
  animation              ,
  tick        ,
  loop = true,
)                       {
  if (animation.frames.length === 0) {
    return null;
  }
  return animation.frames[normalizeFrameIndex(animation.frames.length, tick, loop)];
}

export class CharacterAnimationPlayer {
  animation              ;
  fps        ;
  loop         ;
  tick        ;

  constructor(animation              , options                         = {}) {
    const fps = options.fps ?? 60;
    if (!Number.isFinite(fps) || fps <= 0) {
      throw new RangeError(`animation fps must be positive, received ${fps}`);
    }
    this.animation = animation;
    this.fps = fps;
    this.loop = options.loop !== false;
    this.tick = 0;
    if (options.startTick !== undefined) {
      this.seekTick(options.startTick);
    }
  }

  get frameCount()         {
    return this.animation.frames.length;
  }

  get frameIndex()         {
    return normalizeFrameIndex(this.frameCount, this.tick, this.loop);
  }

  get finished()          {
    return !this.loop && this.frameCount > 0 && this.tick >= this.frameCount;
  }

  reset(tick = 0)                    {
    this.tick = 0;
    return this.seekTick(tick);
  }

  setAnimation(animation              )                    {
    this.animation = animation;
    this.tick = 0;
    return this.snapshot();
  }

  seekTick(tick        )                    {
    if (!Number.isFinite(tick) || tick < 0) {
      throw new RangeError(`invalid animation tick: ${tick}`);
    }
    if (this.loop && this.frameCount > 0) {
      this.tick = Math.floor(tick) % this.frameCount;
    } else {
      this.tick = Math.min(Math.floor(tick), Math.max(0, this.frameCount));
    }
    return this.snapshot();
  }

  seekFrame(frameIndex        , loop = this.loop)                    {
    if (!Number.isSafeInteger(frameIndex) || frameIndex < 0) {
      throw new RangeError(`invalid frame index: ${frameIndex}`);
    }
    const bounded = this.frameCount === 0 ? 0 : (loop ? frameIndex % this.frameCount : Math.min(frameIndex, this.frameCount - 1));
    return this.seekTick(bounded);
  }

  advance(ticks = 1)                    {
    if (!Number.isFinite(ticks) || ticks < 0) {
      throw new RangeError(`invalid advance ticks: ${ticks}`);
    }
    this.tick += Math.floor(ticks);
    if (this.loop && this.frameCount > 0) {
      this.tick %= this.frameCount;
    } else if (this.frameCount > 0) {
      this.tick = Math.min(this.tick, this.frameCount);
    }
    return this.snapshot();
  }

  snapshot()                    {
    const frameIndex = this.frameIndex;
    return {
      animation: this.animation,
      tick: this.tick,
      frameIndex,
      frame: this.animation.frames[frameIndex] ?? null,
      finished: this.finished,
    };
  }
}

function decodeD3dColor(value        )                                            {
  const red = (value >>> 16) & 0xff;
  const green = (value >>> 8) & 0xff;
  const blue = value & 0xff;
  const alphaByte = (value >>> 24) & 0xff;
  return [red, green, blue, alphaByte === 0 ? 255 : alphaByte];
}

export function decodePatGraphic(graphic            )                  {
  if (!graphic.width || !graphic.height || !graphic.bitsPerPixel || !graphic.pixelData) {
    throw new Error(`PAT graphic ${graphic.index} (${graphic.name}) has no decoded texture`);
  }
  const width = graphic.width;
  const height = graphic.height;
  const pixelCount = width * height;
  const rgba = new Uint8Array(pixelCount * 4);
  const bytesPerPixel = graphic.bitsPerPixel >>> 3;
  const source = graphic.pixelData;
  if (bytesPerPixel === 4) {
    if (source.length !== pixelCount * 4) {
      throw new RangeError(`PAT graphic ${graphic.name} RGBA payload has ${source.length} bytes`);
    }
    rgba.set(source);
  } else if (bytesPerPixel === 3) {
    if (source.length !== pixelCount * 3) {
      throw new RangeError(`PAT graphic ${graphic.name} RGB payload has ${source.length} bytes`);
    }
    for (let index = 0; index < pixelCount; index += 1) {
      const from = index * 3;
      const to = index * 4;
      rgba[to] = source[from];
      rgba[to + 1] = source[from + 1];
      rgba[to + 2] = source[from + 2];
      rgba[to + 3] = 255;
    }
  } else if (bytesPerPixel === 1) {
    if (source.length !== pixelCount) {
      throw new RangeError(`PAT graphic ${graphic.name} 8-bit payload has ${source.length} bytes`);
    }
    for (let index = 0; index < pixelCount; index += 1) {
      const value = source[index];
      const to = index * 4;
      rgba[to] = value;
      rgba[to + 1] = value;
      rgba[to + 2] = value;
      rgba[to + 3] = 255;
    }
  } else {
    throw new Error(`unsupported PAT graphic ${graphic.bitsPerPixel} bpp in ${graphic.name}`);
  }
  return {
    index: graphic.index,
    name: graphic.name,
    graphicIndex: graphic.graphicIndex,
    width,
    height,
    rgba,
    bitsPerPixel: graphic.bitsPerPixel,
    pixelDataOffset: graphic.pixelDataOffset ?? 0,
    sourceOffset: graphic.record.offset,
  };
}

function extractPatSprite(sprite                            )                      {
  const uv = findInstruction(sprite.instructions, 'PPUV');
  const size = findInstruction(sprite.instructions, 'PPSS');
  const center = findInstruction(sprite.instructions, 'PPCC');
  const texture = findInstruction(sprite.instructions, 'PPTP');
  const flags = findInstruction(sprite.instructions, 'PPTX');
  const jump = findInstruction(sprite.instructions, 'PPJP');
  const uvValues = numberArrayValue(uv);
  const sizeValues = numberArrayValue(size);
  const centerValues = numberArrayValue(center);
  const jumpValues = numberArrayValue(jump);
  return {
    index: sprite.index,
    name: sprite.name,
    spriteIndex: sprite.spriteIndex,
    sourceX: uvValues[0] ?? 0,
    sourceY: uvValues[1] ?? 0,
    sourceWidth: uvValues[2] ?? 0,
    sourceHeight: uvValues[3] ?? 0,
    width: sizeValues[0] ?? 0,
    height: sizeValues[1] ?? 0,
    centerX: centerValues[0] ?? 0,
    centerY: centerValues[1] ?? 0,
    textureIndex: numberValue(texture) ?? 0,
    flags: numberValue(flags) ?? 0,
    jump: jumpValues.length >= 2 ? jumpValues : null,
    hasSourceRect: uvValues.length >= 4,
    hasSize: sizeValues.length >= 2,
    hasCenter: centerValues.length >= 2,
    sourceOffset: sprite.record.offset,
  };
}

function extractPatLayer(subRecord                                  )                     {
  let spriteId = -1;
  let priority = 0;
  let x = 0;
  let y = 0;
  let scaleX = 1;
  let scaleY = 1;
  let rotationTurns = 0;
  let flags = 0;
  let alphaFlag = 0;
  let color                                            = [255, 255, 255, 255];
  let secondaryColor                                            = [255, 255, 255, 255];
  let blendMode = 0;
  for (const instruction of subRecord.instructions) {
    if (instruction.tag === 'PRID') {
      spriteId = Number(instruction.fields.id ?? instruction.fields.value ?? -1);
    } else if (instruction.tag === 'PRPR') {
      priority = numberValue(instruction) ?? priority;
    } else if (instruction.tag === 'PRXY') {
      x = numberValue(instruction, 'x') ?? x;
      y = numberValue(instruction, 'y') ?? y;
    } else if (instruction.tag === 'PRZM') {
      scaleX = numberValue(instruction, 'x') ?? scaleX;
      scaleY = numberValue(instruction, 'y') ?? scaleY;
    } else if (instruction.tag === 'PRAN') {
      rotationTurns = numberValue(instruction) ?? rotationTurns;
    } else if (instruction.tag === 'PRCL' && typeof instruction.fields.value === 'number') {
      color = decodeD3dColor(instruction.fields.value);
    } else if (instruction.tag === 'PRSP' && typeof instruction.fields.value === 'number') {
      secondaryColor = decodeD3dColor(instruction.fields.value);
    } else if (instruction.tag === 'PRFL') {
      flags = numberValue(instruction) ?? flags;
    } else if (instruction.tag === 'PRAL') {
      alphaFlag = numberValue(instruction) ?? alphaFlag;
    } else if (instruction.tag === 'PRRV') {
      blendMode = numberValue(instruction) ?? blendMode;
    }
  }
  return {
    id: subRecord.id,
    recordOffset: subRecord.offset,
    spriteId,
    priority,
    x,
    y,
    scaleX,
    scaleY,
    rotationTurns,
    rotationRadians: rotationTurns * Math.PI * 2,
    flags,
    alphaFlag,
    color,
    secondaryColor,
    blendMode,
  };
}

function extractPatPattern(pattern            )                       {
  return {
    index: pattern.index,
    patternIndex: pattern.patternIndex,
    name: pattern.name,
    sourceOffset: pattern.offset,
    layers: pattern.subRecords.map((subRecord) => extractPatLayer(subRecord)),
  };
}

export function extractPatRuntime(file         )                {
  const graphics = file.graphics.map((graphic) => decodePatGraphic(graphic));
  const sprites = file.sprites.map((sprite) => extractPatSprite(sprite));
  const patterns = file.patterns.map((pattern) => extractPatPattern(pattern));
  const graphicsByIndex = new Map                         ();
  const spritesByIndex = new Map                             ();
  const patternsByIndex = new Map                              ();
  for (const graphic of graphics) {
    graphicsByIndex.set(graphic.graphicIndex, graphic);
  }
  for (const sprite of sprites) {
    spritesByIndex.set(sprite.spriteIndex, sprite);
  }
  for (const pattern of patterns) {
    patternsByIndex.set(pattern.patternIndex, pattern);
  }
  return {
    header: file.header,
    patterns,
    patternsByIndex,
    sprites,
    spritesByIndex,
    graphics,
    graphicsByIndex,
  };
}

export function findPatPattern(
  runtime               ,
  patternIndex        ,
)                              {
  return runtime.patternsByIndex.get(patternIndex) ?? null;
}

export function resolvePatPatternLayers(
  runtime               ,
  patternIndex        ,
  options                       = {},
)                     {
  const pattern = findPatPattern(runtime, patternIndex);
  if (!pattern) {
    return [];
  }
  const resolved                     = [];
  const ordered = [...pattern.layers].sort((left, right) => {
    if (left.priority !== right.priority) {
      return left.priority - right.priority;
    }
    return left.id - right.id;
  });
  for (const definition of ordered) {
    const sprite = runtime.spritesByIndex.get(definition.spriteId) ?? null;
    if (!sprite) {
      const reason = `PAT pattern ${patternIndex} layer ${definition.id} references missing sprite ${definition.spriteId}`;
      if (options.strict) {
        throw new RangeError(reason);
      }
      resolved.push({
        definition,
        sprite: null,
        graphic: null,
        sourceRect: { x: 0, y: 0, width: 0, height: 0 },
        targetWidth: 0,
        targetHeight: 0,
        pivotX: 0,
        pivotY: 0,
        valid: false,
        reason,
      });
      continue;
    }
    const graphic = runtime.graphicsByIndex.get(sprite.textureIndex) ?? null;
    if (!graphic) {
      const reason = `PAT sprite ${sprite.spriteIndex} references missing graphic ${sprite.textureIndex}`;
      if (options.strict) {
        throw new RangeError(reason);
      }
      resolved.push({
        definition,
        sprite,
        graphic: null,
        sourceRect: { x: 0, y: 0, width: 0, height: 0 },
        targetWidth: 0,
        targetHeight: 0,
        pivotX: 0,
        pivotY: 0,
        valid: false,
        reason,
      });
      continue;
    }
    const sourceRect = sprite.hasSourceRect
      ? { x: sprite.sourceX, y: sprite.sourceY, width: sprite.sourceWidth, height: sprite.sourceHeight }
      : { x: 0, y: 0, width: graphic.width, height: graphic.height };
    const inBounds =
      sourceRect.x >= 0 && sourceRect.y >= 0 && sourceRect.width > 0 && sourceRect.height > 0 &&
      sourceRect.x + sourceRect.width <= graphic.width && sourceRect.y + sourceRect.height <= graphic.height;
    const targetWidth = sprite.hasSize && sprite.width > 0 ? sprite.width : sourceRect.width;
    const targetHeight = sprite.hasSize && sprite.height > 0 ? sprite.height : sourceRect.height;
    const pivotX = sprite.hasCenter ? sprite.centerX : targetWidth / 2;
    const pivotY = sprite.hasCenter ? sprite.centerY : targetHeight / 2;
    const reason = inBounds
      ? null
      : `PAT sprite ${sprite.spriteIndex} rect ${sourceRect.x},${sourceRect.y} ${sourceRect.width}x${sourceRect.height} exceeds graphic ${graphic.name} ${graphic.width}x${graphic.height}`;
    if (!inBounds && options.strict) {
      throw new RangeError(reason );
    }
    resolved.push({
      definition,
      sprite,
      graphic,
      sourceRect,
      targetWidth,
      targetHeight,
      pivotX,
      pivotY,
      valid: inBounds,
      reason,
    });
  }
  return resolved;
}

export function createCgSpriteLayouts(
  sprites                     ,
  options                                         = {},
)                              {
  const anchorX = options.anchorX ?? CG_CANVAS_ANCHOR_X;
  const anchorY = options.anchorY ?? CG_CANVAS_ANCHOR_Y;
  const layouts = new Map                        ();
  for (const sprite of sprites) {
    layouts.set(sprite.slot, {
      slot: sprite.slot,
      name: sprite.name,
      width: sprite.width,
      height: sprite.height,
      offsetX: sprite.left - anchorX,
      offsetY: sprite.top - anchorY,
      pivotX: anchorX,
      pivotY: anchorY,
      sprite,
    });
  }
  return layouts;
}

export function resolveCgFrameDraw(
  sprite          ,
  frame                      ,
  options                                                          = {},
)                    {
  const anchorX = options.anchorX ?? CG_CANVAS_ANCHOR_X;
  const anchorY = options.anchorY ?? CG_CANVAS_ANCHOR_Y;
  return {
    slot: sprite.slot,
    x: sprite.left - anchorX + (frame?.offsetX ?? 0),
    y: sprite.top - anchorY + (frame?.offsetY ?? 0),
    width: sprite.width,
    height: sprite.height,
    scaleX: frame?.scaleX ?? 1,
    scaleY: frame?.scaleY ?? 1,
    rotationZ: frame?.rotationZ ?? 0,
    alpha: 1,
    flipX: options.flipX === true,
  };
}

export function createAnimationDrawList(
  animations                       ,
  patRuntime                      ,
  animationReference                 ,
  frameIndex        ,
)                    {
  const animation = findHa6Animation(animations, animationReference);
  if (!Number.isSafeInteger(frameIndex) || frameIndex < 0) {
    throw new RangeError(`invalid frame index: ${frameIndex}`);
  }
  const frame = animation.frames.length > 0
    ? animation.frames[normalizeFrameIndex(animation.frames.length, frameIndex, true)]
    : null;
  const effects                            = [];
  if (frame && patRuntime) {
    for (const trigger of frame.effects) {
      const pattern = findPatPattern(patRuntime, trigger.effectIndex);
      effects.push({
        trigger,
        pattern,
        layers: pattern ? resolvePatPatternLayers(patRuntime, trigger.effectIndex) : [],
      });
    }
  }
  const character = frame && frame.hasSprite
    ? {
      slot: frame.spriteIndex,
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      scaleX: frame.scaleX,
      scaleY: frame.scaleY,
      rotationZ: frame.rotationZ,
      alpha: 1,
      flipX: false,
    }
    : null;
  return { animation, frameIndex, frame, character, effects };
}
