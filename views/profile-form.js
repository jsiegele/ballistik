// Profilformular: Eingaben landen in einem Entwurf und gelten erst nach „Speichern“.
import { stabilityFactor } from '../core/ballistics.js';
import { state, activeProfile, changed, solverConditions } from '../store.js';
import { $, fmt, toast } from '../ui.js';
import { RETICLE_STYLES } from './reticle.js';
import { initRifles, renderTwistNote, stabilityIsKnown } from './rifles.js';
import { bindWeight, readWeightG, weightFieldHtml, weightIsPlausible } from './weight.js';

const WEIGHT_ID = 'p-weightG';

let draft; // Kopie des aktiven Profils
let edited = false;
let formUnits; // Einheiten, mit denen das Formular zuletzt aufgebaut wurde

const CLICKS = [
  ['mrad|0.1', '0,1 mrad = 1 cm'], ['mrad|0.05', '0,05 mrad = 5 mm'], ['mrad|0.2', '0,2 mrad = 2 cm'],
  ['moa|0.25', '1/4 MOA'], ['moa|0.125', '1/8 MOA'], ['moa|0.5', '1/2 MOA'],
];

// Umrechnung für „Zoll, fps“. Gespeichert wird immer metrisch.
const IMPERIAL = {
  length: { unit: 'Zoll', factor: 1 / 25.4, digits: 3 },
  speed: { unit: 'fps', factor: 1 / 0.3048, digits: 0 },
};

const SECTIONS = [
  ['Waffe', [
    { key: 'name', label: 'Profilname', type: 'text' },
    { key: 'caliber', label: 'Kaliber', type: 'text', list: 'calibers' },
    { key: 'rifle', label: 'Waffe', type: 'text' },
    { key: 'sightHeightCm', label: 'Visierhöhe', unit: 'cm', min: 0, max: 20 },
    { key: 'twistMm', label: 'Dralllänge', unit: 'mm', kind: 'length', min: 50, max: 1500 },
    { key: 'groupCm', label: 'Streukreis', unit: 'cm auf 100 m', min: 0.2, max: 50 },
    { key: 'twistRight', label: 'Rechtsdrall', type: 'check' },
  ]],
  ['Einschuss', [
    { key: 'zeroRangeM', label: 'Eingeschossen auf', unit: 'm', min: 10, max: 600 },
    { key: 'zeroHeightCm', label: 'Treffer liegen dort', unit: 'cm hoch', min: -30, max: 30, signed: true },
    { key: 'zeroTempC', label: 'Temperatur', unit: '°C', min: -40, max: 60, signed: true },
    { key: 'zeroPressureHpa', label: 'Luftdruck am Ort', unit: 'hPa', min: 500, max: 1100 },
  ]],
  ['Geschoss', [
    { key: 'weightG', type: 'weight' },
    { key: 'diameterMm', label: 'Durchmesser', unit: 'mm', kind: 'length', min: 4, max: 15 },
    { key: 'lengthMm', label: 'Länge', unit: 'mm', kind: 'length', min: 4, max: 80 },
    { key: 'bc', label: 'BC', unit: 'lb/in²', min: 0.03, max: 1.5 },
    { key: 'dragModel', label: 'BC-Modell', options: [['G1', 'G1'], ['G7', 'G7']] },
    { key: 'minEnergyJ', label: 'Mindestenergie', unit: 'J, 0 = aus', min: 0, max: 20000 },
  ]],
  ['Mündungsgeschwindigkeit', [
    { key: 'v0', label: 'V0', unit: 'm/s', kind: 'speed', min: 150, max: 1500 },
    { key: 'v0TempC', label: 'gemessen bei', unit: '°C', min: -40, max: 60, signed: true },
    { key: 'powderSens', label: 'Änderung', unit: 'm/s pro °C', min: -5, max: 5, signed: true },
    { key: 'v0Sd', label: 'Streuung (SD)', unit: 'm/s', min: 0, max: 50 },
  ]],
  ['Optik', [
    { key: 'click', label: 'Klick auf 100 m', options: CLICKS },
    { key: 'clicksPerRev', label: 'Klicks je Umdrehung', unit: '', min: 0, max: 400 },
    { key: 'reticleUnit', label: 'Winkel in', options: [['mrad', 'mrad'], ['moa', 'MOA']] },
    { key: 'reticleStyle', label: 'Absehen', options: RETICLE_STYLES },
    { key: 'focalPlane', label: 'Bildebene', options: [['FFP', '1. Bildebene'], ['SFP', '2. Bildebene']] },
    { key: 'reticleMag', label: 'Teilung stimmt bei', unit: 'fach', min: 1, max: 80 },
  ]],
];

const conversion = (field) => (state.settings.loadUnits === 'imperial' && IMPERIAL[field.kind]) || { unit: field.unit, factor: 1, digits: 3 };

function fieldHtml(field) {
  const id = `p-${field.key}`;
  if (field.type === 'weight') return weightFieldHtml(id, draft.weightG);
  if (field.type === 'check') return `<label class="check"><input id="${id}" type="checkbox"> ${field.label}</label>`;
  if (field.options) return `<label>${field.label}<select id="${id}">${field.options.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
  if (field.type === 'text') return `<label>${field.label}<input id="${id}" type="text"${field.list ? ` list="${field.list}"` : ''}></label>`;
  const { unit, factor } = conversion(field);
  // Android zeigt mit inputmode=decimal kein Minuszeichen.
  const keyboard = field.signed ? '' : 'inputmode="decimal"';
  return `<label>${field.label} <span>${unit}</span><input id="${id}" type="number" ${keyboard} min="${field.min * factor}" max="${field.max * factor}" step="any" required></label>`;
}

function writeField(field, el) {
  if (field.key === 'click') {
    const [unit, value] = el.value.split('|');
    draft.clickUnit = unit;
    draft.clickValue = Number(value);
    draft.clickKnown = true;
  } else if (field.type === 'check') draft[field.key] = el.checked;
  else if (field.type === 'text' || field.options) draft[field.key] = el.value;
  else if (el.value !== '' && el.validity.valid) draft[field.key] = Number(el.value) / conversion(field).factor;
  if (field.key === 'twistMm' || field.key === 'twistRight' || (field.key === 'caliber' && draft.twistSource !== 'manual')) draft.twistSource = 'manual';
  if (field.key === 'lengthMm') draft.lengthEstimated = false;
  markEdited();
}

function fillField(field, el) {
  if (field.key === 'click') el.value = `${draft.clickUnit}|${draft.clickValue}`;
  else if (field.type === 'check') el.checked = draft[field.key];
  else if (field.type === 'text' || field.options) el.value = draft[field.key];
  else {
    const { factor, digits } = conversion(field);
    el.value = Number((draft[field.key] * factor).toFixed(digits));
  }
}

// Baut die Felder aus dem Entwurf auf, auch wenn nur die Einheiten gewechselt haben.
function buildForm() {
  formUnits = state.settings.loadUnits;
  $('profile-form').innerHTML = SECTIONS.map(([title, fields]) => `<fieldset class="card"><legend>${title}</legend>
    <div class="grid">${fields.map(fieldHtml).join('')}</div>
    ${title === 'Waffe' ? '<p id="twist-note" class="hint"></p><button type="button" id="twist-usual" hidden>Üblichen Drall übernehmen</button><button type="button" id="pick-rifle">Aus Waffenliste wählen</button>' : ''}
    ${title === 'Einschuss' ? '<p class="hint">Fleck eingeschossen: 0. Vier cm hoch: 4. Zwei cm tief: −2. Temperatur und Luftdruck gelten für den Tag des Einschießens; im Zweifel so lassen.</p><button type="button" id="zero-now" class="expert">Luftwerte vom Schuss-Bildschirm übernehmen</button>' : ''}
    ${title === 'Geschoss' ? '<p id="stability" class="hint"></p>' : ''}</fieldset>`).join('');
  for (const field of SECTIONS.flatMap(([, fields]) => fields)) {
    if (field.type === 'weight') continue;
    const el = $(`p-${field.key}`);
    fillField(field, el);
    el.addEventListener('input', () => writeField(field, el));
  }
  bindWeight(WEIGHT_ID, () => draft.diameterMm, () => {
    const weightG = readWeightG(WEIGHT_ID);
    if (weightG > 0) draft.weightG = weightG;
    markEdited();
  });
  $('zero-now').addEventListener('click', () => {
    const { tempC, pressureHpa } = solverConditions();
    editDraft({ zeroTempC: tempC, zeroPressureHpa: Math.round(pressureHpa) });
  });
}

function markEdited() {
  edited = true;
  renderForm();
}

// Für Knöpfe, die mehrere Felder auf einmal setzen.
function editDraft(values) {
  Object.assign(draft, values);
  buildForm();
  markEdited();
}

export function openForm() {
  draft = { ...activeProfile() };
  edited = false;
  buildForm();
  renderForm();
}

export function renderForm() {
  if (formUnits !== state.settings.loadUnits) buildForm();
  renderTwistNote(draft);
  const sg = stabilityFactor(draft, draft.v0, draft.zeroTempC, draft.zeroPressureHpa);
  const verdict = sg < 1 ? 'instabil' : sg < 1.3 ? 'knapp stabil' : 'stabil';
  $('stability').textContent = stabilityIsKnown(draft)
    ? `Stabilität Sg ${fmt(sg, 2)}: ${verdict}. Ab 1,5 ist reichlich Reserve.`
    : `Stabilität grob geschätzt: Sg ${fmt(sg, 2)}. Verlässlich wird sie mit ${draft.lengthEstimated ? 'gemessener Geschosslänge' : ''}${draft.lengthEstimated && draft.twistSource === 'caliber' ? ' und ' : ''}${draft.twistSource === 'caliber' ? 'dem Drall deiner Waffe' : ''}.`;
  $('save-note').textContent = edited ? 'Änderungen noch nicht gespeichert' : 'Alles gespeichert';
  $('save-bar').classList.toggle('pending', edited);
  $('p-save').disabled = !edited;
  $('p-discard').hidden = !edited;
}

function saveForm() {
  const invalid = $('profile-form').querySelector('input:invalid');
  if (invalid) {
    const label = invalid.labels[0].firstChild.textContent.trim();
    const limit = (value) => Number(value).toLocaleString('de-AT', { maximumFractionDigits: 2 });
    toast(`Nicht gespeichert: „${label}“ braucht eine Zahl${invalid.max ? ` von ${limit(invalid.min)} bis ${limit(invalid.max)}` : ''}.`);
    invalid.focus();
    return;
  }
  if (!weightIsPlausible(WEIGHT_ID, draft.diameterMm)) {
    toast('Nicht gespeichert: Das Geschossgewicht passt nicht.');
    $(WEIGHT_ID).focus();
    return;
  }
  Object.assign(activeProfile(), draft, { isExample: false });
  edited = false;
  changed();
  toast(`Profil „${draft.name}“ gespeichert.`);
}

// Fragt nach, bevor ungespeicherte Änderungen verloren gehen. false = im Formular bleiben.
export function mayLeaveForm() {
  if (!edited) return true;
  if (!confirm(`Änderungen an „${draft.name}“ sind nicht gespeichert. Trotzdem weiter und die Änderungen verwerfen?`)) return false;
  openForm();
  return true;
}

export function initForm() {
  initRifles(() => draft, editDraft);
  $('profile-form').addEventListener('submit', (e) => { e.preventDefault(); saveForm(); });
  $('p-save').addEventListener('click', saveForm);
  $('p-discard').addEventListener('click', openForm);
  // Alles, was das gespeicherte Profil verwendet oder wechselt, trägt data-leaves-form.
  $('view-profiles').addEventListener('click', (e) => {
    if (e.target.closest('[data-leaves-form]') && !mayLeaveForm()) e.stopPropagation();
  }, true);
}
