// Einfache Ansicht: sagt in Worten, wohin man hält. Keine Klicks, keine Winkelmaße.
import { state, changed } from '../store.js';
import { $, fmt, toast } from '../ui.js';

const SPOT_ON_CM = 4; // so viel gilt nach GEE noch als Fleck

const WINDS = [['0', 'Kein Wind', 'Rauch steigt auf'], ['2', 'Leicht', 'Blätter säuseln'], ['4', 'Mäßig', 'Zweige bewegen sich'], ['7', 'Stark', 'Bäumchen schwanken']];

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

export function renderSimple({ row }, profile) {
  const { conditions, settings } = state;
  const advice = simpleAdvice(row, profile, settings.maxShotM);
  $('simple-advice').classList.toggle('bad', advice.tooFar);
  $('simple-advice').innerHTML = `${advice.lines.map((line) => `<strong>${line}</strong>`).join('')}<p>${advice.detail}</p>`;
  for (const button of $('simple-wind').children) button.setAttribute('aria-pressed', Number(button.dataset.wind) === conditions.windSpeed);
  for (const button of $('simple-side').children) button.setAttribute('aria-pressed', Number(button.dataset.from) === conditions.windFromDeg);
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
  $('simple-wind').innerHTML = WINDS.map(([ms, name, sign]) => `<button type="button" data-wind="${ms}"><strong>${name}</strong><span>${sign}</span></button>`).join('');
  $('simple-wind').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    state.conditions.windSpeed = Number(button.dataset.wind);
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
