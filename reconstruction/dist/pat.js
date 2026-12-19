import { BinaryReader, bytesEqual, toUint8Array,                } from './binary.js';
import { decodeCStringAscii, decodeCStringCp932 } from './encoding.js';
import {
  ScriptStepper,
  flattenInstructions,
  requireOpcodeSchema,
                    
                     
                        
                         
                  
                             
} from './script-ir.js';

export const PAT_MAGIC = 'PAniDataFile';
export const PAT_HEADER_SIZE = 32;
export const PAT_PATTERN_NAME_SIZE = 32;

                                                     

                            
                
                      
                      
                 
                    
                                 
                                    
 

                               
             
                 
                                 
                                    
 

                             
               
                 
                     
                
                       
                                 
                             
                    
 

                            
               
                
                      
                    
                                    
 

                             
               
                
                       
                             
                       
                        
                              
                                 
                               
                    
                                    
 

                          
              
                 
                                 
                       
                         
                       
                         
                               
                    
 

                                
                       
                                
                                      
                               
 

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

function readPgTextureFields(
  reader              ,
  tag        ,
  offset        ,
)                                   {
  const width = reader.u32();
  const height = reader.u32();
  const bitsPerPixel = reader.u32();
  const bytesPerPixel = bitsPerPixel >>> 3;
  const pixelDataLength = bytesPerPixel * width * height;
  if (!Number.isSafeInteger(pixelDataLength) || pixelDataLength < 0) {
    throw new RangeError(
      `${tag} pixel payload size overflows safe integer range at offset 0x${offset.toString(16)}`,
    );
  }
  if (pixelDataLength > reader.remaining) {
    throw new RangeError(
      `truncated ${tag} pixel payload at offset 0x${offset.toString(16)}: expected ${pixelDataLength} bytes`,
    );
  }
  const pixelDataOffset = reader.offset;
  const pixelData = reader.readBytes(pixelDataLength);
  return {
    width,
    height,
    bitsPerPixel,
    pixelDataLength,
    pixelDataOffset,
    pixelData,
  };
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
    case 'u32-pair':
      fields.values = [reader.u32(), reader.u32()];
      return fields;
    case 'u32-quad':
      fields.values = [reader.u32(), reader.u32(), reader.u32(), reader.u32()];
      return fields;
    case 'name32': {
      const raw = reader.readBytes(PAT_PATTERN_NAME_SIZE);
      fields.rawName = raw;
      fields.name = decodeCStringCp932(raw, 0, raw.length).trim();
      return fields;
    }
    case 'pgtexture':
      return readPgTextureFields(reader, tag, offset);
    default:
      throw new Error(
        `unsupported PAT operand encoding ${schema.encoding} for ${context}:${tag} at 0x${offset.toString(16)}`,
      );
  }
}

function parsePrstChildren(reader              )                      {
  const instructions                      = [];
  while (true) {
    if (reader.remaining < 4) {
      throw new Error(`missing PRED terminator at offset 0x${reader.offset.toString(16)}`);
    }
    const { tag, offset, schema } = readTag(reader, 'prst');
    const operandStart = reader.offset;
    const fields = decodeFixedFields(reader, schema, 'prst', tag, offset);
    if (tag === 'PRID' && typeof fields.value === 'number') {
      fields.id = fields.value;
    }
    const operandEnd = reader.offset;
    const operand = reader.bytes.subarray(operandStart, operandEnd);
    const instruction = makeInstruction(
      'prst',
      tag,
      offset,
      operandStart,
      operand,
      fields,
      [],
      operandEnd,
      schema,
    );
    instructions.push(instruction);
    if (tag === 'PRED') {
      return instructions;
    }
  }
}

function parsePstChildren(reader              )                      {
  const instructions                      = [];
  while (true) {
    if (reader.remaining < 4) {
      throw new Error(`missing P_ED terminator at offset 0x${reader.offset.toString(16)}`);
    }
    const { tag, offset, schema } = readTag(reader, 'p_st');
    const operandStart = reader.offset;
    if (tag === 'PRST') {
      const id = reader.u32();
      const operandEnd = reader.offset;
      const operand = reader.bytes.subarray(operandStart, operandEnd);
      const children = parsePrstChildren(reader);
      const instruction = makeInstruction(
        'p_st',
        'PRST',
        offset,
        operandStart,
        operand,
        { id },
        children,
        reader.offset,
        schema,
      );
      instructions.push(instruction);
      continue;
    }
    const fields = decodeFixedFields(reader, schema, 'p_st', tag, offset);
    const operandEnd = reader.offset;
    const operand = reader.bytes.subarray(operandStart, operandEnd);
    const instruction = makeInstruction(
      'p_st',
      tag,
      offset,
      operandStart,
      operand,
      fields,
      [],
      operandEnd,
      schema,
    );
    instructions.push(instruction);
    if (tag === 'P_ED') {
      return instructions;
    }
  }
}

function parsePpstChildren(reader              )                      {
  const instructions                      = [];
  while (true) {
    if (reader.remaining < 4) {
      throw new Error(`missing PPED terminator at offset 0x${reader.offset.toString(16)}`);
    }
    const { tag, offset, schema } = readTag(reader, 'ppst');
    const operandStart = reader.offset;
    const fields = decodeFixedFields(reader, schema, 'ppst', tag, offset);
    const operandEnd = reader.offset;
    const operand = reader.bytes.subarray(operandStart, operandEnd);
    const instruction = makeInstruction(
      'ppst',
      tag,
      offset,
      operandStart,
      operand,
      fields,
      [],
      operandEnd,
      schema,
    );
    instructions.push(instruction);
    if (tag === 'PPED') {
      return instructions;
    }
  }
}

function parsePgstChildren(reader              )                      {
  const instructions                      = [];
  while (true) {
    if (reader.remaining < 4) {
      throw new Error(`missing PGED terminator at offset 0x${reader.offset.toString(16)}`);
    }
    const { tag, offset, schema } = readTag(reader, 'pgst');
    const operandStart = reader.offset;
    const fields = decodeFixedFields(reader, schema, 'pgst', tag, offset);
    const operandEnd = reader.offset;
    const operand = reader.bytes.subarray(operandStart, operandEnd);
    const instruction = makeInstruction(
      'pgst',
      tag,
      offset,
      operandStart,
      operand,
      fields,
      [],
      operandEnd,
      schema,
    );
    instructions.push(instruction);
    if (tag === 'PGED') {
      return instructions;
    }
  }
}

function stringField(instruction                               )         {
  if (!instruction || typeof instruction.fields.name !== 'string') {
    return '';
  }
  return instruction.fields.name;
}

function numberField(instruction                               )                {
  if (!instruction || typeof instruction.fields.value !== 'number') {
    return null;
  }
  return instruction.fields.value;
}

function derivePatterns(records                      )               {
  const patterns               = [];
  for (const record of records) {
    if (record.kind !== 'P_ST') {
      continue;
    }
    const nameInstructions = record.instructions.filter((instruction) => instruction.tag === 'PANM');
    const prstInstructions = record.instructions.filter((instruction) => instruction.tag === 'PRST');
    const subRecords                 = prstInstructions.map((instruction) => ({
      id: Number(instruction.fields.id),
      offset: instruction.offset,
      instruction,
      instructions: instruction.children,
    }));
    for (const panm of nameInstructions) {
      patterns.push({
        name: stringField(panm),
        offset: panm.offset,
        nameOffset: panm.operandOffset,
        index: patterns.length,
        patternIndex: record.recordIndex,
        instruction: panm,
        subRecords,
        record,
      });
    }
  }
  return patterns;
}

function deriveSprites(records                      )              {
  const sprites              = [];
  for (const record of records) {
    if (record.kind !== 'PPST') {
      continue;
    }
    const nameInstructions = record.instructions.filter((instruction) => instruction.tag === 'PPNM');
    const names = nameInstructions.length > 0 ? nameInstructions : [undefined];
    for (const nameInstruction of names) {
      sprites.push({
        name: stringField(nameInstruction),
        index: sprites.length,
        spriteIndex: record.recordIndex,
        record,
        instructions: record.instructions,
      });
    }
  }
  return sprites;
}

function deriveGraphics(records                      )               {
  const graphics               = [];
  for (const record of records) {
    if (record.kind !== 'PGST') {
      continue;
    }
    const nameInstruction = record.instructions.find((instruction) => instruction.tag === 'PGNM');
    const typeInstruction = record.instructions.find((instruction) => instruction.tag === 'PGTP');
    const textureInstruction = record.instructions.find((instruction) => instruction.tag === 'PGTX');
    const texture = textureInstruction?.fields;
    graphics.push({
      name: stringField(nameInstruction),
      index: graphics.length,
      graphicIndex: record.recordIndex,
      graphicType: numberField(typeInstruction),
      width: texture ? Number(texture.width) : null,
      height: texture ? Number(texture.height) : null,
      bitsPerPixel: texture ? Number(texture.bitsPerPixel) : null,
      pixelDataOffset: texture ? Number(texture.pixelDataOffset) : null,
      pixelData: texture && texture.pixelData instanceof Uint8Array ? texture.pixelData : null,
      record,
      instructions: record.instructions,
    });
  }
  return graphics;
}

export function parsePat(input           )          {
  const bytes = toUint8Array(input);
  if (bytes.length < PAT_HEADER_SIZE || !bytesEqual(bytes, 0, PAT_MAGIC)) {
    throw new Error('invalid PAT header');
  }
  if (!bytesEqual(bytes, PAT_HEADER_SIZE, '_STR')) {
    throw new Error('missing PAT _STR header marker');
  }
  const header = decodeCStringAscii(bytes, 0, PAT_HEADER_SIZE);
  const startSchema = requireOpcodeSchema('pat', '_STR', PAT_HEADER_SIZE);
  const startMarker = makeInstruction(
    'pat',
    '_STR',
    PAT_HEADER_SIZE,
    PAT_HEADER_SIZE + 4,
    bytes.subarray(PAT_HEADER_SIZE + 4, PAT_HEADER_SIZE + 4),
    {},
    [],
    PAT_HEADER_SIZE + 4,
    startSchema,
  );
  const reader = new BinaryReader(bytes, PAT_HEADER_SIZE + 4);
  const records              = [];
  let endMarker                           = null;

  while (true) {
    if (reader.remaining < 4) {
      throw new Error(`missing PAT _END marker at offset 0x${reader.offset.toString(16)}`);
    }
    const { tag, offset, schema } = readTag(reader, 'pat');
    if (tag === '_END') {
      const operandStart = reader.offset;
      const operand = reader.bytes.subarray(operandStart, operandStart);
      endMarker = makeInstruction('pat', '_END', offset, operandStart, operand, {}, [], reader.offset, schema);
      if (reader.remaining !== 0) {
        throw new Error(`unexpected ${reader.remaining} trailing bytes after PAT _END at offset 0x${offset.toString(16)}`);
      }
      break;
    }
    if (tag !== 'P_ST' && tag !== 'PPST' && tag !== 'PGST') {
      throw new Error(`expected P_ST, PPST, PGST, or _END at offset 0x${offset.toString(16)}, got ${tag}`);
    }
    const operandStart = reader.offset;
    const recordIndex = reader.u32();
    const operandEnd = reader.offset;
    const operand = reader.bytes.subarray(operandStart, operandEnd);
    let children                     ;
    if (tag === 'P_ST') {
      children = parsePstChildren(reader);
    } else if (tag === 'PPST') {
      children = parsePpstChildren(reader);
    } else {
      children = parsePgstChildren(reader);
    }
    const endOffset = reader.offset;
    const instruction = makeInstruction(
      'pat',
      tag,
      offset,
      operandStart,
      operand,
      { index: recordIndex },
      children,
      endOffset,
      schema,
    );
    records.push({
      index: records.length,
      kind: tag,
      recordIndex,
      offset,
      endOffset,
      instruction,
      instructions: children,
    });
  }

  if (!endMarker) {
    throw new Error('missing PAT _END marker');
  }
  return {
    kind: 'pat',
    header,
    startMarker,
    records,
    patterns: derivePatterns(records),
    sprites: deriveSprites(records),
    graphics: deriveGraphics(records),
    endMarker,
    endOffset: endMarker.endOffset,
  };
}

export function resolvePatRecords(file         )                {
  const byKey = new Map                   ();
  const history = new Map                     ();
  for (const record of file.records) {
    const key = `${record.kind}:${record.recordIndex}`;
    byKey.set(key, record);
    const list = history.get(key);
    if (list) {
      list.push(record);
    } else {
      history.set(key, [record]);
    }
  }
  const overrides = new Map                     ();
  let duplicateRecordCount = 0;
  for (const [key, list] of history) {
    if (list.length > 1) {
      overrides.set(key, list);
      duplicateRecordCount += list.length - 1;
    }
  }
  return {
    records: Array.from(byKey.values()),
    byKey,
    overrides,
    duplicateRecordCount,
  };
}

export function flattenPatInstructions(file         )                      {
  const roots                      = [file.startMarker];
  for (const record of file.records) {
    roots.push(record.instruction);
  }
  roots.push(file.endMarker);
  return flattenInstructions(roots);
}

export function createPatStepper(file         )                {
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
    append([record.instruction], record.index, `${record.kind}:${record.recordIndex}@${record.index}`);
  }
  append([file.endMarker], -1, '_END');
  return new ScriptStepper(steps);
}

export function validatePat(file         )                          {
  const issues                          = [];
  let expectedOffset = PAT_HEADER_SIZE + 4;
  for (const record of file.records) {
    if (record.offset !== expectedOffset) {
      issues.push({
        code: 'record-offset-gap',
        message: `${record.kind} ${record.index} starts at 0x${record.offset.toString(16)}, expected 0x${expectedOffset.toString(16)}`,
        offset: record.offset,
        recordIndex: record.index,
      });
    }
    expectedOffset = record.endOffset;
    const expectedEnd = record.kind === 'P_ST' ? 'P_ED' : record.kind === 'PPST' ? 'PPED' : 'PGED';
    const instructions = record.instructions;
    if (instructions.length === 0 || instructions[instructions.length - 1].tag !== expectedEnd) {
      issues.push({
        code: 'record-missing-terminator',
        message: `${record.kind} ${record.index} does not end with ${expectedEnd}`,
        offset: record.offset,
        recordIndex: record.index,
      });
    }
    if (record.kind === 'P_ST') {
      const panmCount = instructions.filter((instruction) => instruction.tag === 'PANM').length;
      if (panmCount !== 1) {
        issues.push({
          code: 'pst-panm-count',
          message: `P_ST ${record.index} has ${panmCount} PANM names (expected 1)`,
          offset: record.offset,
          recordIndex: record.index,
        });
      }
    } else if (record.kind === 'PPST') {
      const ppnmCount = instructions.filter((instruction) => instruction.tag === 'PPNM').length;
      if (ppnmCount !== 1) {
        issues.push({
          code: 'ppst-ppnm-count',
          message: `PPST ${record.index} has ${ppnmCount} PPNM names (expected 1)`,
          offset: record.offset,
          recordIndex: record.index,
        });
      }
    } else {
      for (const required of ['PGNM', 'PGTP', 'PGTX']) {
        const count = instructions.filter((instruction) => instruction.tag === required).length;
        if (count !== 1) {
          issues.push({
            code: 'pgst-required-count',
            message: `PGST ${record.index} has ${count} ${required} instructions (expected 1)`,
            offset: record.offset,
            recordIndex: record.index,
          });
        }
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

