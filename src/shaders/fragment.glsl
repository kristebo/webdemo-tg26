precision highp float;

uniform float u_time;
uniform float u_beat;
uniform float u_bar;
uniform float u_phase;
uniform float u_kick;
uniform float u_bass;
uniform float u_mid;
uniform float u_high;
uniform float u_volume;
uniform float u_scene1;
uniform float u_scene2;
uniform float u_scene3;
uniform float u_scene4;
uniform float u_scene5;
uniform vec2  u_resolution;

#define PI  3.14159265359
#define TAU 6.28318530718

// ─── Helpers ───────────────────────────────────────────

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.0 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

// ─── Palette cycling ───────────────────────────────────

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

// ─── Scene 1: Plasma intro ────────────────────────────

vec3 sceneIntro(vec2 uv, float t, float beat) {
  vec2 p = uv * 3.0;

  float plasma = sin(p.x * 2.0 + t * 0.8)
               + sin(p.y * 3.0 - t * 0.6)
               + sin((p.x + p.y) * 1.5 + t * 0.4)
               + sin(length(p) * 2.5 - t * 1.2);

  plasma *= 0.25;

  // Pulse on bass energy (FFT-driven)
  float pulse = u_bass * 0.8;
  plasma += pulse;

  // Bass warps the plasma field
  p *= 1.0 + u_bass * 0.4;

  vec3 col = demoPalette(plasma + t * 0.05 + u_bass * 0.3);

  // Bass-reactive vortex
  float angle = atan(uv.y, uv.x);
  float radius = length(uv);
  float spiral = sin(angle * 3.0 + radius * (8.0 + u_bass * 6.0) - t * 2.0) * 0.5 + 0.5;
  col += spiral * (0.08 + u_bass * 0.2) * vec3(0.3, 0.5, 1.0);

  // Bass glow from center
  col += exp(-radius * 4.0) * u_bass * vec3(0.8, 0.3, 1.0) * 0.6;

  return col;
}

// ─── Scene 2: Tunnel ──────────────────────────────────

vec3 sceneTunnel(vec2 uv, float t, float beat) {
  float angle = atan(uv.y, uv.x);
  float radius = length(uv);

  // Camera push through tunnel
  float camZ = t * 1.5 + sin(t * 0.3) * 0.5;

  float tunnelU = angle / PI;
  float tunnelV = 1.0 / (radius + 0.001) + camZ;

  // Twist
  tunnelU += sin(tunnelV * 0.5 + t) * 0.3;

  // Grid pattern — bass distorts it
  float pattern = sin(tunnelU * (8.0 + u_bass * 4.0)) * sin(tunnelV * (4.0 + u_bass * 3.0));
  pattern = smoothstep(0.0, 0.1, abs(pattern));

  // Audio reactive rings (mid + bass driven)
  float ring = sin(tunnelV * 12.0 - beat * TAU) * 0.5 + 0.5;
  ring = pow(ring, 8.0) * (0.5 + u_mid * 1.5 + u_bass * 1.0);

  vec3 col = firePalette(tunnelU + tunnelV * 0.1 + t * 0.1 + u_bass * 0.4);
  col *= pattern;
  col += ring * vec3(1.0, 0.4, 0.1) * 0.5;

  // Bass tunnel pulse — radius contracts with bass
  float bassPush = smoothstep(0.0, 0.3 - u_bass * 0.15, radius);
  col *= bassPush;

  // Bass-reactive center glow
  float glow = exp(-radius * (3.0 - u_bass * 1.5));
  col += glow * vec3(0.5, 0.2, 0.8) * (0.5 + u_bass * 1.5 + 0.5 * sin(beat * TAU));

  return col;
}

// ─── Scene 3: Peak – Metaballs + chaos ────────────────

vec3 scenePeak(vec2 uv, float t, float beat) {
  float sum = 0.0;
  float phase = u_phase;

  // Metaballs
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 center = vec2(
      sin(t * 0.7 + fi * 1.3) * 0.6,
      cos(t * 0.5 + fi * 1.7) * 0.6
    );
    // Bass push (FFT-driven) — stronger reaction
    center *= 1.0 + u_bass * 1.2;
    float d = length(uv - center);
    float blobSize = 0.02 + u_bass * 0.015;
    sum += blobSize / (d * d + 0.001);
  }

  sum = clamp(sum, 0.0, 3.0);

  vec3 col = demoPalette(sum * 0.15 + t * 0.1 + u_bass * 0.5);
  col *= sum * (0.4 + u_bass * 0.3);

  // Bass-warped radial FBM
  float warp = fbm(uv * (3.0 + u_bass * 2.0) + t * 0.5) * 0.5;
  col += firePalette(warp + beat * 0.1 + u_bass * 0.3) * warp * (0.6 + u_bass * 0.5);

  // Flash on kick (FFT-detected)
  col += u_kick * 0.6;

  // Pulsing ring
  float r = length(uv);
  float ringBeat = fract(beat);
  float ring = smoothstep(0.02, 0.0, abs(r - ringBeat * 1.5));
  col += ring * vec3(1.0, 0.5, 0.2) * 2.0;

  return col;
}

// ─── Scene 4: Glowing clouds ──────────────────────────

vec3 sceneClouds(vec2 uv, float t, float beat) {
  // Layered FBM cloud field
  vec2 p = uv * 2.0;

  // Slow drift
  p += vec2(t * 0.15, t * 0.08);

  // Multiple cloud layers at different scales
  float c1 = fbm(p * 1.0 + vec2(0.0, t * 0.1));
  float c2 = fbm(p * 2.0 + vec2(t * 0.05, 0.0));
  float c3 = fbm(p * 0.5 + vec2(-t * 0.08, t * 0.12));

  // Composite cloud density
  float clouds = c1 * 0.5 + c2 * 0.3 + c3 * 0.2;
  clouds = smoothstep(0.3, 0.8, clouds);

  // Audio-reactive glow color
  // Bass drives warm tones, mid drives cool tones, high adds sparkle
  vec3 warmGlow = vec3(1.0, 0.4, 0.1) * u_bass;
  vec3 coolGlow = vec3(0.2, 0.5, 1.0) * u_mid;
  vec3 sparkle  = vec3(0.8, 0.9, 1.0) * u_high;

  // Base sky gradient (dark blue to deep purple)
  vec3 sky = mix(
    vec3(0.02, 0.02, 0.08),
    vec3(0.08, 0.02, 0.12),
    uv.y * 0.5 + 0.5
  );

  // Cloud color shifts with music
  float colorPhase = t * 0.1 + u_volume * 2.0;
  vec3 cloudColor = palette(colorPhase + clouds * 0.5,
    vec3(0.5, 0.5, 0.5),
    vec3(0.5, 0.5, 0.5),
    vec3(1.0, 0.8, 0.6),
    vec3(0.0, 0.15, 0.35)
  );

  // Apply glow intensity from audio
  float glowIntensity = 0.3 + u_volume * 0.7;
  cloudColor *= glowIntensity;
  cloudColor += warmGlow * 0.4 + coolGlow * 0.3;

  // Combine sky + clouds
  vec3 col = mix(sky, cloudColor, clouds);

  // Edge glow on clouds (rim lighting)
  float edge = smoothstep(0.35, 0.5, clouds) - smoothstep(0.5, 0.65, clouds);
  col += edge * (warmGlow + coolGlow) * 1.5;

  // Kick flash — bright burst through the clouds
  col += u_kick * clouds * vec3(1.0, 0.7, 0.3) * 0.6;

  // Sparkle stars in the gaps between clouds
  float starField = hash(floor(uv * 80.0 + t * 0.3));
  starField = step(0.995, starField) * (1.0 - clouds);
  col += starField * sparkle * 3.0;

  // Beat-synced pulse glow from center
  float r = length(uv);
  float pulseRing = exp(-fract(beat) * 4.0);
  float ringMask = smoothstep(0.03, 0.0, abs(r - pulseRing * 1.2));
  col += ringMask * vec3(0.6, 0.3, 1.0) * u_bass * 2.0;

  return col;
}

// ─── Scene 5: Prism – Spectral caustics & light refraction ──

// Simplified Sellmeier-like dispersion: IOR varies with wavelength
float sellmeierIor(float lambda) {
  float lSq = lambda * lambda;
  // Approximate BK7 glass dispersion
  return sqrt(1.0 + 1.03961 * lSq / (lSq - 0.00600) + 0.23179 * lSq / (lSq - 0.02002) + 1.01047 * lSq / (lSq - 103.56));
}

// Refract a 2D ray direction through a surface with given normal and IOR
vec2 refract2D(vec2 wi, vec2 n, float eta) {
  float cosi = dot(wi, n);
  float sin2t = eta * eta * (1.0 - cosi * cosi);
  if (sin2t > 1.0) return reflect(wi, n); // total internal reflection
  float cost = sqrt(1.0 - sin2t);
  return eta * wi + (eta * cosi - cost) * n;
}

vec3 scenePrism(vec2 uv, float t, float beat) {
  vec3 col = vec3(0.0);

  // Dark background with subtle gradient
  col = mix(vec3(0.01, 0.01, 0.03), vec3(0.03, 0.01, 0.05), uv.y * 0.5 + 0.5);

  // Prism geometry — triangle that rotates slowly, bass modulates size
  float prismSize = 0.3 + u_bass * 0.15;
  float prismRot = t * 0.2 + sin(t * 0.1) * 0.3;
  mat2 prismMat = rot(prismRot);

  // Triangle vertices
  vec2 v0 = prismMat * vec2(0.0, prismSize);
  vec2 v1 = prismMat * vec2(-prismSize * 0.866, -prismSize * 0.5);
  vec2 v2 = prismMat * vec2( prismSize * 0.866, -prismSize * 0.5);

  // SDF for triangle (approximate)
  float d0 = dot(uv - v0, normalize(vec2(v1.y - v0.y, v0.x - v1.x)));
  float d1 = dot(uv - v1, normalize(vec2(v2.y - v1.y, v1.x - v2.x)));
  float d2 = dot(uv - v2, normalize(vec2(v0.y - v2.y, v2.x - v0.x)));
  float prismDist = max(d0, max(d1, d2));

  // Prism body — subtle glass look
  float prismMask = smoothstep(0.01, -0.01, prismDist);
  col += prismMask * vec3(0.08, 0.08, 0.12) * (1.0 + u_volume * 0.5);
  // Prism edge glow
  float prismEdge = smoothstep(0.02, 0.0, abs(prismDist));
  col += prismEdge * vec3(0.3, 0.4, 0.6) * 0.5;

  // ── Spectral light rays (simulated caustics) ──
  // Incoming light beam direction (shifts with music)
  float beamAngle = -0.5 + sin(t * 0.3) * 0.3 + u_mid * 0.2;
  vec2 lightDir = vec2(cos(beamAngle), sin(beamAngle));

  // Incoming beam visualization
  float beamDist = abs(dot(uv - vec2(-0.8, 0.0), vec2(-lightDir.y, lightDir.x)));
  float beamIntensity = smoothstep(0.015, 0.0, beamDist) * smoothstep(-0.4, -0.1, dot(uv, lightDir));
  col += beamIntensity * vec3(0.9, 0.9, 0.95) * (0.5 + u_volume * 0.5);

  // ── Spectral dispersion — multiple wavelength rays ──
  // Sample rainbow wavelengths (380nm to 740nm mapped to 0.38-0.74)
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float lambda = 0.40 + fi * 0.05; // wavelength in micrometers
    float ior = sellmeierIor(lambda);

    // Each wavelength refracts at a different angle
    // Bass pushes the dispersion spread
    float spread = (ior - 1.5) * (4.0 + u_bass * 8.0);
    float rayAngle = beamAngle + spread + prismRot * 0.5;
    vec2 rayDir = vec2(cos(rayAngle), sin(rayAngle));

    // Spectral color from wavelength
    vec3 wavelengthColor;
    if (lambda < 0.45) wavelengthColor = vec3(0.5, 0.0, 1.0);      // violet
    else if (lambda < 0.49) wavelengthColor = vec3(0.0, 0.2, 1.0);  // blue
    else if (lambda < 0.53) wavelengthColor = vec3(0.0, 0.8, 0.6);  // cyan/green
    else if (lambda < 0.57) wavelengthColor = vec3(0.2, 1.0, 0.0);  // green
    else if (lambda < 0.60) wavelengthColor = vec3(1.0, 1.0, 0.0);  // yellow
    else if (lambda < 0.65) wavelengthColor = vec3(1.0, 0.5, 0.0);  // orange
    else wavelengthColor = vec3(1.0, 0.1, 0.0);                     // red

    // Ray emanating from prism center
    vec2 rayOrigin = vec2(0.0);
    float rayDist = abs(dot(uv - rayOrigin, vec2(-rayDir.y, rayDir.x)));

    // Only show on exit side of prism
    float exitSide = smoothstep(0.0, 0.15, dot(uv - rayOrigin, rayDir));

    // Caustic ray width — thinner = sharper look, bass widens
    float rayWidth = 0.008 + u_bass * 0.005;
    float ray = smoothstep(rayWidth, 0.0, rayDist) * exitSide;

    // Caustic intensity modulated by beat
    float causticPulse = 0.6 + 0.4 * sin(beat * TAU * 0.5 + fi * 0.7);

    // Add the ray
    col += ray * wavelengthColor * causticPulse * (0.8 + u_volume * 0.6);

    // Caustic pool (where rays converge) — forms wavy patterns
    float poolDist = length(uv - rayOrigin - rayDir * (0.6 + sin(t + fi) * 0.1));
    float caustPool = exp(-poolDist * (8.0 - u_bass * 3.0));
    col += caustPool * wavelengthColor * 0.3 * (0.5 + u_kick * 0.8);
  }

  // ── Lens flare / light convergence at focal point ──
  vec2 focalPoint = vec2(0.5 + sin(t * 0.2) * 0.1, sin(t * 0.15) * 0.1);
  float focalDist = length(uv - focalPoint);
  float focalGlow = exp(-focalDist * (6.0 - u_bass * 2.0));
  // Rainbow halo around focal point
  float haloAngle = atan(uv.y - focalPoint.y, uv.x - focalPoint.x);
  vec3 haloColor = demoPalette(haloAngle / TAU + t * 0.1);
  float haloRing = smoothstep(0.02, 0.0, abs(focalDist - 0.1 - u_bass * 0.05));
  col += focalGlow * vec3(1.0, 0.95, 0.9) * (0.4 + u_bass * 0.6);
  col += haloRing * haloColor * (0.3 + u_mid * 0.5);

  // ── Floating light particles / photon shower ──
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float phase = fi * 1.618 + t * (0.3 + fi * 0.05); // golden ratio spacing
    vec2 particlePos = vec2(
      sin(phase * 0.7 + fi) * 0.7,
      cos(phase * 0.5 + fi * 1.3) * 0.5
    );
    float pDist = length(uv - particlePos);
    float particle = exp(-pDist * 40.0) * (0.5 + u_high * 1.0);
    vec3 pColor = demoPalette(fi * 0.15 + t * 0.05);
    col += particle * pColor * 0.4;
  }

  // ── Kick: bright white flash through the prism ──
  col += u_kick * prismMask * vec3(1.0, 0.9, 0.8) * 1.5;
  col += u_kick * 0.15;

  return col;
}

// ─── Post processing ──────────────────────────────────

vec3 vignette(vec3 col, vec2 uv) {
  float v = 1.0 - dot(uv * 0.7, uv * 0.7);
  return col * smoothstep(0.0, 1.0, v);
}

vec3 scanlines(vec3 col, vec2 fragCoord) {
  float scan = sin(fragCoord.y * 3.0) * 0.04;
  return col - scan;
}

vec3 crtCurve(vec2 uv, vec3 col) {
  // Barrel distortion
  vec2 curved = uv * 1.05;
  curved = curved * 0.5 + 0.49;
  curved = (curved - 0.5) * 2.0;
  float barrel = dot(curved, curved) * 0.03;
  // Darken edges as CRT effect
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

// ─── Main ─────────────────────────────────────────────

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y);
  vec2 screenUV = gl_FragCoord.xy / u_resolution;

  float t = u_time;
  float beat = u_beat;
  float kick = u_kick;

  // Scene blend weights (controlled from JS)
  float s1 = u_scene1;
  float s2 = u_scene2;
  float s3 = u_scene3;
  float s4 = u_scene4;
  float s5 = u_scene5;

  // ── Render scenes ──
  vec3 col = vec3(0.0);
  col += sceneIntro(uv, t, beat) * s1;
  col += sceneTunnel(uv, t, beat) * s2;
  col += scenePeak(uv, t, beat) * s3;
  col += sceneClouds(uv, t, beat) * s4;
  col += scenePrism(uv, t, beat) * s5;

  // ── Audio impact (FFT-driven) ──
  col *= 1.0 + kick * 0.4 + u_bass * 0.2;
  col += u_high * 0.05 * vec3(0.6, 0.8, 1.0); // high-freq shimmer

  // Bass-reactive screen shake / chromatic aberration
  float bassShift = u_bass * 0.003;
  vec2 shiftUV = uv * bassShift;
  col.r += fbm((uv + shiftUV) * 20.0 + t) * u_bass * 0.08;
  col.b += fbm((uv - shiftUV) * 20.0 + t) * u_bass * 0.06;

  // ── Post FX ──
  col = vignette(col, uv);
  col = scanlines(col, gl_FragCoord.xy);
  col = crtCurve(uv, col);
  col = glitch(col, uv, beat);

  // Fade in
  col *= smoothstep(0.0, 2.0, t);

  // Clamp
  col = clamp(col, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
