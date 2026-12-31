// Bluetooth-Verbindung zum Ballistik-Dial, nur in der Android-App.
import { parseMessage, sameProfiles, toHex, uploadCommands } from './core/dial.js';

// Gleich wie in src/phone.cpp des Dial
const SERVICE = '7b1f0001-5c3e-4d1a-9b52-6d0e8a4c2f10';
const STATE = '7b1f0002-5c3e-4d1a-9b52-6d0e8a4c2f10';
const COMMAND = '7b1f0003-5c3e-4d1a-9b52-6d0e8a4c2f10';
const ANSWER_MS = 8000;

const bluetooth = globalThis.window?.Capacitor?.Plugins?.BluetoothLe;
export const dialSupported = Boolean(bluetooth);
const phoneId = crypto.randomUUID(); // daran erkennt der Dial ein schon bestätigtes Handy wieder

let deviceId = null;
let listeners = [];
let handlers; // { onStatus(name), onProfiles(profiles), onState(state) }
let incoming = [];
let onStored = null; // wartet nach dem Übertragen auf die Rückmeldung

function receive({ value }) {
  const message = parseMessage(value);
  if (message.slot === undefined) {
    handlers.onState(message);
    return;
  }
  const { slot, count, ...profile } = message;
  if (slot === 0) incoming = [];
  incoming.push(profile);
  if (slot !== count - 1) return;
  handlers.onStatus('connected');
  handlers.onProfiles(incoming);
  onStored?.(incoming);
}

function forget() {
  for (const listener of listeners) listener.remove();
  listeners = [];
  deviceId = null;
}

export async function disconnectDial() {
  const id = deviceId;
  forget();
  if (id) await bluetooth.disconnect({ deviceId: id }).catch(() => {}); // war schon weg
}

const send = (text) => bluetooth.write({ deviceId, service: SERVICE, characteristic: COMMAND, value: toHex(text) });

export async function connectDial(newHandlers) {
  handlers = newHandlers;
  handlers.onStatus('searching');
  await bluetooth.initialize({ androidNeverForLocation: true });
  if (!(await bluetooth.isEnabled()).value) {
    handlers.onStatus('off');
    return;
  }
  ({ deviceId } = await bluetooth.requestDevice({ services: [SERVICE] }));
  listeners = await Promise.all([
    bluetooth.addListener(`disconnected|${deviceId}`, () => { forget(); handlers.onStatus('lost'); }),
    bluetooth.addListener(`notification|${deviceId}|${SERVICE}|${STATE}`, receive),
  ]);
  await bluetooth.connect({ deviceId });
  await bluetooth.startNotifications({ deviceId, service: SERVICE, characteristic: STATE });
  handlers.onStatus('asking');
  await send(`hello ${phoneId}`);
}

// Ersetzt alle Profile am Dial. Er schickt danach zurück, was er gespeichert hat; nur wenn das stimmt, hat es geklappt.
export async function sendProfiles(profiles) {
  let timer;
  const stored = new Promise((resolve, reject) => {
    onStored = resolve;
    timer = setTimeout(() => reject(new Error('Dial antwortet nicht')), ANSWER_MS);
  });
  stored.catch(() => {}); // falls schon das Senden scheitert
  try {
    for (const command of uploadCommands(profiles)) await send(command);
    if (!sameProfiles(profiles, await stored)) throw new Error('Dial hat andere Profile gespeichert');
  } finally {
    clearTimeout(timer);
    onStored = null;
  }
}
