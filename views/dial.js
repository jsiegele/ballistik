// Fenster für den Ballistik-Dial: Liveansicht und Profile übertragen. Sonst bleiben App und Dial unabhängig.
import { MAX_PROFILES, checkDialState, profileChoices, withUniqueNames } from '../core/dial.js';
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

function selected() {
  return choices.filter((_, i) => $('dial-list').querySelector(`[data-index="${i}"]`).checked).map((choice) => choice.profile);
}

function updateSendButton() {
  const count = selected().length;
  $('dial-send').disabled = count === 0 || count > MAX_PROFILES;
  $('dial-send').textContent = count > MAX_PROFILES ? `Höchstens ${MAX_PROFILES} Profile` : count === 0 ? 'Mindestens ein Profil auswählen' : `${count} ${count === 1 ? 'Profil' : 'Profile'} übertragen`;
}

function showProfiles(profiles) {
  dialProfiles = profiles;
  choices = profileChoices(state.profiles, dialProfiles);
  $('dial-list').innerHTML = choices.map(({ title, note, usable, checked }, i) => `<label class="check"><input type="checkbox" data-index="${i}"${checked ? ' checked' : ''}${usable ? '' : ' disabled'}>
    <span class="plain-text">${esc(title)}<br><small class="hint">${esc(note)}</small></span></label>`).join('');
  updateSendButton();
}

async function send() {
  const profiles = withUniqueNames(selected());
  $('dial-send').disabled = true;
  $('dial-send').textContent = 'Übertrage …';
  try {
    await sendProfiles(profiles);
    toast('Übertragen. Der Dial hat alle Werte richtig gespeichert.');
  } catch (error) {
    console.warn('Dial:', error);
    toast('Nicht übertragen. Prüfe die Liste und versuch es noch einmal.');
    updateSendButton();
  }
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
  $('dial-list').addEventListener('change', updateSendButton);
  $('dial-send').addEventListener('click', send);
  $('dial').addEventListener('close', disconnectDial);
}
