# Browser Reconstruction Architecture

The goal is a deterministic browser game backed by verified data modules, not
a line-by-line translation of Ghidra pseudocode. Keep three layers separate.

## Layer 1: Evidence

`extracted/` is immutable evidence:

- `extracted/raw/` contains the 11,420 decoded archive entries.
- `extracted/assets/png/` contains 47,727 converted images.
- `extracted/readable/` contains text, list, script, misc, and bgmake dumps.
- `extracted/readable/decompiled/` contains the 5,448-function Ghidra export.

Never edit these in place during a port. Regenerate them with the Python tools
and compare hashes with `extracted/raw/manifest.json`.

## Layer 2: Verified Format Library

`reconstruction/src/` contains pure ES modules with no Node dependencies:

- `binary.ts`: bounds-checked little-endian reader and byte helpers.
- `encoding.ts`: CP932 decoding with explicit compatibility overrides.
- `text.ts`: text detection and ASCII string extraction.
- `filepac.ts`: FilePac table parsing, rolling XOR, entry extraction.
- `dds.ts`, `bmp.ts`, `pal.ts`: texture decoders returning RGBA8.
- `bmp-cutter3.ts`: `.cg` slot, frame, and sprite decoding.
- `bmp-cutter3.ts` emits straight RGBA; source-specific BGRA and planar layouts
  stay inside the decoder.
- `bgmake.ts`: `.dat` section split and embedded `.cg` access.
- `script-ir.ts`: shared opcode schema, typed instruction records, traversal,
  provenance, and deterministic stepping for HA6 and PAT.
- `ha6.ts`, `pat.ts`: strict sequential HA6/PAT parsers producing typed IR
  records with raw operand bytes and absolute file offsets.
- `lst.ts`: 32-byte CP932 name-list parser.
- `png.ts`: PNG CRC validation and browser-compatible RGBA encoder.
- `atlas.ts`: deterministic RGBA atlas packing, cropping, flipping, pivots, and
  atlas draw helpers.
- `stage.ts`: `BgList.ini` parsing, stage layer fitting/layouts, and pure RGBA
  alpha/additive background composition.
- `animation.ts`: HA6 animation/state extraction, PAT sprite/graphic/pattern
  runtime resolution, deterministic frame stepping, and CG frame layouts.
- `audio.ts`: BGM/SE list parsing, loop/cue timeline markers, WAV PCM decoding,
  and Web Audio playback/scheduling helpers.
- `decode-protocol.ts`: worker request/response protocol and synchronous decode
  dispatch; `decode-worker.ts` is the dedicated-worker bootstrap.
- `asset-source.ts`: worker-backed HTTP Range FilePac loading, pre-extracted
  fast paths, SHA-256/size checks, explicit `AssetSourceError` codes, and
  byte-level `AssetProvenance`.
- `asset-loader.ts`: manifest-driven resolution of characters, stages, BGM, SE
  lists, JSON/text, images, and scripts over `AssetSource`.

All decoders accept `ArrayBuffer`/`ArrayBufferView`, validate bounds, and return
typed arrays. No module performs I/O or depends on the DOM.

## Layer 3: Reconstructed Game Runtime

The recommended browser runtime sits above the format library:

```text
Input -> Simulation (fixed 60 Hz) -> State Snapshot -> Renderer
                         |                    |
                         v                    v
                     Script VM           Audio Mixer
                         |                    |
                         +------ Asset Cache +
```

Suggested module boundaries:

| Runtime module | Responsibility | Uses |
|---|---|---|
| `asset-loader.ts` / `asset-source.ts` | Resolve manifest entries, fetch PNG/OGG/WAV, range-fetch `.p` entries, verify byte provenance | `asset_manifest.json`, `filepac.ts` |
| `decode-worker.ts` / `decode-protocol.ts` | Decode `.cg`, bgmake `.dat`, `.dds`, `.bmp`, `.pal`, HA6/PAT, PNG/LST/text in a Web Worker | `dist/index.js` inside worker |
| `atlas.ts` / `pal.ts` | Convert RGBA buffers to packed atlases, apply PAL row swaps and frame pivots | DDS/BMP/PAL/CG decoders |
| `stage.ts` | Parse `BgList.ini`, fit layers, and compose stage backgrounds | `bgmake.ts`, converted PNGs, manifest |
| `animation.ts` / `script-ir.ts` | Typed HA6/PAT instructions, runtime animation/effect models, override resolution, provenance, and deterministic stepping | `ha6.ts`, `pat.ts` |
| `ScriptVM` (Phase 4) | Execute animation and state transitions deterministically | `animation.ts`, `ScriptIR` |
| `Simulation` (Phase 4) | Fixed-step fight state: positions, hitboxes, timers, rounds | `ScriptVM` |
| `game-content.ts` | Parse retail INI/menu/option/training/key-config/charaselect/win-quote/command/staff files; resolve complete character/stage/story asset registries with archive preference | `asset-source.ts`, manifest, `stage.ts` |
| `game-options.ts` | Retail option definitions/labels, validation, persistence, key bindings, resolution/win/timer helpers | `localStorage` adapter, `game-content.ts` |
| `game-transitions.ts` | Tick-based fades, story EF effects, screen transitions, overlay alpha | pure state |
| `audio-mixer.ts` | Master/BGM/SE/voice/UI gain buses, volume options, crossfade/ducking, loop playback | Web Audio, `audio.ts` |
| `game-records.ts` | Arcade score ranking, replay slots, hash validation, import/export | `fight-input.ts`, storage adapter |
| `story.ts` | Strict story table/script parser, deterministic 39-opcode StoryPlayer, ArcadeSession/routes/script candidates | `game-content.ts` |
| `game-shell.ts` | Pure state machine for title/menus/select/options/training/battle/pause/result/replay/story/arcade/credits/rankings | fight modules, story/options/records/transitions/audio |
| `Renderer` (`game/game.js`) | Canvas 2D shell: extracted title/select/options/result/story/battle assets, HUD, input, audio/media sync | `game-shell.ts`, `animation.ts`, `stage.ts`, `audio-mixer.ts`, `fight-debug.ts` |
| `demo/` viewer | Manifest-driven asset/animation/timeline inspector | `atlas.ts`, `stage.ts`, `animation.ts` |
| `audio.ts` | Parse BGM/SE markers, decode WAV/OGG, schedule playback and loops | Web Audio, raw OGG/WAV |
| `Input` (Phase 4) | Keyboard/gamepad mapping and input buffer | browser APIs |
| `offline-bundle.ts`, `offline-installer.ts`, `offline-source.ts` | Validate/install content-versioned chunk bundles into OPFS/user folders/small fallbacks and provide a no-network `FetchLike` adapter with exact `200`/`206`; see `docs/HOSTING_AND_OFFLINE_DELIVERY.md` | `asset-source.ts`, OPFS, IndexedDB, Cache Storage, Service Worker |
| `offline-diagnostics.ts` | Structured stage/code/details/stack logging, coded assertion helpers, and browser/storage/network/GPU environment snapshots | console, `navigator.storage`, `navigator.connection`, WebGL probe |
| `web/offline-installer.js`, `web/sw.js`, `web/manifest.webmanifest` | Production PWA installer UI, app-shell-only service worker, update prompt, icons, and offline launch | `dist/index.js`, Cache Storage, OPFS, IndexedDB |
| `scripts/build-offline-bundle.mjs`, `scripts/deploy-cloudflare.mjs` | Deterministic `dist-web/` builder with 8 MiB complete chunks, CSP/immutable headers, assets-only self-relative Wrangler config, assertion-heavy preflight, and Cloudflare sequential bulk-bucket upload with config-file exclusion and automatic `workers.dev` route enablement | Node, Cloudflare Static Assets API |

Keep parsing separate from semantics. A strict opcode parser that returns raw
operand bytes, decoded fields, and file offsets is safe to verify now; assigning
gameplay meaning to an opcode requires runtime evidence and dedicated tests.

## Data Flow

1. The app fetches `reconstruction/assets/asset_manifest.json` (or a trimmed
   production manifest) and `catalog` metadata as needed.
2. Pre-converted PNGs and OGG/WAV files load directly over HTTP. They do not
   need to be re-decoded.
3. `AssetSource` prefers pre-extracted files when available; in Range mode it
   reads the 52-byte header, then the header/table region, then range-fetches
   individual entry payloads with strict `Content-Range` validation. The format
   library decrypts only the encrypted prefix and leaves the plaintext tail
   untouched.
4. Sprite packs (`.cg` or bgmake-embedded `.cg`) decode in a worker into RGBA
   buffers. The main thread converts them into `ImageBitmap` objects and caches
   them by archive/path/slot.
5. HA6 states select CG sprite slots and offsets; PAT `EFST` indices resolve
   PGST/PPST layers for effects; BGM loop positions and SE cues become audio
   timeline markers. A fixed-step simulation (Phase 4) advances at a constant
   tick rate independent of render frame rate.
6. `GameShell` owns UI/mode transitions and the active `FightSimulation`,
   `StoryPlayer`, replay, arcade session, options, and records. The browser
   shell renders its snapshots with extracted UI assets, writes option/replay/
   ranking state through storage adapters, and routes BGM/SE/voice through
   `GameAudioMixer` buses.

## Deployment and Offline Delivery

The production target is a **download-once, run-locally** browser app on the
free Cloudflare Workers plan with no R2, D1, or KV:

1. A Workers project with Static Assets serves the app shell, service worker,
   web app manifest, install manifest, and immutable chunk files. Bulk traffic
   is not routed through a dynamic Worker proxy and Workers Caching stays off
   for static assets so requests remain free static-asset requests.
2. Workers Static Assets does not honor `Range`; it returns the full file with
   `200 OK`. Bundle data is therefore split into complete chunks (8 MiB
   recommended), each well below the 25 MiB per-file limit and within the
   20,000-file free limit. Packing is mandatory anyway: 47,727 converted PNGs
   alone exceed the free file count, and the largest raw `.cg` pack is about
   66.5 MB, above the per-file limit.
3. The browser fetches only the selected chunks once, verifies each chunk's
   SHA-256 from the manifest, and stores chunks in OPFS. IndexedDB holds
   progress/metadata; Cache Storage holds only the small app shell.
4. `AssetSource` accepts a custom `fetch` implementation. `createOfflineFetch()`
   maps logical archive/asset paths to installed chunk slices and synthesizes
   exact `200`/`206` responses, allowing the existing decoders, `AssetLoader`,
   worker protocol, atlas, animation, and audio modules to run with no network
   access. `loadOfflineAssetLoader()` wires the installed bundle into the
   existing loader, and `game/game.js` prefers an installed bundle over the
   development static manifest.
5. D1 and KV are unsuitable for the multi-gigabyte corpus: the full payload is
   about 2.096 GB, while KV free storage is 1 GB and D1 free storage is split
   across 500 MB databases with row-read limits. External hosts such as Google
   Drive, GitHub Releases, or Internet Archive are manual download/import
   mirrors, not assumed CORS fetch backends.

See `docs/HOSTING_AND_OFFLINE_DELIVERY.md` for the quota calculations, manifest
schema, mirror comparison, Chromebook storage caveats, legal constraints, and
implementation handoff plan.

## Browser Constraints

- **Memory:** the largest `.p` archive is about 944 MB. Do not load it into a
  single `ArrayBuffer` in a production page; use HTTP Range requests or the
  pre-extracted files. A native Windows run used roughly 200 MB of RAM; use
  that as a content-budget benchmark while accounting for browser baseline and
  GPU/atlas memory. Load only the active character, stage, UI, and audio; release
  intermediate RGBA buffers and `ImageBitmap`s after upload; LRU-evict inactive
  packs instead of preloading the full roster.
- **CPU:** decoding a large `.cg` file can produce hundreds of sprites. Decode in
  a Web Worker and transfer RGBA buffers back.
- **Encoding:** always use `decodeCp932` from `encoding.ts`; platform
  `TextDecoder('shift_jis')` differs from CP932 on eight single-byte values.
- **PNG:** browsers can display pre-converted PNGs via `createImageBitmap`.
  `png.ts` validates PNG structure and provides an async RGBA encoder using
  `CompressionStream('deflate')` when an export path is needed.
- **Audio:** OGG Vorbis and WAV are already raw decoded assets. Use
  `AudioContext.decodeAudioData` for mixed playback or `HTMLAudioElement` for
  simple BGM playback.
- **Chromebook/Chromium target:** the demo uses standard module Workers,
  `createImageBitmap`, Canvas 2D, and Web Audio so hardware-accelerated
  Chromebooks work without native or Node dependencies. Large `.p` payloads are
  never fetched whole; decode work stays off the main thread.
- **Workers Static Assets constraints:** free-plan static delivery allows 20,000
  files per Worker version and 25 MiB per file, ignores `Range`, and does not
  count direct static requests toward the 100,000 dynamic requests/day limit.
  Use whole small chunks and OPFS instead of ranged requests or dynamic Worker
  proxies. Check Cloudflare's terms before treating the free plan as a public
  multi-gigabyte CDN.
- **Browser storage / ChromeOS:** call `navigator.storage.persist()` and
  `navigator.storage.estimate()`, handle `QuotaExceededError`, and remember
  that ChromeOS may automatically delete temporary Downloads files when disk
  space is low. Keep WebGL2/Canvas 2D as the baseline and treat WebGPU as
  optional.

## Interface Rules

- `src/` must stay browser-safe and deterministic.
- Keep HA6 records in file order through `_END`, including duplicate ids that act
  as overrides; override resolution belongs in the script IR layer.
- Normalize image output to straight RGBA at the decoder boundary so renderers do
  not need per-format channel or plane rules.
- Throw descriptive `RangeError`/`Error` on malformed input; never silently read
  beyond a buffer.
- Return copies only where the caller owns mutable output; use typed-array views
  otherwise.
- Add a fixture or synthetic test before changing a decoder branch.
- Record every new function-to-format mapping in `TRACEABILITY.csv`.
