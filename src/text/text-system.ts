/* ═══════════════════════════════════════════════════════
   TEXT SYSTEM — Demoscene-style text rendering with
   scrollers, effects, and beat-synced animation.
   
   Supports:
   - Static text layers with effects (sine, pulse, etc.)
   - Horizontal scrollers (left/right)
   - Vertical scrollers (up/down)
   - Per-character deformation
   - Glow, shadow, color cycling
   - Beat-synced timing
   ═══════════════════════════════════════════════════════ */

import type { TextLayer, ScrollerLayer, SyncData } from '../core/types';

export class TextSystem {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private totalBeats: number;

  // Layers
  private textLayers: TextLayer[] = [];
  private scrollerLayers: ScrollerLayer[] = [];

  constructor(parent: HTMLElement, totalBeats: number) {
    this.totalBeats = totalBeats;

    this.canvas = document.createElement('canvas');
    this.canvas.id = 'text-canvas';
    this.canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2';
    parent.appendChild(this.canvas);

    this.ctx = this.canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  set layers(layers: TextLayer[]) { this.textLayers = layers; }
  set scrollers(scrollers: ScrollerLayer[]) { this.scrollerLayers = scrollers; }

  private resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  render(sync: SyncData): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.ctx.clearRect(0, 0, w, h);

    const beat = ((sync.beat % this.totalBeats) + this.totalBeats) % this.totalBeats;
    const time = sync.time;

    // Render text layers
    for (const layer of this.textLayers) {
      const alpha = this.fadeAlpha(beat, layer);
      if (alpha <= 0) continue;
      this.renderTextLayer(layer, alpha, w, h, beat, time, sync);
    }

    // Render scrollers
    for (const scroller of this.scrollerLayers) {
      if (beat < scroller.startBeat || beat >= scroller.endBeat) continue;
      this.renderScroller(scroller, 1, w, h, beat, time, sync);
    }
  }

  // ── Fade computation ────────────────────────────────

  private fadeAlpha(beat: number, layer: { startBeat: number; endBeat: number; fadeIn: number; fadeOut: number }): number {
    if (beat < layer.startBeat || beat >= layer.endBeat) return 0;
    let a = 1;
    if (layer.fadeIn > 0 && beat < layer.startBeat + layer.fadeIn) {
      a = (beat - layer.startBeat) / layer.fadeIn;
    }
    if (layer.fadeOut > 0 && beat >= layer.endBeat - layer.fadeOut) {
      a = (layer.endBeat - beat) / layer.fadeOut;
    }
    return Math.max(0, Math.min(1, a));
  }

  // ── Text layer rendering ───────────────────────────

  private renderTextLayer(t: TextLayer, alpha: number, w: number, h: number, beat: number, time: number, sync: SyncData): void {
    const ctx = this.ctx;
    const scale = h / 1080;
    const px = t.x * w;
    const py = t.y * h;
    const size = t.fontSize * scale;
    const speed = t.effectSpeed || 1;
    const amount = t.effectAmount || 20;
    const phase = beat * Math.PI * 2 * speed * 0.25;

    ctx.save();
    ctx.globalAlpha = alpha;

    if (t.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = size * 0.15;
      ctx.shadowOffsetY = size * 0.05;
    }

    ctx.fillStyle = t.color;

    switch (t.effect) {
      case 'sine':
        this.drawSineText(ctx, t.text, px, py, size, t.fontFamily, t.align, amount * scale, phase);
        break;
      case 'circle':
        this.drawCircleText(ctx, t.text, px, py, size, t.fontFamily, amount * scale, phase);
        break;
      case 'pulse': {
        const pulseScale = 1 + Math.sin(phase) * amount;
        ctx.font = `bold ${size * pulseScale}px ${t.fontFamily}`;
        ctx.textAlign = t.align;
        ctx.textBaseline = 'middle';
        ctx.fillText(t.text, px, py);
        break;
      }
      case 'wave':
        this.drawWaveText(ctx, t.text, px, py, size, t.fontFamily, t.align, amount * scale, phase);
        break;
      case 'glitch':
        this.drawGlitchText(ctx, t.text, px, py, size, t.fontFamily, t.align, sync.fft.kick);
        break;
      case 'color-cycle':
        this.drawColorCycleText(ctx, t.text, px, py, size, t.fontFamily, t.align, phase);
        break;
      default:
        ctx.font = `bold ${size}px ${t.fontFamily}`;
        ctx.textAlign = t.align;
        ctx.textBaseline = 'middle';
        ctx.fillText(t.text, px, py);
    }

    ctx.restore();
  }

  // ── Scroller rendering ─────────────────────────────

  private renderScroller(s: ScrollerLayer, alpha: number, w: number, h: number, beat: number, time: number, sync: SyncData): void {
    const ctx = this.ctx;
    const scale = h / 1080;
    const size = s.fontSize * scale;
    const speed = s.effectSpeed || 1;
    const amount = s.effectAmount || 20;
    const phase = beat * Math.PI * 2 * speed * 0.25;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${size}px ${s.fontFamily}`;

    // Measure text width
    const textWidth = ctx.measureText(s.text).width;

    // Glow effect
    if (s.glow) {
      ctx.shadowColor = s.glowColor || s.color;
      ctx.shadowBlur = (s.glowSize || 10) * scale;
    } else if (s.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = size * 0.15;
      ctx.shadowOffsetY = size * 0.05;
    }

    ctx.fillStyle = s.color;
    ctx.textBaseline = 'middle';

    const elapsed = time;
    const scrollSpeed = s.speed * scale;

    if (s.direction === 'left' || s.direction === 'right') {
      // Horizontal scroller
      const dir = s.direction === 'left' ? -1 : 1;
      const y = s.y * h;
      let x: number;

      if (s.loop) {
        // Continuous looping: text wraps around
        const totalW = textWidth + w;
        const startX = s.direction === 'left' ? w : -textWidth;
        x = startX + dir * (elapsed * scrollSpeed) % totalW;
        // Wrap
        if (s.direction === 'left' && x < -textWidth) x += totalW;
        if (s.direction === 'right' && x > w) x -= totalW;
      } else {
        const startX = s.direction === 'left' ? w : -textWidth;
        x = startX + dir * elapsed * scrollSpeed;
      }

      // Apply per-character effects
      if (s.effect !== 'none') {
        this.drawScrollerWithEffect(ctx, s, x, y, size, phase, amount * scale, sync);
      } else {
        ctx.fillText(s.text, x, y);
      }

    } else {
      // Vertical scroller
      const dir = s.direction === 'up' ? -1 : 1;
      const x = 0.5 * w; // center horizontally
      ctx.textAlign = 'center';

      const lines = s.text.split('\n');
      const lineHeight = size * 1.4;
      const totalH = lines.length * lineHeight + h;
      const startY = s.direction === 'up' ? h : -lines.length * lineHeight;

      for (let i = 0; i < lines.length; i++) {
        let y = startY + dir * elapsed * scrollSpeed + i * lineHeight;
        if (s.loop) {
          y = ((y % totalH) + totalH) % totalH - lineHeight;
        }
        if (y > -lineHeight && y < h + lineHeight) {
          ctx.fillText(lines[i], x, y);
        }
      }
    }

    ctx.restore();
  }

  private drawScrollerWithEffect(ctx: CanvasRenderingContext2D, s: ScrollerLayer, x: number, y: number, size: number, phase: number, amount: number, sync: SyncData): void {
    const text = s.text;
    ctx.textAlign = 'left';

    let charX = x;
    for (let i = 0; i < text.length; i++) {
      const charW = ctx.measureText(text[i]).width;

      switch (s.effect) {
        case 'sine': {
          const offsetY = Math.sin(phase + i * 0.5) * amount;
          ctx.fillText(text[i], charX, y + offsetY);
          break;
        }
        case 'wave': {
          const offsetY = Math.sin(phase + i * 0.3) * amount;
          const scaleX = 1 + Math.sin(phase + i * 0.2) * 0.1;
          ctx.save();
          ctx.translate(charX + charW / 2, y + offsetY);
          ctx.scale(scaleX, 1);
          ctx.fillText(text[i], -charW / 2, 0);
          ctx.restore();
          break;
        }
        case 'color-cycle': {
          const hue = ((phase * 30 + i * 25) % 360);
          ctx.fillStyle = `hsl(${hue}, 100%, 60%)`;
          ctx.fillText(text[i], charX, y);
          break;
        }
        case 'glitch': {
          const glitchOffset = sync.fft.kick > 0.3 ? (Math.random() - 0.5) * amount : 0;
          ctx.fillText(text[i], charX + glitchOffset, y + glitchOffset * 0.5);
          break;
        }
        default:
          ctx.fillText(text[i], charX, y);
      }

      charX += charW;
    }
  }

  // ── Text effects ────────────────────────────────────

  private drawSineText(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, size: number, font: string, align: CanvasTextAlign, amplitude: number, phase: number): void {
    ctx.font = `bold ${size}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const charWidths = [...text].map(ch => ctx.measureText(ch).width);
    const totalW = charWidths.reduce((a, b) => a + b, 0);

    let startX: number;
    if (align === 'center') startX = cx - totalW / 2;
    else if (align === 'right') startX = cx - totalW;
    else startX = cx;

    let x = startX;
    for (let i = 0; i < text.length; i++) {
      const charCx = x + charWidths[i] / 2;
      const offsetY = Math.sin(phase + i * 0.5) * amplitude;
      ctx.fillText(text[i], charCx, cy + offsetY);
      x += charWidths[i];
    }
  }

  private drawCircleText(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, size: number, font: string, radius: number, phase: number): void {
    ctx.font = `bold ${size}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const angleStep = (Math.PI * 2) / text.length;
    for (let i = 0; i < text.length; i++) {
      const angle = phase + i * angleStep;
      const charX = cx + Math.cos(angle) * radius;
      const charY = cy + Math.sin(angle) * radius;
      ctx.save();
      ctx.translate(charX, charY);
      ctx.rotate(angle + Math.PI / 2);
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
    }
  }

  private drawWaveText(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, size: number, font: string, align: CanvasTextAlign, amplitude: number, phase: number): void {
    ctx.font = `bold ${size}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const charWidths = [...text].map(ch => ctx.measureText(ch).width);
    const totalW = charWidths.reduce((a, b) => a + b, 0);

    let startX = align === 'center' ? cx - totalW / 2 : align === 'right' ? cx - totalW : cx;

    let x = startX;
    for (let i = 0; i < text.length; i++) {
      const charCx = x + charWidths[i] / 2;
      const offsetY = Math.sin(phase + i * 0.3) * amplitude;
      const scale = 1 + Math.sin(phase + i * 0.2) * 0.15;
      ctx.save();
      ctx.translate(charCx, cy + offsetY);
      ctx.scale(scale, scale);
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
      x += charWidths[i];
    }
  }

  private drawGlitchText(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, size: number, font: string, align: CanvasTextAlign, kick: number): void {
    ctx.font = `bold ${size}px ${font}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';

    // Base text
    ctx.fillText(text, cx, cy);

    // Glitch copies on kick
    if (kick > 0.2) {
      ctx.save();
      ctx.globalAlpha *= kick * 0.5;
      ctx.fillStyle = '#f00';
      ctx.fillText(text, cx + kick * 8, cy);
      ctx.fillStyle = '#0ff';
      ctx.fillText(text, cx - kick * 6, cy);
      ctx.restore();
    }
  }

  private drawColorCycleText(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, size: number, font: string, align: CanvasTextAlign, phase: number): void {
    ctx.font = `bold ${size}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const charWidths = [...text].map(ch => ctx.measureText(ch).width);
    const totalW = charWidths.reduce((a, b) => a + b, 0);
    let startX = align === 'center' ? cx - totalW / 2 : align === 'right' ? cx - totalW : cx;

    let x = startX;
    for (let i = 0; i < text.length; i++) {
      const hue = ((phase * 30 + i * 25) % 360);
      ctx.fillStyle = `hsl(${hue}, 100%, 60%)`;
      ctx.fillText(text[i], x + charWidths[i] / 2, cy);
      x += charWidths[i];
    }
  }
}
