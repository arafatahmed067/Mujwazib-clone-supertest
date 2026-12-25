#!/usr/bin/env node
/* ==========================================================================
   MUWAZIB 0.20.1 — Build Quran Arabic Text Integrity Manifest (SHA-256)
   Run with internet access:
     node scripts/build-quran-integrity.mjs
   Downloads all 114 pinned chapters from quran-json@3.1.2, computes the
   SHA-256 digest of each surah's normalized Arabic verse sequence (joined
   by '\n'), and writes data/quran-integrity.json.
   Never invents hashes.
   ========================================================================== */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCE, chapterUrl, validateChapter } from '../js/quran-reading/source.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = resolve(root, 'data/quran-integrity.json');

const hashes = {};
for (let n = 1; n <= 114; n++) {
  const url = chapterUrl(n);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for surah ${n}`);
  const verses = validateChapter(await res.json(), n);
  const payload = verses.map((v) => v.arabic).join('\n');
  hashes[String(n)] = createHash('sha256').update(payload, 'utf8').digest('hex');
  if (n % 20 === 0 || n === 114) console.log(`Verified ${n}/114`);
}

const manifest = {
  _status: 'verified',
  provider: SOURCE.provider,
  version: SOURCE.version,
  algorithm: 'SHA-256',
  generatedAt: new Date().toISOString(),
  hashes,
};

writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`Wrote ${outPath} with ${Object.keys(hashes).length} SHA-256 digests.`);
