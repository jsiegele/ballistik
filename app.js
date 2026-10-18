// App-Zustand, Speicherung im Browser und Verdrahtung der Bildschirme.
import { solve, trueV0, toMrad, pressureFromAltitude, pointBlank } from './core/ballistics.js';
import { newProfile, renderProfileForm } from './profiles.js';
import { renderShotResult, renderTable, renderReticle, renderPointBlank, fmt, UNIT_LABEL } from './views.js';
import { openAngleCamera } from './angle-camera.js';

const STORAGE_KEY = 'ballistik-v1';
const $ = (id) => document.getElementById(id);

const CONDITION_DEFAULTS = {
  distance: 200, windSpeed: 0, windDir: 3, windDirUnit: 'clock', lookAngleDeg: 0,
  tempC: 15, humidity: 50, pressureMode: 'pressure', pressureValue: 1013,
  powderTempC: null, // null = wie Lufttemperatur
};

function defaultState() {
  const profile = newProfile();
  return {
    profiles: [profile], activeId: profile.id,
    conditions: { ...CONDITION_DEFAULTS },
    table: { from: 0, to: 500, step: 50, zoneCm: 8 },
    truing: { distance: 300, measured: '' },
    reticle: { mag: 10 },
    sens: { v1: '', t1: '', v2: '', t2: '' },
  };
}

// Gespeicherte Stände älterer Versionen um neu hinzugekommene Felder ergänzen.
function loadState() {
  const fresh = defaultState();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || !saved.profiles.length) return fresh;
    const { id, name, ...profileDefaults } = newProfile();
    return {
      ...fresh, ...saved,
      profiles: saved.profiles.map((p) => ({ ...profileDefaults, ...p })),
      conditions: { ...fresh.conditions, ...saved.conditions },
      table: { ...fresh.table, ...saved.table },
      reticle: { ...fresh.reticle, ...saved.reticle },
      sens: { ...fresh.sens, ...saved.sens },
    };
  } catch { /* leerer oder gesperrter Speicher: mit Standardwerten starten */ }
  return fresh;
}

const state = loadState();

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* nicht speicherbar, App läuft weiter */ }
}

function activeProfile() {
  return state.profiles.find((p) => p.id === state.activeId) || state.profiles[0];
}

function solverConditions() {
  const c = state.conditions;
  return {
    tempC: c.tempC,
    humidity: c.humidity,
    pressureHpa: c.pressureMode === 'altitude' ? pressureFromAltitude(c.pressureValue) : c.pressureValue,
    windSpeed: c.windSpeed,
    windFromDeg: c.windDirUnit === 'clock' ? c.windDir * 30 : c.windDir,
    lookAngleDeg: c.lookAngleDeg,
    powderTempC: c.powderTempC,
  };
}

function renderAll() {
  const profile = activeProfile();
  const conditions = solverConditions();
  const [row] = solve(profile, conditions, [state.conditions.distance]);
  renderShotResult($('shot-result'), row, profile);
  renderReticle($('reticle'), $('reticle-caption'), row, profile, state.reticle.mag);
  $('reticle-mag-wrap').hidden = profile.focalPlane !== 'SFP';

  const { from, to, step } = state.table;
  const distances = [];
  for (let d = from; d <= to && step > 0; d += step) distances.push(d);
  renderTable($('trajectory-table'), solve(profile, conditions, distances), profile);
  // Die GEE-Suche rechnet viele Bahnen; nur wenn die Tabelle sichtbar ist.
  if (!$('view-table').hidden && state.table.zoneCm > 0) {
    renderPointBlank($('point-blank'), pointBlank(profile, conditions, state.table.zoneCm), profile, state.table.zoneCm);
  }

  $('atmo-summary').textContent =
    `Atmosphäre: ${fmt(conditions.tempC, 0)} °C · ${fmt(conditions.pressureHpa, 0)} hPa · ${fmt(state.conditions.humidity, 0)} %`
    + (conditions.powderTempC === null ? '' : ` · Pulver ${fmt(conditions.powderTempC, 0)} °C`);
  $('tr-unit').textContent = `${UNIT_LABEL[profile.reticleUnit]}, nach oben positiv`;
}

function renderProfileSelect() {
  $('profile-select').innerHTML = state.profiles
    .map((p) => `<option value="${p.id}">${p.name}${p.caliber ? ` · ${p.caliber}` : ''}</option>`).join('');
  $('profile-select').value = activeProfile().id;
}

function renderProfiles() {
  renderProfileSelect();
  renderProfileForm($('profile-form'), activeProfile(), () => {
    save();
    renderProfileSelect();
    renderAll();
  });
}

// Eingabefeld <-> Zustandsobjekt binden; leere Zahlenfelder während des Tippens nicht übernehmen,
// außer das Feld darf leer sein (nullable), dann bedeutet leer "nicht gesetzt".
function bind(id, target, key, nullable = false) {
  const el = $(id);
  el.value = target[key] ?? '';
  el.addEventListener('input', () => {
    if (el.type === 'number') {
      if (el.value === '' && !nullable) return;
      target[key] = el.value === '' ? null : Number(el.value);
    } else target[key] = el.value;
    save();
    renderAll();
  });
}

for (const key of Object.keys(CONDITION_DEFAULTS)) bind(`c-${key}`, state.conditions, key, key === 'powderTempC');
bind('t-from', state.table, 'from');
bind('t-to', state.table, 'to');
bind('t-step', state.table, 'step');
bind('t-zoneCm', state.table, 'zoneCm');
bind('r-mag', state.reticle, 'mag');
for (const key of ['v1', 't1', 'v2', 't2']) bind(`ps-${key}`, state.sens, key, true);
bind('tr-distance', state.truing, 'distance');
bind('tr-measured', state.truing, 'measured');

$('angle-camera').addEventListener('click', () => openAngleCamera((angle) => {
  state.conditions.lookAngleDeg = angle;
  $('c-lookAngleDeg').value = angle;
  save();
  renderAll();
}));

$('profile-select').addEventListener('change', (e) => {
  state.activeId = e.target.value;
  save();
  renderProfiles();
  renderAll();
});

$('p-new').addEventListener('click', () => {
  const profile = { ...newProfile(), name: 'Neues Profil' };
  state.profiles.push(profile);
  state.activeId = profile.id;
  save(); renderProfiles(); renderAll();
});

$('p-copy').addEventListener('click', () => {
  const copy = { ...activeProfile(), id: crypto.randomUUID(), name: `${activeProfile().name} (Kopie)` };
  state.profiles.push(copy);
  state.activeId = copy.id;
  save(); renderProfiles(); renderAll();
});

$('p-delete').addEventListener('click', () => {
  if (state.profiles.length === 1) return alert('Das letzte Profil kann nicht gelöscht werden.');
  if (!confirm(`Profil „${activeProfile().name}“ löschen?`)) return;
  state.profiles = state.profiles.filter((p) => p.id !== state.activeId);
  state.activeId = state.profiles[0].id;
  save(); renderProfiles(); renderAll();
});

$('tr-run').addEventListener('click', () => {
  const profile = activeProfile();
  const { distance, measured } = state.truing;
  if (measured === '' || !(distance > 0)) {
    $('tr-result').textContent = 'Bitte Distanz und gemessene Korrektur eintragen.';
    return;
  }
  const v0 = trueV0(profile, solverConditions(), distance, toMrad(measured, profile.reticleUnit));
  $('tr-result').innerHTML = `
    <p>V0 bisher: <b>${fmt(profile.v0, 0)} m/s</b>, abgeglichen: <b>${fmt(v0, 1)} m/s</b> (bei ${fmt(profile.v0TempC, 0)} °C Pulvertemperatur).</p>
    <button id="tr-apply" type="button">In Profil übernehmen</button>`;
  $('tr-apply').addEventListener('click', () => {
    profile.v0 = Math.round(v0 * 10) / 10;
    save(); renderProfiles(); renderAll();
    $('tr-result').textContent = `V0 auf ${fmt(profile.v0, 1)} m/s gesetzt.`;
  });
});

$('ps-run').addEventListener('click', () => {
  const { v1, t1, v2, t2 } = state.sens;
  if ([v1, t1, v2, t2].some((v) => v === null || v === '') || t1 === t2) {
    $('ps-result').textContent = 'Bitte beide Messungen mit unterschiedlichen Temperaturen eintragen.';
    return;
  }
  const sens = (v2 - v1) / (t2 - t1);
  $('ps-result').innerHTML = `
    <p>Sensitivität: <b>${fmt(sens, 2)} m/s pro °C</b> (${fmt(sens * 10, 1)} m/s pro 10 °C).</p>
    <button id="ps-apply" type="button">In Profil übernehmen</button>`;
  $('ps-apply').addEventListener('click', () => {
    activeProfile().powderSens = Math.round(sens * 100) / 100;
    save(); renderProfiles(); renderAll();
    $('ps-result').textContent = `Sensitivität auf ${fmt(activeProfile().powderSens, 2)} m/s pro °C gesetzt.`;
  });
});

for (const button of document.querySelectorAll('nav button')) {
  button.addEventListener('click', () => {
    for (const b of document.querySelectorAll('nav button')) b.classList.toggle('active', b === button);
    for (const view of document.querySelectorAll('.view')) view.hidden = view.id !== `view-${button.dataset.view}`;
    renderAll();
  });
}

renderProfiles();
renderAll();

// In der Android-App liegen alle Dateien lokal; der Service Worker ist nur für die Browser-Version.
if ('serviceWorker' in navigator && !window.Capacitor) navigator.serviceWorker.register('sw.js');
