import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  HA6_OPCODE_SCHEMAS,
  OBSERVED_SCRIPT_OPCODES,
  PAT_OPCODE_SCHEMAS,
  RETAIL_SCRIPT_TAGS,
  SCRIPT_OPCODE_SCHEMAS,
  UNOBSERVED_SCRIPT_OPCODES,
  collectOpcodeCoverage,
  createHa6Stepper,
  createPatStepper,
  extractHa6Names,
  flattenHa6Instructions,
  flattenPatInstructions,
  getOpcodeSchema,
  opcodeKey,
  parseHa6,
  parsePat,
  resolveHa6Records,
  resolvePatRecords,
  validateHa6,
  validatePat,
} from '../dist/index.js';
import { projectPath, readProjectJson, readRaw, u32le } from './helpers.mjs';

const readableIndex = readProjectJson('extracted', 'readable', 'readable_index.json');
const ha6Paths = [...readableIndex.ha6].map((record) => record.file).sort((a, b) => a.localeCompare(b));
const patPaths = [...readableIndex.pat].map((record) => record.file).sort((a, b) => a.localeCompare(b));
const ha6IndexByPath = new Map(readableIndex.ha6.map((record) => [record.file, record]));
const patIndexByPath = new Map(readableIndex.pat.map((record) => [record.file, record]));

function concatParts(...parts) {
  return Buffer.concat(parts.map((part) => (Buffer.isBuffer(part) ? part : Buffer.from(part))));
}

function tag(value) {
  assert.equal(value.length, 4, `test tag must be four ASCII characters: ${value}`);
  return Buffer.from(value, 'ascii');
}

function paddedAscii(value, size) {
  const buffer = Buffer.alloc(size);
  buffer.write(value, 0, Math.min(value.length, size), 'ascii');
  return buffer;
}

function i32le(value) {
  const buffer = Buffer.alloc(4);
  buffer.writeInt32LE(value, 0);
  return buffer;
}

function f32le(value) {
  const buffer = Buffer.alloc(4);
  buffer.writeFloatLE(value, 0);
  return buffer;
}

function makeHa6(records, declared = records.length) {
  const body = [];
  for (const record of records) {
    body.push(tag('PSTR'), u32le(record.id), record.body ?? Buffer.alloc(0), tag('PEND'));
  }
  return concatParts(
    paddedAscii('Hantei6DataFile', 32),
    tag('_STR'),
    u32le(declared),
    ...body,
    tag('_END'),
  );
}

function makeAfNull() {
  return concatParts(tag('AFST'), tag('AFED'));
}

function makeMinimalState(...extraTags) {
  return concatParts(tag('FSTR'), makeAfNull(), tag('ASSM'), u32le(0), ...extraTags, tag('FEND'));
}

function makePds2Body(words, stateBlocks) {
  assert.equal(words.length, 8);
  return concatParts(
    tag('PDS2'),
    u32le(32),
    ...words.map((word) => u32le(word)),
    ...stateBlocks,
  );
}

function makePat(records) {
  return concatParts(
    paddedAscii('PAniDataFile', 32),
    tag('_STR'),
    ...records,
    tag('_END'),
  );
}

function makePst(index, children) {
  return concatParts(tag('P_ST'), u32le(index), ...children, tag('P_ED'));
}

function makePpst(index, children) {
  return concatParts(tag('PPST'), u32le(index), ...children, tag('PPED'));
}

function makePgst(index, children) {
  return concatParts(tag('PGST'), u32le(index), ...children, tag('PGED'));
}

function mergeCoverage(target, instructions, fileLabel, schemaErrors) {
  for (const instruction of instructions) {
    const schema = getOpcodeSchema(instruction.context, instruction.tag);
    if (!schema) {
      schemaErrors.push(`${fileLabel}: missing schema for ${instruction.context}:${instruction.tag}`);
      continue;
    }
    if (instruction.observedInRetail !== schema.observedInRetail) {
      schemaErrors.push(`${fileLabel}: observed flag mismatch for ${instruction.context}:${instruction.tag}`);
    }
    if (schema.fixedWidth !== null && instruction.operandLength !== schema.fixedWidth) {
      schemaErrors.push(
        `${fileLabel}: ${instruction.context}:${instruction.tag} operand width ${instruction.operandLength} != ${schema.fixedWidth}`,
      );
    }
    const key = opcodeKey(instruction.context, instruction.tag);
    target.total += 1;
    target.counts.set(key, (target.counts.get(key) ?? 0) + 1);
    target.seen.add(key);
  }
}

test('opcode schema enumerates every engine parser opcode and tracks unobserved tags', () => {
  const countsByContext = new Map();
  for (const schema of SCRIPT_OPCODE_SCHEMAS) {
    countsByContext.set(schema.context, (countsByContext.get(schema.context) ?? 0) + 1);
  }
  assert.deepEqual(Object.fromEntries(countsByContext), {
    ha6: 3,
    pstr: 9,
    state: 16,
    ef: 4,
    if: 3,
    at: 30,
    as: 25,
    af: 39,
    pat: 5,
    p_st: 3,
    prst: 12,
    ppst: 8,
    pgst: 4,
  });
  assert.equal(SCRIPT_OPCODE_SCHEMAS.length, 161);
  assert.equal(HA6_OPCODE_SCHEMAS.length, 129);
  assert.equal(PAT_OPCODE_SCHEMAS.length, 32);
  assert.equal(OBSERVED_SCRIPT_OPCODES.length, 133);
  assert.equal(UNOBSERVED_SCRIPT_OPCODES.length, 28);
  assert.equal(RETAIL_SCRIPT_TAGS.length, 131);

  const unobserved = UNOBSERVED_SCRIPT_OPCODES
    .map((schema) => opcodeKey(schema.context, schema.tag))
    .sort();
  assert.deepEqual(unobserved, [
    'af:AFAN',
    'af:AFTN',
    'as:ASCL',
    'as:ASDF',
    'as:ASF2',
    'as:ASF3',
    'as:ASKV',
    'as:ASSE',
    'as:ASSS',
    'as:ASVA',
    'as:ASVC',
    'as:ASV1',
    'at:ATAT',
    'at:ATBG',
    'at:ATCA',
    'at:ATF2',
    'at:ATGE',
    'at:ATGS',
    'at:ATKZ',
    'at:ATS1',
    'at:ATS2',
    'at:ATS3',
    'at:ATS4',
    'at:ATS5',
    'at:ATS6',
    'prst:PRPA',
    'pstr:PDST',
    'pstr:PTIT',
  ].sort());

  for (const schema of SCRIPT_OPCODE_SCHEMAS) {
    assert.equal(typeof schema.fixedWidth === 'number' || schema.fixedWidth === null, true);
    if (schema.fixedWidth !== null) {
      assert.equal(schema.variableWidth, false, `${schema.context}:${schema.tag}`);
    }
  }
});

test('all 309 HA6 files parse sequentially through PEND and _END with exact corpus counts', { timeout: 180000 }, () => {
  assert.equal(ha6Paths.length, 309);
  const coverage = { total: 0, counts: new Map(), seen: new Set() };
  const schemaErrors = [];
  let totalRecords = 0;
  let totalNonempty = 0;
  let idSequenceErrors = 0;
  let validationIssues = 0;

  for (const filePath of ha6Paths) {
    const bytes = readRaw(filePath);
    const parsed = parseHa6(bytes);
    const indexRecord = ha6IndexByPath.get(filePath);
    assert.ok(indexRecord, filePath);
    assert.equal(parsed.kind, 'ha6');
    assert.equal(parsed.declaredCount, 1000, filePath);
    assert.equal(parsed.records.length, 1000, filePath);
    assert.equal(parsed.endOffset, bytes.length, filePath);
    assert.equal(parsed.endMarker.tag, '_END', filePath);
    assert.equal(parsed.nonemptyCount, indexRecord.nonempty, `${filePath} nonempty`);
    assert.equal(parsed.startMarker.tag, '_STR', filePath);
    totalRecords += parsed.records.length;
    totalNonempty += parsed.nonemptyCount;
    for (let recordIndex = 0; recordIndex < parsed.records.length; recordIndex += 1) {
      const record = parsed.records[recordIndex];
      if (record.id !== recordIndex) {
        idSequenceErrors += 1;
      }
      if (record.instructions[record.instructions.length - 1]?.tag !== 'PEND') {
        validationIssues += 1;
      }
    }
    const issues = validateHa6(parsed);
    validationIssues += issues.length;
    mergeCoverage(coverage, flattenHa6Instructions(parsed), filePath, schemaErrors);
  }

  assert.equal(totalRecords, 309000);
  assert.equal(totalNonempty, 35251);
  assert.equal(idSequenceErrors, 0);
  assert.equal(validationIssues, 0);
  assert.deepEqual(schemaErrors.slice(0, 10), []);
  assert.equal(coverage.total, 4575818);
  assert.equal(coverage.counts.get('ha6:PSTR'), 309000);
  assert.equal(coverage.counts.get('ha6:_STR'), 309);
  assert.equal(coverage.counts.get('ha6:_END'), 309);
  assert.equal(coverage.counts.get('pstr:PTT2'), 24508);
  assert.equal(coverage.counts.get('pstr:PTCN'), 3863);
  assert.equal(coverage.counts.get('pstr:PDS2'), 25667);
  assert.equal(coverage.counts.get('pstr:PEND'), 309000);
  assert.equal(coverage.counts.get('state:FSTR'), 241329);
  assert.equal(coverage.counts.get('state:FEND'), 241329);
  assert.equal(coverage.counts.get('state:AFST'), 241329);
  assert.equal(coverage.counts.get('state:ASSM'), 159177);
  assert.equal(coverage.counts.get('state:ASST'), 82152);
  assert.equal(coverage.counts.get('state:ATST'), 17261);
  assert.equal(coverage.counts.get('state:FSNA'), 17261);
  assert.equal(coverage.counts.get('af:AFED'), 241329);

  const observedKeys = new Set(OBSERVED_SCRIPT_OPCODES
    .filter((schema) => HA6_OPCODE_SCHEMAS.includes(schema))
    .map((schema) => opcodeKey(schema.context, schema.tag)));
  assert.equal(coverage.seen.size, observedKeys.size);
  for (const key of observedKeys) {
    assert.equal(coverage.seen.has(key), true, `missing observed HA6 opcode ${key}`);
  }
  for (const schema of UNOBSERVED_SCRIPT_OPCODES) {
    if (HA6_OPCODE_SCHEMAS.includes(schema)) {
      assert.equal(coverage.seen.has(opcodeKey(schema.context, schema.tag)), false);
    }
  }
});

test('HA6 sequential parser does not split on tag-like operand bytes', () => {
  const bytes = readRaw('0002/data/akaakiha_0_r.HA6');
  const parsed = parseHa6(bytes);
  assert.equal(parsed.records.length, 1000);
  const record = parsed.records[26];
  assert.equal(record.id, 26);
  assert.equal(record.offset, 0x16ad);
  assert.equal(record.endOffset, 0x16e1);
  assert.equal(record.instructions[0].tag, 'PTT2');
  assert.equal(record.instructions[0].offset, 0x16b5);
  assert.equal(record.instructions[0].operandLength, 36);
  assert.equal(record.instructions[0].fields.length, 32);
  assert.ok(Buffer.from(record.instructions[0].operand).includes(Buffer.from('PENDPSTR', 'ascii')));
  assert.equal(record.instructions[1].tag, 'PEND');
  assert.equal(record.instructions[1].offset, 0x16dd);
  assert.equal(parsed.records[27].id, 27);
  assert.equal(parsed.records[27].offset, 0x16e1);
  const resolution = resolveHa6Records(parsed);
  assert.equal(resolution.duplicateRecordCount, 0);
  assert.equal(resolution.records.length, 1000);
});

test('HA6 PTT2 names decode from the strict operand and synthetic duplicate ids resolve last-wins', () => {
  const csel = parseHa6(readRaw('0002/data/_csel/csel_akaakiha.HA6'));
  const names = extractHa6Names(csel);
  assert.equal(names[0], '\u7acb\u3061');
  assert.ok(names.includes('\u7acb\u3061\u5f31\u653b\u6483'));

  const nameA = paddedAscii('A', 32);
  const nameB = paddedAscii('B', 32);
  const synthetic = makeHa6([
    { id: 7, body: concatParts(tag('PTT2'), u32le(32), nameA) },
    { id: 8, body: concatParts(tag('PFLG'), u32le(1)) },
    { id: 7, body: concatParts(tag('PTT2'), u32le(32), nameB) },
  ], 3);
  const parsed = parseHa6(synthetic);
  assert.deepEqual(parsed.records.map((record) => record.id), [7, 8, 7]);
  const resolved = resolveHa6Records(parsed);
  assert.deepEqual(resolved.records.map((record) => record.id), [7, 8]);
  assert.equal(resolved.byId.get(7), parsed.records[2]);
  assert.deepEqual(resolved.overrides.get(7).map((record) => record.index), [0, 2]);
  assert.equal(resolved.duplicateRecordCount, 1);
  assert.deepEqual(extractHa6Names(parsed), ['A', 'B']);
});

test('unobserved PSTR opcodes PTIT and PDST parse with typed operands and nested state blocks', () => {
  const state = makeMinimalState();
  const body = concatParts(
    tag('PTIT'),
    Buffer.alloc(32, 0x5a),
    makePds2Body([1, 0, 0, 0, 0, 0, 0, 1], [state]),
    tag('PDST'),
    u32le(1),
    state,
  );
  const parsed = parseHa6(makeHa6([{ id: 42, body }], 1));
  assert.deepEqual(validateHa6(parsed), []);
  const pstrChildren = parsed.records[0].instructions;
  assert.deepEqual(pstrChildren.map((instruction) => instruction.tag), ['PTIT', 'PDS2', 'PDST', 'PEND']);
  const [ptit, pds2, pdst] = pstrChildren;
  assert.equal(ptit.observedInRetail, false);
  assert.equal(ptit.operandLength, 32);
  assert.equal(ptit.fields.bytes.length, 32);
  assert.equal(pds2.operandLength, 36);
  assert.deepEqual(pds2.fields.words, [1, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(pds2.fields.stateBlockCount, 1);
  assert.equal(pds2.children.length, 1);
  assert.equal(pds2.children[0].tag, 'FSTR');
  assert.equal(pdst.observedInRetail, false);
  assert.equal(pdst.operandLength, 4);
  assert.equal(pdst.fields.count, 1);
  assert.equal(pdst.children.length, 1);
});

test('HA6 validator reports declared-count and state invariant violations', () => {
  const malformedState = concatParts(tag('FSTR'), tag('FSNA'), u32le(1), tag('FEND'));
  const body = makePds2Body([1, 0, 0, 0, 0, 0, 0, 1], [malformedState]);
  const parsed = parseHa6(makeHa6([{ id: 0, body }], 2));
  const codes = new Set(validateHa6(parsed).map((issue) => issue.code));
  assert.equal(codes.has('declared-count-mismatch'), true);
  assert.equal(codes.has('state-af-count'), true);
  assert.equal(codes.has('state-as-count'), true);
  assert.equal(codes.has('state-at-fsna'), true);
});

test('all 19 PAT files parse sequentially through their record terminators and _END', { timeout: 120000 }, () => {
  assert.equal(patPaths.length, 19);
  const coverage = { total: 0, counts: new Map(), seen: new Set() };
  const schemaErrors = [];
  let totalRecords = 0;
  let totalPatterns = 0;
  let nonemptyPatterns = 0;
  let totalPrst = 0;
  const uniquePatternNames = new Set();
  const shapes = new Map();

  for (const filePath of patPaths) {
    const bytes = readRaw(filePath);
    const parsed = parsePat(bytes);
    const indexRecord = patIndexByPath.get(filePath);
    assert.ok(indexRecord, filePath);
    assert.equal(parsed.kind, 'pat');
    assert.equal(parsed.endOffset, bytes.length, filePath);
    assert.equal(parsed.endMarker.tag, '_END', filePath);
    assert.equal(parsed.startMarker.tag, '_STR', filePath);
    assert.equal(parsed.records.length, indexRecord.records, filePath);
    assert.equal(parsed.patterns.length, indexRecord.patterns.length, filePath);
    assert.deepEqual(validatePat(parsed), [], filePath);

    const patternJsonPath = projectPath(
      'extracted', 'readable', indexRecord.output.replace(/\.txt$/, '.patterns.json'),
    );
    const expectedPatterns = JSON.parse(fs.readFileSync(patternJsonPath, 'utf8'));
    const actualPatterns = parsed.patterns.map((pattern) => ({
      name: pattern.name,
      offset: pattern.offset,
      name_offset: pattern.nameOffset,
    }));
    assert.deepEqual(actualPatterns, expectedPatterns, `${filePath} patterns JSON`);

    totalRecords += parsed.records.length;
    totalPatterns += parsed.patterns.length;
    totalPrst += parsed.records
      .flatMap((record) => record.instructions)
      .filter((instruction) => instruction.tag === 'PRST').length;
    for (const pattern of parsed.patterns) {
      if (pattern.name.length > 0) {
        nonemptyPatterns += 1;
      }
      uniquePatternNames.add(pattern.name);
    }
    for (const graphic of parsed.graphics) {
      assert.ok(graphic.width && graphic.height && graphic.bitsPerPixel, `${filePath} graph`);
      assert.ok(graphic.pixelData, `${filePath} graph payload`);
      assert.equal(graphic.pixelData.length, graphic.width * graphic.height * 4, `${filePath} graph size`);
      const shape = `${graphic.width}x${graphic.height}x${graphic.bitsPerPixel}`;
      shapes.set(shape, (shapes.get(shape) ?? 0) + 1);
    }
    mergeCoverage(coverage, flattenPatInstructions(parsed), filePath, schemaErrors);
  }

  assert.equal(totalRecords, 20017);
  assert.equal(totalPatterns, 19654);
  assert.equal(nonemptyPatterns, 16851);
  assert.equal(uniquePatternNames.size, 1832);
  assert.equal(totalPrst, 15832);
  assert.deepEqual(Object.fromEntries([...shapes].sort()), {
    '256x256x32': 6,
    '512x512x32': 33,
  });
  assert.deepEqual(schemaErrors.slice(0, 10), []);
  assert.equal(coverage.total, 178235);
  assert.equal(coverage.counts.get('pat:P_ST'), 19654);
  assert.equal(coverage.counts.get('pat:PPST'), 324);
  assert.equal(coverage.counts.get('pat:PGST'), 39);
  assert.equal(coverage.counts.get('p_st:PANM'), 19654);
  assert.equal(coverage.counts.get('p_st:PRST'), 15832);
  assert.equal(coverage.counts.get('prst:PRID'), 15832);
  assert.equal(coverage.counts.get('prst:PRXY'), 14627);
  assert.equal(coverage.counts.get('prst:PRZM'), 11853);
  assert.equal(coverage.counts.get('prst:PRAN'), 11591);
  assert.equal(coverage.counts.get('prst:PRPR'), 14786);
  assert.equal(coverage.counts.get('prst:PRCL'), 5406);
  assert.equal(coverage.counts.get('prst:PRAL'), 2477);
  assert.equal(coverage.counts.get('prst:PRSP'), 745);
  assert.equal(coverage.counts.get('prst:PRFL'), 7487);
  assert.equal(coverage.counts.get('prst:PRRV'), 121);
  assert.equal(coverage.counts.get('ppst:PPNM'), 324);
  assert.equal(coverage.counts.get('ppst:PPCC'), 321);
  assert.equal(coverage.counts.get('ppst:PPTP'), 182);
  assert.equal(coverage.counts.get('ppst:PPJP'), 4);
  assert.equal(coverage.counts.get('pgst:PGTX'), 39);

  const observedKeys = new Set(OBSERVED_SCRIPT_OPCODES
    .filter((schema) => PAT_OPCODE_SCHEMAS.includes(schema))
    .map((schema) => opcodeKey(schema.context, schema.tag)));
  assert.equal(coverage.seen.size, observedKeys.size);
  for (const key of observedKeys) {
    assert.equal(coverage.seen.has(key), true, `missing observed PAT opcode ${key}`);
  }
  assert.equal(coverage.seen.has('prst:PRPA'), false);
});

test('synthetic PAT fixtures cover PRPA, field decoding, pixel payload slices, and duplicate record resolution', () => {
  const prst = concatParts(
    tag('PRST'),
    u32le(7),
    tag('PRXY'), i32le(194), i32le(-99),
    tag('PRZM'), f32le(0.5), f32le(0.25),
    tag('PRAL'), Buffer.from([1]),
    tag('PRPA'), u32le(0x12345678),
    tag('PRID'), u32le(9),
    tag('PRED'),
  );
  const pst = makePst(3, [tag('PANM'), paddedAscii('PatternA', 32), prst]);
  const ppst = makePpst(0, [
    tag('PPNM'), paddedAscii('SpriteA', 32),
    tag('PPCC'), u32le(1), u32le(2),
    tag('PPSS'), u32le(3), u32le(4),
    tag('PPJP'), u32le(5), u32le(6),
    tag('PPUV'), u32le(7), u32le(8), u32le(9), u32le(10),
    tag('PPTP'), u32le(11),
    tag('PPTX'), u32le(12),
  ]);
  const firstPayload = Buffer.from(Array.from({ length: 16 }, (_, index) => index + 1));
  const secondPayload = Buffer.from([0xde, 0xad, 0xbe, 0xef]);
  const pgstFirst = makePgst(0, [
    tag('PGNM'), paddedAscii('GraphA', 32),
    tag('PGTP'), u32le(2),
    tag('PGTX'), u32le(2), u32le(2), u32le(32), firstPayload,
  ]);
  const pgstSecond = makePgst(0, [
    tag('PGNM'), paddedAscii('GraphB', 32),
    tag('PGTP'), u32le(3),
    tag('PGTX'), u32le(1), u32le(1), u32le(32), secondPayload,
  ]);
  const parsed = parsePat(makePat([pst, ppst, pgstFirst, pgstSecond]));
  assert.deepEqual(validatePat(parsed), []);
  assert.equal(parsed.records.length, 4);
  assert.equal(parsed.patterns.length, 1);
  assert.equal(parsed.patterns[0].name, 'PatternA');
  assert.equal(parsed.patterns[0].patternIndex, 3);
  assert.equal(parsed.patterns[0].subRecords.length, 1);
  const prstInstruction = parsed.patterns[0].subRecords[0].instruction;
  assert.equal(prstInstruction.fields.id, 7);
  const fields = new Map(prstInstruction.children.map((child) => [child.tag, child]));
  assert.deepEqual(fields.get('PRXY').fields, { x: 194, y: -99 });
  assert.equal(fields.get('PRXY').operandLength, 8);
  assert.deepEqual(fields.get('PRZM').fields, { x: 0.5, y: 0.25 });
  assert.deepEqual(fields.get('PRAL').fields, { value: 1 });
  assert.equal(fields.get('PRPA').observedInRetail, false);
  assert.deepEqual(fields.get('PRPA').fields, { value: 0x12345678 });
  assert.deepEqual(Buffer.from(fields.get('PRPA').operand), u32le(0x12345678));
  assert.deepEqual(fields.get('PRID').fields, { value: 9, id: 9 });
  assert.equal(fields.get('PRPA').operandOffset - fields.get('PRPA').offset, 4);

  assert.equal(parsed.sprites.length, 1);
  assert.equal(parsed.sprites[0].name, 'SpriteA');
  assert.equal(parsed.graphics.length, 2);
  assert.equal(parsed.graphics[0].width, 2);
  assert.equal(parsed.graphics[0].height, 2);
  assert.equal(parsed.graphics[0].bitsPerPixel, 32);
  assert.deepEqual(Buffer.from(parsed.graphics[0].pixelData), firstPayload);
  assert.equal(parsed.graphics[1].name, 'GraphB');
  assert.deepEqual(Buffer.from(parsed.graphics[1].pixelData), secondPayload);

  const resolution = resolvePatRecords(parsed);
  assert.equal(resolution.records.length, 3);
  assert.equal(resolution.duplicateRecordCount, 1);
  assert.equal(resolution.byKey.get('PGST:0'), parsed.records[3]);
  assert.deepEqual(resolution.overrides.get('PGST:0').map((record) => record.index), [2, 3]);
});

test('HA6 and PAT steppers are deterministic and visit instructions in source order', () => {
  const ha6 = parseHa6(readRaw('0002/data/akaakiha_0_r.HA6'));
  const flat = flattenHa6Instructions(ha6);
  const coverage = collectOpcodeCoverage(flat);
  assert.equal(coverage.totalInstructions, flat.length);
  assert.equal(coverage.counts.get('ha6:PSTR'), 1000);

  const stepper = createHa6Stepper(ha6);
  assert.equal(stepper.steps.length, flat.length);
  assert.deepEqual(stepper.steps.map((step) => step.instruction), flat);
  assert.equal(stepper.done, false);
  const firstThree = [stepper.step(), stepper.step(), stepper.step()];
  assert.deepEqual(firstThree.map((step) => step.instruction.tag), ['_STR', 'PSTR', 'PTT2']);
  assert.deepEqual(firstThree.slice(1).map((step) => step.instruction.offset), [0x28, 0x30]);
  assert.equal(stepper.step().instruction.tag, 'PEND');
  assert.equal(stepper.peek().instruction.tag, 'PSTR');
  stepper.reset();
  assert.equal(stepper.peek().instruction.tag, '_STR');
  let previousOffset = -1;
  let visited = 0;
  while (!stepper.done) {
    const step = stepper.step();
    assert.ok(step);
    assert.equal(step.fileOrder, visited);
    assert.ok(step.instruction.offset > previousOffset, `non-increasing HA6 offset ${step.instruction.offset}`);
    previousOffset = step.instruction.offset;
    visited += 1;
  }
  assert.equal(visited, flat.length);
  assert.equal(stepper.step(), null);

  const pat = parsePat(readRaw('0002/data/ries.pat'));
  const patFlat = flattenPatInstructions(pat);
  const patStepper = createPatStepper(pat);
  assert.equal(patStepper.steps.length, patFlat.length);
  let previousPatOffset = -1;
  const firstPass = [];
  while (!patStepper.done) {
    const step = patStepper.step();
    assert.ok(step);
    assert.ok(step.instruction.offset > previousPatOffset);
    previousPatOffset = step.instruction.offset;
    firstPass.push(step.instruction);
  }
  patStepper.reset();
  const secondPass = [];
  while (!patStepper.done) {
    secondPass.push(patStepper.step().instruction);
  }
  assert.deepEqual(secondPass, firstPass);
  assert.equal(firstPass[0].tag, '_STR');
  assert.equal(firstPass.at(-1).tag, '_END');
});

test('malformed HA6 and PAT inputs throw descriptive errors', () => {
  assert.throws(() => parseHa6(new Uint8Array(0)), /invalid HA6 header/);
  assert.throws(
    () => parseHa6(concatParts(paddedAscii('Hantei6DataFile', 32), Buffer.alloc(8))),
    /_STR/,
  );
  assert.throws(
    () => parseHa6(concatParts(paddedAscii('Hantei6DataFile', 32), tag('_STR'), u32le(0))),
    /_END/,
  );
  assert.throws(
    () => parseHa6(concatParts(makeHa6([]), Buffer.from([0]))),
    /trailing bytes/,
  );
  assert.throws(
    () => parseHa6(makeHa6([{ id: 0, body: tag('ZZZZ') }], 1)),
    /unknown pstr opcode/,
  );
  assert.throws(
    () => parseHa6(makeHa6([{ id: 0, body: concatParts(tag('PDS2'), u32le(33)) }], 1)),
    /exceeds the engine's 32-byte buffer/,
  );
  const truncatedEf = makeMinimalState(
    concatParts(tag('EFST'), u32le(0), tag('EFPR'), u32le(10)),
  );
  assert.throws(
    () => parseHa6(makeHa6([{ id: 0, body: makePds2Body([1, 0, 0, 0, 0, 0, 0, 1], [truncatedEf]) }], 1)),
    /truncated EFPR array/,
  );

  assert.throws(
    () => parsePat(paddedAscii('PAniDataFile', 32)),
    /_STR/,
  );
  assert.throws(
    () => parsePat(makePat([tag('XXXX')])),
    /unknown pat opcode/,
  );
  const truncatedTexture = makePgst(0, [
    tag('PGNM'), paddedAscii('Graph', 32),
    tag('PGTP'), u32le(1),
    tag('PGTX'), u32le(2), u32le(2), u32le(32), Buffer.from([1, 2, 3, 4]),
  ]);
  assert.throws(
    () => parsePat(makePat([truncatedTexture])),
    /truncated PGTX pixel payload/,
  );
  assert.throws(
    () => parsePat(concatParts(makePat([]), Buffer.from([0]))),
    /trailing bytes/,
  );
});

