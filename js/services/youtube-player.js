/* Playback engine: the official YouTube IFrame Player API, nothing else.

   MUWAZIB draws its own controls (modules/learn-player.js), but every picture and sound still comes from YouTube's own
   embedded player, on the privacy-enhanced host. No stream address is read, nothing is downloaded or stored,
   and no YouTube restriction is bypassed. A video that cannot be embedded reports an error and is offered on YouTube instead.

   This file knows nothing about the page layout. It loads the API once, creates a player in a given element and exposes a
   small, synchronous control surface plus callbacks. */

const API_SRC = 'https://www.youtube.com/iframe_api';
const HOST = 'https://www.youtube-nocookie.com';

export const STATE = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };

/* The error codes documented for onError, grouped by what the person can do about them. */
export function errorKind(code) {
  if (code === 100) return 'unavailable'; /* removed or private */
  if (code === 101 || code === 150 || code === 152 || code === 153) return 'noEmbed'; /* the owner does not allow embedding */
  if (code === 2) return 'invalid';
  return 'playerError'; /* 5 and anything new */
}

let apiPromise = null;
/* Loads the IFrame API once. Rejects if the script cannot load (offline, blocked) or does not start within the limit. */
export function loadApi(timeoutMs = 12000) {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const fail = (why) => {
      apiPromise = null;
      document.querySelector('script[data-yt-api]')?.remove();
      reject(new Error(why));
    };
    const timer = setTimeout(() => fail('timeout'), timeoutMs);
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      try {
        previous?.();
      } catch {
        /* another listener's problem */
      }
      resolve(window.YT);
    };
    const s = document.createElement('script');
    s.src = API_SRC;
    s.async = true;
    s.dataset.ytApi = '1';
    s.onerror = () => {
      clearTimeout(timer);
      fail('script');
    };
    document.head.append(s);
  });
  return apiPromise;
}

/* Creates a player inside `mount` (an empty element that is replaced by the iframe).
   handlers: { onReady, onState(state), onError(kind, code), onRate(rate) }.
   Returns a controller. Every method is safe to call after destroy(); it then does nothing. */
export async function createPlayer(mount, { videoId, start = 0, autoplay = false, handlers = {} }) {
  const YT = await loadApi();
  let p = null;
  let dead = false;
  const safe = (fn, fallback) => {
    try {
      return dead || !p ? fallback : fn(p) ?? fallback;
    } catch {
      return fallback;
    }
  };
  await new Promise((resolve, reject) => {
    const guard = setTimeout(() => reject(new Error('timeout')), 15000);
    p = new YT.Player(mount, {
      host: HOST,
      videoId,
      playerVars: {
        controls: 0 /* MUWAZIB draws the controls */,
        rel: 0 /* related videos only from the same channel */,
        playsinline: 1,
        iv_load_policy: 3,
        fs: 0 /* fullscreen is MUWAZIB's own button, so its controls stay visible */,
        disablekb: 1,
        enablejsapi: 1,
        start: Math.max(0, Math.floor(start)),
        autoplay: autoplay ? 1 : 0,
        origin: location.origin
      },
      events: {
        onReady: () => {
          clearTimeout(guard);
          resolve();
          handlers.onReady?.();
        },
        onStateChange: (e) => !dead && handlers.onState?.(e.data),
        onError: (e) => {
          if (dead) return;
          clearTimeout(guard);
          handlers.onError?.(errorKind(e.data), e.data);
        },
        onPlaybackRateChange: (e) => !dead && handlers.onRate?.(e.data)
      }
    });
  });

  return {
    play: () => safe((x) => x.playVideo()),
    pause: () => safe((x) => x.pauseVideo()),
    state: () => safe((x) => x.getPlayerState(), STATE.UNSTARTED),
    seekTo: (s) => safe((x) => x.seekTo(Math.max(0, s), true)),
    time: () => safe((x) => x.getCurrentTime(), 0),
    duration: () => safe((x) => x.getDuration(), 0),
    loaded: () => safe((x) => x.getVideoLoadedFraction(), 0),
    volume: () => safe((x) => x.getVolume(), 100),
    setVolume: (v) => safe((x) => x.setVolume(Math.max(0, Math.min(100, Math.round(v))))),
    muted: () => safe((x) => x.isMuted(), false),
    mute: () => safe((x) => x.mute()),
    unmute: () => safe((x) => x.unMute()),
    rate: () => safe((x) => x.getPlaybackRate(), 1),
    setRate: (r) => safe((x) => x.setPlaybackRate(r)),
    rates: () => safe((x) => x.getAvailablePlaybackRates(), [0.5, 0.75, 1, 1.25, 1.5, 2]),
    /* Loads another video in the same player. start is in seconds. */
    load: (id, { autoplay: a = true, start: s = 0 } = {}) =>
      safe((x) => (a ? x.loadVideoById({ videoId: id, startSeconds: s }) : x.cueVideoById({ videoId: id, startSeconds: s }))),
    destroy() {
      if (dead) return;
      dead = true;
      try {
        p?.destroy();
      } catch {
        /* the iframe is already gone */
      }
      p = null;
    }
  };
}
