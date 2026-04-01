/* ═══════════════════════════════════════════════════════
   SHADER EDITOR — Inline GLSL editor with:
   - Syntax highlighting (basic)
   - Live preview (hot reload)
   - Auto-generated parameter controls from annotations
   - Error display
   ═══════════════════════════════════════════════════════ */

import type { Renderer, ShaderScene } from '../renderer/renderer';
import type { ParsedUniform } from '../core/types';

export class ShaderEditor {
  private el: HTMLDivElement;
  private textarea!: HTMLTextAreaElement;
  private paramsEl!: HTMLDivElement;
  private errorEl!: HTMLDivElement;
  private sceneSelect!: HTMLSelectElement;
  private renderer: Renderer;
  private activeSceneIndex = 0;
  private recompileTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement, renderer: Renderer) {
    this.renderer = renderer;

    this.el = document.createElement('div');
    this.el.className = 'shader-editor';
    this.el.innerHTML = `
      <div class="se-toolbar">
        <select class="se-scene-select"></select>
        <button class="se-compile">▶ COMPILE (Ctrl+S)</button>
        <span class="se-status"></span>
      </div>
      <div class="se-body">
        <div class="se-code-wrap">
          <textarea class="se-code" spellcheck="false"></textarea>
          <div class="se-error"></div>
        </div>
        <div class="se-params">
          <div class="se-params-title">PARAMETERS</div>
          <div class="se-params-list"></div>
        </div>
      </div>
    `;
    parent.appendChild(this.el);

    this.textarea = this.el.querySelector('.se-code')!;
    this.paramsEl = this.el.querySelector('.se-params-list')!;
    this.errorEl = this.el.querySelector('.se-error')!;
    this.sceneSelect = this.el.querySelector('.se-scene-select')!;

    // Events
    this.el.querySelector('.se-compile')!.addEventListener('click', () => this.compile());

    this.sceneSelect.addEventListener('change', () => {
      this.activeSceneIndex = parseInt(this.sceneSelect.value);
      this.loadScene();
    });

    this.textarea.addEventListener('input', () => {
      // Auto-compile after 1s of no typing
      if (this.recompileTimer) clearTimeout(this.recompileTimer);
      this.recompileTimer = setTimeout(() => this.compile(), 1000);
    });

    // Ctrl+S to compile
    this.textarea.addEventListener('keydown', (e) => {
      if (e.key === 's' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        this.compile();
      }
      // Tab inserts spaces
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = this.textarea.selectionStart;
        const end = this.textarea.selectionEnd;
        this.textarea.value = this.textarea.value.substring(0, start) + '  ' + this.textarea.value.substring(end);
        this.textarea.selectionStart = this.textarea.selectionEnd = start + 2;
      }
    });

    // Listen for compile events
    this.renderer.onCompileError = (name, error) => {
      this.showError(error);
    };
    this.renderer.onCompileSuccess = (name) => {
      this.clearError();
      this.updateParams();
    };

    this.refresh();
  }

  refresh(): void {
    this.updateSceneSelect();
    this.loadScene();
  }

  private updateSceneSelect(): void {
    const scenes = this.renderer.sceneList;
    this.sceneSelect.innerHTML = scenes
      .map((s, i) => `<option value="${i}"${i === this.activeSceneIndex ? ' selected' : ''}>${s.name}</option>`)
      .join('');
  }

  private loadScene(): void {
    const scene = this.renderer.sceneList[this.activeSceneIndex];
    if (!scene) return;
    this.textarea.value = scene.source;
    this.clearError();
    this.updateParams();
  }

  private compile(): void {
    const source = this.textarea.value;
    this.renderer.updateScene(this.activeSceneIndex, source);
  }

  private showError(error: string): void {
    this.errorEl.textContent = error;
    this.errorEl.style.display = 'block';
  }

  private clearError(): void {
    this.errorEl.textContent = '';
    this.errorEl.style.display = 'none';
  }

  // ── Auto-generated parameter controls ───────────────

  private updateParams(): void {
    const scene = this.renderer.sceneList[this.activeSceneIndex];
    if (!scene) { this.paramsEl.innerHTML = ''; return; }

    this.paramsEl.innerHTML = '';

    for (const u of scene.uniforms) {
      const row = document.createElement('div');
      row.className = 'se-param-row';

      const label = document.createElement('label');
      label.textContent = u.label || u.name;

      const control = this.createControl(u, scene);

      row.appendChild(label);
      row.appendChild(control);
      this.paramsEl.appendChild(row);
    }
  }

  private createControl(u: ParsedUniform, scene: ShaderScene): HTMLElement {
    switch (u.type) {
      case 'float':
      case 'int': {
        const wrap = document.createElement('div');
        wrap.className = 'se-slider-wrap';

        const slider = document.createElement('input');
        slider.type = 'range';
        slider.min = String(u.min ?? 0);
        slider.max = String(u.max ?? 1);
        slider.step = String(u.step ?? 0.01);
        slider.value = String(scene.uniformValues.get(u.name) ?? u.value);

        const numInput = document.createElement('input');
        numInput.type = 'number';
        numInput.min = slider.min;
        numInput.max = slider.max;
        numInput.step = slider.step;
        numInput.value = slider.value;

        const update = (val: string) => {
          scene.uniformValues.set(u.name, parseFloat(val));
          slider.value = val;
          numInput.value = val;
        };

        slider.addEventListener('input', () => update(slider.value));
        numInput.addEventListener('change', () => update(numInput.value));

        wrap.appendChild(slider);
        wrap.appendChild(numInput);
        return wrap;
      }

      case 'vec3': {
        // Color picker
        const colorInput = document.createElement('input');
        colorInput.type = 'color';
        const currentVal = (scene.uniformValues.get(u.name) ?? u.value) as number[];
        colorInput.value = rgbToHex(currentVal[0], currentVal[1], currentVal[2]);

        colorInput.addEventListener('input', () => {
          const hex = colorInput.value;
          const r = parseInt(hex.slice(1, 3), 16) / 255;
          const g = parseInt(hex.slice(3, 5), 16) / 255;
          const b = parseInt(hex.slice(5, 7), 16) / 255;
          scene.uniformValues.set(u.name, [r, g, b]);
        });

        return colorInput;
      }

      case 'bool': {
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = (scene.uniformValues.get(u.name) ?? u.value) as boolean;

        checkbox.addEventListener('change', () => {
          scene.uniformValues.set(u.name, checkbox.checked);
        });

        return checkbox;
      }

      default: {
        const span = document.createElement('span');
        span.textContent = `${u.type} (no control)`;
        return span;
      }
    }
  }
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
