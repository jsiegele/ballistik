// Einstellungen: Darstellung, Bildschirm wach halten, Sicherung.
import { state, replaceState } from '../store.js';
import { $, toast } from '../ui.js';
import { shareFile } from '../share.js';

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

async function loadBackup(file) {
  try {
    const saved = JSON.parse(await file.text());
    if (!saved.profiles?.length) throw new Error('keine Profile');
    if (!confirm(`Sicherung mit ${saved.profiles.length} Profilen einspielen? Der aktuelle Stand wird ersetzt.`)) return;
    replaceState(saved);
    location.reload();
  } catch {
    toast('Diese Datei ist keine Ballistik-Sicherung.');
  }
}

export function initSettings() {
  $('open-settings').addEventListener('click', () => $('settings').showModal());
  for (const button of document.querySelectorAll('[data-close]')) button.addEventListener('click', () => button.closest('dialog').close());
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  $('backup-save').addEventListener('click', () => {
    const date = new Date().toISOString().slice(0, 10);
    shareFile(`ballistik-sicherung-${date}.json`, new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' }));
  });
  $('backup-load').addEventListener('click', () => $('backup-file').click());
  $('backup-file').addEventListener('change', (e) => { if (e.target.files[0]) loadBackup(e.target.files[0]); e.target.value = ''; });
  darkMedia.addEventListener('change', applySettings);
  document.addEventListener('visibilitychange', updateWakeLock);
}
