// ─── Post-processing effects ──────────────────────────

vec3 vignette(vec3 col, vec2 uv) {
  float v = 1.0 - dot(uv * 0.7, uv * 0.7);
  return col * smoothstep(0.0, 1.0, v);
}

vec3 scanlines(vec3 col, vec2 fragCoord) {
  float scan = sin(fragCoord.y * 3.0) * 0.04;
  return col - scan;
}

vec3 crtCurve(vec2 uv, vec3 col) {
  vec2 curved = uv * 1.05;
  curved = curved * 0.5 + 0.49;
  curved = (curved - 0.5) * 2.0;
  float barrel = dot(curved, curved) * 0.03;
  col *= 1.0 - barrel * 3.0;
  return col;
}

vec3 glitch(vec3 col, vec2 uv, float beat) {
  float glitchStrength = exp(-fract(beat) * 6.0) * 0.3;
  float glitchLine = step(0.98, hash(vec2(floor(uv.y * 40.0), floor(beat))));
  float offset = (hash(vec2(floor(beat * 4.0), floor(uv.y * 20.0))) - 0.5) * glitchStrength * glitchLine;
  col.r = col.r + offset;
  col.b = col.b - offset;
  return col;
}

vec3 chromaticAberration(vec3 col, vec2 uv, sampler2D tex, float amount) {
  vec2 dir = uv - 0.5;
  float d = length(dir) * amount;
  col.r = texture2D(tex, uv + dir * d).r;
  col.b = texture2D(tex, uv - dir * d).b;
  return col;
}

vec3 applyPostFX(vec3 col, vec2 screenUV, vec2 centeredUV, vec2 fragCoord, float time, float beat, float kick, float bass) {
  // Audio-reactive intensity boost
  col *= 1.0 + kick * 0.4 + bass * 0.2;
  col += vec3(0.6, 0.8, 1.0) * 0.05; // subtle high shimmer

  // Bass chromatic shift
  float bassShift = bass * 0.003;
  vec2 shiftUV = centeredUV * bassShift;
  col.r += fbm((centeredUV + shiftUV) * 20.0 + time) * bass * 0.08;
  col.b += fbm((centeredUV - shiftUV) * 20.0 + time) * bass * 0.06;

  // Post effects
  col = vignette(col, centeredUV);
  col = scanlines(col, fragCoord);
  col = crtCurve(centeredUV, col);
  col = glitch(col, centeredUV, beat);

  // Fade in
  col *= smoothstep(0.0, 2.0, time);

  col = clamp(col, 0.0, 1.0);
  return col;
}
