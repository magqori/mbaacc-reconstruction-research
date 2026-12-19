import {
  AssetManifestIndex,
  AssetSource,
  AssetSourceError,
  type AssetDecodeOptions,
  type AssetManifest,
  type AssetManifestRecord,
  type AssetProvenance,
  type AssetReadOptions,
  type AssetSourceOptions,
  type DecodedAsset,
  type LoadedBytes,
  type LoadedImageBytes,
  type ManifestImageLink,
  type RemoteFilePac,
} from './asset-source.js';
import { decodeTextFile } from './text.js';
import { parseBgList, type StageDefinition } from './stage.js';
import {
  parseBgmList,
  parseSeList,
  type BgmDefinition,
  type SeCue,
} from './audio.js';

export interface CharacterAssetSet {
  key: string;
  name: string;
  cg: AssetManifestRecord;
  pal: AssetManifestRecord | null;
  ha6: AssetManifestRecord[];
  pat: AssetManifestRecord | null;
  images: ManifestImageLink[];
}

export interface StageAssetSet {
  id: number;
  key: string;
  definition: StageDefinition | null;
  record: AssetManifestRecord;
  images: ManifestImageLink[];
}

export interface BgmAssetSet {
  definition: BgmDefinition;
  record: AssetManifestRecord | null;
  path: string;
}

export interface SeListAsset {
  key: string;
  path: string;
  archive: string;
  record: AssetManifestRecord;
}

export interface LoadedText {
  text: string;
  provenance: AssetProvenance;
}

export interface LoadedPng extends LoadedImageBytes {
  info: unknown;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function baseName(path: string): string {
  const normalized = path.replaceAll('\\', '/');
  return normalized.slice(normalized.lastIndexOf('/') + 1);
}

function stem(path: string): string {
  const name = baseName(path);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

export class AssetLoader {
  source: AssetSource;
  manifest: AssetManifestIndex;

  constructor(source: AssetSource, manifest: AssetManifestIndex) {
    this.source = source;
    this.manifest = manifest;
  }

  static async open(options: AssetSourceOptions): Promise<AssetLoader> {
    const source = await AssetSource.open(options);
    const manifest = await source.requireManifest();
    return new AssetLoader(source, manifest);
  }

  static async fromManifest(
    manifest: AssetManifest | AssetManifestIndex,
    options: AssetSourceOptions = {},
  ): Promise<AssetLoader> {
    const index = manifest instanceof AssetManifestIndex ? manifest : new AssetManifestIndex(manifest);
    const source = new AssetSource({ ...options, manifest: index });
    return new AssetLoader(source, index);
  }

  getRecord(reference: string | AssetManifestRecord | { archive?: string; path?: string }): AssetManifestRecord | undefined {
    return this.manifest.find(reference);
  }

  requireRecord(reference: string | AssetManifestRecord | { archive?: string; path?: string }): AssetManifestRecord {
    return this.manifest.require(reference);
  }

  listRecords(category?: string): AssetManifestRecord[] {
    return this.manifest.list(category);
  }

  readBytes(
    reference: string | AssetManifestRecord | { archive?: string; path?: string },
    options: AssetReadOptions = {},
  ): Promise<LoadedBytes> {
    return this.source.readRecordBytes(reference, options);
  }

  openArchive(archiveName: string): Promise<RemoteFilePac> {
    return this.source.openArchive(archiveName);
  }

  readArchiveEntry(archiveName: string, archivePath: string, options: AssetReadOptions = {}): Promise<LoadedBytes> {
    return this.source.readArchiveEntry(archiveName, archivePath, options);
  }

  decode<T = unknown>(
    reference: string | AssetManifestRecord | { archive?: string; path?: string },
    kind?: Parameters<AssetSource['decodeRecord']>[1],
    options: AssetDecodeOptions = {},
  ): Promise<DecodedAsset<T>> {
    return this.source.decodeRecord<T>(reference, kind, options);
  }

  loadHa6(reference: string | AssetManifestRecord, options: AssetDecodeOptions = {}): Promise<DecodedAsset<unknown>> {
    return this.source.decodeRecord(reference, 'ha6', options);
  }

  loadPat(reference: string | AssetManifestRecord, options: AssetDecodeOptions = {}): Promise<DecodedAsset<unknown>> {
    return this.source.decodeRecord(reference, 'pat', options);
  }

  loadCg<T = unknown>(
    reference: string | AssetManifestRecord,
    options: AssetDecodeOptions = {},
  ): Promise<DecodedAsset<T>> {
    return this.source.decodeRecord<T>(reference, 'cg', options);
  }

  loadBgmake<T = unknown>(
    reference: string | AssetManifestRecord,
    options: AssetDecodeOptions = {},
  ): Promise<DecodedAsset<T>> {
    return this.source.decodeRecord<T>(reference, 'bgmake', options);
  }

  loadPal(reference: string | AssetManifestRecord, options: AssetDecodeOptions = {}): Promise<DecodedAsset<any>> {
    return this.source.decodeRecord<any>(reference, 'pal', options);
  }

  loadLst(reference: string | AssetManifestRecord, options: AssetDecodeOptions = {}): Promise<DecodedAsset<any>> {
    return this.source.decodeRecord<any>(reference, 'lst', options);
  }

  async loadText(
    reference: string | AssetManifestRecord,
    options: AssetReadOptions = {},
  ): Promise<LoadedText> {
    const loaded = await this.source.readRecordBytes(reference, options);
    return {
      text: decodeTextFile(loaded.bytes),
      provenance: loaded.provenance,
    };
  }

  async loadImagePng(
    reference: string | AssetManifestRecord,
    imageIndex = 0,
    options: AssetReadOptions = {},
  ): Promise<LoadedPng> {
    let loaded: LoadedImageBytes;
    if (typeof reference === 'string' || !('converted_pngs' in reference)) {
      const record = this.requireRecord(reference);
      loaded = await this.source.readConvertedImage(record, imageIndex);
    } else {
      loaded = await this.source.readConvertedImage(reference, imageIndex);
    }
    const info = await this.source.decodeBytes('png', loaded.bytes, options);
    return { ...loaded, info };
  }

  async resolveCharacters(): Promise<CharacterAssetSet[]> {
    const records = this.manifest.list();
    const cgRecords = records.filter((record) => {
      if (record.category !== 'sprite_pack_cg') {
        return false;
      }
      const normalized = record.path.replaceAll('\\', '/').toLowerCase();
      if (!normalized.startsWith('data/')) {
        return false;
      }
      if (normalized.includes('/_csel/') || baseName(normalized).startsWith('csel_')) {
        return false;
      }
      return true;
    });
    const byPath = new Map(records.map((record) => [record.path.replaceAll('\\', '/').toLowerCase(), record]));
    const characters: CharacterAssetSet[] = [];
    for (const cg of cgRecords) {
      const key = stem(cg.path);
      const keyLower = key.toLowerCase();
      const pal = byPath.get(`data/${keyLower}.pal`) ?? null;
      const pat = byPath.get(`data/${keyLower}.pat`) ?? null;
      const ha6Pattern = new RegExp(`^data/${escapeRegExp(keyLower)}(?:_[0-9a-z]+)*\\.ha6$`, 'i');
      const ha6 = records
        .filter((record) => record.category === 'script_ha6' && ha6Pattern.test(record.path.replaceAll('\\', '/')))
        .sort((left, right) => left.path.localeCompare(right.path));
      if (!pal && ha6.length === 0) {
        continue;
      }
      characters.push({
        key,
        name: key,
        cg,
        pal,
        ha6,
        pat,
        images: cg.converted_pngs ?? [],
      });
    }
    return characters.sort((left, right) => left.key.localeCompare(right.key));
  }

  async loadStageDefinitions(): Promise<StageDefinition[]> {
    const record = this.manifest.find('bg/BgList.ini');
    if (!record) {
      return [];
    }
    const loaded = await this.loadText(record);
    return parseBgList(loaded.text);
  }

  async resolveStages(): Promise<StageAssetSet[]> {
    const definitions = await this.loadStageDefinitions();
    const definitionByFile = new Map(definitions.map((definition) => [definition.dataFile.toLowerCase(), definition]));
    const stages: StageAssetSet[] = [];
    for (const record of this.manifest.list('bgmake_dat')) {
      const key = stem(record.path);
      const definition = definitionByFile.get(key.toLowerCase()) ?? null;
      stages.push({
        id: definition?.id ?? stages.length,
        key,
        definition,
        record,
        images: record.converted_pngs ?? [],
      });
    }
    return stages.sort((left, right) => left.id - right.id || left.key.localeCompare(right.key));
  }

  resolveBgmRecords(): BgmAssetSet[] {
    const records = this.manifest.list('audio_ogg').filter((record) => record.path.toLowerCase().startsWith('bgm/'));
    return records.map((record) => {
      const name = stem(record.path);
      const idMatch = name.match(/(\d+)$/);
      const id = idMatch ? Number(idMatch[1]) : 0;
      return {
        definition: {
          id,
          section: name,
          file: name,
          loop: false,
          loopPosition: 0,
          title: name,
          sourceLine: 0,
        },
        record,
        path: record.path,
      };
    }).sort((left, right) => left.definition.id - right.definition.id || left.path.localeCompare(right.path));
  }

  async resolveBgm(): Promise<BgmAssetSet[]> {
    const record = this.manifest.find('Bgm/bgm.txt');
    if (!record) {
      return this.resolveBgmRecords();
    }
    const loaded = await this.loadText(record);
    const definitions = parseBgmList(loaded.text);
    const byPath = new Map(this.manifest.list('audio_ogg').map((entry) => [entry.path.toLowerCase(), entry]));
    const usedPaths = new Set<string>();
    const result: BgmAssetSet[] = [];
    for (const definition of definitions) {
      const path = `${definition.file}.ogg`;
      const ogg = byPath.get(`bgm/${path.toLowerCase()}`) ?? byPath.get(path.toLowerCase()) ?? null;
      if (ogg) {
        usedPaths.add(ogg.path.toLowerCase());
      }
      result.push({
        definition,
        record: ogg,
        path: ogg?.path ?? `Bgm/${path}`,
      });
    }
    for (const fallback of this.resolveBgmRecords()) {
      if (fallback.record && !usedPaths.has(fallback.record.path.toLowerCase())) {
        result.push(fallback);
      }
    }
    return result;
  }

  resolveSeLists(): SeListAsset[] {
    const result: SeListAsset[] = [];
    for (const record of this.manifest.list('text')) {
      const normalized = record.path.replaceAll('\\', '/');
      if (!/_selist\.txt$/i.test(normalized) && !/\/selist\.txt$/i.test(normalized)) {
        continue;
      }
      result.push({
        key: stem(normalized).replace(/_selist$/i, ''),
        path: normalized,
        archive: record.archive,
        record,
      });
    }
    return result.sort((left, right) => left.path.localeCompare(right.path));
  }

  async loadSeList(reference: string | AssetManifestRecord): Promise<SeCue[]> {
    const loaded = await this.loadText(reference);
    return parseSeList(loaded.text);
  }

  async findCharacter(reference: string): Promise<CharacterAssetSet> {
    const characters = await this.resolveCharacters();
    const lowered = reference.toLowerCase();
    const character = characters.find((entry) => entry.key.toLowerCase() === lowered || entry.name.toLowerCase() === lowered);
    if (!character) {
      throw new AssetSourceError('asset-not-found', `character not found: ${reference}`);
    }
    return character;
  }

  async findStage(reference: string | number): Promise<StageAssetSet> {
    const stages = await this.resolveStages();
    const stage = typeof reference === 'number'
      ? stages.find((entry) => entry.id === reference)
      : stages.find((entry) => entry.key.toLowerCase() === reference.toLowerCase());
    if (!stage) {
      throw new AssetSourceError('asset-not-found', `stage not found: ${String(reference)}`);
    }
    return stage;
  }

  close(): void {
    this.source.close();
  }
}
