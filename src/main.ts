/* ═══════════════════════════════════════════════════════
   TG-26 WEBDEMO — Entry point
   
   Flow: Project Launcher → Start Overlay (audio click) → Demo
   
   Architecture:
     core/     — Timeline, types, uniform parser, project
     audio/    — File playback + synth + FFT analysis
     renderer/ — Multi-pass WebGL renderer
     text/     — Demoscene scrollers & text effects
     scenes/   — Scene registry + shader sources
     editor/   — IDE (timeline, shader editor, debug)
   ═══════════════════════════════════════════════════════ */

import { AudioEngine } from './audio/engine';
import { Renderer } from './renderer/renderer';
import { Timeline } from './core/timeline';
import { TextSystem } from './text/text-system';
import { registerScenes, DEFAULT_SCENES } from './scenes/registry';
import { saveProjectToStorage } from './core/project';
import { ProjectLauncher } from './editor/launcher';
import type { DemoProject, SyncData } from './core/types';

// ── Editor (dev-only, tree-shaken in production) ──────

let editor: import('./editor/editor').Editor | null = null;

if (import.meta.env.DEV) {
  import('./editor/editor.css');
}

// ── Elements ──────────────────────────────────────────

const overlay = document.getElementById('start-overlay')!;
const projectNameEl = document.getElementById('start-project-name')!;
const canvas = document.getElementById('canvas') as HTMLCanvasElement;

// ── Boot: Launcher → Start overlay → Demo ─────────────

async function boot(): Promise<void> {
  // 1. Show launcher — wait for user to pick or create a project
  const launcher = new ProjectLauncher();
  const { project, projectId } = await launcher.show();

  // 2. Show start overlay (needed for AudioContext activation)
  projectNameEl.textContent = project.name;
  overlay.style.display = 'flex';

  // 3. Wait for click to start
  await new Promise<void>(resolve => {
    overlay.addEventListener('click', () => {
      overlay.style.display = 'none';
      resolve();
    }, { once: true });
  });

  // 4. Start the demo with the selected project
  await startDemo(project, projectId);
}

async function startDemo(project: DemoProject, projectId: string): Promise<void> {
  const bpm = project.timeline.bpm;
  const totalBeats = project.timeline.totalBeats;

  // 1. Audio
  const audio = new AudioEngine(project.audioSrc, bpm);
  await audio.start();

  // 2. Timeline
  const timeline = new Timeline(bpm, totalBeats);

  // 3. Renderer
  const renderer = new Renderer(canvas, timeline);

  // 4. Register scenes — use project timeline scenes if they exist, otherwise default
  if (project.timeline.scenes.length > 0) {
    // Map scene names back to shader sources from the built-in library
    const shaderMap = new Map(DEFAULT_SCENES.map(s => [s.name, s.shader]));
    const entries = project.timeline.scenes.map(s => ({
      name: s.name,
      shader: shaderMap.get(s.name) ?? shaderMap.get(s.shader ?? '') ?? DEFAULT_SCENES[0].shader,
      startBeat: s.startBeat,
      endBeat: s.endBeat,
      fadeIn: s.fadeIn,
      fadeOut: s.fadeOut,
    }));
    registerScenes(renderer, timeline, entries);
  } else {
    registerScenes(renderer, timeline);
  }

  // 5. Text system
  const textSystem = new TextSystem(document.body, totalBeats);
  textSystem.layers = project.textLayers;
  textSystem.scrollers = project.scrollerLayers;

  // 6. Editor (dev mode only)
  if (import.meta.env.DEV) {
    const { Editor } = await import('./editor/editor');
    editor = new Editor(renderer, timeline, project.textLayers, project.scrollerLayers, project.imageLayers);
    editor.setAudio(audio);

    // Auto-save project on Ctrl+Shift+S
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'S') {
        e.preventDefault();
        saveProjectToStorage(project, projectId);
        console.log('[project] saved:', project.name);
      }
    });
  }

  // 7. Render loop
  const loop = () => {
    const sync: SyncData = audio.getSync();
    renderer.render(sync);
    textSystem.render(sync);
    editor?.update(sync);
    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
}

boot();
