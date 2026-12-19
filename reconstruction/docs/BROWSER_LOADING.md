# Browser Loading Guide

All modules in `reconstruction/dist/` are browser-safe ES modules. They use
`TextDecoder`, `DataView`, and standard typed arrays; no Node APIs are imported.

## 1. Install / Import

Copy `reconstruction/dist/` into the web app and import from `index.js`:

```js
import {
  parseFilePac,
  decodeDds,
  decodeBmp,
  decodePal,
  decodeCg,
  decodeBgmakeCg,
  parseLst,
  parseHa6,
  parsePat,
  validatePng,
  encodePngRgbaAsync,
} from './dist/index.js';
```

## 2. Load Pre-Extracted Assets

The fastest browser path is to serve `extracted/assets/png/`, `extracted/raw/`
audio, and `reconstruction/assets/asset_manifest.json` as static files:

```js
const manifest = await fetch('/data/asset_manifest.json').then((r) => r.json());
const bgEntries = manifest.files.filter((file) => file.category === 'image_dds');

const response = await fetch('/data/' + bgEntries[0].converted_pngs[0].path);
const bitmap = await createImageBitmap(await response.blob());
```

For audio:

```js
const audio = new Audio('/data/' + wavEntry.raw_file);
await audio.play();
```

## 3. Range-Load Individual `.p` Entries

Do not download a 944 MB `.p` archive into one buffer in a production page.
Fetch the 52-byte header, then the header/table region, then only the selected
entry payload:

```js
const HEADER_SIZE = 0x34;

async function fetchRange(url, start, end, expectedTotal) {
  const response = await fetch(url, { headers: { Range: `bytes=${start}-${end}` } });
  const range = response.headers.get('Content-Range')?.match(/^bytes (\d+)-(\d+)\/(\d+)$/);
  if (response.status !== 206 || !range) {
    throw new Error('Server did not provide a valid partial response');
  }
  const total = Number(range[3]);
  if (Number(range[1]) !== start || Number(range[2]) !== end ||
      !Number.isSafeInteger(total) || total <= end ||
      (expectedTotal !== undefined && total !== expectedTotal)) {
    throw new Error('Unexpected Content-Range');
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length !== end - start + 1) throw new Error('Truncated range response');
  return { bytes, total };
}

async function openFilePac(url) {
  const { bytes: prefix, total } = await fetchRange(url, 0, HEADER_SIZE - 1);
  const headerSize = new DataView(prefix.buffer).getUint32(0x18, true);
  if (headerSize < HEADER_SIZE || headerSize > total) throw new Error('Invalid archive header size');
  const { bytes: tableBytes } = await fetchRange(url, 0, headerSize - 1, total);
  const archive = parseFilePac(tableBytes, { fileSize: total });
  return { url, archive };
}

async function readEntry({ url, archive }, entry) {
  const start = archive.header.headerSize + entry.payloadOffset;
  if (entry.size === 0) return archive.extractEntry(entry, new Uint8Array(0));
  const end = start + entry.size - 1;
  const { bytes: payload } = await fetchRange(url, start, end, archive.fileSize);
  return archive.extractEntry(entry, payload);
}
```

For cross-origin servers, `Content-Range` must be exposed through CORS. If the
server does not support Range requests, the example fails rather than treating
a full response as an entry; a separate whole-archive fallback can use
`archive.extractFile(entry, wholeArchiveBytes)`.

## 4. Decode Images to Canvas / ImageBitmap

```js
function rgbaToImageBitmap(decoded) {
  const pixels = new Uint8ClampedArray(decoded.rgba);
  const imageData = new ImageData(pixels, decoded.width, decoded.height);
  return createImageBitmap(imageData);
}

const textureBitmap = await rgbaToImageBitmap(decodeDds(ddsBytes));
ctx.drawImage(textureBitmap, 0, 0);
```

`.cg` packs contain multiple sprites:

```js
const sprites = decodeCg(cgBytes);
for (const sprite of sprites) {
  const bitmap = await rgbaToImageBitmap(sprite);
  spriteCache.set(`${fileName}:${sprite.slot}:${sprite.name}`, bitmap);
}
```

For large packs, cap or lazily decode the first sprites in UI previews. A
production loader should run `decodeCg` in a Web Worker and transfer the RGBA
buffers.

`decodeCg` normalizes Cutter3 mode 1 BGRA pixels and planar modes 4/5 into
straight RGBA, so callers should not add another channel swap or plane split.

## 5. Load and Decode Scripts

HA6 and PAT files are parsed sequentially using the engine's opcode grammar:

```js
const ha6 = parseHa6(ha6Bytes);
const pat = parsePat(patBytes);
```

Each typed instruction retains its four-character `tag`, absolute file `offset`,
`operandOffset`, `operandLength`, raw `operand` byte slice, decoded `fields`,
nested `children`, and the decompiled `engineAddress`. Fixed operand widths come
from the engine parser functions; variable arrays and nested blocks are bounded
by their explicit length/count fields. Unknown or truncated input throws an
error instead of guessing opcode boundaries.

`parseHa6` reads every `PSTR` record through `_END`, preserving file order and
duplicate ids. `resolveHa6Records(ha6)` resolves duplicate ids last-wins while
retaining the raw records; `createHa6Stepper(ha6)` and `createPatStepper(pat)`
walk every instruction deterministically in source order. `parsePat` preserves
all `P_ST`, `PPST`, and `PGST` records and exposes typed pattern, sprite, and
graphic views (including raw `PGTX` pixel payload slices).

## 6. PNG Export in the Browser

```js
const pngBytes = await encodePngRgbaAsync(width, height, rgba);
const blob = new Blob([pngBytes], { type: 'image/png' });
const downloadUrl = URL.createObjectURL(blob);
```

`encodePngRgbaAsync` uses `CompressionStream('deflate')`, which produces the zlib
stream required by PNG IDAT chunks. For synchronous Node/export use,
`encodePngRgba` accepts a compressor callback.

## 7. Web Worker Pattern

```js
// main.js
const worker = new Worker('./decode-worker.js', { type: 'module' });
worker.postMessage({ id, kind: 'cg', buffer: cgBuffer }, [cgBuffer]);
worker.onmessage = ({ data }) => {
  if (data.id === id && data.sprites.length > 0) {
    const bitmap = new ImageData(
      new Uint8ClampedArray(data.sprites[0].rgba),
      data.sprites[0].width,
      data.sprites[0].height,
    );
  }
};

// decode-worker.js
import { decodeCg } from './dist/index.js';
self.onmessage = ({ data }) => {
  if (data.kind === 'cg') {
    const sprites = decodeCg(new Uint8Array(data.buffer)).map((sprite) => ({
      ...sprite,
      rgba: sprite.rgba.buffer,
    }));
    self.postMessage({ id: data.id, sprites }, sprites.map((sprite) => sprite.rgba));
  }
};
```

## 8. Audio Decoding

For mixed playback and precise timing, decode WAV/OGG once into an
`AudioBuffer`:

```js
const context = new AudioContext();
const arrayBuffer = await fetch('/data/se/hit.wav').then((r) => r.arrayBuffer());
const audioBuffer = await context.decodeAudioData(arrayBuffer);
```

For simple BGM looping, an `HTMLAudioElement` with `loop = true` is enough.

## 9. Reference Demo

Serve the repository root with Range support enabled and open
`reconstruction/demo/`:

```powershell
npm --prefix reconstruction run serve
```

Then visit `http://127.0.0.1:8000/reconstruction/demo/`. The demo uses the
compiled `dist/` modules, loads the manifest and pre-extracted assets by default,
and can switch to HTTP Range reads from the original `.p` archives. The bundled
Range server is a zero-dependency Node script. `python -m http.server 8000` also
works for the pre-extracted fast path and the local file inspector, but it does
not implement Range requests.

## 10. Runtime Loader, Range, Atlas, Animation, and Audio APIs

`AssetLoader` resolves manifest entries and preserves byte-level provenance:

```js
import { AssetLoader } from './dist/index.js';

const loader = await AssetLoader.open({
  manifestUrl: new URL('../assets/asset_manifest.json', import.meta.url).href,
  baseUrl: new URL('../../', import.meta.url).href,
  preferPreExtracted: true,
});

const characters = await loader.resolveCharacters();
const stages = await loader.resolveStages();
const bgm = await loader.resolveBgm();
const arc = await loader.findCharacter('arc');

const ha6 = await loader.loadHa6('data/arc.HA6');
const pat = await loader.loadPat('data/arc.pat');
const image = await loader.loadImagePng('bg/bg00.dat', 0);
console.log(image.provenance); // source, path, byte offset/length, manifest hash
```

Set `loader.source.preferPreExtracted = false` or pass `{ mode: 'range' }` on an
individual load to read a `.p` entry through HTTP Range. `AssetSourceError`
exposes structured `code` and `details` for missing assets, invalid
`Content-Range`, unsupported Range servers, size/SHA mismatches, and decode or
worker failures.

Worker-backed decoding is automatic when `Worker` exists; Node and non-worker
contexts fall back to the same pure decoder dispatch. The dedicated worker
entry is `reconstruction/dist/decode-worker.js`.

```js
import {
  parsePal,
  getPaletteRowBytes,
  packAtlas,
  composeStageLayers,
  extractHa6Animations,
  extractPatRuntime,
  createAnimationDrawList,
  CharacterAnimationPlayer,
} from './dist/index.js';

const pal = parsePal(await loader.readBytes('data/arc.pal').then((r) => r.bytes));
const cg = await loader.loadCg('data/arc.cg', {
  palette: getPaletteRowBytes(pal, 0),
  paletteMode: 'global',
});
const atlas = packAtlas(cg.data.map((sprite) => ({ ...sprite, id: String(sprite.slot) })));
```

HA6 states are converted to animation frames (CG sprite slot, `AFGP`/`AFOF`
offsets, scale, direction/effects); PAT `EFST` indices resolve `P_ST` patterns
through `PPST` sprite rects (`PPTP` -> PGST `graphicIndex`, `PRID` -> PPST
`spriteIndex`) and `PGTX` raw RGBA graphics. `CharacterAnimationPlayer` gives
deterministic frame stepping independent of render timing.

```js
import { AudioEngine, AudioTimeline, buildBgmTimeline, parseBgmList } from './dist/index.js';

const engine = new AudioEngine();
await engine.resume(); // call from a user gesture
const buffer = await engine.decodeAudioData(await loader.readBytes('Bgm/bgmme01.ogg').then((r) => r.bytes));
const timeline = AudioTimeline.fromBgm(buildBgmTimeline(bgmDefinition, buffer.duration));
const playback = engine.playBuffer(buffer, {
  loop: true,
  loopStart: timeline.loopStart ?? 0,
  loopEnd: timeline.loopEnd ?? buffer.duration,
});
```

`decodeWavToFloat32` provides pure PCM WAV decoding for analysis and tests;
browser playback uses `AudioContext.decodeAudioData` for OGG Vorbis and WAV.

## 11. Offline Bundle and Workers Static Assets

The production hosting design is in
[`HOSTING_AND_OFFLINE_DELIVERY.md`](HOSTING_AND_OFFLINE_DELIVERY.md). Two
constraints matter when moving from local serving to Cloudflare Workers Static
Assets:

1. **Do not use HTTP Range requests against Static Assets.** Cloudflare returns
   `200 OK` with the full file and omits `Content-Range` for ranged requests.
   Package release data as complete chunks (8 MiB recommended, under the 25 MiB
   per-file free limit) and fetch each chunk whole. A 2.096 GB bundle is 250
   chunks at 8 MiB, far below the 20,000-file free limit.
2. **Do not proxy chunks through a dynamic Worker.** Direct static asset
   requests do not count toward the 100,000 dynamic Worker requests/day limit;
   `run_worker_first` routes do. Use Workers as an assets-only project unless a
   tiny dynamic endpoint is genuinely required.

The existing loader is already decoupled from hosting. An OPFS-backed adapter
can provide the `FetchLike` interface used by `AssetSource`:

```js
import { AssetLoader } from './dist/index.js';

const loader = await AssetLoader.fromManifest(manifest, {
  baseUrl: 'https://offline.invalid/',
  fetch: offlineFetch, // resolves logical paths to OPFS chunk slices; no network
  preferPreExtracted: true,
  enableWorker: true,
});
```

The adapter must serve both pre-extracted paths (`raw_file` and
`converted_pngs[].path`) and the virtual `.p` files used by range mode. When a
caller asks for `Range: bytes=start-end`, it reads the intersecting OPFS chunks
and returns `206` plus `Content-Range: bytes start-end/total`; otherwise it
returns `200`. This lets `AssetSource`, the worker decoders, and all runtime
modules run offline without HTTP or format changes.

Store multi-gigabyte chunks in OPFS, app-shell files in Cache Storage, and
install progress/metadata in IndexedDB. Cache Storage is not a good large-file
store because it lacks progress, pause/resume, and range control. Request
persistent storage, check `navigator.storage.estimate()`, and handle
`QuotaExceededError`. On Chromebooks, remember that the Downloads folder is
temporary and may be cleaned when disk space is low.

If OPFS is unavailable, blocked by policy, or out of quota, the installer should
fall back to a user-chosen folder through the File System Access API for large
bundles, or to IndexedDB/Cache Storage only for a small starter pack. It must
never silently start gameplay with a missing chunk; detect missing/corrupt
chunks on launch, verify hashes, and enter a clear repair/import state. See
`HOSTING_AND_OFFLINE_DELIVERY.md` for the full fallback ladder.
