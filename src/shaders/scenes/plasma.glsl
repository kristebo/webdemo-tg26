// ─── Plasma Intro ─────────────────────────────────────
// Classic demoscene plasma with audio-reactive vortex

vec3 scene(vec2 uv, float t, float beat) {
  vec2 p = uv * 3.0;

  float plasma = sin(p.x * 2.0 + t * 0.8)
               + sin(p.y * 3.0 - t * 0.6)
               + sin((p.x + p.y) * 1.5 + t * 0.4)
               + sin(length(p) * 2.5 - t * 1.2);
  plasma *= 0.25;

  float pulse = u_bass * 0.8;
  plasma += pulse;
  p *= 1.0 + u_bass * 0.4;

  vec3 col = demoPalette(plasma + t * 0.05 + u_bass * 0.3);

  // Bass-reactive vortex
  float angle = atan(uv.y, uv.x);
  float radius = length(uv);
  float spiral = sin(angle * 3.0 + radius * (8.0 + u_bass * 6.0) - t * 2.0) * 0.5 + 0.5;
  col += spiral * (0.08 + u_bass * 0.2) * vec3(0.3, 0.5, 1.0);

  // Bass glow from center
  col += exp(-radius * 4.0) * u_bass * vec3(0.8, 0.3, 1.0) * 0.6;

  // Weight-based alpha for blending
  col *= u_weight;

  return col;
}
