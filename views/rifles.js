// Waffenliste: setzt die Dralllänge nach Modell und Kaliber, sonst gilt der Richtwert des Kalibers.
import { RIFLES, CALIBER_TWISTS } from '../rifles.js';
import { activeProfile, changed } from '../store.js';
import { $, esc, fmt, toast } from '../ui.js';

const UNUSUAL_TWIST = 0.12; // ab dieser Abweichung vom Richtwert weist die App darauf hin

export const twistText = (mm) => `1:${fmt(mm / 25.4)}" (${fmt(mm, 0)} mm)`;

export function caliberTwist(caliber) {
  const twistMm = CALIBER_TWISTS[caliber]?.twistMm;
  return twistMm ? { twistMm, twistRight: true, twistSource: 'caliber' } : {};
}

// Ist das Kaliber des Profils bekannt, nur dafür: eine andere Waffe würde nicht zum Geschoss passen.
export function rifleChoices(caliber, search) {
  const words = search.toLowerCase().split(/\s+/);
  return RIFLES.flatMap((rifle) => Object.entries(rifle.twistMm).map(([cal, twistMm]) => ({ ...rifle, caliber: cal, twistMm })))
    .filter((c) => !CALIBER_TWISTS[caliber] || c.caliber === caliber)
    .filter((c) => words.every((word) => `${c.maker} ${c.model} ${c.caliber}`.toLowerCase().includes(word)));
}

export function twistNote(profile) {
  const usual = CALIBER_TWISTS[profile.caliber]?.twistMm;
  if (profile.twistSource === 'rifle') return { text: `Drall laut Hersteller für ${profile.rifle}.` };
  if (profile.twistSource === 'caliber') return { text: `Drall ist ein Richtwert für ${profile.caliber}. Wähle deine Waffe oder lies ihn am Lauf ab.` };
  if (usual && Math.abs(profile.twistMm / usual - 1) > UNUSUAL_TWIST) {
    return { text: `Für ${profile.caliber} üblich ist ${twistText(usual)}. Stimmt dein Wert?`, offerUsual: true };
  }
  return { text: '' };
}

// Mit geschätzter Geschosslänge oder bloßem Kaliber-Richtwert wäre eine Stabilitätswarnung ein Fehlalarm.
export function stabilityIsKnown(profile) {
  return !profile.lengthEstimated && profile.twistSource !== 'caliber';
}

export function renderTwistNote() {
  const { text, offerUsual } = twistNote(activeProfile());
  $('twist-note').textContent = text;
  $('twist-usual').hidden = !offerUsual;
}

function renderRifles() {
  const { caliber } = activeProfile();
  const choices = rifleChoices(caliber, $('rifle-search').value);
  $('rifle-hint').textContent = CALIBER_TWISTS[caliber]
    ? `Waffen in ${caliber}. Für ein anderes Kaliber lege zuerst ein eigenes Profil an.`
    : 'Wähle Modell und Kaliber. Übernommen wird die Dralllänge.';
  $('rifle-list').innerHTML = choices.map((c) => `<button type="button" data-rifle="${esc(`${c.maker} ${c.model}`)}" data-caliber="${esc(c.caliber)}" data-twist="${c.twistMm}" data-left="${c.left ? 1 : ''}">
    <strong>${esc(c.maker)} ${esc(c.model)}</strong><span>${esc(c.caliber)}, Drall ${twistText(c.twistMm)}${c.left ? ', Linksdrall' : ''}</span></button>`).join('')
    || '<p class="hint">Nicht in der Liste. Lies den Drall am Lauf oder im Datenblatt ab und trag ihn ein.</p>';
}

export function initRifles(refreshForm) {
  $('calibers').innerHTML = Object.keys(CALIBER_TWISTS).map((caliber) => `<option value="${esc(caliber)}">`).join('');
  $('rifle-search').addEventListener('input', renderRifles);
  $('profile-form').addEventListener('click', (e) => {
    if (e.target.id === 'pick-rifle') {
      $('rifle-search').value = '';
      renderRifles();
      $('rifles').showModal();
    } else if (e.target.id === 'twist-usual') {
      Object.assign(activeProfile(), caliberTwist(activeProfile().caliber));
      changed();
      refreshForm();
    }
  });
  $('rifle-list').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const { rifle, caliber, twist, left } = button.dataset;
    Object.assign(activeProfile(), { rifle, caliber, twistMm: Number(twist), twistRight: !left, twistSource: 'rifle', isExample: false });
    changed();
    $('rifles').close();
    refreshForm();
    toast('Drall übernommen. Visierhöhe, Einschuss und Klickwert bitte selbst eintragen.');
  });
}
