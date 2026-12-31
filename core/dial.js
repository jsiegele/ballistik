// Sprache des Ballistik-Dial: Meldungen lesen, Profile für ihn umschreiben und seine Klicks nachrechnen.
// Gegenstück im Projekt des Dial: src/live_state.h und src/upload.h
import { solve, zeroAngle } from './ballistics.js';

export const MAX_PROFILES = 8;
const SAME_CLICKS = 0.1; // der Dial rechnet mit einfacher Genauigkeit
const NAME_CHARS = 20; // mehr passt nicht auf das runde Display
const NAME_BYTES = 31;
const NOT_ON_DISPLAY = /[^ -~äöüÄÖÜß°–]|["\\]/g; // fehlt in der Schrift des Dial oder stört die Übertragung

// Feld -> größte Abweichung, die nur vom Runden kommt
const ROUNDING = { bc: 0.0001, v0: 0.02, v0Temp: 0.1, sens: 0.001, sight: 0.01, zero: 0.1, zeroHigh: 0.01, zeroTemp: 0.1, zeroHpa: 0.1, click: 0.0001 };

export function toHex(text) {
  return [...new TextEncoder().encode(text)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function parseMessage(hex) {
  const bytes = hex.match(/[0-9a-f]{2}/gi).map((pair) => parseInt(pair, 16));
  return JSON.parse(new TextDecoder().decode(new Uint8Array(bytes)));
}

const byteLength = (text) => new TextEncoder().encode(text).length;

function dialName(name, suffix = '') {
  let short = name.replace(NOT_ON_DISPLAY, '').replace(/\s+/g, ' ').trim() || 'Profil';
  short = short.slice(0, NAME_CHARS - suffix.length);
  while (byteLength(short + suffix) > NAME_BYTES) short = short.slice(0, -1);
  return short.trim() + suffix;
}

export function toDialProfile(p) {
  return {
    name: dialName(p.name), model: p.dragModel, bc: p.bc, v0: p.v0,
    v0Temp: p.powderSens ? p.v0TempC : 15, sens: p.powderSens, // ohne Pulverfaktor ist die Temperatur der V0 egal
    sight: p.sightHeightCm, zero: p.zeroRangeM, zeroHigh: p.zeroHeightCm, zeroTemp: p.zeroTempC, zeroHpa: p.zeroPressureHpa,
    unit: p.clickUnit, click: p.clickValue,
  };
}

function fromDialProfile(d) {
  return {
    weightG: 10, diameterMm: 7.82, lengthMm: 31, twistMm: 279, twistRight: true, // wirken nur auf die Seite
    dragModel: d.model, bc: d.bc, v0: d.v0, v0TempC: d.v0Temp, powderSens: d.sens,
    sightHeightCm: d.sight, zeroRangeM: d.zero, zeroHeightCm: d.zeroHigh, zeroTempC: d.zeroTemp, zeroPressureHpa: d.zeroHpa,
    clickUnit: d.unit, clickValue: d.click,
  };
}

export function sameBallistics(a, b) {
  return a.model === b.model && a.unit === b.unit && Object.entries(ROUNDING).every(([key, limit]) => Math.abs(a[key] - b[key]) <= limit);
}

export const sameProfiles = (sent, stored) => sent.length === stored.length
  && sent.every((profile, i) => profile.name === stored[i].name && sameBallistics(profile, stored[i]));

function canCalculate(dialProfile) {
  try {
    zeroAngle(fromDialProfile(dialProfile));
    return true;
  } catch {
    return false;
  }
}

// Namen der Felder, deren Werte sich unterscheiden
function changedFields(a, b) {
  const numbers = Object.keys(ROUNDING).filter((key) => Math.abs(a[key] - b[key]) > ROUNDING[key]);
  return [...['name', 'model', 'unit'].filter((key) => a[key] !== b[key]), ...numbers];
}

// Stellt App und Dial gegenüber: erst was am Dial liegt, in seiner Reihenfolge, dann was es nur in der App gibt.
// stored: Stand am Dial, profile: Stand der App, fields: worin sie sich unterscheiden.
export function profileChoices(appProfiles, dialProfiles) {
  const own = appProfiles.filter((p) => !p.isExample).map((p) => ({ title: p.name, profile: toDialProfile(p), stored: null }));
  for (const choice of own) choice.usable = canCalculate(choice.profile);
  const open = [...dialProfiles];
  const match = (same) => {
    for (const choice of own) {
      if (!choice.usable || choice.stored) continue;
      const i = open.findIndex((d) => same(d, choice.profile));
      if (i >= 0) [choice.stored] = open.splice(i, 1);
    }
  };
  match((d, p) => d.name === p.name && sameBallistics(d, p));
  match(sameBallistics);
  match((d, p) => d.name === p.name);
  const onDial = dialProfiles.map((d) => own.find((choice) => choice.stored === d) ?? { title: d.name, profile: null, stored: d, usable: true });
  const names = withUniqueNames(onDial.map(({ profile, stored }) => profile ?? stored));
  onDial.forEach((choice, i) => {
    if (choice.profile) choice.profile = names[i];
    choice.fields = choice.profile ? changedFields(choice.stored, choice.profile).map((key) => ({ key, from: choice.stored[key], to: choice.profile[key] })) : [];
  });
  return [...onDial, ...own.filter((choice) => !choice.stored).map((choice) => ({ ...choice, fields: [] }))];
}

export const canSend = ({ stored, usable, fields }) => usable && (!stored || fields.length > 0);

// Neue Liste für den Dial. Was nicht ausgewählt ist, bleibt dort, wie es ist.
export function listAfterSending(choices, picked) {
  const send = (choice) => picked.includes(choice) && canSend(choice);
  return withUniqueNames(choices.filter((choice) => choice.stored || send(choice)).map((choice) => (send(choice) ? choice.profile : choice.stored)));
}

export const listAfterDeleting = (choices, picked) => choices.filter((choice) => choice.stored && !picked.includes(choice)).map((choice) => choice.stored);

// Der Dial merkt sich die Auswahl nach Namen, deshalb darf keiner doppelt sein.
export function withUniqueNames(profiles) {
  const used = new Set();
  return profiles.map((profile) => {
    let { name } = profile;
    for (let n = 2; used.has(name); n++) name = dialName(profile.name, ` ${n}`);
    used.add(name);
    return { ...profile, name };
  });
}

export function uploadCommands(profiles) {
  const number = (value) => Number(value.toPrecision(7));
  const puts = profiles.map((p, slot) => ['put', slot, p.model,
    ...[p.bc, p.v0, p.v0Temp, p.sens, p.sight, p.zero, p.zeroHigh, p.zeroTemp, p.zeroHpa].map(number), p.unit, number(p.click), p.name].join(' '));
  return [...puts, `commit ${profiles.length}`];
}

// Klicks laut App für dieselben Eingaben. Der Dial kennt keinen Wind.
export function checkDialState({ distance, angle, pressure, temp, reached, clicks }, dialProfile) {
  const conditions = { lookAngleDeg: angle, pressureHpa: pressure, tempC: temp, humidity: 50, windSpeed: 0, windFromDeg: 90 };
  const [row] = solve(fromDialProfile(dialProfile), conditions, [distance]);
  if (!row.reached) return { clicks: null, same: !reached };
  return { clicks: row.elevationClicks, same: reached && Math.abs(row.elevationClicks - clicks) < SAME_CLICKS };
}
