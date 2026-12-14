/* global __APP_VERSION__, __BUILD_ID__ */

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.1.0';
export const BUILD_ID = typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : APP_VERSION;

let reloading = false;

export async function forceReloadLatestVersion(remoteInfo, onBeforeReload) {
  if (reloading) return;
  const remoteBuildId = remoteInfo?.buildId || remoteInfo?.version;
  if (!remoteBuildId || remoteBuildId === BUILD_ID) return;

  // Prevent reload loops if browser cache stubbornly serves same bundle
  const loopKey = 'monopoly_reloaded_build';
  if (sessionStorage.getItem(loopKey) === remoteBuildId) {
    return;
  }
  sessionStorage.setItem(loopKey, remoteBuildId);
  reloading = true;

  if (typeof onBeforeReload === 'function') {
    onBeforeReload(remoteInfo);
  }

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // Proceed to hard reload even if SW/Cache API throws
  }

  setTimeout(() => {
    window.location.reload();
  }, 500);
}

export async function checkForAppUpdate(onBeforeReload) {
  if (reloading) return null;
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) return null;
    const remote = await res.json();
    if (
      (remote?.buildId && remote.buildId !== BUILD_ID) ||
      (remote?.version && remote.version !== APP_VERSION)
    ) {
      await forceReloadLatestVersion(remote, onBeforeReload);
      return remote;
    }
  } catch {
    // Ignore transient network failures
  }
  return null;
}

export function startAutoUpdateWatcher(onBeforeReload) {
  checkForAppUpdate(onBeforeReload);

  const onVisible = () => {
    if (document.visibilityState === 'visible') {
      checkForAppUpdate(onBeforeReload);
    }
  };
  const onFocus = () => checkForAppUpdate(onBeforeReload);

  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', onFocus);

  let swListener = null;
  if ('serviceWorker' in navigator) {
    swListener = () => {
      if (!reloading) {
        reloading = true;
        window.location.reload();
      }
    };
    navigator.serviceWorker.addEventListener('controllerchange', swListener);
  }

  const intervalId = setInterval(() => checkForAppUpdate(onBeforeReload), 45_000);

  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('focus', onFocus);
    clearInterval(intervalId);
    if (swListener && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('controllerchange', swListener);
    }
  };
}
