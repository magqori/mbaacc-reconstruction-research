import { toUint8Array, type ByteInput } from './binary.js';
import { CgReader, decodeCg, type CgDecodeOptions } from './bmp-cutter3.js';
import { decodeBgmakeCg, parseBgmake } from './bgmake.js';
import { decodeBmp } from './bmp.js';
import { decodeDds } from './dds.js';
import { parseHa6, validateHa6 } from './ha6.js';
import { parseLst } from './lst.js';
import { parsePal, type PaletteInput } from './pal.js';
import { parsePat, validatePat } from './pat.js';
import { decodeTextFile } from './text.js';
import { validatePng } from './png.js';

export type DecodeKind =
  | 'ha6'
  | 'pat'
  | 'cg'
  | 'bgmake'
  | 'dds'
  | 'bmp'
  | 'pal'
  | 'lst'
  | 'png'
  | 'text';

export const DECODE_KINDS: readonly DecodeKind[] = [
  'ha6',
  'pat',
  'cg',
  'bgmake',
  'dds',
  'bmp',
  'pal',
  'lst',
  'png',
  'text',
];

export interface DecodeOptions {
  palette?: PaletteInput;
  paletteMode?: 'global' | 'all';
}

export interface DecodeWorkerRequest {
  id: number;
  kind: DecodeKind;
  bytes: Uint8Array;
  options?: DecodeOptions;
}

export interface DecodeWorkerSuccess {
  id: number;
  ok: true;
  kind: DecodeKind;
  result: unknown;
}

export interface DecodeWorkerFailure {
  id: number;
  ok: false;
  kind: string;
  error: {
    code: string;
    message: string;
  };
}

export type DecodeWorkerResponse = DecodeWorkerSuccess | DecodeWorkerFailure;

export interface DecodeExecution {
  result: unknown;
  transfer: ArrayBuffer[];
}

function collectTransfer(value: unknown, transfer: Set<ArrayBuffer>, seen: Set<unknown>): void {
  if (!value || typeof value !== 'object' || seen.has(value)) {
    return;
  }
  seen.add(value);
  if (value instanceof Uint8Array) {
    if (value.byteLength === value.buffer.byteLength && value.byteOffset === 0) {
      transfer.add(value.buffer);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      collectTransfer(entry, transfer, seen);
    }
    return;
  }
  for (const entry of Object.values(value as Record<string, unknown>)) {
    collectTransfer(entry, transfer, seen);
  }
}

export function decodeAssetBytes(
  kind: DecodeKind,
  input: ByteInput,
  options: DecodeOptions = {},
): unknown {
  const bytes = toUint8Array(input);
  switch (kind) {
    case 'cg': {
      const cgOptions: CgDecodeOptions = {
        palette: options.palette,
        paletteMode: options.paletteMode,
      };
      return decodeCg(bytes, cgOptions);
    }
    case 'bgmake': {
      const archive = parseBgmake(bytes);
      const sprites = archive.cg.length > 0 ? decodeBgmakeCg(bytes) : [];
      return {
        archive: {
          size: archive.size,
          secondaryOffset: archive.secondaryOffset,
          secondarySize: archive.secondarySize,
          cgOffset: archive.cgOffset,
          cgSize: archive.cgSize,
          strings: archive.strings,
        },
        sprites,
      };
    }
    case 'ha6': {
      const file = parseHa6(bytes);
      return { file, issues: validateHa6(file) };
    }
    case 'pat': {
      const file = parsePat(bytes);
      return { file, issues: validatePat(file) };
    }
    case 'dds':
      return decodeDds(bytes);
    case 'bmp':
      return decodeBmp(bytes);
    case 'pal':
      return { file: parsePal(bytes) };
    case 'lst':
      return parseLst(bytes);
    case 'png':
      return { info: validatePng(bytes) };
    case 'text':
      return { text: decodeTextFile(bytes) };
    default:
      throw new Error(`unsupported decode kind: ${String(kind)}`);
  }
}

export function executeDecodeRequest(
  kind: DecodeKind,
  input: ByteInput,
  options: DecodeOptions = {},
): DecodeExecution {
  const result = decodeAssetBytes(kind, input, options);
  const transfer = new Set<ArrayBuffer>();
  if (kind === 'cg' || kind === 'bgmake' || kind === 'dds' || kind === 'bmp' || kind === 'pal') {
    collectTransfer(result, transfer, new Set());
  }
  return { result, transfer: Array.from(transfer) };
}

export function decodeErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function makeDecodeResponse(
  request: DecodeWorkerRequest,
): { response: DecodeWorkerResponse; transfer: ArrayBuffer[] } {
  try {
    const execution = executeDecodeRequest(request.kind, request.bytes, request.options);
    return {
      response: {
        id: request.id,
        ok: true,
        kind: request.kind,
        result: execution.result,
      },
      transfer: execution.transfer,
    };
  } catch (error) {
    return {
      response: {
        id: request.id,
        ok: false,
        kind: request.kind,
        error: {
          code: 'decode-failed',
          message: decodeErrorMessage(error),
        },
      },
      transfer: [],
    };
  }
}
