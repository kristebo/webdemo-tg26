/* ═══════════════════════════════════════════════════════
   EDITOR — Main editor UI container.
   Orchestrates: shader editor, timeline, debug panel.
   Toggle with F2. Dev-mode only (tree-shaken in prod).
   ═══════════════════════════════════════════════════════ */

import type { Timeline } from '../core/timeline';
import type { Renderer } from '../renderer/renderer';
import type { AudioEngine } from '../audio/engine';
import type { TextLayer, ScrollerLayer, ImageLayer, SyncData } from '../core/types';

import { ShaderEditor } from './shader-editor';
import { TimelineEditor } from './timeline-editor';
import { DebugPanel } from './debug-panel';

export class Editor {
  private container!: HTMLDivElement;
  private shaderEditor: ShaderEditor | null = null;
  private timelineEditor: TimelineEditor | null = null;
  private debugPanel: DebugPanel | null = null;
  private visible = false;
  private audio: AudioEngine | null = null;
  private muted = false;
  private activeTab: 'timeline' | 'shader' | 'debug' = 'timeline';

  constructor(
    private renderer: Renderer,
    private timeline: Timeline,
    private textLayers: TextLayer[],
    private scrollerLayers: ScrollerLayer[],
    private imageLayers: ImageLayer[],
  ) {
    this.createUI();
    this.setupKeybindings();
  }

  setAudio(audio: AudioEngine): void {
    this.audio = audio;
    this.timelineEditor?.setAudio(audio);
  }

  update(sync: SyncData): void {
    if (!this.visible) return;
    this.timelineEditor?.updatePlayhead(sync.beat);
    this.debugPanel?.update(sync);
  }

  private createUI(): void {
    this.container = document.createElement('div');
    this.container.id = 'editor-container';
    this.container.innerHTML = `
      <div id="editor-tabs">
        <button data-tab="timeline" class="active">TIMELINE</button>
        <button data-tab="shader">SHADER</button>
        <button data-tab="debug">DEBUG</button>
        <span class="tab-spacer"></span>
        <button data-action="pause" title="Space">⏸ PAUSE</button>
        <button data-action="mute" title="M">🔊 MUTE</button>
        <button class="close-btn" data-action="close" title="F2">✕</button>
      </div>
      <div id="editor-content">
        <div id="tab-timeline"></div>
        <div id="tab-shader" style="display:none"></div>
        <div id="tab-debug" style="display:none"></div>
      </div>
    `;
    document.body.appendChild(this.container);

    // Hint
    const hint = document.createElement('div');
    hint.id = 'editor-hint';
    hint.textContent = 'F2: Editor';
    document.body.appendChild(hint);

    // Create sub-editors
    this.timelineEditor = new TimelineEditor(
      this.container.querySelector('#tab-timeline')!,
      this.timeline,
      this.textLayers,
      this.scrollerLayers,
      this.imageLayers,
    );

    this.shaderEditor = new ShaderEditor(
      this.container.querySelector('#tab-shader')!,
      this.renderer,
    );

    this.debugPanel = new DebugPanel(
      this.container.querySelector('#tab-debug')!,
    );

    // Tab switching
    this.container.querySelectorAll('#editor-tabs button[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = (btn as HTMLElement).dataset.tab as typeof this.activeTab;
        this.switchTab(tab);
      });
    });

    // Controls
    this.container.querySelector('[data-action="close"]')!.addEventListener('click', () => this.toggle());
    this.container.querySelector('[data-action="pause"]')!.addEventListener('click', () => this.togglePause());
    this.container.querySelector('[data-action="mute"]')!.addEventListener('click', () => this.toggleMute());
  }

  private switchTab(tab: typeof this.activeTab): void {
    this.activeTab = tab;
    this.container.querySelectorAll('#editor-tabs button[data-tab]').forEach(btn => {
      btn.classList.toggle('active', (btn as HTMLElement).dataset.tab === tab);
    });
    const timeline = this.container.querySelector('#tab-timeline') as HTMLElement;
    const shader = this.container.querySelector('#tab-shader') as HTMLElement;
    const debug = this.container.querySelector('#tab-debug') as HTMLElement;
    timeline.style.display = tab === 'timeline' ? '' : 'none';
    shader.style.display = tab === 'shader' ? '' : 'none';
    debug.style.display = tab === 'debug' ? '' : 'none';

    if (tab === 'shader') this.shaderEditor?.refresh();
    if (tab === 'debug') this.debugPanel?.toggle();
  }

  toggle(): void {
    this.visible = !this.visible;
    this.container.classList.toggle('visible', this.visible);
    if (this.visible && this.activeTab === 'debug') {
      this.debugPanel?.toggle();
    }
  }

  private togglePause(): void {
    if (!this.audio) return;
    this.audio.togglePause();
    const btn = this.container.querySelector('[data-action="pause"]')!;
    btn.textContent = this.audio.paused ? '▶ PLAY' : '⏸ PAUSE';
  }

  private toggleMute(): void {
    if (!this.audio) return;
    this.muted = !this.muted;
    this.audio.setVolume(this.muted ? 0 : 1);
    const btn = this.container.querySelector('[data-action="mute"]')!;
    btn.textContent = this.muted ? '🔇 UNMUTE' : '🔊 MUTE';
  }

  private setupKeybindings(): void {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'F2') { e.preventDefault(); this.toggle(); }
      if (this.visible) {
        if (e.key === ' ') { e.preventDefault(); this.togglePause(); }
        if (e.key === 'm') this.toggleMute();
      }
    });
  }
}
