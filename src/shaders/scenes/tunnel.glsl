// ─── Tunnel ───────────────────────────────────────────
// Classic retro tunnel with fire palette and audio rings

vec3 scene(vec2 uv, float t, float beat) {
  float angle = atan(uv.y, uv.x);
  float radius = length(uv);

  float camZ = t * 1.5 + sin(t * 0.3) * 0.5;

  float tunnelU = angle / PI;
  float tunnelV = 1.0 / (radius + 0.001) + camZ;

  tunnelU += sin(tunnelV * 0.5 + t) * 0.3;

  float pattern = sin(tunnelU * (8.0 + u_bass * 4.0)) * sin(tunnelV * (4.0 + u_bass * 3.0));
  pattern = smoothstep(0.0, 0.1, abs(pattern));

  float ring = sin(tunnelV * 12.0 - beat * TAU) * 0.5 + 0.5;
  ring = pow(ring, 8.0) * (0.5 + u_mid * 1.5 + u_bass * 1.0);

  vec3 col = firePalette(tunnelU + tunnelV * 0.1 + t * 0.1 + u_bass * 0.4);
  col *= pattern;
  col += ring * vec3(1.0, 0.4, 0.1) * 0.5;

  float bassPush = smoothstep(0.0, 0.3 - u_bass * 0.15, radius);
  col *= bassPush;

  float glow = exp(-radius * (3.0 - u_bass * 1.5));
  col += glow * vec3(0.5, 0.2, 0.8) * (0.5 + u_bass * 1.5 + 0.5 * sin(beat * TAU));

  col *= u_weight;
  return col;
}
