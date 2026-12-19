import { toUint8Array,                } from './binary.js';
import { AudioPlayback,                           } from './audio.js';
import { volumeLevelToGain } from './game-options.js';

                                                     
                                                

                                        
                
                        
                     
                    
                       
                    
 

                                   
                         
                
              
                      
 

                                 
                    
                  
               
             
                     
                  
 

                                     
             
                
                
                 
                              
 

                                
               
                              
                       
                                       
                                       
                       
                               
 

                        
                    
                  
               
             
 

                     
             
                
                          
              
                
                     
                
                              
 

function clamp(value        , minimum        , maximum        )         {
  return Math.max(minimum, Math.min(maximum, value));
}

function ticksValue(value        )         {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`invalid mixer tick duration: ${value}`);
  }
  return Math.floor(value);
}

function fadeFactor(meta           , tick        )         {
  const fade = meta.fade;
  if (!fade || !fade.active) {
    return 1;
  }
  if (fade.endTick <= fade.startTick) {
    return fade.to;
  }
  const progress = clamp((tick - fade.startTick) / (fade.endTick - fade.startTick), 0, 1);
  return fade.from + (fade.to - fade.from) * progress;
}

export class GameAudioMixer {
  context     ;
  masterGain     ;
  busGains                       ;
  masterVolume        ;
  busVolumes                          ;
  busDucks                                       ;
  busDuckScale                          ;
  tracks                               ;
  currentBgm                  ;
  tick        ;
  nextTrackId        ;
  graphReady         ;

  constructor(options                        = {}) {
    this.context = options.context ?? null;
    this.masterGain = null;
    this.busGains = { bgm: null, se: null, voice: null, ui: null };
    this.masterVolume = clamp(options.masterVolume ?? 1, 0, 1);
    this.busVolumes = {
      bgm: clamp(options.bgmVolume ?? 1, 0, 1),
      se: clamp(options.seVolume ?? 1, 0, 1),
      voice: clamp(options.voiceVolume ?? options.seVolume ?? 1, 0, 1),
      ui: clamp(options.uiVolume ?? 1, 0, 1),
    };
    this.busDucks = { bgm: null, se: null, voice: null, ui: null };
    this.busDuckScale = { bgm: 1, se: 1, voice: 1, ui: 1 };
    this.tracks = new Map();
    this.currentBgm = null;
    this.tick = 0;
    this.nextTrackId = 1;
    this.graphReady = false;
  }

  ensureContext()      {
    if (!this.context) {
      const contextClass = (globalThis       ).AudioContext ?? (globalThis       ).webkitAudioContext;
      if (!contextClass) {
        throw new Error('Web Audio AudioContext is not available in this environment');
      }
      this.context = new contextClass();
    }
    this.ensureGraph();
    return this.context;
  }

  ensureGraph()       {
    if (this.graphReady) {
      return;
    }
    if (!this.context) {
      return;
    }
    this.masterGain = this.context.createGain();
    this.masterGain.gain.value = this.masterVolume;
    this.masterGain.connect(this.context.destination);
    for (const bus of ['bgm', 'se', 'voice', 'ui']         ) {
      const gain = this.context.createGain();
      gain.gain.value = this.busVolumes[bus];
      gain.connect(this.masterGain);
      this.busGains[bus] = gain;
    }
    this.graphReady = true;
  }

  async resume()               {
    const context = this.ensureContext();
    if (context.state === 'suspended' && typeof context.resume === 'function') {
      await context.resume();
    }
    return context;
  }

  setMasterVolume(volume        )       {
    this.masterVolume = clamp(volume, 0, 1);
    if (this.masterGain?.gain) {
      this.masterGain.gain.value = this.masterVolume;
    }
  }

  setBusVolume(bus          , volume        )       {
    this.busVolumes[bus] = clamp(volume, 0, 1);
    this.refreshBusGain(bus);
  }

  applyOptionVolumes(bgmVolume        , seVolume        )       {
    this.setBusVolume('bgm', volumeLevelToGain(bgmVolume));
    this.setBusVolume('se', volumeLevelToGain(seVolume));
    this.setBusVolume('voice', volumeLevelToGain(seVolume));
  }

          refreshBusGain(bus          )       {
    const gain = this.busGains[bus];
    if (gain?.gain) {
      gain.gain.value = this.busVolumes[bus] * this.busDuckScale[bus];
    }
  }

  async decodeAudioData(input           )               {
    const context = this.ensureContext();
    if (typeof context.decodeAudioData !== 'function') {
      throw new Error('AudioContext.decodeAudioData is not available');
    }
    const bytes = toUint8Array(input);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    return context.decodeAudioData(buffer);
  }

          startTrack(
    bus          ,
    buffer     ,
    options                       = {},
    id         ,
  )                {
    const context = this.ensureContext();
    const source = context.createBufferSource();
    const gainNode = context.createGain();
    const playbackId = id ?? `${bus}-${this.nextTrackId++}`;
    const baseVolume = clamp(options.volume ?? 1, 0, 1);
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
    if (gainNode.gain) {
      gainNode.gain.value = baseVolume;
    }
    source.connect(gainNode);
    gainNode.connect(this.busGains[bus]);
    const when = (context.currentTime ?? 0) + Math.max(0, options.delay ?? 0);
    const playback = new AudioPlayback(
      playbackId,
      context,
      source,
      gainNode,
      when,
      offset,
      duration,
      loop,
      loopStart,
      loopEnd,
    );
    const meta            = {
      id: playbackId,
      bus,
      playback,
      source,
      gainNode,
      baseVolume,
      loop,
      fade: null,
    };
    playback.onEnded = () => {
      this.tracks.delete(playback);
      if (this.currentBgm === meta) {
        this.currentBgm = null;
      }
      try {
        source.disconnect?.();
        gainNode.disconnect?.();
      } catch {
        // Nodes may already be disconnected by the browser.
      }
    };
    this.tracks.set(playback, meta);
    source.start(when, offset);
    return playback;
  }

  beginFade(playback               , options                   = {})                        {
    const meta = this.tracks.get(playback);
    if (!meta) return null;
    const duration = ticksValue(options.durationTicks ?? 0);
    const from = clamp(options.from ?? fadeFactor(meta, this.tick), 0, 1);
    const to = clamp(options.to ?? 0, 0, 1);
    const fade                 = {
      startTick: this.tick,
      endTick: this.tick + duration,
      from,
      to,
      stopAtEnd: options.stopAtEnd === true,
      active: duration > 0,
    };
    meta.fade = fade;
    if (duration === 0) {
      fade.active = false;
      if (meta.gainNode?.gain) {
        meta.gainNode.gain.value = meta.baseVolume * to;
      }
      if (fade.stopAtEnd) {
        playback.stop();
        this.tracks.delete(playback);
        if (this.currentBgm === meta) this.currentBgm = null;
      }
    }
    return fade;
  }

  playBgm(buffer     , options                                                             = {})                {
    if (this.currentBgm) {
      this.stopBgm(options.fadeTicks ?? 0);
    }
    const playback = this.startTrack('bgm', buffer, options, options.id);
    const meta = this.tracks.get(playback) ;
    this.currentBgm = meta;
    if (options.fadeTicks && options.fadeTicks > 0) {
      this.beginFade(playback, { durationTicks: options.fadeTicks, from: 0, to: 1, stopAtEnd: false });
      if (meta.gainNode?.gain) meta.gainNode.gain.value = 0;
    }
    return playback;
  }

  crossfadeBgm(
    buffer     ,
    options                                                                 = {},
  )                {
    const duration = ticksValue(options.durationTicks ?? 30);
    if (this.currentBgm) {
      this.beginFade(this.currentBgm.playback, { durationTicks: duration, to: 0, stopAtEnd: true });
    }
    const playback = this.startTrack('bgm', buffer, options, options.id);
    const meta = this.tracks.get(playback) ;
    this.currentBgm = meta;
    if (duration > 0) {
      this.beginFade(playback, { durationTicks: duration, from: 0, to: 1, stopAtEnd: false });
      if (meta.gainNode?.gain) meta.gainNode.gain.value = 0;
    }
    return playback;
  }

  playSe(buffer     , options                                         = {})                {
    return this.startTrack('se', buffer, options, options.id);
  }

  playVoice(buffer     , options                                         = {})                {
    return this.startTrack('voice', buffer, options, options.id);
  }

  playUi(buffer     , options                                         = {})                {
    return this.startTrack('ui', buffer, options, options.id);
  }

  playBufferOnBus(
    bus          ,
    buffer     ,
    options                                         = {},
  )                {
    return this.startTrack(bus, buffer, options, options.id);
  }

  stopBgm(fadeTicks = 0)       {
    if (!this.currentBgm) return;
    const meta = this.currentBgm;
    if (fadeTicks <= 0) {
      meta.playback.stop();
      this.tracks.delete(meta.playback);
      this.currentBgm = null;
      return;
    }
    this.beginFade(meta.playback, { durationTicks: fadeTicks, to: 0, stopAtEnd: true });
  }

  stopBus(bus          , fadeTicks = 0)       {
    const duration = ticksValue(fadeTicks);
    for (const [playback, meta] of Array.from(this.tracks.entries())) {
      if (meta.bus !== bus) continue;
      if (duration <= 0) {
        playback.stop();
        this.tracks.delete(playback);
        if (this.currentBgm === meta) this.currentBgm = null;
      } else {
        this.beginFade(playback, { durationTicks: duration, to: 0, stopAtEnd: true });
      }
    }
  }

  duckBus(bus          , scale        , ticks = 0)       {
    const target = clamp(scale, 0, 1);
    const duration = ticksValue(ticks);
    if (duration === 0) {
      this.busDucks[bus] = null;
      this.busDuckScale[bus] = target;
      this.refreshBusGain(bus);
      return;
    }
    this.busDucks[bus] = {
      startTick: this.tick,
      endTick: this.tick + duration,
      from: this.busDuckScale[bus],
      to: target,
    };
  }

  releaseDuck(bus          , ticks = 0)       {
    this.duckBus(bus, 1, ticks);
  }

  update(ticks = 1)                {
    const advance = ticksValue(ticks);
    this.tick += advance;
    for (const bus of ['bgm', 'se', 'voice', 'ui']         ) {
      const duck = this.busDucks[bus];
      if (!duck) continue;
      if (duck.endTick <= duck.startTick) {
        this.busDuckScale[bus] = duck.to;
        this.busDucks[bus] = null;
      } else {
        const progress = clamp((this.tick - duck.startTick) / (duck.endTick - duck.startTick), 0, 1);
        this.busDuckScale[bus] = duck.from + (duck.to - duck.from) * progress;
        if (progress >= 1) this.busDucks[bus] = null;
      }
      this.refreshBusGain(bus);
    }
    for (const [playback, meta] of Array.from(this.tracks.entries())) {
      const fade = meta.fade;
      if (!fade) continue;
      if (!fade.active) {
        if (meta.gainNode?.gain) meta.gainNode.gain.value = meta.baseVolume * fade.to;
        continue;
      }
      const factor = fadeFactor(meta, this.tick);
      if (meta.gainNode?.gain) {
        meta.gainNode.gain.value = meta.baseVolume * factor;
      }
      if (this.tick >= fade.endTick) {
        fade.active = false;
        if (meta.gainNode?.gain) meta.gainNode.gain.value = meta.baseVolume * fade.to;
        if (fade.stopAtEnd) {
          playback.stop();
          this.tracks.delete(playback);
          if (this.currentBgm === meta) this.currentBgm = null;
        }
      }
    }
    return this.snapshot();
  }

  stopAll()       {
    for (const meta of Array.from(this.tracks.values())) {
      meta.playback.stop();
    }
    this.tracks.clear();
    this.currentBgm = null;
  }

  snapshot()                {
    const tracks                       = [];
    for (const meta of this.tracks.values()) {
      tracks.push({
        id: meta.id,
        bus: meta.bus,
        loop: meta.loop,
        volume: meta.baseVolume * fadeFactor(meta, this.tick),
        fade: meta.fade ? { ...meta.fade } : null,
      });
    }
    return {
      tick: this.tick,
      contextState: typeof this.context?.state === 'string' ? this.context.state : null,
      masterVolume: this.masterVolume,
      busVolumes: { ...this.busVolumes },
      busDucking: { ...this.busDuckScale },
      bgmId: this.currentBgm?.id ?? null,
      tracks,
    };
  }

  close()       {
    this.stopAll();
    if (typeof this.context?.close === 'function') {
      this.context.close();
    }
  }
}
