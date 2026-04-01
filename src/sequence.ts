// ── Sequence data ──────────────────────────────────────
// Scene transitions, text overlays, image overlays
// Timing is beat-based (BPM set in audio.ts)

// ── Scene config ──────────────────────────────────────

export interface SceneConfig {
  name: string;
  startBeat: number;
  endBeat: number;
  fadeIn: number;   // beats
  fadeOut: number;   // beats
  group?: string;   // folder/group name (optional)
}

// ── Overlay layers ────────────────────────────────────

export type TextEffect = 'none' | 'sine' | 'circle' | 'pulse';

export interface TextOverlay {
  id: string;
  text: string;
  startBeat: number;
  endBeat: number;
  fadeIn: number;        // beats
  fadeOut: number;       // beats
  x: number;             // 0-1 normalized
  y: number;             // 0-1 normalized
  fontSize: number;      // px at 1080p, scaled
  fontFamily: string;
  color: string;         // CSS color
  align: 'left' | 'center' | 'right';
  shadow: boolean;
  effect: TextEffect;     // text animation effect
  effectSpeed: number;    // animation speed multiplier
  effectAmount: number;   // effect intensity (px for sine, radius for circle, scale for pulse)
}

export interface ImageOverlay {
  id: string;
  src: string;           // data URL or path inside public/
  startBeat: number;
  endBeat: number;
  fadeIn: number;
  fadeOut: number;
  x: number;             // 0-1 normalized center
  y: number;             // 0-1 normalized center
  scale: number;         // 1 = original size relative to canvas height
  opacity: number;       // base opacity 0-1
}

export const textOverlays: TextOverlay[] = [
  {
    id: 't1',
    text: 'TG-26',
    startBeat: 0, endBeat: 12,
    fadeIn: 2, fadeOut: 3,
    x: 0.5, y: 0.35,
    fontSize: 72, fontFamily: 'monospace',
    color: '#ffffff', align: 'center', shadow: true,
    effect: 'pulse', effectSpeed: 2, effectAmount: 0.15,
  },
  {
    id: 't2',
    text: 'WEBDEMO',
    startBeat: 4, endBeat: 14,
    fadeIn: 2, fadeOut: 3,
    x: 0.5, y: 0.55,
    fontSize: 36, fontFamily: 'monospace',
    color: '#00ff88', align: 'center', shadow: true,
    effect: 'sine', effectSpeed: 1.5, effectAmount: 20,
  },
];

export const imageOverlays: ImageOverlay[] = [];

// ── Scene groups ──────────────────────────────────────

export interface SceneGroup {
  name: string;
  collapsed: boolean;
}

export const sceneGroups: SceneGroup[] = [
  { name: 'Default', collapsed: false },
];

export const TOTAL_BEATS = 240;

export const scenes: SceneConfig[] = [
  { name: 'Intro',  startBeat: 0,   endBeat: 52,  fadeIn: 4, fadeOut: 8, group: 'Default' },
  { name: 'Tunnel', startBeat: 44,  endBeat: 100, fadeIn: 8, fadeOut: 8, group: 'Default' },
  { name: 'Peak',   startBeat: 92,  endBeat: 148, fadeIn: 8, fadeOut: 8, group: 'Default' },
  { name: 'Prism',  startBeat: 140, endBeat: 196, fadeIn: 8, fadeOut: 8, group: 'Default' },
  { name: 'Clouds', startBeat: 188, endBeat: 240, fadeIn: 8, fadeOut: 4, group: 'Default' },
];

// Compute scene blend weights for a given beat
export function getSceneWeights(beat: number): [number, number, number, number, number] {
  const loopBeat = ((beat % TOTAL_BEATS) + TOTAL_BEATS) % TOTAL_BEATS;
  const weights: [number, number, number, number, number] = [0, 0, 0, 0, 0];

  for (let i = 0; i < 5; i++) {
    const s = scenes[i];
    if (!s) continue;
    const fadeInEnd = s.startBeat + s.fadeIn;
    const fadeOutStart = s.endBeat - s.fadeOut;

    let w = 0;
    if (loopBeat >= s.startBeat && loopBeat < s.endBeat) {
      w = 1;
      if (loopBeat < fadeInEnd) {
        w = (loopBeat - s.startBeat) / s.fadeIn;
      }
      if (loopBeat >= fadeOutStart) {
        w = (s.endBeat - loopBeat) / s.fadeOut;
      }
    }
    weights[i] = Math.max(0, Math.min(1, w));
  }

  // Normalize
  const total = weights[0] + weights[1] + weights[2] + weights[3] + weights[4] + 0.001;
  weights[0] /= total;
  weights[1] /= total;
  weights[2] /= total;
  weights[3] /= total;
  weights[4] /= total;

  return weights;
}
