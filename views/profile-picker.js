// Profilauswahl aus der Kopfzeile: auswählen und mit OK übernehmen oder ein neues Profil anlegen.
import { state, activeProfile, addProfile, newProfile, changed } from '../store.js';
import { $, esc, toast } from '../ui.js';
import { mayLeaveForm } from './profile-form.js';
import { onLongPress, showProfileInfo } from './profile-info.js';
import { openProfiles, profileSummary } from './profiles.js';

const onProfilesTab = () => location.hash === '#profiles';

function openPicker() {
  $('picker-list').innerHTML = state.profiles.map((p) => `<label><input type="radio" name="picked" value="${esc(p.id)}"${p.id === state.activeId ? ' checked' : ''}>
    <span><strong>${esc(p.name)}</strong><span>${esc(profileSummary(p))}</span></span></label>`).join('');
  $('picker').showModal();
  $('picker-list').querySelector('label:has(:checked)').scrollIntoView({ block: 'nearest' });
}

function choose() {
  const { value } = $('picker-form').elements.picked;
  if (value !== state.activeId) {
    if (!mayLeaveForm()) return;
    state.activeId = value;
    changed();
    if (onProfilesTab()) openProfiles();
  }
  $('picker').close();
}

function addNew() {
  if (!mayLeaveForm()) return;
  addProfile(newProfile());
  $('picker').close();
  if (onProfilesTab()) openProfiles(); else location.hash = 'profiles';
  toast('Neues Profil angelegt. Trag deine Werte ein und speichere.');
}

export function initPicker() {
  $('open-profiles').addEventListener('click', openPicker);
  $('picker-form').addEventListener('submit', (e) => { e.preventDefault(); choose(); });
  $('picker-new').addEventListener('click', addNew);
  onLongPress($('open-profiles'), () => showProfileInfo(activeProfile()));
  onLongPress($('picker-list'), (target) => {
    const id = target.closest('label')?.querySelector('input').value;
    if (id) showProfileInfo(state.profiles.find((p) => p.id === id));
  });
}
