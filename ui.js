// Gemeinsame Oberflächen-Helfer: Zahlenformat, Einheiten, Eingabebindung, Meldungen.
import { fromMrad } from './core/ballistics.js';
import { state, activeProfile, changed } from './store.js';

export const $ = (id) => document.getElementById(id);

export function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function fmt(n, digits = 1) {
  const rounded = Number(n.toFixed(digits)) || 0; // verhindert "-0"
  return rounded.toLocaleString('de-AT', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export const UNIT_LABEL = { mrad: 'mrad', moa: 'MOA' };

export function angleText(mrad, digits = 2) {
  const unit = activeProfile().reticleUnit;
  return `${fmt(Math.abs(fromMrad(mrad, unit)), digits)} ${UNIT_LABEL[unit]}`;
}

export const WIND_UNITS = { ms: { label: 'm/s', perMs: 1 }, kmh: { label: 'km/h', perMs: 3.6 } };
export function windText(ms) {
  const unit = WIND_UNITS[state.settings.windUnit];
  return `${fmt(ms * unit.perMs)} ${unit.label}`;
}

export function clockText(deg) {
  const minutes = Math.round(deg * 2); // 360° = 720 min
  const hour = Math.floor(minutes / 60) % 12 || 12;
  return `${hour}:${String(minutes % 60).padStart(2, '0')} Uhr`;
}

const COMPASS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
export const compassText = (deg) => `${COMPASS[Math.round(deg / 45) % 8]} (${fmt(deg, 0)}°)`;

// <input data-bind="conditions.tempC"> <-> state. Mit data-nullable bedeutet ein leeres Feld "nicht gesetzt",
// mit data-wind wird in der eingestellten Windeinheit angezeigt.
function boundTarget(el) {
  const [group, key] = el.dataset.bind.split('.');
  return [state[group], key];
}

const displayFactor = (el) => ('wind' in el.dataset ? WIND_UNITS[state.settings.windUnit].perMs : 1);
const isNumeric = (el) => el.type === 'number' || el.type === 'range';

function readInput(el) {
  const [target, key] = boundTarget(el);
  if (el.type === 'checkbox') target[key] = el.checked;
  else if (!isNumeric(el)) target[key] = el.value;
  else if (el.value === '' && 'nullable' in el.dataset) target[key] = null;
  else if (el.value !== '' && el.validity.valid) target[key] = Number(el.value) / displayFactor(el);
  else return; // leer oder außerhalb der Grenzen: letzten gültigen Wert behalten
  changed();
}

// Regler, Windrose und am iPhone auch Knöpfe nehmen einem Eingabefeld den Fokus nicht ab. Es bliebe aktiv: Das Handy
// holt es bei jeder Änderung zurück ins Bild, und syncInputs() würde seinen Inhalt nicht mehr nachführen.
function leaveField(e) {
  const field = document.activeElement;
  if (field.matches('input') && e.target !== field && e.target.closest('label')?.control !== field) field.blur();
}

export function bindInputs() {
  document.addEventListener('pointerdown', (e) => { if (e.target.closest('input[type=range], #wind-dial')) leaveField(e); }, true);
  document.addEventListener('click', leaveField, true);
  for (const el of document.querySelectorAll('[data-bind]')) {
    el.addEventListener('input', () => readInput(el));
    el.addEventListener('blur', syncInputs);
  }
}

export function syncInputs() {
  for (const el of document.querySelectorAll('[data-bind]')) {
    if (el === document.activeElement && el.type === 'number') continue; // nicht beim Tippen überschreiben
    const [target, key] = boundTarget(el);
    const value = target[key];
    if (el.type === 'checkbox') el.checked = value;
    else if (isNumeric(el) && value !== null) el.value = Math.round(value * displayFactor(el) * 1000) / 1000;
    else el.value = value ?? '';
  }
  for (const el of document.querySelectorAll('[data-wind-label]')) el.textContent = WIND_UNITS[state.settings.windUnit].label;
  for (const el of document.querySelectorAll('[data-angle-label]')) el.textContent = UNIT_LABEL[activeProfile().reticleUnit];
}

let toastTimer;
export function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500);
}
