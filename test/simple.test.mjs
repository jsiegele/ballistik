import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assumptionText } from '../views/simple.js';
import { solve } from '../core/ballistics.js';
import { newProfile, solverConditions, state } from '../store.js';

test('Einfache Ansicht: kein Wind, Luft vom Einschießen, Entfernung und Winkel bleiben', () => {
  Object.assign(state.conditions, { distance: 700, lookAngleDeg: -12, windSpeed: 6, tempC: 30, pressureValue: 1013, powderTempC: 40, azimuthDeg: 90, latitudeDeg: 47 });
  Object.assign(state.profiles[0], { zeroTempC: 5, zeroPressureHpa: 850 });
  assert.equal(solverConditions().windSpeed, 6);
  state.settings.simple = true;
  const c = solverConditions();
  assert.deepEqual([c.distance, c.lookAngleDeg, c.windSpeed, c.tempC, c.pressureHpa, c.powderTempC, c.azimuthDeg], [700, -12, 0, 5, 850, null, null]);
  assert.equal(assumptionText(c), 'Ohne Wind. Luft wie beim Einschießen: 5 °C, 850 hPa.');
  state.settings.simple = false;
  assert.equal(solverConditions().windSpeed, 6);
});

test('Bergauf und bergab wirken fast gleich, steil braucht weniger Höhe', () => {
  const conditions = { tempC: 15, humidity: 50, pressureHpa: 1013, windSpeed: 0, windFromDeg: 90, powderTempC: null };
  const drop = (lookAngleDeg) => solve(newProfile(), { ...conditions, lookAngleDeg }, [300])[0].dropCm;
  assert.ok(Math.abs(drop(30) - drop(-30)) < 0.5);
  assert.ok(drop(30) > drop(0) + 5);
});
