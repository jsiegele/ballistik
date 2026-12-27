// Anzeige „Offline“ neben dem Profil.
import { $, toast } from '../ui.js';

const show = (online) => { $('offline-badge').hidden = online; };

export function initOffline() {
  $('offline-badge').addEventListener('click', () => toast('Kein Netz. Die App rechnet normal weiter, nur neues Wetter kann sie nicht holen.'));
  const android = window.Capacitor?.Plugins?.NetworkStatus; // navigator.onLine zählt dort ein VPN auch ohne Empfang als Netz
  if (android) {
    android.addListener('change', ({ online }) => show(online));
    android.get().then(({ online }) => show(online));
    return;
  }
  show(navigator.onLine);
  window.addEventListener('online', () => show(true));
  window.addEventListener('offline', () => show(false));
}
