import { requestExpandedMode, exitExpandedMode, getWebViewMode } from '@devvit/web/client';

const PENDING_LAUNCH_KEY = 'parkit_pending_launch_v1';

export function isDevvitRuntime() {
  return typeof globalThis !== 'undefined' && typeof globalThis.devvit !== 'undefined' && Boolean(globalThis.devvit?.entrypoints);
}

export function isDevvitInline() {
  return isDevvitRuntime() && !isExpandedView();
}

export function isExpandedView() {
  if (isDevvitRuntime()) {
    try {
      return getWebViewMode() === 'expanded';
    } catch {
      return false;
    }
  }
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

export function savePendingLaunch(payload) {
  const data = JSON.stringify({ ...payload, ts: Date.now() });
  try {
    sessionStorage.setItem(PENDING_LAUNCH_KEY, data);
  } catch {
  }
  try {
    localStorage.setItem(PENDING_LAUNCH_KEY, data);
  } catch {
  }
}

export function consumePendingLaunch() {
  let raw = null;
  try {
    raw = sessionStorage.getItem(PENDING_LAUNCH_KEY);
    if (raw) sessionStorage.removeItem(PENDING_LAUNCH_KEY);
  } catch {
  }
  try {
    const lsRaw = localStorage.getItem(PENDING_LAUNCH_KEY);
    if (lsRaw) {
      localStorage.removeItem(PENDING_LAUNCH_KEY);
      if (!raw) raw = lsRaw;
    }
  } catch {
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (Date.now() - Number(parsed.ts || 0) > 12000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function tryExpandOnUserAction(event, launchPayload = null) {
  if (!isDevvitRuntime() || isExpandedView()) return false;
  if (!event || !event.isTrusted || event.type !== 'click') return false;
  if (launchPayload) {
    savePendingLaunch(launchPayload);
  }
  try {
    requestExpandedMode(event, 'default');
    return true;
  } catch {
    return false;
  }
}

export function toggleExpandView(event) {
  if (isDevvitRuntime()) {
    if (!event || !event.isTrusted || event.type !== 'click') return;
    try {
      if (isExpandedView()) {
        exitExpandedMode(event);
      } else {
        requestExpandedMode(event, 'default');
      }
    } catch {
    }
    return;
  }

  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } else {
      const root = document.documentElement;
      if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
      else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
    }
  } catch {
  }
}
