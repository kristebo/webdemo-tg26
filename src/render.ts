import vertexSrc from './shaders/vertex.glsl?raw';
import fragmentSrc from './shaders/fragment.glsl?raw';
import type { SyncData } from './audio';
import { getSceneWeights } from './sequence';

export class Renderer {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private uTime: WebGLUniformLocation;
  private uBeat: WebGLUniformLocation;
  private uBar: WebGLUniformLocation;
  private uPhase: WebGLUniformLocation;
  private uKick: WebGLUniformLocation;
  private uBass: WebGLUniformLocation;
  private uMid: WebGLUniformLocation;
  private uHigh: WebGLUniformLocation;
  private uVolume: WebGLUniformLocation;
  private uScene1: WebGLUniformLocation;
  private uScene2: WebGLUniformLocation;
  private uScene3: WebGLUniformLocation;
  private uScene4: WebGLUniformLocation;
  private uScene5: WebGLUniformLocation;
  private uResolution: WebGLUniformLocation;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) throw new Error('WebGL not supported');
    this.gl = gl;

    // Compile shaders
    const vs = this.compileShader(gl.VERTEX_SHADER, vertexSrc);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fragmentSrc);

    // Link program
    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error('Program link failed: ' + gl.getProgramInfoLog(program));
    }
    this.program = program;
    gl.useProgram(program);

    // Fullscreen quad (two triangles)
    const verts = new Float32Array([
      -1, -1,  1, -1,  -1, 1,
      -1,  1,  1, -1,   1, 1,
    ]);
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    // Get uniform locations
    this.uTime = gl.getUniformLocation(program, 'u_time')!;
    this.uBeat = gl.getUniformLocation(program, 'u_beat')!;
    this.uBar = gl.getUniformLocation(program, 'u_bar')!;
    this.uPhase = gl.getUniformLocation(program, 'u_phase')!;
    this.uKick = gl.getUniformLocation(program, 'u_kick')!;
    this.uBass = gl.getUniformLocation(program, 'u_bass')!;
    this.uMid = gl.getUniformLocation(program, 'u_mid')!;
    this.uHigh = gl.getUniformLocation(program, 'u_high')!;
    this.uVolume = gl.getUniformLocation(program, 'u_volume')!;
    this.uScene1 = gl.getUniformLocation(program, 'u_scene1')!;
    this.uScene2 = gl.getUniformLocation(program, 'u_scene2')!;
    this.uScene3 = gl.getUniformLocation(program, 'u_scene3')!;
    this.uScene4 = gl.getUniformLocation(program, 'u_scene4')!;
    this.uScene5 = gl.getUniformLocation(program, 'u_scene5')!;
    this.uResolution = gl.getUniformLocation(program, 'u_resolution')!;

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('Shader compile error: ' + info);
    }
    return shader;
  }

  private resize(): void {
    const canvas = this.gl.canvas as HTMLCanvasElement;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    this.gl.viewport(0, 0, canvas.width, canvas.height);
  }

  render(sync: SyncData): void {
    const gl = this.gl;
    gl.uniform1f(this.uTime, sync.time);
    gl.uniform1f(this.uBeat, sync.beat);
    gl.uniform1f(this.uBar, sync.bar);
    gl.uniform1f(this.uPhase, sync.phase);
    gl.uniform1f(this.uKick, sync.kick);
    gl.uniform1f(this.uBass, sync.fft.bass);
    gl.uniform1f(this.uMid, sync.fft.mid);
    gl.uniform1f(this.uHigh, sync.fft.high);
    gl.uniform1f(this.uVolume, sync.fft.volume);
    const w = getSceneWeights(sync.beat);
    gl.uniform1f(this.uScene1, w[0]);
    gl.uniform1f(this.uScene2, w[1]);
    gl.uniform1f(this.uScene3, w[2]);
    gl.uniform1f(this.uScene4, w[3]);
    gl.uniform1f(this.uScene5, w[4]);
    gl.uniform2f(this.uResolution,
      (gl.canvas as HTMLCanvasElement).width,
      (gl.canvas as HTMLCanvasElement).height
    );
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
}
