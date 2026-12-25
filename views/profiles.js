// Profile: Auswahl, Übernahme aus der Munitionsliste, Datei-Austausch. Das Formular steht in profile-form.js.
import { estimateLengthMm } from '../core/bullet.js';
import { confirmedDistance } from '../core/confirm.js';
import { LOADS } from '../loads.js';
import { state, activeProfile, addProfile, newProfile, profilesFromFile, markSaved, changed } from '../store.js';
import { $, esc, fmt, toast } from '../ui.js';
import { shareFile } from '../share.js';
import { renderCheck, clearCheckResult } from './check.js';
import { renderBackupHint } from './backup.js';
import { openForm, renderForm, initForm } from './profile-form.js';
import { caliberTwist } from './rifles.js';
import { weightText } from './weight.js';

// Baut Liste und Formular neu auf; nur beim Öffnen oder Profilwechsel, damit beim Tippen der Fokus bleibt.
export function openProfiles() {
  clearCheckResult();
  openForm();
  renderProfiles();
}

export const profileSummary = (p) => `${p.isExample ? '' : confirmedDistance(p) === null ? 'nicht geprüft, ' : 'geprüft, '}${p.caliber} ${weightText(p.weightG)}, ${fmt(p.v0, 0)} m/s, Einschuss ${fmt(p.zeroRangeM, 0)} m`;

export function renderProfiles() {
  const active = activeProfile();
  $('profile-list').innerHTML = state.profiles.map((p) => `<button type="button" data-leaves-form data-id="${esc(p.id)}" aria-pressed="${p === active}">
    <strong>${esc(p.name)}</strong><span>${esc(profileSummary(p))}</span></button>`).join('');
  renderForm();
  renderCheck();
  renderBackupHint();
}

// Eine weitere Laborierung für dieselbe Waffe: alles außer der Munition bleibt.
function canKeepRifle() {
  const { isExample, caliber } = activeProfile();
  return !isExample && LOADS.some((load) => load.caliber === caliber);
}
const keepsRifle = () => canKeepRifle() && $('library-keep').checked;

export function profileFromLoad(load, base) {
  return {
    ...newProfile(), ...caliberTwist(load.caliber), ...base,
    id: crypto.randomUUID(), checked: null, isExample: false, powderSens: 0, v0TempC: 15,
    name: `${load.caliber} ${load.name}`, caliber: load.caliber,
    weightG: load.weightG, diameterMm: load.diameterMm, lengthMm: load.lengthMm ?? estimateLengthMm(load), lengthEstimated: load.lengthMm === null,
    bc: load.bc, dragModel: load.dragModel, v0: load.v0,
  };
}

function renderLibrary() {
  const words = $('library-search').value.toLowerCase().split(/\s+/);
  const { caliber } = activeProfile();
  const found = LOADS.filter((load) => {
    if (keepsRifle() && load.caliber !== caliber) return false;
    const text = `${load.caliber} ${load.maker} ${load.name}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  $('library-list').innerHTML = found.map((load) => `<button type="button" data-index="${LOADS.indexOf(load)}">
    <strong>${esc(load.caliber)} ${esc(load.name)}</strong>
    <span>${esc(load.maker)}, ${weightText(load.weightG)}, BC ${fmt(load.bc, 3)} ${load.dragModel}, ${fmt(load.v0, 0)} m/s${load.leadFree ? ', bleifrei' : ''}</span></button>`).join('')
    || `<p class="hint">Nichts gefunden${keepsRifle() ? ` in ${esc(caliber)}. Für ein anderes Kaliber entferne den Haken oben` : ''}. Sonst lege ein leeres Profil an und trage die Werte von der Packung ein.</p>`;
}

function initLibrary() {
  $('p-library').addEventListener('click', () => {
    $('library-search').value = '';
    $('library-keep-wrap').hidden = !canKeepRifle();
    $('library-keep-text').textContent = `Waffe und Glas von „${activeProfile().name}“ übernehmen`;
    renderLibrary();
    $('library').showModal();
  });
  $('library-keep').addEventListener('input', renderLibrary);
  $('library-search').addEventListener('input', renderLibrary);
  $('library-list').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const kept = keepsRifle();
    addProfile(profileFromLoad(LOADS[button.dataset.index], kept ? activeProfile() : {}));
    $('library').close();
    openProfiles();
    toast(kept ? 'Profil angelegt. Prüfe den Einschuss, jede Munition trifft anders.' : 'Profil angelegt. Wähle jetzt deine Waffe und ergänze Visierhöhe, Einschuss und Klickwert.');
  });
}

export function exportName(name) {
  return `ballistik-${name.replace(/[^\p{L}\p{N}.,-]+/gu, '-').replace(/^-|-$/g, '') || 'profil'}.json`;
}

async function importProfiles(file) {
  let profiles;
  try {
    profiles = profilesFromFile(await file.text());
  } catch {
    toast('In dieser Datei ist kein Ballistik-Profil.');
    return;
  }
  for (const profile of profiles) addProfile(profile);
  markSaved(profiles);
  openProfiles();
  toast(profiles.length === 1 ? `Profil „${profiles[0].name}“ geladen.` : `${profiles.length} Profile geladen.`);
}

function initTransfer() {
  $('p-export').addEventListener('click', async () => {
    const profile = activeProfile();
    const done = await shareFile(exportName(profile.name), new Blob([JSON.stringify({ profiles: [profile] }, null, 1)], { type: 'application/json' }));
    if (done) markSaved([profile]);
  });
  $('p-import').addEventListener('click', () => $('p-import-file').click());
  $('p-import-file').addEventListener('change', (e) => { if (e.target.files[0]) importProfiles(e.target.files[0]); e.target.value = ''; });
}

export function initProfiles() {
  initTransfer();
  initLibrary();
  initForm();
  $('profile-list').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    state.activeId = button.dataset.id;
    changed();
    openProfiles();
  });
  $('p-new').addEventListener('click', () => { addProfile(newProfile()); openProfiles(); });
  $('p-copy').addEventListener('click', () => {
    const profile = activeProfile();
    addProfile({ ...profile, id: crypto.randomUUID(), name: `${profile.name} (Kopie)` });
    openProfiles();
  });
  $('p-delete').addEventListener('click', () => {
    const profile = activeProfile();
    if (state.profiles.length === 1) { toast('Das letzte Profil bleibt. Lege zuerst ein anderes an.'); return; }
    if (!confirm(`Profil „${profile.name}“ löschen?`)) return;
    state.profiles = state.profiles.filter((p) => p !== profile);
    state.activeId = state.profiles[0].id;
    changed();
    openProfiles();
  });
}
