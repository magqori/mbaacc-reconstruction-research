import {
  BinaryReader,
  bytesEqual,
  readU32LE,
  toUint8Array,
                 
} from './binary.js';
import { decodeCStringAscii, decodeCStringCp932 } from './encoding.js';
import {
  ScriptStepper,
  flattenInstructions,
  requireOpcodeSchema,
                    
                     
                        
                         
                  
                             
} from './script-ir.js';

export const HA6_MAGIC = 'Hantei6DataFile';
export const HA6_HEADER_COUNT_OFFSET = 0x24;
export const HA6_ENTRIES_OFFSET = 0x28;

                            
                
             
                 
                    
                        
                        
                    
                                 
                                    
 

                          
              
                 
                        
                                 
                       
                               
                    
                        
 

                                
                       
                               
                                      
                               
 

function readTag(reader              , context               )   
              
                 
                       
  {
  const offset = reader.offset;
  const raw = reader.readBytes(4);
  let tag = '';
  for (let index = 0; index < raw.length; index += 1) {
    const value = raw[index];
    if (value < 0x20 || value > 0x7e) {
      throw new Error(
        `non-ASCII ${context} opcode 0x${Array.from(raw, (byte) => byte.toString(16).padStart(2, '0')).join('')} at offset 0x${offset.toString(16)}`,
      );
    }
    tag += String.fromCharCode(value);
  }
  const schema = requireOpcodeSchema(context, tag, offset);
  return { tag, offset, schema };
}

function makeInstruction(
  context               ,
  tag        ,
  offset        ,
  operandOffset        ,
  operand            ,
  fields                                  ,
  children                     ,
  endOffset        ,
  schema              ,
)                    {
  return {
    tag,
    context,
    offset,
    operandOffset,
    operandLength: operand.length,
    operandEnd: operandOffset + operand.length,
    endOffset,
    operand,
    fields,
    children,
    observedInRetail: schema.observedInRetail,
    engineAddress: schema.engineAddress,
  };
}

function readU32List(reader              , tag        , offset        , count        )           {
  if (count > Math.floor(reader.remaining / 4)) {
    throw new RangeError(
      `truncated ${tag} array at offset 0x${offset.toString(16)}: declares ${count} u32 values`,
    );
  }
  const values           = [];
  for (let index = 0; index < count; index += 1) {
    values.push(reader.u32());
  }
  return values;
}

function decodeFixedFields(
  reader              ,
  schema              ,
  context               ,
  tag        ,
  offset        ,
)                                   {
  const fields                                   = {};
  switch (schema.encoding) {
    case 'none':
      return fields;
    case 'u8':
      fields.value = reader.u8();
      return fields;
    case 'u32':
      fields.value = reader.u32();
      return fields;
    case 'f32':
      fields.value = reader.f32();
      return fields;
    case 'i32-pair':
      fields.x = reader.i32();
      fields.y = reader.i32();
      return fields;
    case 'f32-pair':
      fields.x = reader.f32();
      fields.y = reader.f32();
      return fields;
    case 'u32-pair': {
      fields.values = [reader.u32(), reader.u32()];
      return fields;
    }
    case 'u16-quad': {
      const values           = [];
      for (let index = 0; index < 4; index += 1) {
        values.push(reader.u16());
      }
      fields.values = values;
      return fields;
    }
    case 'u32-triple':
      fields.values = [reader.u32(), reader.u32(), reader.u32()];
      return fields;
    case 'u32-quad':
      fields.values = [reader.u32(), reader.u32(), reader.u32(), reader.u32()];
      return fields;
    case 'u32-quint': {
      const values           = [];
      for (let index = 0; index < 5; index += 1) {
        values.push(reader.u32());
      }
      fields.values = values;
      return fields;
    }
    case 'u32-index-pair':
      fields.index = reader.u32();
      fields.sourceIndex = reader.u32();
      return fields;
    case 'u32-index-quad':
      fields.index = reader.u32();
      fields.values = [reader.u32(), reader.u32(), reader.u32(), reader.u32()];
      return fields;
    case 'bytes32': {
      const value = reader.readBytes(32);
      fields.bytes = value;
      return fields;
    }
    case 'name32': {
      const raw = reader.readBytes(32);
      fields.rawName = raw;
      fields.name = decodeCStringCp932(raw, 0, raw.length).trim();
      return fields;
    }
    case 'as-ast0': {
      const byte0 = reader.u32();
      const word2 = reader.u32();
      const word4 = reader.u32();
      const word6 = reader.u32();
      const word8 = reader.u32();
      const float0 = reader.f32();
      const float1 = reader.f32();
      fields.byte0 = byte0 & 0xff;
      fields.word2 = word2 & 0xffff;
      fields.word4 = word4 & 0xffff;
      fields.word6 = word6 & 0xffff;
      fields.word8 = word8 & 0xffff;
      fields.floats = [float0, float1];
      return fields;
    }
    default:
      throw new Error(
        `unsupported fixed operand encoding ${schema.encoding} for ${context}:${tag} at 0x${offset.toString(16)}`,
      );
  }
}

function parseContextBlock(
  reader              ,
  context               ,
  endTag        ,
)                      {
  const children                      = [];
  while (true) {
    if (reader.remaining < 4) {
      throw new Error(
        `missing ${endTag} terminator for ${context} block at offset 0x${reader.offset.toString(16)}`,
      );
    }
    const { tag, offset, schema } = readTag(reader, context);
    const operandStart = reader.offset;
    let fields                                  ;
    if (schema.encoding === 'u32-array') {
      const count = reader.u32();
      const values = readU32List(reader, tag, offset, count);
      fields = { count, values };
    } else {
      fields = decodeFixedFields(reader, schema, context, tag, offset);
    }
    const operandEnd = reader.offset;
    const operand = reader.bytes.subarray(operandStart, operandEnd);
    const node = makeInstruction(context, tag, offset, operandStart, operand, fields, [], operandEnd, schema);
    children.push(node);
    if (tag === endTag) {
      return children;
    }
  }
}

function parseStateInstruction(reader              )                    {
  if (reader.remaining < 4) {
    throw new Error(`missing state tag or FEND at offset 0x${reader.offset.toString(16)}`);
  }
  const { tag, offset, schema } = readTag(reader, 'state');
  if (tag === 'FSTR') {
    throw new Error(`unexpected nested FSTR at offset 0x${offset.toString(16)}`);
  }
  const operandStart = reader.offset;
  const fields = decodeFixedFields(reader, schema, 'state', tag, offset);
  const operandEnd = reader.offset;
  const operand = reader.bytes.subarray(operandStart, operandEnd);
  let children                      = [];
  if (tag === 'EFST') {
    children = parseContextBlock(reader, 'ef', 'EFED');
  } else if (tag === 'IFST') {
    children = parseContextBlock(reader, 'if', 'IFED');
  } else if (tag === 'AFST') {
    children = parseContextBlock(reader, 'af', 'AFED');
  } else if (tag === 'ASST') {
    children = parseContextBlock(reader, 'as', 'ASED');
  } else if (tag === 'ATST') {
    children = parseContextBlock(reader, 'at', 'ATED');
  }
  return makeInstruction(
    'state',
    tag,
    offset,
    operandStart,
    operand,
    fields,
    children,
    reader.offset,
    schema,
  );
}

function parseStateBlock(reader              )                    {
  if (reader.remaining < 4) {
    throw new Error(`missing FSTR state block at offset 0x${reader.offset.toString(16)}`);
  }
  const { tag, offset, schema } = readTag(reader, 'state');
  if (tag !== 'FSTR') {
    throw new Error(`expected FSTR state block at offset 0x${offset.toString(16)}, got ${tag}`);
  }
  const operandStart = reader.offset;
  const operand = reader.bytes.subarray(operandStart, operandStart);
  const children                      = [];
  while (true) {
    if (reader.remaining < 4) {
      throw new Error(`missing FEND terminator for FSTR at offset 0x${offset.toString(16)}`);
    }
    const child = parseStateInstruction(reader);
    children.push(child);
    if (child.tag === 'FEND') {
      break;
    }
  }
  return makeInstruction(
    'state',
    'FSTR',
    offset,
    operandStart,
    operand,
    {},
    children,
    reader.offset,
    schema,
  );
}

function parseStateBlocks(reader              , count        )                      {
  const blocks                      = [];
  for (let index = 0; index < count; index += 1) {
    blocks.push(parseStateBlock(reader));
  }
  return blocks;
}

function readLengthPrefixedBytes(
  reader              ,
  tag        ,
  offset        ,
)                                   {
  const length = reader.u32();
  if (length > reader.remaining) {
    throw new RangeError(
      `truncated ${tag} operand at offset 0x${offset.toString(16)}: declares ${length} bytes`,
    );
  }
  const data = reader.readBytes(length);
  const text = decodeCStringCp932(data, 0, data.length).trim();
  if (tag === 'PTT2') {
    return { length, data, name: text };
  }
  return { length, data, text };
}

function readPds2Operand(
  reader              ,
  offset        ,
)                                   {
  const bodyLength = reader.u32();
  if (bodyLength > 32) {
    throw new RangeError(
      `PDS2 body length ${bodyLength} at offset 0x${offset.toString(16)} exceeds the engine's 32-byte buffer`,
    );
  }
  const body = reader.readBytes(bodyLength);
  const padded = new Uint8Array(32);
  padded.set(body);
  const view = new DataView(padded.buffer);
  const words           = [];
  for (let index = 0; index < 8; index += 1) {
    words.push(view.getUint32(index * 4, true));
  }
  return {
    bodyLength,
    body,
    words,
    stateBlockCount: words[0],
  };
}

function parsePstrChildren(reader              )                      {
  const instructions                      = [];
  while (true) {
    if (reader.remaining < 4) {
      throw new Error(`missing PEND terminator at offset 0x${reader.offset.toString(16)}`);
    }
    const { tag, offset, schema } = readTag(reader, 'pstr');
    const operandStart = reader.offset;
    let fields                                  ;
    let stateBlockCount = 0;
    if (tag === 'PDS2') {
      fields = readPds2Operand(reader, offset);
      stateBlockCount = Number(fields.stateBlockCount);
    } else if (tag === 'PDST') {
      const count = reader.u32();
      fields = { count };
      stateBlockCount = count;
    } else if (tag === 'PTT2' || tag === 'PTCN') {
      fields = readLengthPrefixedBytes(reader, tag, offset);
    } else {
      fields = decodeFixedFields(reader, schema, 'pstr', tag, offset);
    }
    const operandEnd = reader.offset;
    const operand = reader.bytes.subarray(operandStart, operandEnd);
    const children = stateBlockCount > 0 ? parseStateBlocks(reader, stateBlockCount) : [];
    const instruction = makeInstruction(
      'pstr',
      tag,
      offset,
      operandStart,
      operand,
      fields,
      children,
      reader.offset,
      schema,
    );
    instructions.push(instruction);
    if (tag === 'PEND') {
      return instructions;
    }
  }
}

export function parseHa6(input           )          {
  const bytes = toUint8Array(input);
  if (bytes.length < HA6_ENTRIES_OFFSET || !bytesEqual(bytes, 0, HA6_MAGIC)) {
    throw new Error('invalid HA6 header');
  }
  if (!bytesEqual(bytes, 0x20, '_STR')) {
    throw new Error('missing HA6 _STR header marker');
  }
  const declaredCount = readU32LE(bytes, HA6_HEADER_COUNT_OFFSET);
  const header = decodeCStringAscii(bytes, 0, 32);
  const startSchema = requireOpcodeSchema('ha6', '_STR', 0x20);
  const startMarker = makeInstruction(
    'ha6',
    '_STR',
    0x20,
    0x24,
    bytes.subarray(0x24, 0x24),
    {},
    [],
    0x24,
    startSchema,
  );
  const reader = new BinaryReader(bytes, HA6_ENTRIES_OFFSET);
  const records              = [];
  let endMarker                           = null;

  while (true) {
    if (reader.remaining < 4) {
      throw new Error(`missing HA6 _END marker at offset 0x${reader.offset.toString(16)}`);
    }
    const { tag, offset, schema } = readTag(reader, 'ha6');
    if (tag === '_END') {
      const operandStart = reader.offset;
      const operand = reader.bytes.subarray(operandStart, operandStart);
      endMarker = makeInstruction('ha6', '_END', offset, operandStart, operand, {}, [], reader.offset, schema);
      if (reader.remaining !== 0) {
        throw new Error(`unexpected ${reader.remaining} trailing bytes after HA6 _END at offset 0x${offset.toString(16)}`);
      }
      break;
    }
    if (tag !== 'PSTR') {
      throw new Error(`expected PSTR or _END at offset 0x${offset.toString(16)}, got ${tag}`);
    }
    const operandStart = reader.offset;
    const id = reader.u32();
    const operandEnd = reader.offset;
    const operand = reader.bytes.subarray(operandStart, operandEnd);
    const children = parsePstrChildren(reader);
    const endOffset = reader.offset;
    const instruction = makeInstruction(
      'ha6',
      'PSTR',
      offset,
      operandStart,
      operand,
      { id },
      children,
      endOffset,
      schema,
    );
    const contentOffset = offset + 8;
    const pendOffset = children.length > 0 ? children[children.length - 1].offset : endOffset;
    const contentLength = pendOffset - contentOffset;
    records.push({
      index: records.length,
      id,
      offset,
      endOffset,
      contentOffset,
      contentLength,
      nonempty: contentLength > 0,
      instruction,
      instructions: children,
    });
  }

  if (!endMarker) {
    throw new Error('missing HA6 _END marker');
  }
  const nonemptyCount = records.reduce((count, record) => count + (record.nonempty ? 1 : 0), 0);
  return {
    kind: 'ha6',
    header,
    declaredCount,
    startMarker,
    records,
    endMarker,
    endOffset: endMarker.endOffset,
    nonemptyCount,
  };
}

export function isPrintableText(text        )          {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) {
      return false;
    }
  }
  return true;
}

export function extractHa6Names(ha6         )           {
  const names           = [];
  for (const instruction of flattenInstructions(ha6.records.map((record) => record.instruction))) {
    if (instruction.tag !== 'PTT2') {
      continue;
    }
    const name = instruction.fields.name;
    if (typeof name === 'string' && name && isPrintableText(name)) {
      names.push(name);
    }
  }
  return names;
}

export function resolveHa6Records(file         )                {
  const byId = new Map                   ();
  const history = new Map                     ();
  for (const record of file.records) {
    byId.set(record.id, record);
    const list = history.get(record.id);
    if (list) {
      list.push(record);
    } else {
      history.set(record.id, [record]);
    }
  }
  const overrides = new Map                     ();
  let duplicateRecordCount = 0;
  for (const [id, list] of history) {
    if (list.length > 1) {
      overrides.set(id, list);
      duplicateRecordCount += list.length - 1;
    }
  }
  return {
    records: Array.from(byId.values()),
    byId,
    overrides,
    duplicateRecordCount,
  };
}

export function mergeHa6Layers(files                    )          {
  const layers = files.filter((file)                  => Boolean(file));
  if (layers.length === 0) {
    throw new RangeError('mergeHa6Layers requires at least one HA6 layer');
  }
  if (layers.length === 1) return layers[0] ;
  const byId = new Map                   ();
  for (const file of layers) {
    for (const record of file.records) {
      if (!record.nonempty) continue;
      const hasFrames = record.instructions.some((instruction) => instruction.tag === 'PDS2');
      if (hasFrames || !byId.has(record.id)) byId.set(record.id, record);
    }
  }
  const records = [...byId.values()].sort((left, right) => left.id - right.id);
  return {
    ...layers[0] ,
    records,
    nonemptyCount: records.length,
  };
}

export function flattenHa6Instructions(file         )                      {
  const roots                      = [file.startMarker];
  for (const record of file.records) {
    roots.push(record.instruction);
  }
  roots.push(file.endMarker);
  return flattenInstructions(roots);
}

export function createHa6Stepper(file         )                {
  const steps               = [];
  const append = (instructions                              , recordIndex        , recordKey        )       => {
    for (const instruction of flattenInstructions(instructions)) {
      steps.push({
        instruction,
        recordIndex,
        recordKey,
        fileOrder: steps.length,
      });
    }
  };
  append([file.startMarker], -1, '_STR');
  for (const record of file.records) {
    append([record.instruction], record.index, `PSTR:${record.id}@${record.index}`);
  }
  append([file.endMarker], -1, '_END');
  return new ScriptStepper(steps);
}

function validateStateBlock(
  block                   ,
  record           ,
  issues                         ,
)       {
  const children = block.children;
  if (children.length === 0 || children[children.length - 1].tag !== 'FEND') {
    issues.push({
      code: 'state-missing-fend',
      message: `FSTR at 0x${block.offset.toString(16)} does not end with FEND`,
      offset: block.offset,
      recordIndex: record.index,
    });
  }
  let afCount = 0;
  let asstCount = 0;
  let assmCount = 0;
  let atCount = 0;
  let fsnaCount = 0;
  let fsnaNonZero = false;
  for (const child of children) {
    if (child.tag === 'AFST') {
      afCount += 1;
    } else if (child.tag === 'ASST') {
      asstCount += 1;
    } else if (child.tag === 'ASSM') {
      assmCount += 1;
    } else if (child.tag === 'ATST') {
      atCount += 1;
    } else if (child.tag === 'FSNA') {
      fsnaCount += 1;
      if (Number(child.fields.value) !== 0) {
        fsnaNonZero = true;
      }
    }
  }
  if (afCount !== 1) {
    issues.push({
      code: 'state-af-count',
      message: `FSTR at 0x${block.offset.toString(16)} has ${afCount} AFST blocks (expected 1)`,
      offset: block.offset,
      recordIndex: record.index,
    });
  }
  if (asstCount + assmCount !== 1) {
    issues.push({
      code: 'state-as-count',
      message: `FSTR at 0x${block.offset.toString(16)} has ${asstCount} ASST and ${assmCount} ASSM (expected exactly one)`,
      offset: block.offset,
      recordIndex: record.index,
    });
  }
  if ((atCount > 0) !== fsnaNonZero) {
    issues.push({
      code: 'state-at-fsna',
      message: `FSTR at 0x${block.offset.toString(16)} has ${atCount} ATST blocks and ${fsnaCount} FSNA fields (nonzero=${fsnaNonZero})`,
      offset: block.offset,
      recordIndex: record.index,
    });
  }
}

export function validateHa6(file         )                          {
  const issues                          = [];
  if (file.declaredCount !== file.records.length) {
    issues.push({
      code: 'declared-count-mismatch',
      message: `HA6 declares ${file.declaredCount} records but contains ${file.records.length}`,
      offset: HA6_HEADER_COUNT_OFFSET,
    });
  }
  let expectedOffset = HA6_ENTRIES_OFFSET;
  for (const record of file.records) {
    if (record.offset !== expectedOffset) {
      issues.push({
        code: 'record-offset-gap',
        message: `PSTR ${record.index} starts at 0x${record.offset.toString(16)}, expected 0x${expectedOffset.toString(16)}`,
        offset: record.offset,
        recordIndex: record.index,
      });
    }
    expectedOffset = record.endOffset;
    if (record.instructions.length === 0 || record.instructions[record.instructions.length - 1].tag !== 'PEND') {
      issues.push({
        code: 'record-missing-pend',
        message: `PSTR ${record.index} does not end with PEND`,
        offset: record.offset,
        recordIndex: record.index,
      });
    }
    for (const instruction of flattenInstructions(record.instructions)) {
      if (instruction.context === 'pstr' && instruction.tag === 'PDS2') {
        const declared = Number(instruction.fields.stateBlockCount);
        const actual = instruction.children.length;
        if (actual !== declared) {
          issues.push({
            code: 'pds2-state-count-mismatch',
            message: `PDS2 at 0x${instruction.offset.toString(16)} declares ${declared} state blocks but contains ${actual}`,
            offset: instruction.offset,
            recordIndex: record.index,
          });
        }
      } else if (instruction.context === 'pstr' && instruction.tag === 'PDST') {
        const declared = Number(instruction.fields.count);
        const actual = instruction.children.length;
        if (actual !== declared) {
          issues.push({
            code: 'pdst-state-count-mismatch',
            message: `PDST at 0x${instruction.offset.toString(16)} declares ${declared} state blocks but contains ${actual}`,
            offset: instruction.offset,
            recordIndex: record.index,
          });
        }
      } else if (instruction.context === 'state' && instruction.tag === 'FSTR') {
        validateStateBlock(instruction, record, issues);
      }
    }
  }
  if (file.endMarker.offset !== expectedOffset) {
    issues.push({
      code: 'end-offset-gap',
      message: `_END starts at 0x${file.endMarker.offset.toString(16)}, expected 0x${expectedOffset.toString(16)}`,
      offset: file.endMarker.offset,
    });
  }
  return issues;
}

