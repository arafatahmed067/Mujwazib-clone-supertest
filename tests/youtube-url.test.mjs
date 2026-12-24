import test from 'node:test';
import assert from 'node:assert';
import { playlistId, isPlaylistId, playlistUrl, videoUrl, thumbUrl, normalizePlaylists, isVideoId } from '../js/services/youtube-url.js';

const ID = 'PLabcdefghijklmnop';

test('playlist IDs are extracted from every supported link shape', () => {
  const ok = [
    `https://www.youtube.com/playlist?list=${ID}`,
    `https://youtube.com/playlist?list=${ID}&si=xyz`,
    `https://m.youtube.com/playlist?list=${ID}`,
    `https://music.youtube.com/playlist?list=${ID}`,
    `https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=${ID}&index=3`,
    `https://youtu.be/dQw4w9WgXcQ?list=${ID}`,
    `https://www.youtube.com/embed/videoseries?list=${ID}`,
    `https://www.youtube-nocookie.com/embed/videoseries?list=${ID}`,
    `www.youtube.com/playlist?list=${ID}`,
    `  ${ID}  `,
    ID
  ];
  for (const u of ok) assert.strictEqual(playlistId(u), ID, u);
});

test('links that are not playlists, or not YouTube, give null', () => {
  const bad = [
    '', '   ', null, undefined, 42, {}, 'hello',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://example.com/playlist?list=' + ID,
    'https://youtube.com.evil.com/playlist?list=' + ID,
    'javascript:alert(1)',
    'ftp://www.youtube.com/playlist?list=' + ID,
    'https://www.youtube.com/playlist?list=short',
    'https://www.youtube.com/playlist?list=RDabcdefghijklmnop', /* auto-generated mix */
    'https://www.youtube.com/playlist?list=WL',
    'https://www.youtube.com/playlist?list=' + ID + '<script>',
    'https://www.youtube.com/playlist?list=' + 'PL' + 'a'.repeat(80),
    'x'.repeat(700)
  ];
  for (const u of bad) assert.strictEqual(playlistId(u), null, String(u));
});

test('ID and URL builders accept only validated values', () => {
  assert.ok(isPlaylistId(ID));
  assert.ok(!isPlaylistId('PL<b>'));
  assert.strictEqual(playlistUrl(ID), `https://www.youtube.com/playlist?list=${ID}`);
  assert.strictEqual(playlistUrl('bad'), null);
  assert.ok(isVideoId('dQw4w9WgXcQ'));
  assert.ok(!isVideoId('short') && !isVideoId('dQw4w9WgXcQ!') && !isVideoId(5));
  assert.strictEqual(videoUrl('dQw4w9WgXcQ', ID), `https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=${ID}`);
  assert.strictEqual(videoUrl('dQw4w9WgXcQ'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.strictEqual(videoUrl('bad'), null);
  assert.strictEqual(thumbUrl('dQw4w9WgXcQ'), 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg');
  assert.strictEqual(thumbUrl('"><img'), null);
});

test('configuration: only a url is needed, a bad entry never stops the others', () => {
  const { ok, invalid } = normalizePlaylists([
    { id: 'a', url: `https://www.youtube.com/playlist?list=${ID}` },
    { id: 'b', url: 'nonsense' },
    { id: 'c', title: 'Third', description: 'd', language: 'bn', category: 'Cat', url: 'https://youtu.be/dQw4w9WgXcQ?list=PLzzzzzzzzzzzzzzzz' },
    { id: 'off', url: `https://www.youtube.com/playlist?list=PLoffoffoffoffoffoff`, enabled: false },
    null,
    { id: 'a', url: 'https://www.youtube.com/playlist?list=PLsecondsecondsecond' },
    { id: 'same', url: `https://www.youtube.com/playlist?list=${ID}` },
    { id: 'bad id!', url: `https://www.youtube.com/playlist?list=PLqqqqqqqqqqqqqqqq` }
  ]);
  assert.deepStrictEqual(ok.map((p) => p.id), ['a', 'c']);
  assert.strictEqual(ok[0].playlistId, ID);
  assert.strictEqual(ok[0].language, 'en');
  assert.strictEqual(ok[1].language, 'bn');
  assert.deepStrictEqual(invalid.map((i) => [i.id, i.reason]), [['b', 'url'], ['#5', 'entry'], ['a', 'duplicate'], ['same', 'samePlaylist'], ['bad id!', 'id']]);
});

test('older files that used youtubePlaylistId keep working, and non-arrays are harmless', () => {
  assert.strictEqual(normalizePlaylists([{ id: 'old', youtubePlaylistId: ID }]).ok[0].playlistId, ID);
  assert.deepStrictEqual(normalizePlaylists(undefined), { ok: [], invalid: [] });
  assert.deepStrictEqual(normalizePlaylists('x'), { ok: [], invalid: [] });
});

test('text fields are trimmed and bounded, never trusted as markup', () => {
  const { ok } = normalizePlaylists([{ id: 'x', title: '  <b>t</b>  '.padEnd(500, 'z'), url: ID }]);
  assert.ok(ok[0].title.length <= 120);
  assert.ok(ok[0].title.startsWith('<b>t</b>')); /* kept as text; the interface escapes it when drawing */
});
