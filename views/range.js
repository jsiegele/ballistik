// Schießstand: Trefferbild auswerten, V0/BC abgleichen, Pulvertemperatur, Schießbuch.
import { solve, trueParameter, toMrad } from '../core/ballistics.js';
import { groupStats, sightCorrection } from '../core/target.js';
import { state, activeProfile, changed, solverConditions } from '../store.js';
import { $, esc, fmt, angleText, toast } from '../ui.js';

const HIT_RADIUS = 0.022; // Anteil am Ausschnitt

// Soll-Treffpunkt: ohne Turmverstellung dort, wo die eingeschossene Waffe auf diese Entfernung hintrifft.
function desiredPoint() {
  if (state.target.dialed) return { x: 0, y: 0 };
  const [row] = solve(activeProfile(), { ...solverConditions(), windSpeed: 0, lookAngleDeg: 0 }, [state.target.distance]);
  return { x: 0, y: row.reached ? row.dropCm : 0 };
}

function renderTargetPicture(desired) {
  const { sizeCm, hits } = state.target;
  const half = sizeCm / 2;
  const step = sizeCm / 10;
  const grid = [];
  for (let v = -half; v <= half + 0.001; v += step) grid.push(`<line x1="${v}" x2="${v}" y1="${-half}" y2="${half}"/><line y1="${v}" y2="${v}" x1="${-half}" x2="${half}"/>`);
  const rings = [0.8, 0.6, 0.4, 0.2].map((f) => `<circle class="ring" r="${half * f}"/>`).join('');
  const holes = hits.map((h, i) => `<circle class="hit" cx="${h.x}" cy="${-h.y}" r="${sizeCm * HIT_RADIUS}"/>
    <text x="${h.x}" y="${-h.y + sizeCm * 0.011}" font-size="${sizeCm * 0.03}">${i + 1}</text>`).join('');
  const size = sizeCm * 0.03;
  const cross = hits.length > 1 ? (() => {
    const { x, y } = groupStats(hits).center;
    return `<path class="center" d="M${x - size} ${-y}h${2 * size}M${x} ${-y - size}v${2 * size}"/>`;
  })() : '';
  $('target').setAttribute('viewBox', `${-half} ${-half} ${sizeCm} ${sizeCm}`);
  $('target').innerHTML = `<g class="grid">${grid.join('')}</g>${rings}
    <rect class="desired" x="${desired.x - size}" y="${-desired.y - size}" width="${2 * size}" height="${2 * size}" transform="rotate(45 ${desired.x} ${-desired.y})"/>${holes}${cross}`;
}

function clicksText(mrad, words) {
  const { clickValue, clickUnit } = activeProfile();
  const clicks = Math.round(mrad / toMrad(clickValue, clickUnit));
  return clicks === 0 ? `${words[2]} passt` : `<b>${Math.abs(clicks)} Klicks ${words[clicks > 0 ? 0 : 1]}</b>`;
}

function renderTarget() {
  const { hits, distance, sizeCm } = state.target;
  const desired = desiredPoint();
  $('target-size').value = sizeCm;
  renderTargetPicture(desired);
  for (const id of ['target-undo', 'target-clear', 'target-save']) $(id).disabled = hits.length === 0;
  if (hits.length === 0) {
    $('target-result').innerHTML = '<p class="hint">Die Raute zeigt, wo die Treffer laut Profil liegen sollen.</p>';
    return;
  }
  const { center, spreadCm, meanRadiusCm } = groupStats(hits);
  const fix = sightCorrection(center, desired, distance);
  const group = hits.length > 1
    ? `<p>Streukreis ${fmt(spreadCm)} cm (${angleText(spreadCm / distance * 10)}), mittlerer Radius ${fmt(meanRadiusCm)} cm aus ${hits.length} Schuss.</p>` : '';
  const few = hits.length < 3 ? '<p class="hint">Ab 3 Schuss wird die Korrektur brauchbar, mit 5 ist sie deutlich sicherer.</p>' : '';
  $('target-result').innerHTML = `<p class="result-line">Verstellen: ${clicksText(fix.elevationMrad, ['hoch', 'tief', 'Höhe'])}, ${clicksText(fix.windageMrad, ['rechts', 'links', 'Seite'])}</p>${group}${few}`;
}

function hitFromPointer(e) {
  const box = $('target').getBoundingClientRect();
  const { sizeCm } = state.target;
  const cm = (px, size) => Math.round((px / size - 0.5) * sizeCm * 20) / 20;
  return { x: cm(e.clientX - box.left, box.width), y: -cm(e.clientY - box.top, box.height) };
}

function initTarget() {
  const target = $('target');
  target.addEventListener('pointerdown', (e) => {
    target.setPointerCapture(e.pointerId);
    state.target.hits.push(hitFromPointer(e));
    changed();
  });
  target.addEventListener('pointermove', (e) => {
    if (!target.hasPointerCapture(e.pointerId)) return;
    state.target.hits[state.target.hits.length - 1] = hitFromPointer(e);
    changed();
  });
  $('target-size').addEventListener('change', () => { state.target.sizeCm = Number($('target-size').value); changed(); });
  $('target-undo').addEventListener('click', () => { state.target.hits.pop(); changed(); });
  $('target-clear').addEventListener('click', () => { state.target.hits = []; changed(); });
  $('target-save').addEventListener('click', () => {
    const { hits, distance } = state.target;
    const { center, spreadCm } = groupStats(hits);
    state.log.unshift({
      id: crypto.randomUUID(), time: Date.now(), profileName: activeProfile().name,
      distance, shots: hits.length, spreadCm, centerX: center.x, centerY: center.y, tempC: state.conditions.tempC, note: '',
    });
    state.target.hits = [];
    changed();
    renderLog();
    toast('Im Schießbuch gespeichert.');
  });
}

function offerValue(el, html, label, apply) {
  el.innerHTML = `<p>${html}</p><button type="button" class="primary">${label}</button>`;
  el.querySelector('button').addEventListener('click', () => {
    apply();
    changed();
    el.innerHTML = '';
    toast('Ins Profil übernommen.');
  });
}

function runTruing() {
  const { distance, measured, key } = state.truing;
  const profile = activeProfile();
  const el = $('truing-result');
  if (measured === null) { el.innerHTML = '<p class="notice bad">Trage zuerst die gemessene Höhenkorrektur ein.</p>'; return; }
  const value = trueParameter(profile, solverConditions(), distance, toMrad(measured, profile.reticleUnit), key);
  if (value === null) {
    el.innerHTML = '<p class="notice bad">Dafür müsste der Wert um mehr als 30 % abweichen. Prüfe Entfernung, Korrektur, Klickwert und Einschuss.</p>';
    return;
  }
  const digits = key === 'v0' ? 1 : 3;
  const [name, unit] = key === 'v0' ? ['V0', ' m/s'] : ['BC', ''];
  offerValue(el, `${name} bisher ${fmt(profile[key], digits)}${unit}, abgeglichen <b>${fmt(value, digits)}${unit}</b>.`, `${name} ins Profil übernehmen`,
    () => { profile[key] = Number(value.toFixed(digits)); });
}

function runSensitivity() {
  const { v1, t1, v2, t2 } = state.sens;
  const el = $('sens-result');
  if ([v1, t1, v2, t2].includes(null) || t1 === t2) {
    el.innerHTML = '<p class="notice bad">Trage beide Messungen mit unterschiedlichen Temperaturen ein.</p>';
    return;
  }
  const sens = (v2 - v1) / (t2 - t1);
  const profile = activeProfile();
  offerValue(el, `<b>${fmt(sens, 2)} m/s pro °C</b>, also ${fmt(sens * 10)} m/s auf 10 °C.`, 'Ins Profil übernehmen',
    () => { profile.powderSens = Number(sens.toFixed(2)); });
}

export function renderLog() {
  $('log').innerHTML = state.log.length === 0
    ? '<p class="hint">Noch leer. Werte oben ein Trefferbild aus und speichere es hier.</p>'
    : state.log.map((entry) => `<article data-id="${esc(entry.id)}">
        <div class="field-head"><strong>${new Date(entry.time).toLocaleDateString('de-AT')}, ${fmt(entry.distance, 0)} m</strong>
          <button type="button" class="icon-button" data-remove aria-label="Eintrag löschen">✕</button></div>
        <p>${esc(entry.profileName)}: ${fmt(entry.shots, 0)} Schuss, Streukreis ${fmt(entry.spreadCm)} cm, Mitte ${fmt(Math.abs(entry.centerY))} cm ${entry.centerY >= 0 ? 'hoch' : 'tief'}
          und ${fmt(Math.abs(entry.centerX))} cm ${entry.centerX >= 0 ? 'rechts' : 'links'}, ${fmt(entry.tempC, 0)} °C</p>
        <input type="text" value="${esc(entry.note)}" placeholder="Notiz, z. B. Los, Auflage, Schalldämpfer" aria-label="Notiz"></article>`).join('');
}

function initLog() {
  const entryOf = (el) => state.log.find((entry) => entry.id === el.closest('article').dataset.id);
  $('log').addEventListener('input', (e) => { entryOf(e.target).note = e.target.value; changed(); });
  $('log').addEventListener('click', (e) => {
    if (!('remove' in e.target.dataset) || !confirm('Diesen Eintrag löschen?')) return;
    state.log.splice(state.log.indexOf(entryOf(e.target)), 1);
    changed();
    renderLog();
  });
}

export function renderRange() { renderTarget(); }

export function initRange() {
  initTarget();
  initLog();
  $('truing-run').addEventListener('click', runTruing);
  $('sens-run').addEventListener('click', runSensitivity);
}
