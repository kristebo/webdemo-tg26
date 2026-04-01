// ─── Common helpers ───────────────────────────────────

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float remap(float v, float inMin, float inMax, float outMin, float outMax) {
  return outMin + (v - inMin) / (inMax - inMin) * (outMax - outMin);
}

float saturate(float x) { return clamp(x, 0.0, 1.0); }

float smoothMin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
