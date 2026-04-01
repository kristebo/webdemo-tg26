// ─── Metaballs Peak ───────────────────────────────────
// Heavy metaballs + FBM chaos, kick-reactive

vec3 scene(vec2 uv, float t, float beat) {
  float sum = 0.0;

  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 center = vec2(
      sin(t * 0.7 + fi * 1.3) * 0.6,
      cos(t * 0.5 + fi * 1.7) * 0.6
    );
    center *= 1.0 + u_bass * 1.2;
    float d = length(uv - center);
    float blobSize = 0.02 + u_bass * 0.015;
    sum += blobSize / (d * d + 0.001);
  }

  sum = clamp(sum, 0.0, 3.0);

  vec3 col = demoPalette(sum * 0.15 + t * 0.1 + u_bass * 0.5);
  col *= sum * (0.4 + u_bass * 0.3);

  float warp = fbm(uv * (3.0 + u_bass * 2.0) + t * 0.5) * 0.5;
  col += firePalette(warp + beat * 0.1 + u_bass * 0.3) * warp * (0.6 + u_bass * 0.5);

  col += u_kick * 0.6;

  float r = length(uv);
  float ringBeat = fract(beat);
  float ring = smoothstep(0.02, 0.0, abs(r - ringBeat * 1.5));
  col += ring * vec3(1.0, 0.5, 0.2) * 2.0;

  col *= u_weight;
  return col;
}
