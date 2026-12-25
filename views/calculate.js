// „Berechnen“: Nach jeder Änderung verschwindet das alte Ergebnis, bis neu gerechnet wurde.
import { state, activeProfile, solverConditions, changed } from '../store.js';
import { $, fmt } from '../ui.js';

let calculated = null; // { inputs, time } der letzten Berechnung

const currentInputs = () => JSON.stringify([activeProfile(), solverConditions()]);

export function renderCalculate() {
  const fresh = calculated?.inputs === currentInputs();
  $('solution').hidden = !fresh;
  $('calculate').classList.toggle('pending', !fresh);
  $('calculate-run').classList.toggle('primary', !fresh);
  const distance = `${fmt(state.conditions.distance, 0)} m`;
  if (fresh) $('calculate-note').textContent = `Berechnet für ${distance} um ${calculated.time.toLocaleTimeString('de-AT')}.`;
  else $('calculate-note').textContent = calculated ? `Werte geändert, jetzt ${distance}.` : `Bereit für ${distance}.`;
}

// Bei einem Rechenfehler darf kein älteres Ergebnis stehen bleiben.
export function showNoResult() {
  $('solution').hidden = true;
  $('calculate-note').textContent = 'Keine Berechnung möglich.';
}

function calculate() {
  calculated = { inputs: currentInputs(), time: new Date() };
  changed();
  scrollTo(0, 0); // das Ergebnis steht oben
}

export function initCalculate() {
  $('calculate-run').addEventListener('click', calculate);
  $('view-shot').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.type !== 'number') return;
    e.target.blur(); // schließt die Tastatur
    calculate();
  });
}
