// Sicherung aller Daten in eine Datei, Einspielen und Erinnerung.
import { state, replaceState, markSaved, unsavedProfiles, changed } from '../store.js';
import { $, toast } from '../ui.js';
import { shareFile } from '../share.js';

const today = () => new Date().toISOString().slice(0, 10);

async function saveBackup() {
  const done = await shareFile(`ballistik-sicherung-${today()}.json`, new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' }));
  if (done) markSaved(state.profiles);
}

export function renderBackupHint() {
  const count = unsavedProfiles().length;
  $('backup-hint').hidden = count === 0;
  $('backup-text').textContent = count === 1 ? 'Ein Profil ist seit der letzten Änderung nicht gesichert.' : `${count} Profile sind seit der letzten Änderung nicht gesichert.`;
}

// Höchstens einmal am Tag beim Start, damit die Erinnerung nicht lästig wird.
export function remindBackup() {
  if (unsavedProfiles().length === 0 || state.remindedOn === today()) return;
  state.remindedOn = today();
  changed();
  toast('Nicht alle Profile sind gesichert. Unter „Profile“ kannst du das nachholen.');
}

async function loadBackup(file) {
  try {
    const saved = JSON.parse(await file.text());
    if (!saved.profiles?.length) throw new Error('keine Profile');
    if (!confirm(`Sicherung mit ${saved.profiles.length} Profilen einspielen? Der aktuelle Stand wird ersetzt.`)) return;
    replaceState(saved);
    markSaved(state.profiles);
    location.reload();
  } catch {
    toast('Diese Datei ist keine Ballistik-Sicherung.');
  }
}

export function initBackup() {
  for (const id of ['backup-save', 'backup-now']) $(id).addEventListener('click', saveBackup);
  $('backup-load').addEventListener('click', () => $('backup-file').click());
  $('backup-file').addEventListener('change', (e) => { if (e.target.files[0]) loadBackup(e.target.files[0]); e.target.value = ''; });
}
