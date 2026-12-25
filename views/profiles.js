// Profile: Auswahl, Formular für Waffe, Munition und Optik, Übernahme aus der Munitionsliste.
import { stabilityFactor } from '../core/ballistics.js';
import { confirmedDistance } from '../core/confirm.js';
import { LOADS } from '../loads.js';
import { state, activeProfile, addProfile, newProfile, profilesFromFile, markSaved, changed, solverConditions } from '../store.js';
import { $, esc, fmt, toast } from '../ui.js';
import { shareFile } from '../share.js';
import { renderCheck, clearCheckResult } from './check.js';
import { renderBackupHint } from './backup.js';
import { RETICLE_STYLES } from './reticle.js';
import { initRifles, renderTwistNote, caliberTwist, stabilityIsKnown } from './rifles.js';

const CLICKS = [
  ['mrad|0.1', '0,1 mrad = 1 cm'], ['mrad|0.05', '0,05 mrad = 5 mm'], ['mrad|0.2', '0,2 mrad = 2 cm'],
  ['moa|0.25', '1/4 MOA'], ['moa|0.125', '1/8 MOA'], ['moa|0.5', '1/2 MOA'],
];

// Umrechnung für „Grain, Zoll, fps“. Gespeichert wird immer metrisch.
const IMPERIAL = {
  weight: { unit: 'gr', factor: 15.4323584, digits: 1 },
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
    { key: 'weightG', label: 'Gewicht', unit: 'g', kind: 'weight', min: 0.5, max: 80 },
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
  if (field.type === 'check') return `<label class="check"><input id="${id}" type="checkbox"> ${field.label}</label>`;
  if (field.options) return `<label>${field.label}<select id="${id}">${field.options.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
  if (field.type === 'text') return `<label>${field.label}<input id="${id}" type="text"${field.list ? ` list="${field.list}"` : ''}></label>`;
  const { unit, factor } = conversion(field);
  // Android zeigt mit inputmode=decimal kein Minuszeichen.
  const keyboard = field.signed ? '' : 'inputmode="decimal"';
  return `<label>${field.label} <span>${unit}</span><input id="${id}" type="number" ${keyboard} min="${field.min * factor}" max="${field.max * factor}" step="any"></label>`;
}

function writeField(profile, field, el) {
  if (field.key === 'click') {
    const [unit, value] = el.value.split('|');
    profile.clickUnit = unit;
    profile.clickValue = Number(value);
    profile.clickKnown = true;
  } else if (field.type === 'check') profile[field.key] = el.checked;
  else if (field.type === 'text' || field.options) profile[field.key] = el.value;
  else if (el.value !== '' && el.validity.valid) profile[field.key] = Number(el.value) / conversion(field).factor;
  else return;
  if (field.key === 'twistMm' || field.key === 'twistRight' || (field.key === 'caliber' && profile.twistSource !== 'manual')) profile.twistSource = 'manual';
  if (field.key === 'lengthMm') profile.lengthEstimated = false;
  profile.isExample = false;
  changed();
}

function fillField(profile, field, el) {
  if (field.key === 'click') el.value = `${profile.clickUnit}|${profile.clickValue}`;
  else if (field.type === 'check') el.checked = profile[field.key];
  else if (field.type === 'text' || field.options) el.value = profile[field.key];
  else {
    const { factor, digits } = conversion(field);
    el.value = Number((profile[field.key] * factor).toFixed(digits));
  }
}

let formUnits; // Einheiten, mit denen das Formular zuletzt aufgebaut wurde

function renderForm() {
  formUnits = state.settings.loadUnits;
  const profile = activeProfile();
  $('profile-form').innerHTML = SECTIONS.map(([title, fields]) => `<fieldset class="card"><legend>${title}</legend>
    <div class="grid">${fields.map(fieldHtml).join('')}</div>
    ${title === 'Waffe' ? '<p id="twist-note" class="hint"></p><button type="button" id="twist-usual" hidden>Üblichen Drall übernehmen</button><button type="button" id="pick-rifle">Aus Waffenliste wählen</button>' : ''}
    ${title === 'Einschuss' ? '<p class="hint">Fleck eingeschossen: 0. Vier cm hoch: 4. Zwei cm tief: −2. Temperatur und Luftdruck gelten für den Tag des Einschießens; im Zweifel so lassen.</p><button type="button" id="zero-now">Luftwerte vom Schuss-Bildschirm übernehmen</button>' : ''}
    ${title === 'Geschoss' ? '<p id="stability" class="hint"></p>' : ''}</fieldset>`).join('');
  for (const field of SECTIONS.flatMap(([, fields]) => fields)) {
    const el = $(`p-${field.key}`);
    fillField(profile, field, el);
    el.addEventListener('input', () => writeField(profile, field, el));
  }
  $('zero-now').addEventListener('click', () => {
    const { tempC, pressureHpa } = solverConditions();
    profile.zeroTempC = tempC;
    profile.zeroPressureHpa = Math.round(pressureHpa);
    changed();
    renderForm();
  });
}

// Baut Liste und Formular neu auf; nur beim Öffnen oder Profilwechsel, damit beim Tippen der Fokus bleibt.
export function openProfiles() {
  clearCheckResult();
  renderForm();
  renderProfiles();
}

export function renderProfiles() {
  if (formUnits !== state.settings.loadUnits) renderForm();
  const active = activeProfile();
  $('profile-list').innerHTML = state.profiles.map((p) => `<button type="button" data-id="${esc(p.id)}" aria-pressed="${p === active}">
    <strong>${esc(p.name)}</strong><span>${p.isExample ? '' : confirmedDistance(p) === null ? 'nicht geprüft, ' : 'geprüft, '}${esc(p.caliber)} ${fmt(p.weightG)} g, ${fmt(p.v0, 0)} m/s, Einschuss ${fmt(p.zeroRangeM, 0)} m</span></button>`).join('');
  renderTwistNote();
  renderCheck();
  renderBackupHint();
  const sg = stabilityFactor(active, active.v0, active.zeroTempC, active.zeroPressureHpa);
  const verdict = sg < 1 ? 'instabil' : sg < 1.3 ? 'knapp stabil' : 'stabil';
  $('stability').textContent = stabilityIsKnown(active)
    ? `Stabilität Sg ${fmt(sg, 2)}: ${verdict}. Ab 1,5 ist reichlich Reserve.`
    : `Stabilität grob geschätzt: Sg ${fmt(sg, 2)}. Verlässlich wird sie mit ${active.lengthEstimated ? 'gemessener Geschosslänge' : ''}${active.lengthEstimated && active.twistSource === 'caliber' ? ' und ' : ''}${active.twistSource === 'caliber' ? 'dem Drall deiner Waffe' : ''}.`;
}

// Hersteller nennen die Geschosslänge selten. Übliche Bleikerngeschosse sind etwa 1,43-mal so lang wie
// ein Bleizylinder gleicher Masse; bleifreie sind wegen der geringeren Dichte länger.
export function estimateLengthMm({ weightG, diameterMm, leadFree }) {
  const area = Math.PI / 4 * diameterMm ** 2;
  const density = leadFree ? 0.0088 : 0.0104; // g/mm³
  return Math.round(1.43 * weightG / (area * density) * 10) / 10;
}

// Eine weitere Laborierung für dieselbe Waffe: alles außer der Munition bleibt.
function canKeepRifle() {
  const { isExample, caliber } = activeProfile();
  return !isExample && LOADS.some((load) => load.caliber === caliber);
}
const keepsRifle = () => canKeepRifle() && $('library-keep').checked;

export function profileFromLoad(load, base) {
  return {
    ...newProfile(), ...caliberTwist(load.caliber), ...base,
    id: crypto.randomUUID(), checked: null, isExample: false, powderSens: 0, v0TempC: 15,
    name: `${load.caliber} ${load.name}`, caliber: load.caliber,
    weightG: load.weightG, diameterMm: load.diameterMm, lengthMm: load.lengthMm ?? estimateLengthMm(load), lengthEstimated: load.lengthMm === null,
    bc: load.bc, dragModel: load.dragModel, v0: load.v0,
  };
}

function renderLibrary() {
  const words = $('library-search').value.toLowerCase().split(/\s+/);
  const { caliber } = activeProfile();
  const found = LOADS.filter((load) => {
    if (keepsRifle() && load.caliber !== caliber) return false;
    const text = `${load.caliber} ${load.maker} ${load.name}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  $('library-list').innerHTML = found.map((load) => `<button type="button" data-index="${LOADS.indexOf(load)}">
    <strong>${esc(load.caliber)} ${esc(load.name)}</strong>
    <span>${esc(load.maker)}, ${fmt(load.weightG)} g, BC ${fmt(load.bc, 3)} ${load.dragModel}, ${fmt(load.v0, 0)} m/s${load.leadFree ? ', bleifrei' : ''}</span></button>`).join('')
    || `<p class="hint">Nichts gefunden${keepsRifle() ? ` in ${esc(caliber)}. Für ein anderes Kaliber entferne den Haken oben` : ''}. Sonst lege ein leeres Profil an und trage die Werte von der Packung ein.</p>`;
}

function initLibrary() {
  $('p-library').addEventListener('click', () => {
    $('library-search').value = '';
    $('library-keep-wrap').hidden = !canKeepRifle();
    $('library-keep-text').textContent = `Waffe und Glas von „${activeProfile().name}“ übernehmen`;
    renderLibrary();
    $('library').showModal();
  });
  $('library-keep').addEventListener('input', renderLibrary);
  $('library-search').addEventListener('input', renderLibrary);
  $('library-list').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const kept = keepsRifle();
    addProfile(profileFromLoad(LOADS[button.dataset.index], kept ? activeProfile() : {}));
    $('library').close();
    openProfiles();
    toast(kept ? 'Profil angelegt. Prüfe den Einschuss, jede Munition trifft anders.' : 'Profil angelegt. Wähle jetzt deine Waffe und ergänze Visierhöhe, Einschuss und Klickwert.');
  });
}

export function exportName(name) {
  return `ballistik-${name.replace(/[^\p{L}\p{N}.,-]+/gu, '-').replace(/^-|-$/g, '') || 'profil'}.json`;
}

async function importProfiles(file) {
  let profiles;
  try {
    profiles = profilesFromFile(await file.text());
  } catch {
    toast('In dieser Datei ist kein Ballistik-Profil.');
    return;
  }
  for (const profile of profiles) addProfile(profile);
  markSaved(profiles);
  openProfiles();
  toast(profiles.length === 1 ? `Profil „${profiles[0].name}“ geladen.` : `${profiles.length} Profile geladen.`);
}

function initTransfer() {
  $('p-export').addEventListener('click', async () => {
    const profile = activeProfile();
    const done = await shareFile(exportName(profile.name), new Blob([JSON.stringify({ profiles: [profile] }, null, 1)], { type: 'application/json' }));
    if (done) markSaved([profile]);
  });
  $('p-import').addEventListener('click', () => $('p-import-file').click());
  $('p-import-file').addEventListener('change', (e) => { if (e.target.files[0]) importProfiles(e.target.files[0]); e.target.value = ''; });
}

export function initProfiles() {
  initTransfer();
  initLibrary();
  initRifles(openProfiles);
  $('profile-form').addEventListener('submit', (e) => e.preventDefault());
  $('profile-list').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    state.activeId = button.dataset.id;
    changed();
    openProfiles();
  });
  $('p-new').addEventListener('click', () => { addProfile(newProfile()); openProfiles(); });
  $('p-copy').addEventListener('click', () => {
    const profile = activeProfile();
    addProfile({ ...profile, id: crypto.randomUUID(), name: `${profile.name} (Kopie)` });
    openProfiles();
  });
  $('p-delete').addEventListener('click', () => {
    const profile = activeProfile();
    if (state.profiles.length === 1) { toast('Das letzte Profil bleibt. Lege zuerst ein anderes an.'); return; }
    if (!confirm(`Profil „${profile.name}“ löschen?`)) return;
    state.profiles = state.profiles.filter((p) => p !== profile);
    state.activeId = state.profiles[0].id;
    changed();
    openProfiles();
  });
}
