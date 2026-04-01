// ─── Glowing Clouds ──────────────────────────────────
// FBM cloud layers with audio-reactive glow and stars

vec3 scene(vec2 uv, float t, float beat) {
  vec2 p = uv * 2.0;
  p += vec2(t * 0.15, t * 0.08);

  float c1 = fbm(p * 1.0 + vec2(0.0, t * 0.1));
  float c2 = fbm(p * 2.0 + vec2(t * 0.05, 0.0));
  float c3 = fbm(p * 0.5 + vec2(-t * 0.08, t * 0.12));

  float clouds = c1 * 0.5 + c2 * 0.3 + c3 * 0.2;
  clouds = smoothstep(0.3, 0.8, clouds);

  vec3 warmGlow = vec3(1.0, 0.4, 0.1) * u_bass;
  vec3 coolGlow = vec3(0.2, 0.5, 1.0) * u_mid;
  vec3 sparkle  = vec3(0.8, 0.9, 1.0) * u_high;

  vec3 sky = mix(
    vec3(0.02, 0.02, 0.08),
    vec3(0.08, 0.02, 0.12),
    uv.y * 0.5 + 0.5
  );

  float colorPhase = t * 0.1 + u_volume * 2.0;
  vec3 cloudColor = palette(colorPhase + clouds * 0.5,
    vec3(0.5, 0.5, 0.5),
    vec3(0.5, 0.5, 0.5),
    vec3(1.0, 0.8, 0.6),
    vec3(0.0, 0.15, 0.35)
  );

  float glowIntensity = 0.3 + u_volume * 0.7;
  cloudColor *= glowIntensity;
  cloudColor += warmGlow * 0.4 + coolGlow * 0.3;

  vec3 col = mix(sky, cloudColor, clouds);

  float edge = smoothstep(0.35, 0.5, clouds) - smoothstep(0.5, 0.65, clouds);
  col += edge * (warmGlow + coolGlow) * 1.5;

  col += u_kick * clouds * vec3(1.0, 0.7, 0.3) * 0.6;

  float starField = hash(floor(uv * 80.0 + t * 0.3));
  starField = step(0.995, starField) * (1.0 - clouds);
  col += starField * sparkle * 3.0;

  float r = length(uv);
  float pulseRing = exp(-fract(beat) * 4.0);
  float ringMask = smoothstep(0.03, 0.0, abs(r - pulseRing * 1.2));
  col += ringMask * vec3(0.6, 0.3, 1.0) * u_bass * 2.0;

  col *= u_weight;
  return col;
}
