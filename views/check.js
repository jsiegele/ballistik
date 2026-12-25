// Karte „Am Stand prüfen“ im Profil und der Prüfstatus beim Ergebnis.
import { solve } from '../core/ballistics.js';
import { ballisticKey, minCheckDistance, toleranceCm, confirmedDistance } from '../core/confirm.js';
import { activeProfile, changed, solverConditions } from '../store.js';
import { $, fmt, toast } from '../ui.js';

const heightText = (cm) => (Math.abs(cm) < 0.5 ? 'genau auf dem Fleck' : `${fmt(Math.abs(cm), 0)} cm ${cm > 0 ? 'hoch' : 'tief'}`);

export function statusText(profile, distance) {
  const confirmed = confirmedDistance(profile);
  if (confirmed === null) return 'Noch nicht am Stand geprüft. Antippen zum Prüfen.';
  if (distance > confirmed) return `Am Stand nur bis ${fmt(confirmed, 0)} m bestätigt.`;
  return null;
}

export function renderCheckStatus() {
  const profile = activeProfile();
  const text = statusText(profile, solverConditions().distance);
  $('check-status').hidden = text === null || profile.isExample;
  $('check-status').textContent = text ?? '';
}

// Ohne Wind und Winkel, mit der Luft von heute: so wird am Stand verglichen.
function expectedDrop(profile, distance) {
  const [row] = solve(profile, { ...solverConditions(), windSpeed: 0, lookAngleDeg: 0 }, [distance]);
  return row.reached ? row.dropCm : null;
}

export function renderCheck() {
  const profile = activeProfile();
  const confirmed = confirmedDistance(profile);
  $('check-state').textContent = confirmed === null ? 'noch nicht geprüft' : `bestätigt bis ${fmt(confirmed, 0)} m`;
  $('check-hint').textContent = `Schieß mindestens drei Schuss auf ${fmt(minCheckDistance(profile), 0)} m oder weiter. Halte dabei genau auf die Mitte und dreh nicht am Turm. Trag dann ein, wo die Mitte der Treffer liegt.`;
}

export function compareHit(profile, distance, measuredCm, expectedCm) {
  if (distance < minCheckDistance(profile)) return { ok: false, text: `Das ist zu nah. Nimm mindestens ${fmt(minCheckDistance(profile), 0)} m, vorher fallen falsche Werte kaum auf.` };
  if (expectedCm === null) return { ok: false, text: 'Das Geschoss kommt dort laut Rechnung nicht an.' };
  const off = Math.abs(measuredCm - expectedCm);
  const both = `Gerechnet: ${heightText(expectedCm)}. Getroffen: ${heightText(measuredCm)}.`;
  if (off <= toleranceCm(distance)) return { ok: true, text: `${both} Das passt.` };
  return { ok: false, text: `${both} Das sind ${fmt(off, 0)} cm Unterschied, zu viel zum Bestätigen. Prüfe zuerst Einschuss und Visierhöhe, dann V0 und BC.` };
}

function runCheck() {
  const profile = activeProfile();
  const distance = $('check-distance').valueAsNumber, measured = $('check-height').valueAsNumber;
  if (!(distance > 0) || Number.isNaN(measured)) {
    $('check-result').innerHTML = '<p class="notice bad">Trage beide Werte ein. Bei Treffern auf dem Fleck ist es 0.</p>';
    return;
  }
  const { ok, text } = compareHit(profile, distance, measured, expectedDrop(profile, distance));
  $('check-result').innerHTML = `<p class="notice ${ok ? 'good' : 'bad'}">${text}</p>`;
  if (!ok) return;
  profile.checked = { key: ballisticKey(profile), distance, time: Date.now() };
  changed();
  toast(`Profil bis ${fmt(distance, 0)} m bestätigt.`);
}

export function clearCheckResult() {
  $('check-distance').value = '';
  $('check-height').value = '';
  $('check-result').innerHTML = '';
}

export function initCheck() {
  $('check-run').addEventListener('click', runCheck);
  $('check-status').addEventListener('click', () => {
    location.hash = 'profiles';
    setTimeout(() => $('check-card').scrollIntoView({ block: 'center' }), 100);
  });
}
