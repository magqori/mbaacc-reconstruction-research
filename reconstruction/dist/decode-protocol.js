import { toUint8Array,                } from './binary.js';
import { CgReader, decodeCg,                      } from './bmp-cutter3.js';
import { decodeBgmakeCg, parseBgmake } from './bgmake.js';
import { decodeBmp } from './bmp.js';
import { decodeDds } from './dds.js';
import { parseHa6, validateHa6 } from './ha6.js';
import { parseLst } from './lst.js';
import { parsePal,                   } from './pal.js';
import { parsePat, validatePat } from './pat.js';
import { decodeTextFile } from './text.js';
import { validatePng } from './png.js';

                        
         
         
        
            
         
         
         
         
         
           

export const DECODE_KINDS                        = [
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

                                
                         
                                 
 

                                      
             
                   
                    
                          
 

                                      
             
           
                   
                  
 

                                      
             
            
               
          
                 
                    
    
 

                                                                             

                                  
                  
                          
 

function collectTransfer(value         , transfer                  , seen              )       {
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
  for (const entry of Object.values(value                           )) {
    collectTransfer(entry, transfer, seen);
  }
}

export function decodeAssetBytes(
  kind            ,
  input           ,
  options                = {},
)          {
  const bytes = toUint8Array(input);
  switch (kind) {
    case 'cg': {
      const cgOptions                  = {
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
  kind            ,
  input           ,
  options                = {},
)                  {
  const result = decodeAssetBytes(kind, input, options);
  const transfer = new Set             ();
  if (kind === 'cg' || kind === 'bgmake' || kind === 'dds' || kind === 'bmp' || kind === 'pal') {
    collectTransfer(result, transfer, new Set());
  }
  return { result, transfer: Array.from(transfer) };
}

export function decodeErrorMessage(error         )         {
  return error instanceof Error ? error.message : String(error);
}

export function makeDecodeResponse(
  request                     ,
)                                                              {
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
