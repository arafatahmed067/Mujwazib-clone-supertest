/* API-free manual playlist catalogue for Activities.
   Playlist metadata is maintained locally in js/playlists/*.js. Playback remains on the official IFrame player. */
import { isVideoId } from './youtube-url.js';
import { sectionVideos } from './tutorials.js';
import { tx } from './database.js';

export const SETS = ['quran', 'salah'];
const KEY = /^[\w-]{1,60}$/;
const LANGS = ['en', 'bn', 'ar', 'ur', 'hi'];
const clean = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';

export function normalizeManualPlaylists(list) {
  const ok = [], invalid = [], ids = new Set();
  if (!Array.isArray(list)) return { ok, invalid };
  list.forEach((p, index) => {
    const id = typeof p?.id === 'string' ? p.id : '';
    if (!p || typeof p !== 'object' || !KEY.test(id) || id === 'videos' || ids.has(id)) {
      invalid.push({ id: id || `#${index + 1}`, reason: !p || typeof p !== 'object' ? 'entry' : (!KEY.test(id) || id === 'videos') ? 'id' : 'duplicate' });
      return;
    }
    if (p.enabled === false) return;
    if (!Array.isArray(p.items) || !p.items.length) { invalid.push({ id, reason: 'items' }); return; }
    const seen = new Set(), items = [];
    for (const v of p.items) {
      if (!isVideoId(v?.id) || !clean(v.title, 200) || seen.has(v.id)) continue;
      seen.add(v.id);
      items.push({ id: v.id, title: clean(v.title, 200), titleBn: clean(v.titleBn, 200), channel: clean(v.channel, 120), duration: Number.isFinite(v.duration) && v.duration > 0 ? Math.floor(v.duration) : null });
    }
    if (!items.length) { invalid.push({ id, reason: 'items' }); return; }
    ids.add(id);
    ok.push({ id, title: clean(p.title, 120), description: clean(p.description, 400), language: LANGS.includes(p.language) ? p.language : 'en', category: clean(p.category, 60), items, url: clean(p.url, 600) });
  });
  return { ok, invalid };
}

/* The real store: the existing 'settings' object store. */
export const idbStore = {
  async get(k) {
    const r = await tx(['settings'], 'readonly', (s) => s.get(k));
    return r.result;
  },
  async set(k, v) {
    await tx(['settings'], 'readwrite', (s) => {
      s.put(v, k);
    });
  },
  async delete(k) {
    await tx(['settings'], 'readwrite', (s) => {
      s.delete(k);
    });
  }
};

/* Last watched video per playlist, so reopening a playlist continues where it stopped. Stored as "yt-last:<id>". */
export async function lastVideo(listId, store = idbStore) {
  try {
    const v = await store.get('yt-last:' + listId);
    return isVideoId(v) ? v : null;
  } catch {
    return null;
  }
}
export async function rememberVideo(listId, videoId, store = idbStore) {
  if (!isVideoId(videoId)) return;
  try {
    await store.set('yt-last:' + listId, videoId);
  } catch {
    /* ignore */
  }
}

/* Everything Activities needs. Manual playlists and individual tutorial videos are local configuration. */
export function buildCatalogue({ quran = [], salah = [], videos = null } = {}) {
  const out = {};
  for (const [set, list] of [['quran', quran], ['salah', salah]]) {
    const { ok, invalid } = normalizeManualPlaylists(list);
    const entries = ok.map((p) => ({ kind: 'manual', key: p.id, set, ...p }));
    const single = videos ? sectionVideos(videos, set) : [];
    if (single.length) entries.push({
      kind: 'videos', key: 'videos', set, id: 'videos', title: '', description: '',
      language: single[0].language, category: '',
      items: single.map((v) => ({ id: v.youtubeId, title: v.title, titleBn: v.titleBn, channel: '', duration: null, category: v.category, description: v.description, descriptionBn: v.descriptionBn }))
    });
    out[set] = { entries, invalid };
  }
  return out;
}
