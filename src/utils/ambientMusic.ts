/**
 * Contextual Procedural Audio Engine for HTXLNT 52.8 m³/ngày 3D BIM Showcase
 * 100% pure Web Audio API synthesis (zero external URLs, zero audio glitches).
 *
 * Three environmental / water-treatment engineering soundscapes:
 *   1. 'ecotech'    — Công nghệ Xanh · Thủy lực (Default):
 *                     Bright, clean eco-engineering underscore in C Lydian / Gmaj9:
 *                     crystalline marimba/kalimba plucks + airy glass pads +
 *                     ultra-subtle purified-water circulation bed.
 *   2. 'hydraulics' — Sục khí & Dòng chảy thực tế:
 *                     Soothing plant hydraulics: stereo weir overflow water (T05/T07B) +
 *                     gentle MBBR fine-bubble aeration diffuser resonance (T02/T04) +
 *                     natural sparkling water droplets + sparse harmonic chimes.
 *   3. 'studio'     — Trình diễn Kỹ thuật BIM:
 *                     Calm, modern corporate/architectural presentation score in Dmaj9 / Bm9:
 *                     warm electric-piano (Rhodes-like) voicings + soft deep pulse +
 *                     minimalist precision arpeggio (zero water noise, ideal for meetings).
 */

export type AmbientMusicMode = 'ecotech' | 'hydraulics' | 'studio';

export interface AmbientMusicModeMeta {
  id: AmbientMusicMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const AMBIENT_MUSIC_MODES: AmbientMusicModeMeta[] = [
  {
    id: 'ecotech',
    label: 'Công nghệ Xanh · Thủy lực',
    shortLabel: 'Công nghệ Xanh',
    description: 'Âm thanh môi trường nước sạch: marimba trong trẻo, pad ấm & dòng nước nhẹ',
  },
  {
    id: 'hydraulics',
    label: 'Sục khí & Dòng chảy bể',
    shortLabel: 'Sục khí & Dòng chảy',
    description: 'Tiếng nước tràn máng răng cưa, bọt khí mịn MBBR & giọt nước thư giãn',
  },
  {
    id: 'studio',
    label: 'Trình diễn Kỹ thuật BIM',
    shortLabel: 'Trình diễn BIM',
    description: 'Nhạc nền trình chiếu kiến trúc hiện đại (Rhodes ấm & nhịp nhẹ, không tiếng nước)',
  },
];

// ---- Harmonic Palettes ----

// Mode 1 ('ecotech'): C Lydian / Gmaj9 — evokes clean water, sustainability, high-tech clarity
const ECOTECH_CHORDS: number[][] = [
  [130.81, 196.0, 246.94, 293.66, 369.99], // Cmaj9#11 (C3 G3 B3 D4 F#4)
  [146.83, 220.0, 293.66, 369.99, 440.0], // D6/9 (D3 A3 D4 F#4 A4)
  [164.81, 246.94, 293.66, 392.0, 493.88], // Em9 (E3 B3 D4 G4 B4)
  [196.0, 246.94, 293.66, 369.99, 440.0], // Gmaj9 (G3 B3 D4 F#4 A4)
];
const ECOTECH_PLUCK_SCALE = [
  293.66, // D4
  329.63, // E4
  369.99, // F#4
  392.0, // G4
  440.0, // A4
  493.88, // B4
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  783.99, // G5
];

// Mode 3 ('studio'): Dmaj9 / Bm9 / Gmaj7 / A6 — calm architectural showcase
const STUDIO_CHORDS: number[][] = [
  [146.83, 220.0, 277.18, 329.63, 369.99], // Dmaj9 (D3 A3 C#4 E4 F#4)
  [123.47, 185.0, 220.0, 277.18, 293.66], // Bm9 (B2 F#3 A3 C#4 D4)
  [196.0, 246.94, 293.66, 369.99, 440.0], // Gmaj9 (G3 B3 D4 F#4 A4)
  [110.0, 164.81, 220.0, 277.18, 329.63], // Aadd9 (A2 E3 A3 C#4 E4)
];
const STUDIO_ARP_NOTES = [
  293.66, // D4
  329.63, // E4
  369.99, // F#4
  440.0, // A4
  493.88, // B4
  554.37, // C#5
  587.33, // D5
  659.25, // E5
];

// Mode 2 ('hydraulics'): Sparse pentatonic water chimes
const HYDRAULIC_CHIME_NOTES = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

/**
 * Seamless stereo pink-noise buffer (6s) with circular crossfade — zero loop click.
 */
function createSeamlessPinkNoiseBuffer(ctx: AudioContext, durationSec = 6): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  const fadeSamples = Math.floor(ctx.sampleRate * 0.5);

  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(length + fadeSamples);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < raw.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.042;
      b6 = white * 0.115926;
    }

    const out = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      if (i < fadeSamples) {
        const t = i / fadeSamples;
        const fadeIn = Math.sin(t * Math.PI * 0.5);
        const fadeOut = Math.cos(t * Math.PI * 0.5);
        out[i] = raw[i] * fadeIn + raw[length + i] * fadeOut;
      } else {
        out[i] = raw[i];
      }
    }
  }
  return buffer;
}

/**
 * Clean silky algorithmic reverb impulse response (2.6s) with gentle high-frequency damping.
 */
function createCleanReverbIR(ctx: AudioContext, durationSec = 2.6, decay = 2.7): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const ir = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      const attack = Math.min(1, i / (ctx.sampleRate * 0.018));
      const white = Math.random() * 2 - 1;
      lp = lp * 0.68 + white * 0.32;
      data[i] = lp * env * attack * 0.4;
    }
  }
  return ir;
}

export class AmbientMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private wetSend: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;

  // Water & aeration continuous bed
  private waterBedGain: GainNode | null = null;
  private aerationBedGain: GainNode | null = null;
  private waterNodes: AudioNode[] = [];
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private isPlaying = false;
  private volume = 0.45;
  private mode: AmbientMusicMode = 'ecotech';

  // Timers & state
  private chordTimer: number | null = null;
  private motifTimer: number | null = null;
  private dropletTimer: number | null = null;
  private chordIdx = 0;
  private motifStep = 0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const dcFilter = ctx.createBiquadFilter();
      dcFilter.type = 'highpass';
      dcFilter.frequency.value = 32;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -11;
      limiter.knee.value = 18;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.01;
      limiter.release.value = 0.24;

      const master = ctx.createGain();
      master.gain.value = 0.0001;

      const dryBus = ctx.createGain();
      dryBus.gain.value = 0.8;

      const wetSend = ctx.createGain();
      wetSend.gain.value = 0.42;

      const reverb = ctx.createConvolver();
      reverb.buffer = createCleanReverbIR(ctx, 2.6, 2.7);

      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 3200;

      dryBus.connect(master);
      wetSend.connect(reverb);
      reverb.connect(reverbFilter);
      reverbFilter.connect(master);

      master.connect(dcFilter);
      dcFilter.connect(limiter);
      limiter.connect(ctx.destination);

      this.masterGain = master;
      this.dryBus = dryBus;
      this.wetSend = wetSend;
      this.reverbNode = reverb;
      this.pinkNoiseBuffer = createSeamlessPinkNoiseBuffer(ctx, 6);
    }
    return this.ctx;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getMode(): AmbientMusicMode {
    return this.mode;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && this.isPlaying) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(Math.max(0.0001, this.volume * 0.72), now, 0.08);
    }
  }

  public setMode(nextMode: AmbientMusicMode): void {
    if (this.mode === nextMode) return;
    this.mode = nextMode;
    if (this.isPlaying) {
      this.clearTimers();
      this.updateHydraulicBeds();
      this.startSchedulers();
    }
  }

  public async start(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (this.isPlaying) return;
    this.isPlaying = true;

    const now = ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, this.volume * 0.72), now + 1.0);
    }

    this.ensureHydraulicBeds();
    this.updateHydraulicBeds();
    this.startSchedulers();
  }

  public stop(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    this.clearTimers();

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.2);
    }
    window.setTimeout(() => {
      if (!this.isPlaying) {
        this.teardownHydraulicBeds();
      }
    }, 950);
  }

  public dispose(): void {
    this.isPlaying = false;
    this.clearTimers();
    this.teardownHydraulicBeds();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.dryBus = null;
    this.wetSend = null;
    this.reverbNode = null;
    this.pinkNoiseBuffer = null;
  }

  private clearTimers(): void {
    if (this.chordTimer !== null) {
      window.clearTimeout(this.chordTimer);
      this.chordTimer = null;
    }
    if (this.motifTimer !== null) {
      window.clearTimeout(this.motifTimer);
      this.motifTimer = null;
    }
    if (this.dropletTimer !== null) {
      window.clearTimeout(this.dropletTimer);
      this.dropletTimer = null;
    }
  }

  // ---- Hydraulic Flow + MBBR Fine-Bubble Aeration Continuous Bed ----

  private ensureHydraulicBeds(): void {
    if (!this.ctx || !this.dryBus || !this.wetSend || !this.pinkNoiseBuffer) return;
    if (this.waterNodes.length > 0) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Layer A: Clean-water weir & channel circulation (gentle bandpass stereo stream)
    const waterGain = ctx.createGain();
    waterGain.gain.setValueAtTime(0.0001, now);
    waterGain.connect(this.dryBus);
    waterGain.connect(this.wetSend);
    this.waterBedGain = waterGain;

    const makeStream = (baseFreq: number, q: number, lfoRate: number, lfoDepth: number, panVal: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer!;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(baseFreq, now);
      bp.Q.setValueAtTime(q, now);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1350, now);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(lfoRate, now);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(lfoDepth, now);
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.5, now);

      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      src.connect(bp);
      bp.connect(lp);
      lp.connect(g);
      if (pan) {
        pan.pan.setValueAtTime(panVal, now);
        g.connect(pan);
        pan.connect(waterGain);
        this.waterNodes.push(pan);
      } else {
        g.connect(waterGain);
      }

      src.start(now);
      lfo.start(now);
      this.waterNodes.push(src, bp, lp, lfo, lfoGain, g);
    };

    makeStream(420, 0.85, 0.11, 130, -0.35);
    makeStream(760, 1.15, 0.17, 175, 0.35);

    // Layer B: Soft MBBR fine-bubble aeration diffuser resonance (warm low-mid gentle bubbling)
    const aerGain = ctx.createGain();
    aerGain.gain.setValueAtTime(0.0001, now);
    aerGain.connect(this.dryBus);
    aerGain.connect(this.wetSend);
    this.aerationBedGain = aerGain;

    const aerSrc = ctx.createBufferSource();
    aerSrc.buffer = this.pinkNoiseBuffer!;
    aerSrc.loop = true;

    const aerBp = ctx.createBiquadFilter();
    aerBp.type = 'bandpass';
    aerBp.frequency.setValueAtTime(210, now);
    aerBp.Q.setValueAtTime(1.6, now);

    // Subtle organic breathing modulation (like steady air blower through diffuser grid)
    const aerLfo = ctx.createOscillator();
    aerLfo.type = 'sine';
    aerLfo.frequency.setValueAtTime(0.32, now);
    const aerLfoGain = ctx.createGain();
    aerLfoGain.gain.setValueAtTime(42, now);
    aerLfo.connect(aerLfoGain);
    aerLfoGain.connect(aerBp.frequency);

    const aerLp = ctx.createBiquadFilter();
    aerLp.type = 'lowpass';
    aerLp.frequency.setValueAtTime(520, now);

    aerSrc.connect(aerBp);
    aerBp.connect(aerLp);
    aerLp.connect(aerGain);

    aerSrc.start(now);
    aerLfo.start(now);
    this.waterNodes.push(waterGain, aerGain, aerSrc, aerBp, aerLfo, aerLfoGain, aerLp);
  }

  private updateHydraulicBeds(): void {
    if (!this.ctx || !this.waterBedGain || !this.aerationBedGain) return;
    const now = this.ctx.currentTime;

    let waterTarget = 0.0001;
    let aerTarget = 0.0001;

    if (this.mode === 'ecotech') {
      // Very subtle purified-water sheen supporting the eco-tech music
      waterTarget = 0.085;
      aerTarget = 0.035;
    } else if (this.mode === 'hydraulics') {
      // Front-and-center soothing plant hydraulics (weir flow + fine-bubble diffusers)
      waterTarget = 0.34;
      aerTarget = 0.22;
    } else {
      // 'studio': Clean silent studio floor for BIM presentations
      waterTarget = 0.0001;
      aerTarget = 0.0001;
    }

    this.waterBedGain.gain.cancelScheduledValues(now);
    this.waterBedGain.gain.setTargetAtTime(waterTarget, now, 0.65);

    this.aerationBedGain.gain.cancelScheduledValues(now);
    this.aerationBedGain.gain.setTargetAtTime(aerTarget, now, 0.65);
  }

  private teardownHydraulicBeds(): void {
    for (const node of this.waterNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // already stopped
      }
    }
    this.waterNodes = [];
    this.waterBedGain = null;
    this.aerationBedGain = null;
  }

  // ---- Mode Schedulers ----

  private startSchedulers(): void {
    if (!this.isPlaying) return;

    if (this.mode === 'ecotech') {
      this.scheduleEcoTechChord();
      this.scheduleEcoTechMarimba();
      this.scheduleSparklingDroplet(3600, 7200, 0.028);
    } else if (this.mode === 'hydraulics') {
      this.scheduleSparklingDroplet(650, 2200, 0.055);
      this.scheduleHydraulicChime();
    } else {
      this.scheduleStudioChord();
      this.scheduleStudioArpeggio();
    }
  }

  // ---- Mode 1: Eco-Tech Clean Water ('ecotech') ----

  private scheduleEcoTechChord(): void {
    if (!this.isPlaying || this.mode !== 'ecotech') return;
    const chord = ECOTECH_CHORDS[this.chordIdx % ECOTECH_CHORDS.length];
    this.chordIdx = (this.chordIdx + 1) % ECOTECH_CHORDS.length;

    const chordDur = 7.4;
    this.playAiryGlassPad(chord, chordDur);

    this.chordTimer = window.setTimeout(() => this.scheduleEcoTechChord(), (chordDur - 0.7) * 1000);
  }

  private scheduleEcoTechMarimba(): void {
    if (!this.isPlaying || this.mode !== 'ecotech') return;
    const pattern = [0, 2, 4, 6, 4, 3, 5, 7, 5, 2, 4, 8];
    const idx = pattern[this.motifStep % pattern.length];
    this.motifStep++;

    // Occasional gentle rest for breathing space
    if (Math.random() > 0.16) {
      const freq = ECOTECH_PLUCK_SCALE[idx];
      const pan = Math.sin(this.motifStep * 0.7) * 0.34;
      this.playCrystalMarimba(freq, 0.068 + Math.random() * 0.018, pan);

      // Soft fifth/octave harmonic echo occasionally
      if (this.motifStep % 4 === 0) {
        window.setTimeout(() => {
          if (!this.isPlaying || this.mode !== 'ecotech') return;
          const upper = ECOTECH_PLUCK_SCALE[Math.min(ECOTECH_PLUCK_SCALE.length - 1, idx + 2)];
          this.playCrystalMarimba(upper, 0.036, -pan * 0.8);
        }, 280);
      }
    }

    const nextMs = 560 + Math.random() * 340;
    this.motifTimer = window.setTimeout(() => this.scheduleEcoTechMarimba(), nextMs);
  }

  // ---- Mode 2: Plant Hydraulics ('hydraulics') ----

  private scheduleHydraulicChime(): void {
    if (!this.isPlaying || this.mode !== 'hydraulics') return;
    const freq = HYDRAULIC_CHIME_NOTES[Math.floor(Math.random() * HYDRAULIC_CHIME_NOTES.length)];
    const pan = (Math.random() - 0.5) * 0.55;
    this.playCrystalMarimba(freq, 0.032, pan, 2.4);

    // Soft underwater fine-bubble pop cluster
    this.playBubbleCluster();

    const nextMs = 3400 + Math.random() * 4200;
    this.motifTimer = window.setTimeout(() => this.scheduleHydraulicChime(), nextMs);
  }

  private scheduleSparklingDroplet(minMs: number, maxMs: number, amp: number): void {
    if (!this.isPlaying || (this.mode !== 'hydraulics' && this.mode !== 'ecotech')) return;

    this.playWaterDroplet(amp);
    if (this.mode === 'hydraulics' && Math.random() < 0.32) {
      window.setTimeout(() => {
        if (this.isPlaying && this.mode === 'hydraulics') {
          this.playWaterDroplet(amp * 0.75);
        }
      }, 110 + Math.random() * 140);
    }

    const nextMs = minMs + Math.random() * (maxMs - minMs);
    this.dropletTimer = window.setTimeout(
      () => this.scheduleSparklingDroplet(minMs, maxMs, amp),
      nextMs
    );
  }

  // ---- Mode 3: Architectural BIM Presentation ('studio') ----

  private scheduleStudioChord(): void {
    if (!this.isPlaying || this.mode !== 'studio') return;
    const chord = STUDIO_CHORDS[this.chordIdx % STUDIO_CHORDS.length];
    this.chordIdx = (this.chordIdx + 1) % STUDIO_CHORDS.length;

    const chordDur = 6.2;
    this.playWarmRhodesChord(chord, chordDur);

    this.chordTimer = window.setTimeout(() => this.scheduleStudioChord(), (chordDur - 0.35) * 1000);
  }

  private scheduleStudioArpeggio(): void {
    if (!this.isPlaying || this.mode !== 'studio') return;
    const steps = [0, 2, 3, 5, 4, 2, 6, 3];
    const idx = steps[this.motifStep % steps.length];
    this.motifStep++;

    if (Math.random() > 0.2) {
      const freq = STUDIO_ARP_NOTES[idx];
      const pan = ((this.motifStep % 5) - 2) * 0.14;
      this.playRhodesNote(freq, 0.052, 2.2, pan);
    }

    const nextMs = 680 + Math.random() * 240;
    this.motifTimer = window.setTimeout(() => this.scheduleStudioArpeggio(), nextMs);
  }

  // ---- Synthesized Instrument Voices ----

  /**
   * Airy eco-tech glass pad: soft sine + gentle triangle shimmer through warm lowpass.
   */
  private playAiryGlassPad(freqs: number[], durationSec: number): void {
    if (!this.ctx || !this.dryBus || !this.wetSend) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const padBus = ctx.createGain();
    padBus.gain.setValueAtTime(0.0001, now);
    padBus.gain.linearRampToValueAtTime(0.075, now + 2.0);
    padBus.gain.setValueAtTime(0.075, now + durationSec - 2.3);
    padBus.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(980, now);
    lp.frequency.linearRampToValueAtTime(1450, now + durationSec * 0.5);
    lp.frequency.linearRampToValueAtTime(860, now + durationSec);

    padBus.connect(lp);
    lp.connect(this.dryBus);
    lp.connect(this.wetSend);

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.detune.setValueAtTime((idx - 2) * 3.5, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.34 : 0.17, now);

      osc.connect(g);
      g.connect(padBus);
      osc.start(now);
      osc.stop(now + durationSec + 0.15);
    });
  }

  /**
   * Clean crystalline marimba/kalimba voice: pure fundamental + quick decaying 4th overtone.
   */
  private playCrystalMarimba(freq: number, peakGain: number, panVal = 0, releaseSec = 1.65): void {
    if (!this.ctx || !this.dryBus || !this.wetSend) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + 0.012);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.28, now + 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, now + releaseSec);

    // Fundamental sine
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    // Classic marimba 4x overtone (2 octaves up), fast decay for crisp woody/crystal attack
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 4, now);
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.14, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2800, now);

    osc1.connect(lp);
    osc2.connect(overtoneGain);
    overtoneGain.connect(lp);
    lp.connect(env);

    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.setValueAtTime(panVal, now);
      env.connect(pan);
      pan.connect(this.dryBus);
      pan.connect(this.wetSend);
    } else {
      env.connect(this.dryBus);
      env.connect(this.wetSend);
    }

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + releaseSec + 0.1);
    osc2.stop(now + 0.14);
  }

  /**
   * Warm Rhodes-like electric piano chord for BIM presentation mode.
   */
  private playWarmRhodesChord(freqs: number[], durationSec: number): void {
    freqs.forEach((f, idx) => {
      const delayMs = idx * 45;
      window.setTimeout(() => {
        if (!this.isPlaying || this.mode !== 'studio') return;
        const pan = (idx - (freqs.length - 1) / 2) * 0.16;
        this.playRhodesNote(f, idx === 0 ? 0.072 : 0.044, durationSec * 0.92, pan);
      }, delayMs);
    });
  }

  private playRhodesNote(freq: number, peakGain: number, durationSec: number, panVal = 0): void {
    if (!this.ctx || !this.dryBus || !this.wetSend) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + 0.025);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.45, now + 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    const fundamental = ctx.createOscillator();
    fundamental.type = 'sine';
    fundamental.frequency.setValueAtTime(freq, now);

    // Subtle bell tine harmonic (3x partial)
    const tine = ctx.createOscillator();
    tine.type = 'sine';
    tine.frequency.setValueAtTime(freq * 3, now);
    const tineGain = ctx.createGain();
    tineGain.gain.setValueAtTime(0.11, now);
    tineGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    // Gentle tremolo LFO
    const trem = ctx.createOscillator();
    trem.type = 'sine';
    trem.frequency.setValueAtTime(3.4, now);
    const tremDepth = ctx.createGain();
    tremDepth.gain.setValueAtTime(peakGain * 0.08, now);
    trem.connect(tremDepth);
    tremDepth.connect(env.gain);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1900, now);

    fundamental.connect(lp);
    tine.connect(tineGain);
    tineGain.connect(lp);
    lp.connect(env);

    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.setValueAtTime(panVal, now);
      env.connect(pan);
      pan.connect(this.dryBus);
      pan.connect(this.wetSend);
    } else {
      env.connect(this.dryBus);
      env.connect(this.wetSend);
    }

    fundamental.start(now);
    tine.start(now);
    trem.start(now);
    fundamental.stop(now + durationSec + 0.12);
    tine.stop(now + 0.35);
    trem.stop(now + durationSec + 0.12);
  }

  /**
   * Natural acoustic water droplet (Minnaert upward resonant pitch sweep).
   */
  private playWaterDroplet(baseAmp: number): void {
    if (!this.ctx || !this.dryBus || !this.wetSend) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const startFreq = 780 + Math.random() * 980;
    const endFreq = startFreq * (1.42 + Math.random() * 0.35);
    const dur = 0.065 + Math.random() * 0.055;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

    const gain = ctx.createGain();
    const peak = baseAmp * (0.7 + Math.random() * 0.55);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.025);

    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    osc.connect(gain);
    if (pan) {
      pan.pan.setValueAtTime((Math.random() - 0.5) * 0.85, now);
      gain.connect(pan);
      pan.connect(this.dryBus);
      pan.connect(this.wetSend);
    } else {
      gain.connect(this.dryBus);
      gain.connect(this.wetSend);
    }

    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  /**
   * Soft underwater MBBR fine-bubble pop cluster (low-frequency upward chirps).
   */
  private playBubbleCluster(): void {
    if (!this.ctx || !this.dryBus || !this.wetSend) return;
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      window.setTimeout(() => {
        if (!this.isPlaying || this.mode !== 'hydraulics' || !this.ctx || !this.dryBus || !this.wetSend) {
          return;
        }
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const startF = 240 + Math.random() * 220;
        const dur = 0.045 + Math.random() * 0.035;

        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(startF, now);
        osc.frequency.exponentialRampToValueAtTime(startF * 1.8, now + dur);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.026, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.015);

        osc.connect(g);
        g.connect(this.dryBus);
        g.connect(this.wetSend);
        osc.start(now);
        osc.stop(now + dur + 0.04);
      }, i * (95 + Math.random() * 110));
    }
  }
}
