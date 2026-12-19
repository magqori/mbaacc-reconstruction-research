import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT, RECON_ROOT, readReconJson } from './helpers.mjs';

const BINARY_SHA256 = '6d1415ca9573100e86a779ac2f81e9bedd322664e3daeae0229a67d13720310a';

const functionsCatalog = readReconJson('catalog', 'functions.json');
const labeledAtlas = readReconJson('catalog', 'functions_labeled.json');
const atlasSummary = readReconJson('catalog', 'function_atlas_summary.json');
const callGraph = readReconJson('catalog', 'call_graph.json');
const positionsDoc = readReconJson('catalog', 'positions.json');
const positionsSummary = readReconJson('catalog', 'positions_summary.json');
const uiDoc = readReconJson('catalog', 'ui_markers.json');
const uiSummary = readReconJson('catalog', 'ui_markers_summary.json');
const assetManifest = readReconJson('assets', 'asset_manifest.json');
const voicesIndex = readReconJson('catalog', 'voices.json');
const voicesSummary = readReconJson('catalog', 'voices_summary.json');
const audioInventory = readReconJson('catalog', 'audio_inventory.json');
const voiceAssets = readReconJson('catalog', 'voice_assets.json');
const battleVoiceCues = readReconJson('catalog', 'battle_voice_cues.json');
const storyVoiceRefs = readReconJson('catalog', 'story_voice_references.json');
const winQuotes = readReconJson('catalog', 'win_quotes.json');
const bgmTracks = readReconJson('catalog', 'bgm_tracks.json');
const audioUnreferenced = readReconJson('catalog', 'audio_unreferenced.json');
const ghidra = readReconJson('catalog', 'evidence', 'ghidra_crosschecks.json');
const zword = readReconJson('catalog', 'evidence', 'zword_crosschecks.json');
const mcpSummary = readReconJson('catalog', 'evidence', 'mcp_evidence_summary.json');

function reconFile(relative) {
  return path.resolve(RECON_ROOT, ...relative.split('/'));
}

function projectFile(relative) {
  return path.resolve(PROJECT_ROOT, ...relative.split('/'));
}

function assertNonEmptyString(value, label) {
  assert.equal(typeof value, 'string', `${label} must be a string`);
  assert.ok(value.length > 0, `${label} must not be empty`);
}

function assertNonEmptyFile(file, label = file) {
  assert.ok(fs.existsSync(file), `${label} must exist`);
  const info = fs.statSync(file);
  assert.ok(info.isFile(), `${label} must be a file`);
  assert.ok(info.size > 0, `${label} must not be empty`);
  return info.size;
}

function headerOf(file) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/, 1)[0];
}

function indexById(rows, key = 'id') {
  return new Map(rows.map((row) => [row[key], row]));
}

function countBy(items, keyFn) {
  const counts = {};
  for (const item of items) {
    const key = keyFn(item);
    counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

function expectBox(row, [x, y, width, height]) {
  assert.ok(row, 'expected position row to exist');
  assert.equal(row.x, x, `${row.id} x`);
  assert.equal(row.y, y, `${row.id} y`);
  assert.equal(row.width, width, `${row.id} width`);
  assert.equal(row.height, height, `${row.id} height`);
}

test('function catalog and semantic atlas cover all 5,448 functions exactly once', () => {
  assert.equal(functionsCatalog.function_count, 5448);
  assert.equal(functionsCatalog.functions.length, 5448);
  assert.equal(labeledAtlas.format, 'mbaacc-function-atlas-v1');
  assert.equal(labeledAtlas.functions.length, 5448);

  const catalogByAddress = indexById(functionsCatalog.functions, 'address');
  const labeledByAddress = indexById(labeledAtlas.functions, 'address');
  assert.equal(catalogByAddress.size, 5448);
  assert.equal(labeledByAddress.size, 5448);
  assert.deepEqual([...labeledByAddress.keys()].sort(), [...catalogByAddress.keys()].sort());

  const splitFiles = new Set();
  for (const row of functionsCatalog.functions) {
    assertNonEmptyString(row.split_file, `split_file for ${row.address}`);
    splitFiles.add(row.split_file);
  }
  assert.equal(splitFiles.size, 5448);
  for (const relative of splitFiles) {
    assertNonEmptyFile(reconFile(relative), relative);
  }
  for (const row of functionsCatalog.functions) {
    assert.ok(typeof row.is_thunk === 'boolean', `${row.address}.is_thunk must be boolean`);
    assert.ok(typeof row.no_return === 'boolean', `${row.address}.no_return must be boolean`);
    assertNonEmptyString(row.body_ranges, `${row.address}.body_ranges`);
    if (row.split_kind === 'thunk_stub') {
      const text = fs.readFileSync(reconFile(row.split_file), 'utf8');
      assert.match(text, /\/\* THUNK \(/, `${row.address} must use a machine-code thunk stub`);
      assert.match(text, /\/\/ target:/, `${row.address} thunk stub must name its target`);
    }
  }

  const allowedConfidence = new Set(['Verified', 'High', 'Medium', 'Low']);
  for (const row of labeledAtlas.functions) {
    for (const key of ['label', 'semantic_name', 'subsystem', 'confidence', 'evidence', 'classification_method', 'split_file']) {
      assertNonEmptyString(row[key], `${row.address}.${key}`);
    }
    assert.ok(allowedConfidence.has(row.confidence), `${row.address} confidence ${row.confidence}`);
    assert.ok(splitFiles.has(row.split_file), `${row.address} split file matches catalog`);
    assert.equal(catalogByAddress.get(row.address).split_file, row.split_file);
  }
});

test('function atlas curation, direct content matches, and confidence counts reconcile', () => {
  const curated = labeledAtlas.functions.filter((row) => row.classification_method === 'curated');
  assert.ok(curated.length >= 178, `expected at least 178 curated roles, got ${curated.length}`);
  assert.equal(curated.length, labeledAtlas.coverage.with_curated_role);
  assert.equal(curated.length, atlasSummary.coverage.with_curated_role);
  assert.equal(labeledAtlas.functions.filter((row) => row.label_kind === 'curated').length, curated.length);

  const directMatches = labeledAtlas.functions.filter((row) => row.label_kind === 'curated' || row.label_kind === 'content_rule');
  assert.equal(directMatches.length, 323);
  assert.equal(directMatches.length, atlasSummary.coverage.with_direct_content_match);

  const confidenceCounts = countBy(labeledAtlas.functions, (row) => row.confidence);
  assert.deepEqual(confidenceCounts, { High: 1722, Low: 3257, Medium: 467, Verified: 2 });
  assert.deepEqual(labeledAtlas.coverage.confidence_counts, confidenceCounts);
  assert.deepEqual(atlasSummary.coverage.confidence_counts, confidenceCounts);
  assert.equal(Object.values(confidenceCounts).reduce((sum, value) => sum + value, 0), 5448);

  const labelKindCounts = countBy(labeledAtlas.functions, (row) => row.label_kind);
  assert.deepEqual(labelKindCounts, {
    content_rule: 119,
    curated: 204,
    graph_inferred: 888,
    module_and_evidence: 940,
    module_inferred: 1834,
    named_symbol: 304,
    structure: 1159,
  });
  assert.deepEqual(labeledAtlas.coverage.label_kind_counts, labelKindCounts);
});

test('catalog-only function 004db690 is preserved and labeled in the FilePac subsystem', () => {
  const row = indexById(labeledAtlas.functions, 'address').get('004db690');
  assert.ok(row, '004db690 must exist in the labeled atlas');
  assert.ok(indexById(functionsCatalog.functions, 'address').has('004db690'));
  assert.match(row.label, /Memory-stream/i);
  assert.equal(row.subsystem, 'FilePacAndVFS');
  assert.equal(row.confidence, 'Medium');
  assert.equal(row.classification_method, 'curated');
  assert.equal(row.body_size, 83);
  assert.equal(row.body_ranges, '[[004db690, 004db6e2]]');
  assert.equal(row.callee_count, 3);
  assertNonEmptyString(row.evidence, '004db690 evidence');
  assertNonEmptyFile(reconFile(row.split_file), row.split_file);
});

test('corrected call graph contains real direct call edges and resolves every endpoint', () => {
  assert.equal(callGraph.node_count, 5448);
  assert.equal(callGraph.nodes.length, 5448);
  assert.equal(callGraph.edge_count, 12227);
  assert.equal(callGraph.edges.length, 12227);
  assert.equal(callGraph.call_expression_count, 19730);
  assert.deepEqual(callGraph.unresolved_targets, {});
  assert.notEqual(callGraph.edge_count, 9242);

  const nodeAddresses = new Set(callGraph.nodes.map((node) => node.address));
  assert.equal(nodeAddresses.size, 5448);
  assert.deepEqual([...nodeAddresses].sort(), labeledAtlas.functions.map((row) => row.address).sort());

  for (const edge of callGraph.edges) {
    assert.ok(nodeAddresses.has(edge.from), `edge source ${edge.from}`);
    assert.ok(nodeAddresses.has(edge.to), `edge target ${edge.to}`);
    assertNonEmptyString(edge.from_name, 'edge from_name');
    assertNonEmptyString(edge.to_name, 'edge to_name');
    assert.ok(Number.isInteger(edge.count) && edge.count > 0);
    assert.ok(['call', 'thunk', 'call+thunk'].includes(edge.kind), `edge kind ${edge.kind}`);
  }
  assert.equal(callGraph.edges.filter((edge) => edge.from === edge.to).length, 8);
  assert.equal(callGraph.edges.filter((edge) => edge.kind === 'thunk').length, 29);
  assert.equal(callGraph.edges.reduce((sum, edge) => sum + edge.count, 0), callGraph.call_expression_count);
});

test('repaired call graph resolves named targets, duplicate _free thunks, and tail calls', () => {
  const edgeByPair = new Map(callGraph.edges.map((edge) => [`${edge.from}->${edge.to}`, edge]));
  assert.equal(edgeByPair.get('00401050->004e6340')?.count, 1, 'named _memset call must be present');
  assert.equal(edgeByPair.get('00415770->004de578')?.count, 7, 'D3DXMatrixMultiply thunk calls must be present');
  assert.equal(edgeByPair.get('004e3d7e->004e3b9e')?.count, 1, 'entry tail call to __tmainCRTStartup must be present');
  assert.equal(edgeByPair.get('004e3d7e->004ebb32')?.count, 1, 'entry call to ___security_init_cookie must be present');
  assert.equal(edgeByPair.get('004dc050->004db690')?.count, 1, 'FilePac parser must call restored 004db690');
  assert.equal(edgeByPair.get('004dc050->004e02f3')?.count, 9, 'FilePac parser _free calls must resolve per target');
  assert.equal(edgeByPair.get('004dc050->004e0307')?.count, 1, 'FilePac parser second _free thunk must be resolved separately');
  assert.equal(edgeByPair.get('00439170->004063d0')?.count, 1, 'tail call must remain an edge');
  assert.equal(edgeByPair.get('00439170->004e00d0')?.count, 1, 'direct _free implementation call must be present');
  assert.equal(edgeByPair.get('004e02f3->004e00d0')?.kind, 'thunk');
  assert.equal(edgeByPair.get('004e0307->004e02f3')?.kind, 'thunk');
});

test('repaired decompilation fixes false no-return truncation and mismatched bodies', () => {
  const functionsByAddress = indexById(functionsCatalog.functions, 'address');
  const labeledByAddress = indexById(labeledAtlas.functions, 'address');
  const split = (address) => fs.readFileSync(reconFile(functionsByAddress.get(address).split_file), 'utf8');

  assert.equal(functionsByAddress.get('004011c0').body_size, 19);
  assert.equal(functionsByAddress.get('004011c0').body_ranges, '[[004011c0, 004011d2]]');
  assert.equal(functionsByAddress.get('004011c0').line_count, 13);
  assert.ok(split('004011c0').includes('_free(unaff_ESI);'));
  assert.ok(!split('004011c0').includes('FUN_004e0177'), '004011c0 must not include the next function body');

  assert.equal(functionsByAddress.get('0040ea00').body_size, 21);
  assert.equal(functionsByAddress.get('0040ea00').body_ranges, '[[0040ea00, 0040ea14]]');
  assert.ok(!split('0040ea00').includes('FUN_004e0675'), '0040ea00 must not include FUN_0040ea20');

  assert.equal(functionsByAddress.get('004dc050').body_size, 1610);
  assert.equal(functionsByAddress.get('004dc050').body_ranges, '[[004dc050, 004dc699]]');
  assert.ok(split('004dc050').includes('FUN_004db690'));
  assert.ok(!split('004dc050').includes('Subroutine does not return'), 'FilePac parser must not be truncated');

  assert.equal(functionsByAddress.get('004e3d7e').body_size, 10);
  assert.ok(split('004e3d7e').includes('___tmainCRTStartup();'));
  assert.ok(!split('004e3d7e').includes('__wincmdln'), 'entry must not inline __tmainCRTStartup');

  for (const address of ['004e02f3', '004e0307', '00413cd0', '004de554', '004e4503']) {
    const row = functionsByAddress.get(address);
    assert.equal(row.is_thunk, true, `${address} must be flagged as a thunk`);
    assert.equal(row.split_kind, 'thunk_stub', `${address} must use a thunk stub`);
    const text = split(address);
    assert.match(text, /\/\* THUNK \(/);
    assert.match(text, /\/\/ target:/);
    assert.ok(!text.includes('HeapFree'), `${address} must not duplicate the _free target body`);
  }
  assert.ok(split('004e02f3').includes('JMP 0x004e00d0'));
  assert.ok(split('004e0307').includes('JMP 0x004e02f3'));
  assert.ok(split('004de554').includes('JMP dword ptr [0x0051b3f0]'));

  assert.match(labeledByAddress.get('005187ac').role, /cleanup block/i);
  assert.doesNotMatch(labeledByAddress.get('005187ac').role, /metadata record/i);
  assert.match(labeledByAddress.get('0041121c').role, /catch-all exception handler block/i);
  assert.match(labeledByAddress.get('0042f286').role, /switch jump-table case block/i);
  assert.match(labeledByAddress.get('0040dae0').role, /^Unverified /);
  assert.notEqual(labeledByAddress.get('0040dae0').subsystem, 'StartupAndRuntime');
  assert.equal(labeledAtlas.coverage.subsystem_counts.TimingAndThreading, undefined);

  for (const row of labeledAtlas.functions) {
    for (const symbol of row.data_symbols) {
      assert.ok(!['x<;', 'stﾀ', 'lき', 'tvｽ'].includes(symbol), `${row.address} leaked garbage data symbol ${symbol}`);
    }
  }
});

test('function atlas summary and documentation artifacts agree with the catalogs', () => {
  assert.equal(atlasSummary.format, 'mbaacc-function-atlas-v1');
  assert.equal(atlasSummary.function_count, 5448);
  assert.equal(atlasSummary.coverage.functions, 5448);
  assert.equal(atlasSummary.coverage.with_internal_call_graph_edges, 5236);
  assert.equal(atlasSummary.coverage.with_literal_or_data_strings, 409);
  assert.equal(atlasSummary.coverage.with_imported_api_calls, 2861);
  assert.equal(atlasSummary.coverage.with_curated_role, labeledAtlas.coverage.with_curated_role);
  assert.equal(atlasSummary.coverage.with_direct_content_match, 323);
  assert.equal(atlasSummary.coverage.with_graph_evidence, 1092);
  assert.ok(atlasSummary.coverage.cluster_count >= 200);
  assert.equal(atlasSummary.coverage.cluster_count, labeledAtlas.coverage.cluster_count);
  assert.equal(labeledAtlas.clusters.length, atlasSummary.coverage.cluster_count);
  assert.equal(labeledAtlas.clusters.reduce((sum, cluster) => sum + cluster.count, 0), 5448);
  assert.equal(atlasSummary.top_clusters.length, 50);
  assert.ok(atlasSummary.top_clusters.every((cluster) => cluster.count > 0));

  const atlasDir = reconFile('catalog/function_atlas');
  for (const name of ['README.md', 'curated_crosswalk.md', 'hotspots.md', 'low_confidence_register.md']) {
    assertNonEmptyFile(path.join(atlasDir, name), name);
  }
  const subsystemFiles = fs.readdirSync(path.join(atlasDir, 'subsystems')).filter((name) => name.endsWith('.md'));
  assert.ok(subsystemFiles.length >= 40);
  for (const name of subsystemFiles) {
    assertNonEmptyFile(path.join(atlasDir, 'subsystems', name), name);
  }

  const readme = fs.readFileSync(path.join(atlasDir, 'README.md'), 'utf8');
  for (const needle of ['5,448', '204', '323', '409', '2,861', '5,236']) {
    assert.ok(readme.includes(needle), `atlas README should mention ${needle}`);
  }
  assert.ok(readme.includes('1,054'), 'atlas README should report 1,054 classified unwind cleanup blocks');
  assert.ok(!readme.includes('1,071'), 'atlas README must not double-count 17 Unwind@ thunk stubs as cleanup blocks');
  const crosswalk = fs.readFileSync(path.join(atlasDir, 'curated_crosswalk.md'), 'utf8');
  assert.ok(crosswalk.includes('00483b20'));
  assert.ok(crosswalk.includes('0041c330'));

  assertNonEmptyFile(reconFile('catalog/functions_labeled.csv'));
  assertNonEmptyFile(reconFile('catalog/function_atlas/functions_labeled.csv'));
  assertNonEmptyFile(reconFile('catalog/function_atlas/functions_labeled.json'));
  assert.ok(headerOf(reconFile('catalog/functions_labeled.csv')).startsWith('address,ghidra_name,label,'));
});

test('positions index has 324 unique records across 24 screens and four coordinate spaces', () => {
  assert.equal(positionsDoc.format, 'mbaacc-positions-index-v1');
  assert.equal(positionsDoc.positions.length, 324);
  assert.deepEqual(positionsDoc.summary, positionsSummary.summary);
  assert.equal(positionsDoc.summary.total, 324);
  assert.equal(positionsDoc.summary.browser_entries, 265);
  assert.equal(positionsDoc.summary.native_entries, 59);
  assert.equal(positionsDoc.summary.screenshot_entries, 29);
  assert.equal(new Set(positionsDoc.positions.map((row) => row.id)).size, 324);
  assert.equal(new Set(positionsDoc.positions.map((row) => row.screen)).size, 24);

  assert.deepEqual(countBy(positionsDoc.positions, (row) => row.source_kind), {
    'browser-shell': 265,
    'native-config': 1,
    'native-decomp': 29,
    'native-screenshot-metadata': 29,
  });
  assert.deepEqual(countBy(positionsDoc.positions, (row) => row.coordinate_space), {
    'browser-800x600': 265,
    'native-render-640x480': 29,
    'native-window-pixels': 1,
    'screenshot-pixels': 29,
  });
  assert.deepEqual(positionsDoc.summary.by_source_kind, countBy(positionsDoc.positions, (row) => row.source_kind));
  assert.deepEqual(positionsDoc.summary.by_coordinate_space, countBy(positionsDoc.positions, (row) => row.coordinate_space));
  assert.deepEqual(positionsDoc.summary.by_screen, countBy(positionsDoc.positions, (row) => row.screen));

  assert.deepEqual(positionsDoc.coordinate_systems['native-render-640x480'], {
    width: 640,
    height: 480,
    origin: 'top-left',
    evidence: '0x280 x 0x1e0 in native render calls',
  });
  assert.deepEqual(positionsDoc.coordinate_systems['native-window-pixels'], {
    width: 800,
    height: 600,
    origin: 'top-left',
    evidence: 'System/_App.ini ScreenW/ScreenH',
  });
  assert.deepEqual(positionsDoc.coordinate_systems['browser-800x600'], {
    width: 800,
    height: 600,
    origin: 'top-left',
    evidence: 'reconstruction/game/game.js WIDTH/HEIGHT',
  });
});

test('every position row has valid provenance, source line, locator, and geometry', () => {
  const sourceCache = new Map();
  function sourceText(relative) {
    const file = projectFile(relative);
    if (!sourceCache.has(file)) {
      sourceCache.set(file, fs.readFileSync(file, 'utf8'));
    }
    return sourceCache.get(file);
  }

  const allowedConfidence = new Set(['Verified', 'High', 'Medium', 'Low']);
  for (const row of positionsDoc.positions) {
    for (const key of ['id', 'source_kind', 'source_file', 'coordinate_space', 'screen', 'element', 'role', 'position_kind', 'evidence', 'confidence']) {
      assertNonEmptyString(row[key], `${row.id}.${key}`);
    }
    assert.ok(allowedConfidence.has(row.confidence), `${row.id} confidence ${row.confidence}`);

    const sourceFile = projectFile(row.source_file);
    assert.ok(fs.existsSync(sourceFile), `${row.id} source file ${row.source_file}`);
    assert.ok(fs.statSync(sourceFile).isFile(), `${row.id} source file is not a file`);

    for (const key of ['x', 'y', 'width', 'height']) {
      const value = row[key];
      if (value !== null && value !== undefined) {
        assert.equal(typeof value, 'number', `${row.id}.${key} must be numeric`);
        assert.ok(Number.isFinite(value), `${row.id}.${key} must be finite`);
      }
    }

    if (row.position_kind === 'scale') {
      assert.ok(`${row.notes} ${row.evidence}`.includes('1.25'), `${row.id} must document the 1.25 scale`);
      assert.ok(row.locator && sourceText(row.source_file).includes(row.locator), `${row.id} locator`);
      continue;
    }

    if (row.source_file.toLowerCase().endsWith('.png')) {
      assert.equal(row.source_kind, 'native-screenshot-metadata');
    } else {
      const text = sourceText(row.source_file);
      const lines = text.split(/\r?\n/);
      assert.ok(Number.isInteger(row.source_line), `${row.id} source_line must be an integer`);
      assert.ok(row.source_line >= 1 && row.source_line <= lines.length, `${row.id} source_line ${row.source_line} within ${row.source_file}`);
      if (row.source_kind === 'browser-shell') {
        assert.ok(
          row.source_file === 'reconstruction/game/game.js' || row.source_file === 'reconstruction/game/game.css',
          `${row.id} browser source file`,
        );
        assertNonEmptyString(row.locator, `${row.id}.locator`);
        assert.ok(text.includes(row.locator), `${row.id} locator not found in ${row.source_file}`);
      }
    }

    const boxKinds = new Set(['box', 'full_frame', 'grid', 'screenshot', 'viewport']);
    if (boxKinds.has(row.position_kind)) {
      for (const key of ['x', 'y', 'width', 'height']) {
        assert.equal(typeof row[key], 'number', `${row.id}.${key} is required for ${row.position_kind}`);
      }
      assert.ok(row.width > 0, `${row.id} width must be positive`);
      assert.ok(row.height > 0, `${row.id} height must be positive`);
    } else if (row.position_kind === 'baseline' || row.position_kind === 'transform') {
      assert.equal(typeof row.x, 'number', `${row.id}.x is required for ${row.position_kind}`);
      assert.equal(typeof row.y, 'number', `${row.id}.y is required for ${row.position_kind}`);
    } else if (row.position_kind === 'anchor') {
      assert.ok(
        (typeof row.x === 'number' && Number.isFinite(row.x)) || (typeof row.y === 'number' && Number.isFinite(row.y)),
        `${row.id} anchor needs at least one finite coordinate`,
      );
    }
  }
});

test('positions capture browser HUD, menus, character grid, stage select, and story anchors', () => {
  const byId = indexById(positionsDoc.positions);

  expectBox(byId.get('browser_battle_battle_lifebar_left'), [46, 79, 320, 19]);
  expectBox(byId.get('browser_battle_battle_lifebar_right'), [434, 79, 320, 19]);
  expectBox(byId.get('browser_battle_battle_timer'), [400, 94, 98, 98]);
  assert.ok(byId.get('browser_battle_battle_timer').notes.includes('radius 48'));
  assert.equal(byId.get('browser_battle_battle_moon_left').x, 35);
  assert.equal(byId.get('browser_battle_battle_moon_left').y, 108);
  assert.equal(byId.get('browser_battle_battle_moon_right').x, 765);
  assert.equal(byId.get('browser_battle_battle_moon_right').y, 108);
  expectBox(byId.get('browser_battle_battle_meter_left'), [24, 554, 304, 32]);
  expectBox(byId.get('browser_battle_battle_meter_right'), [472, 554, 304, 32]);
  assert.equal(byId.get('browser_battle_battle_combo_left').x, 72);
  assert.equal(byId.get('browser_battle_battle_combo_left').y, 196);
  assert.equal(byId.get('browser_battle_battle_combo_right').x, 728);
  assert.equal(byId.get('browser_battle_battle_combo_right').y, 196);

  const transform = byId.get('browser_battle_battle_world_to_screen');
  assert.ok(transform);
  assert.equal(transform.x, 400);
  assert.equal(transform.y, 500);
  assert.ok(transform.notes.includes('128') && transform.notes.includes('1.25'));

  expectBox(byId.get('browser_result_result_action_bar'), [0, 548, 800, 52]);

  const optionRows = positionsDoc.positions
    .filter((row) => row.id.startsWith('browser_options_option_row_'))
    .sort((left, right) => left.id.localeCompare(right.id));
  assert.equal(optionRows.length, 20);
  assert.deepEqual(optionRows.map((row) => row.y), [81, 101, 121, 141, 161, 186, 206, 230, 250, 270, 290, 310, 334, 354, 378, 398, 420, 435, 450, 465]);
  for (const row of optionRows) {
    assert.equal(row.x, 122);
    assert.equal(row.width, 460);
    assert.equal(row.height, 15);
  }

  const slots = positionsDoc.positions
    .filter((row) => row.id.startsWith('browser_characterselect_csel_slot_'))
    .sort((left, right) => left.id.localeCompare(right.id));
  assert.equal(slots.length, 32);
  assert.deepEqual([...new Set(slots.map((row) => row.x))].sort((a, b) => a - b), [288, 332, 376, 420, 464, 508]);
  assert.deepEqual([...new Set(slots.map((row) => row.y))].sort((a, b) => a - b), [55, 100, 145, 190, 235, 280]);
  for (const row of slots) {
    assert.equal(row.width, 37);
    assert.equal(row.height, 42);
  }
  expectBox(byId.get('browser_characterselect_csel_slot_00'), [288, 55, 37, 42]);
  expectBox(byId.get('browser_characterselect_csel_random_slot'), [378, 335, 44, 44]);
  expectBox(byId.get('browser_characterselect_csel_main_portrait'), [424, -34, 560, 560]);
  expectBox(byId.get('browser_characterselect_csel_floor_ring'), [400, 518, 332, 76]);

  expectBox(byId.get('browser_stageselect_stage_preview_outer'), [476, 334, 264, 106]);
  expectBox(byId.get('browser_stageselect_stage_preview_inner'), [480, 338, 256, 98]);
  expectBox(byId.get('browser_stageselect_stage_list_slot_00'), [42, 88, 168, 19]);
  expectBox(byId.get('browser_stageselect_stage_list_slot_01'), [42, 109, 168, 19]);

  expectBox(byId.get('browser_story_story_dialogue_box'), [0, 0, 800, 210]);
  const storyText = byId.get('browser_story_story_dialogue_text');
  assert.equal(storyText.x, 18);
  assert.equal(storyText.y, 83);
  assert.equal(storyText.width, 746);
  assert.equal(storyText.height, 155);
  assert.ok(storyText.locator.includes('18, 83 + index * 31'));
  assert.equal(byId.get('browser_story_story_name_plate').x, 164);
  assert.equal(byId.get('browser_story_story_name_plate').y, 552);

  const mainHeader = byId.get('browser_mainmenu_main_menu_header');
  assert.ok(mainHeader);
  assert.equal(mainHeader.x, 42);
  assert.equal(mainHeader.y, 54);
});

test('positions capture 640x480 native decompilation anchors and browser scene scale', () => {
  const byId = indexById(positionsDoc.positions);
  const gameJs = fs.readFileSync(projectFile('reconstruction/game/game.js'), 'utf8');
  for (const needle of [
    'const WIDTH = 800;',
    'const HEIGHT = 600;',
    'const NATIVE_WIDTH = 640;',
    'const NATIVE_HEIGHT = 480;',
    'const SCENE_SCALE = WIDTH / NATIVE_WIDTH;',
  ]) {
    assert.ok(gameJs.includes(needle), `game.js should contain ${needle}`);
  }

  const nativeWindow = byId.get('native_global_native_default_window');
  expectBox(nativeWindow, [0, 0, 800, 600]);
  assert.equal(nativeWindow.coordinate_space, 'native-window-pixels');
  assert.equal(nativeWindow.source_file, 'System/_App.ini');
  assert.equal(nativeWindow.locator, 'ScreenW= 800');
  assert.ok(nativeWindow.evidence.includes('ScreenW=800'));
  assert.equal(nativeWindow.source_line, 4);

  const nativeFrame = byId.get('browser_global_browser_scene_native_frame');
  expectBox(nativeFrame, [0, 0, 640, 480]);
  assert.equal(nativeFrame.coordinate_space, 'browser-800x600');

  const scale = byId.get('browser_global_browser_scene_scale');
  assert.equal(scale.position_kind, 'scale');
  assert.equal(scale.locator, 'const SCENE_SCALE = WIDTH / NATIVE_WIDTH;');
  assert.ok(scale.notes.includes('1.25'));
  assert.ok(scale.evidence.includes('1.25'));
  assert.ok(scale.evidence.includes('800 / 640'));

  const nativeDecomp = positionsDoc.positions.filter((row) => row.source_kind === 'native-decomp');
  assert.equal(nativeDecomp.length, 29);
  assert.ok(nativeDecomp.every((row) => row.coordinate_space === 'native-render-640x480'));
  assert.ok(nativeDecomp.filter((row) => row.width === 640 && row.height === 480).length >= 15);

  const warningLines = nativeDecomp
    .filter((row) => row.id.startsWith('native_title_warning_line_'))
    .sort((left, right) => left.id.localeCompare(right.id));
  assert.equal(warningLines.length, 10);
  assert.deepEqual(warningLines.map((row) => row.y), [48, 112, 144, 176, 208, 240, 272, 304, 336, 368]);
  for (const row of warningLines) {
    assert.equal(row.position_kind, 'baseline');
    assert.equal(row.x, 640);
    assert.equal(row.coordinate_space, 'native-render-640x480');
  }
  expectBox(byId.get('native_nativerendering_status_bar_left'), [216, 0, 114, 14]);
  expectBox(byId.get('native_nativerendering_status_bar_right'), [327, 0, 86, 14]);
});

test('positions CSV and documentation are present and searchable', () => {
  const csv = reconFile('catalog/positions.csv');
  assertNonEmptyFile(csv);
  assert.ok(headerOf(csv).startsWith('id,coordinate_space,screen,'));
  const doc = reconFile('docs/POSITIONS_INDEX.md');
  const size = assertNonEmptyFile(doc);
  assert.ok(size > 10000);
  const text = fs.readFileSync(doc, 'utf8');
  for (const needle of ['640x480', '800x600', '324', 'SCENE_SCALE', '1.25']) {
    assert.ok(text.includes(needle), `POSITIONS_INDEX.md should mention ${needle}`);
  }
});

test('UI marker index covers all grp and story face/name/window manifest paths', () => {
  assert.equal(uiDoc.format, 'mbaacc-ui-markers-v1');
  assert.deepEqual(uiDoc.archive_precedence, ['0008.p', '0003.p', '0005.p', '0002.p', '0007.p', '0000.p', '0004.p', '0006.p', '0001.p']);
  const markers = uiDoc.markers;
  assert.equal(markers.length, 2392);
  assert.equal(new Set(markers.map((marker) => marker.path)).size, 2392);
  assert.equal(new Set(markers.map((marker) => marker.marker_id)).size, 2392);
  assert.deepEqual(uiDoc.summary, uiSummary.summary);

  const manifestPaths = new Set(assetManifest.files.map((record) => record.path));
  const scopePaths = new Set(
    assetManifest.files
      .map((record) => record.path)
      .filter((item) => item.startsWith('grp/') || item.startsWith('story/st_face/') || item.startsWith('story/st_name/') || item.startsWith('story/window/')),
  );
  assert.equal(scopePaths.size, 2376);
  const markerPaths = new Set(markers.map((marker) => marker.path));
  for (const item of scopePaths) {
    assert.ok(markerPaths.has(item), `missing manifest UI path ${item}`);
  }
  const loosePaths = [...markerPaths].filter((item) => !manifestPaths.has(item));
  assert.equal(loosePaths.length, 16);
  for (const item of loosePaths) {
    assert.ok(item.startsWith('Information/') || item.startsWith('System/'), `unexpected loose UI path ${item}`);
  }
  assert.equal(markerPaths.size, 2392);
  assert.equal(uiDoc.summary.unique_marker_paths, 2392);
  assert.equal(uiDoc.summary.total_archive_variants, 2568);
  assert.equal(markers.reduce((sum, marker) => sum + marker.variants.length, 0), 2568);
  assert.equal(uiDoc.summary.load_summary.manifest_records, 11420);
  assert.equal(uiDoc.summary.load_summary.manifest_records, assetManifest.files.length);
  assert.equal(uiDoc.summary.load_summary.unique_marker_paths, 2392);
});

test('every UI marker has metadata, provenance, variants, and type-consistent dimensions', () => {
  const imageCategories = new Set(['image_bmp', 'image_dds', 'image_native_png']);
  let imageCount = 0;
  let textCount = 0;
  for (const marker of uiDoc.markers) {
    for (const key of ['path', 'group', 'screen', 'marker_type', 'role', 'rule_id', 'category', 'archive', 'sha256', 'raw_file', 'marker_id', 'label']) {
      assertNonEmptyString(marker[key], `${marker.path}.${key}`);
    }
    assert.ok(Array.isArray(marker.variants) && marker.variants.length >= 1, `${marker.path} variants`);
    for (const variant of marker.variants) {
      assertNonEmptyString(variant.archive, `${marker.path} variant archive`);
      assertNonEmptyString(variant.sha256, `${marker.path} variant sha256`);
      assertNonEmptyString(variant.raw_file, `${marker.path} variant raw_file`);
      assert.ok(Number.isInteger(variant.size) && variant.size >= 0, `${marker.path} variant size`);
    }
    assert.ok(['exact', 'family', 'none'].includes(marker.browser_reference_scope), `${marker.path} browser scope`);
    assert.ok(['exact', 'group', 'none'].includes(marker.binary_reference_scope), `${marker.path} binary scope`);
    assert.ok(Number.isInteger(marker.size) && marker.size >= 0, `${marker.path} size`);

    if (imageCategories.has(marker.category)) {
      imageCount += 1;
      assert.ok(marker.dimensions, `${marker.path} needs dimensions`);
      assert.ok(Number.isInteger(marker.dimensions.width) && marker.dimensions.width > 0, `${marker.path} width`);
      assert.ok(Number.isInteger(marker.dimensions.height) && marker.dimensions.height > 0, `${marker.path} height`);
      assertNonEmptyString(marker.converted_png, `${marker.path}.converted_png`);
      assert.ok(Number.isInteger(marker.converted_png_count) && marker.converted_png_count >= 1);
    } else {
      textCount += 1;
      assert.equal(marker.dimensions, null, `${marker.path} must not claim image dimensions`);
      assert.equal(marker.converted_png, null);
      assert.equal(marker.converted_png_count, 0);
    }
  }
  assert.equal(imageCount, 2273);
  assert.equal(textCount, 119);
  assert.equal(uiDoc.summary.image_markers, 2273);
  assert.equal(uiDoc.summary.text_or_config_markers, 119);
  assert.equal(uiDoc.summary.with_dimensions, 2273);
  assert.equal(uiDoc.summary.without_dimensions, 119);
  assert.deepEqual(countBy(uiDoc.markers, (marker) => marker.category), uiDoc.summary.by_category);
});

test('UI marker families, screens, groups, and story portraits match recovered game layout', () => {
  const markers = uiDoc.markers;
  const byType = countBy(markers, (marker) => marker.marker_type);
  assert.deepEqual(byType, uiDoc.summary.by_marker_type);

  const expectedTypes = {
    csel_character_art: 32,
    palette_swatch_strip: 35,
    story_face_portrait: 230,
    story_nameplate: 40,
    win_character_art: 156,
    ranking_character_art: 63,
    replay_character_portrait: 124,
    round_ko_effect_frame: 25,
    command_text_marker: 95,
    stage_preview: 53,
    stage_name_graphic: 106,
    hud_face_portrait: 66,
    hud_gauge_sheet: 10,
    ending_background: 38,
    versus_command_art: 124,
    metadata_artifact: 4,
  };
  for (const [type, expected] of Object.entries(expectedTypes)) {
    assert.equal(byType[type], expected, `marker type ${type}`);
  }

  const koFrames = markers.filter((marker) => marker.marker_type === 'round_ko_effect_frame');
  assert.equal(koFrames.length, 25);
  for (const marker of koFrames) {
    assert.equal(marker.dimensions.width, 640);
    assert.equal(marker.dimensions.height, 480);
  }

  assert.equal(markers.filter((marker) => marker.marker_type.startsWith('challenger_')).length, 75);
  assert.equal(byType.win_character_art, 156);
  assert.equal(
    byType.win_character_art,
    markers.filter((marker) => marker.path.includes('/win_chara_red/')).length + markers.filter((marker) => marker.path.includes('/win_chara/')).length,
  );

  const storyFaces = markers.filter((marker) => marker.path.startsWith('story/st_face/'));
  assert.equal(storyFaces.length, 231);
  assert.equal(storyFaces.filter((marker) => marker.marker_type === 'story_face_portrait').length, 230);
  assert.equal(storyFaces.filter((marker) => marker.marker_type === 'metadata_artifact').length, 1);

  const storyNames = markers.filter((marker) => marker.path.startsWith('story/st_name/'));
  assert.equal(storyNames.length, 41);
  assert.equal(storyNames.filter((marker) => marker.marker_type === 'story_nameplate').length, 40);
  assert.equal(storyNames.filter((marker) => marker.marker_type === 'metadata_artifact').length, 1);

  const storyWindows = markers.filter((marker) => marker.path.startsWith('story/window/'));
  assert.equal(storyWindows.length, 2);
  assert.ok(storyWindows.every((marker) => marker.marker_type === 'story_dialogue_window'));

  assert.equal(new Set(markers.map((marker) => marker.screen)).size, 23);
  assert.deepEqual(countBy(markers, (marker) => marker.screen), uiDoc.summary.by_screen);
  assert.deepEqual(countBy(markers, (marker) => marker.group), uiDoc.summary.by_group);
  assert.deepEqual(countBy(markers, (marker) => marker.browser_reference_scope), uiDoc.summary.browser_reference_scope);
  assert.deepEqual(countBy(markers, (marker) => marker.binary_reference_scope), uiDoc.summary.binary_reference_scope);

  for (const marker of markers) {
    const kind = marker.marker_type.toLowerCase();
    assert.ok(!['ui_graphic', 'generic', 'unknown', 'unknown_ui', 'asset'].includes(kind), `unclassified marker ${marker.path}`);
    assert.ok(!kind.includes('unknown'), `unknown marker type ${marker.path}: ${marker.marker_type}`);
  }
});

test('UI marker CSV and per-group document tables are present', () => {
  const csv = reconFile('catalog/ui_markers.csv');
  assertNonEmptyFile(csv);
  assert.ok(headerOf(csv).startsWith('marker_id,path,'));
  const doc = reconFile('docs/UI_MARKERS_INDEX.md');
  assertNonEmptyFile(doc);
  const text = fs.readFileSync(doc, 'utf8');
  for (const needle of ['2,392', '2,568', '2,273', '119']) {
    assert.ok(text.includes(needle), `UI_MARKERS_INDEX.md should mention ${needle}`);
  }
  const groupDir = reconFile('catalog/ui_markers');
  const mdFiles = fs.readdirSync(groupDir).filter((name) => name.endsWith('.md'));
  assert.equal(mdFiles.length, 31);
  for (const name of mdFiles) {
    assertNonEmptyFile(path.join(groupDir, name), name);
  }
  for (const expected of ['grp_bgselect.md', 'grp_c_sel_aa.md', 'story_st_face.md', 'information.md', 'system.md']) {
    assert.ok(mdFiles.includes(expected), `missing UI group table ${expected}`);
  }
});

test('audio inventory matches the asset manifest exactly with parsed durations', () => {
  const manifestAudio = assetManifest.files.filter((record) => record.category === 'audio_wav' || record.category === 'audio_ogg');
  assert.equal(manifestAudio.length, 6795);
  assert.deepEqual(countBy(manifestAudio, (record) => record.category), { audio_ogg: 3100, audio_wav: 3695 });

  const inventory = audioInventory.items;
  assert.equal(audioInventory.component, 'audio_inventory');
  assert.equal(audioInventory.count, 6795);
  assert.equal(inventory.length, 6795);
  const inventoryPaths = new Set(inventory.map((row) => row.path));
  assert.equal(inventoryPaths.size, 6795);
  assert.deepEqual([...inventoryPaths].sort(), manifestAudio.map((record) => record.path).sort());

  const manifestAudioBytes = manifestAudio.reduce((sum, record) => sum + record.size, 0);
  assert.equal(inventory.reduce((sum, row) => sum + row.size, 0), manifestAudioBytes);
  assert.equal(manifestAudioBytes, 440042701);

  assert.deepEqual(countBy(inventory, (row) => row.domain), {
    battle_se: 3615,
    story_se: 2228,
    windemo_se: 798,
    normal_se: 80,
    bgm: 74,
  });
  for (const row of inventory) {
    assert.ok(Number.isFinite(row.duration_seconds) && row.duration_seconds > 0, `${row.path} duration`);
    assert.ok(Number.isInteger(row.size) && row.size > 0, `${row.path} size`);
    assert.equal(typeof row.referenced, 'boolean', `${row.path} referenced`);
  }
  for (const [domain, info] of Object.entries(voicesSummary.summary.domains)) {
    const rows = inventory.filter((row) => row.domain === domain);
    assert.equal(rows.length, info.files, `${domain} file count`);
    assert.equal(rows.reduce((sum, row) => sum + row.size, 0), info.total_bytes, `${domain} bytes`);
    assert.equal(rows.filter((row) => row.referenced).length, info.referenced_files, `${domain} referenced`);
    assert.equal(rows.filter((row) => !row.referenced).length, info.unreferenced_files, `${domain} unreferenced`);
    assert.equal(rows.filter((row) => Number.isFinite(row.duration_seconds)).length, info.with_parsed_duration, `${domain} durations`);
  }
});

test('voice asset inventory and component manifests are complete and consistent', () => {
  const voiceDomains = new Set(['battle_se', 'story_se', 'windemo_se']);
  const expectedVoicePaths = new Set(audioInventory.items.filter((row) => voiceDomains.has(row.domain)).map((row) => row.path));
  const rows = voiceAssets.items;
  assert.equal(voiceAssets.count, 6641);
  assert.equal(rows.length, 6641);
  assert.equal(new Set(rows.map((row) => row.path)).size, 6641);
  assert.deepEqual([...new Set(rows.map((row) => row.path))].sort(), [...expectedVoicePaths].sort());
  assert.ok(rows.every((row) => voiceDomains.has(row.domain)));

  const expectedComponents = {
    audio_inventory: 6795,
    voice_assets: 6641,
    battle_voice_cues: 4422,
    story_voice_references: 3961,
    win_quotes: 1638,
    bgm_tracks: 78,
    audio_unreferenced: 611,
  };
  assert.deepEqual(Object.keys(voicesIndex.components).sort(), Object.keys(expectedComponents).sort());
  for (const [name, expectedCount] of Object.entries(expectedComponents)) {
    const metadata = voicesIndex.components[name];
    assert.equal(metadata.path, `catalog/${name}.json`);
    assert.equal(metadata.count, expectedCount);
    const file = reconFile(metadata.path);
    assertNonEmptyFile(file);
    const component = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(component.component, name);
    if (name === 'audio_unreferenced') {
      assert.equal(Object.values(component.items).reduce((sum, items) => sum + items.length, 0), expectedCount);
    } else {
      assert.equal(component.count, expectedCount);
      assert.equal(component.items.length, expectedCount);
    }
  }
});

test('SeList battle voice banks resolve 4,421 of 4,422 active mappings and document the one miss', () => {
  const summary = voicesSummary.summary;
  assert.equal(summary.se_list_banks, 45);
  assert.equal(summary.se_list_active_mappings, 4422);
  assert.equal(summary.se_list_disabled_mappings, 323);
  assert.equal(summary.se_list_resolved_active_mappings, 4421);
  assert.equal(summary.se_list_missing_active_mappings, 1);
  assert.equal(summary.battle_cue_rows, 4422);
  assert.equal(voicesIndex.banks.length, 45);

  const rows = battleVoiceCues.items;
  assert.equal(battleVoiceCues.count, 4422);
  assert.equal(rows.length, 4422);
  assert.equal(rows.filter((row) => row.resolved).length, 4421);
  assert.equal(rows.filter((row) => !row.resolved).length, 1);
  const inventoryPaths = new Set(audioInventory.items.map((row) => row.path));

  for (const row of rows) {
    assertNonEmptyString(row.bank_owner, 'battle cue bank_owner');
    assert.ok(Number.isInteger(row.cue_index) && row.cue_index >= 0, 'battle cue index');
    assertNonEmptyString(row.stem, 'battle cue stem');
    assertNonEmptyString(row.cue_category, 'battle cue category');
    if (row.resolved) {
      assert.ok(inventoryPaths.has(row.asset_path), `resolved battle cue asset ${row.asset_path}`);
      assert.ok(row.asset_path.startsWith('se/battle_se/'), `battle cue domain ${row.asset_path}`);
      assert.ok(Number.isFinite(row.duration_seconds) && row.duration_seconds > 0);
    }
  }

  const missing = rows.find((row) => !row.resolved);
  assert.equal(missing.bank_owner, 'b_ryougi');
  assert.equal(missing.cue_index, 243);
  assert.equal(missing.stem, 'ryougi_SE_AD2');
  assert.equal(missing.line, 157);
  assert.equal(missing.note, 'ＡＤのシュバシュバ');
  assert.equal(missing.se_list, 'data/b_ryougi_SeList.txt');
  const knownMissing = summary.known_unresolved_references.se_list_missing;
  assert.equal(knownMissing.length, 1);
  assert.deepEqual(knownMissing[0], {
    bank_owner: 'b_ryougi',
    cue_index: 243,
    stem: 'ryougi_SE_AD2',
    note: 'ＡＤのシュバシュバ',
    line: 157,
    se_list: 'data/b_ryougi_SeList.txt',
  });
});

test('story voice references resolve 3,957 of 3,961 SE commands and register four missing stems', () => {
  const summary = voicesSummary.summary;
  const rows = storyVoiceRefs.items;
  assert.equal(storyVoiceRefs.count, 3961);
  assert.equal(rows.length, 3961);
  const resolved = rows.filter((row) => row.resolved);
  const missing = rows.filter((row) => !row.resolved);
  assert.equal(resolved.length, 3957);
  assert.equal(missing.length, 4);
  const inventoryPaths = new Set(audioInventory.items.map((row) => row.path));

  for (const row of rows) {
    assertNonEmptyString(row.script, 'story ref script');
    assertNonEmptyString(row.stem, 'story ref stem');
    assert.ok(Number.isInteger(row.line) && row.line > 0, 'story ref line');
    if (row.resolved) {
      assert.ok(inventoryPaths.has(row.asset_path), `resolved story asset ${row.asset_path}`);
      assert.ok(row.asset_path.startsWith('se/story_se/'), `story ref domain ${row.asset_path}`);
    }
  }
  assert.deepEqual(missing.map((row) => row.stem).sort(), ['Boss_E2AA50', 'Boss_E2AA51', 'Boss_S2AA081_082', 'Boss_S2AA150'].sort());
  assert.equal(summary.story_scripts_scanned, 448);
  assert.equal(summary.story_script_scripts_with_se, 338);
  assert.equal(summary.story_se_references, 3961);
  assert.equal(summary.story_se_unique_stems, 2177);
  assert.equal(summary.story_se_resolved_references, 3957);
  assert.equal(summary.story_se_missing_references, 4);
  assert.deepEqual(summary.story_se_resolved_domains, { story_se: 3957 });
  assert.equal(summary.known_unresolved_references.story_se_missing.length, 4);
});

test('win quote voice index accounts for 1,638 rows, 1,581 .adx cues, and four placeholders', () => {
  const summary = voicesSummary.summary;
  const rows = winQuotes.items;
  assert.equal(winQuotes.count, 1638);
  assert.equal(rows.length, 1638);
  assert.deepEqual(countBy(rows, (row) => row.format), {
    adx_voice: 1581,
    legacy_tab_no_voice: 18,
    multiline_no_voice: 39,
  });
  const adxRows = rows.filter((row) => row.format === 'adx_voice');
  const resolved = rows.filter((row) => row.resolved);
  const placeholders = rows.filter((row) => row.placeholder);
  assert.equal(adxRows.length, 1581);
  assert.equal(resolved.length, 1577);
  assert.equal(placeholders.length, 4);
  assert.equal(adxRows.filter((row) => row.resolved).length, 1577);
  assert.equal(adxRows.filter((row) => row.placeholder).length, 4);
  assert.equal(adxRows.filter((row) => !row.resolved && !row.placeholder).length, 0);
  assert.deepEqual(placeholders.map((row) => row.sound_file).sort(), ['dammy.adx', 'dammy.adx', 'dammy.adx', 'null.adx']);
  assert.ok(placeholders.every((row) => row.resolved === false));

  const inventoryPaths = new Set(audioInventory.items.map((row) => row.path));
  for (const row of resolved) {
    assert.ok(inventoryPaths.has(row.asset_path), `resolved win voice ${row.asset_path}`);
    assert.ok(row.asset_path.startsWith('se/windemo_se/'), `win voice domain ${row.asset_path}`);
  }

  assert.equal(summary.win_quote_files, 67);
  assert.equal(summary.win_quote_rows, 1638);
  assert.equal(summary.win_quote_voice_rows, 1581);
  assert.equal(summary.win_quote_voice_unique_stems, 627);
  assert.equal(summary.win_quote_voice_resolved_rows, 1577);
  assert.equal(summary.win_quote_placeholders, 4);
  assert.equal(summary.win_quote_missing_real_assets, 0);
  assert.equal(summary.win_quote_unparsed_lines, 0);
  assert.equal(voicesIndex.win_quote_files.length, 67);
  assert.equal(summary.known_unresolved_references.win_quote_missing_real_assets.length, 0);
  assert.equal(summary.known_unresolved_references.win_quote_placeholders.length, 4);
});

test('BGM registry resolves 78 sections to 73 unique tracks and flags bgmme55 as overridden', () => {
  const summary = voicesSummary.summary;
  const rows = bgmTracks.items;
  assert.equal(bgmTracks.count, 78);
  assert.equal(rows.length, 78);
  assert.equal(new Set(rows.map((row) => row.index)).size, 78);
  assert.equal(rows.filter((row) => row.resolved).length, 78);
  const uniquePaths = new Set(rows.map((row) => row.asset_path).filter(Boolean));
  assert.equal(uniquePaths.size, 73);

  const inventoryPaths = new Set(audioInventory.items.map((row) => row.path));
  for (const row of rows) {
    assert.ok(row.resolved, `BGM index ${row.index} should resolve`);
    assert.ok(inventoryPaths.has(row.asset_path), `BGM asset ${row.asset_path}`);
    assert.ok(Number.isInteger(row.index));
    assert.ok(Number.isFinite(row.loop_pos) && row.loop_pos >= 0);
    assert.ok(row.is_loop === 0 || row.is_loop === 1);
  }
  const byIndex = new Map(rows.map((row) => [row.index, row]));
  const bgm55 = byIndex.get(55);
  assert.ok(bgm55);
  assert.equal(bgm55.file, 'bgmme56');
  assert.equal(bgm55.disabled_file, 'bgmme55');
  assert.equal(bgm55.disabled_asset_exists, true);
  assert.equal(bgm55.disabled_asset_path, 'Bgm/bgmme55.ogg');
  assert.equal(bgm55.asset_path, 'Bgm/bgmme56.ogg');
  assert.ok(bgm55.title_comment.includes('他の曲を設定'));

  const bgm98 = byIndex.get(98);
  assert.ok(bgm98);
  assert.equal(bgm98.asset_path, 'Bgm/bgmme98.ogg');
  assert.ok(bgm98.title_comment.includes('Cinch'));

  assert.equal(summary.bgm_sections, 78);
  assert.equal(summary.bgm_active_entries, 78);
  assert.equal(summary.bgm_resolved_entries, 78);
  assert.equal(summary.bgm_unique_referenced_files, 73);
  assert.equal(summary.bgm_bp_references, 356);
  assert.equal(summary.bgm_bp_distinct_indices, 10);
});

test('unreferenced audio ledger matches inventory flags across all four domains', () => {
  const unreferenced = audioUnreferenced.items;
  assert.deepEqual(Object.keys(unreferenced).sort(), ['battle_se', 'bgm', 'story_se', 'windemo_se']);
  const expected = { battle_se: 382, story_se: 55, windemo_se: 173, bgm: 1 };
  assert.deepEqual(voicesSummary.summary.unreferenced_counts, expected);
  let total = 0;
  const inventory = audioInventory.items;
  for (const [domain, expectedCount] of Object.entries(expected)) {
    assert.equal(unreferenced[domain].length, expectedCount, `${domain} unreferenced count`);
    total += unreferenced[domain].length;
    const inventoryUnref = inventory.filter((row) => row.domain === domain && !row.referenced);
    assert.equal(inventoryUnref.length, expectedCount, `${domain} inventory unreferenced`);
    assert.deepEqual(
      unreferenced[domain].map((row) => row.path).sort(),
      inventoryUnref.map((row) => row.path).sort(),
      `${domain} unreferenced paths`,
    );
    for (const row of unreferenced[domain]) {
      assertNonEmptyString(row.reason, `${row.path} unreferenced reason`);
    }
  }
  assert.equal(total, 611);
  assert.equal(inventory.filter((row) => row.domain === 'normal_se' && !row.referenced).length, 0);
  assert.deepEqual(unreferenced.bgm.map((row) => row.path), ['Bgm/bgmme55.ogg']);
});

test('voice and audio CSVs and documentation are present and searchable', () => {
  const csvHeaders = {
    'audio_inventory.csv': 'asset_id,path,domain,',
    'voices.csv': 'asset_id,path,domain,',
    'voice_banks.csv': 'bank_owner,',
    'battle_voice_cues.csv': 'bank_owner,',
    'story_voice_references.csv': 'script,',
    'win_quote_voice_index.csv': 'file,',
    'bgm_tracks.csv': 'index,file,',
  };
  for (const [name, headerStart] of Object.entries(csvHeaders)) {
    const file = reconFile(`catalog/${name}`);
    assertNonEmptyFile(file, name);
    assert.ok(headerOf(file).startsWith(headerStart), `${name} header`);
  }
  const doc = reconFile('docs/VOICE_AND_AUDIO_INDEX.md');
  assertNonEmptyFile(doc);
  const text = fs.readFileSync(doc, 'utf8');
  for (const needle of ['6,795', '4,422', '3,961', '1,638']) {
    assert.ok(text.includes(needle), `VOICE_AND_AUDIO_INDEX.md should mention ${needle}`);
  }
});

test('Ghidra MCP evidence captures live listing, imports, callers, and decompilation cross-checks', () => {
  assert.equal(ghidra.imports.count, 247);
  assert.equal(ghidra.imports.items.length, 247);
  assert.equal(ghidra.function_listing.count, 5447);
  assert.equal(ghidra.functions.length, 5447);
  assert.equal(new Set(ghidra.functions.map((row) => row.address)).size, 5447);
  assert.equal(ghidra.function_listing.contains_004db690, false);
  assert.equal(ghidra.function_listing.contains_004e3d7e, true);
  assert.equal(ghidra.segments.length, 7);
  assert.equal(ghidra.segments[0].name, 'Headers');
  assert.equal(ghidra.segments[0].start, '00400000');

  assert.equal(ghidra.program_info.name, 'MBAA.exe');
  assert.equal(ghidra.program_info.processor, 'x86');
  assert.equal(ghidra.program_info.sha256, BINARY_SHA256);
  assert.equal(ghidra.program_info.image_base, '00400000');
  assert.deepEqual(ghidra.program_info.entry_points, ['004e3d7e']);

  assert.equal(Object.keys(ghidra.string_checks).length, 18);
  assert.equal(Object.keys(ghidra.decompile_crosschecks).length, 21);
  assert.equal(Object.keys(ghidra.function_checks).length, 21);
  for (const [address, check] of Object.entries(ghidra.decompile_crosschecks)) {
    assert.ok(!check.error, `Ghidra decompile error for ${address}: ${check.error}`);
    assert.ok(check.code_length > 0, `Ghidra decompile length for ${address}`);
    assert.equal(check.contains_return, true, `Ghidra decompile return for ${address}`);
  }
  for (const [address, check] of Object.entries(ghidra.function_checks)) {
    assert.ok(!check.error, `Ghidra function check error for ${address}: ${check.error}`);
    assert.equal(check.function.address, address);
    assertNonEmptyString(check.function.name, `${address} function name`);
    assert.ok(Array.isArray(check.caller_sample), `${address} caller sample`);
    assert.ok(check.caller_total === null || (Number.isInteger(check.caller_total) && check.caller_total >= 0));
  }
  const drawCallers = ghidra.function_checks['00415450'];
  assert.ok(drawCallers.caller_total > 0);
  assert.ok(drawCallers.caller_sample.length > 0);
  assert.ok(drawCallers.caller_sample[0].caller.address);
});

test('zword MCP evidence corroborates PE metadata, imports, decompilation, and partial coverage', () => {
  assert.equal(zword.binary_id, BINARY_SHA256);
  assert.equal(zword.inspect_artifact.status, 'complete');
  assert.equal(zword.imports.count, 247);
  assert.equal(zword.imports.libraries.length, 13);
  assert.ok(zword.imports.libraries.includes('d3d9.dll'));
  assert.ok(zword.imports.libraries.includes('DSOUND.dll'));
  assert.ok(zword.imports.libraries.includes('WS2_32.dll'));

  assert.equal(Object.keys(zword.string_checks).length, 18);
  assert.equal(Object.keys(zword.decompile_crosschecks).length, 12);
  assert.equal(Object.keys(zword.callgraph_checks).length, 4);
  let completeDecompiles = 0;
  let partialDecompiles = 0;
  for (const [address, check] of Object.entries(zword.decompile_crosschecks)) {
    assert.ok(check.pseudocode_length > 0, `zword pseudocode length for ${address}`);
    assert.ok(['complete', 'partial'].includes(check.status), `zword status for ${address}`);
    if (check.status === 'complete') {
      completeDecompiles += 1;
    } else {
      partialDecompiles += 1;
    }
  }
  assert.ok(completeDecompiles >= 1, 'expected at least one complete zword decompilation');
  assert.ok(partialDecompiles >= 1, 'bounded zword assume-entry decompilations are partial');

  const coverage = zword.function_coverage;
  assert.equal(coverage.status, 'partial');
  assert.equal(coverage.coverage.scope, 'file_backed_executable_mappings');
  assert.equal(coverage.coverage.file_backed_executable_bytes, 1151375);
  assert.equal(coverage.coverage.attributed_bytes, 1151375);
  assert.equal(coverage.coverage.attributed_percent, 100);
  assert.equal(coverage.index.status, 'partial');
  assert.equal(coverage.index.discovery_status, 'partial');
  assert.equal(coverage.index.functions, 2232);
  assert.equal(coverage.index.named_functions, 25);
  assert.equal(coverage.index.names, 272);
  assert.equal(coverage.index.unexplored_bytes, 553710);
  assert.equal(coverage.index.completeness.state, 'incomplete');
  assert.equal(coverage.index.completeness.reasons.length, 3);
});

test('MCP evidence summary reconciles 5,448 catalog functions with 5,447 live Ghidra functions', () => {
  assert.equal(mcpSummary.format, 'mbaacc-mcp-evidence-v1');
  assert.equal(mcpSummary.binary_sha256, BINARY_SHA256);
  assert.equal(mcpSummary.ghidra.program, 'MBAA.exe');
  assert.equal(mcpSummary.ghidra.processor, 'x86');
  assert.equal(mcpSummary.ghidra.function_count, 5447);
  assert.equal(mcpSummary.ghidra.import_count, 247);
  assert.equal(mcpSummary.ghidra.segment_count, 7);
  assert.equal(mcpSummary.ghidra.decompile_crosschecks, 21);
  assert.equal(mcpSummary.ghidra.function_call_checks, 21);
  assert.equal(mcpSummary.ghidra.string_filter_queries, 18);

  assert.equal(mcpSummary.zword.binary_id, BINARY_SHA256);
  assert.equal(mcpSummary.zword.inspect_status, 'complete');
  assert.equal(mcpSummary.zword.pe_import_count, 247);
  assert.equal(mcpSummary.zword.pe_import_libraries.length, 13);
  assert.equal(mcpSummary.zword.decompile_crosschecks, 12);
  assert.equal(mcpSummary.zword.string_filter_queries, 18);

  const coverage = mcpSummary.zword.function_coverage;
  assert.ok(coverage && typeof coverage === 'object', 'function_coverage must not be null');
  assert.equal(coverage.status, 'partial');
  assert.equal(coverage.coverage.attributed_bytes, 1151375);
  assert.equal(coverage.coverage.attributed_percent, 100);
  assert.equal(coverage.index.status, 'partial');
  assert.equal(coverage.index.discovery_status, 'partial');
  assert.equal(coverage.index.functions, 2232);
  assert.equal(coverage.index.unexplored_bytes, 553710);
  assert.equal(coverage.index.completeness.state, 'incomplete');
  assert.equal(coverage.index.completeness.reasons.length, 3);

  const diff = mcpSummary.catalog_vs_live_ghidra;
  assert.equal(diff.catalog_count, 5448);
  assert.equal(diff.ghidra_live_count, 5447);
  assert.deepEqual(diff.catalog_only_addresses, ['004db690']);
  assert.deepEqual(diff.ghidra_only_addresses, []);
  assert.equal(mcpSummary.consistency_findings.length, 5);
  assert.ok(mcpSummary.consistency_findings.some((line) => line.includes('004db690')));
  assert.ok(mcpSummary.consistency_findings.some((line) => line.includes('2,232') && line.includes('partial')));
  assert.ok(diff.live_decompile_issue_count >= 1);
  assert.ok(diff.live_decompile_issue_addresses.includes('004dc050'));
  assert.equal(mcpSummary.catalog_quality.function_count, 5448);
  assert.equal(mcpSummary.catalog_quality.direct_call_edges, 12227);
  assert.equal(mcpSummary.catalog_quality.call_expressions, 19730);
  assert.equal(mcpSummary.catalog_quality.self_recursive_functions, 8);
  assert.equal(mcpSummary.catalog_quality.control_transfer_thunk_stubs, 55);
  assert.equal(mcpSummary.catalog_quality.seh_unwind_cleanup_blocks, 1054);
  assert.equal(
    mcpSummary.catalog_quality.seh_unwind_cleanup_blocks,
    labeledAtlas.coverage.classification_method_counts.seh_unwind_block,
  );
  assert.equal(mcpSummary.catalog_quality.seh_catch_blocks, 48);
  assert.equal(mcpSummary.catalog_quality.switch_case_blocks, 2);

  const doc = reconFile('docs/MCP_EVIDENCE.md');
  assertNonEmptyFile(doc);
  const text = fs.readFileSync(doc, 'utf8');
  for (const needle of ['5,447', '5,448', '004db690', '2,232', 'partial', 'zword Function Index Coverage', 'assume_entry', '553,710', 'Live Ghidra Regression and Catalog Repair', 'false _free no-return', 'RepairFlow.java']) {
    assert.ok(text.includes(needle), `MCP_EVIDENCE.md should mention ${needle}`);
  }
});
// __ATLAS_TEST_MORE__
// __ATLAS_TEST_MORE__
// __ATLAS_TEST_MORE__
// __ATLAS_TEST_MORE__
