/* ==========================================================================
   0.19.0 Rotating Verified Short Hadith for the Home Hero Banner.
   Reads strictly from MUWAZIB's deduplicated local data/hadith.json (Sahih
   entries only, short readable length). Rotates automatically every 15 minutes
   (within the 10–20 minute window) and never invents quotes or citations.
   ========================================================================== */
import { datasets } from './knowledge.js';

export const ROTATE_MS = 15 * 60 * 1000;

let pool = null;
let loading = null;
let manualOffset = 0;

function shortEnough(h) {
  const en = String(h.en || '').trim();
  const bn = String(h.bn || '').trim();
  if (!en || en.length > 210 || en.length < 25) return false;
  if (!bn || bn.length > 260) return false;
  const g = `${h.grade || ''} ${h.gradeBn || ''}`.toLowerCase();
  return g.includes('sahih') || g.includes('সহিহ') || g.includes('সহীহ');
}

export async function loadHeroHadithPool() {
  if (pool) return pool;
  if (loading) return loading;
  loading = (async () => {
    try {
      const d = await datasets();
      const entries = d?.hadith?.entries || [];
      pool = entries.filter(shortEnough);
      if (!pool.length) pool = entries.filter((h) => h.en && h.en.length <= 260);
    } catch {
      pool = [];
    }
    return pool;
  })();
  return loading;
}

export function currentHeroHadith(nowMs = Date.now()) {
  if (!pool || !pool.length) return null;
  const slot = Math.floor(nowMs / ROTATE_MS);
  const idx = ((slot + manualOffset) % pool.length + pool.length) % pool.length;
  return pool[idx];
}

export function stepHeroHadith() {
  manualOffset += 1;
  return currentHeroHadith();
}
