/* ═══════════════════════════════════════════════════════
   AUDIO ENGINE – WAV/lossless file player with FFT
   Plays audio from public/audio/ and provides real-time
   FFT analysis for scene synchronization.
   ═══════════════════════════════════════════════════════ */

export const BPM = 160;
const BEAT_DUR = 60 / BPM;

export interface FFTData {
  /** Raw frequency bins (0-255 per bin) */
  spectrum: Uint8Array;
  /** Normalized energy bands (0-1) */
  bass: number;      // ~20-150 Hz
  mid: number;       // ~150-2000 Hz
  high: number;      // ~2000-16000 Hz
  /** Kick detection: transient spike in bass band (0-1) */
  kick: number;
  /** Overall RMS volume (0-1) */
  volume: number;
}

export interface SyncData {
  time: number;
  beat: number;
  bar: number;
  phase: number;     // 0-1 fractional beat
  kick: number;      // 0-1 kick envelope (FFT-detected)
  fft: FFTData;
}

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

  /** Path to the audio file (relative to public/) */
  private audioSrc: string;

  constructor(src = '/audio/track.mp3') {
    this.audioSrc = src;
  }

  get paused(): boolean { return this._paused; }
  get loaded(): boolean { return this.buffer !== null; }
  get totalDuration(): number { return this.duration; }

  set loop(v: boolean) { this._loop = v; }
  get loop(): boolean { return this._loop; }

  async start(): Promise<void> {
    this.ctx = new AudioContext();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    // Analyser for FFT
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = this.fftSize;
    this.analyser.smoothingTimeConstant = 0.6;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    this.timeData = new Uint8Array(this.analyser.fftSize);

    // Master gain
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 1.0;

    // Chain: source → analyser → gain → destination
    this.analyser.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Load audio file
    await this.loadAudio(this.audioSrc);

    // Start playback
    this.play(0);
  }

  private async loadAudio(url: string): Promise<void> {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`Audio file not found: ${url} — running in silent mode`);
      this.duration = 96 * BEAT_DUR; // fallback duration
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
    this.seek(beat * BEAT_DUR);
  }

  setVolume(v: number): void {
    if (this.masterGain) {
      this.masterGain.gain.value = Math.max(0, Math.min(1, v));
    }
  }

  // ── FFT analysis ─────────────────────────────────────

  private analyse(): FFTData {
    this.analyser.getByteFrequencyData(this.freqData);
    this.analyser.getByteTimeDomainData(this.timeData);

    const binCount = this.analyser.frequencyBinCount;
    const sampleRate = this.ctx.sampleRate;
    const binHz = sampleRate / this.fftSize;

    // Frequency band ranges (bin indices)
    const bassEnd = Math.min(Math.floor(150 / binHz), binCount);
    const midEnd = Math.min(Math.floor(2000 / binHz), binCount);
    const highEnd = Math.min(Math.floor(16000 / binHz), binCount);

    // Average energy per band
    let bassSum = 0, midSum = 0, highSum = 0;
    for (let i = 0; i < bassEnd; i++) bassSum += this.freqData[i];
    for (let i = bassEnd; i < midEnd; i++) midSum += this.freqData[i];
    for (let i = midEnd; i < highEnd; i++) highSum += this.freqData[i];

    const bassRaw = bassEnd > 0 ? (bassSum / bassEnd) / 255 : 0;
    const bass = Math.min(1, bassRaw * 1.5); // boost bass sensitivity
    const mid = (midEnd - bassEnd) > 0 ? (midSum / (midEnd - bassEnd)) / 255 : 0;
    const high = (highEnd - midEnd) > 0 ? (highSum / (highEnd - midEnd)) / 255 : 0;

    // RMS volume from time-domain data
    let rmsSum = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = (this.timeData[i] - 128) / 128;
      rmsSum += v * v;
    }
    const volume = Math.sqrt(rmsSum / this.timeData.length);

    // Kick detection: sharp increase in bass energy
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

  // ── Sync data for renderer ──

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

    const time = elapsed;
    const beat = time * BPM / 60;
    const bar = Math.floor(beat / 4);
    const phase = beat - Math.floor(beat);

    const fft = this.analyse();

    return {
      time,
      beat,
      bar,
      phase,
      kick: fft.kick,
      fft,
    };
  }
}
