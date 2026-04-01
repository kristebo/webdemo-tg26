/* ═══════════════════════════════════════════════════════
   DEV TOOLS – Entry point for sync editor
   Toggle with F2 key. Only imported in dev mode.
   ═══════════════════════════════════════════════════════ */

import { SyncEditor } from './sync-editor';
import type { SyncData, AudioEngine } from '../audio';
import '../styles/devtools.css';

export class DevTools {
  private container!: HTMLDivElement;
  private syncEditor: SyncEditor;
  private visible = false;
  private onChangeCallback: (() => void) | null = null;
  private audio: AudioEngine | null = null;
  private muted = false;
  private muteBtn!: HTMLButtonElement;
  private pauseBtn!: HTMLButtonElement;

  constructor() {
    this.syncEditor = new SyncEditor();

    this.createContainer();
    this.setupKeybindings();

    this.syncEditor.onChange(() => this.onChangeCallback?.());
  }

  setAudio(audio: AudioEngine) {
    this.audio = audio;
  }

  onChange(cb: () => void) {
    this.onChangeCallback = cb;
  }

  update(sync: SyncData) {
    if (this.visible) {
      this.syncEditor.updatePlayhead(sync.beat);
    }
  }

  private createContainer() {
    this.container = document.createElement('div');
    this.container.id = 'devtools-container';

    this.container.innerHTML = `
      <div id="devtools-tabs">
        <button data-tab="sync" class="active">SYNC EDITOR</button>
        <button data-action="pause" title="Pause/Resume (Space)">⏸ PAUSE</button>
        <button data-action="mute" title="Mute/Unmute (M)">🔊 MUTE</button>
        <button class="close-btn" data-action="close">✕ CLOSE (F2)</button>
      </div>
      <div id="devtools-content"></div>
    `;

    document.body.appendChild(this.container);

    // Hint
    const hint = document.createElement('div');
    hint.id = 'devtools-hint';
    hint.textContent = 'F2: Dev Tools';
    document.body.appendChild(hint);

    this.container.querySelector('[data-action="close"]')!.addEventListener('click', () => {
      this.toggle();
    });

    // Pause button
    this.pauseBtn = this.container.querySelector('[data-action="pause"]') as HTMLButtonElement;
    this.pauseBtn.addEventListener('click', () => this.togglePause());

    // Mute button
    this.muteBtn = this.container.querySelector('[data-action="mute"]') as HTMLButtonElement;
    this.muteBtn.addEventListener('click', () => this.toggleMute());

    // Show sync editor by default
    const content = this.container.querySelector('#devtools-content')!;
    content.appendChild(this.syncEditor.element);
  }

  private toggle() {
    if (this.visible) {
      this.container.classList.remove('visible');
      this.visible = false;
    } else {
      this.container.classList.add('visible');
      this.visible = true;
    }
  }

  private togglePause() {
    if (!this.audio) return;
    this.audio.togglePause();
    this.pauseBtn.textContent = this.audio.paused ? '▶ PLAY' : '⏸ PAUSE';
  }

  private toggleMute() {
    if (!this.audio) return;
    this.muted = !this.muted;
    this.audio.setVolume(this.muted ? 0 : 1);
    this.muteBtn.textContent = this.muted ? '🔇 UNMUTE' : '🔊 MUTE';
  }

  private setupKeybindings() {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        this.toggle();
      }
      if (e.key === ' ' && this.visible) {
        e.preventDefault();
        this.togglePause();
      }
      if (e.key === 'm' && this.visible) {
        this.toggleMute();
      }
    });
  }
}
