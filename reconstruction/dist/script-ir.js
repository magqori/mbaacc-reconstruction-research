                           
         
          
           
        
        
        
        
        
         
          
          
          
           

                                                                              

                             
          
        
         
         
              
              
              
              
                
              
               
                    
                    
                        
               
            
             
             
          
          
                

                               
                         
              
                            
                            
                         
                            
                       
                      
                        
 

                                    
              
                         
                 
                        
                        
                     
                    
                      
                                                     
                                
                            
                        
 

                                        
               
                  
                  
                       
 

                            
              
                            
                            
                         
                            
                       
                      
  

function defineSchemas(
  context               ,
  engineAddress        ,
  specs                       ,
)                 {
  return specs.map(([tag, encoding, fixedWidth, variableWidth, observedInRetail, hasChildren, description]) => ({
    context,
    tag,
    encoding,
    fixedWidth,
    variableWidth,
    observedInRetail,
    hasChildren,
    description,
    engineAddress,
  }));
}

const HA6_TOP_SCHEMAS = defineSchemas('ha6', '0040abd0', [
  ['_STR', 'none', 0, false, true, false, 'File header marker after the 32-byte magic.'],
  ['PSTR', 'u32', 4, false, true, true, 'PSTR record header followed by a u32 record id and record body.'],
  ['_END', 'none', 0, false, true, false, 'File end marker.'],
]);

const PSTR_SCHEMAS = defineSchemas('pstr', '0040a720', [
  ['PTT2', 'u32-prefixed-bytes', null, true, true, false, 'u32 byte length followed by a CP932 name.'],
  ['PTCN', 'u32-prefixed-bytes', null, true, true, false, 'u32 byte length followed by raw CP932/text bytes.'],
  ['PTIT', 'bytes32', 32, false, false, false, '32 raw bytes copied into the engine record.'],
  ['PFLG', 'u32', 4, false, true, false, 'One 32-bit flag value.'],
  ['PLVL', 'u32', 4, false, true, false, 'One 32-bit level value.'],
  ['PSTS', 'u32', 4, false, true, false, 'One 32-bit status value.'],
  ['PDS2', 'pds2', null, true, true, true, 'u32 body length, up to 32 body bytes read as eight u32 fields, then field[0] state blocks.'],
  ['PDST', 'pdst', 4, false, false, true, 'u32 state-block count followed by that many state blocks.'],
  ['PEND', 'none', 0, false, true, false, 'PSTR record terminator.'],
]);

const STATE_SCHEMAS = defineSchemas('state', '004096f0', [
  ['FSTR', 'none', 0, false, true, true, 'State block lead; children run through FEND.'],
  ['FEND', 'none', 0, false, true, false, 'State block terminator.'],
  ['FSNI', 'u32', 4, false, true, false, 'State count field for indexed IF state blocks.'],
  ['FSNE', 'u32', 4, false, true, false, 'State count field for indexed EF state blocks.'],
  ['FSNH', 'u32', 4, false, true, false, 'State count field for indexed HR state values.'],
  ['FSNA', 'u32', 4, false, true, false, 'State count field for attack state; nonzero selects ATST.'],
  ['HRNM', 'u32-index-quad', 20, false, true, false, 'u32 target index followed by four u32 values.'],
  ['HRAT', 'u32-index-quad', 20, false, true, false, 'u32 target index followed by four u32 values.'],
  ['HRNS', 'u32-index-pair', 8, false, true, false, 'u32 target index followed by a u32 source index.'],
  ['HRAS', 'u32-index-pair', 8, false, true, false, 'u32 target index followed by a u32 source index.'],
  ['ASSM', 'u32', 4, false, true, false, 'One 32-bit assembled state value.'],
  ['EFST', 'u32', 4, false, true, true, 'u32 EF index followed by an EF block through EFED.'],
  ['IFST', 'u32', 4, false, true, true, 'u32 IF index followed by an IF block through IFED.'],
  ['AFST', 'none', 0, false, true, true, 'Inline AF block through AFED.'],
  ['ASST', 'none', 0, false, true, true, 'Inline AS block through ASED.'],
  ['ATST', 'none', 0, false, true, true, 'Inline AT block through ATED.'],
]);

const EF_SCHEMAS = defineSchemas('ef', '00408570', [
  ['EFTP', 'u32', 4, false, true, false, 'One 32-bit effect type value.'],
  ['EFNO', 'u32', 4, false, true, false, 'One 32-bit effect number value.'],
  ['EFPR', 'u32-array', null, true, true, false, 'u32 element count followed by count u32 values.'],
  ['EFED', 'none', 0, false, true, false, 'EF block terminator.'],
]);

const IF_SCHEMAS = defineSchemas('if', '00408420', [
  ['IFTP', 'u32', 4, false, true, false, 'One 32-bit IF type value.'],
  ['IFPR', 'u32-array', null, true, true, false, 'u32 element count followed by count u32 values.'],
  ['IFED', 'none', 0, false, true, false, 'IF block terminator.'],
]);

const AT_SCHEMAS = defineSchemas('at', '004087a0', [
  ['ATS1', 'none', 0, false, false, false, 'No operand; selects attack mode 1.'],
  ['ATS2', 'none', 0, false, false, false, 'No operand; selects attack mode 2.'],
  ['ATS3', 'none', 0, false, false, false, 'No operand; selects attack mode 3.'],
  ['ATS4', 'none', 0, false, false, false, 'No operand; selects attack mode 4.'],
  ['ATS5', 'none', 0, false, false, false, 'No operand; selects attack mode 5.'],
  ['ATS6', 'none', 0, false, false, false, 'No operand; selects attack mode 6.'],
  ['ATED', 'none', 0, false, true, false, 'AT block terminator.'],
  ['ATF1', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATF2', 'u32', 4, false, false, false, 'One 32-bit AT value.'],
  ['ATGD', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATCA', 'u32', 4, false, false, false, 'One 32-bit AT value.'],
  ['ATBG', 'u32', 4, false, false, false, 'One 32-bit AT value.'],
  ['ATNG', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATBT', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATSP', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATKK', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATGN', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATSN', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATGS', 'u32', 4, false, false, false, 'One 32-bit AT value.'],
  ['ATHS', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATAT', 'u32', 4, false, false, false, 'One 32-bit AT value.'],
  ['ATHT', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATSU', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATKZ', 'u32', 4, false, false, false, 'One 32-bit AT value.'],
  ['ATUH', 'u32', 4, false, true, false, 'One 32-bit AT value.'],
  ['ATGE', 'u32-pair', 8, false, false, false, 'Two 32-bit AT values.'],
  ['ATHE', 'u32-pair', 8, false, true, false, 'Two 32-bit AT values.'],
  ['ATVV', 'u16-quad', 8, false, true, false, 'Four 16-bit AT values packed into eight bytes.'],
  ['ATHV', 'u32-array', null, true, true, false, 'u32 count followed by count u32 values.'],
  ['ATGV', 'u32-array', null, true, true, false, 'u32 count followed by count u32 values.'],
]);

const AS_SCHEMAS = defineSchemas('as', '00408ba0', [
  ['ASS1', 'none', 0, false, true, false, 'No operand; selects AS mode 1.'],
  ['ASS2', 'none', 0, false, true, false, 'No operand; selects AS mode 2.'],
  ['ASVX', 'none', 0, false, true, false, 'No operand; clears the AS value block.'],
  ['ASED', 'none', 0, false, true, false, 'AS block terminator.'],
  ['ASF0', 'u32', 4, false, true, false, 'One 32-bit AS value.'],
  ['ASF1', 'u32', 4, false, true, false, 'One 32-bit AS value.'],
  ['ASF2', 'u32', 4, false, false, false, 'One 32-bit AS value.'],
  ['ASF3', 'u32', 4, false, false, false, 'One 32-bit AS value.'],
  ['ASAA', 'u32', 4, false, true, false, 'One 32-bit AS value.'],
  ['ASSS', 'u32', 4, false, false, false, 'One 32-bit AS value.'],
  ['ASCN', 'u32', 4, false, true, false, 'One 32-bit AS value.'],
  ['ASCS', 'u32', 4, false, true, false, 'One 32-bit AS value.'],
  ['ASYS', 'u32', 4, false, true, false, 'One 32-bit AS value.'],
  ['ASMV', 'u32', 4, false, true, false, 'One 32-bit AS value.'],
  ['ASCT', 'u32', 4, false, true, false, 'One 32-bit AS value.'],
  ['ASKV', 'u32', 4, false, false, false, 'One 32-bit AS value consumed and ignored.'],
  ['ASMX', 'u32', 4, false, true, false, 'One 32-bit AS value.'],
  ['ASDF', 'u32', 4, false, false, false, 'One 32-bit AS value consumed and ignored.'],
  ['ASVA', 'u32-pair', 8, false, false, false, 'Two 32-bit AS values.'],
  ['ASVC', 'u32-pair', 8, false, false, false, 'Two 32-bit AS values.'],
  ['ASCL', 'u32-pair', 8, false, false, false, 'Two 32-bit AS values.'],
  ['ASSE', 'u32-pair', 8, false, false, false, 'Two 32-bit AS values.'],
  ['ASV0', 'u32-quint', 20, false, true, false, 'Five 32-bit AS values stored as one byte and four words.'],
  ['ASV1', 'u32-quint', 20, false, false, false, 'Five 32-bit AS values consumed and ignored.'],
  ['AST0', 'as-ast0', 28, false, true, false, 'Five 32-bit reads plus two floats stored into a 20-byte AS structure.'],
]);

const AF_SCHEMAS = defineSchemas('af', '00409130', [
  ['AFF1', 'none', 0, false, true, false, 'No operand; sets frame flag 1.'],
  ['AFF2', 'none', 0, false, true, false, 'No operand; sets frame flag 2.'],
  ['AFD1', 'none', 0, false, true, false, 'No operand; selects AF mode 1.'],
  ['AFD2', 'none', 0, false, true, false, 'No operand; selects AF mode 2.'],
  ['AFD3', 'none', 0, false, true, false, 'No operand; selects AF mode 3.'],
  ['AFD4', 'none', 0, false, true, false, 'No operand; selects AF mode 4.'],
  ['AFD5', 'none', 0, false, true, false, 'No operand; selects AF mode 5.'],
  ['AFD6', 'none', 0, false, true, false, 'No operand; selects AF mode 6.'],
  ['AFD7', 'none', 0, false, true, false, 'No operand; selects AF mode 7.'],
  ['AFD8', 'none', 0, false, true, false, 'No operand; selects AF mode 8.'],
  ['AFD9', 'none', 0, false, true, false, 'No operand; selects AF mode 9.'],
  ['AFED', 'none', 0, false, true, false, 'AF block terminator.'],
  ['AFY1', 'none', 0, false, true, false, 'No operand; selects AF action 11.'],
  ['AFY2', 'none', 0, false, true, false, 'No operand; selects AF action 12.'],
  ['AFY3', 'none', 0, false, true, false, 'No operand; selects AF action 13.'],
  ['AFY7', 'none', 0, false, true, false, 'No operand; selects AF action 7.'],
  ['AFY8', 'none', 0, false, true, false, 'No operand; selects AF action 8.'],
  ['AFY9', 'none', 0, false, true, false, 'No operand; selects AF action 9.'],
  ['AFYX', 'none', 0, false, true, false, 'No operand; selects AF action 10.'],
  ['AFJC', 'u32', 4, false, true, false, 'One 32-bit AF value.'],
  ['AFFE', 'u32', 4, false, true, false, 'One 32-bit AF value.'],
  ['AFDL', 'u32', 4, false, true, false, 'One 32-bit AF value.'],
  ['AFHK', 'u32', 4, false, true, false, 'One 32-bit AF value.'],
  ['AFFL', 'u32', 4, false, true, false, 'One 32-bit AF value.'],
  ['AFRT', 'u32', 4, false, true, false, 'One 32-bit AF value.'],
  ['AFPR', 'u32', 4, false, true, false, 'One 32-bit AF value.'],
  ['AFJP', 'u32', 4, false, true, false, 'One 32-bit AF value.'],
  ['AFLP', 'u32', 4, false, true, false, 'One 32-bit AF value.'],
  ['AFCT', 'u32', 4, false, true, false, 'One 32-bit AF value.'],
  ['AFAN', 'f32', 4, false, false, false, 'One 32-bit float AF value.'],
  ['AFAX', 'f32', 4, false, true, false, 'One 32-bit float AF value.'],
  ['AFAY', 'f32', 4, false, true, false, 'One 32-bit float AF value.'],
  ['AFAZ', 'f32', 4, false, true, false, 'One 32-bit float AF value.'],
  ['AFOF', 'u32-pair', 8, false, true, false, 'Two 32-bit AF values.'],
  ['AFAL', 'u32-pair', 8, false, true, false, 'Two 32-bit AF values.'],
  ['AFTN', 'u32-pair', 8, false, false, false, 'Two 32-bit AF values.'],
  ['AFGP', 'u32-pair', 8, false, true, false, 'Two 32-bit AF values.'],
  ['AFZM', 'f32-pair', 8, false, true, false, 'Two 32-bit float AF values.'],
  ['AFRG', 'u32-triple', 12, false, true, false, 'Three 32-bit AF values stored as bytes.'],
]);

const PAT_TOP_SCHEMAS = defineSchemas('pat', '00404a40', [
  ['_STR', 'none', 0, false, true, false, 'PAT file header marker after the 32-byte magic.'],
  ['P_ST', 'u32', 4, false, true, true, 'Pattern record with u32 pattern index followed by PANM/PRST fields through P_ED.'],
  ['PPST', 'u32', 4, false, true, true, 'Sprite/pattern parameter record with u32 index through PPED.'],
  ['PGST', 'u32', 4, false, true, true, 'Graphic record with u32 index through PGED.'],
  ['_END', 'none', 0, false, true, false, 'PAT file end marker.'],
]);

const P_ST_SCHEMAS = defineSchemas('p_st', '00403de0', [
  ['PANM', 'name32', 32, false, true, false, '32-byte NUL-padded CP932 pattern name.'],
  ['PRST', 'u32', 4, false, true, true, 'Pattern sub-record with u32 id followed by PRST fields through PRED.'],
  ['P_ED', 'none', 0, false, true, false, 'P_ST record terminator.'],
]);

const PRST_SCHEMAS = defineSchemas('prst', '00403de0', [
  ['PRAL', 'u8', 1, false, true, false, 'One byte value.'],
  ['PRFL', 'u8', 1, false, true, false, 'One byte value.'],
  ['PRRV', 'u8', 1, false, true, false, 'One byte value.'],
  ['PRPA', 'u32', 4, false, false, false, 'One 32-bit value.'],
  ['PRID', 'u32', 4, false, true, false, 'One 32-bit id value.'],
  ['PRCL', 'u32', 4, false, true, false, 'One 32-bit value.'],
  ['PRPR', 'u32', 4, false, true, false, 'One 32-bit value.'],
  ['PRSP', 'u32', 4, false, true, false, 'One 32-bit value.'],
  ['PRAN', 'f32', 4, false, true, false, 'One 32-bit float value.'],
  ['PRXY', 'i32-pair', 8, false, true, false, 'Two signed 32-bit values.'],
  ['PRZM', 'f32-pair', 8, false, true, false, 'Two 32-bit float values.'],
  ['PRED', 'none', 0, false, true, false, 'PRST sub-record terminator.'],
]);

const PPST_SCHEMAS = defineSchemas('ppst', '00404220', [
  ['PPNM', 'name32', 32, false, true, false, '32-byte NUL-padded CP932 name.'],
  ['PPCC', 'u32-pair', 8, false, true, false, 'Two 32-bit values.'],
  ['PPSS', 'u32-pair', 8, false, true, false, 'Two 32-bit values.'],
  ['PPJP', 'u32-pair', 8, false, true, false, 'Two 32-bit values.'],
  ['PPUV', 'u32-quad', 16, false, true, false, 'Four 32-bit values.'],
  ['PPTP', 'u32', 4, false, true, false, 'One 32-bit value.'],
  ['PPTX', 'u32', 4, false, true, false, 'One 32-bit value.'],
  ['PPED', 'none', 0, false, true, false, 'PPST record terminator.'],
]);

const PGST_SCHEMAS = defineSchemas('pgst', '00404580', [
  ['PGNM', 'name32', 32, false, true, false, '32-byte NUL-padded CP932 name.'],
  ['PGTP', 'u32', 4, false, true, false, 'One 32-bit graphic type value.'],
  ['PGTX', 'pgtexture', null, true, true, false, 'u32 width, u32 height, u32 bpp, then (bpp >> 3) * width * height payload bytes.'],
  ['PGED', 'none', 0, false, true, false, 'PGST record terminator.'],
]);

export const SCRIPT_OPCODE_SCHEMAS                          = [
  ...HA6_TOP_SCHEMAS,
  ...PSTR_SCHEMAS,
  ...STATE_SCHEMAS,
  ...EF_SCHEMAS,
  ...IF_SCHEMAS,
  ...AT_SCHEMAS,
  ...AS_SCHEMAS,
  ...AF_SCHEMAS,
  ...PAT_TOP_SCHEMAS,
  ...P_ST_SCHEMAS,
  ...PRST_SCHEMAS,
  ...PPST_SCHEMAS,
  ...PGST_SCHEMAS,
];

const HA6_SCHEMA_CONTEXTS = new Set               ([
  'ha6',
  'pstr',
  'state',
  'ef',
  'if',
  'af',
  'as',
  'at',
]);

const PAT_SCHEMA_CONTEXTS = new Set               ([
  'pat',
  'p_st',
  'prst',
  'ppst',
  'pgst',
]);

export const HA6_OPCODE_SCHEMAS                          = SCRIPT_OPCODE_SCHEMAS.filter(
  (entry) => HA6_SCHEMA_CONTEXTS.has(entry.context),
);
export const PAT_OPCODE_SCHEMAS                          = SCRIPT_OPCODE_SCHEMAS.filter(
  (entry) => PAT_SCHEMA_CONTEXTS.has(entry.context),
);
export const OBSERVED_SCRIPT_OPCODES                          = SCRIPT_OPCODE_SCHEMAS.filter(
  (entry) => entry.observedInRetail,
);
export const UNOBSERVED_SCRIPT_OPCODES                          = SCRIPT_OPCODE_SCHEMAS.filter(
  (entry) => !entry.observedInRetail,
);
export const RETAIL_SCRIPT_TAGS                    = Array.from(
  new Set(OBSERVED_SCRIPT_OPCODES.map((entry) => entry.tag)),
).sort();

const SCHEMA_BY_KEY = new Map                      ();
for (const schema of SCRIPT_OPCODE_SCHEMAS) {
  const key = `${schema.context}:${schema.tag}`;
  if (SCHEMA_BY_KEY.has(key)) {
    throw new Error(`duplicate script opcode schema entry ${key}`);
  }
  SCHEMA_BY_KEY.set(key, schema);
}

export function opcodeKey(context               , tag        )         {
  return `${context}:${tag}`;
}

export function getOpcodeSchema(context               , tag        )                           {
  return SCHEMA_BY_KEY.get(opcodeKey(context, tag));
}

export function requireOpcodeSchema(context               , tag        , offset        )               {
  const schema = getOpcodeSchema(context, tag);
  if (!schema) {
    throw new Error(`unknown ${context} opcode "${tag}" at offset 0x${offset.toString(16)}`);
  }
  return schema;
}

export function flattenInstructions(
  input                                                  ,
)                      {
  const roots = Array.isArray(input) ? input : [input];
  const output                      = [];
  const stack                      = [];
  for (let index = roots.length - 1; index >= 0; index -= 1) {
    stack.push(roots[index]);
  }
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node) {
      continue;
    }
    output.push(node);
    for (let index = node.children.length - 1; index >= 0; index -= 1) {
      stack.push(node.children[index]);
    }
  }
  return output;
}

                             
                                 
                      
                    
                    
 

export class ScriptStepper {
           steps                       ;
  position        ;

  constructor(steps                       ) {
    this.steps = steps;
    this.position = 0;
  }

  get done()          {
    return this.position >= this.steps.length;
  }

  reset()       {
    this.position = 0;
  }

  seek(position        )       {
    if (!Number.isSafeInteger(position) || position < 0 || position > this.steps.length) {
      throw new RangeError(`step position out of bounds: ${position}`);
    }
    this.position = position;
  }

  peek()                    {
    return this.done ? null : this.steps[this.position];
  }

  step()                    {
    if (this.done) {
      return null;
    }
    const value = this.steps[this.position];
    this.position += 1;
    return value;
  }
}

                                 
                            
                              
                    
 

export function collectOpcodeCoverage(instructions                              )                 {
  const counts = new Map                ();
  const seen = new Set        ();
  for (const instruction of instructions) {
    const key = opcodeKey(instruction.context, instruction.tag);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    seen.add(key);
  }
  return {
    totalInstructions: instructions.length,
    counts,
    seen,
  };
}

