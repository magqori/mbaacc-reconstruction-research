import { readU32LE, readU16LE, toUint8Array, type ByteInput } from './binary.js';

export interface BgmDefinition {
  id: number;
  section: string;
  file: string;
  loop: boolean;
  loopPosition: number;
  title: string;
  sourceLine: number;
}

export interface SeCue {
  index: number;
  name: string;
  description: string;
  sourceLine: number;
}

export type AudioMarkerKind = 'track' | 'loop' | 'cue' | 'se' | 'chapter';

export interface AudioMarker {
  id: string;
  kind: AudioMarkerKind;
  time: number;
  duration?: number;
  label: string;
  assetPath?: string;
  frame?: number;
  data?: Record<string, unknown>;
}

export interface AudioTimelineSnapshot {
  time: number;
  duration: number;
  progress: number;
  activeMarkers: AudioMarker[];
  nextMarker: AudioMarker | null;
  inLoopRegion: boolean;
}

export interface BgmTimeline {
  definition: BgmDefinition;
  duration: number;
  markers: AudioMarker[];
  loopStart: number | null;
  loopEnd: number | null;
}

export interface WavInfo {
  format: number;
  channels: number;
  sampleRate: number;
  byteRate: number;
  blockAlign: number;
  bitsPerSample: number;
  dataOffset: number;
  dataLength: number;
  frameCount: number;
  frames: number;
  duration: number;
}

export interface DecodedPcmAudio {
  format: number;
  sampleRate: number;
  channels: Float32Array[];
  frames: number;
  duration: number;
}

export interface AudioPlaybackOptions {
  offset?: number;
  delay?: number;
  loop?: boolean;
  loopStart?: number;
  loopEnd?: number;
  volume?: number;
  playbackRate?: number;
}

export interface AudioEngineOptions {
  context?: any;
  volume?: number;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function scalarValue(raw: string): string {
  const comment = raw.indexOf('//');
  return (comment >= 0 ? raw.slice(0, comment) : raw).trim();
}

export function parseBgmList(input: string): BgmDefinition[] {
  const text = input.replace(/^\ufeff/, '').replaceAll('\r\n', '\n').replaceAll('\r', '\n');
  const definitions: BgmDefinition[] = [];
  const byId = new Map<number, BgmDefinition>();
  let current: BgmDefinition | null = null;
  const flush = (): void => {
    if (!current || !current.file) {
      current = null;
      return;
    }
    const existing = byId.get(current.id);
    if (existing) {
      definitions[definitions.indexOf(existing)] = current;
    } else {
      definitions.push(current);
    }
    byId.set(current.id, current);
    current = null;
  };
  const lines = text.split('\n');
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex].trim();
    if (!line || line.startsWith('//')) {
      continue;
    }
    const section = line.match(/^\[BGM_(\d+)\]$/i);
    if (section) {
      flush();
      current = {
        id: Number(section[1]),
        section: section[0].slice(1, -1),
        file: '',
        loop: false,
        loopPosition: 0,
        title: '',
        sourceLine: lineIndex + 1,
      };
      continue;
    }
    if (!current) {
      continue;
    }
    const equals = line.indexOf('=');
    if (equals < 0) {
      continue;
    }
    const key = line.slice(0, equals).trim().toLowerCase();
    const rawValue = line.slice(equals + 1);
    if (key === 'file') {
      current.file = scalarValue(rawValue).replace(/\.[^.]+$/, '');
      const comment = rawValue.indexOf('//');
      if (comment >= 0) {
        current.title = rawValue.slice(comment + 2).trim();
      }
    } else if (key === 'isloop') {
      const value = scalarValue(rawValue).toLowerCase();
      current.loop = value === '1' || value === 'true' || value === 'yes';
    } else if (key === 'looppos') {
      const parsed = Number(scalarValue(rawValue));
      current.loopPosition = Number.isFinite(parsed) ? parsed : 0;
    }
  }
  flush();
  return definitions;
}

export function parseSeList(input: string): SeCue[] {
  const text = input.replace(/^\ufeff/, '').replaceAll('\r\n', '\n').replaceAll('\r', '\n');
  const cues: SeCue[] = [];
  const byIndex = new Map<number, SeCue>();
  const lines = text.split('\n');
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex].trim();
    if (!line || line.startsWith('//') || line.startsWith('[')) {
      continue;
    }
    const equals = line.indexOf('=');
    if (equals < 0) {
      continue;
    }
    const indexText = line.slice(0, equals).trim();
    if (!/^\d+$/.test(indexText)) {
      continue;
    }
    const right = line.slice(equals + 1);
    const comment = right.indexOf('//');
    const name = (comment >= 0 ? right.slice(0, comment) : right).trim();
    if (!name) {
      continue;
    }
    const description = comment >= 0 ? right.slice(comment + 2).trim() : '';
    const cue: SeCue = {
      index: Number(indexText),
      name,
      description,
      sourceLine: lineIndex + 1,
    };
    const existing = byIndex.get(cue.index);
    if (existing) {
      cues[cues.indexOf(existing)] = cue;
    } else {
      cues.push(cue);
    }
    byIndex.set(cue.index, cue);
  }
  return cues.sort((left, right) => left.index - right.index);
}

export function buildBgmTimeline(definition: BgmDefinition, duration: number): BgmTimeline {
  if (!Number.isFinite(duration) || duration < 0) {
    throw new RangeError(`invalid BGM duration: ${duration}`);
  }
  const markers: AudioMarker[] = [
    {
      id: `bgm-${definition.id}-start`,
      kind: 'track',
      time: 0,
      label: definition.title || definition.file,
      assetPath: `Bgm/${definition.file}.ogg`,
      data: { bgmId: definition.id },
    },
  ];
  let loopStart: number | null = null;
  if (definition.loop) {
    loopStart = clamp(definition.loopPosition, 0, duration);
    markers.push({
      id: `bgm-${definition.id}-loop`,
      kind: 'loop',
      time: loopStart,
      duration: Math.max(0, duration - loopStart),
      label: `Loop ${loopStart.toFixed(3)}s`,
      data: { bgmId: definition.id },
    });
  }
  markers.push({
    id: `bgm-${definition.id}-end`,
    kind: 'track',
    time: duration,
    label: 'End',
    data: { bgmId: definition.id },
  });
  return {
    definition,
    duration,
    markers,
    loopStart,
    loopEnd: loopStart === null ? null : duration,
  };
}

export function createSeMarker(
  cue: SeCue,
  time: number,
  options: { basePath?: string; frame?: number; duration?: number } = {},
): AudioMarker {
  if (!Number.isFinite(time) || time < 0) {
    throw new RangeError(`invalid SE marker time: ${time}`);
  }
  const basePath = (options.basePath ?? 'se/battle_se').replace(/\/+$/, '');
  return {
    id: `se-${cue.index}`,
    kind: 'se',
    time,
    duration: options.duration,
    frame: options.frame,
    label: cue.description || cue.name,
    assetPath: `${basePath}/${cue.name}.wav`,
    data: { index: cue.index, name: cue.name, description: cue.description },
  };
}

export class AudioTimeline {
  duration: number;
  markers: AudioMarker[];
  loopStart: number | null;
  loopEnd: number | null;

  constructor(
    duration = 0,
    markers: readonly AudioMarker[] = [],
    options: { loopStart?: number | null; loopEnd?: number | null } = {},
  ) {
    if (!Number.isFinite(duration) || duration < 0) {
      throw new RangeError(`invalid timeline duration: ${duration}`);
    }
    this.duration = duration;
    this.markers = [];
    for (const marker of markers) {
      this.addMarker(marker);
    }
    this.loopStart = options.loopStart ?? null;
    this.loopEnd = options.loopEnd ?? null;
    this.setLoop(this.loopStart, this.loopEnd);
  }

  static fromBgm(timeline: BgmTimeline): AudioTimeline {
    return new AudioTimeline(timeline.duration, timeline.markers, {
      loopStart: timeline.loopStart,
      loopEnd: timeline.loopEnd,
    });
  }

  setLoop(start: number | null, end: number | null): void {
    if (start === null || end === null) {
      this.loopStart = start;
      this.loopEnd = end;
      return;
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) {
      throw new RangeError(`invalid loop region ${start}..${end}`);
    }
    this.loopStart = start;
    this.loopEnd = end;
  }

  addMarker(marker: AudioMarker): AudioMarker {
    if (!marker || typeof marker.label !== 'string') {
      throw new TypeError('audio marker requires a label');
    }
    if (!Number.isFinite(marker.time) || marker.time < 0) {
      throw new RangeError(`invalid audio marker time: ${marker.time}`);
    }
    const id = marker.id || `${marker.kind}-${this.markers.length}`;
    const existing = this.markers.findIndex((entry) => entry.id === id);
    const normalized: AudioMarker = { ...marker, id };
    if (existing >= 0) {
      this.markers[existing] = normalized;
    } else {
      this.markers.push(normalized);
      this.markers.sort((left, right) => left.time - right.time || left.id.localeCompare(right.id));
    }
    return normalized;
  }

  removeMarker(id: string): boolean {
    const index = this.markers.findIndex((marker) => marker.id === id);
    if (index < 0) {
      return false;
    }
    this.markers.splice(index, 1);
    return true;
  }

  markersInRange(start: number, end: number): AudioMarker[] {
    const minimum = Math.min(start, end);
    const maximum = Math.max(start, end);
    return this.markers.filter((marker) => marker.time >= minimum && marker.time <= maximum);
  }

  markerAt(time: number, tolerance = 0.001): AudioMarker | null {
    let best: AudioMarker | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const marker of this.markers) {
      const distance = Math.abs(marker.time - time);
      if (distance <= tolerance && distance < bestDistance) {
        best = marker;
        bestDistance = distance;
      }
    }
    return best;
  }

  snapshot(time: number): AudioTimelineSnapshot {
    if (!Number.isFinite(time)) {
      throw new RangeError(`invalid timeline time: ${time}`);
    }
    const boundedTime = clamp(time, 0, Math.max(0, this.duration));
    const activeMarkers = this.markers.filter((marker) => {
      if (marker.duration === undefined) {
        return Math.abs(marker.time - boundedTime) <= 0.001;
      }
      return boundedTime >= marker.time && boundedTime < marker.time + marker.duration;
    });
    const nextMarker = this.markers.find((marker) => marker.time > boundedTime) ?? null;
    return {
      time: boundedTime,
      duration: this.duration,
      progress: this.duration > 0 ? clamp(boundedTime / this.duration, 0, 1) : 0,
      activeMarkers,
      nextMarker,
      inLoopRegion: this.loopStart !== null && this.loopEnd !== null &&
        boundedTime >= this.loopStart && boundedTime < this.loopEnd,
    };
  }
}

export function parseWavHeader(input: ByteInput): WavInfo {
  const bytes = toUint8Array(input);
  if (bytes.length < 12 || String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'RIFF') {
    throw new Error('invalid WAV RIFF header');
  }
  if (String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) !== 'WAVE') {
    throw new Error('invalid WAV WAVE marker');
  }
  let position = 12;
  let format = 0;
  let channels = 0;
  let sampleRate = 0;
  let byteRate = 0;
  let blockAlign = 0;
  let bitsPerSample = 0;
  let dataOffset = 0;
  let dataLength = 0;
  while (position + 8 <= bytes.length) {
    const chunkId = String.fromCharCode(bytes[position], bytes[position + 1], bytes[position + 2], bytes[position + 3]);
    const chunkSize = readU32LE(bytes, position + 4);
    const dataStart = position + 8;
    if (dataStart + chunkSize > bytes.length) {
      throw new RangeError(`WAV chunk ${chunkId} exceeds file size`);
    }
    if (chunkId === 'fmt ') {
      if (chunkSize < 16) {
        throw new RangeError(`WAV fmt chunk is too small: ${chunkSize}`);
      }
      format = readU16LE(bytes, dataStart);
      channels = readU16LE(bytes, dataStart + 2);
      sampleRate = readU32LE(bytes, dataStart + 4);
      byteRate = readU32LE(bytes, dataStart + 8);
      blockAlign = readU16LE(bytes, dataStart + 12);
      bitsPerSample = readU16LE(bytes, dataStart + 14);
      if (format === 0xfffe && chunkSize >= 40) {
        format = readU16LE(bytes, dataStart + 24);
      }
    } else if (chunkId === 'data') {
      dataOffset = dataStart;
      dataLength = chunkSize;
    }
    position = dataStart + chunkSize + (chunkSize & 1);
  }
  if (channels <= 0 || sampleRate <= 0 || blockAlign <= 0 || bitsPerSample <= 0) {
    throw new Error('WAV file is missing a valid fmt chunk');
  }
  if (dataLength === 0) {
    throw new Error('WAV file is missing a data chunk');
  }
  if (dataOffset + dataLength > bytes.length) {
    throw new RangeError('WAV data chunk exceeds file size');
  }
  const frameCount = Math.floor(dataLength / blockAlign);
  const duration = frameCount / sampleRate;
  return {
    format,
    channels,
    sampleRate,
    byteRate,
    blockAlign,
    bitsPerSample,
    dataOffset,
    dataLength,
    frameCount,
    frames: frameCount,
    duration,
  };
}

function decodeWavSample(bytes: Uint8Array, offset: number, bitsPerSample: number, format: number): number {
  if (format === 3 && bitsPerSample === 32) {
    return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getFloat32(0, true);
  }
  if (bitsPerSample === 8) {
    return (bytes[offset] - 128) / 128;
  }
  if (bitsPerSample === 16) {
    const value = bytes[offset] | (bytes[offset + 1] << 8);
    return (value & 0x8000 ? value - 0x10000 : value) / 32768;
  }
  if (bitsPerSample === 24) {
    let value = bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
    if (value & 0x800000) {
      value -= 0x1000000;
    }
    return value / 8388608;
  }
  if (bitsPerSample === 32) {
    const value = readU32LE(bytes, offset);
    return (value > 0x7fffffff ? value - 0x100000000 : value) / 2147483648;
  }
  throw new Error(`unsupported WAV sample width ${bitsPerSample} bits`);
}

export function decodeWavToFloat32(input: ByteInput): DecodedPcmAudio {
  const bytes = toUint8Array(input);
  const info = parseWavHeader(bytes);
  if (info.format !== 1 && info.format !== 3) {
    throw new Error(`unsupported WAV format ${info.format}`);
  }
  const bytesPerSample = info.bitsPerSample >>> 3;
  const channels: Float32Array[] = [];
  for (let channel = 0; channel < info.channels; channel += 1) {
    channels.push(new Float32Array(info.frameCount));
  }
  for (let frame = 0; frame < info.frameCount; frame += 1) {
    const frameOffset = info.dataOffset + frame * info.blockAlign;
    for (let channel = 0; channel < info.channels; channel += 1) {
      channels[channel][frame] = decodeWavSample(
        bytes,
        frameOffset + channel * bytesPerSample,
        info.bitsPerSample,
        info.format,
      );
    }
  }
  return {
    format: info.format,
    sampleRate: info.sampleRate,
    channels,
    frames: info.frameCount,
    duration: info.duration,
  };
}

export class AudioPlayback {
  id: string;
  context: any;
  source: any;
  gain: any;
  startedAt: number;
  offset: number;
  duration: number;
  loop: boolean;
  loopStart: number;
  loopEnd: number;
  ended: boolean;
  onEnded: (() => void) | null;

  constructor(
    id: string,
    context: any,
    source: any,
    gain: any,
    startedAt: number,
    offset: number,
    duration: number,
    loop: boolean,
    loopStart: number,
    loopEnd: number,
  ) {
    this.id = id;
    this.context = context;
    this.source = source;
    this.gain = gain;
    this.startedAt = startedAt;
    this.offset = offset;
    this.duration = duration;
    this.loop = loop;
    this.loopStart = loopStart;
    this.loopEnd = loopEnd;
    this.ended = false;
    this.onEnded = null;
    if (source) {
      source.onended = () => {
        this.ended = true;
        if (this.onEnded) {
          this.onEnded();
        }
      };
    }
  }

  get playing(): boolean {
    return !this.ended;
  }

  get currentTime(): number {
    if (this.ended) {
      return this.duration;
    }
    const contextTime = typeof this.context?.currentTime === 'number' ? this.context.currentTime : this.startedAt;
    const elapsed = Math.max(0, contextTime - this.startedAt) + this.offset;
    if (this.loop && this.loopEnd > this.loopStart && elapsed > this.loopEnd) {
      return this.loopStart + ((elapsed - this.loopStart) % (this.loopEnd - this.loopStart));
    }
    return Math.min(this.duration, elapsed);
  }

  setVolume(volume: number): void {
    const value = clamp(volume, 0, 1);
    if (this.gain?.gain) {
      this.gain.gain.value = value;
    }
  }

  stop(when = 0): void {
    if (this.ended) {
      return;
    }
    try {
      this.source?.stop?.(when);
    } catch {
      this.ended = true;
    }
  }
}

export class AudioEngine {
  context: any;
  masterGain: any;
  volume: number;
  handles: Set<AudioPlayback>;
  nextPlaybackId: number;

  constructor(options: AudioEngineOptions = {}) {
    this.context = options.context ?? null;
    this.masterGain = null;
    this.volume = clamp(options.volume ?? 1, 0, 1);
    this.handles = new Set();
    this.nextPlaybackId = 1;
  }

  ensureContext(): any {
    if (!this.context) {
      const contextClass = (globalThis as any).AudioContext ?? (globalThis as any).webkitAudioContext;
      if (!contextClass) {
        throw new Error('Web Audio AudioContext is not available in this environment');
      }
      this.context = new contextClass();
    }
    if (!this.masterGain) {
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.context.destination);
    }
    return this.context;
  }

  async resume(): Promise<any> {
    const context = this.ensureContext();
    if (context.state === 'suspended' && typeof context.resume === 'function') {
      await context.resume();
    }
    return context;
  }

  setVolume(volume: number): void {
    this.volume = clamp(volume, 0, 1);
    if (this.masterGain?.gain) {
      this.masterGain.gain.value = this.volume;
    }
  }

  async decodeAudioData(input: ByteInput): Promise<any> {
    const context = this.ensureContext();
    if (typeof context.decodeAudioData !== 'function') {
      throw new Error('AudioContext.decodeAudioData is not available');
    }
    const bytes = toUint8Array(input);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    try {
      return await context.decodeAudioData(buffer);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`audio decode failed: ${message}`);
    }
  }

  playBuffer(
    buffer: any,
    options: AudioPlaybackOptions = {},
    id = `audio-${this.nextPlaybackId++}`,
  ): AudioPlayback {
    const context = this.ensureContext();
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    const duration = Number(buffer?.duration ?? 0);
    const offset = clamp(options.offset ?? 0, 0, Math.max(0, duration));
    const loop = options.loop === true;
    const loopStart = clamp(options.loopStart ?? 0, 0, Math.max(0, duration));
    const loopEnd = clamp(options.loopEnd ?? duration, loopStart, Math.max(loopStart, duration));
    if (loop) {
      source.loop = true;
      source.loopStart = loopStart;
      source.loopEnd = loopEnd;
    }
    if (typeof options.playbackRate === 'number' && options.playbackRate > 0 && source.playbackRate) {
      source.playbackRate.value = options.playbackRate;
    }
    if (gain?.gain) {
      gain.gain.value = clamp(options.volume ?? 1, 0, 1);
    }
    source.connect(gain);
    gain.connect(this.masterGain);
    const when = context.currentTime + Math.max(0, options.delay ?? 0);
    const playback = new AudioPlayback(
      id,
      context,
      source,
      gain,
      when,
      offset,
      duration,
      loop,
      loopStart,
      loopEnd,
    );
    playback.onEnded = () => {
      this.handles.delete(playback);
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // The browser may already have disconnected the nodes.
      }
    };
    this.handles.add(playback);
    source.start(when, offset);
    return playback;
  }

  stopAll(): void {
    for (const handle of Array.from(this.handles)) {
      handle.stop();
    }
    this.handles.clear();
  }
}
