import { flattenInstructions,                        } from './script-ir.js';
import { resolveHa6Records,                              } from './ha6.js';

                               
             
             
             
             
 

                                   
                
                   
                   
                 
                 
 

                                  
                
                
                
                
                
                
                 
                 
 

                                 
               
                 
                 
                                
                                
               
               
               
               
               
               
               
               
               
               
               
               
               
               
               
               
               
 

                                        
                      
                     
                      
                        
                   
                       
 

                                  
                
                      
                   
                       
 

                                     
                
                       
                    
                   
                     
                
                      
                      
                  
                  
                 
                 
                    
                    
                    
                        
                        
                    
                     
                   
                 
                    
                                  
                 
                   
                   
                                
                                
                                     
                                    
                                   
                                
 

                                    
             
               
                      
                       
                    
                       
                       
                        
                  
                                    
                           
                      
                          
 

                                    
                 
                                  
                                       
                                           
                               
 

function numberField(
  instruction                               ,
  key = 'value',
)                {
  if (!instruction) {
    return null;
  }
  const value = instruction.fields[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function valuesField(instruction                               )           {
  if (!instruction) {
    return [];
  }
  const values = instruction.fields.values;
  if (!Array.isArray(values)) {
    return [];
  }
  return values.map((value) => Number(value));
}

function signed16(value        )         {
  const normalized = value & 0xffff;
  return normalized > 0x7fff ? normalized - 0x10000 : normalized;
}

function signed32(value        )         {
  const normalized = value >>> 0;
  return normalized > 0x7fffffff ? normalized - 0x100000000 : normalized;
}

function findChild(children                              , tag        )                                {
  return children.find((child) => child.tag === tag);
}

function parseRect(values                   )                      {
  if (values.length < 4) {
    return null;
  }
  return {
    x1: signed16(values[0] ),
    y1: signed16(values[1] ),
    x2: signed16(values[2] ),
    y2: signed16(values[3] ),
  };
}

function parseAsBlock(asBlock                   )   
                                  
                   
                    
                 
                   
                   
                                
  {
  let motion                          = null;
  let airState = 0;
  let moveFlags = 0;
  let xLimit = 0;
  let asFlags0 = 0;
  let asFlags1 = 0;
  let curve                         = null;

  const ensureMotion = ()                   => {
    if (!motion) {
      motion = {
        flags: 0,
        xImpulse: 0,
        yImpulse: 0,
        xAccel: 0,
        yAccel: 0,
      };
    }
    return motion;
  };

  for (const child of asBlock.children) {
    switch (child.tag) {
      case 'ASV0': {
        const values = valuesField(child);
        if (values.length >= 5) {
          motion = {
            flags: values[0]  & 0xff,
            xImpulse: signed16(values[1] ),
            yImpulse: signed16(values[2] ),
            xAccel: signed16(values[3] ),
            yAccel: signed16(values[4] ),
          };
        }
        break;
      }
      case 'ASVX': {
        motion = {
          flags: 0x11,
          xImpulse: 0,
          yImpulse: 0,
          xAccel: 0,
          yAccel: 0,
        };
        break;
      }
      case 'ASCL': {
        const values = valuesField(child);
        let flags = 0;
        if ((values[0] ?? 0) !== 0) {
          flags |= 0x10;
        }
        if ((values[1] ?? 0) !== 0) {
          flags |= 1;
        }
        if (flags !== 0) {
          ensureMotion().flags = flags;
        }
        break;
      }
      case 'ASSE': {
        const values = valuesField(child);
        const target = ensureMotion();
        if ((values[0] ?? 0) !== 0 && (target.flags & 0xf0) === 0) {
          target.flags = (target.flags | 0x20) & 0xff;
        }
        if ((values[1] ?? 0) !== 0 && (target.flags & 0x0f) === 0) {
          target.flags = (target.flags | 2) & 0xff;
        }
        break;
      }
      case 'ASVC': {
        const values = valuesField(child);
        const target = ensureMotion();
        target.xImpulse = signed16(values[0] ?? 0);
        target.yImpulse = signed16(values[1] ?? 0);
        break;
      }
      case 'ASVA': {
        const values = valuesField(child);
        const target = ensureMotion();
        target.xAccel = signed16(values[0] ?? 0);
        target.yAccel = signed16(values[1] ?? 0);
        break;
      }
      case 'ASS1':
        airState = 1;
        break;
      case 'ASS2':
        airState = 2;
        break;
      case 'ASSS':
        airState = (numberField(child) ?? 0) & 0xff;
        break;
      case 'ASMX':
        xLimit = signed16(numberField(child) ?? 0);
        break;
      case 'ASF0':
        asFlags0 = (numberField(child) ?? 0) >>> 0;
        break;
      case 'ASF1':
        asFlags1 = (numberField(child) ?? 0) >>> 0;
        break;
      case 'ASAA':
        moveFlags = (moveFlags & ~0x000000ff) | ((numberField(child) ?? 0) & 0xff);
        break;
      case 'ASCN':
        moveFlags = (moveFlags & ~0x0000ff00) | (((numberField(child) ?? 0) & 0xff) << 8);
        break;
      case 'ASCS':
        moveFlags = (moveFlags & ~0x00ff0000) | (((numberField(child) ?? 0) & 0xff) << 16);
        break;
      case 'ASYS':
        moveFlags = (moveFlags & ~0xff000000) | (((numberField(child) ?? 0) & 0xff) << 24);
        break;
      case 'ASMV':
        moveFlags = (moveFlags & ~0x000000ff) | ((numberField(child) ?? 0) & 0xff);
        break;
      case 'ASCT':
        moveFlags = (moveFlags & ~0x0000ff00) | (((numberField(child) ?? 0) & 0xff) << 8);
        break;
      case 'AST0': {
        const floats = child.fields.floats;
        const f0 = Array.isArray(floats) ? Number(floats[0]) : 0;
        const f1 = Array.isArray(floats) ? Number(floats[1]) : 0;
        curve = {
          modeX: (Number(child.fields.byte0 ?? 0) >> 4) & 0x0f,
          modeY: Number(child.fields.byte0 ?? 0) & 0x0f,
          word2: signed16(Number(child.fields.word2 ?? 0)),
          word4: signed16(Number(child.fields.word4 ?? 0)),
          word6: signed16(Number(child.fields.word6 ?? 0)),
          word8: signed16(Number(child.fields.word8 ?? 0)),
          xPhase: Number.isFinite(f0) ? f0 : 0,
          yPhase: Number.isFinite(f1) ? f1 : 0,
        };
        break;
      }
      default:
        break;
    }
  }

  return {
    motion,
    airState,
    moveFlags,
    xLimit,
    asFlags0,
    asFlags1,
    curve,
  };
}

function parseAtBlock(atBlock                   )                 {
  const attack                 = {
    atgd: 0,
    athv: [],
    atgv: [],
    athe: null,
    atge: null,
    atsn: 0,
    atsu: 0,
    atkk: 0,
    atng: 0,
    atsp: 0,
    aths: 0,
    atht: 0,
    atgn: 0,
    atuh: 0,
    atf1: 0,
    atf2: 0,
    atat: 0,
    atca: 0,
    atgs: 0,
    atkz: 0,
    atbt: 0,
    atbg: 0,
  };

  for (const child of atBlock.children) {
    switch (child.tag) {
      case 'ATGD':
        attack.atgd = (numberField(child) ?? 0) >>> 0;
        break;
      case 'ATHV':
        attack.athv = valuesField(child).map((value) => value & 0xffff);
        break;
      case 'ATGV':
        attack.atgv = valuesField(child).map((value) => value & 0xffff);
        break;
      case 'ATHE': {
        const values = valuesField(child);
        attack.athe = [(values[0] ?? 0) & 0xffff, (values[1] ?? 0) & 0xffff];
        break;
      }
      case 'ATGE': {
        const values = valuesField(child);
        attack.atge = [(values[0] ?? 0) & 0xffff, (values[1] ?? 0) & 0xffff];
        break;
      }
      case 'ATSN':
        attack.atsn = (numberField(child) ?? 0) & 0xffff;
        break;
      case 'ATSU':
        attack.atsu = (numberField(child) ?? 0) & 0xffff;
        break;
      case 'ATKK':
        attack.atkk = (numberField(child) ?? 0) & 0xff;
        break;
      case 'ATNG':
        attack.atng = (numberField(child) ?? 0) & 0xff;
        break;
      case 'ATSP':
        attack.atsp = (numberField(child) ?? 0) & 0xff;
        break;
      case 'ATHS':
        attack.aths = (numberField(child) ?? 0) & 0xff;
        break;
      case 'ATHT':
        attack.atht = (numberField(child) ?? 0) & 0xff;
        break;
      case 'ATGN':
        attack.atgn = (numberField(child) ?? 0) & 0xffff;
        break;
      case 'ATUH':
        attack.atuh = (numberField(child) ?? 0) >>> 0;
        break;
      case 'ATF1':
        attack.atf1 = (numberField(child) ?? 0) >>> 0;
        break;
      case 'ATF2':
        attack.atf2 = (numberField(child) ?? 0) >>> 0;
        break;
      case 'ATAT':
        attack.atat = (numberField(child) ?? 0) & 0xffff;
        break;
      case 'ATCA':
        attack.atca = (numberField(child) ?? 0) & 0xffff;
        break;
      case 'ATGS':
        attack.atgs = (numberField(child) ?? 0) & 0xffff;
        break;
      case 'ATKZ':
        attack.atkz = (numberField(child) ?? 0) & 0xffff;
        break;
      case 'ATBT':
        attack.atbt = (numberField(child) ?? 0) & 0xffff;
        break;
      case 'ATBG':
        attack.atbg = (numberField(child) ?? 0) & 0xff;
        break;
      case 'ATVV': {
        const values = valuesField(child);
        if (values.length >= 4) {
          attack.atgs = values[0]  & 0xffff;
          attack.atat = values[1]  & 0xffff;
          attack.atkz = values[2]  & 0xffff;
          attack.atca = values[3]  & 0xffff;
        }
        break;
      }
      default:
        break;
    }
  }
  return attack;
}

function emptyStateTemplate(index        , block                   )                     {
  return {
    index,
    sourceOffset: block.offset,
    endOffset: block.endOffset,
    duration: 1,
    frameFlags: 0,
    flags: 0,
    spriteGroup: 0,
    spriteIndex: 0,
    offsetX: 0,
    offsetY: 0,
    scaleX: 1,
    scaleY: 1,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    nextAnimation: 0,
    jumpCondition: 0,
    loopCount: 0,
    loopTarget: 0,
    airState: 0,
    hasAs: false,
    moveFlags: 0,
    motion: null,
    xLimit: 0,
    asFlags0: 0,
    asFlags1: 0,
    curve: null,
    attack: null,
    hurtboxes: [],
    hitboxes: [],
    effects: [],
    conditions: [],
  };
}

function applyAfBlock(state                    , afBlock                   )       {
  for (const child of afBlock.children) {
    const tag = child.tag;
    if (/^AFD[1-9]$/.test(tag)) {
      state.duration = Number(tag.slice(3));
      continue;
    }
    switch (tag) {
      case 'AFDL':
        state.duration = (numberField(child) ?? 1) & 0xffff;
        break;
      case 'AFF1':
        state.frameFlags = 1;
        break;
      case 'AFF2':
        state.frameFlags = 2;
        break;
      case 'AFFL': {
        const value = (numberField(child) ?? 0) & 0xff;
        if (value === 3) {
          state.frameFlags = 1;
          state.flags |= 1;
        } else if (value === 4) {
          state.frameFlags = 2;
          state.flags |= 1;
        } else if (value === 5) {
          state.frameFlags = 2;
          state.flags |= 2;
        } else if (value === 1 || value === 2) {
          state.frameFlags = value;
        }
        break;
      }
      case 'AFFE':
        state.flags = (numberField(child) ?? 0) & 0xff;
        break;
      case 'AFGP': {
        const values = valuesField(child);
        state.spriteGroup = (values[0] ?? 0) & 0xffff;
        state.spriteIndex = (values[1] ?? 0) & 0xffff;
        break;
      }
      case 'AFOF': {
        const values = valuesField(child);
        state.offsetX = signed32(values[0] ?? 0);
        state.offsetY = signed32(values[1] ?? 0);
        break;
      }
      case 'AFZM':
        state.scaleX = numberField(child, 'x') ?? state.scaleX;
        state.scaleY = numberField(child, 'y') ?? state.scaleY;
        break;
      case 'AFAX':
        state.rotationX = numberField(child) ?? state.rotationX;
        break;
      case 'AFAY':
        state.rotationY = numberField(child) ?? state.rotationY;
        break;
      case 'AFAZ':
        state.rotationZ = numberField(child) ?? state.rotationZ;
        break;
      case 'AFJP':
        state.nextAnimation = (numberField(child) ?? 0) & 0xffff;
        break;
      case 'AFJC':
        state.jumpCondition = (numberField(child) ?? 0) & 0xffff;
        break;
      case 'AFCT':
        state.loopCount = (numberField(child) ?? 0) & 0xffff;
        break;
      case 'AFLP':
        state.loopTarget = (numberField(child) ?? 0) & 0xffff;
        break;
      default:
        break;
    }
  }
}

function compileStateBlock(
  block                   ,
  index        ,
  templates                                                                 ,
  templateIndexByOffset                     ,
  asPool                                   ,
)                     {
  const state = emptyStateTemplate(index, block);
  for (const child of block.children) {
    if (child.tag === 'AFST') {
      applyAfBlock(state, child);
    } else if (child.tag === 'ASST') {
      const parsed = parseAsBlock(child);
      asPool.push(parsed);
      state.hasAs = true;
      state.motion = parsed.motion;
      state.airState = parsed.airState;
      state.moveFlags = parsed.moveFlags;
      state.xLimit = parsed.xLimit;
      state.asFlags0 = parsed.asFlags0;
      state.asFlags1 = parsed.asFlags1;
      state.curve = parsed.curve;
    } else if (child.tag === 'ASSM') {
      const poolIndex = Number(child.fields.value ?? 0);
      const parsed = asPool[poolIndex];
      if (parsed) {
        state.hasAs = true;
        state.motion = parsed.motion;
        state.airState = parsed.airState;
        state.moveFlags = parsed.moveFlags;
        state.xLimit = parsed.xLimit;
        state.asFlags0 = parsed.asFlags0;
        state.asFlags1 = parsed.asFlags1;
        state.curve = parsed.curve;
      }
    } else if (child.tag === 'ATST') {
      state.attack = parseAtBlock(child);
    } else if (child.tag === 'HRNM' || child.tag === 'HRAT') {
      const target = Number(child.fields.index ?? 0);
      const templateIndex = templateIndexByOffset.get(child.offset);
      const rect = templateIndex === undefined ? parseRect(valuesField(child)) : templates[templateIndex] .rect;
      if (child.tag === 'HRNM') {
        while (state.hurtboxes.length <= target) {
          state.hurtboxes.push(null);
        }
        state.hurtboxes[target] = rect;
      } else {
        while (state.hitboxes.length <= target) {
          state.hitboxes.push(null);
        }
        state.hitboxes[target] = rect;
      }
    } else if (child.tag === 'HRNS' || child.tag === 'HRAS') {
      const target = Number(child.fields.index ?? 0);
      const sourceIndex = Number(child.fields.sourceIndex ?? -1);
      const source = sourceIndex >= 0 && sourceIndex < templates.length
        ? templates[sourceIndex] .rect
        : null;
      if (child.tag === 'HRNS') {
        while (state.hurtboxes.length <= target) {
          state.hurtboxes.push(null);
        }
        state.hurtboxes[target] = source;
      } else {
        while (state.hitboxes.length <= target) {
          state.hitboxes.push(null);
        }
        state.hitboxes[target] = source;
      }
    } else if (child.tag === 'EFST') {
      const typeInstruction = findChild(child.children, 'EFTP');
      const numberInstruction = findChild(child.children, 'EFNO');
      const paramsInstruction = findChild(child.children, 'EFPR');
      state.effects.push({
        effectIndex: Number(child.fields.value ?? -1),
        blockIndex: state.effects.length,
        type: numberField(typeInstruction),
        number: numberField(numberInstruction),
        params: valuesField(paramsInstruction),
        sourceOffset: child.offset,
      });
    } else if (child.tag === 'IFST') {
      const typeInstruction = findChild(child.children, 'IFTP');
      const paramsInstruction = findChild(child.children, 'IFPR');
      state.conditions.push({
        index: Number(child.fields.value ?? -1),
        type: numberField(typeInstruction),
        params: valuesField(paramsInstruction),
        sourceOffset: child.offset,
      });
    }
  }
  return state;
}

function compileAnimation(record           )                    {
  const flat = flattenInstructions(record.instructions);
  const nameInstruction = findChild(record.instructions, 'PTT2');
  const rawName = nameInstruction?.fields.name;
  const name = typeof rawName === 'string' && rawName.length > 0 ? rawName : `PSTR:${record.id}`;
  const pds = record.instructions.find((instruction) => instruction.tag === 'PDS2' || instruction.tag === 'PDST');
  const words = Array.isArray(pds?.fields.words)
    ? pds .fields.words.map((value) => Number(value))
    : [];
  const blocks = pds?.children ?? [];

  const templates                                                         = [];
  const templateIndexByOffset = new Map                ();
  for (const block of blocks) {
    for (const child of block.children) {
      if (child.tag === 'HRNM' || child.tag === 'HRAT') {
        templateIndexByOffset.set(child.offset, templates.length);
        templates.push({
          kind: child.tag,
          rect: parseRect(valuesField(child)),
        });
      }
    }
  }

  const asPool                                    = [];
  const stateBlocks = blocks.map((block, index) =>
    compileStateBlock(block, index, templates, templateIndexByOffset, asPool),
  );
  const frameDurations = stateBlocks.map((block) => Math.max(1, block.duration));
  const totalFrames = frameDurations.reduce((sum, value) => sum + value, 0);
  return {
    id: record.id,
    name,
    recordIndex: record.index,
    sourceOffset: record.offset,
    endOffset: record.endOffset,
    flags: numberField(findChild(record.instructions, 'PFLG')),
    level: numberField(findChild(record.instructions, 'PLVL')),
    status: numberField(findChild(record.instructions, 'PSTS')),
    words,
    stateBlocks,
    frameDurations,
    totalFrames,
    hrTemplateCount: templates.length,
  };
}

export function compileHa6Character(file         )                    {
  const resolution = resolveHa6Records(file);
  const animations = resolution.records.map((record) => compileAnimation(record));
  const byId = new Map                           ();
  const byName = new Map                             ();
  for (const animation of animations) {
    byId.set(animation.id, animation);
    const list = byName.get(animation.name);
    if (list) {
      list.push(animation);
    } else {
      byName.set(animation.name, [animation]);
    }
  }
  animations.sort((left, right) => left.id - right.id);
  return {
    header: file.header,
    animations,
    byId,
    byName,
    duplicateRecordCount: resolution.duplicateRecordCount,
  };
}

export function getCompiledAnimation(
  character                   ,
  id        ,
)                           {
  return character.byId.get(id) ?? null;
}

export function scaledRect(
  rect              ,
  spriteGroup        ,
  facing        ,
)               {
  const scale = spriteGroup === 0 ? 2 : 1;
  const x1 = rect.x1 * scale * facing * 128;
  const x2 = rect.x2 * scale * facing * 128;
  const y1 = rect.y1 * scale * 128;
  const y2 = rect.y2 * scale * 128;
  return {
    x1: Math.min(x1, x2),
    y1: Math.min(y1, y2),
    x2: Math.max(x1, x2),
    y2: Math.max(y1, y2),
  };
}

                                
                      
                     
                
                   
                    
                      
                          
                      
 

                                   
                                                    
                        
                      
                    
                  
 

export class ScriptVm {
           character                   ;
  animationId        ;
  animation                   ;
  stateIndex        ;
  frame        ;
  entered         ;
  finished         ;
  loopCounter        ;
  queuedAnimation        ;
  queuedState        ;

  constructor(character                   , initialAnimationId = 0) {
    this.character = character;
    this.animationId = 0;
    this.animation = character.byId.get(0) ?? character.animations[0] ?? {
      id: 0,
      name: 'empty',
      recordIndex: 0,
      sourceOffset: 0,
      endOffset: 0,
      flags: null,
      level: null,
      status: null,
      words: [],
      stateBlocks: [],
      frameDurations: [],
      totalFrames: 0,
      hrTemplateCount: 0,
    };
    this.stateIndex = 0;
    this.frame = 0;
    this.entered = false;
    this.finished = false;
    this.loopCounter = 0;
    this.queuedAnimation = -1;
    this.queuedState = -1;
    this.enterAnimation(initialAnimationId, 0);
  }

  get stateBlock()                            {
    return this.animation.stateBlocks[this.stateIndex] ?? null;
  }

  snapshot()                {
    return {
      animationId: this.animationId,
      stateIndex: this.stateIndex,
      frame: this.frame,
      entered: this.entered,
      finished: this.finished,
      loopCounter: this.loopCounter,
      queuedAnimation: this.queuedAnimation,
      queuedState: this.queuedState,
    };
  }

  enterAnimation(id        , startState = 0)          {
    let animation = this.character.byId.get(id);
    if (!animation && id !== 0) {
      animation = this.character.byId.get(0) ?? this.character.animations[0];
    }
    if (!animation) {
      this.animationId = id;
      this.stateIndex = 0;
      this.frame = 0;
      this.entered = false;
      this.finished = true;
      return false;
    }
    this.animation = animation;
    this.animationId = animation.id;
    const maxState = Math.max(0, animation.stateBlocks.length - 1);
    this.stateIndex = Math.max(0, Math.min(Math.trunc(startState), maxState));
    this.frame = 0;
    this.entered = false;
    this.finished = false;
    this.loopCounter = 0;
    this.queuedAnimation = -1;
    this.queuedState = -1;
    return true;
  }

  enterState(index        )       {
    const maxState = Math.max(0, this.animation.stateBlocks.length - 1);
    this.stateIndex = Math.max(0, Math.min(Math.trunc(index), maxState));
    this.frame = 0;
    this.entered = false;
    this.finished = false;
  }

  queueAnimation(id        , state = -1)       {
    this.queuedAnimation = id;
    this.queuedState = state;
  }

  ensureEntered()                            {
    const block = this.stateBlock;
    if (!block) {
      this.finished = true;
      return null;
    }
    if (!this.entered) {
      this.entered = true;
      this.loopCounter = block.loopCount;
    }
    return block;
  }

  advanceTick()                          {
    if (this.finished) {
      return null;
    }
    const block = this.stateBlock;
    if (!block) {
      this.finished = true;
      return null;
    }
    if (!this.entered) {
      return null;
    }
    this.frame += 1;
    const duration = Math.max(1, block.duration);
    if (this.frame < duration) {
      return null;
    }
    const fromAnimation = this.animationId;
    const fromState = this.stateIndex;
    if (block.frameFlags === 1) {
      const nextState = this.stateIndex + 1;
      if (nextState < this.animation.stateBlocks.length) {
        this.enterState(nextState);
        return {
          kind: 'advance',
          fromAnimation,
          toAnimation: this.animationId,
          fromState,
          toState: this.stateIndex,
        };
      }
      return this.finishAnimation(fromAnimation, fromState);
    }
    if (block.frameFlags === 2) {
      let nextState = this.stateIndex;
      if ((block.flags & 2) !== 0 && this.loopCounter <= 0) {
        nextState = (block.flags & 8) !== 0
          ? this.stateIndex + block.loopTarget
          : block.loopTarget;
      } else if ((block.flags & 4) !== 0) {
        nextState = this.stateIndex + block.nextAnimation;
      } else {
        nextState = block.nextAnimation;
      }
      this.enterState(nextState);
      if (this.loopCounter > 0) {
        this.loopCounter -= 1;
      }
      return {
        kind: 'loop',
        fromAnimation,
        toAnimation: this.animationId,
        fromState,
        toState: this.stateIndex,
      };
    }
    if (block.frameFlags === 0) {
      return this.finishAnimation(fromAnimation, fromState);
    }
    this.enterState(this.stateIndex + 1);
    return {
      kind: 'advance',
      fromAnimation,
      toAnimation: this.animationId,
      fromState,
      toState: this.stateIndex,
    };
  }

          finishAnimation(fromAnimation        , fromState        )                   {
    const block = this.stateBlock;
    let nextId = block ? block.nextAnimation : 0;
    if (block && (block.flags & 4) !== 0) {
      nextId = this.animationId + nextId;
    }
    if (this.queuedAnimation >= 0) {
      nextId = this.queuedAnimation;
    }
    const nextState = this.queuedState >= 0 ? this.queuedState : 0;
    const applied = this.enterAnimation(nextId, nextState);
    if (!applied) {
      this.finished = true;
    }
    return {
      kind: 'finish',
      fromAnimation,
      toAnimation: this.animationId,
      fromState,
      toState: this.stateIndex,
    };
  }

}

export function frameDataSummary(animation                   )   
                      
                     
                         
                       
  {
  const activeStates           = [];
  let activeFrames = 0;
  let cursor = 0;
  for (let index = 0; index < animation.stateBlocks.length; index += 1) {
    const block = animation.stateBlocks[index] ;
    if (block.attack) {
      activeStates.push(index);
      activeFrames += Math.max(1, block.duration);
    }
    cursor += Math.max(1, block.duration);
  }
  return {
    totalFrames: cursor,
    stateCount: animation.stateBlocks.length,
    activeStates,
    activeFrames,
  };
}
