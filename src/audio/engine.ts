/* ═══════════════════════════════════════════════════════
   AUDIO ENGINE — Dual-mode audio system:
   A) File playback (mp3/wav/flac) with FFT analysis
   B) Generated audio (oscillators + sequencer)
   
   Both modes expose identical SyncData for visuals.
   ═══════════════════════════════════════════════════════ */

import type { FFTData, SyncData } from '../core/types';

export class AudioEngine {
  private ctx!: AudioContext;
  private analyser!: AnalyserNode;
  private source: AudioBufferSourceNode | null = null;
  private buffer: AudioBuffer | null = null;
  private masterGain!: GainNode;
  private startTime = 0;
  private duration = 0;
  private fftSize = 2048;
  private freqData!: Uint8Array<ArrayBuffer>;
  private timeData!: Uint8Array<ArrayBuffer>;
  private prevBassEnergy = 0;
  private kickDecay = 0;
  private _paused = false;
  private _pauseTime = 0;
  private _loop = true;
  private _bpm: number;

  private audioSrc: string;

  constructor(src: string, bpm: number) {
    this.audioSrc = src;
    this._bpm = bpm;
  }

  get bpm(): number { return this._bpm; }
  set bpm(v: number) { this._bpm = v; }
  get paused(): boolean { return this._paused; }
  get loaded(): boolean { return this.buffer !== null; }
  get totalDuration(): number { return this.duration; }
  get currentTime(): number {
    if (!this.ctx) return 0;
    return this._paused ? this._pauseTime : this.ctx.currentTime - this.startTime;
  }

  set loop(v: boolean) { this._loop = v; }
  get loop(): boolean { return this._loop; }

  async start(): Promise<void> {
    this.ctx = new AudioContext();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = this.fftSize;
    this.analyser.smoothingTimeConstant = 0.6;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    this.timeData = new Uint8Array(this.analyser.fftSize);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 1.0;

    this.analyser.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    await this.loadAudio(this.audioSrc);
    this.play(0);
  }

  private async loadAudio(url: string): Promise<void> {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`Audio not found: ${url} — silent mode`);
      this.duration = 240 * (60 / this._bpm);
      return;
    }
    const arrayBuffer = await response.arrayBuffer();
    this.buffer = await this.ctx.decodeAudioData(arrayBuffer);
    this.duration = this.buffer.duration;
  }

  private play(offset: number): void {
    if (this.source) {
      this.source.onended = null;
      this.source.stop();
    }
    if (!this.buffer) {
      this.startTime = this.ctx.currentTime - offset;
      return;
    }
    this.source = this.ctx.createBufferSource();
    this.source.buffer = this.buffer;
    this.source.loop = this._loop;
    this.source.connect(this.analyser);
    this.source.start(0, offset);
    this.startTime = this.ctx.currentTime - offset;
    this._paused = false;
  }

  pause(): void {
    if (this._paused || !this.source) return;
    this._pauseTime = this.ctx.currentTime - this.startTime;
    this.source.onended = null;
    this.source.stop();
    this.source = null;
    this._paused = true;
  }

  resume(): void {
    if (!this._paused) return;
    this.play(this._pauseTime);
  }

  togglePause(): void {
    if (this._paused) this.resume();
    else this.pause();
  }

  seek(timeSec: number): void {
    const wasPaused = this._paused;
    if (this.source) {
      this.source.onended = null;
      this.source.stop();
      this.source = null;
    }
    if (wasPaused) {
      this._pauseTime = timeSec;
    } else {
      this.play(timeSec);
    }
  }

  seekBeat(beat: number): void {
    this.seek(beat * 60 / this._bpm);
  }

  setVolume(v: number): void {
    if (this.masterGain) {
      this.masterGain.gain.value = Math.max(0, Math.min(1, v));
    }
  }

  // ── FFT Analysis ────────────────────────────────────

  private analyse(): FFTData {
    this.analyser.getByteFrequencyData(this.freqData);
    this.analyser.getByteTimeDomainData(this.timeData);

    const binCount = this.analyser.frequencyBinCount;
    const sampleRate = this.ctx.sampleRate;
    const binHz = sampleRate / this.fftSize;

    const bassEnd = Math.min(Math.floor(150 / binHz), binCount);
    const midEnd = Math.min(Math.floor(2000 / binHz), binCount);
    const highEnd = Math.min(Math.floor(16000 / binHz), binCount);

    let bassSum = 0, midSum = 0, highSum = 0;
    for (let i = 0; i < bassEnd; i++) bassSum += this.freqData[i];
    for (let i = bassEnd; i < midEnd; i++) midSum += this.freqData[i];
    for (let i = midEnd; i < highEnd; i++) highSum += this.freqData[i];

    const bassRaw = bassEnd > 0 ? (bassSum / bassEnd) / 255 : 0;
    const bass = Math.min(1, bassRaw * 1.5);
    const mid = (midEnd - bassEnd) > 0 ? (midSum / (midEnd - bassEnd)) / 255 : 0;
    const high = (highEnd - midEnd) > 0 ? (highSum / (highEnd - midEnd)) / 255 : 0;

    let rmsSum = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = (this.timeData[i] - 128) / 128;
      rmsSum += v * v;
    }
    const volume = Math.sqrt(rmsSum / this.timeData.length);

    const bassEnergy = bass;
    const bassIncrease = bassEnergy - this.prevBassEnergy;
    if (bassIncrease > 0.10) {
      this.kickDecay = 1;
    } else {
      this.kickDecay *= 0.85;
    }
    this.prevBassEnergy = bassEnergy;

    return {
      spectrum: this.freqData,
      bass,
      mid,
      high,
      kick: Math.min(1, this.kickDecay),
      volume,
    };
  }

  getSync(): SyncData {
    if (!this.ctx) {
      return {
        time: 0, beat: 0, bar: 0, phase: 0, kick: 0,
        fft: { spectrum: new Uint8Array(0), bass: 0, mid: 0, high: 0, kick: 0, volume: 0 },
      };
    }

    const elapsed = this._paused
      ? this._pauseTime
      : this.ctx.currentTime - this.startTime;

    const beat = elapsed * this._bpm / 60;
    const bar = Math.floor(beat / 4);
    const phase = beat - Math.floor(beat);
    const fft = this.analyse();

    return { time: elapsed, beat, bar, phase, kick: fft.kick, fft };
  }
}

// ── Simple Synth (mode B) ─────────────────────────────

export interface SynthNote {
  freq: number;
  beat: number;     // start beat
  duration: number; // beats
  wave: OscillatorType;
  gain: number;
}

export interface SynthPattern {
  notes: SynthNote[];
  length: number;   // beats
}

export class SynthEngine {
  private ctx: AudioContext;
  private gain: GainNode;
  private bpm: number;
  private patterns: SynthPattern[] = [];
  private activeOscs: OscillatorNode[] = [];

  constructor(ctx: AudioContext, destination: AudioNode, bpm: number) {
    this.ctx = ctx;
    this.bpm = bpm;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0.3;
    this.gain.connect(destination);
  }

  addPattern(pattern: SynthPattern): void {
    this.patterns.push(pattern);
  }

  /** Schedule notes for the next N beats starting from `startBeat` */
  scheduleAhead(currentTime: number, currentBeat: number, lookAhead: number): void {
    const beatDur = 60 / this.bpm;

    for (const pattern of this.patterns) {
      for (const note of pattern.notes) {
        const noteBeat = note.beat;
        // Check if note falls within look-ahead window
        if (noteBeat >= currentBeat && noteBeat < currentBeat + lookAhead) {
          const noteTime = currentTime + (noteBeat - currentBeat) * beatDur;
          const noteDur = note.duration * beatDur;

          const osc = this.ctx.createOscillator();
          osc.type = note.wave;
          osc.frequency.value = note.freq;

          const env = this.ctx.createGain();
          env.gain.setValueAtTime(0, noteTime);
          env.gain.linearRampToValueAtTime(note.gain, noteTime + 0.01);
          env.gain.exponentialRampToValueAtTime(0.001, noteTime + noteDur);

          osc.connect(env);
          env.connect(this.gain);
          osc.start(noteTime);
          osc.stop(noteTime + noteDur + 0.05);

          this.activeOscs.push(osc);
          osc.onended = () => {
            const idx = this.activeOscs.indexOf(osc);
            if (idx >= 0) this.activeOscs.splice(idx, 1);
          };
        }
      }
    }
  }

  stop(): void {
    for (const osc of this.activeOscs) {
      try { osc.stop(); } catch { /* already stopped */ }
    }
    this.activeOscs = [];
  }
}
