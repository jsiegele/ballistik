// Einfache Ansicht: sagt in Worten, wohin man hält. Keine Klicks, keine Winkelmaße.
import { state, changed } from '../store.js';
import { $, fmt, toast } from '../ui.js';

const SPOT_ON_CM = 4; // so viel gilt nach GEE noch als Fleck

const WINDS = [['0', 'Kein Wind', 'Rauch steigt auf'], ['2', 'Leicht', 'Blätter säuseln'], ['4', 'Mäßig', 'Zweige bewegen sich'], ['7', 'Stark', 'Bäumchen schwanken']];
const SLOPES = [['0', 'Eben', 'bis etwa 10°'], ['15', 'Geneigt', 'etwa 15°'], ['30', 'Steil', 'etwa 30°'], ['45', 'Sehr steil', 'etwa 45°']];

function tooFarReason(row, profile, maxShotM) {
  if (row.distance > maxShotM) return `Deine Grenze liegt bei ${fmt(maxShotM, 0)} m.`;
  if (!row.reached) return 'Das Geschoss kommt dort nicht an.';
  if (profile.minEnergyJ > 0 && row.energyJ < profile.minEnergyJ) return `Die Energie liegt unter ${fmt(profile.minEnergyJ, 0)} J.`;
  return null;
}

function holdText(cm, words) {
  const rounded = Math.round(cm);
  return Math.abs(rounded) <= SPOT_ON_CM ? null : `${fmt(Math.abs(rounded), 0)}\u00a0cm ${words[rounded > 0 ? 0 : 1]}`;
}

function clickText(clicks, words) {
  const n = Math.round(clicks);
  return n === 0 ? null : `${Math.abs(n)}\u00a0${Math.abs(n) === 1 ? 'Klick' : 'Klicks'} ${words[n > 0 ? 0 : 1]}`;
}

// Die Alternative zum Vorhalten: am Turm drehen und dann Fleck halten.
export function clickAdvice(row) {
  const lines = [clickText(row.elevationClicks, ['hoch', 'tief']), clickText(row.windageClicks, ['rechts', 'links'])].filter(Boolean);
  return lines.length
    ? { lines, detail: 'Am Turm drehen, dann Fleck halten und nicht zusätzlich vorhalten. Nach dem Schuss zurückdrehen.' }
    : { lines: ['Fleck halten'], detail: 'Am Turm ist nichts zu drehen.' };
}

function impactText(row) {
  const part = (cm, words) => (Math.round(cm) === 0 ? null : `${fmt(Math.abs(cm), 0)}\u00a0cm ${words[cm > 0 ? 0 : 1]}`);
  const parts = [part(row.dropCm, ['hoch', 'tief']), part(row.sideCm, ['rechts', 'links'])].filter(Boolean);
  return parts.length ? `Ohne Vorhalten trifft die Kugel ${parts.join(' und ')}.` : 'Die Kugel trifft genau.';
}

// Man hält entgegen der Abweichung: Trifft es tief, höher halten.
export function simpleAdvice(row, profile, maxShotM) {
  const reason = tooFarReason(row, profile, maxShotM);
  if (reason) return { tooFar: true, lines: ['Zu weit'], detail: reason };
  const lines = [holdText(-row.dropCm, ['höher halten', 'tiefer halten']), holdText(-row.sideCm, ['nach rechts', 'nach links'])].filter(Boolean);
  return { tooFar: false, lines: lines.length ? lines : ['Fleck halten'], detail: impactText(row) };
}

// Neigung und Wind bleiben für den nächsten Schuss stehen, daher immer direkt bei der Antwort nennen.
export function assumptionText({ lookAngleDeg, windSpeed, windFromDeg }) {
  const parts = [];
  if (lookAngleDeg !== 0) parts.push(`${fmt(Math.abs(lookAngleDeg), 0)}° Neigung`);
  if (windSpeed > 0) parts.push(`Wind von ${windFromDeg === 270 ? 'links' : 'rechts'}`);
  return parts.length ? `Gerechnet mit ${parts.join(' und ')}.` : 'Gerechnet für ebenen Schuss ohne Wind.';
}

function renderSlope(angle) {
  for (const button of $('simple-angle').children) button.setAttribute('aria-pressed', Number(button.dataset.angle) === Math.abs(angle));
  $('simple-angle-text').textContent = SLOPES.some(([deg]) => Number(deg) === Math.abs(angle)) ? '' : `gemessen: ${fmt(Math.abs(angle), 0)}°`;
}

let showClicks = false; // nach dem Öffnen der App immer zuerst das Vorhalten zeigen

function adviceHtml(advice, row, clickKnown) {
  const { lines, detail } = showClicks && clickKnown && !advice.tooFar ? clickAdvice(row) : advice;
  const big = lines.map((line) => `<strong>${line}</strong>`).join('');
  if (advice.tooFar || !clickKnown) return `${big}<p>${detail}</p>`;
  return `<button type="button" class="advice-toggle">${big}<span>${showClicks ? 'Antippen: zurück zum Vorhalten in cm' : 'Antippen: Klicks am Turm anzeigen'}</span></button><p>${detail}</p>`;
}

export function renderSimple({ row }, profile) {
  const { conditions, settings } = state;
  const advice = simpleAdvice(row, profile, settings.maxShotM);
  $('simple-advice').classList.toggle('bad', advice.tooFar);
  $('simple-advice').innerHTML = adviceHtml(advice, row, profile.clickKnown) + (advice.tooFar ? '' : `<p class="assumed">${assumptionText(conditions)}</p>`);
  for (const button of $('simple-wind').children) button.setAttribute('aria-pressed', Number(button.dataset.wind) === conditions.windSpeed);
  for (const button of $('simple-side').children) button.setAttribute('aria-pressed', Number(button.dataset.from) === conditions.windFromDeg);
  renderSlope(conditions.lookAngleDeg);
  $('simple-side').hidden = conditions.windSpeed === 0;
}

// Ausgeblendete Werte dürfen nicht unbemerkt weiterwirken, daher beim Einschalten zurücksetzen.
export function setSimple(on) {
  state.settings.simple = on;
  if (on) Object.assign(state.conditions, { windSpeed: 0, windFromDeg: 90, lookAngleDeg: 0, azimuthDeg: null, powderTempC: null });
  changed();
  location.hash = 'shot';
  scrollTo(0, 0);
  toast(on ? 'Einfache Ansicht. Wind und Schusswinkel stehen auf null.' : 'Alle Funktionen sind wieder da.');
}

export function initSimple() {
  $('simple-advice').addEventListener('click', (e) => {
    if (!e.target.closest('.advice-toggle')) return;
    showClicks = !showClicks;
    changed();
  });
  $('simple-wind').innerHTML = WINDS.map(([ms, name, sign]) => `<button type="button" data-wind="${ms}"><strong>${name}</strong><span>${sign}</span></button>`).join('');
  $('simple-wind').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    state.conditions.windSpeed = Number(button.dataset.wind);
    changed();
  });
  $('simple-angle').innerHTML = SLOPES.map(([deg, name, hint]) => `<button type="button" data-angle="${deg}"><strong>${name}</strong><span>${hint}</span></button>`).join('');
  $('simple-angle').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    state.conditions.lookAngleDeg = Number(button.dataset.angle);
    changed();
  });
  $('simple-side').addEventListener('click', (e) => {
    if (!e.target.dataset.from) return;
    state.conditions.windFromDeg = Number(e.target.dataset.from);
    changed();
  });
  for (const button of document.querySelectorAll('[data-simple-on]')) {
    button.addEventListener('click', () => { $('settings').close(); setSimple(button.dataset.simpleOn === 'true'); });
  }
}
