/* ═══════════════════════════════════════════════════════
   TIMELINE EDITOR — Visual timeline with:
   - Scenes, text, scroller, and image lanes
   - Drag handles for start/end/fade
   - Playback controls (play/pause/scrub/loop)
   - Properties panel for selected item
   ═══════════════════════════════════════════════════════ */

import type { Timeline } from '../core/timeline';
import type { SceneConfig, TextLayer, ScrollerLayer, ImageLayer } from '../core/types';
import type { AudioEngine } from '../audio/engine';

const LANE_COLORS = ['#0af', '#f0a', '#6a9dc2', '#5e0258', '#ff0', '#f55', '#0fa', '#a0f'];
const TEXT_COLOR = '#6cf';
const SCROLLER_COLOR = '#fc6';
const IMAGE_COLOR = '#c6f';

type LaneType = 'scene' | 'text' | 'scroller' | 'image';
type DragTarget = { laneType: LaneType; index: number; edge: 'start' | 'end' | 'fadeIn' | 'fadeOut' };

export class TimelineEditor {
  private el: HTMLDivElement;
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private propsEl!: HTMLDivElement;
  private playheadBeat = 0;

  private timeline: Timeline;
  private audio: AudioEngine | null = null;
  private textLayers: TextLayer[];
  private scrollerLayers: ScrollerLayer[];
  private imageLayers: ImageLayer[];

  // Selection
  private selectedLane: LaneType = 'scene';
  private selectedIndex = 0;
  private dragging: DragTarget | null = null;

  // Callbacks
  onChange: (() => void) | null = null;
  onSeek: ((beat: number) => void) | null = null;

  constructor(
    parent: HTMLElement,
    timeline: Timeline,
    textLayers: TextLayer[],
    scrollerLayers: ScrollerLayer[],
    imageLayers: ImageLayer[],
  ) {
    this.timeline = timeline;
    this.textLayers = textLayers;
    this.scrollerLayers = scrollerLayers;
    this.imageLayers = imageLayers;

    this.el = document.createElement('div');
    this.el.className = 'timeline-editor';
    this.el.innerHTML = `
      <div class="te-toolbar">
        <button data-action="play">▶</button>
        <button data-action="pause">⏸</button>
        <button data-action="stop">⏹</button>
        <span class="te-time">0:00.0</span>
        <span class="te-beat">Beat: 0.0</span>
        <span class="te-bpm">BPM: ${timeline.bpm}</span>
        <span class="te-spacer"></span>
        <button data-action="add-scene">+ Scene</button>
        <button data-action="add-text">+ Text</button>
        <button data-action="add-scroller">+ Scroller</button>
        <button data-action="add-image">+ Image</button>
        <button data-action="remove">✕ Remove</button>
        <span class="te-spacer"></span>
        <label class="te-loop-label"><input type="checkbox" data-action="loop" checked> Loop</label>
        <button data-action="export-json">Export JSON</button>
      </div>
      <div class="te-body">
        <div class="te-canvas-wrap"><canvas></canvas></div>
        <div class="te-props"></div>
      </div>
    `;
    parent.appendChild(this.el);

    this.canvas = this.el.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.propsEl = this.el.querySelector('.te-props')!;

    this.bindToolbar();
    this.bindCanvas();

    const ro = new ResizeObserver(() => {
      this.canvas.width = this.canvas.clientWidth * (window.devicePixelRatio || 1);
      this.canvas.height = this.canvas.clientHeight * (window.devicePixelRatio || 1);
      this.paint();
    });
    ro.observe(this.canvas);
  }

  setAudio(audio: AudioEngine): void { this.audio = audio; }

  updatePlayhead(beat: number): void {
    this.playheadBeat = this.timeline.loopBeat(beat);
    this.paint();

    // Update time display
    const time = this.timeline.beatToTime(this.playheadBeat);
    const min = Math.floor(time / 60);
    const sec = (time % 60).toFixed(1);
    const timeEl = this.el.querySelector('.te-time');
    if (timeEl) timeEl.textContent = `${min}:${sec.padStart(4, '0')}`;
    const beatEl = this.el.querySelector('.te-beat');
    if (beatEl) beatEl.textContent = `Beat: ${this.playheadBeat.toFixed(1)}`;
  }

  // ── Toolbar ─────────────────────────────────────────

  private bindToolbar(): void {
    const btn = (action: string) => this.el.querySelector(`[data-action="${action}"]`) as HTMLElement;

    btn('play')?.addEventListener('click', () => this.audio?.resume());
    btn('pause')?.addEventListener('click', () => this.audio?.pause());
    btn('stop')?.addEventListener('click', () => { this.audio?.seek(0); });

    btn('loop')?.addEventListener('change', (e) => {
      this.timeline.loopEnabled = (e.target as HTMLInputElement).checked;
    });

    btn('add-scene')?.addEventListener('click', () => {
      const last = this.timeline.scenes[this.timeline.scenes.length - 1];
      this.timeline.addScene({
        name: `Scene ${this.timeline.scenes.length + 1}`,
        startBeat: last ? last.endBeat - 4 : 0,
        endBeat: last ? Math.min(last.endBeat + 32, this.timeline.totalBeats) : 32,
        fadeIn: 4, fadeOut: 4,
        shader: '',
      });
      this.selectedLane = 'scene';
      this.selectedIndex = this.timeline.scenes.length - 1;
      this.refresh();
    });

    btn('add-text')?.addEventListener('click', () => {
      this.textLayers.push({
        id: `t_${Date.now()}`,
        text: 'New Text',
        startBeat: 0, endBeat: 16, fadeIn: 2, fadeOut: 2,
        x: 0.5, y: 0.5, fontSize: 48, fontFamily: 'monospace',
        color: '#ffffff', align: 'center', shadow: true,
        effect: 'none', effectSpeed: 1, effectAmount: 20,
      });
      this.selectedLane = 'text';
      this.selectedIndex = this.textLayers.length - 1;
      this.refresh();
    });

    btn('add-scroller')?.addEventListener('click', () => {
      this.scrollerLayers.push({
        id: `s_${Date.now()}`,
        text: 'HELLO DEMOSCENE!  GREETINGS TO ALL!  ',
        startBeat: 0, endBeat: 64, direction: 'left', speed: 120,
        y: 0.85, fontSize: 36, fontFamily: 'monospace',
        color: '#00ff88', loop: true,
        effect: 'sine', effectSpeed: 1, effectAmount: 15,
        shadow: true, glow: true, glowColor: '#00ff88', glowSize: 15,
      });
      this.selectedLane = 'scroller';
      this.selectedIndex = this.scrollerLayers.length - 1;
      this.refresh();
    });

    btn('add-image')?.addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          this.imageLayers.push({
            id: `i_${Date.now()}`,
            src: reader.result as string,
            startBeat: 0, endBeat: 32, fadeIn: 2, fadeOut: 2,
            x: 0.5, y: 0.5, scale: 1, opacity: 1,
          });
          this.selectedLane = 'image';
          this.selectedIndex = this.imageLayers.length - 1;
          this.refresh();
        };
        reader.readAsDataURL(file);
      });
      input.click();
    });

    btn('remove')?.addEventListener('click', () => {
      if (this.selectedLane === 'scene' && this.timeline.scenes.length > 1) {
        this.timeline.removeScene(this.selectedIndex);
      } else if (this.selectedLane === 'text') {
        this.textLayers.splice(this.selectedIndex, 1);
      } else if (this.selectedLane === 'scroller') {
        this.scrollerLayers.splice(this.selectedIndex, 1);
      } else if (this.selectedLane === 'image') {
        this.imageLayers.splice(this.selectedIndex, 1);
      }
      this.selectedIndex = Math.max(0, this.selectedIndex - 1);
      this.refresh();
    });

    btn('export-json')?.addEventListener('click', () => {
      const data = {
        timeline: this.timeline.toJSON(),
        textLayers: this.textLayers,
        scrollerLayers: this.scrollerLayers,
        imageLayers: this.imageLayers.map(i => ({ ...i, src: i.src.length > 200 ? `(${Math.round(i.src.length / 1024)}KB)` : i.src })),
      };
      console.log('=== TIMELINE EXPORT ===');
      console.log(JSON.stringify(data, null, 2));
    });
  }

  // ── Canvas interaction ──────────────────────────────

  private bindCanvas(): void {
    this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
    this.canvas.addEventListener('mouseup', () => { this.dragging = null; });
    this.canvas.addEventListener('mouseleave', () => { this.dragging = null; });
    // Click to scrub
    this.canvas.addEventListener('dblclick', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const mx = (e.clientX - rect.left) * dpr;
      const beat = this.xToBeat(mx);
      this.audio?.seekBeat(beat);
      this.onSeek?.(beat);
    });
  }

  private onMouseDown(e: MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const mx = (e.clientX - rect.left) * dpr;
    const my = (e.clientY - rect.top) * dpr;

    const lanes = this.getLanes();
    const topOffset = 14 * dpr;
    const laneH = Math.min(40 * dpr, (this.canvas.height - 20 * dpr) / Math.max(lanes.length, 1));

    const laneIdx = Math.floor((my - topOffset) / laneH);
    if (laneIdx < 0 || laneIdx >= lanes.length) return;

    const lane = lanes[laneIdx];
    this.selectedLane = lane.type;
    this.selectedIndex = lane.index;
    this.renderProps();

    const item = this.getItem(lane.type, lane.index);
    if (!item) return;

    const thresh = 8 * dpr;
    const handles: { edge: 'start' | 'fadeIn' | 'fadeOut' | 'end'; x: number }[] = [
      { edge: 'start', x: this.beatToX(item.startBeat) },
      { edge: 'fadeIn', x: this.beatToX(item.startBeat + item.fadeIn) },
      { edge: 'fadeOut', x: this.beatToX(item.endBeat - item.fadeOut) },
      { edge: 'end', x: this.beatToX(item.endBeat) },
    ];

    for (const h of handles) {
      if (Math.abs(mx - h.x) < thresh) {
        this.dragging = { laneType: lane.type, index: lane.index, edge: h.edge };
        return;
      }
    }
  }

  private onMouseMove(e: MouseEvent): void {
    if (!this.dragging) return;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const mx = (e.clientX - rect.left) * dpr;
    const beat = Math.round(this.xToBeat(mx) * 4) / 4;

    const item = this.getItem(this.dragging.laneType, this.dragging.index);
    if (!item) return;

    switch (this.dragging.edge) {
      case 'start':
        item.startBeat = Math.max(0, Math.min(beat, item.endBeat - item.fadeIn - 1));
        break;
      case 'end':
        item.endBeat = Math.min(this.timeline.totalBeats, Math.max(beat, item.startBeat + item.fadeOut + 1));
        break;
      case 'fadeIn':
        item.fadeIn = Math.max(0, Math.min(beat - item.startBeat, item.endBeat - item.startBeat - item.fadeOut));
        break;
      case 'fadeOut':
        item.fadeOut = Math.max(0, Math.min(item.endBeat - beat, item.endBeat - item.startBeat - item.fadeIn));
        break;
    }

    this.onChange?.();
    this.paint();
    this.renderProps();
  }

  // ── Layout ──────────────────────────────────────────

  private getLanes(): { type: LaneType; label: string; color: string; index: number }[] {
    const lanes: { type: LaneType; label: string; color: string; index: number }[] = [];
    for (let i = 0; i < this.timeline.scenes.length; i++) {
      lanes.push({ type: 'scene', label: this.timeline.scenes[i].name, color: LANE_COLORS[i % LANE_COLORS.length], index: i });
    }
    for (let i = 0; i < this.textLayers.length; i++) {
      lanes.push({ type: 'text', label: `T: ${this.textLayers[i].text.slice(0, 12)}`, color: TEXT_COLOR, index: i });
    }
    for (let i = 0; i < this.scrollerLayers.length; i++) {
      lanes.push({ type: 'scroller', label: `📜 ${this.scrollerLayers[i].text.slice(0, 12)}`, color: SCROLLER_COLOR, index: i });
    }
    for (let i = 0; i < this.imageLayers.length; i++) {
      lanes.push({ type: 'image', label: `IMG ${i + 1}`, color: IMAGE_COLOR, index: i });
    }
    return lanes;
  }

  private getItem(type: LaneType, index: number): { startBeat: number; endBeat: number; fadeIn: number; fadeOut: number } | null {
    if (type === 'scene') return this.timeline.scenes[index] ?? null;
    if (type === 'text') return this.textLayers[index] ?? null;
    if (type === 'scroller') {
      const s = this.scrollerLayers[index];
      return s ? { startBeat: s.startBeat, endBeat: s.endBeat, fadeIn: 0, fadeOut: 0 } : null;
    }
    if (type === 'image') return this.imageLayers[index] ?? null;
    return null;
  }

  private beatToX(beat: number): number {
    return (beat / this.timeline.totalBeats) * this.canvas.width;
  }
  private xToBeat(x: number): number {
    return (x / this.canvas.width) * this.timeline.totalBeats;
  }

  // ── Paint ───────────────────────────────────────────

  private paint(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const dpr = window.devicePixelRatio || 1;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, w, h);

    // Beat grid
    const totalBeats = this.timeline.totalBeats;
    for (let beat = 0; beat <= totalBeats; beat++) {
      const x = this.beatToX(beat);
      ctx.strokeStyle = beat % 4 === 0 ? '#333' : '#1a1a1a';
      ctx.lineWidth = beat % 4 === 0 ? 1 : 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();

      if (beat % 4 === 0 && beat < totalBeats) {
        ctx.fillStyle = '#555';
        ctx.font = `${9 * dpr}px monospace`;
        ctx.fillText(`${beat}`, x + 2 * dpr, 10 * dpr);
      }
    }

    const lanes = this.getLanes();
    if (lanes.length === 0) return;

    const topOffset = 14 * dpr;
    const laneH = Math.min(40 * dpr, (h - 20 * dpr) / lanes.length);

    for (let li = 0; li < lanes.length; li++) {
      const lane = lanes[li];
      const y = topOffset + li * laneH;
      const isSelected = lane.type === this.selectedLane && lane.index === this.selectedIndex;
      const item = this.getItem(lane.type, lane.index);
      if (!item) continue;

      const startX = this.beatToX(item.startBeat);
      const endX = this.beatToX(item.endBeat);
      const fadeInX = this.beatToX(item.startBeat + item.fadeIn);
      const fadeOutX = this.beatToX(item.endBeat - item.fadeOut);
      const color = lane.color;

      if (isSelected) {
        ctx.fillStyle = '#ffffff08';
        ctx.fillRect(0, y, w, laneH);
      }

      // Region
      ctx.fillStyle = color + '18';
      ctx.fillRect(startX, y + 2, endX - startX, laneH - 4);
      ctx.fillStyle = color + '40';
      ctx.fillRect(fadeInX, y + 2, fadeOutX - fadeInX, laneH - 4);

      // Fade triangles
      ctx.fillStyle = color + '30';
      ctx.beginPath();
      ctx.moveTo(startX, y + laneH - 2);
      ctx.lineTo(fadeInX, y + 2);
      ctx.lineTo(fadeInX, y + laneH - 2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fadeOutX, y + 2);
      ctx.lineTo(endX, y + laneH - 2);
      ctx.lineTo(fadeOutX, y + laneH - 2);
      ctx.closePath();
      ctx.fill();

      // Border
      ctx.strokeStyle = color + '80';
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeRect(startX, y + 2, endX - startX, laneH - 4);

      // Handles
      const handleY = y + laneH / 2;
      for (const hx of [startX, fadeInX, fadeOutX, endX]) {
        ctx.beginPath();
        ctx.arc(hx, handleY, 3 * dpr, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }

      // Label
      ctx.fillStyle = color;
      ctx.font = `bold ${9 * dpr}px monospace`;
      ctx.fillText(lane.label, startX + 4 * dpr, y + laneH / 2 + 3 * dpr);
    }

    // Playhead
    const phX = this.beatToX(this.playheadBeat);
    ctx.strokeStyle = '#0f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(phX, 0);
    ctx.lineTo(phX, h);
    ctx.stroke();
    ctx.fillStyle = '#0f0';
    ctx.beginPath();
    ctx.moveTo(phX - 5 * dpr, 0);
    ctx.lineTo(phX + 5 * dpr, 0);
    ctx.lineTo(phX, 8 * dpr);
    ctx.closePath();
    ctx.fill();
  }

  // ── Properties panel ────────────────────────────────

  private renderProps(): void {
    const p = this.propsEl;

    if (this.selectedLane === 'scene') {
      const s = this.timeline.scenes[this.selectedIndex];
      if (!s) { p.innerHTML = ''; return; }
      p.innerHTML = this.buildPropsHTML([
        { label: 'Name', id: 'name', type: 'text', value: s.name },
        { label: 'Start', id: 'start', type: 'number', value: s.startBeat, min: 0, max: this.timeline.totalBeats },
        { label: 'End', id: 'end', type: 'number', value: s.endBeat, min: 0, max: this.timeline.totalBeats },
        { label: 'Fade In', id: 'fi', type: 'number', value: s.fadeIn, min: 0, max: 32 },
        { label: 'Fade Out', id: 'fo', type: 'number', value: s.fadeOut, min: 0, max: 32 },
      ]);
      this.bindProp('name', v => { s.name = v; });
      this.bindProp('start', v => { s.startBeat = parseFloat(v); });
      this.bindProp('end', v => { s.endBeat = parseFloat(v); });
      this.bindProp('fi', v => { s.fadeIn = parseFloat(v); });
      this.bindProp('fo', v => { s.fadeOut = parseFloat(v); });

    } else if (this.selectedLane === 'text') {
      const t = this.textLayers[this.selectedIndex];
      if (!t) { p.innerHTML = ''; return; }
      p.innerHTML = this.buildPropsHTML([
        { label: 'Text', id: 'text', type: 'text', value: t.text },
        { label: 'Start', id: 'start', type: 'number', value: t.startBeat },
        { label: 'End', id: 'end', type: 'number', value: t.endBeat },
        { label: 'X', id: 'x', type: 'number', value: t.x, step: 0.05 },
        { label: 'Y', id: 'y', type: 'number', value: t.y, step: 0.05 },
        { label: 'Size', id: 'size', type: 'number', value: t.fontSize },
        { label: 'Color', id: 'color', type: 'color', value: t.color },
        { label: 'Effect', id: 'effect', type: 'select', value: t.effect, options: ['none', 'sine', 'circle', 'pulse', 'wave', 'glitch', 'color-cycle'] },
      ]);
      this.bindProp('text', v => { t.text = v; });
      this.bindProp('start', v => { t.startBeat = parseFloat(v); });
      this.bindProp('end', v => { t.endBeat = parseFloat(v); });
      this.bindProp('x', v => { t.x = parseFloat(v); });
      this.bindProp('y', v => { t.y = parseFloat(v); });
      this.bindProp('size', v => { t.fontSize = parseFloat(v); });
      this.bindProp('color', v => { t.color = v; });
      this.bindProp('effect', v => { t.effect = v as TextLayer['effect']; });

    } else if (this.selectedLane === 'scroller') {
      const s = this.scrollerLayers[this.selectedIndex];
      if (!s) { p.innerHTML = ''; return; }
      p.innerHTML = this.buildPropsHTML([
        { label: 'Text', id: 'text', type: 'text', value: s.text },
        { label: 'Start', id: 'start', type: 'number', value: s.startBeat },
        { label: 'End', id: 'end', type: 'number', value: s.endBeat },
        { label: 'Dir', id: 'dir', type: 'select', value: s.direction, options: ['left', 'right', 'up', 'down'] },
        { label: 'Speed', id: 'speed', type: 'number', value: s.speed },
        { label: 'Y', id: 'y', type: 'number', value: s.y, step: 0.05 },
        { label: 'Size', id: 'size', type: 'number', value: s.fontSize },
        { label: 'Color', id: 'color', type: 'color', value: s.color },
        { label: 'Loop', id: 'loop', type: 'checkbox', value: s.loop },
        { label: 'Effect', id: 'effect', type: 'select', value: s.effect, options: ['none', 'sine', 'wave', 'color-cycle', 'glitch'] },
        { label: 'Glow', id: 'glow', type: 'checkbox', value: s.glow },
      ]);
      this.bindProp('text', v => { s.text = v; });
      this.bindProp('start', v => { s.startBeat = parseFloat(v); });
      this.bindProp('end', v => { s.endBeat = parseFloat(v); });
      this.bindProp('dir', v => { s.direction = v as ScrollerLayer['direction']; });
      this.bindProp('speed', v => { s.speed = parseFloat(v); });
      this.bindProp('y', v => { s.y = parseFloat(v); });
      this.bindProp('size', v => { s.fontSize = parseFloat(v); });
      this.bindProp('color', v => { s.color = v; });
      this.bindProp('loop', v => { s.loop = v === 'true'; });
      this.bindProp('effect', v => { s.effect = v as ScrollerLayer['effect']; });
      this.bindProp('glow', v => { s.glow = v === 'true'; });
    } else {
      p.innerHTML = '';
    }
  }

  private buildPropsHTML(fields: { label: string; id: string; type: string; value: unknown; min?: number; max?: number; step?: number; options?: string[] }[]): string {
    return fields.map(f => {
      let input: string;
      if (f.type === 'select' && f.options) {
        input = `<select id="tp-${f.id}">${f.options.map(o => `<option value="${o}"${o === f.value ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
      } else if (f.type === 'checkbox') {
        input = `<input type="checkbox" id="tp-${f.id}" ${f.value ? 'checked' : ''} style="width:auto">`;
      } else {
        input = `<input type="${f.type}" id="tp-${f.id}" value="${f.value ?? ''}"${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''}${f.step != null ? ` step="${f.step}"` : ''}>`;
      }
      return `<label>${f.label}</label>${input}`;
    }).join('');
  }

  private bindProp(id: string, apply: (val: string) => void): void {
    this.propsEl.querySelector(`#tp-${id}`)?.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement;
      apply(el.type === 'checkbox' ? String(el.checked) : el.value);
      this.refresh();
    });
  }

  private refresh(): void {
    this.onChange?.();
    this.paint();
    this.renderProps();
  }
}
