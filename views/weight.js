// Gewichtsfeld mit eigener Einheit (g oder Grain), gemeinsam für Profil und geführtes Einrichten.
import { GRAINS_PER_GRAM, weightMismatch } from '../core/bullet.js';
import { state, changed } from '../store.js';
import { $, fmt } from '../ui.js';

const UNITS = { g: { label: 'g', perGram: 1, digits: 2 }, gr: { label: 'Grain', perGram: GRAINS_PER_GRAM, digits: 1 } };
const unit = () => UNITS[state.settings.weightUnit];

const inputValue = (weightG) => Number((weightG * unit().perGram).toFixed(unit().digits));
export const readWeightG = (id) => $(id).valueAsNumber / unit().perGram;

export function weightText(weightG) {
  return state.settings.weightUnit === 'gr' ? `${fmt(weightG * GRAINS_PER_GRAM, 0)} Grain` : `${fmt(weightG)} g`;
}

export function weightFieldHtml(id, weightG) {
  const options = Object.entries(UNITS).map(([key, { label }]) => `<option value="${key}"${key === state.settings.weightUnit ? ' selected' : ''}>${label}</option>`).join('');
  return `<div class="weight-field"><label for="${id}">Geschossgewicht</label>
    <div><input id="${id}" type="number" inputmode="decimal" min="0" step="any" value="${weightG ? inputValue(weightG) : ''}" required><select id="${id}-unit" aria-label="Einheit des Gewichts">${options}</select></div>
    <p id="${id}-note" class="notice bad" role="alert" hidden></p></div>`;
}

export function weightProblem(weightG, diameterMm, unitKey) {
  const mismatch = weightMismatch(weightG, diameterMm);
  if (!mismatch) return null;
  const entered = `${(weightG * UNITS[unitKey].perGram).toLocaleString('de-AT', { maximumFractionDigits: 1 })} ${UNITS[unitKey].label}`;
  if (mismatch === 'heavy') return `${entered} ist für dieses Geschoss zu schwer.${unitKey === 'g' ? ' Meinst du Grain? Dann stell die Einheit um.' : ''}`;
  return `${entered} ist für dieses Geschoss zu leicht.${unitKey === 'gr' ? ' Meinst du Gramm? Dann stell die Einheit um.' : ''}`;
}

// Zeigt das Problem unter dem Feld an. Ein leeres Feld meldet der Aufrufer als Pflichtfeld.
export function weightIsPlausible(id, diameterMm) {
  const weightG = readWeightG(id);
  const problem = Number.isNaN(weightG) ? null : weightProblem(weightG, diameterMm, state.settings.weightUnit);
  $(`${id}-note`).hidden = !problem;
  $(`${id}-note`).textContent = problem ?? '';
  return !problem;
}

export function bindWeight(id, diameterMm, onInput) {
  $(id).addEventListener('input', () => { weightIsPlausible(id, diameterMm()); onInput(); });
  $(`${id}-unit`).addEventListener('change', () => {
    const weightG = readWeightG(id);
    const convert = weightIsPlausible(id, diameterMm());
    state.settings.weightUnit = $(`${id}-unit`).value;
    // Eine unmögliche Zahl war in der anderen Einheit gemeint und bleibt deshalb stehen.
    if (convert && weightG) $(id).value = inputValue(weightG);
    weightIsPlausible(id, diameterMm());
    changed();
    if (!convert) onInput();
  });
}
