// BPM detector — reads raw PCM via Web Audio-like onset detection
// Usage: node scripts/detect-bpm.mjs public/audio/track.mp3

import { readFileSync } from 'fs';
import { execSync } from 'child_process';
import { tmpdir } from 'os';
import { join } from 'path';

const file = process.argv[2];
if (!file) { console.error('Usage: node detect-bpm.mjs <file>'); process.exit(1); }

// Try to decode with afplay/afconvert (macOS built-in) to raw PCM
const tmpFile = join(tmpdir(), 'bpm_detect.raw');
try {
  execSync(`afconvert -f WAVE -d LEI16@44100 -c 1 "${file}" "${tmpFile}"`, { stdio: 'pipe' });
} catch {
  console.error('afconvert not available. Install ffmpeg or run on macOS.');
  process.exit(1);
}

// Read WAV file (skip 44-byte header)
const buf = readFileSync(tmpFile);
const headerSize = 44;
const samples = new Int16Array(buf.buffer, buf.byteOffset + headerSize, (buf.length - headerSize) / 2);
const sampleRate = 44100;

console.log(`Loaded ${(samples.length / sampleRate).toFixed(1)}s of audio (${samples.length} samples)`);

// Compute energy in windows for onset detection
const windowSize = Math.floor(sampleRate * 0.01); // 10ms windows
const hopSize = Math.floor(windowSize / 2);
const energies = [];

for (let i = 0; i < samples.length - windowSize; i += hopSize) {
  let sum = 0;
  for (let j = 0; j < windowSize; j++) {
    const v = samples[i + j] / 32768;
    sum += v * v;
  }
  energies.push(Math.sqrt(sum / windowSize));
}

// Onset detection: find peaks in energy difference
const diff = [];
for (let i = 1; i < energies.length; i++) {
  diff.push(Math.max(0, energies[i] - energies[i - 1]));
}

// Adaptive threshold
const windowLen = 100;
const onsets = [];
for (let i = windowLen; i < diff.length; i++) {
  let localMean = 0;
  for (let j = i - windowLen; j < i; j++) localMean += diff[j];
  localMean /= windowLen;
  const threshold = localMean * 2.5 + 0.005;
  if (diff[i] > threshold && (onsets.length === 0 || i - onsets[onsets.length - 1] > 15)) {
    onsets.push(i);
  }
}

// Convert onset indices to times
const onsetTimes = onsets.map(i => (i * hopSize) / sampleRate);

// Compute inter-onset intervals
const iois = [];
for (let i = 1; i < onsetTimes.length; i++) {
  iois.push(onsetTimes[i] - onsetTimes[i - 1]);
}

// Histogram-based BPM detection
// Try BPM range 60-200
const bpmCounts = {};
for (const ioi of iois) {
  if (ioi < 0.15 || ioi > 1.5) continue;
  
  // Try different multipliers to find beat period
  for (const mult of [1, 2, 4, 0.5]) {
    const bpm = Math.round(60 / (ioi * mult));
    if (bpm >= 60 && bpm <= 200) {
      bpmCounts[bpm] = (bpmCounts[bpm] || 0) + 1;
    }
  }
}

// Find top BPM candidates
const sorted = Object.entries(bpmCounts)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 10);

console.log('\n═══ BPM Analysis ═══');
console.log('Top candidates:');
for (const [bpm, count] of sorted) {
  const bar = '█'.repeat(Math.min(40, Math.round(count / 3)));
  console.log(`  ${bpm.toString().padStart(3)} BPM: ${bar} (${count})`);
}

// Autocorrelation-based confirmation
const acBPMs = {};
for (let bpm = 60; bpm <= 200; bpm++) {
  const period = 60 / bpm; // seconds
  const periodSamples = Math.round(period / (hopSize / sampleRate));
  
  let correlation = 0;
  let count = 0;
  for (let i = 0; i < energies.length - periodSamples; i++) {
    correlation += energies[i] * energies[i + periodSamples];
    count++;
  }
  acBPMs[bpm] = count > 0 ? correlation / count : 0;
}

const acSorted = Object.entries(acBPMs)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 5);

console.log('\nAutocorrelation confirmation:');
for (const [bpm, score] of acSorted) {
  console.log(`  ${bpm.toString().padStart(3)} BPM: score ${Number(score).toFixed(4)}`);
}

const bestBPM = sorted[0]?.[0] || acSorted[0]?.[0] || '120';
console.log(`\n>>> Detected BPM: ${bestBPM} <<<`);
console.log(`\nTo update, set BPM in src/audio.ts:`);
console.log(`  export const BPM = ${bestBPM};`);

// Cleanup
import { unlinkSync } from 'fs';
try { unlinkSync(tmpFile); } catch {}
