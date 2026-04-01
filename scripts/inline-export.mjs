#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════
   INLINE EXPORT — Packs the Vite build output into a
   single self-contained HTML file.
   
   Usage: npm run export
   Output: dist/demo.html
   ═══════════════════════════════════════════════════════ */

import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { join } from 'path';

const DIST = 'dist';

// Read the index.html
let html = readFileSync(join(DIST, 'index.html'), 'utf-8');

// Find and inline CSS
const cssFiles = readdirSync(join(DIST, 'assets')).filter(f => f.endsWith('.css'));
for (const cssFile of cssFiles) {
  const css = readFileSync(join(DIST, 'assets', cssFile), 'utf-8');
  const linkTag = new RegExp(`<link[^>]+${cssFile.replace('.', '\\.')}[^>]*>`, 'g');
  html = html.replace(linkTag, `<style>${css}</style>`);
}

// Find and inline JS
const jsFiles = readdirSync(join(DIST, 'assets')).filter(f => f.endsWith('.js'));
for (const jsFile of jsFiles) {
  const js = readFileSync(join(DIST, 'assets', jsFile), 'utf-8');
  const scriptTag = new RegExp(`<script[^>]+${jsFile.replace('.', '\\.')}[^>]*></script>`, 'g');
  html = html.replace(scriptTag, `<script type="module">${js}</script>`);
}

// Write single-file output
const outPath = join(DIST, 'demo.html');
writeFileSync(outPath, html);

const sizeKB = (Buffer.byteLength(html, 'utf-8') / 1024).toFixed(1);
console.log(`✓ Exported to ${outPath} (${sizeKB} KB)`);

// Size warning
const sizeBytes = Buffer.byteLength(html, 'utf-8');
if (sizeBytes > 1024 * 1024) {
  console.log(`⚠ Size exceeds 1MB (${(sizeBytes / 1024 / 1024).toFixed(1)} MB) — consider removing audio for smaller export`);
}
