# Best Practices Adopted

These practices combine community game-format tooling experience with browser
porting and deterministic testing guidance. `WEB_RESEARCH.md` records the
sources and what was independently verified.

## Evidence First

1. **Preserve raw inputs and records.** Keep original `.p` archives and extracted
   files untouched, with SHA-256 for every entry. Derived outputs link back to raw
   sources through `asset_manifest.json`.
2. **Do not treat decompiled C as source.** Ghidra output is an analysis aid.
   Every claim needs either a byte/pixel/hash match against retail data or a
   runtime observation.
3. **Separate structure from semantics.** FilePac, DDS, BMP, PAL, CG, and HA6/PAT
   parsing can be verified statically. Gameplay meaning and frame timing cannot.
4. **Track confidence per claim.** Address -> decompiled line -> port module ->
   test -> confidence belongs in one traceability table.

## Differential and Golden Testing

1. **Use independent reference evidence.** The Python and TypeScript converters
   are separate implementations but share assumptions, so their agreement is
   not proof of fidelity to the game. Local decompilation found BGRA/planar CG
   layouts and HA6 override records that both converters had missed.
2. **Test the complete corpus where feasible.** Archive payloads, structural
   metadata, and PNG compressed scanlines have been checked across the corpus;
   sprite pixels and script semantics still need independent game validation.
3. **Add synthetic edge cases.** Real files do not exercise every branch. The
   suite includes cropped DXT1 dimensions, DXT5 alpha indices across the 32-bit
   boundary, top-down BMP rows, zero-alpha BMP repair, PAL fallback counts, CG
   modes 0-5, BGRA ordering, planar/source-palette tile reuse, no-pixel flags,
   placeholders, duplicate names, and frame scaling.
4. **Test reported metadata and pixels.** Comparing dimensions or file sizes is
   insufficient; fixtures compare SHA-256 of decoded RGBA buffers and full
   sprite digests.
5. **Plan repack round-trips.** Community FilePac tools validate rename and
   repack operations with fixture archives. A future writer should round-trip
   extracted bytes and verify unchanged archives reproduce identical bytes.

## Legacy Data and Encoding

1. **Never trust platform text decoding blindly.** Node's
   `TextDecoder('shift_jis')` differs from Windows CP932 on eight single-byte
   values, and `TextDecoder('ascii')` decodes high bytes as Windows-1252 instead
   of replacing them. The port uses explicit CP932 and strict ASCII helpers.
2. **Explicit endianness and bounds checks.** Use `DataView`/typed arrays and
   throw on every out-of-range read. Do not rely on implicit buffer behavior.
3. **Preserve raw operand bytes.** Parsers should return raw slices and
   offsets; interpretation happens in a later IR layer.
4. **Respect engine-native memory layouts.** Translate D3D A8R8G8B8 memory order
   (BGRA) and planar palette/alpha planes at the decoder boundary, not in every
   renderer.
5. **Parse sequentially to the engine's explicit terminators.** HA6 headers carry
   a declared count, but the engine reads `PSTR` records until `_END`; operand
   bytes can contain tag-like text, so substring scanning is unsafe. An earlier
   heuristic scan falsely reported 61 files with 166 extra override records.

## Browser and TypeScript Architecture

1. **Keep `src/` browser-safe.** No `node:fs`, `node:zlib`, or DOM dependencies
   in core decoders. Convert only at the caller boundary.
2. **Ship pure ESM with a small build step.** The source uses erasable TypeScript
   syntax and `.js` import specifiers; Node 26's built-in
   `stripTypeScriptTypes` produces `dist/` with zero npm dependencies. The same
   source is compatible with standard TypeScript tooling.
3. **Use Web Workers for CPU-heavy decoding.** Large `.cg` packs and archive
   decryption should happen off the main thread; transfer `ArrayBuffer`s rather
   than copying them.
4. **Avoid loading whole `.p` archives.** Use the header/table fetch then HTTP
   Range requests for selected entries. `parseFilePac` accepts the header/table
   bytes plus `fileSize`, and `extractEntry` accepts only that entry's payload.
5. **Use browser-native image/audio paths.** Pre-converted PNGs are displayed via
   `createImageBitmap`; decoded RGBA goes through `ImageData`/canvas; WAV and OGG
   go through Web Audio or media elements.
6. **Validate exported PNGs structurally.** `validatePng` verifies chunk type
   bytes, critical chunks, PLTE/IDAT ordering, consecutive IDAT chunks, every
   chunk CRC, and dimension limits; the encoder uses the standard CRC-32
   polynomial and async `CompressionStream('deflate')` in browsers.

## Testing and CI

1. Use deterministic tests with no network dependencies, inspired by Playwright
   and Foundry test practices.
2. Keep golden fixtures small by hashing decoded pixels rather than storing
   large RGBA dumps, while retaining exact metadata for reproducibility.
3. Run a broader verification command (`npm run verify`) in addition to fast unit
   tests to re-hash raw assets and validate every generated PNG.
4. When a test fails on a platform quirk (for example CP932 decoding), add an
   explicit compatibility test rather than weakening the assertion.

## Offline Hosting and Delivery

1. **Use static assets for delivery, not dynamic Worker proxies.** Serve the
   app shell, manifests, and immutable chunks directly from a Workers Static
   Assets project. Direct static requests do not consume the free plan's
   100,000 dynamic requests/day, while `run_worker_first` routes do.
2. **Respect Static Assets' lack of Range support.** Static assets return the
   whole file for a ranged request, so do not rely on `Range` for chunking.
   Publish complete chunks (8 MiB recommended, under the 25 MiB per-file free
   limit) and verify each whole chunk's SHA-256.
3. **Keep storage layers separated.** Put multi-gigabyte bundle chunks in OPFS,
   the small app shell in Cache Storage, and install progress/metadata in
   IndexedDB. Never put whole archives in a single `ArrayBuffer` or giant
   IndexedDB blob.
4. **Make installation resumable and honest about quota.** Commit chunks only
   after hash verification, persist progress per chunk, call
   `navigator.storage.persist()`/`estimate()`, and handle
   `QuotaExceededError`. Chromebooks may auto-delete temporary Downloads files
   when space is low.
5. **Treat external hosts as manual mirrors.** Google Drive, GitHub Releases,
   and Internet Archive are download/import paths unless CORS, Range, and
   authorization are verified. Do not build on unofficial Drive URLs or CORS
   proxies.
6. **Design for offline play after installation.** Use an offline `FetchLike`
   adapter over OPFS so `AssetSource` and `AssetLoader` run without Worker
   requests. Verify disconnected reload and zero normal-play network traffic.
7. **Check distribution rights and platform terms.** Cloudflare's terms cover
   disproportionate large-file CDN use, and the game data is copyrighted; do
   not treat technical hosting capability as redistribution permission.

## Community Lessons Applied

- **FrameDisplay** demonstrates pairing `.cg` sprite packs, `.pal` palettes, and
  `.ha6` frame scripts; this package keeps those decoders in separate modules so
  a browser runtime can combine them without coupling formats.
- **mbaacc-formats-golang** keeps FilePac extraction focused on container
  parsing and raw payload output; this port exposes both a whole-buffer API and
  an entry-only API for browser range loading.
- **meltyblood-music** extracts BGM through the same FilePac rolling cipher; the
  archive tests verify that exact cipher against payload SHA-256 values.
- **Huan-meng/mbaacc-action-gifs** documents HA6 `PTT2` 8-bit units and
  PSTR/PEND structure; the HA6 parser preserves raw operand bytes so future
  animation work can reuse that structure without re-parsing.
- **LIONGAMEA/STF** treats archive rename/repack round-trips as a correctness
  test; this package adopts the same idea for a future archive writer.

## What Not To Do

- Do not silently coerce invalid offsets, counts, or frame dimensions.
- Do not use `TextDecoder('ascii')` for binary names expected to be strict ASCII.
- Do not infer gameplay behavior from a function name or a tag mnemonic alone.
- Do not add external runtime dependencies for format decoding that can be
  implemented in a few hundred lines of auditable TypeScript.
- Do not route bulk downloads through a dynamic Worker, rely on Range against
  Workers Static Assets, or store the game corpus in D1/KV/Cache Storage.
- Do not use unofficial Google Drive download URLs, public CORS proxies, or
  opaque `no-cors` responses as a production installer backend.
