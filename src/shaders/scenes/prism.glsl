// ─── Prism – Spectral caustics & light refraction ────
// Triangular prism with Sellmeier dispersion and rainbow rays

float sellmeierIor(float lambda) {
  float lSq = lambda * lambda;
  return sqrt(1.0 + 1.03961 * lSq / (lSq - 0.00600) + 0.23179 * lSq / (lSq - 0.02002) + 1.01047 * lSq / (lSq - 103.56));
}

vec3 scene(vec2 uv, float t, float beat) {
  vec3 col = mix(vec3(0.01, 0.01, 0.03), vec3(0.03, 0.01, 0.05), uv.y * 0.5 + 0.5);

  float prismSize = 0.3 + u_bass * 0.15;
  float prismRot = t * 0.2 + sin(t * 0.1) * 0.3;
  mat2 prismMat = rot(prismRot);

  vec2 v0 = prismMat * vec2(0.0, prismSize);
  vec2 v1 = prismMat * vec2(-prismSize * 0.866, -prismSize * 0.5);
  vec2 v2 = prismMat * vec2( prismSize * 0.866, -prismSize * 0.5);

  float d0 = dot(uv - v0, normalize(vec2(v1.y - v0.y, v0.x - v1.x)));
  float d1 = dot(uv - v1, normalize(vec2(v2.y - v1.y, v1.x - v2.x)));
  float d2 = dot(uv - v2, normalize(vec2(v0.y - v2.y, v2.x - v0.x)));
  float prismDist = max(d0, max(d1, d2));

  float prismMask = smoothstep(0.01, -0.01, prismDist);
  col += prismMask * vec3(0.08, 0.08, 0.12) * (1.0 + u_volume * 0.5);
  float prismEdge = smoothstep(0.02, 0.0, abs(prismDist));
  col += prismEdge * vec3(0.3, 0.4, 0.6) * 0.5;

  float beamAngle = -0.5 + sin(t * 0.3) * 0.3 + u_mid * 0.2;
  vec2 lightDir = vec2(cos(beamAngle), sin(beamAngle));

  float beamDist = abs(dot(uv - vec2(-0.8, 0.0), vec2(-lightDir.y, lightDir.x)));
  float beamIntensity = smoothstep(0.015, 0.0, beamDist) * smoothstep(-0.4, -0.1, dot(uv, lightDir));
  col += beamIntensity * vec3(0.9, 0.9, 0.95) * (0.5 + u_volume * 0.5);

  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float lambda = 0.40 + fi * 0.05;
    float ior = sellmeierIor(lambda);

    float spread = (ior - 1.5) * (4.0 + u_bass * 8.0);
    float rayAngle = beamAngle + spread + prismRot * 0.5;
    vec2 rayDir = vec2(cos(rayAngle), sin(rayAngle));

    vec3 wavelengthColor = spectralColor(fi / 7.0);

    vec2 rayOrigin = vec2(0.0);
    float rayDist = abs(dot(uv - rayOrigin, vec2(-rayDir.y, rayDir.x)));
    float exitSide = smoothstep(0.0, 0.15, dot(uv - rayOrigin, rayDir));

    float rayWidth = 0.008 + u_bass * 0.005;
    float ray = smoothstep(rayWidth, 0.0, rayDist) * exitSide;

    float causticPulse = 0.6 + 0.4 * sin(beat * TAU * 0.5 + fi * 0.7);

    col += ray * wavelengthColor * causticPulse * (0.8 + u_volume * 0.6);

    float poolDist = length(uv - rayOrigin - rayDir * (0.6 + sin(t + fi) * 0.1));
    float caustPool = exp(-poolDist * (8.0 - u_bass * 3.0));
    col += caustPool * wavelengthColor * 0.3 * (0.5 + u_kick * 0.8);
  }

  vec2 focalPoint = vec2(0.5 + sin(t * 0.2) * 0.1, sin(t * 0.15) * 0.1);
  float focalDist = length(uv - focalPoint);
  float focalGlow = exp(-focalDist * (6.0 - u_bass * 2.0));
  float haloAngle = atan(uv.y - focalPoint.y, uv.x - focalPoint.x);
  vec3 haloColor = demoPalette(haloAngle / TAU + t * 0.1);
  float haloRing = smoothstep(0.02, 0.0, abs(focalDist - 0.1 - u_bass * 0.05));
  col += focalGlow * vec3(1.0, 0.95, 0.9) * (0.4 + u_bass * 0.6);
  col += haloRing * haloColor * (0.3 + u_mid * 0.5);

  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float phase = fi * 1.618 + t * (0.3 + fi * 0.05);
    vec2 particlePos = vec2(
      sin(phase * 0.7 + fi) * 0.7,
      cos(phase * 0.5 + fi * 1.3) * 0.5
    );
    float pDist = length(uv - particlePos);
    float particle = exp(-pDist * 40.0) * (0.5 + u_high * 1.0);
    vec3 pColor = demoPalette(fi * 0.15 + t * 0.05);
    col += particle * pColor * 0.4;
  }

  col += u_kick * prismMask * vec3(1.0, 0.9, 0.8) * 1.5;
  col += u_kick * 0.15;

  col *= u_weight;
  return col;
}
