// Schuss-Bildschirm: Lösung mit Turmskalen, Entfernung, Wind, Winkel und Luft.
import { toMrad, altitudeFromPressure } from '../core/ballistics.js';
import { state, activeProfile, changed, solverConditions } from '../store.js';
import { $, fmt, angleText, windText, clockText, compassText, toast } from '../ui.js';
import { openAngleCamera } from '../angle-camera.js';
import { renderCheckStatus } from './check.js';
import { basisHtml } from './basis.js';
import { stabilityIsKnown, twistText } from './rifles.js';
import { fetchWeather, weatherErrorText } from '../weather.js';

const TRANSONIC_MACH = 1.2;
const SLIDER_MAX = 1500; // m; wer weiter schießt, tippt die Entfernung ein, die Skala wächst dann mit
const STEP_MIN = { distance: 10, windSpeed: 0, lookAngleDeg: -80 };
const TURRET_WINDOW = 14; // sichtbare Klicks links und rechts der Marke

// Zeichen der Natur je Windstärke (Beaufort), Obergrenze in m/s.
const WIND_SIGNS = [
  [0.3, 'Rauch steigt gerade auf'], [1.6, 'Rauch zieht leicht ab'], [3.4, 'Blätter säuseln, Wind im Gesicht spürbar'],
  [5.5, 'Blätter und dünne Zweige bewegen sich'], [8, 'Zweige bewegen sich, Staub fliegt auf'],
  [10.8, 'Kleine Laubbäume schwanken'], [Infinity, 'Starke Äste bewegen sich'],
];

function turret(clicks, clickValue) {
  const perMajor = Math.round(1 / clickValue);
  const ticks = [];
  for (let c = Math.ceil(clicks - TURRET_WINDOW); c <= clicks + TURRET_WINDOW; c++) {
    const x = (c - clicks) * 10;
    const major = c % perMajor === 0;
    ticks.push(`<line x1="${x}" x2="${x}" y1="0" y2="${major ? 16 : 9}"/>`);
    if (major) ticks.push(`<text x="${x}" y="31">${Math.abs(c / perMajor)}</text>`);
  }
  return `<svg class="turret" viewBox="-140 -6 280 40" aria-hidden="true">${ticks.join('')}<path class="mark" d="M-6 -6h12L0 6z"/></svg>`;
}

function revolutionText(clicks, perRev) {
  if (!perRev) return '';
  return `<div>${Math.floor(Math.abs(clicks) / perRev)} Umdr. + ${Math.abs(clicks) % perRev} Klicks</div>`;
}

function correctionHtml({ axis, title, clicks, mrad, words, cmText, perRev }) {
  const profile = activeProfile();
  const n = Math.round(clicks);
  const word = n === 0 ? 'passt' : words[n > 0 ? 0 : 1];
  return `<div class="correction ${axis}${axis === 'windage' ? ' expert' : ''}">
    <h2>${title}</h2>
    <div class="clicks${Math.abs(n) > 99 ? ' long' : ''}"><b>${Math.abs(n)}</b><span>${Math.abs(n) === 1 ? 'Klick' : 'Klicks'}<br><strong>${word}</strong></span></div>
    ${turret(n, profile.clickValue)}
    <div class="details"><div>${angleText(mrad)}</div><div>${cmText}</div>${revolutionText(n, perRev)}</div>
  </div>`;
}

function warnings(row, profile, stability) {
  const list = [];
  const known = stabilityIsKnown(profile);
  if (profile.minEnergyJ > 0 && row.energyJ < profile.minEnergyJ) list.push(`Energie unter deiner Mindestenergie von ${fmt(profile.minEnergyJ, 0)} J.`);
  if (!profile.clickKnown) list.push('Der Klickwert deines Glases ist nicht eingetragen. Die Klicks gelten für 1 cm auf 100 m.');
  if (row.mach < TRANSONIC_MACH) list.push('Geschoss ist hier nahe oder unter Schallgeschwindigkeit. Die Rechnung wird ungenau.');
  if (known && stability < 1) list.push(`Geschoss instabil (Sg ${fmt(stability, 2)}). Drall und Geschosslänge prüfen.`);
  const html = list.map((text) => `<p class="notice bad">${text}</p>`).join('');
  // Kalte, dichte Luft drückt die Stabilität auch bei brauchbaren Ladungen unter 1,3. Das ist ein Hinweis, kein Alarm.
  if (!known || stability < 1 || stability >= 1.3) return html;
  return `${html}<p class="notice">Geschoss bei dieser Luft knapp stabil (Sg ${fmt(stability, 2)}). Stimmt der Drall ${twistText(profile.twistMm)}? Die berechnete Höhe ändert er nicht.</p>`;
}

// Alles hier steht über dem Entfernungsregler und muss beim Ziehen gleich hoch bleiben, sonst rutscht er unter
// dem Finger weg. Warnungen stehen deshalb unter der Entfernung.
function renderSolution({ row, stability }) {
  const profile = activeProfile(), solution = $('solution');
  $('shot-warnings').innerHTML = '';
  if (!row.reached || row.distance === 0) {
    solution.style.minHeight = `${solution.offsetHeight}px`;
    solution.innerHTML = `<p class="notice bad">${row.distance === 0 ? 'Stell die Entfernung ein.' : `Das Geschoss erreicht ${fmt(row.distance, 0)} m nicht.`}</p>`;
    return;
  }
  solution.style.minHeight = '';
  const cmValue = (cm) => fmt(Math.abs(cm), Math.abs(cm) < 100 ? 1 : 0);
  const side = (cm) => (cm >= 0 ? 'rechts' : 'links');
  solution.innerHTML = `
    <div class="corrections">
      ${correctionHtml({ axis: 'elevation', title: 'Höhe', clicks: row.elevationClicks, mrad: row.elevationMrad, words: ['hoch', 'tief'],
        cmText: `trifft ${cmValue(row.dropCm)} cm ${row.dropCm >= 0 ? 'hoch' : 'tief'}`, perRev: profile.clicksPerRev })}
      ${correctionHtml({ axis: 'windage', title: 'Seite', clicks: row.windageClicks, mrad: row.windageMrad, words: ['rechts', 'links'],
        cmText: `trifft ${cmValue(row.sideCm)} cm ${side(row.sideCm)}`, perRev: 0 })}
    </div>
    <dl class="impact expert">
      <div><dt>Energie</dt><dd>${fmt(row.energyJ, 0)} J</dd></div>
      <div><dt>Tempo</dt><dd>${fmt(row.velocity, 0)} m/s</dd></div>
      <div><dt>Mach</dt><dd>${fmt(row.mach, 2)}</dd></div>
      <div><dt>Flugzeit</dt><dd>${fmt(row.timeS, 2)} s</dd></div>
    </dl>
    ${basisHtml(profile, solverConditions())}`;
  $('shot-warnings').innerHTML = warnings(row, profile, stability);
}

function renderWindDial() {
  const { windFromDeg, windSpeed } = state.conditions;
  const ticks = Array.from({ length: 12 }, (_, i) => `<line y1="-100" y2="${i % 3 ? -92 : -86}" transform="rotate(${i * 30})"/>`).join('');
  const numbers = [[12, 0, -66], [3, 72, 6], [6, 0, 80], [9, -72, 6]]
    .filter(([n]) => Math.cos((n * 30 - windFromDeg) * Math.PI / 180) < 0.9) // vom Pfeil verdeckt
    .map(([n, x, y]) => `<text x="${x}" y="${y}">${n}</text>`).join('');
  $('wind-dial').innerHTML = `<circle class="ring" r="100"/>${ticks}${numbers}
    <path class="shooter" d="M0 -20L9 12L0 6L-9 12z"/>
    <g class="arrow${windSpeed > 0 ? '' : ' calm'}" transform="rotate(${windFromDeg})"><circle class="grip" cy="-88" r="44"/><circle cy="-92" r="15"/><path d="M0 -84V-42M-9 -52L0 -38L9 -52"/></g>`;
  $('wind-dial').setAttribute('aria-valuenow', Math.round(windFromDeg));
  $('wind-dial').setAttribute('aria-valuetext', `von ${clockText(windFromDeg)}`);
  $('wind-from').textContent = `von ${clockText(windFromDeg)}`;
}

function renderWindHint({ windPerMs }) {
  const sign = WIND_SIGNS.find(([limit]) => state.conditions.windSpeed < limit)[1];
  const { clickUnit, clickValue } = activeProfile();
  const clicks = Math.abs(windPerMs) / toMrad(clickValue, clickUnit);
  $('wind-hint').textContent = `${sign}. 1 m/s mehr: ${fmt(clicks)} Klicks.`;
}

function renderWeather() {
  const { weather, conditions } = state;
  $('weather-result').innerHTML = '';
  if (!weather) return;
  const time = new Date(weather.time).toLocaleString('de-AT', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  $('weather-result').innerHTML = `<p class="hint">Stand ${time}. Wind ${windText(weather.windSpeed)} aus ${compassText(weather.windFromCompassDeg)}, Böen ${windText(weather.gustSpeed)}.
    Gilt für 10 m Höhe im freien Gelände, im Wald ist es meist weniger. Quelle: Open-Meteo.</p>
    <button id="use-weather-wind" type="button">${conditions.azimuthDeg === null ? 'Für den Wind zuerst die Schussrichtung angeben' : 'Diesen Wind übernehmen'}</button>`;
  $('use-weather-wind').disabled = conditions.azimuthDeg === null;
  $('use-weather-wind').addEventListener('click', () => {
    conditions.windSpeed = weather.windSpeed;
    conditions.windFromDeg = (weather.windFromCompassDeg - conditions.azimuthDeg + 360) % 360;
    changed();
  });
}

// Muss vor dem Eintragen der Werte laufen, sonst kappt der Browser den Regler am alten Maximum.
export function fitDistanceSlider() {
  const max = Math.max(SLIDER_MAX, state.conditions.distance);
  $('distance-slider').max = max;
  $('slider-max').textContent = `${fmt(max, 0)} m`;
}

export function renderShot(result) {
  const c = state.conditions;
  $('example-hint').hidden = !activeProfile().isExample;
  $('pressure-mode').value = c.pressureMode;
  $('pressure-value').hidden = c.pressureMode === 'profile';
  $('pressure-label').textContent = c.pressureMode === 'altitude' ? 'Seehöhe in m' : 'Luftdruck in hPa';
  $('air-summary').textContent = `${fmt(c.tempC, 0)} °C, ${fmt(result.pressureHpa, 0)} hPa, ${fmt(c.humidity, 0)} %`;
  renderCheckStatus();
  renderSolution(result);
  renderWindDial();
  renderWindHint(result);
  renderWeather();
}

function setWindFromPointer(e) {
  const box = $('wind-dial').getBoundingClientRect();
  const x = e.clientX - box.left - box.width / 2, y = e.clientY - box.top - box.height / 2;
  const deg = Math.atan2(x, -y) * 180 / Math.PI;
  state.conditions.windFromDeg = (Math.round(deg / 15) * 15 + 360) % 360;
  changed();
}

function initWindDial() {
  const dial = $('wind-dial');
  // Nur am Pfeil greifen: eine Berührung daneben, etwa beim Scrollen, darf nichts verstellen.
  dial.addEventListener('pointerdown', (e) => { if (e.target.closest('.arrow')) dial.setPointerCapture(e.pointerId); });
  // touch-action wirkt nicht auf Teile eines SVG, daher das Scrollen am Pfeil hier unterbinden.
  dial.addEventListener('touchstart', (e) => { if (e.target.closest('.arrow')) e.preventDefault(); }, { passive: false });
  dial.addEventListener('pointermove', (e) => { if (dial.hasPointerCapture(e.pointerId)) setWindFromPointer(e); });
  dial.addEventListener('keydown', (e) => {
    const by = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15 }[e.key];
    if (!by) return;
    e.preventDefault();
    state.conditions.windFromDeg = (state.conditions.windFromDeg + by + 360) % 360;
    changed();
  });
}

// Zeigt nach dem Ziehen den alten Wert, bis er zurückgeholt oder die Entfernung anders geändert wird.
function initDistanceSlider() {
  const undo = $('distance-undo');
  let before = null;
  $('distance-slider').addEventListener('input', () => { undo.hidden = true; });
  $('distance-slider').addEventListener('pointerdown', () => { before = state.conditions.distance; });
  $('distance-slider').addEventListener('change', () => {
    const { distance } = state.conditions;
    if (before === null || before === distance) return;
    undo.textContent = `Entfernung geändert: ${fmt(before, 0)} m → ${fmt(distance, 0)} m. Antippen zum Zurücksetzen.`;
    undo.hidden = false;
  });
  undo.addEventListener('click', () => { state.conditions.distance = before; undo.hidden = true; changed(); });
  $('c-distance').addEventListener('input', () => { undo.hidden = true; });
}

async function loadWeather() {
  const button = $('load-weather');
  button.disabled = true;
  button.textContent = 'Dauert bis zu 1 Minute …';
  try {
    const weather = await fetchWeather();
    state.weather = weather;
    Object.assign(state.conditions, {
      tempC: weather.tempC, humidity: weather.humidity, latitudeDeg: weather.latitudeDeg,
      pressureMode: 'pressure', pressureValue: weather.pressureHpa,
    });
    changed();
    toast('Temperatur, Feuchte und Luftdruck übernommen.');
  } catch (error) {
    toast(weatherErrorText(error));
  }
  button.disabled = false;
  button.textContent = 'Wetter am Standort holen';
}

// Beim Umschalten den Wert umrechnen, sonst würden aus 1013 hPa plötzlich 1013 m Seehöhe.
function switchPressureMode() {
  const c = state.conditions, { pressureHpa } = solverConditions();
  c.pressureMode = $('pressure-mode').value;
  c.pressureValue = Math.round(c.pressureMode === 'altitude' ? altitudeFromPressure(pressureHpa) : pressureHpa);
  changed();
}

export function initShot() {
  initWindDial();
  initDistanceSlider();
  for (const button of document.querySelectorAll('[data-step]')) {
    button.addEventListener('click', () => {
      const { step: key, by } = button.dataset;
      state.conditions[key] = Math.max(STEP_MIN[key], state.conditions[key] + Number(by));
      if (key === 'distance') $('distance-undo').hidden = true;
      changed();
    });
  }
  const takeAngle = (angle, azimuth) => {
    state.conditions.lookAngleDeg = angle;
    if (azimuth !== null && !state.settings.simple) state.conditions.azimuthDeg = azimuth;
    changed();
  };
  for (const button of document.querySelectorAll('[data-measure-angle]')) button.addEventListener('click', () => openAngleCamera(takeAngle));
  $('load-weather').addEventListener('click', loadWeather);
  $('pressure-mode').addEventListener('change', switchPressureMode);
}
