// Geführtes Einrichten: Patrone, Waffe, Einschuss, Glas, Kontrolle. Erst am Ende entsteht ein Profil.
import { solve } from '../core/ballistics.js';
import { LOADS } from '../loads.js';
import { CALIBER_TWISTS } from '../rifles.js';
import { state, addProfile } from '../store.js';
import { $, esc, fmt, toast } from '../ui.js';
import { profileFromLoad, openProfiles } from './profiles.js';
import { rifleChoices, twistText } from './rifles.js';
import { bindWeight, readWeightG, weightFieldHtml, weightIsPlausible } from './weight.js';
import { minCheckDistance } from '../core/confirm.js';

const PREVIEW_DISTANCES = [50, 100, 150, 200, 250, 300];
const CLICKS = [['mrad|0.1', '1 cm auf 100 m (0,1 mrad)'], ['mrad|0.05', '5 mm auf 100 m (0,05 mrad)'], ['mrad|0.2', '2 cm auf 100 m (0,2 mrad)'],
  ['moa|0.25', '7 mm auf 100 m (1/4 MOA)'], ['moa|0.125', '4 mm auf 100 m (1/8 MOA)'], ['moa|0.5', '15 mm auf 100 m (1/2 MOA)'], ['none', 'Weiß ich nicht oder ich drehe nie']];

let step, draft;
let answers; // Eingaben zu Einschuss und Glas, damit „Zurück“ sie nicht verwirft

const field = (id, label, unit, attributes) => `<label>${label} <span>${unit}</span><input id="${id}" ${attributes}></label>`;
const numberField = (id, label, unit, min, max, value, signed = false) =>
  field(id, label, unit, `type="number" ${signed ? '' : 'inputmode="decimal"'} min="${min}" max="${max}" step="any" value="${value ?? ''}" required`);

function listButtons(items) {
  return items.map(([value, title, detail]) => `<button type="button" data-pick="${esc(value)}"><strong>${esc(title)}</strong><span>${esc(detail)}</span></button>`).join('');
}

function loadList(search) {
  const words = search.toLowerCase().split(/\s+/);
  return LOADS.map((load, i) => [i, load]).filter(([, l]) => words.every((w) => `${l.caliber} ${l.maker} ${l.name}`.toLowerCase().includes(w)))
    .map(([i, l]) => [i, `${l.caliber} ${l.name}`, `${l.maker}, ${fmt(l.v0, 0)} m/s`]);
}

// Jeder Schritt: Titel, Inhalt, optional eine Liste mit Suche, und read() schreibt die Eingaben in den Entwurf.
const STEPS = [
  {
    title: 'Welche Patrone schießt du?',
    list: loadList, placeholder: 'Kaliber, Hersteller oder Geschoss',
    pick: (i) => { draft = profileFromLoad(LOADS[i], {}); },
    other: 'Meine Patrone steht nicht hier',
    html: () => `<p>Die Werte stehen auf der Packung oder auf der Website des Herstellers.</p><div class="grid">
      ${field('s-caliber', 'Kaliber', '', `type="text" list="calibers" value="${esc(draft?.caliber ?? '')}" required`)}
      ${numberField('s-diameter', 'Geschoss-Ø', 'mm', 4, 15, draft?.diameterMm)}
      ${weightFieldHtml('s-weight', draft?.weightG)}
      ${numberField('s-v0', 'V0', 'm/s', 150, 1500, draft?.v0)}
      ${numberField('s-bc', 'BC', '', 0.03, 1.5, draft?.bc)}
      <label>BC-Modell<select id="s-model"><option>G1</option><option>G7</option></select></label></div>
      <p class="hint">Steht nur „BC“ ohne Modell da, ist fast immer G1 gemeint.</p>`,
    bind: () => bindWeight('s-weight', () => $('s-diameter').valueAsNumber, () => {}),
    isValid: () => weightIsPlausible('s-weight', $('s-diameter').valueAsNumber),
    read: () => {
      const caliber = $('s-caliber').value.trim();
      draft = profileFromLoad({ caliber, name: 'eigene Patrone', diameterMm: $('s-diameter').valueAsNumber, weightG: readWeightG('s-weight'),
        v0: $('s-v0').valueAsNumber, bc: $('s-bc').valueAsNumber, dragModel: $('s-model').value, lengthMm: null, leadFree: false }, {});
    },
  },
  {
    title: 'Mit welcher Waffe?',
    list: (search) => rifleChoices(draft.caliber, search).map((c) => [`${c.maker} ${c.model}|${c.twistMm}|${c.left ? 1 : ''}`, `${c.maker} ${c.model}`, `${c.caliber}, Drall ${twistText(c.twistMm)}`]),
    placeholder: 'Hersteller oder Modell',
    hasList: () => draft.caliber in CALIBER_TWISTS, // sonst kämen Waffen in fremden Kalibern
    pick: (value) => {
      const [rifle, twist, left] = value.split('|');
      Object.assign(draft, { rifle, twistMm: Number(twist), twistRight: !left, twistSource: 'rifle' });
    },
    other: 'Meine Waffe steht nicht hier',
    html: () => `<div class="grid">${field('s-rifle', 'Waffe', '', `type="text" value="${esc(draft.rifle)}" required`)}
      ${numberField('s-twist', 'Dralllänge', 'mm', 100, 1500, CALIBER_TWISTS[draft.caliber]?.twistMm)}</div>
      <p class="hint">Der Drall steht oft am Lauf oder im Datenblatt. Zoll mal 25,4 ergibt mm. ${CALIBER_TWISTS[draft.caliber] ? 'Eingetragen ist der übliche Wert für dein Kaliber, er genügt auf Jagddistanz.' : ''}</p>`,
    read: () => {
      const twistMm = $('s-twist').valueAsNumber;
      const usual = twistMm === CALIBER_TWISTS[draft.caliber]?.twistMm;
      Object.assign(draft, { rifle: $('s-rifle').value.trim(), twistMm, twistSource: usual ? 'caliber' : 'manual' });
    },
  },
  {
    title: 'Wie ist sie eingeschossen?',
    html: () => `<div class="grid">${numberField('s-zero', 'Eingeschossen auf', 'm', 10, 600, answers.zero)}${numberField('s-height', 'Treffer liegen dort', 'cm hoch', -30, 30, answers.height, true)}</div>
      <p>Fleck eingeschossen: 0. Vier cm hoch: 4. Zwei cm tief: −2.</p>
      <p class="hint">Das ist der wichtigste Wert. Bist du unsicher, brich hier ab und schieß zuerst eine Gruppe auf 100 m.</p>`,
    read: () => {
      Object.assign(answers, { zero: $('s-zero').valueAsNumber, height: $('s-height').valueAsNumber });
      Object.assign(draft, { zeroRangeM: answers.zero, zeroHeightCm: answers.height });
    },
  },
  {
    title: 'Und das Zielfernrohr?',
    html: () => `${numberField('s-sight', 'Visierhöhe', 'cm', 1, 20, answers.sight)}
      <p class="hint">Von der Mitte des Laufs bis zur Mitte des Glases. Meist 4 bis 6 cm, bitte nachmessen.</p>
      <label>Ein Klick verstellt<select id="s-click" required><option value="">Bitte wählen</option>${CLICKS.map(([v, t]) => `<option value="${v}"${v === answers.click ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <p class="hint">Steht auf dem Turm oder in der Anleitung des Glases.</p>`,
    read: () => {
      Object.assign(answers, { sight: $('s-sight').valueAsNumber, click: $('s-click').value });
      draft.sightHeightCm = answers.sight;
      draft.clickKnown = $('s-click').value !== 'none';
      if (!draft.clickKnown) return;
      const [unit, value] = $('s-click').value.split('|');
      Object.assign(draft, { clickUnit: unit, clickValue: Number(value), reticleUnit: unit });
    },
  },
  {
    title: 'Stimmt das alles?',
    html: summaryHtml,
    read: () => { draft.name = $('s-name').value.trim(); },
  },
];

const heightWords = (cm) => (Math.abs(cm) < 0.5 ? 'Fleck' : `${fmt(Math.abs(cm), 0)} cm ${cm > 0 ? 'hoch' : 'tief'}`);

function previewHtml() {
  const air = { tempC: 15, humidity: 50, pressureHpa: 1013, windSpeed: 0, windFromDeg: 0, lookAngleDeg: 0, powderTempC: null };
  try {
    const rows = solve(draft, air, PREVIEW_DISTANCES).filter((r) => r.reached);
    return `<dl class="preview">${rows.map((r) => `<div><dt>${r.distance} m</dt><dd>${heightWords(r.dropCm)}</dd></div>`).join('')}</dl>`;
  } catch (error) {
    return `<p class="notice bad">${error.message}</p>`;
  }
}

function summaryHtml() {
  const name = draft.rifle ? `${draft.rifle} ${draft.caliber}` : draft.name;
  const click = draft.clickKnown ? `Ein Klick verstellt ${fmt(draft.clickValue * (draft.clickUnit === 'moa' ? 2.909 : 10), 1)} cm auf 100 m.` : 'Klickwert unbekannt: Die App zeigt dir nur, wohin du halten musst.';
  return `<p>Du schießt <b>${esc(draft.name)}</b> mit ${fmt(draft.v0, 0)} m/s aus der <b>${esc(draft.rifle)}</b>.</p>
    <p>Eingeschossen auf <b>${fmt(draft.zeroRangeM, 0)} m</b>, die Treffer liegen dort <b>${draft.zeroHeightCm === 0 ? 'auf dem Fleck' : heightWords(draft.zeroHeightCm)}</b>. Das Glas sitzt ${fmt(draft.sightHeightCm)} cm über dem Lauf. ${click}</p>
    <p>Hältst du genau drauf, trifft die Kugel laut Rechnung:</p>${previewHtml()}
    <p class="hint">Widerspricht das deiner Erfahrung, geh zurück und prüfe die Werte.</p>
    ${field('s-name', 'Name für dieses Profil', '', `type="text" value="${esc(name)}" required`)}`;
}

function renderStep(manual = false) {
  const current = STEPS[step];
  const hasList = current.list && (!current.hasList || current.hasList());
  const asList = hasList && !manual;
  $('setup-progress').textContent = `Schritt ${step + 1} von ${STEPS.length}`;
  $('setup-title').textContent = current.title;
  $('setup-body').innerHTML = asList
    ? `<input id="setup-search" type="search" placeholder="${current.placeholder}" aria-label="Suchen"><button type="button" id="setup-other">${current.other}</button><div id="setup-list" class="pick-list"></div>`
    : current.html();
  $('setup-next').hidden = Boolean(asList);
  $('setup-next').textContent = step === STEPS.length - 1 ? 'Profil speichern' : 'Weiter';
  $('setup-back').textContent = step === 0 && !manual ? 'Abbrechen' : 'Zurück';
  $('setup-back').dataset.manual = hasList && manual ? '1' : '';
  $('setup').scrollTop = 0;
  if (!asList) { current.bind?.(); return; }
  const fill = () => { $('setup-list').innerHTML = listButtons(current.list($('setup-search').value)) || '<p class="hint">Nichts gefunden.</p>'; };
  fill();
  $('setup-search').addEventListener('input', fill);
  $('setup-other').addEventListener('click', () => renderStep(true));
  $('setup-list').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    current.pick(button.dataset.pick);
    step += 1;
    renderStep();
  });
}

function finish() {
  $('setup').close();
  state.profiles = state.profiles.filter((p) => !p.isExample); // das Beispiel hat ausgedient
  addProfile(draft);
  if (location.hash === '#profiles') openProfiles();
  toast(`Profil gespeichert. Prüfe es am Stand auf ${fmt(minCheckDistance(draft), 0)} m oder weiter.`);
}

export function openSetup() {
  step = 0;
  draft = null;
  answers = {};
  renderStep();
  $('setup').showModal();
}

export function initSetup() {
  for (const id of ['p-setup', 'example-hint']) $(id).addEventListener('click', openSetup);
  $('setup-form').addEventListener('submit', (e) => {
    e.preventDefault(); // der Browser hat Pflichtfelder und Grenzen hier schon geprüft
    if (STEPS[step].list && $('setup-list')) return;
    if (STEPS[step].isValid && !STEPS[step].isValid()) return; // Meldung steht am Feld
    STEPS[step].read();
    if (step === STEPS.length - 1) { finish(); return; }
    step += 1;
    renderStep();
  });
  $('setup-back').addEventListener('click', () => {
    if ($('setup-back').dataset.manual) { renderStep(); return; }
    if (step === 0) { $('setup').close(); return; }
    step -= 1;
    renderStep();
  });
}
