// Einstellungen: Darstellung, Bildschirm wach halten.
import { state } from '../store.js';
import { $ } from '../ui.js';

let wakeLock = null;

async function updateWakeLock() {
  const wanted = state.settings.keepAwake && document.visibilityState === 'visible';
  if (wanted && !wakeLock) {
    wakeLock = await navigator.wakeLock?.request('screen').catch(() => null); // z. B. im Stromsparmodus verweigert
    wakeLock?.addEventListener('release', () => { wakeLock = null; });
  } else if (!wanted && wakeLock) await wakeLock.release();
}

const darkMedia = matchMedia('(prefers-color-scheme: dark)');

export function applySettings() {
  const { theme } = state.settings;
  const resolved = theme === 'auto' ? (darkMedia.matches ? 'night' : 'day') : theme;
  if (document.documentElement.dataset.theme !== resolved) {
    document.documentElement.dataset.theme = resolved;
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    window.Capacitor?.Plugins?.SystemBars?.setStyle({ style: resolved === 'day' ? 'LIGHT' : 'DARK' });
  }
  document.documentElement.toggleAttribute('data-simple', state.settings.simple);
  updateWakeLock();
}

export function initSettings() {
  $('open-settings').addEventListener('click', () => $('settings').showModal());
  for (const button of document.querySelectorAll('[data-close]')) button.addEventListener('click', () => button.closest('dialog').close());
  for (const dialog of document.querySelectorAll('dialog:not(#terms)')) dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  darkMedia.addEventListener('change', applySettings);
  document.addEventListener('visibilitychange', updateWakeLock);
}
