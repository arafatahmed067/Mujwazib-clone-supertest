/* MUWAZIB 0.20.1 — Safe Service Worker & Update Manager */
import { safeSetItem } from './storage.js';

const AUTO_KEY = 'muwazib-auto-update-v1';

export const isAutoUpdateEnabled = () => {
  try { return localStorage.getItem(AUTO_KEY) !== 'false'; } catch { return true; }
};

export const setAutoUpdateEnabled = (v) => {
  safeSetItem(AUTO_KEY, v ? 'true' : 'false', { critical: false });
};

export const pwa = {
  installEvent: null,
  waiting: null,
  reg: null,
  ready: false,
  installed: typeof matchMedia === 'function' ? matchMedia('(display-mode: standalone)').matches : false,
};

let reloading = false;
let controllerBound = false;
let onChangeCb = () => {};
let pendingUpdateTimer = null;

function waitForInstall(worker, timeoutMs = 15000) {
  if (!worker) return Promise.resolve(false);
  if (worker.state === 'installed' && navigator.serviceWorker?.controller) {
    pwa.waiting = worker;
    onChangeCb();
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (found) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.removeEventListener('statechange', onState);
      resolve(found);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    const onState = () => {
      if (worker.state === 'installed') {
        if (navigator.serviceWorker?.controller) {
          pwa.waiting = worker;
          onChangeCb();
          finish(true);
        } else {
          // First install, not an update over an existing controller
          finish(false);
        }
      } else if (worker.state === 'redundant') {
        finish(false);
      }
    };
    worker.addEventListener('statechange', onState);
  });
}

/**
 * Checks for a newer service worker safely.
 * Returns { status: 'offline' | 'no-reg' | 'update-found' | 'up-to-date' | 'error' }.
 * Never wipes caches or reloads the page.
 */
export async function triggerUpdateCheck() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'offline' };
  }
  if (!pwa.reg) {
    try {
      if (navigator.serviceWorker?.getRegistration) {
        pwa.reg = (await navigator.serviceWorker.getRegistration()) || null;
      }
    } catch { /* ignore */ }
  }
  if (!pwa.reg) return { status: 'no-reg' };
  if (pwa.reg.waiting) {
    pwa.waiting = pwa.reg.waiting;
    onChangeCb();
    return { status: 'update-found' };
  }
  try {
    await pwa.reg.update();
    if (pwa.reg.waiting) {
      pwa.waiting = pwa.reg.waiting;
      onChangeCb();
      return { status: 'update-found' };
    }
    if (pwa.reg.installing) {
      const installed = await waitForInstall(pwa.reg.installing);
      if (installed) return { status: 'update-found' };
    }
    return { status: 'up-to-date' };
  } catch {
    return { status: 'error' };
  }
}

/**
 * Explicit "Repair / reset app cache" action (online only).
 * Unregisters service workers and clears ONLY shell caches (`muwazib-shell-*`).
 * NEVER touches IndexedDB or localStorage user data.
 */
export async function hardRefreshApp() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, reason: 'offline' };
  }
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const r of regs) {
        await r.unregister().catch(() => {});
      }
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('muwazib-shell-')).map((k) => caches.delete(k)));
    }
  } catch {
    return { ok: false, reason: 'error' };
  }
  const url = new URL(location.href);
  url.searchParams.set('_v', String(Date.now()));
  location.replace(url.toString());
  return { ok: true };
}

function bindControllerChange() {
  if (controllerBound || !navigator.serviceWorker) return;
  controllerBound = true;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (pendingUpdateTimer) {
      clearTimeout(pendingUpdateTimer);
      pendingUpdateTimer = null;
    }
    // Reload ONLY after the user explicitly tapped "Update now" (update() sets reloading = true)
    // and guard against firing more than once.
    if (!reloading) return;
    location.reload();
  });
}

export function startPwa(changed) {
  onChangeCb = changed || (() => {});
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pwa.installEvent = e;
    onChangeCb();
  });
  addEventListener('appinstalled', () => {
    pwa.installed = true;
    pwa.installEvent = null;
    onChangeCb();
  });
  bindControllerChange();
  navigator.serviceWorker?.register('service-worker.js', { updateViaCache: 'none' }).then((r) => {
    pwa.reg = r;
    const ready = (w) => {
      pwa.waiting = w;
      onChangeCb();
    };
    if (r.waiting) ready(r.waiting);
    r.addEventListener('updatefound', () => {
      const w = r.installing;
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) {
          ready(w);
        }
      });
    });
    if (isAutoUpdateEnabled()) {
      r.update().catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && isAutoUpdateEnabled() && navigator.onLine !== false) {
          r.update().catch(() => {});
        }
      });
      addEventListener('online', () => {
        if (isAutoUpdateEnabled()) r.update().catch(() => {});
      });
    }
  }).catch(() => {});
}

export async function install() {
  const e = pwa.installEvent;
  pwa.installEvent = null;
  e.prompt();
  return (await e.userChoice).outcome;
}

/**
 * Activates the waiting service worker and triggers ONE reload on controllerchange.
 * Calls failed() if controllerchange does not fire within 8 seconds.
 */
export function update(failed) {
  if (!pwa.waiting) {
    if (typeof failed === 'function') failed();
    return;
  }
  bindControllerChange();
  reloading = true;
  if (pendingUpdateTimer) clearTimeout(pendingUpdateTimer);
  pendingUpdateTimer = setTimeout(() => {
    reloading = false;
    pendingUpdateTimer = null;
    if (typeof failed === 'function') failed();
  }, 8000);
  pwa.waiting.postMessage('skip');
}
