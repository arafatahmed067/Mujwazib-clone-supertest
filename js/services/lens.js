/* ==========================================================================
   0.18.0 Liquid Glass Sliding Lens (zero dependencies, GPU-only FLIP transform).
   Moves the active pill smoothly across #nav (sidebar + mobile pill dock) and
   segmented tab/mode bars without animating layout properties (width/height/top/left).
   Respects prefers-reduced-motion: reduce.
   ========================================================================== */
import { reduced } from './motion.js';

const SPRING = 'cubic-bezier(.22, 1.16, .36, 1)';
const DUR_LENS = 320;
const SEG_SELECTOR = '.segmented, .qr-modes, .dk-tabs, #kn .kn-seg, #kn .kn-tabs, .rd-sizes';

let prevNav = null;
const prevSegs = new Map();
let resizeBound = false;

const isMobileDock = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(max-width: 800px)').matches
    : false;

function placeAndGlide(lens, prev, curr, animate) {
  const { x, y, w, h } = curr;
  lens.style.width = `${w}px`;
  lens.style.height = `${h}px`;
  lens.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  lens.style.opacity = '1';

  if (!animate || !prev || reduced() || typeof lens.animate !== 'function') return;
  const dx = prev.x - x;
  const dy = prev.y - y;
  const sx = w > 0 ? prev.w / w : 1;
  const sy = h > 0 ? prev.h / h : 1;
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;

  lens.getAnimations?.().forEach((a) => a.cancel());
  lens.animate(
    [
      { transform: `translate3d(${x + dx}px, ${y + dy}px, 0) scale(${sx}, ${sy})` },
      { transform: `translate3d(${x}px, ${y}px, 0) scale(1, 1)` },
    ],
    { duration: DUR_LENS, easing: SPRING, fill: 'none' }
  );
}

function measureIn(container, item) {
  const cr = container.getBoundingClientRect();
  const ir = item.getBoundingClientRect();
  if (ir.width === 0 || ir.height === 0) return null;
  return {
    x: ir.left - cr.left + (container.scrollLeft || 0),
    y: ir.top - cr.top + (container.scrollTop || 0),
    w: ir.width,
    h: ir.height,
  };
}

export function syncNavLens(navEl = document.getElementById('nav'), animate = true) {
  if (!navEl) return;
  const active = navEl.querySelector('a[aria-current="page"]');
  let lens = navEl.querySelector(':scope > .nav-lens');
  if (!active) {
    if (lens) lens.style.opacity = '0';
    return;
  }
  if (!lens) {
    lens = document.createElement('span');
    lens.className = 'nav-lens';
    lens.setAttribute('aria-hidden', 'true');
    navEl.prepend(lens);
  }
  const curr = measureIn(navEl, active);
  if (!curr) {
    lens.style.opacity = '0';
    return;
  }
  const mobile = isMobileDock();
  const canAnimate = animate && prevNav && prevNav.mobile === mobile && prevNav.route !== active.getAttribute('href');
  placeAndGlide(lens, canAnimate ? prevNav.rect : null, curr, canAnimate);
  prevNav = { rect: curr, mobile, route: active.getAttribute('href') };
}

function segKey(bar, idx) {
  const aria = bar.getAttribute('aria-labelledby') || bar.getAttribute('aria-label') || '';
  const id = bar.id || '';
  const cls = [...bar.classList].sort().join('.');
  return `${cls}|${id}|${aria}|${idx}`;
}

export function syncSegmentedLenses(root = document.getElementById('main'), animate = true) {
  if (!root) return;
  const bars = root.querySelectorAll(SEG_SELECTOR);
  bars.forEach((bar, idx) => {
    const active = bar.querySelector('button[aria-pressed="true"], button[aria-current="true"]');
    let lens = bar.querySelector(':scope > .seg-lens');
    if (!active) {
      if (lens) lens.style.opacity = '0';
      return;
    }
    if (!lens) {
      lens = document.createElement('span');
      lens.className = 'seg-lens';
      lens.setAttribute('aria-hidden', 'true');
      bar.prepend(lens);
    }
    const curr = measureIn(bar, active);
    if (!curr) {
      lens.style.opacity = '0';
      return;
    }
    const key = segKey(bar, idx);
    const prev = prevSegs.get(key);
    const label = active.id || active.textContent.trim();
    const canAnimate = animate && prev && prev.label !== label;
    placeAndGlide(lens, canAnimate ? prev.rect : null, curr, canAnimate);
    prevSegs.set(key, { rect: curr, label });
    bar.classList.add('has-seg-lens');
  });
}

export function initLensListeners() {
  if (resizeBound || typeof window === 'undefined') return;
  resizeBound = true;

  let raf = 0;
  const snapAll = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      syncNavLens(document.getElementById('nav'), false);
      syncSegmentedLenses(document.getElementById('main'), false);
    });
  };
  window.addEventListener('resize', snapAll, { passive: true });
  window.addEventListener('orientationchange', snapAll, { passive: true });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest?.('button');
    if (!btn) return;
    if (btn.closest(SEG_SELECTOR)) {
      requestAnimationFrame(() => syncSegmentedLenses(document.getElementById('main'), true));
    }
  });
}
