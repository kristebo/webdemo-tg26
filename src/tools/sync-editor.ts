/* ═══════════════════════════════════════════════════════
   SYNC EDITOR – Visual timeline for scene transitions,
   text overlays, image overlays, and scene groups
   ═══════════════════════════════════════════════════════ */

import {
  scenes, TOTAL_BEATS,
  textOverlays, imageOverlays,
  sceneGroups,
  type SceneConfig, type TextOverlay, type ImageOverlay,
} from '../sequence';
import '../styles/sync-editor.css';

const SCENE_COLORS = ['#0af', '#f0a', '#6a9dc2', '#5e0258', '#ff0', '#f55'];
const TEXT_COLOR = '#6cf';
const IMAGE_COLOR = '#c6f';

type LaneType = 'scene' | 'text' | 'image';
type DragTarget = {
  laneType: LaneType;
  index: number;
  edge: 'start' | 'end' | 'fadeIn' | 'fadeOut';
};

let _nextId = 1;
function uid(): string { return `ol_${Date.now()}_${_nextId++}`; }

export class SyncEditor {
  private el!: HTMLDivElement;
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private propsEl!: HTMLDivElement;
  private groupListEl!: HTMLDivElement;
  private playheadBeat = 0;

  // Selection
  private selectedLane: LaneType = 'scene';
  private selectedIndex = 0;

  private dragging: DragTarget | null = null;
  private onChangeCallback: (() => void) | null = null;

  constructor() {
    this.createDOM();
    this.paintTimeline();
  }

  get element(): HTMLDivElement { return this.el; }

  onChange(cb: () => void) { this.onChangeCallback = cb; }

  updatePlayhead(beat: number) {
    this.playheadBeat = beat % TOTAL_BEATS;
    this.paintTimeline();
  }

  // ── DOM ──────────────────────────────────────────────

  private createDOM() {
    this.el = document.createElement('div');
    this.el.className = 'sync-panel';
    this.el.innerHTML = `
      <div class="sync-toolbar">
        <span class="title">SYNC EDITOR</span>
        <span class="spacer"></span>
        <button data-action="add-scene">+ Scene</button>
        <button data-action="remove-scene">\u2212 Scene</button>
        <span class="sep"></span>
        <button data-action="add-text">+ Text</button>
        <button data-action="add-image">+ Image</button>
        <button data-action="remove-overlay">\u2212 Overlay</button>
        <span class="sep"></span>
        <button data-action="add-group">+ Folder</button>
        <span class="sep"></span>
        <button data-action="export">EXPORT</button>
      </div>
      <div class="sync-body">
        <div class="sync-sidebar">
          <div class="sidebar-title">Scene Folders</div>
          <div class="group-list"></div>
          <div class="sidebar-actions">
            <button data-action="rename-group">Rename Folder</button>
            <button data-action="remove-group">Remove Folder</button>
            <button data-action="move-to-group">Move Scene \u2192 Folder</button>
          </div>
        </div>
        <div class="sync-main">
          <div class="sync-canvas-wrap">
            <canvas></canvas>
          </div>
          <div class="sync-props"></div>
        </div>
      </div>
    `;

    this.canvas = this.el.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.propsEl = this.el.querySelector('.sync-props')!;
    this.groupListEl = this.el.querySelector('.group-list')!;

    this.bindToolbar();
    this.bindSidebarActions();

    // Canvas interaction
    this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
    this.canvas.addEventListener('mouseup', () => { this.dragging = null; });
    this.canvas.addEventListener('mouseleave', () => { this.dragging = null; });

    // Resize
    const ro = new ResizeObserver(() => {
      this.canvas.width = this.canvas.clientWidth * (window.devicePixelRatio || 1);
      this.canvas.height = this.canvas.clientHeight * (window.devicePixelRatio || 1);
      this.paintTimeline();
    });
    ro.observe(this.canvas);

    this.renderProps();
    this.renderSidebar();
  }

  // ── Toolbar ──────────────────────────────────────────

  private bindToolbar() {
    const btn = (action: string) =>
      this.el.querySelector(`.sync-toolbar [data-action="${action}"]`) as HTMLElement;

    btn('add-scene').addEventListener('click', () => {
      const last = scenes[scenes.length - 1];
      const groupName = sceneGroups.length > 0 ? sceneGroups[0].name : 'Default';
      scenes.push({
        name: `Scene ${scenes.length + 1}`,
        startBeat: last ? last.endBeat - 4 : 0,
        endBeat: last ? Math.min(last.endBeat + 32, TOTAL_BEATS) : 32,
        fadeIn: 4, fadeOut: 4,
        group: groupName,
      });
      this.selectedLane = 'scene';
      this.selectedIndex = scenes.length - 1;
      this.refresh();
    });

    btn('remove-scene').addEventListener('click', () => {
      if (scenes.length <= 1 || this.selectedLane !== 'scene') return;
      scenes.splice(this.selectedIndex, 1);
      this.selectedIndex = Math.min(this.selectedIndex, scenes.length - 1);
      this.refresh();
    });

    btn('add-text').addEventListener('click', () => {
      textOverlays.push({
        id: uid(),
        text: 'New Text',
        startBeat: 0, endBeat: 16,
        fadeIn: 2, fadeOut: 2,
        x: 0.5, y: 0.5,
        fontSize: 48, fontFamily: 'monospace',
        color: '#ffffff', align: 'center', shadow: true,
        effect: 'none', effectSpeed: 1, effectAmount: 20,
      });
      this.selectedLane = 'text';
      this.selectedIndex = textOverlays.length - 1;
      this.refresh();
    });

    btn('add-image').addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png,image/webp,image/gif,image/svg+xml';
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result as string;
          imageOverlays.push({
            id: uid(),
            src: dataUrl,
            startBeat: 0, endBeat: 32,
            fadeIn: 2, fadeOut: 2,
            x: 0.5, y: 0.5,
            scale: 1, opacity: 1,
          });
          this.selectedLane = 'image';
          this.selectedIndex = imageOverlays.length - 1;
          this.refresh();
        };
        reader.readAsDataURL(file);
      });
      input.click();
    });

    btn('remove-overlay').addEventListener('click', () => {
      if (this.selectedLane === 'text' && textOverlays.length > 0) {
        textOverlays.splice(this.selectedIndex, 1);
        this.selectedIndex = Math.max(0, this.selectedIndex - 1);
      } else if (this.selectedLane === 'image' && imageOverlays.length > 0) {
        imageOverlays.splice(this.selectedIndex, 1);
        this.selectedIndex = Math.max(0, this.selectedIndex - 1);
      }
      this.refresh();
    });

    btn('add-group').addEventListener('click', () => {
      const name = prompt('Folder name:');
      if (!name) return;
      sceneGroups.push({ name, collapsed: false });
      this.refresh();
    });

    btn('export').addEventListener('click', () => this.exportToConsole());
  }

  // ── Sidebar (scene folders) ──────────────────────────

  private bindSidebarActions() {
    const btn = (action: string) =>
      this.el.querySelector(`.sidebar-actions [data-action="${action}"]`) as HTMLElement;

    btn('rename-group').addEventListener('click', () => {
      if (this.selectedLane !== 'scene') return;
      const s = scenes[this.selectedIndex];
      if (!s) return;
      const g = sceneGroups.find(gr => gr.name === s.group);
      if (!g) return;
      const newName = prompt('New folder name:', g.name);
      if (!newName) return;
      const oldName = g.name;
      g.name = newName;
      for (const sc of scenes) {
        if (sc.group === oldName) sc.group = newName;
      }
      this.refresh();
    });

    btn('remove-group').addEventListener('click', () => {
      if (sceneGroups.length <= 1) return;
      const s = scenes[this.selectedIndex];
      if (!s || this.selectedLane !== 'scene') return;
      const gIdx = sceneGroups.findIndex(gr => gr.name === s.group);
      if (gIdx < 0) return;
      const fallback = sceneGroups[gIdx === 0 ? 1 : 0].name;
      const removedName = sceneGroups[gIdx].name;
      for (const sc of scenes) {
        if (sc.group === removedName) sc.group = fallback;
      }
      sceneGroups.splice(gIdx, 1);
      this.refresh();
    });

    btn('move-to-group').addEventListener('click', () => {
      if (this.selectedLane !== 'scene') return;
      const s = scenes[this.selectedIndex];
      if (!s) return;
      const names = sceneGroups.map(g => g.name).join(', ');
      const target = prompt(`Move "${s.name}" to folder?\nAvailable: ${names}`, s.group || '');
      if (!target) return;
      if (!sceneGroups.some(g => g.name === target)) {
        sceneGroups.push({ name: target, collapsed: false });
      }
      s.group = target;
      this.refresh();
    });
  }

  private renderSidebar() {
    let html = '';

    for (const group of sceneGroups) {
      const groupScenes = scenes
        .map((s, i) => ({ s, i }))
        .filter(({ s }) => (s.group || 'Default') === group.name);

      const arrow = group.collapsed ? '\u25B8' : '\u25BE';

      html += `<div class="group-item" data-group="${this.escHtml(group.name)}">
        <span class="group-toggle">${arrow}</span>
        <span class="group-name">${this.escHtml(group.name)}</span>
        <span class="group-count">(${groupScenes.length})</span>
      </div>`;

      if (!group.collapsed) {
        for (const { s, i } of groupScenes) {
          const color = SCENE_COLORS[i % SCENE_COLORS.length];
          const sel = this.selectedLane === 'scene' && this.selectedIndex === i ? ' selected' : '';
          html += `<div class="scene-item${sel}" data-lane="scene" data-idx="${i}">
            <span class="dot" style="background:${color}"></span>${this.escHtml(s.name)}
          </div>`;
        }
      }
    }

    // Ungrouped
    const ungrouped = scenes
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => !s.group || !sceneGroups.some(g => g.name === s.group));

    if (ungrouped.length > 0) {
      html += `<div class="group-item" style="color:#666"><span class="group-toggle">\u25BE</span><span class="group-name">Ungrouped</span></div>`;
      for (const { s, i } of ungrouped) {
        const color = SCENE_COLORS[i % SCENE_COLORS.length];
        const sel = this.selectedLane === 'scene' && this.selectedIndex === i ? ' selected' : '';
        html += `<div class="scene-item${sel}" data-lane="scene" data-idx="${i}">
          <span class="dot" style="background:${color}"></span>${this.escHtml(s.name)}
        </div>`;
      }
    }

    this.groupListEl.innerHTML = html;

    // Toggle collapse
    this.groupListEl.querySelectorAll('.group-item[data-group]').forEach(el => {
      el.addEventListener('click', () => {
        const name = (el as HTMLElement).dataset.group;
        const g = sceneGroups.find(gr => gr.name === name);
        if (g) {
          g.collapsed = !g.collapsed;
          this.renderSidebar();
          this.paintTimeline();
        }
      });
    });

    // Select scene
    this.groupListEl.querySelectorAll('.scene-item').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectedLane = 'scene';
        this.selectedIndex = parseInt((el as HTMLElement).dataset.idx!);
        this.renderSidebar();
        this.renderProps();
        this.paintTimeline();
      });
    });
  }

  // ── Helpers ──────────────────────────────────────────

  private refresh() {
    this.notifyChange();
    this.paintTimeline();
    this.renderProps();
    this.renderSidebar();
  }

  private notifyChange() { this.onChangeCallback?.(); }

  private beatToX(beat: number): number {
    return (beat / TOTAL_BEATS) * this.canvas.width;
  }
  private xToBeat(x: number): number {
    return (x / this.canvas.width) * TOTAL_BEATS;
  }

  private escHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ── Lane layout ─────────────────────────────────────

  private getLanes(): { type: LaneType; label: string; color: string; index: number }[] {
    const lanes: { type: LaneType; label: string; color: string; index: number }[] = [];

    for (let i = 0; i < scenes.length; i++) {
      lanes.push({ type: 'scene', label: scenes[i].name, color: SCENE_COLORS[i % SCENE_COLORS.length], index: i });
    }
    for (let i = 0; i < textOverlays.length; i++) {
      const t = textOverlays[i];
      const label = t.text.length > 15 ? t.text.slice(0, 15) + '\u2026' : t.text;
      lanes.push({ type: 'text', label: `T: ${label}`, color: TEXT_COLOR, index: i });
    }
    for (let i = 0; i < imageOverlays.length; i++) {
      lanes.push({ type: 'image', label: `IMG ${i + 1}`, color: IMAGE_COLOR, index: i });
    }
    return lanes;
  }

  // ── Paint ────────────────────────────────────────────

  private paintTimeline() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const dpr = window.devicePixelRatio || 1;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, w, h);

    // Beat grid
    for (let beat = 0; beat <= TOTAL_BEATS; beat++) {
      const x = this.beatToX(beat);
      ctx.strokeStyle = beat % 4 === 0 ? '#333' : '#1a1a1a';
      ctx.lineWidth = beat % 4 === 0 ? 1 : 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();

      if (beat % 4 === 0 && beat < TOTAL_BEATS) {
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

      // Selected bg
      if (isSelected) {
        ctx.fillStyle = '#ffffff08';
        ctx.fillRect(0, y, w, laneH);
      }

      // Type indicator
      ctx.fillStyle = '#333';
      ctx.font = `${8 * dpr}px monospace`;
      const typeLabel = lane.type === 'scene' ? 'S' : lane.type === 'text' ? 'T' : 'I';
      ctx.fillText(typeLabel, 2 * dpr, y + laneH / 2 + 3 * dpr);

      // Full region
      ctx.fillStyle = color + '18';
      ctx.fillRect(startX, y + 2, endX - startX, laneH - 4);

      // Active region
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

      // Fade dashes
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = color + '60';
      ctx.lineWidth = 1;
      for (const fx of [fadeInX, fadeOutX]) {
        ctx.beginPath();
        ctx.moveTo(fx, y + 2);
        ctx.lineTo(fx, y + laneH - 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);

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

  private getItem(type: LaneType, index: number): { startBeat: number; endBeat: number; fadeIn: number; fadeOut: number } | null {
    if (type === 'scene') return scenes[index] ?? null;
    if (type === 'text') return textOverlays[index] ?? null;
    if (type === 'image') return imageOverlays[index] ?? null;
    return null;
  }

  // ── Props panel ──────────────────────────────────────

  private renderProps() {
    if (this.selectedLane === 'scene') this.renderSceneProps();
    else if (this.selectedLane === 'text') this.renderTextProps();
    else if (this.selectedLane === 'image') this.renderImageProps();
  }

  private renderSceneProps() {
    const s = scenes[this.selectedIndex];
    if (!s) { this.propsEl.innerHTML = ''; return; }
    const color = SCENE_COLORS[this.selectedIndex % SCENE_COLORS.length];

    this.propsEl.innerHTML = `
      <span class="prop-name" style="color:${color}">${this.escHtml(s.name)}</span>
      <label>Name</label><input type="text" id="sp-name" value="${this.escHtml(s.name)}">
      <label>Start</label><input type="number" id="sp-start" value="${s.startBeat}" step="1" min="0" max="${TOTAL_BEATS}">
      <label>End</label><input type="number" id="sp-end" value="${s.endBeat}" step="1" min="0" max="${TOTAL_BEATS}">
      <label>Fade In</label><input type="number" id="sp-fi" value="${s.fadeIn}" step="1" min="0" max="32">
      <label>Fade Out</label><input type="number" id="sp-fo" value="${s.fadeOut}" step="1" min="0" max="32">
      <span class="prop-sep"></span>
      <label>Folder</label><input type="text" id="sp-group" value="${this.escHtml(s.group || '')}" style="width:80px">
    `;

    const bind = (id: string, apply: (val: string) => void) => {
      this.propsEl.querySelector(`#${id}`)?.addEventListener('change', (e) => {
        apply((e.target as HTMLInputElement).value);
        this.refresh();
      });
    };

    bind('sp-name', v => { s.name = v; });
    bind('sp-start', v => { s.startBeat = parseFloat(v); });
    bind('sp-end', v => { s.endBeat = parseFloat(v); });
    bind('sp-fi', v => { s.fadeIn = parseFloat(v); });
    bind('sp-fo', v => { s.fadeOut = parseFloat(v); });
    bind('sp-group', v => {
      s.group = v;
      if (v && !sceneGroups.some(g => g.name === v)) {
        sceneGroups.push({ name: v, collapsed: false });
      }
    });
  }

  private renderTextProps() {
    const t = textOverlays[this.selectedIndex];
    if (!t) { this.propsEl.innerHTML = '<span style="color:#666">No text layer selected</span>'; return; }

    this.propsEl.innerHTML = `
      <span class="prop-name" style="color:${TEXT_COLOR}">Text Layer</span>
      <label>Text</label><input type="text" class="wide" id="tp-text" value="${this.escHtml(t.text)}">
      <label>Start</label><input type="number" id="tp-start" value="${t.startBeat}" step="1" min="0">
      <label>End</label><input type="number" id="tp-end" value="${t.endBeat}" step="1" min="0">
      <label>FadeIn</label><input type="number" id="tp-fi" value="${t.fadeIn}" step="0.5" min="0">
      <label>FadeOut</label><input type="number" id="tp-fo" value="${t.fadeOut}" step="0.5" min="0">
      <span class="prop-sep"></span>
      <label>X</label><input type="number" id="tp-x" value="${t.x}" step="0.05" min="0" max="1">
      <label>Y</label><input type="number" id="tp-y" value="${t.y}" step="0.05" min="0" max="1">
      <label>Size</label><input type="number" id="tp-size" value="${t.fontSize}" step="4" min="8">
      <label>Font</label><input type="text" id="tp-font" value="${this.escHtml(t.fontFamily)}">
      <label>Color</label><input type="color" id="tp-color" value="${t.color}">
      <label>Align</label>
      <select id="tp-align">
        <option value="left" ${t.align === 'left' ? 'selected' : ''}>Left</option>
        <option value="center" ${t.align === 'center' ? 'selected' : ''}>Center</option>
        <option value="right" ${t.align === 'right' ? 'selected' : ''}>Right</option>
      </select>
      <label>Shadow</label><input type="checkbox" id="tp-shadow" ${t.shadow ? 'checked' : ''} style="width:auto">
      <span class="prop-sep"></span>
      <label>Effect</label>
      <select id="tp-effect">
        <option value="none" ${(t.effect || 'none') === 'none' ? 'selected' : ''}>None</option>
        <option value="sine" ${t.effect === 'sine' ? 'selected' : ''}>Sine Wave</option>
        <option value="circle" ${t.effect === 'circle' ? 'selected' : ''}>Circle</option>
        <option value="pulse" ${t.effect === 'pulse' ? 'selected' : ''}>Pulse</option>
      </select>
      <label>Speed</label><input type="number" id="tp-espeed" value="${t.effectSpeed ?? 1}" step="0.25" min="0.1">
      <label>Amount</label><input type="number" id="tp-eamt" value="${t.effectAmount ?? 20}" step="1">
    `;

    const bind = (id: string, apply: (val: string) => void) => {
      this.propsEl.querySelector(`#${id}`)?.addEventListener('change', (e) => {
        const el = e.target as HTMLInputElement;
        apply(el.type === 'checkbox' ? String(el.checked) : el.value);
        this.refresh();
      });
    };

    bind('tp-text', v => { t.text = v; });
    bind('tp-start', v => { t.startBeat = parseFloat(v); });
    bind('tp-end', v => { t.endBeat = parseFloat(v); });
    bind('tp-fi', v => { t.fadeIn = parseFloat(v); });
    bind('tp-fo', v => { t.fadeOut = parseFloat(v); });
    bind('tp-x', v => { t.x = parseFloat(v); });
    bind('tp-y', v => { t.y = parseFloat(v); });
    bind('tp-size', v => { t.fontSize = parseFloat(v); });
    bind('tp-font', v => { t.fontFamily = v; });
    bind('tp-color', v => { t.color = v; });
    bind('tp-align', v => { t.align = v as 'left' | 'center' | 'right'; });
    bind('tp-shadow', v => { t.shadow = v === 'true'; });
    bind('tp-effect', v => { t.effect = v as import('../sequence').TextEffect; });
    bind('tp-espeed', v => { t.effectSpeed = parseFloat(v); });
    bind('tp-eamt', v => { t.effectAmount = parseFloat(v); });
  }

  private renderImageProps() {
    const img = imageOverlays[this.selectedIndex];
    if (!img) { this.propsEl.innerHTML = '<span style="color:#666">No image layer selected</span>'; return; }

    const srcPreview = img.src.startsWith('data:') ? '(embedded)' : img.src;

    this.propsEl.innerHTML = `
      <span class="prop-name" style="color:${IMAGE_COLOR}">Image Layer</span>
      <label>Src</label><span style="color:#888;font-size:10px;max-width:100px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${this.escHtml(srcPreview)}</span>
      <button id="ip-change" style="background:#222;color:#aaa;border:1px solid #444;padding:2px 6px;cursor:pointer;font-size:10px;font-family:inherit">Change\u2026</button>
      <span class="prop-sep"></span>
      <label>Start</label><input type="number" id="ip-start" value="${img.startBeat}" step="1" min="0">
      <label>End</label><input type="number" id="ip-end" value="${img.endBeat}" step="1" min="0">
      <label>FadeIn</label><input type="number" id="ip-fi" value="${img.fadeIn}" step="0.5" min="0">
      <label>FadeOut</label><input type="number" id="ip-fo" value="${img.fadeOut}" step="0.5" min="0">
      <span class="prop-sep"></span>
      <label>X</label><input type="number" id="ip-x" value="${img.x}" step="0.05" min="0" max="1">
      <label>Y</label><input type="number" id="ip-y" value="${img.y}" step="0.05" min="0" max="1">
      <label>Scale</label><input type="number" id="ip-scale" value="${img.scale}" step="0.1" min="0.01">
      <label>Opacity</label><input type="number" id="ip-opacity" value="${img.opacity}" step="0.1" min="0" max="1">
    `;

    const bind = (id: string, apply: (val: string) => void) => {
      this.propsEl.querySelector(`#${id}`)?.addEventListener('change', (e) => {
        apply((e.target as HTMLInputElement).value);
        this.refresh();
      });
    };

    bind('ip-start', v => { img.startBeat = parseFloat(v); });
    bind('ip-end', v => { img.endBeat = parseFloat(v); });
    bind('ip-fi', v => { img.fadeIn = parseFloat(v); });
    bind('ip-fo', v => { img.fadeOut = parseFloat(v); });
    bind('ip-x', v => { img.x = parseFloat(v); });
    bind('ip-y', v => { img.y = parseFloat(v); });
    bind('ip-scale', v => { img.scale = parseFloat(v); });
    bind('ip-opacity', v => { img.opacity = parseFloat(v); });

    this.propsEl.querySelector('#ip-change')?.addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png,image/webp,image/gif,image/svg+xml';
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          img.src = reader.result as string;
          this.refresh();
        };
        reader.readAsDataURL(file);
      });
      input.click();
    });
  }

  // ── Mouse interaction ────────────────────────────────

  private onMouseDown(e: MouseEvent) {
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
    this.renderSidebar();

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

  private onMouseMove(e: MouseEvent) {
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
        item.endBeat = Math.min(TOTAL_BEATS, Math.max(beat, item.startBeat + item.fadeOut + 1));
        break;
      case 'fadeIn':
        item.fadeIn = Math.max(0, Math.min(beat - item.startBeat, item.endBeat - item.startBeat - item.fadeOut));
        break;
      case 'fadeOut':
        item.fadeOut = Math.max(0, Math.min(item.endBeat - beat, item.endBeat - item.startBeat - item.fadeIn));
        break;
    }

    this.notifyChange();
    this.paintTimeline();
    this.renderProps();
  }

  // ── Export ────────────────────────────────────────────

  private exportToConsole() {
    const data = {
      scenes: scenes.map(s => ({ ...s })),
      sceneGroups: sceneGroups.map(g => ({ ...g })),
      textOverlays: textOverlays.map(t => ({ ...t })),
      imageOverlays: imageOverlays.map(i => ({
        ...i,
        src: i.src.startsWith('data:') ? `(${Math.round(i.src.length / 1024)}KB embedded)` : i.src,
      })),
    };

    console.log('\u2550\u2550\u2550 SYNC EXPORT \u2550\u2550\u2550');
    console.log(JSON.stringify(data, null, 2));

    let ts = '// \u2500\u2500 Auto-generated scene + overlay config \u2500\u2500\n\n';
    ts += `export const scenes: SceneConfig[] = ${JSON.stringify(scenes, null, 2)};\n\n`;
    ts += `export const sceneGroups: SceneGroup[] = ${JSON.stringify(sceneGroups, null, 2)};\n\n`;
    ts += `export const textOverlays: TextOverlay[] = ${JSON.stringify(textOverlays, null, 2)};\n\n`;
    ts += `// Image overlays contain embedded data URLs \u2014 export separately if needed\n`;
    ts += `export const imageOverlays: ImageOverlay[] = ${JSON.stringify(
      imageOverlays.map(i => ({ ...i, src: i.src.startsWith('data:') ? '/* DATA URL */' : i.src })),
      null, 2,
    )};\n`;
    console.log(ts);
  }
}
