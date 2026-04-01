/* ═══════════════════════════════════════════════════════
   PROJECT — State container for a complete demo project.
   Handles save/load (JSON), localStorage persistence,
   defaults, and undo.
   ═══════════════════════════════════════════════════════ */

import type { DemoProject, TextLayer, ScrollerLayer, ImageLayer, RenderPass } from './types';

const DEFAULT_BPM = 160;
const DEFAULT_BEATS = 240;
const STORAGE_PREFIX = 'tg26_project_';
const STORAGE_INDEX = 'tg26_projects';

export function createDefaultProject(name = 'Untitled Demo'): DemoProject {
  return {
    name,
    version: 1,
    timeline: {
      bpm: DEFAULT_BPM,
      totalBeats: DEFAULT_BEATS,
      scenes: [],
      cuePoints: [],
      loopStart: 0,
      loopEnd: DEFAULT_BEATS,
      loopEnabled: true,
    },
    textLayers: [],
    scrollerLayers: [],
    imageLayers: [],
    postPasses: [],
    audioSrc: '/audio/track.mp3',
  };
}

/** Serialize project to JSON string */
export function saveProject(project: DemoProject): string {
  const clone = structuredClone(project);
  for (const img of clone.imageLayers) {
    if (img.src.startsWith('data:') && img.src.length > 1000) {
      img.src = `/* ${Math.round(img.src.length / 1024)}KB embedded */`;
    }
  }
  return JSON.stringify(clone, null, 2);
}

/** Load project from JSON string */
export function loadProject(json: string): DemoProject {
  const data = JSON.parse(json) as DemoProject;
  if (!data.timeline || !Array.isArray(data.timeline.scenes)) {
    throw new Error('Invalid project file');
  }
  return data;
}

// ── localStorage persistence ──────────────────────────

export interface ProjectMeta {
  id: string;
  name: string;
  modified: number; // unix timestamp ms
}

function getProjectIndex(): ProjectMeta[] {
  try {
    const raw = localStorage.getItem(STORAGE_INDEX);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function setProjectIndex(index: ProjectMeta[]): void {
  localStorage.setItem(STORAGE_INDEX, JSON.stringify(index));
}

/** List all saved projects */
export function listProjects(): ProjectMeta[] {
  return getProjectIndex().sort((a, b) => b.modified - a.modified);
}

/** Save project to localStorage */
export function saveProjectToStorage(project: DemoProject, id?: string): string {
  const projectId = id || `proj_${Date.now()}`;
  const json = JSON.stringify(project);
  localStorage.setItem(STORAGE_PREFIX + projectId, json);

  const index = getProjectIndex();
  const existing = index.find(p => p.id === projectId);
  if (existing) {
    existing.name = project.name;
    existing.modified = Date.now();
  } else {
    index.push({ id: projectId, name: project.name, modified: Date.now() });
  }
  setProjectIndex(index);

  return projectId;
}

/** Load project from localStorage */
export function loadProjectFromStorage(id: string): DemoProject | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + id);
    if (!raw) return null;
    return JSON.parse(raw) as DemoProject;
  } catch {
    return null;
  }
}

/** Delete project from localStorage */
export function deleteProjectFromStorage(id: string): void {
  localStorage.removeItem(STORAGE_PREFIX + id);
  const index = getProjectIndex().filter(p => p.id !== id);
  setProjectIndex(index);
}

/** Import project from a JSON file (File input) */
export function importProjectFromFile(file: File): Promise<DemoProject> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const project = loadProject(reader.result as string);
        resolve(project);
      } catch (e) {
        reject(e);
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

/** Export project as a downloadable JSON file */
export function exportProjectToFile(project: DemoProject): void {
  const json = saveProject(project);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${project.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.demo.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Undo/Redo ─────────────────────────────────────────

export class UndoStack {
  private stack: string[] = [];
  private pointer = -1;
  private maxSize = 50;

  push(state: DemoProject): void {
    const json = JSON.stringify(state);
    // Don't push if identical to current
    if (this.pointer >= 0 && this.stack[this.pointer] === json) return;

    this.pointer++;
    this.stack.length = this.pointer; // truncate redo history
    this.stack.push(json);

    if (this.stack.length > this.maxSize) {
      this.stack.shift();
      this.pointer--;
    }
  }

  undo(): DemoProject | null {
    if (this.pointer <= 0) return null;
    this.pointer--;
    return JSON.parse(this.stack[this.pointer]);
  }

  redo(): DemoProject | null {
    if (this.pointer >= this.stack.length - 1) return null;
    this.pointer++;
    return JSON.parse(this.stack[this.pointer]);
  }

  get canUndo(): boolean { return this.pointer > 0; }
  get canRedo(): boolean { return this.pointer < this.stack.length - 1; }
}
