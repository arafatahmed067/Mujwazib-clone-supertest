/* YouTube playlist URL parsing and playlist configuration checks.
   Pure functions, no DOM and no network, so they are unit tested (tests/youtube-url.test.mjs).

   A playlist is configured with nothing but its link. This file turns that link into a validated playlist ID
   and turns each configuration entry into a safe object. A broken entry is reported and skipped; it never
   stops the other playlists from loading. */

/* Real playlist IDs are 13 to 64 characters of letters, digits, "-" and "_".
   Prefixes: PL (user playlist), UU (channel uploads), OL (album or release), FL (favourites). */
const ID = /^[A-Za-z0-9_-]{13,64}$/;
const PREFIX = /^(PL|UU|OL|FL)/;
/* RD* are auto-generated mixes, WL and LL are private lists. The API cannot read them. */
export const isPlaylistId = (s) => typeof s === 'string' && ID.test(s) && PREFIX.test(s);

const HOSTS = new Set([
  'youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'youtu.be'
]);

/* Accepts:
   https://www.youtube.com/playlist?list=PLxxxx
   https://www.youtube.com/watch?v=VIDEO&list=PLxxxx
   https://youtu.be/VIDEO?list=PLxxxx
   https://m.youtube.com/..., https://music.youtube.com/playlist?list=PLxxxx
   https://www.youtube.com/embed/videoseries?list=PLxxxx (also youtube-nocookie.com)
   a bare playlist ID such as PLxxxxxxxxxxxxxxxx
   Anything else returns null. */
export function playlistId(input) {
  if (typeof input !== 'string') return null;
  const s = input.trim();
  if (!s || s.length > 600) return null;
  if (isPlaylistId(s)) return s;
  let u;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (!HOSTS.has(host)) return null;
  const list = u.searchParams.get('list');
  return isPlaylistId(list) ? list : null;
}

/* Canonical address used for "Open on YouTube" links. Built only from a validated ID. */
export const playlistUrl = (id) => (isPlaylistId(id) ? `https://www.youtube.com/playlist?list=${id}` : null);
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
export const isVideoId = (s) => typeof s === 'string' && VIDEO_ID.test(s);
export const videoUrl = (id, listId) =>
  isVideoId(id) ? `https://www.youtube.com/watch?v=${id}${isPlaylistId(listId) ? '&list=' + listId : ''}` : null;
export const thumbUrl = (id, quality = 'mqdefault') => (isVideoId(id) ? `https://i.ytimg.com/vi/${id}/${quality}.jpg` : null);

const KEY = /^[\w-]{1,60}$/;
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const LANGS = ['en', 'bn', 'ar', 'ur', 'hi'];

/* Turns a configuration array into { ok, invalid }.
   ok:      [{ id, title, description, language, category, playlistId, url }] for enabled, valid entries, in file order
   invalid: [{ id, reason }] for enabled entries that cannot be used, so the screen can tell the owner.
   Entries with enabled:false are ignored silently. Duplicate ids and duplicate playlists are reported, not loaded twice.
   Older files that used youtubePlaylistId instead of url keep working. */
export function normalizePlaylists(list) {
  const ok = [];
  const invalid = [];
  if (!Array.isArray(list)) return { ok, invalid };
  const ids = new Set();
  const lists = new Set();
  list.forEach((p, i) => {
    if (!p || typeof p !== 'object') {
      invalid.push({ id: `#${i + 1}`, reason: 'entry' });
      return;
    }
    if (p.enabled === false) return;
    const id = typeof p.id === 'string' ? p.id : '';
    if (!KEY.test(id)) {
      invalid.push({ id: id || `#${i + 1}`, reason: 'id' });
      return;
    }
    if (ids.has(id)) {
      invalid.push({ id, reason: 'duplicate' });
      return;
    }
    const pid = playlistId(p.url ?? p.youtubePlaylistId ?? '');
    if (!pid) {
      invalid.push({ id, reason: 'url' });
      return;
    }
    if (lists.has(pid)) {
      invalid.push({ id, reason: 'samePlaylist' });
      return;
    }
    ids.add(id);
    lists.add(pid);
    ok.push({
      id,
      title: text(p.title, 120),
      description: text(p.description, 400),
      language: LANGS.includes(p.language) ? p.language : 'en',
      category: text(p.category, 60),
      playlistId: pid,
      url: playlistUrl(pid)
    });
  });
  return { ok, invalid };
}
