// Fenster für den Ballistik-Dial: Liveansicht und Profile übertragen. Sonst bleiben App und Dial unabhängig.
import { MAX_PROFILES, canSend, checkDialState, listAfterDeleting, listAfterSending, profileChoices } from '../core/dial.js';
import { connectDial, dialSupported, disconnectDial, sendProfiles } from '../dial-link.js';
import { state } from '../store.js';
import { $, esc, fmt, toast } from '../ui.js';

const TRANSONIC_MACH = 1.2;

const STATUS = {
  searching: { text: 'Suche den Dial …' },
  asking: { text: 'Bitte am Dial bestätigen: einmal tippen.' },
  connected: { text: 'Verbunden' },
  off: { text: 'Bluetooth ist am Handy ausgeschaltet.', bad: true },
  failed: { text: 'Keine Verbindung. Stell am Dial im Menü „Handy“ auf „an“, bleib in der Nähe und erlaube der App Bluetooth.', bad: true },
  lost: { text: 'Verbindung getrennt oder am Dial abgelehnt. Die Werte unten können veraltet sein.', bad: true },
};

const FIELDS = {
  name: ['Name', ''], model: ['Modell', ''], bc: ['BC', '', 3], v0: ['V0', 'm/s', 0], v0Temp: ['V0 gemessen bei', '°C', 0], sens: ['Pulverfaktor', '', 2],
  sight: ['Visierhöhe', 'cm', 1], zero: ['Einschuss', 'm', 0], zeroHigh: ['Hochschuss', 'cm', 1], zeroTemp: ['Einschießen bei', '°C', 0], zeroHpa: ['Einschießen bei', 'hPa', 0],
  unit: ['Klick in', ''], click: ['1 Klick', '', 3],
};

let dialProfiles = [];
let choices = [];

function showStatus(name) {
  const { text, bad = false } = STATUS[name];
  const connected = name === 'connected';
  $('dial-status').textContent = text;
  $('dial-status').classList.toggle('bad', bad);
  $('dial-connect').hidden = !bad;
  $('dial-face').classList.toggle('stale', !connected);
  $('dial-check').hidden = !connected;
  $('dial-profiles').hidden = !connected;
}

function faceHtml({ distance, angle, pressure, temp, reached, clicks, dropCm, mach }, name) {
  const n = Math.round(clicks);
  const word = n === 0 ? 'passt' : n > 0 ? 'hoch' : 'tief';
  const result = reached
    ? `<b>${Math.abs(n)}</b><strong>${Math.abs(n) === 1 ? 'Klick' : 'Klicks'} ${word}</strong>
       <span>${mach < TRANSONIC_MACH ? 'nahe Schall, ungenau' : `trifft ${fmt(Math.abs(dropCm), 0)} cm ${dropCm >= 0 ? 'hoch' : 'tief'}`}</span>`
    : '<b>--</b><strong>nicht erreicht</strong>';
  return `<em>${esc(name)}</em><i>${fmt(distance, 0)} m</i>${result}<span>${fmt(angle, 0)}° · ${fmt(pressure, 0)} hPa · ${fmt(temp, 0)} °C</span>`;
}

function showState(live) {
  const profile = dialProfiles[live.profile];
  const check = checkDialState(live, profile);
  $('dial-face').innerHTML = faceHtml(live, profile.name);
  $('dial-status').textContent = live.menu ? 'Verbunden. Am Dial ist gerade das Menü offen.' : STATUS.connected.text;
  $('dial-check').classList.toggle('bad', !check.same);
  const app = check.clicks === null ? 'nicht erreicht' : `${fmt(Math.abs(check.clicks))} Klicks`;
  $('dial-check').textContent = check.same ? `Gegenprobe der App: ${app}, passt.` : `Die App rechnet etwas anderes: ${app}. Dem Dial so nicht vertrauen.`;
}

function fieldText({ key, from, to }) {
  const [label, unit, digits] = FIELDS[key];
  const value = (v) => (typeof v === 'string' ? esc(v) : fmt(v, digits));
  // gerundet gleich: dann mehr Stellen zeigen
  const [a, b] = typeof from === 'number' && value(from) === value(to) ? [fmt(from, digits + 2), fmt(to, digits + 2)] : [value(from), value(to)];
  return `${label}: ${a} → ${b}${unit && ` ${unit}`}`;
}

function noteHtml({ profile, stored, usable, fields }) {
  if (!usable) return 'nicht rechenbar';
  if (!stored) return 'nicht am Dial';
  if (!profile) return 'nicht in der App';
  return fields.length ? `<strong>weicht ab, Dial → App</strong><br>${fields.map(fieldText).join('<br>')}` : 'gleich wie in der App';
}

const picked = () => choices.filter((_, i) => $('dial-list').querySelector(`[data-index="${i}"]`).checked);
const profileCount = (n) => `${n} ${n === 1 ? 'Profil' : 'Profile'}`;

function updateButtons() {
  const selection = picked();
  const sending = selection.filter(canSend).length, deleting = selection.filter((choice) => choice.stored).length;
  const tooMany = listAfterSending(choices, selection).length > MAX_PROFILES;
  const nothingLeft = deleting === dialProfiles.length;
  $('dial-send').disabled = sending === 0 || tooMany;
  $('dial-send').textContent = tooMany ? `Am Dial ist nur Platz für ${MAX_PROFILES}` : sending ? `${profileCount(sending)} übertragen` : 'Übertragen';
  $('dial-delete').disabled = deleting === 0 || nothingLeft;
  $('dial-delete').textContent = nothingLeft ? 'Ein Profil muss am Dial bleiben' : deleting ? `${profileCount(deleting)} am Dial löschen` : 'Am Dial löschen';
}

function choiceHtml(choice, i) {
  return `<label class="check"><input type="checkbox" data-index="${i}"${choice.usable ? '' : ' disabled'}>
    <span class="plain-text">${esc(choice.title)}<br><small class="hint">${noteHtml(choice)}</small></span></label>`;
}

function showProfiles(profiles) {
  dialProfiles = profiles;
  choices = profileChoices(state.profiles, dialProfiles);
  const rows = choices.map(choiceHtml);
  const onlyApp = rows.slice(dialProfiles.length);
  $('dial-list').innerHTML = `<h3>Am Dial</h3>${rows.slice(0, dialProfiles.length).join('')}${onlyApp.length ? `<h3>Nur in der App</h3>${onlyApp.join('')}` : ''}`;
  updateButtons();
}

async function store(profiles, done) {
  $('dial-send').disabled = true;
  $('dial-delete').disabled = true;
  try {
    await sendProfiles(profiles);
    toast(done);
  } catch (error) {
    console.warn('Dial:', error);
    toast('Hat nicht geklappt. Prüfe die Liste und versuch es noch einmal.');
    updateButtons();
  }
}

const send = () => store(listAfterSending(choices, picked()), 'Übertragen. Der Dial hat alle Werte richtig gespeichert.');

function remove() {
  const selection = picked().filter((choice) => choice.stored);
  const lost = selection.filter((choice) => !choice.profile).map((choice) => `„${choice.title}“`);
  if (lost.length && !confirm(`${lost.join(', ')} gibt es nicht in der App. Endgültig löschen?`)) return;
  store(listAfterDeleting(choices, selection), 'Am Dial gelöscht. Die Profile in der App sind unverändert.');
}

async function connect() {
  try {
    await connectDial({ onStatus: showStatus, onProfiles: showProfiles, onState: showState });
  } catch (error) {
    console.warn('Dial:', error);
    await disconnectDial();
    showStatus('failed');
  }
  if (!$('dial').open) disconnectDial(); // während des Verbindens geschlossen
}

function open() {
  $('settings').close();
  $('dial-face').innerHTML = '<span>Noch keine Werte</span>';
  $('dial').showModal();
  connect();
}

export function initDial() {
  $('dial-entry').hidden = !dialSupported;
  $('open-dial').addEventListener('click', open);
  $('dial-connect').addEventListener('click', connect);
  $('dial-list').addEventListener('change', updateButtons);
  $('dial-send').addEventListener('click', send);
  $('dial-delete').addEventListener('click', remove);
  $('dial').addEventListener('close', disconnectDial);
}
