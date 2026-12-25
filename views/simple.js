// Einfache Ansicht: Höhe, Entfernung und Schusswinkel. Alles andere ist ausgeblendet.
import { state, changed } from '../store.js';
import { $, fmt, toast } from '../ui.js';

// Wind und Luft sind hier nicht einstellbar, daher immer dazusagen, womit gerechnet wurde.
export function assumptionText({ tempC, pressureHpa }) {
  return `Ohne Wind. Luft wie beim Einschießen: ${fmt(tempC, 0)} °C, ${pressureHpa.toFixed(0)} hPa.`;
}

function setSimple(on) {
  state.settings.simple = on;
  changed();
  location.hash = 'shot';
  scrollTo(0, 0);
  toast(on ? 'Einfache Ansicht: Höhe ohne Wind.' : 'Alle Funktionen sind wieder da. Prüfe Wind und Luft.');
}

export function initSimple() {
  for (const button of document.querySelectorAll('[data-simple-on]')) {
    button.addEventListener('click', () => { $('settings').close(); setSimple(button.dataset.simpleOn === 'true'); });
  }
}
