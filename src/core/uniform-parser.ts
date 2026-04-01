/* ═══════════════════════════════════════════════════════
   UNIFORM PARSER — Extracts auto-parameter annotations
   from GLSL source code.
   
   Format:
     uniform float u_intensity; // @range(0,1,0.01) Label
     uniform vec3 u_color;      // @color My Color
     uniform bool u_enabled;    // @toggle Enabled
   ═══════════════════════════════════════════════════════ */

import type { ParsedUniform, UniformType } from './types';

const UNIFORM_RE = /^\s*uniform\s+(float|vec2|vec3|vec4|bool|int)\s+(\w+)\s*;.*$/;
const ANNOTATION_RE = /\/\/\s*@(\w+)(?:\(([^)]*)\))?\s*(.*)?$/;

export function parseUniforms(source: string): ParsedUniform[] {
  const uniforms: ParsedUniform[] = [];
  const lines = source.split('\n');

  // Skip built-in uniforms
  const builtins = new Set([
    'u_time', 'u_beat', 'u_bar', 'u_phase', 'u_kick',
    'u_bass', 'u_mid', 'u_high', 'u_volume', 'u_resolution',
  ]);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(UNIFORM_RE);
    if (!match) continue;

    const type = match[1] as UniformType;
    const name = match[2];

    if (builtins.has(name)) continue;
    // Skip scene weight uniforms (u_scene*)
    if (/^u_scene\d+$/.test(name)) continue;

    const annotation = line.match(ANNOTATION_RE);
    const uniform: ParsedUniform = {
      name,
      type,
      value: getDefault(type),
      line: i + 1,
    };

    if (annotation) {
      const kind = annotation[1];
      const args = annotation[2];
      const label = annotation[3]?.trim();

      if (label) uniform.label = label;

      switch (kind) {
        case 'range': {
          if (args) {
            const [min, max, step] = args.split(',').map(s => parseFloat(s.trim()));
            uniform.min = min ?? 0;
            uniform.max = max ?? 1;
            uniform.step = step ?? 0.01;
          } else {
            uniform.min = 0;
            uniform.max = 1;
            uniform.step = 0.01;
          }
          break;
        }
        case 'color':
          // vec3 treated as color picker
          break;
        case 'toggle':
          uniform.type = 'bool';
          uniform.value = false;
          break;
      }
    }

    uniforms.push(uniform);
  }

  return uniforms;
}

function getDefault(type: UniformType): number | number[] | boolean {
  switch (type) {
    case 'float': return 0;
    case 'int': return 0;
    case 'bool': return false;
    case 'vec2': return [0, 0];
    case 'vec3': return [0, 0, 0];
    case 'vec4': return [0, 0, 0, 1];
  }
}
