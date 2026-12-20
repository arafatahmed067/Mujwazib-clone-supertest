/* MUWAZIB motion system (JavaScript side).

   One vocabulary for all movement. The same numbers exist as CSS custom properties in css/app.css
   (--dur-1, --dur-2, --dur-3, --ease-out, --ease-in-out); tests/motion.test.mjs checks that the two never drift apart.

   Rules the whole app follows:
   - Motion explains a change (something arrived, moved or was selected). It is never decoration that repeats on its own.
   - Entrances are a short fade with at most 12px of movement. Exits are shorter than entrances.
   - Nothing animates width, height, top or left. Only opacity and transform, so layout never shifts.
   - With prefers-reduced-motion: reduce, movement is removed and every function here finishes immediately.
   - The only repeating animations are loading skeletons and the spinner, and they stop when loading ends. */

export const DUR = { fast: 140, base: 220, slow: 340 };
export const EASE = { out: 'cubic-bezier(.2,.7,.2,1)', inOut: 'cubic-bezier(.65,0,.35,1)' };

const query = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null);
export const reduced = () => !!query()?.matches;

const keyframes = {
  /* A new screen. forward moves up into place, back moves down into place, so history feels like a direction. */
  forward: [{ opacity: 0, transform: 'translateY(10px) scale(.994)' }, { opacity: 1, transform: 'none' }],
  back: [{ opacity: 0, transform: 'translateY(-8px) scale(.994)' }, { opacity: 1, transform: 'none' }],
  fade: [{ opacity: 0 }, { opacity: 1 }],
  rise: [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }]
};

/* Plays one entrance on an element. Returns the Animation, or null when motion is off. */
export function enter(el, kind = 'forward', ms = DUR.slow) {
  if (!el || reduced() || typeof el.animate !== 'function') return null;
  return el.animate(keyframes[kind] ?? keyframes.fade, { duration: ms, easing: EASE.out, fill: 'backwards' });
}

/* Gives the first `max` children an index for CSS staggering (animation-delay: calc(var(--i) * 28ms)). */
export function stagger(container, selector = ':scope > *', max = 10) {
  if (!container) return;
  [...container.querySelectorAll(selector)].slice(0, max).forEach((el, i) => el.style.setProperty('--i', String(i)));
}

/* Scrolls an element into view without animating when the person asked for reduced motion. */
export function reveal(el, options = {}) {
  if (!el?.scrollIntoView) return;
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth', ...options });
}

/* Replays a one-shot CSS class (for example the favourite star "pop") without leaving it set. */
export function pulse(el, cls = 'is-pulse', ms = DUR.slow) {
  if (!el || reduced()) return;
  el.classList.remove(cls);
  void el.offsetWidth; /* restart the animation */
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms + 40);
}
