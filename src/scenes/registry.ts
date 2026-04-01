/* ═══════════════════════════════════════════════════════
   SCENE REGISTRY — Loads and registers all shader scenes.
   Each scene is a standalone .glsl file with a `scene()` function.
   ═══════════════════════════════════════════════════════ */

import type { Renderer } from '../renderer/renderer';
import type { Timeline } from '../core/timeline';

// Import scene shaders
import plasmaShader from '../shaders/scenes/plasma.glsl?raw';
import tunnelShader from '../shaders/scenes/tunnel.glsl?raw';
import metaballsShader from '../shaders/scenes/metaballs.glsl?raw';
import cloudsShader from '../shaders/scenes/clouds.glsl?raw';
import prismShader from '../shaders/scenes/prism.glsl?raw';

export interface SceneEntry {
  name: string;
  shader: string;
  startBeat: number;
  endBeat: number;
  fadeIn: number;
  fadeOut: number;
}

/** Default demo scene configuration */
export const DEFAULT_SCENES: SceneEntry[] = [
  { name: 'Plasma',    shader: plasmaShader,    startBeat: 0,   endBeat: 52,  fadeIn: 4, fadeOut: 8 },
  { name: 'Tunnel',    shader: tunnelShader,     startBeat: 44,  endBeat: 100, fadeIn: 8, fadeOut: 8 },
  { name: 'Metaballs', shader: metaballsShader,  startBeat: 92,  endBeat: 148, fadeIn: 8, fadeOut: 8 },
  { name: 'Prism',     shader: prismShader,      startBeat: 140, endBeat: 196, fadeIn: 8, fadeOut: 8 },
  { name: 'Clouds',    shader: cloudsShader,     startBeat: 188, endBeat: 240, fadeIn: 8, fadeOut: 4 },
];

/** Register all scenes with the renderer and timeline */
export function registerScenes(renderer: Renderer, timeline: Timeline, scenes: SceneEntry[] = DEFAULT_SCENES): void {
  for (const entry of scenes) {
    renderer.addScene(entry.name, entry.shader);
    timeline.addScene({
      name: entry.name,
      startBeat: entry.startBeat,
      endBeat: entry.endBeat,
      fadeIn: entry.fadeIn,
      fadeOut: entry.fadeOut,
      shader: entry.name,
    });
  }
}
