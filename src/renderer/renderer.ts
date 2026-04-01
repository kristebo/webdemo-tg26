/* ═══════════════════════════════════════════════════════
   RENDERER — Multi-pass WebGL renderer with dynamic
   shader compilation, texture support, and FBO passes.
   ═══════════════════════════════════════════════════════ */

import type { SyncData, UniformDef, ParsedUniform } from '../core/types';
import type { Timeline } from '../core/timeline';
import { parseUniforms } from '../core/uniform-parser';

// ── GLSL library snippets (shared across all scenes) ──
import libCommon from '../shaders/lib/common.glsl?raw';
import libNoise from '../shaders/lib/noise.glsl?raw';
import libPalette from '../shaders/lib/palette.glsl?raw';

import vertexSrc from '../shaders/vertex.glsl?raw';
import postFxSrc from '../shaders/post/postfx.glsl?raw';

// ── Scene shader interface ────────────────────────────

export interface ShaderScene {
  name: string;
  /** Raw GLSL fragment source (just the scene function body) */
  source: string;
  /** Compiled program (created by renderer) */
  program?: WebGLProgram;
  /** User-defined uniform defs parsed from annotations */
  uniforms: ParsedUniform[];
  /** User-set values for custom uniforms */
  uniformValues: Map<string, number | number[] | boolean>;
  /** Compiled OK? */
  compiled: boolean;
  /** Last compilation error */
  error: string | null;
}

export class Renderer {
  private gl: WebGLRenderingContext;
  private quadBuffer: WebGLBuffer;

  // Scene programs
  private scenes: ShaderScene[] = [];

  // Post-processing
  private postProgram: WebGLProgram | null = null;
  private fboA: { fb: WebGLFramebuffer; tex: WebGLTexture } | null = null;
  private fboB: { fb: WebGLFramebuffer; tex: WebGLTexture } | null = null;

  // Loaded textures
  private textures = new Map<string, WebGLTexture>();

  // Timeline ref
  private timeline: Timeline;

  // Callbacks
  onCompileError: ((scene: string, error: string) => void) | null = null;
  onCompileSuccess: ((scene: string) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, timeline: Timeline) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL not supported');
    this.gl = gl;
    this.timeline = timeline;

    // Fullscreen quad
    const verts = new Float32Array([
      -1, -1,  1, -1,  -1, 1,
      -1,  1,  1, -1,   1, 1,
    ]);
    this.quadBuffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

    // Create FBOs for multi-pass
    this.createFBOs();

    // Compile post-processing
    this.compilePostFX();

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  get gl_(): WebGLRenderingContext { return this.gl; }
  get sceneList(): ShaderScene[] { return this.scenes; }

  // ── Scene management ────────────────────────────────

  /** Add or update a scene shader. Returns index. */
  addScene(name: string, source: string): number {
    const existing = this.scenes.findIndex(s => s.name === name);
    if (existing >= 0) {
      this.updateScene(existing, source);
      return existing;
    }

    const scene: ShaderScene = {
      name,
      source,
      uniforms: [],
      uniformValues: new Map(),
      compiled: false,
      error: null,
    };

    this.scenes.push(scene);
    this.compileScene(this.scenes.length - 1);
    return this.scenes.length - 1;
  }

  /** Hot-reload a scene shader (live coding) */
  updateScene(index: number, source: string): void {
    const scene = this.scenes[index];
    if (!scene) return;
    scene.source = source;
    this.compileScene(index);
  }

  removeScene(index: number): void {
    const scene = this.scenes[index];
    if (scene?.program) {
      this.gl.deleteProgram(scene.program);
    }
    this.scenes.splice(index, 1);
  }

  // ── Shader compilation ──────────────────────────────

  private buildFragmentSource(sceneSource: string): string {
    return `precision highp float;

// ── Built-in uniforms ──
uniform float u_time;
uniform float u_beat;
uniform float u_bar;
uniform float u_phase;
uniform float u_kick;
uniform float u_bass;
uniform float u_mid;
uniform float u_high;
uniform float u_volume;
uniform vec2  u_resolution;

#define PI  3.14159265359
#define TAU 6.28318530718

// ── Library ──
${libCommon}
${libNoise}
${libPalette}

// ── Scene ──
${sceneSource}

// ── Main ──
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
  float t = u_time;
  float beat = u_beat;

  vec3 col = scene(uv, t, beat);
  col = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(col, 1.0);
}
`;
  }

  private compileScene(index: number): void {
    const scene = this.scenes[index];
    if (!scene) return;

    // Clean up old program
    if (scene.program) {
      this.gl.deleteProgram(scene.program);
      scene.program = undefined;
    }

    const fragSrc = this.buildFragmentSource(scene.source);

    try {
      const program = this.createProgram(vertexSrc, fragSrc);
      scene.program = program;
      scene.compiled = true;
      scene.error = null;
      scene.uniforms = parseUniforms(scene.source);
      this.onCompileSuccess?.(scene.name);
    } catch (e) {
      scene.compiled = false;
      scene.error = e instanceof Error ? e.message : String(e);
      this.onCompileError?.(scene.name, scene.error);
    }
  }

  private compilePostFX(): void {
    const fragSrc = `precision highp float;
uniform sampler2D u_texture;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_beat;
uniform float u_kick;
uniform float u_bass;
uniform float u_mid;
uniform float u_high;
uniform float u_volume;

#define PI  3.14159265359
#define TAU 6.28318530718

${libCommon}
${libNoise}
${postFxSrc}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  vec2 centered = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
  vec3 col = texture2D(u_texture, uv).rgb;
  col = applyPostFX(col, uv, centered, gl_FragCoord.xy, u_time, u_beat, u_kick, u_bass);
  gl_FragColor = vec4(col, 1.0);
}
`;
    try {
      this.postProgram = this.createProgram(vertexSrc, fragSrc);
    } catch (e) {
      console.error('Post-FX compile error:', e);
    }
  }

  private createProgram(vSrc: string, fSrc: string): WebGLProgram {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vSrc);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fSrc);

    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error('Link failed: ' + info);
    }

    return program;
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(info || 'Compile failed');
    }
    return shader;
  }

  // ── FBOs (for multi-pass) ───────────────────────────

  private createFBOs(): void {
    this.fboA = this.createFBO();
    this.fboB = this.createFBO();
  }

  private createFBO(): { fb: WebGLFramebuffer; tex: WebGLTexture } {
    const gl = this.gl;
    const canvas = gl.canvas as HTMLCanvasElement;
    const w = canvas.width || 1;
    const h = canvas.height || 1;

    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    return { fb, tex };
  }

  private resizeFBOs(): void {
    const gl = this.gl;
    const canvas = gl.canvas as HTMLCanvasElement;
    const w = canvas.width;
    const h = canvas.height;

    for (const fbo of [this.fboA, this.fboB]) {
      if (!fbo) continue;
      gl.bindTexture(gl.TEXTURE_2D, fbo.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
  }

  // ── Textures ────────────────────────────────────────

  async loadTexture(name: string, src: string): Promise<void> {
    const gl = this.gl;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const tex = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        this.textures.set(name, tex);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = src;
    });
  }

  bindTexture(name: string, unit: number): void {
    const gl = this.gl;
    const tex = this.textures.get(name);
    if (!tex) return;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  }

  // ── Render ──────────────────────────────────────────

  render(sync: SyncData): void {
    const gl = this.gl;
    const weights = this.timeline.getSceneWeightArray(sync.beat);

    // If we have post-processing, render to FBO first
    const usePost = this.postProgram !== null;
    if (usePost && this.fboA) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboA.fb);
    }

    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Enable blending for scene compositing
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    // Render each active scene
    for (let i = 0; i < this.scenes.length; i++) {
      const w = weights[i] ?? 0;
      if (w <= 0.001) continue;

      const scene = this.scenes[i];
      if (!scene.compiled || !scene.program) continue;

      gl.useProgram(scene.program);
      this.bindQuad(scene.program);
      this.setBuiltinUniforms(scene.program, sync, w);
      this.setCustomUniforms(scene.program, scene);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    gl.disable(gl.BLEND);

    // Post-processing pass
    if (usePost && this.postProgram && this.fboA) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(this.postProgram);
      this.bindQuad(this.postProgram);

      const canvas = gl.canvas as HTMLCanvasElement;

      // Bind scene output as texture
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fboA.tex);
      const uTex = gl.getUniformLocation(this.postProgram, 'u_texture');
      gl.uniform1i(uTex, 0);

      const uRes = gl.getUniformLocation(this.postProgram, 'u_resolution');
      gl.uniform2f(uRes, canvas.width, canvas.height);
      const uTime = gl.getUniformLocation(this.postProgram, 'u_time');
      gl.uniform1f(uTime, sync.time);
      const uBeat = gl.getUniformLocation(this.postProgram, 'u_beat');
      gl.uniform1f(uBeat, sync.beat);
      const uKick = gl.getUniformLocation(this.postProgram, 'u_kick');
      gl.uniform1f(uKick, sync.kick);
      const uBass = gl.getUniformLocation(this.postProgram, 'u_bass');
      gl.uniform1f(uBass, sync.fft.bass);
      const uMid = gl.getUniformLocation(this.postProgram, 'u_mid');
      gl.uniform1f(uMid, sync.fft.mid);
      const uHigh = gl.getUniformLocation(this.postProgram, 'u_high');
      gl.uniform1f(uHigh, sync.fft.high);
      const uVolume = gl.getUniformLocation(this.postProgram, 'u_volume');
      gl.uniform1f(uVolume, sync.fft.volume);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  private bindQuad(program: WebGLProgram): void {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    const aPos = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  }

  private setBuiltinUniforms(program: WebGLProgram, sync: SyncData, weight: number): void {
    const gl = this.gl;
    const canvas = gl.canvas as HTMLCanvasElement;

    gl.uniform1f(gl.getUniformLocation(program, 'u_time'), sync.time);
    gl.uniform1f(gl.getUniformLocation(program, 'u_beat'), sync.beat);
    gl.uniform1f(gl.getUniformLocation(program, 'u_bar'), sync.bar);
    gl.uniform1f(gl.getUniformLocation(program, 'u_phase'), sync.phase);
    gl.uniform1f(gl.getUniformLocation(program, 'u_kick'), sync.kick);
    gl.uniform1f(gl.getUniformLocation(program, 'u_bass'), sync.fft.bass);
    gl.uniform1f(gl.getUniformLocation(program, 'u_mid'), sync.fft.mid);
    gl.uniform1f(gl.getUniformLocation(program, 'u_high'), sync.fft.high);
    gl.uniform1f(gl.getUniformLocation(program, 'u_volume'), sync.fft.volume);
    gl.uniform1f(gl.getUniformLocation(program, 'u_weight'), weight);
    gl.uniform2f(gl.getUniformLocation(program, 'u_resolution'), canvas.width, canvas.height);
  }

  private setCustomUniforms(program: WebGLProgram, scene: ShaderScene): void {
    const gl = this.gl;
    for (const u of scene.uniforms) {
      const loc = gl.getUniformLocation(program, u.name);
      if (!loc) continue;

      const val = scene.uniformValues.get(u.name) ?? u.value;

      switch (u.type) {
        case 'float':
          gl.uniform1f(loc, val as number);
          break;
        case 'int':
          gl.uniform1i(loc, val as number);
          break;
        case 'bool':
          gl.uniform1i(loc, (val as boolean) ? 1 : 0);
          break;
        case 'vec2': {
          const v = val as number[];
          gl.uniform2f(loc, v[0], v[1]);
          break;
        }
        case 'vec3': {
          const v = val as number[];
          gl.uniform3f(loc, v[0], v[1], v[2]);
          break;
        }
        case 'vec4': {
          const v = val as number[];
          gl.uniform4f(loc, v[0], v[1], v[2], v[3]);
          break;
        }
      }
    }
  }

  private resize(): void {
    const canvas = this.gl.canvas as HTMLCanvasElement;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    this.gl.viewport(0, 0, canvas.width, canvas.height);
    this.resizeFBOs();
  }
}
