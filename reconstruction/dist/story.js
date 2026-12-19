import {
  findStorySound,
                      
                  
                       
                     
} from './game-content.js';

export const STORY_OPCODES = Object.freeze([
  'AC', 'AF', 'BD', 'BP', 'BS', 'CD', 'CG', 'CM', 'CO', 'CZ', 'ED', 'EF', 'END',
  'FC', 'FD', 'FG', 'FS', 'FW', 'GB', 'GF', 'GI', 'GW', 'MC', 'MD', 'MX', 'QE',
  'QS', 'SE', 'SW', 'TS', 'WD', 'WI', 'WS', 'WT', 'XH', 'XM', 'XP', 'XR', 'XW',
  'YS',
]);

const STORY_OPCODE_SET = new Set        (STORY_OPCODES);

export class StoryScriptError extends Error {
  line        ;
  column        ;
  offset        ;
  source        ;
  detail        ;

  constructor(message        , options                                                                  ) {
    super(`${options.source || 'story'}:${options.line}:${options.column}: ${message}`);
    this.name = 'StoryScriptError';
    this.line = options.line;
    this.column = options.column;
    this.offset = options.offset;
    this.source = options.source;
    this.detail = message;
  }
}

                                
                      
               
                         
                       
                     
                      
                  
               
 

                             
                
                          
               
 

                                 
                     
                       
                           
                 
 

function normalizeStoryText(text        )         {
  return text.replace(/^\ufeff/, '').replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}

function splitComment(line        )                                    {
  const index = line.indexOf('//');
  if (index < 0) {
    return { code: line.trim(), comment: '' };
  }
  return {
    code: line.slice(0, index).trim(),
    comment: line.slice(index + 2).trim(),
  };
}

export function parseStoryTable(input        , source = '')                 {
  const text = normalizeStoryText(input);
  const lines = text.split('\n');
  const headerComments           = [];
  const entries                                                          = [];
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index] ;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('//')) {
      if (entries.length === 0) {
        headerComments.push(trimmed.slice(2).trim());
      }
      continue;
    }
    const split = splitComment(raw);
    if (split.code) {
      entries.push({ lineNumber: index + 1, code: split.code, comment: split.comment });
    }
  }
  if (entries.length === 0) {
    throw new StoryScriptError('empty story table', { line: 1, column: 1, offset: 0, source });
  }
  let cursor = 0;
  const countEntry = entries[cursor++] ;
  if (!/^\d+$/.test(countEntry.code)) {
    throw new StoryScriptError(`expected table count, got "${countEntry.code}"`, {
      line: countEntry.lineNumber, column: 1, offset: 0, source,
    });
  }
  const tableCount = Number(countEntry.code);
  const tables               = [];
  for (let tableIndex = 0; tableIndex < tableCount; tableIndex += 1) {
    const stageCountEntry = entries[cursor++];
    if (!stageCountEntry) {
      throw new StoryScriptError(`missing stage count for table ${tableIndex + 1}`, {
        line: lines.length, column: 1, offset: 0, source,
      });
    }
    if (!/^\d+$/.test(stageCountEntry.code)) {
      throw new StoryScriptError(`expected stage count for table ${tableIndex + 1}, got "${stageCountEntry.code}"`, {
        line: stageCountEntry.lineNumber, column: 1, offset: 0, source,
      });
    }
    const stageCount = Number(stageCountEntry.code);
    const stages                  = [];
    for (let stageIndex = 0; stageIndex < stageCount; stageIndex += 1) {
      const entry = entries[cursor++];
      if (!entry) {
        throw new StoryScriptError(`table ${tableIndex + 1} declares ${stageCount} stages but ended early`, {
          line: stageCountEntry.lineNumber, column: 1, offset: 0, source,
        });
      }
      if (/^ED$/i.test(entry.code)) {
        throw new StoryScriptError(`table ${tableIndex + 1} ended after ${stageIndex} stages, expected ${stageCount}`, {
          line: entry.lineNumber, column: 1, offset: 0, source,
        });
      }
      const match = /^(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(-?\d+)\s*,\s*(\d+)$/.exec(entry.code);
      if (!match) {
        throw new StoryScriptError(`malformed stage row "${entry.code}"`, {
          line: entry.lineNumber, column: 1, offset: 0, source,
        });
      }
      stages.push({
        characterNo: Number(match[1]),
        bgNo: Number(match[2]),
        infiniteGauge: Number(match[3]) !== 0,
        reserveFlags: Number(match[4]),
        scriptFlag: Number(match[5]),
        cameraMove: Number(match[6]) !== 0,
        comment: entry.comment,
        line: entry.lineNumber,
      });
    }
    tables.push({ index: tableIndex, stages, line: stageCountEntry.lineNumber });
  }
  const terminator = entries[cursor++];
  if (!terminator || !/^ED$/i.test(terminator.code)) {
    throw new StoryScriptError(`expected ED terminator after ${tableCount} tables`, {
      line: terminator?.lineNumber ?? lines.length, column: 1, offset: 0, source,
    });
  }
  if (cursor < entries.length) {
    const extra = entries[cursor] ;
    throw new StoryScriptError(`unexpected content after ED: "${extra.code}"`, {
      line: extra.lineNumber, column: 1, offset: 0, source,
    });
  }
  return { tableCount, tables, headerComments, source };
}

                                            

                                   
                  
                 
                        
                      
                  
                  
               
                 
                 
                    
 

                                    
                   
                  
               
               
                 
                 
                    
 

                                   
                  
               
               
                 
                 
                    
 

                                                             

                                    
                     
                               
                                      
                               
                 
               
 

function parseStoryToken(token        )                {
  if (/^-?\d+$/.test(token)) {
    return Number.parseInt(token, 10);
  }
  if (/^-?\d+\.\d+$/.test(token)) {
    return Number.parseFloat(token);
  }
  return token;
}

export function parseStoryScript(input        , source = '')                    {
  const text = normalizeStoryText(input);
  const rawLines = text.split('\n');
  const nodes              = [];
  const comments                     = [];
  let offset = 0;
  let index = 0;
  while (index < rawLines.length) {
    const rawLine = rawLines[index] ;
    const lineOffset = offset;
    offset += rawLine.length + 1;
    const trimmed = rawLine.trim();
    if (!trimmed) {
      index += 1;
      continue;
    }
    const lineNumber = index + 1;
    const column = rawLine.indexOf(trimmed) + 1;
    if (trimmed.startsWith('//')) {
      comments.push({
        kind: 'comment',
        text: trimmed.slice(2).trim(),
        line: lineNumber,
        column,
        offset: lineOffset + rawLine.indexOf('//'),
        endOffset: lineOffset + rawLine.length,
      });
      index += 1;
      continue;
    }
    const firstTwo = trimmed.slice(0, 2);
    const isEndCommand = /^END(?:\s|\/\/|$)/.test(trimmed);
    const isCommand = isEndCommand || (/^[A-Z]{2}$/.test(firstTwo) && (
      trimmed.length === 2 ||
      /\s/.test(trimmed[2] ) ||
      trimmed.startsWith('//', 2)
    ));
    if (isCommand) {
      const opcode = isEndCommand ? 'END' : firstTwo;
      if (!STORY_OPCODE_SET.has(opcode)) {
        throw new StoryScriptError(`unknown story command "${opcode}"`, {
          line: lineNumber,
          column,
          offset: lineOffset + rawLine.indexOf(trimmed),
          source,
        });
      }
      const split = splitComment(rawLine.slice(rawLine.indexOf(trimmed)));
      const rawArgs = split.code.slice(isEndCommand ? 3 : 2).trim();
      const rawTokens = rawArgs ? rawArgs.split(/\s+/) : [];
      const command                   = {
        kind: 'command',
        opcode,
        args: rawTokens.map(parseStoryToken),
        rawTokens,
        rawArgs,
        comment: split.comment,
        line: lineNumber,
        column,
        offset: lineOffset + rawLine.indexOf(trimmed),
        endOffset: lineOffset + rawLine.length,
      };
      nodes.push(command);
      index += 1;
      continue;
    }
    const dialogueLines           = [];
    const startOffset = lineOffset + rawLine.indexOf(trimmed);
    let endOffset = lineOffset + rawLine.length;
    offset = lineOffset;
    while (index < rawLines.length) {
      const currentRaw = rawLines[index] ;
      const currentTrimmed = currentRaw.trim();
      const currentOffset = offset;
      offset += currentRaw.length + 1;
      if (!currentTrimmed) {
        index += 1;
        continue;
      }
      if (currentTrimmed.startsWith('//')) {
        const commentOffset = currentOffset + currentRaw.indexOf('//');
        comments.push({
          kind: 'comment',
          text: currentTrimmed.slice(2).trim(),
          line: index + 1,
          column: currentRaw.indexOf(currentTrimmed) + 1,
          offset: commentOffset,
          endOffset: commentOffset + (currentRaw.length - currentRaw.indexOf('//')),
        });
        index += 1;
        continue;
      }
      const currentFirst = currentTrimmed.slice(0, 2);
      const currentIsEnd = /^END(?:\s|\/\/|$)/.test(currentTrimmed);
      const currentIsCommand = currentIsEnd || (/^[A-Z]{2}$/.test(currentFirst) && (
        currentTrimmed.length === 2 ||
        /\s/.test(currentTrimmed[2] ) ||
        currentTrimmed.startsWith('//', 2)
      ));
      if (currentIsCommand) {
        offset = currentOffset;
        break;
      }
      const terminated = currentTrimmed.endsWith('\\');
      dialogueLines.push(terminated ? currentTrimmed.slice(0, -1).trimEnd() : currentTrimmed);
      endOffset = currentOffset + currentRaw.length;
      index += 1;
      if (terminated) {
        break;
      }
    }
    if (dialogueLines.length > 0) {
      nodes.push({
        kind: 'dialogue',
        lines: dialogueLines,
        text: dialogueLines.join('\n'),
        line: lineNumber,
        column,
        offset: startOffset,
        endOffset,
      });
    }
  }
  return {
    nodes,
    commands: nodes.filter((node)                           => node.kind === 'command'),
    dialogueBlocks: nodes.filter((node)                            => node.kind === 'dialogue'),
    comments,
    source,
    text,
  };
}

                                               

                                 
                  
                        
                          
                   
                  
               
             
                
 

                                 
               
                      
                     
                   
            
            
               
 

                                     
               
               
                  
               
               
                    
 

                                   
                   
                
            
            
                
                    
                        
                       
                
                      
                   
                    
                      
 

                                    
            
            
               
 

                                  
                  
                    
                    
 

                             
               
                 
                             
                        
                                      
                          
                                        
                                                   
                                            
                                                             
                                                                                
                                    
                           
                  
               
                              
                                  
                          
                          
                    
                       
                     
                                                
                       
                         
                            
                       
                       
                           
                    
                    
                                               
 

                        
                                                                           
                                       
                                                                                   
                                
                                                       
                                      
                                          
                                              
                                               
                                                                
                                                                                             
                                                                          
                                                       
                                                                          
                                                                                   
                                                         
                                      
                           
                      
                    

                                     
                           
                                        
 

function storyNumber(args                          , index        , fallback = 0)         {
  const value = args[index];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function storyString(args                          , index        , fallback = '')         {
  const value = args[index];
  return typeof value === 'string' ? value : value === undefined ? fallback : String(value);
}

export class StoryPlayer {
  script                   ;
  options                    ;
  state            ;
  cursor        ;
  events              ;
  pendingEvents              ;
  currentSpeakerSlot        ;

  constructor(script                   , options                     = {}) {
    this.script = script;
    this.options = options;
    this.cursor = 0;
    this.events = [];
    this.pendingEvents = [];
    this.currentSpeakerSlot = 0;
    this.state = this.initialState();
  }

          initialState()             {
    return {
      tick: 0,
      ended: false,
      waitingForAdvance: false,
      blockingTicks: 0,
      dialogue: null,
      messageVisible: false,
      faces: {},
      slotPositions: {},
      characterVisible: {},
      characterOffsets: {},
      characterAnimations: {},
      fontScale: {},
      window: {
        visible: false,
        index: 0,
        x: 12,
        y: 48,
        scale: 1,
        growTicks: 0,
        growRemaining: 0,
        openProgress: 1,
        alpha: 0,
        alphaTarget: 0,
        fadeFrom: 0,
        fadeTicks: 0,
        fadeElapsed: 0,
      },
      cameraX: 0,
      zoom: 1,
      backgroundId: null,
      backgroundInfoId: null,
      backgroundFrame: 0,
      backgroundFlags: 0,
      blackout: false,
      bgmId: null,
      bgmVariant: '',
      lastSe: null,
      fade: {
        active: false,
        color: 'black',
        direction: 'in',
        duration: 0,
        elapsed: 0,
        from: 0,
        to: 0,
        alpha: 0,
      },
      shake: { active: false, intensity: 0, remaining: 0 },
      creditsRequested: false,
      creditsSpeed: 0,
      battleReady: false,
      battleTriggered: false,
      textSpeed: 0,
      effects: [],
      history: [],
    };
  }

  get waitingForAdvance()          {
    return this.state.waitingForAdvance;
  }

  get ended()          {
    return this.state.ended;
  }

          emit(event            )       {
    this.events.push(event);
    this.pendingEvents.push(event);
    this.options.onEvent?.(event);
  }

  drainEvents()               {
    const events = this.pendingEvents;
    this.pendingEvents = [];
    return events;
  }

  start()             {
    if (this.state.tick === 0 && this.cursor === 0 && !this.state.waitingForAdvance) {
      this.runUntilBlocked();
    }
    return this.snapshot();
  }

          consumeTicks(ticks        )       {
    if (ticks <= 0) return;
    this.state.tick += ticks;
    this.state.blockingTicks = Math.max(0, this.state.blockingTicks - ticks);
    const fade = this.state.fade;
    if (fade.active) {
      fade.elapsed = Math.min(fade.duration, fade.elapsed + ticks);
      const progress = fade.duration > 0 ? fade.elapsed / fade.duration : 1;
      fade.alpha = fade.from + (fade.to - fade.from) * progress;
      if (fade.elapsed >= fade.duration) {
        fade.active = false;
        fade.alpha = fade.to;
      }
    }
    const shake = this.state.shake;
    if (shake.active) {
      shake.remaining = Math.max(0, shake.remaining - ticks);
      if (shake.remaining === 0) shake.active = false;
    }
    const win = this.state.window;
    if (win.growRemaining > 0) {
      win.growRemaining = Math.max(0, win.growRemaining - ticks);
      win.openProgress = win.growTicks > 0 ? 1 - win.growRemaining / win.growTicks : 1;
    }
    if (win.fadeTicks > 0) {
      win.fadeElapsed = Math.min(win.fadeTicks, win.fadeElapsed + ticks);
      const progress = win.fadeElapsed / win.fadeTicks;
      win.alpha = win.fadeFrom + (win.alphaTarget - win.fadeFrom) * progress;
      if (win.fadeElapsed >= win.fadeTicks) {
        win.alpha = win.alphaTarget;
        win.fadeTicks = 0;
        win.visible = win.alphaTarget > 0;
      }
    }
  }

  update(ticks = 1)             {
    if (!Number.isFinite(ticks) || ticks < 0) {
      throw new RangeError(`invalid story advance: ${ticks}`);
    }
    if (this.state.ended) {
      return this.snapshot();
    }
    if (this.state.waitingForAdvance) {
      this.consumeTicks(Math.floor(ticks));
      return this.snapshot();
    }
    let remaining = Math.floor(ticks);
    if (remaining === 0) {
      if (this.state.blockingTicks === 0) {
        this.runUntilBlocked();
      }
      return this.snapshot();
    }
    let guard = 0;
    while (remaining > 0 && guard < 100000) {
      guard += 1;
      if (this.state.ended || this.state.waitingForAdvance) break;
      if (this.state.blockingTicks > 0) {
        const used = Math.min(remaining, this.state.blockingTicks);
        this.consumeTicks(used);
        remaining -= used;
        if (this.state.blockingTicks > 0) break;
        continue;
      }
      this.runUntilBlocked();
      if (this.state.blockingTicks > 0) continue;
      if (this.state.waitingForAdvance || this.state.ended) break;
      if (remaining > 0) {
        this.consumeTicks(remaining);
        remaining = 0;
      }
    }
    if (
      remaining === 0 &&
      this.state.blockingTicks === 0 &&
      !this.state.ended &&
      !this.state.waitingForAdvance
    ) {
      this.runUntilBlocked();
    }
    return this.snapshot();
  }

  advance()             {
    if (this.state.ended) {
      return this.snapshot();
    }
    if (!this.state.waitingForAdvance) {
      if (this.state.blockingTicks === 0) {
        this.runUntilBlocked();
      }
      return this.snapshot();
    }
    this.state.waitingForAdvance = false;
    this.state.dialogue = null;
    this.state.messageVisible = false;
    this.runUntilBlocked();
    return this.snapshot();
  }

          runUntilBlocked()       {
    let guard = 0;
    while (
      !this.state.ended &&
      !this.state.waitingForAdvance &&
      this.state.blockingTicks === 0
    ) {
      if (!this.processNextNode()) break;
      guard += 1;
      if (guard > 100000) {
        throw new Error('story script exceeded 100000 commands without blocking');
      }
    }
  }

          presentDialogue(node                   , slot        , mode        , nodeIndex        )       {
    this.currentSpeakerSlot = slot;
    this.state.dialogue = {
      slot,
      mode,
      lines: [...node.lines],
      text: node.text,
      line: node.line,
      nodeIndex,
    };
    this.state.messageVisible = true;
    this.state.waitingForAdvance = true;
    this.state.history.push({ slot, lines: [...node.lines] });
    this.emit({ type: 'dialogue', slot, mode, text: node.text, lines: [...node.lines] });
  }

          processNextNode()          {
    const node = this.script.nodes[this.cursor];
    if (!node) {
      this.state.ended = true;
      this.emit({ type: 'end' });
      return false;
    }
    const nodeIndex = this.cursor;
    if (node.kind === 'dialogue') {
      this.cursor += 1;
      this.presentDialogue(node, this.currentSpeakerSlot, 1, nodeIndex);
      return true;
    }
    this.cursor += 1;
    if (node.opcode === 'MD' || node.opcode === 'XM') {
      const slot = storyNumber(node.args, 0, this.currentSpeakerSlot);
      const mode = node.opcode === 'MD' ? storyNumber(node.args, 1, 1) : storyNumber(node.args, 1, 1);
      const next = this.script.nodes[this.cursor];
      if (next?.kind === 'dialogue') {
        this.cursor += 1;
        this.presentDialogue(next, slot, mode, nodeIndex + 1);
        return true;
      }
      this.currentSpeakerSlot = slot;
      this.state.messageVisible = true;
      return true;
    }
    this.executeCommand(node);
    return true;
  }

          executeCommand(node                  )       {
    const args = node.args;
    switch (node.opcode) {
      case 'AC': {
        const characterNo = storyNumber(args, 0);
        const animationId = storyNumber(args, 1);
        const variant = storyNumber(args, 2, 0);
        this.state.characterAnimations[characterNo] = { animationId, variant };
        this.emit({ type: 'characterAnimation', characterNo, animationId, variant });
        break;
      }
      case 'AF': {
        this.state.effects.push(`AF ${node.rawArgs}`.trim());
        break;
      }
      case 'BD': {
        this.state.blackout = storyNumber(args, 0) !== 0;
        break;
      }
      case 'BP': {
        const token = node.rawTokens[0] ?? '0';
        const parsed = Number.parseInt(token, 10);
        const id = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
        const variant = token.replace(/^\d+/, '');
        this.state.bgmId = id;
        this.state.bgmVariant = variant;
        this.emit({ type: 'bgm', id, variant });
        break;
      }
      case 'BS': {
        this.state.battleTriggered = true;
        this.emit({ type: 'battle' });
        break;
      }
      case 'CD': {
        const characterNo = storyNumber(args, 0);
        const visible = storyNumber(args, 1, 1) !== 0;
        this.state.characterVisible[characterNo] = visible;
        this.emit({ type: 'character', characterNo, visible });
        break;
      }
      case 'CG': {
        this.state.effects.push(`CG ${node.rawArgs}`.trim());
        break;
      }
      case 'CM': {
        const value = storyNumber(args, 0, -1);
        this.state.cameraX = value < 0 ? 0 : value;
        this.emit({ type: 'camera', x: this.state.cameraX, zoom: this.state.zoom });
        break;
      }
      case 'CO': {
        const characterNo = storyNumber(args, 0);
        const x = storyNumber(args, 1);
        const y = storyNumber(args, 2);
        this.state.characterOffsets[characterNo] = { x, y };
        this.emit({ type: 'characterOffset', characterNo, x, y });
        break;
      }
      case 'CZ': {
        this.state.zoom = storyNumber(args, 0, 1);
        this.emit({ type: 'camera', x: this.state.cameraX, zoom: this.state.zoom });
        break;
      }
      case 'ED':
      case 'END': {
        this.state.ended = true;
        this.emit({ type: 'end' });
        break;
      }
      case 'EF': {
        const color                 = storyNumber(args, 0, 0) === 0 ? 'white' : 'black';
        const direction = storyNumber(args, 1, 0) !== 0 ? 'out' : 'in';
        const ticks = Math.max(0, Math.trunc(storyNumber(args, 2, 0)));
        const current = this.state.fade.color === color ? this.state.fade.alpha : 0;
        const from = direction === 'out' ? current : current > 0 ? current : 1;
        const to = direction === 'out' ? 1 : 0;
        this.state.fade = {
          active: ticks > 0,
          color,
          direction,
          duration: ticks,
          elapsed: 0,
          from,
          to,
          alpha: from,
        };
        if (ticks === 0) {
          this.state.fade.alpha = to;
        } else {
          this.state.blockingTicks += ticks;
        }
        this.emit({ type: 'fade', color, direction, ticks });
        break;
      }
      case 'FC': {
        const slot = storyNumber(args, 0);
        const characterNo = storyNumber(args, 1, -1);
        const expression = storyNumber(args, 2, 0);
        const position = this.state.slotPositions[slot] ?? { x: 12, y: slot === 4 ? 340 : 48, mode: 0 };
        this.state.slotPositions[slot] = position;
        this.state.faces[slot] = {
          slot,
          characterNo,
          expression,
          visible: characterNo >= 0,
          x: position.x,
          y: position.y,
          mode: position.mode,
        };
        this.emit({ type: 'face', slot, characterNo, expression });
        break;
      }
      case 'FD': {
        this.state.faces = {};
        this.emit({ type: 'faceClear', slot: -1 });
        break;
      }
      case 'FG': {
        this.state.effects.push(`FG ${node.rawArgs}`.trim());
        break;
      }
      case 'FS': {
        const slot = storyNumber(args, 0, -1);
        if (slot < 0) {
          this.state.faces = {};
        } else {
          delete this.state.faces[slot];
        }
        this.emit({ type: 'faceClear', slot });
        break;
      }
      case 'FW': {
        this.state.effects.push(`FW ${node.rawArgs}`.trim());
        break;
      }
      case 'GB': {
        const id = storyNumber(args, 0);
        this.state.backgroundId = id;
        this.state.backgroundFrame = 0;
        this.emit({ type: 'background', id });
        break;
      }
      case 'GF': {
        this.state.backgroundFrame += 1;
        break;
      }
      case 'GI': {
        const id = storyNumber(args, 0);
        this.state.backgroundInfoId = id;
        this.emit({ type: 'backgroundInfo', id });
        break;
      }
      case 'GW':
      case 'WS':
      case 'YS': {
        this.state.effects.push(`${node.opcode} ${node.rawArgs}`.trim());
        break;
      }
      case 'MC': {
        this.state.messageVisible = storyNumber(args, 0, 0) === 1;
        if (!this.state.messageVisible) {
          this.state.dialogue = null;
          this.state.waitingForAdvance = false;
        }
        break;
      }
      case 'MD':
      case 'XM': {
        this.currentSpeakerSlot = storyNumber(args, 0, this.currentSpeakerSlot);
        this.state.messageVisible = true;
        break;
      }
      case 'MX': {
        const slot = storyNumber(args, 0);
        this.state.fontScale[slot] = storyNumber(args, 1, 100);
        break;
      }
      case 'QE': {
        this.state.shake = { active: false, intensity: 0, remaining: 0 };
        this.emit({ type: 'quake', active: false, intensity: 0 });
        break;
      }
      case 'QS': {
        const intensity = storyNumber(args, 0, 8);
        this.state.shake = { active: true, intensity, remaining: Math.max(8, Math.abs(intensity)) };
        this.emit({ type: 'quake', active: true, intensity });
        break;
      }
      case 'SE': {
        const name = node.rawTokens[0] ?? storyString(args, 0);
        this.state.lastSe = { name, tick: this.state.tick };
        this.emit({ type: 'se', name });
        break;
      }
      case 'SW': {
        const ticks = Math.max(0, Math.trunc(storyNumber(args, 0, 0)));
        this.state.blockingTicks += ticks;
        break;
      }
      case 'TS': {
        this.state.battleReady = true;
        this.emit({ type: 'battleReady' });
        break;
      }
      case 'WD': {
        this.state.window.visible = true;
        this.state.window.alphaTarget = 1;
        this.state.window.alpha = 1;
        this.state.window.growTicks = 15;
        this.state.window.growRemaining = 15;
        this.state.window.openProgress = 0;
        this.emit({ type: 'window', visible: true, index: this.state.window.index });
        break;
      }
      case 'WI': {
        const slot = storyNumber(args, 0);
        const x = storyNumber(args, 1);
        const y = storyNumber(args, 2);
        const mode = storyNumber(args, 3, 0);
        this.state.slotPositions[slot] = { x, y, mode };
        const face = this.state.faces[slot];
        if (face) {
          face.x = x;
          face.y = y;
          face.mode = mode;
        }
        this.emit({ type: 'position', slot, x, y, mode });
        break;
      }
      case 'WT': {
        const ticks = Math.max(0, Math.trunc(storyNumber(args, 0, 0)));
        this.state.blockingTicks += ticks;
        break;
      }
      case 'XH': {
        const flags = storyNumber(args, 0, 0);
        this.state.backgroundFlags = flags;
        this.emit({ type: 'backgroundFlags', flags });
        break;
      }
      case 'XP': {
        this.state.textSpeed = storyNumber(args, 0, 0);
        break;
      }
      case 'XR': {
        this.state.creditsRequested = true;
        this.state.creditsSpeed = storyNumber(args, 0, 75);
        this.emit({ type: 'credits', speed: this.state.creditsSpeed });
        break;
      }
      case 'XW': {
        const show = storyNumber(args, 0, 1) !== 0;
        const ticks = Math.max(0, Math.trunc(storyNumber(args, 1, 0)));
        const win = this.state.window;
        win.visible = true;
        win.alphaTarget = show ? 1 : 0;
        win.fadeFrom = win.alpha;
        win.fadeTicks = ticks;
        win.fadeElapsed = 0;
        if (ticks === 0) {
          win.alpha = win.alphaTarget;
          win.visible = show;
        }
        this.emit({ type: 'window', visible: show, index: win.index });
        break;
      }
      default: {
        this.state.effects.push(`${node.opcode} ${node.rawArgs}`.trim());
        break;
      }
    }
  }

  resolveFaceAsset(slot        )                       {
    if (!this.options.assets) return null;
    const face = this.state.faces[slot];
    if (!face) return null;
    return this.options.assets.faces.get(`${face.characterNo}:${face.expression}`) ?? null;
  }

  resolveNameAsset(slot        )                       {
    if (!this.options.assets) return null;
    const face = this.state.faces[slot];
    if (!face) return null;
    return this.options.assets.names.get(face.characterNo) ?? null;
  }

  resolveWindowAsset()                       {
    if (!this.options.assets) return null;
    return this.options.assets.windows.get(this.state.window.index) ?? null;
  }

  resolveSoundAsset(name        )                       {
    if (!this.options.assets) return null;
    return findStorySound(this.options.assets, name);
  }

  resolveBgmAsset()                       {
    if (!this.options.assets || this.state.bgmId === null) return null;
    return this.options.assets.music.get(this.state.bgmId) ?? null;
  }

  resolveBackgroundAsset()                       {
    if (!this.options.assets || this.state.backgroundId === null) return null;
    return this.options.assets.backgrounds.get(this.state.backgroundId) ?? null;
  }

  snapshot()             {
    return {
      ...this.state,
      dialogue: this.state.dialogue ? { ...this.state.dialogue, lines: [...this.state.dialogue.lines] } : null,
      faces: Object.fromEntries(Object.entries(this.state.faces).map(([slot, face]) => [slot, { ...face }])),
      window: { ...this.state.window },
      fade: { ...this.state.fade },
      shake: { ...this.state.shake },
      effects: [...this.state.effects],
      history: this.state.history.map((entry) => ({ slot: entry.slot, lines: [...entry.lines] })),
    };
  }
}

                                   
                
                      
                     
                     
                       
                         
                       
                     
                      
                  
 

                                       
                         
                      
                     
 

export class ArcadeSession {
  tables                ;
  tableIndex        ;
  table            ;
  battles                    ;
  cursor        ;

  constructor(options                      ) {
    if (!options.tables || options.tables.tables.length === 0) {
      throw new RangeError('arcade table file has no tables');
    }
    this.tables = options.tables;
    const count = options.tables.tables.length;
    let selected = options.tableIndex;
    if (selected === undefined) {
      const rng = options.rng ?? Math.random;
      const value = rng();
      if (!Number.isFinite(value)) {
        throw new RangeError('arcade rng must return a finite number');
      }
      selected = Math.floor(Math.max(0, Math.min(0.999999999, value)) * count);
    }
    if (!Number.isInteger(selected) || selected < 0 || selected >= count) {
      throw new RangeError(`arcade table index ${String(selected)} is out of range 0..${count - 1}`);
    }
    this.tableIndex = selected;
    this.table = options.tables.tables[selected] ;
    this.battles = this.table.stages.map((row, index) => ({
      index,
      stageNumber: index + 1,
      row,
      opponentNo: row.characterNo,
      backgroundNo: row.bgNo,
      infiniteGauge: row.infiniteGauge,
      reserveFlags: row.reserveFlags,
      scriptFlag: row.scriptFlag,
      cameraMove: row.cameraMove,
      comment: row.comment,
    }));
    this.cursor = 0;
  }

  get current()                          {
    return this.battles[this.cursor] ?? null;
  }

  get complete()          {
    return this.cursor >= this.battles.length;
  }

  get progress()                                                          {
    return {
      current: Math.min(this.cursor + 1, this.battles.length),
      total: this.battles.length,
      stageNumber: this.current?.stageNumber ?? this.battles.length,
    };
  }

  advance()                          {
    if (this.cursor < this.battles.length) {
      this.cursor += 1;
    }
    return this.current;
  }

  seek(index        )                          {
    if (!Number.isInteger(index) || index < 0 || index > this.battles.length) {
      throw new RangeError(`invalid arcade battle index ${index}`);
    }
    this.cursor = index;
    return this.current;
  }

  reset()                          {
    this.cursor = 0;
    return this.current;
  }
}

export function createArcadeSession(options                      )                {
  return new ArcadeSession(options);
}

export function arcadeTableKey(character                                               , variant                                      = 'arcade')         {
  if (variant === 'bossRush') return 'boss_rash';
  if (variant === 'shikiBoss') return 'shiki_boss';
  return character.storyTableKey ?? character.key;
}

export function arcadeStartScriptCandidates(
  characterKey        ,
  variant                                      = 'arcade',
)           {
  if (variant === 'bossRush') {
    return ['boss_rash_start00', `${characterKey}_start`];
  }
  if (variant === 'shikiBoss') {
    return ['shiki_boss_start', `${characterKey}_start`];
  }
  return [`${characterKey}_start`];
}

export function arcadeStageScriptCandidates(
  characterKey        ,
  plan                  ,
  variant                                      = 'arcade',
)           {
  const candidates           = [];
  if (variant === 'bossRush') {
    if (plan.stageNumber <= 3) {
      candidates.push(`boss_rash_start${String(plan.stageNumber - 1).padStart(2, '0')}`);
    }
    if (plan.scriptFlag >= 0) {
      candidates.push(`boss_rash${String(plan.stageNumber).padStart(2, '0')}`);
    }
    return candidates;
  }
  if (variant === 'shikiBoss') {
    if (plan.scriptFlag >= 0) {
      candidates.push(
        `shiki_boss_rash${String(plan.stageNumber).padStart(2, '0')}`,
        `${characterKey}_rash${String(plan.stageNumber).padStart(2, '0')}`,
      );
    }
    return candidates;
  }
  if (plan.scriptFlag >= 0) {
    const stage = String(plan.stageNumber).padStart(2, '0');
    candidates.push(`${characterKey}${stage}`, `${characterKey}${stage}_1`);
  }
  return candidates;
}

export function arcadeEndingScriptCandidates(
  characterKey        ,
  variant                                      = 'arcade',
)           {
  if (variant === 'shikiBoss') {
    return ['shiki_boss_end', `${characterKey}_ending`];
  }
  if (variant === 'bossRush') {
    return ['boss_rash_end'];
  }
  if (characterKey === 'ries') {
    return ['ries_ending', 'riesEX_ending'];
  }
  if (characterKey === 'neco') {
    return ['necoEx_ending', 'neco_ending'];
  }
  return [`${characterKey}_ending`];
}

export function arcadeWinQuoteCandidates(
  character                                             ,
)           {
  const candidates = [`${character.winQuoteKey}_win`, `${character.key}_win`];
  return [...new Set(candidates)];
}
