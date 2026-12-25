import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basisValues } from '../views/basis.js';
import { solve } from '../core/ballistics.js';
import { newProfile, solverConditions, state, upgradeState } from '../store.js';

test('Einfache Ansicht: kein Wind, Luft vom Einschießen, Entfernung und Winkel bleiben', () => {
  Object.assign(state.conditions, { distance: 700, lookAngleDeg: -12, windSpeed: 6, tempC: 30, pressureMode: 'pressure', pressureValue: 1013, powderTempC: 40, azimuthDeg: 90, latitudeDeg: 47 });
  Object.assign(state.profiles[0], { zeroTempC: 5, zeroPressureHpa: 850 });
  assert.equal(solverConditions().windSpeed, 6);
  state.settings.simple = true;
  const c = solverConditions();
  assert.deepEqual([c.distance, c.lookAngleDeg, c.windSpeed, c.tempC, c.pressureHpa, c.powderTempC, c.azimuthDeg], [700, -12, 0, 5, 850, null, null]);
  const shown = Object.fromEntries(basisValues(state.profiles[0], c));
  assert.deepEqual([shown.Entfernung, shown.Winkel, shown.Wind, shown.Luftdruck, shown.Temperatur], ['700 m', '-12°', 'ohne', '850 hPa', '5 °C']);
  state.settings.simple = false;
  assert.equal(solverConditions().windSpeed, 6);
});

test('Bergauf und bergab wirken fast gleich, steil braucht weniger Höhe', () => {
  const conditions = { tempC: 15, humidity: 50, pressureHpa: 1013, windSpeed: 0, windFromDeg: 90, powderTempC: null };
  const drop = (lookAngleDeg) => solve(newProfile(), { ...conditions, lookAngleDeg }, [300])[0].dropCm;
  assert.ok(Math.abs(drop(30) - drop(-30)) < 0.5);
  assert.ok(drop(30) > drop(0) + 5);
});

test('Angezeigte V0 ist die gerechnete, also mit Pulvertemperatur', () => {
  const profile = { ...newProfile(), v0: 800, v0TempC: 15, powderSens: 1 };
  const shown = Object.fromEntries(basisValues(profile, { distance: 300, lookAngleDeg: 0, tempC: 15, powderTempC: 5, pressureHpa: 1013, windSpeed: 3, windFromDeg: 90 }));
  assert.equal(shown.V0, '790 m/s');
  assert.equal(shown.Wind, '3,0 m/s, 3:00 Uhr');
});

test('Volle Ansicht: Luftdruck vom Einschießen, bis man selbst einen eingibt', () => {
  Object.assign(state.conditions, { pressureMode: 'profile', pressureValue: 1013 });
  state.profiles[0].zeroPressureHpa = 850;
  assert.equal(solverConditions().pressureHpa, 850);
  state.conditions.pressureMode = 'pressure';
  assert.equal(solverConditions().pressureHpa, 1013);
});

test('Stand bis 2.5 wird einmalig auf den Luftdruck des Profils umgestellt', () => {
  const mode = (saved) => upgradeState({ profiles: [{}], ...saved }).conditions.pressureMode;
  assert.equal(mode({ conditions: { pressureMode: 'pressure', pressureValue: 1013 } }), 'profile');
  assert.equal(mode({ conditions: { pressureMode: 'altitude', pressureValue: 800 } }), 'altitude');
  assert.equal(mode({ conditions: { pressureMode: 'pressure', pressureValue: 1013 }, dataVersion: 2 }), 'pressure');
});
