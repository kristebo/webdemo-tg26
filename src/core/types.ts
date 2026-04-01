/* ═══════════════════════════════════════════════════════
   CORE TYPES — Shared interfaces for the demo engine
   ═══════════════════════════════════════════════════════ */

// ── Audio / Sync ──────────────────────────────────────

export interface FFTData {
  spectrum: Uint8Array;
  bass: number;      // ~20-150 Hz (0-1)
  mid: number;       // ~150-2000 Hz (0-1)
  high: number;      // ~2000-16000 Hz (0-1)
  kick: number;      // Transient bass spike (0-1)
  volume: number;    // RMS volume (0-1)
}

export interface SyncData {
  time: number;       // seconds since start
  beat: number;       // fractional beat number
  bar: number;        // bar number (beat / 4)
  phase: number;      // 0-1 fractional beat
  kick: number;       // kick envelope
  fft: FFTData;
}

// ── Timeline / Scenes ─────────────────────────────────

export interface SceneConfig {
  name: string;
  startBeat: number;
  endBeat: number;
  fadeIn: number;     // beats
  fadeOut: number;     // beats
  shader: string;     // shader source or ID
  group?: string;
}

export interface CuePoint {
  beat: number;
  label: string;
}

export interface TimelineState {
  totalBeats: number;
  bpm: number;
  scenes: SceneConfig[];
  cuePoints: CuePoint[];
  loopStart: number;
  loopEnd: number;
  loopEnabled: boolean;
}

// ── Uniforms / Parameters ─────────────────────────────

export type UniformType = 'float' | 'vec2' | 'vec3' | 'vec4' | 'bool' | 'int';

export interface UniformDef {
  name: string;
  type: UniformType;
  value: number | number[] | boolean;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
}

export interface ParsedUniform extends UniformDef {
  /** Line number in shader source where this was declared */
  line: number;
}

// ── Text / Scrollers ──────────────────────────────────

export type ScrollDirection = 'left' | 'right' | 'up' | 'down';
export type TextEffect = 'none' | 'sine' | 'circle' | 'pulse' | 'wave' | 'glitch' | 'color-cycle';

export interface TextLayer {
  id: string;
  text: string;
  startBeat: number;
  endBeat: number;
  fadeIn: number;
  fadeOut: number;
  x: number;         // 0-1 normalized
  y: number;         // 0-1 normalized
  fontSize: number;
  fontFamily: string;
  color: string;
  align: 'left' | 'center' | 'right';
  shadow: boolean;
  effect: TextEffect;
  effectSpeed: number;
  effectAmount: number;
}

export interface ScrollerLayer {
  id: string;
  text: string;
  startBeat: number;
  endBeat: number;
  direction: ScrollDirection;
  speed: number;      // pixels per second at 1080p
  y: number;          // 0-1 normalized vertical position
  fontSize: number;
  fontFamily: string;
  color: string;
  loop: boolean;
  effect: TextEffect;
  effectSpeed: number;
  effectAmount: number;
  shadow: boolean;
  glow: boolean;
  glowColor: string;
  glowSize: number;
}

export interface ImageLayer {
  id: string;
  src: string;
  startBeat: number;
  endBeat: number;
  fadeIn: number;
  fadeOut: number;
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

// ── Rendering ─────────────────────────────────────────

export interface RenderPass {
  name: string;
  shader: string;
  enabled: boolean;
  uniforms: UniformDef[];
}

// ── Project ───────────────────────────────────────────

export interface DemoProject {
  name: string;
  version: number;
  timeline: TimelineState;
  textLayers: TextLayer[];
  scrollerLayers: ScrollerLayer[];
  imageLayers: ImageLayer[];
  postPasses: RenderPass[];
  audioSrc: string;
}
