/* ═══════════════════════════════════════════════════════
   PROJECT LAUNCHER — Start screen for creating, opening,
   importing, or deleting demo projects.
   
   Flow: Launcher → (select project) → Audio click → Demo runs
   ═══════════════════════════════════════════════════════ */

import type { DemoProject } from '../core/types';
import {
  createDefaultProject,
  listProjects,
  loadProjectFromStorage,
  saveProjectToStorage,
  deleteProjectFromStorage,
  importProjectFromFile,
} from '../core/project';
import { DEFAULT_SCENES } from '../scenes/registry';

export type LauncherResult = {
  project: DemoProject;
  projectId: string;
  isNew: boolean;
};

export class ProjectLauncher {
  private el: HTMLDivElement;
  private listEl!: HTMLDivElement;
  private resolve: ((result: LauncherResult) => void) | null = null;

  constructor() {
    this.el = document.getElementById('launcher') as HTMLDivElement;
    this.el.innerHTML = `
      <div class="launcher-inner">
        <div class="launcher-header">
          <div class="launcher-logo">TG-26</div>
          <div class="launcher-sub">WEBDEMO ENGINE</div>
        </div>

        <div class="launcher-actions">
          <button id="launcher-new" class="launcher-btn primary">
            <span class="btn-icon">+</span>
            <span>Nytt prosjekt</span>
          </button>
          <button id="launcher-import" class="launcher-btn">
            <span class="btn-icon">↑</span>
            <span>Importer .json</span>
          </button>
        </div>

        <div class="launcher-divider">
          <span>ELLER ÅPNE ET EKSISTERENDE</span>
        </div>

        <div id="launcher-list" class="launcher-list"></div>

        <div class="launcher-footer">
          Vite + TypeScript + WebGL + GLSL
        </div>
      </div>
    `;

    this.listEl = this.el.querySelector('#launcher-list')!;

    this.el.querySelector('#launcher-new')!.addEventListener('click', () => this.onNewProject());
    this.el.querySelector('#launcher-import')!.addEventListener('click', () => this.onImport());

    this.renderProjectList();
  }

  /** Show the launcher and wait for user selection. Returns the chosen project. */
  show(): Promise<LauncherResult> {
    this.el.style.display = 'flex';
    this.renderProjectList();
    return new Promise(resolve => { this.resolve = resolve; });
  }

  private hide(): void {
    this.el.style.display = 'none';
  }

  private finish(result: LauncherResult): void {
    this.hide();
    this.resolve?.(result);
    this.resolve = null;
  }

  // ── New project ─────────────────────────────────────

  private onNewProject(): void {
    const name = prompt('Prosjektnavn:', 'Ny Demo');
    if (!name) return;

    const project = createDefaultProject(name);
    // Populate with default scenes so the project isn't empty
    for (const scene of DEFAULT_SCENES) {
      project.timeline.scenes.push({
        name: scene.name,
        startBeat: scene.startBeat,
        endBeat: scene.endBeat,
        fadeIn: scene.fadeIn,
        fadeOut: scene.fadeOut,
        shader: scene.name,
      });
    }

    const id = saveProjectToStorage(project);

    this.finish({ project, projectId: id, isNew: true });
  }

  // ── Import from file ────────────────────────────────

  private onImport(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.demo.json';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const project = await importProjectFromFile(file);
        const id = saveProjectToStorage(project);
        this.finish({ project, projectId: id, isNew: false });
      } catch (e) {
        alert('Kunne ikke laste prosjektfil: ' + (e instanceof Error ? e.message : e));
      }
    });
    input.click();
  }

  // ── Project list ────────────────────────────────────

  private renderProjectList(): void {
    const projects = listProjects();

    if (projects.length === 0) {
      this.listEl.innerHTML = `<div class="launcher-empty">Ingen lagrede prosjekter</div>`;
      return;
    }

    this.listEl.innerHTML = projects.map(p => {
      const date = new Date(p.modified);
      const dateStr = date.toLocaleDateString('nb-NO', { day: '2-digit', month: 'short', year: 'numeric' })
        + ' ' + date.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' });

      return `
        <div class="launcher-project" data-id="${p.id}">
          <div class="project-info">
            <div class="project-name">${this.esc(p.name)}</div>
            <div class="project-date">${dateStr}</div>
          </div>
          <div class="project-actions">
            <button class="project-open" data-id="${p.id}" title="Åpne">▶</button>
            <button class="project-delete" data-id="${p.id}" title="Slett">✕</button>
          </div>
        </div>
      `;
    }).join('');

    // Open buttons
    this.listEl.querySelectorAll('.project-open').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onOpen((btn as HTMLElement).dataset.id!);
      });
    });

    // Delete buttons
    this.listEl.querySelectorAll('.project-delete').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onDelete((btn as HTMLElement).dataset.id!);
      });
    });

    // Click row to open
    this.listEl.querySelectorAll('.launcher-project').forEach(row => {
      row.addEventListener('click', () => {
        this.onOpen((row as HTMLElement).dataset.id!);
      });
    });
  }

  private onOpen(id: string): void {
    const project = loadProjectFromStorage(id);
    if (!project) {
      alert('Kunne ikke laste prosjekt');
      return;
    }
    this.finish({ project, projectId: id, isNew: false });
  }

  private onDelete(id: string): void {
    const projects = listProjects();
    const proj = projects.find(p => p.id === id);
    if (!proj) return;
    if (!confirm(`Slett "${proj.name}"?`)) return;

    deleteProjectFromStorage(id);
    this.renderProjectList();
  }

  private esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
