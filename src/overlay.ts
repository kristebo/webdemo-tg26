/* ═══════════════════════════════════════════════════════
   OVERLAY RENDERER – 2D canvas layered on WebGL for
   text and image overlays with beat-based timing
   ═══════════════════════════════════════════════════════ */

import {
  textOverlays, imageOverlays,
  TOTAL_BEATS,
  type TextOverlay, type ImageOverlay,
} from './sequence';

export class OverlayRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private imageCache = new Map<string, HTMLImageElement>();

  constructor(parent: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'overlay-canvas';
    parent.appendChild(this.canvas);

    this.ctx = this.canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  private resize() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** Preload an image into cache (called when images are added in editor) */
  preloadImage(src: string): Promise<void> {
    if (this.imageCache.has(src)) return Promise.resolve();
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { this.imageCache.set(src, img); resolve(); };
      img.onerror = () => resolve(); // silently skip broken images
      img.src = src;
    });
  }

  /** Preload all images in the current overlay set */
  async preloadAll() {
    for (const io of imageOverlays) {
      await this.preloadImage(io.src);
    }
  }

  render(beat: number) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.ctx.clearRect(0, 0, w, h);

    const loopBeat = ((beat % TOTAL_BEATS) + TOTAL_BEATS) % TOTAL_BEATS;

    // Text overlays
    for (const t of textOverlays) {
      const alpha = this.computeAlpha(loopBeat, t);
      if (alpha <= 0) continue;
      this.renderText(t, alpha, w, h, loopBeat);
    }

    // Image overlays
    for (const img of imageOverlays) {
      const alpha = this.computeAlpha(loopBeat, img);
      if (alpha <= 0) continue;
      this.renderImage(img, alpha, w, h);
    }
  }

  private computeAlpha(
    beat: number,
    layer: { startBeat: number; endBeat: number; fadeIn: number; fadeOut: number },
  ): number {
    if (beat < layer.startBeat || beat >= layer.endBeat) return 0;

    let a = 1;
    const fadeInEnd = layer.startBeat + layer.fadeIn;
    const fadeOutStart = layer.endBeat - layer.fadeOut;

    if (layer.fadeIn > 0 && beat < fadeInEnd) {
      a = (beat - layer.startBeat) / layer.fadeIn;
    }
    if (layer.fadeOut > 0 && beat >= fadeOutStart) {
      a = (layer.endBeat - beat) / layer.fadeOut;
    }

    return Math.max(0, Math.min(1, a));
  }

  private renderText(t: TextOverlay, alpha: number, w: number, h: number, beat: number) {
    const ctx = this.ctx;
    const scale = h / 1080;
    const px = t.x * w;
    const py = t.y * h;
    const size = t.fontSize * scale;
    const effect = t.effect || 'none';
    const speed = t.effectSpeed || 1;
    const amount = t.effectAmount || 20;
    const time = beat * (Math.PI * 2) * speed * 0.25; // convert beat to radians

    ctx.save();
    ctx.globalAlpha = alpha;

    if (t.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = size * 0.15;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = size * 0.05;
    }

    ctx.fillStyle = t.color;

    switch (effect) {
      case 'sine':
        this.renderTextSine(ctx, t.text, px, py, size, t.fontFamily, t.align, amount * scale, time);
        break;
      case 'circle':
        this.renderTextCircle(ctx, t.text, px, py, size, t.fontFamily, amount * scale, time);
        break;
      case 'pulse': {
        const pulseScale = 1 + Math.sin(time) * amount;
        ctx.font = `bold ${size * pulseScale}px ${t.fontFamily}`;
        ctx.textAlign = t.align;
        ctx.textBaseline = 'middle';
        ctx.fillText(t.text, px, py);
        break;
      }
      default:
        ctx.font = `bold ${size}px ${t.fontFamily}`;
        ctx.textAlign = t.align;
        ctx.textBaseline = 'middle';
        ctx.fillText(t.text, px, py);
        break;
    }

    ctx.restore();
  }

  /** Each character follows a sine wave vertically */
  private renderTextSine(
    ctx: CanvasRenderingContext2D,
    text: string, cx: number, cy: number,
    size: number, font: string, align: CanvasTextAlign,
    amplitude: number, time: number,
  ) {
    ctx.font = `bold ${size}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Measure total width for alignment
    const charWidths = [...text].map(ch => ctx.measureText(ch).width);
    const totalW = charWidths.reduce((a, b) => a + b, 0);

    let startX: number;
    if (align === 'center') startX = cx - totalW / 2;
    else if (align === 'right') startX = cx - totalW;
    else startX = cx;

    let x = startX;
    for (let i = 0; i < text.length; i++) {
      const charCx = x + charWidths[i] / 2;
      const offsetY = Math.sin(time + i * 0.5) * amplitude;
      ctx.fillText(text[i], charCx, cy + offsetY);
      x += charWidths[i];
    }
  }

  /** Characters arranged in a rotating circle */
  private renderTextCircle(
    ctx: CanvasRenderingContext2D,
    text: string, cx: number, cy: number,
    size: number, font: string,
    radius: number, time: number,
  ) {
    ctx.font = `bold ${size}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const angleStep = (Math.PI * 2) / text.length;

    for (let i = 0; i < text.length; i++) {
      const angle = time + i * angleStep;
      const charX = cx + Math.cos(angle) * radius;
      const charY = cy + Math.sin(angle) * radius;

      ctx.save();
      ctx.translate(charX, charY);
      ctx.rotate(angle + Math.PI / 2); // rotate char to face outward
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
    }
  }

  private renderImage(img: ImageOverlay, alpha: number, w: number, h: number) {
    const cached = this.imageCache.get(img.src);
    if (!cached) return;

    const ctx = this.ctx;
    const scale = (h / 1080) * img.scale;
    const drawW = cached.naturalWidth * scale;
    const drawH = cached.naturalHeight * scale;
    const px = img.x * w - drawW / 2;
    const py = img.y * h - drawH / 2;

    ctx.save();
    ctx.globalAlpha = alpha * img.opacity;
    ctx.drawImage(cached, px, py, drawW, drawH);
    ctx.restore();
  }
}
