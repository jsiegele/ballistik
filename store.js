// App-Zustand, Speicherung im Browser und Benachrichtigung bei Änderungen.
import { pressureFromAltitude } from './core/ballistics.js';

const STORAGE_KEY = 'ballistik-v1';

export function newProfile() {
  return {
    id: crypto.randomUUID(),
    isExample: false,
    name: 'Neues Profil', caliber: '',
    sightHeightCm: 4.5, zeroRangeM: 100, zeroHeightCm: 0, twistMm: 279, twistRight: true,
    rifle: '', twistSource: 'manual', // 'rifle' = Waffenliste, 'caliber' = Richtwert des Kalibers
    weightG: 10.9, diameterMm: 7.82, lengthMm: 31.2, lengthEstimated: false, bc: 0.223, dragModel: 'G7',
    v0: 790, v0TempC: 15, powderSens: 0, v0Sd: 4,
    zeroTempC: 15, zeroPressureHpa: 1013,
    clickUnit: 'mrad', clickValue: 0.1, clickKnown: true, clicksPerRev: 0, reticleUnit: 'mrad',
    reticleStyle: 'hash', focalPlane: 'FFP', reticleMag: 10,
    groupCm: 3, minEnergyJ: 0,
    checked: null, // am Stand bestätigt: { key, distance, time }, siehe core/confirm.js
  };
}

function defaultState() {
  const profile = { ...newProfile(), name: 'Beispiel .308', caliber: '.308 Win', isExample: true };
  return {
    dataVersion: 2,
    profiles: [profile], activeId: profile.id,
    conditions: {
      distance: 200, windSpeed: 0, windFromDeg: 90, lookAngleDeg: 0,
      tempC: 15, humidity: 50, pressureMode: 'profile', pressureValue: 1013, // 'profile' = wie beim Einschießen, sonst gilt pressureValue
      powderTempC: null, // null = wie Lufttemperatur
      azimuthDeg: null, latitudeDeg: null,
    },
    weather: null,
    table: { to: 500, step: 50, zoneCm: 10, metric: 'height' },
    errors: { rangeM: 5, windMs: 1.5 },
    truing: { distance: 300, measured: null, key: 'v0' },
    reticle: { mag: 10, dialed: false, targetSpeed: 0, targetDirection: 'right', rangingCm: 75, rangingMarks: null },
    sens: { v1: null, t1: null, v2: null, t2: null },
    target: { distance: 100, sizeCm: 20, dialed: false, hits: [] },
    log: [],
    saved: {}, // Profil-ID -> Stand bei der letzten Sicherung
    remindedOn: '',
    termsAccepted: false, // Haftungsausschluss bestätigt
    settings: { theme: 'auto', windUnit: 'ms', loadUnits: 'metric', weightUnit: 'g', keepAwake: true, simple: false },
  };
}

// Gespeicherte Stände (auch aus Version 1 und Sicherungen) um neu hinzugekommene Felder ergänzen.
export function upgradeState(saved) {
  const fresh = defaultState();
  const { id, name, ...profileDefaults } = newProfile();
  const merged = { ...fresh, ...saved };
  for (const key of ['conditions', 'table', 'errors', 'truing', 'reticle', 'sens', 'target', 'settings']) {
    merged[key] = { ...fresh[key], ...saved[key] };
  }
  // Bis 2.4 schaltete „Grain, Zoll, fps“ auch das Gewicht um.
  if (!saved.settings?.weightUnit && merged.settings.loadUnits === 'imperial') merged.settings.weightUnit = 'gr';
  merged.profiles = saved.profiles.map((p) => ({ ...profileDefaults, ...p }));
  // Version 1 speicherte die Windrichtung wahlweise als Uhrzeit.
  const { windDir, windDirUnit, ...conditions } = merged.conditions;
  if (windDir !== undefined) conditions.windFromDeg = (windDirUnit === 'clock' ? windDir * 30 : windDir) % 360;
  merged.conditions = conditions;
  // Bis 2.5 war 1013 hPa voreingestellt, auch wenn das Profil anderswo eingeschossen wurde.
  if (!saved.dataVersion && conditions.pressureMode === 'pressure') conditions.pressureMode = 'profile';
  // Version 1 speicherte ein leeres Messfeld als ''.
  if (merged.truing.measured === '') merged.truing.measured = null;
  for (const key of Object.keys(merged.sens)) if (merged.sens[key] === '') merged.sens[key] = null;
  return merged;
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.profiles?.length) return upgradeState(saved);
  } catch { /* leerer oder gesperrter Speicher: mit Standardwerten starten */ }
  return defaultState();
}

export const state = globalThis.localStorage ? loadState() : defaultState();

const listeners = [];
export function onChange(listener) { listeners.push(listener); }

export function changed() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* nicht speicherbar, App läuft weiter */ }
  for (const listener of listeners) listener();
}

export function replaceState(saved) {
  Object.assign(state, upgradeState(saved));
  changed();
}

export function activeProfile() {
  return state.profiles.find((p) => p.id === state.activeId) || state.profiles[0];
}

export function addProfile(profile) {
  state.profiles.push(profile);
  state.activeId = profile.id;
  changed();
}

// Profile aus einer Datei (einzelnes Profil oder Gesamtsicherung). Die Datei kann von jemand anderem stammen:
// nur bekannte Felder mit richtigem Typ übernehmen, die ID immer neu vergeben.
export function profilesFromFile(text) {
  const { profiles } = JSON.parse(text);
  if (!Array.isArray(profiles) || profiles.length === 0) throw new Error('keine Profile');
  return profiles.map((raw) => {
    const profile = newProfile();
    for (const key of Object.keys(profile)) {
      if (key !== 'id' && key !== 'checked' && typeof raw[key] === typeof profile[key]) profile[key] = raw[key];
    }
    const { checked } = raw;
    if (typeof checked?.key === 'string' && Number.isFinite(checked.distance)) profile.checked = { key: checked.key, distance: checked.distance, time: Number(checked.time) || 0 };
    return profile;
  });
}

// Merkt sich, welcher Stand der Profile in einer Datei liegt, damit die App an fehlende Sicherungen erinnern kann.
export function markSaved(profiles) {
  for (const profile of profiles) state.saved[profile.id] = JSON.stringify(profile);
  changed();
}

// In der einfachen Ansicht sind Wind und Luft ausgeblendet. Statt unbemerkt alter Werte gilt die Luft vom Einschießen.
function simpleConditions() {
  const { distance, lookAngleDeg } = state.conditions;
  const { zeroTempC, zeroPressureHpa } = activeProfile();
  return { distance, lookAngleDeg, tempC: zeroTempC, pressureHpa: zeroPressureHpa, humidity: 50, windSpeed: 0, windFromDeg: 90, powderTempC: null, azimuthDeg: null, latitudeDeg: null };
}

export function unsavedProfiles() {
  return state.profiles.filter((p) => !p.isExample && state.saved[p.id] !== JSON.stringify(p));
}

export function solverConditions() {
  if (state.settings.simple) return simpleConditions();
  const { pressureMode, pressureValue, ...rest } = state.conditions;
  const pressureHpa = { profile: activeProfile().zeroPressureHpa, pressure: pressureValue, altitude: pressureFromAltitude(pressureValue) }[pressureMode];
  return { ...rest, pressureHpa };
}
