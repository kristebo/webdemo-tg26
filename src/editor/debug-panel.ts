/* ═══════════════════════════════════════════════════════
   DEBUG PANEL — FPS, uniforms dump, FFT visualizer
   ═══════════════════════════════════════════════════════ */

import type { SyncData } from '../core/types';

export class DebugPanel {
  private el: HTMLDivElement;
  private fpsEl!: HTMLSpanElement;
  private uniformsEl!: HTMLDivElement;
  private fftCanvas!: HTMLCanvasElement;
  private fftCtx!: CanvasRenderingContext2D;

  private frameTimes: number[] = [];
  private lastTime = 0;
  private visible = false;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'debug-panel';
    this.el.innerHTML = `
      <div class="dp-header">
        <span class="dp-title">DEBUG</span>
        <span class="dp-fps">0 FPS</span>
      </div>
      <div class="dp-body">
        <canvas class="dp-fft" width="256" height="64"></canvas>
        <div class="dp-uniforms"></div>
      </div>
    `;
    parent.appendChild(this.el);

    this.fpsEl = this.el.querySelector('.dp-fps')!;
    this.uniformsEl = this.el.querySelector('.dp-uniforms')!;
    this.fftCanvas = this.el.querySelector('.dp-fft')!;
    this.fftCtx = this.fftCanvas.getContext('2d')!;
  }

  toggle(): void {
    this.visible = !this.visible;
    this.el.style.display = this.visible ? 'block' : 'none';
  }

  update(sync: SyncData): void {
    if (!this.visible) return;

    // FPS
    const now = performance.now();
    this.frameTimes.push(now);
    while (this.frameTimes.length > 0 && this.frameTimes[0] < now - 1000) {
      this.frameTimes.shift();
    }
    this.fpsEl.textContent = `${this.frameTimes.length} FPS`;

    // Uniforms
    this.uniformsEl.innerHTML = `
      <div>time: ${sync.time.toFixed(2)}</div>
      <div>beat: ${sync.beat.toFixed(2)}</div>
      <div>bar: ${sync.bar}</div>
      <div>kick: ${sync.kick.toFixed(2)}</div>
      <div>bass: ${sync.fft.bass.toFixed(2)}</div>
      <div>mid: ${sync.fft.mid.toFixed(2)}</div>
      <div>high: ${sync.fft.high.toFixed(2)}</div>
      <div>vol: ${sync.fft.volume.toFixed(2)}</div>
    `;

    // FFT visualization
    this.drawFFT(sync.fft.spectrum);
  }

  private drawFFT(spectrum: Uint8Array): void {
    const ctx = this.fftCtx;
    const w = this.fftCanvas.width;
    const h = this.fftCanvas.height;

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);

    if (!spectrum || spectrum.length === 0) return;

    const barW = w / Math.min(spectrum.length, 128);
    const step = Math.max(1, Math.floor(spectrum.length / 128));

    for (let i = 0; i < 128; i++) {
      const val = spectrum[i * step] / 255;
      const barH = val * h;

      // Color by frequency band
      let color: string;
      if (i < 10) color = '#f44';      // bass
      else if (i < 50) color = '#ff0';  // mid
      else color = '#0ff';              // high

      ctx.fillStyle = color;
      ctx.fillRect(i * barW, h - barH, barW - 1, barH);
    }
  }
}
