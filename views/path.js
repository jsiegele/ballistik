// Flugbahn: Diagramm, Reichweiten, Trefferwahrscheinlichkeit und Tabelle.
import { solve, pointBlank, fromMrad } from '../core/ballistics.js';
import { hitProbabilities } from '../core/hit-probability.js';
import { state, activeProfile, changed, solverConditions } from '../store.js';
import { $, fmt, windText, clockText, UNIT_LABEL } from '../ui.js';
import { renderChart, moveCursor } from './chart.js';
import { shareRangeCard, shareCsv } from './range-card.js';

const CHART_POINTS = 100;
const SURE_HIT = 0.9;
// Näher korrigiert niemand; dort würde die Visierhöhe den Entfernungsfehler künstlich aufblähen.
const HIT_FROM_M = 50;

const METRICS = {
  height: { tab: 'Bahn', title: 'Höhe zur Visierlinie', unit: 'cm', digits: 1, value: (r) => r.dropCm, color: 'elevation' },
  side: { tab: 'Abdrift', title: 'Seitliche Abweichung', unit: 'cm', digits: 1, value: (r) => r.sideCm, color: 'windage' },
  energy: { tab: 'Energie', title: 'Energie', unit: 'J', digits: 0, value: (r) => r.energyJ, color: 'elevation', fromZero: true },
  hit: { tab: 'Treffer', title: 'Trefferwahrscheinlichkeit', unit: '%', digits: 0, value: (r) => r.hit * 100, color: 'elevation', fromZero: true },
};

function rowsAt(distances) {
  const profile = activeProfile(), conditions = solverConditions();
  const errors = { ...state.errors, v0Sd: profile.v0Sd, groupCm: profile.groupCm };
  const hits = hitProbabilities(profile, conditions, distances, state.table.zoneCm, errors);
  return solve(profile, conditions, distances).map((row, i) => ({ ...row, hit: hits[i] })).filter((row) => row.reached);
}

function tableDistances() {
  const { to, step } = state.table;
  const distances = [];
  for (let d = step; d <= to; d += step) distances.push(d);
  return distances;
}

function chartExtras(metric, profile) {
  if (metric === 'height') return { band: state.table.zoneCm / 2 };
  if (metric === 'energy' && profile.minEnergyJ > 0) return { limit: { value: profile.minEnergyJ, label: `Minimum ${fmt(profile.minEnergyJ, 0)} J` } };
  if (metric === 'hit') return { limit: { value: SURE_HIT * 100, label: '90 %' }, max: 100 };
  return {};
}

const lastWhere = (rows, test) => {
  const firstBad = rows.findIndex((r) => !test(r));
  return firstBad === -1 ? null : rows[Math.max(0, firstBad - 1)].distance;
};
const rangeText = (meters, max) => (meters === null ? `über ${fmt(max, 0)} m` : `${fmt(meters, 0)} m`);

function renderReach(rows, profile) {
  const { zoneCm, to } = state.table;
  const { current, optimal } = pointBlank(profile, solverConditions(), zoneCm);
  const half = fmt(zoneCm / 2, zoneCm % 2 ? 1 : 0);
  const tooHigh = current.apexCm > zoneCm / 2;
  const items = [
    [`Ohne Korrektur in ±${half} cm`, tooHigh ? 'Scheitel zu hoch' : rangeText(current.farRange, 1000)],
    ['Günstigste Einschießentfernung', `${fmt(optimal.zeroRange, 0)} m`],
    ['Geschoss über Mach 1,2', rangeText(lastWhere(rows, (r) => r.mach >= 1.2), to)],
  ];
  if (profile.minEnergyJ > 0) items.push([`Mindestens ${fmt(profile.minEnergyJ, 0)} J`, rangeText(lastWhere(rows, (r) => r.energyJ >= profile.minEnergyJ), to)]);
  $('reach').innerHTML = `<h2>Reichweiten</h2><dl>${items.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <p class="hint">${tooHigh ? `Dein Einschuss liegt mit ${fmt(current.apexCm)} cm Scheitelhöhe über der Zielzone. ` : ''}Die günstigste Einschießentfernung (GEE) heißt ${fmt(optimal.heightAt100Cm)} cm hoch auf 100 m und trägt ohne Korrektur bis ${rangeText(optimal.farRange, 1000)}. Gerechnet ohne Wind und Winkel.</p>`;
}

function renderHitSummary(rows) {
  const sure = lastWhere(rows, (r) => r.hit >= SURE_HIT);
  const { distance } = state.conditions;
  const [now] = rowsAt([distance]);
  const nowText = now ? `Auf ${fmt(distance, 0)} m liegt die Wahrscheinlichkeit für einen Treffer in der ${fmt(state.table.zoneCm, 0)}-cm-Zone bei <b>${fmt(now.hit * 100, 0)} %</b>.` : '';
  const nearest = rows[0].hit >= SURE_HIT;
  $('hit-summary').innerHTML = `${nowText} ${nearest ? `Über 90 % bleibt sie bis <b>${rangeText(sure, state.table.to)}</b>.` : 'Schon auf kurze Entfernung liegt sie unter 90 %.'}`;
}

function renderTable(rows, profile) {
  const unit = UNIT_LABEL[profile.reticleUnit];
  const angle = (mrad) => fmt(fromMrad(mrad, profile.reticleUnit), 2);
  const body = rows.map((r) => `<tr>
    <th scope="row">${fmt(r.distance, 0)}</th>
    <td class="strong">${fmt(r.elevationClicks, 0)}</td><td>${angle(r.elevationMrad)}</td><td>${fmt(r.dropCm)}</td>
    <td class="strong">${fmt(r.windageClicks, 0)}</td><td>${angle(r.windageMrad)}</td><td>${fmt(r.sideCm)}</td>
    <td class="${profile.minEnergyJ > 0 && r.energyJ < profile.minEnergyJ ? 'low' : ''}">${fmt(r.energyJ, 0)}</td>
    <td>${fmt(r.velocity, 0)}</td><td>${fmt(r.timeS, 2)}</td><td>${fmt(r.hit * 100, 0)}</td></tr>`).join('');
  $('trajectory-table').innerHTML = `<thead>
    <tr><th></th><th colspan="3" class="elevation">Höhe</th><th colspan="3" class="windage">Seite</th><th colspan="4"></th></tr>
    <tr><th>m</th><th>Klicks</th><th>${unit}</th><th>cm</th><th>Klicks</th><th>${unit}</th><th>cm</th><th>J</th><th>m/s</th><th>s</th><th>Treffer %</th></tr>
    </thead><tbody>${body}</tbody>`;
}

export function renderPath() {
  const profile = activeProfile();
  const { to, metric } = state.table;
  const rows = rowsAt(Array.from({ length: CHART_POINTS }, (_, i) => to * (i + 1) / CHART_POINTS));
  for (const button of $('metric-tabs').children) button.setAttribute('aria-pressed', button.dataset.metric === metric);
  const aimed = rows.filter((r) => r.distance >= HIT_FROM_M);
  renderChart(metric === 'hit' ? aimed : rows, METRICS[metric], { ...chartExtras(metric, profile), to, start: state.conditions.distance });
  renderReach(rows, profile);
  renderHitSummary(aimed);
  renderTable(rowsAt(tableDistances()), profile);
}

function cardSubtitle() {
  const c = solverConditions();
  return `${fmt(c.tempC, 0)} °C, ${fmt(c.pressureHpa, 0)} hPa, Wind ${windText(c.windSpeed)}${c.windSpeed > 0 ? ` von ${clockText(c.windFromDeg)}` : ''}, Winkel ${fmt(c.lookAngleDeg, 0)}°`;
}

export function initPath() {
  $('metric-tabs').innerHTML = Object.entries(METRICS).map(([key, m]) => `<button type="button" data-metric="${key}">${m.tab}</button>`).join('');
  $('metric-tabs').addEventListener('click', (e) => {
    if (!e.target.dataset.metric) return;
    state.table.metric = e.target.dataset.metric;
    changed();
  });
  for (const type of ['pointerdown', 'pointermove']) $('chart').addEventListener(type, (e) => moveCursor(e));
  $('share-card').addEventListener('click', () => shareRangeCard(rowsAt(tableDistances()), activeProfile(), cardSubtitle()));
  $('share-csv').addEventListener('click', () => shareCsv(rowsAt(tableDistances()), activeProfile()));
}
