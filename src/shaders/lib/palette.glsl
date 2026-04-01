// ─── Palette / color cycling ──────────────────────────

vec3 palette(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
  return a + b * cos(TAU * (c * t + d));
}

vec3 demoPalette(float t) {
  return palette(t,
    vec3(0.5, 0.5, 0.5),
    vec3(0.5, 0.5, 0.5),
    vec3(1.0, 1.0, 1.0),
    vec3(0.0, 0.33, 0.67)
  );
}

vec3 firePalette(float t) {
  return palette(t,
    vec3(0.5, 0.5, 0.5),
    vec3(0.5, 0.5, 0.5),
    vec3(1.0, 0.7, 0.4),
    vec3(0.0, 0.15, 0.20)
  );
}

vec3 neonPalette(float t) {
  return palette(t,
    vec3(0.5, 0.5, 0.5),
    vec3(0.5, 0.5, 0.5),
    vec3(2.0, 1.0, 0.0),
    vec3(0.5, 0.20, 0.25)
  );
}

// Spectral rainbow from wavelength (0-1)
vec3 spectralColor(float t) {
  vec3 c = vec3(0.0);
  if (t < 0.17) c = vec3(0.5, 0.0, 1.0);       // violet
  else if (t < 0.33) c = vec3(0.0, 0.3, 1.0);   // blue
  else if (t < 0.50) c = vec3(0.0, 1.0, 0.5);   // green
  else if (t < 0.67) c = vec3(1.0, 1.0, 0.0);   // yellow
  else if (t < 0.83) c = vec3(1.0, 0.5, 0.0);   // orange
  else c = vec3(1.0, 0.1, 0.0);                  // red
  return c;
}
