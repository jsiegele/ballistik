import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simpleAdvice, clickAdvice, assumptionText } from '../views/simple.js';
import { solve } from '../core/ballistics.js';
import { newProfile } from '../store.js';

const row = { distance: 180, reached: true, dropCm: 0, sideCm: 0, energyJ: 2000 };
const profile = { minEnergyJ: 0 };
const lines = (changes, p = profile, max = 200) => simpleAdvice({ ...row, ...changes }, p, max).lines.map((line) => line.replace('\u00a0', ' '));

test('Man hält entgegen der Abweichung', () => {
  assert.deepEqual(lines({ dropCm: -14.2 }), ['14 cm höher halten']);
  assert.deepEqual(lines({ dropCm: 6 }), ['6 cm tiefer halten']);
  assert.deepEqual(lines({ dropCm: -14, sideCm: 9 }), ['14 cm höher halten', '9 cm nach links']);
  assert.deepEqual(lines({ sideCm: -9 }), ['9 cm nach rechts']);
});

test('Bis 4 cm Abweichung heißt es Fleck halten', () => {
  assert.deepEqual(lines({ dropCm: 4, sideCm: -4 }), ['Fleck halten']);
  assert.deepEqual(lines({ dropCm: -5 }), ['5 cm höher halten']);
});

test('Zu weit: eigene Grenze, zu wenig Energie, nicht erreicht. Dann kein Haltepunkt', () => {
  assert.deepEqual(lines({ distance: 201, dropCm: -20 }), ['Zu weit']);
  assert.deepEqual(lines({ dropCm: -20 }, { minEnergyJ: 2001 }), ['Zu weit']);
  assert.deepEqual(simpleAdvice({ distance: 150, reached: false }, profile, 200).lines, ['Zu weit']);
});

test('Bergauf und bergab geben denselben Rat, steil wird weniger drübergehalten', () => {
  const conditions = { tempC: 15, humidity: 50, pressureHpa: 1013, windSpeed: 0, windFromDeg: 90, powderTempC: null };
  const hold = (lookAngleDeg) => simpleAdvice(solve(newProfile(), { ...conditions, lookAngleDeg }, [200])[0], newProfile(), 200).lines[0].replace('\u00a0', ' ');
  assert.equal(hold(0), '14 cm höher halten');
  const drop = (lookAngleDeg) => solve(newProfile(), { ...conditions, lookAngleDeg }, [200])[0].dropCm;
  assert.ok(Math.abs(drop(30) - drop(-30)) < 0.2);
  assert.equal(hold(45), 'Fleck halten');
});

test('Annahmen stehen bei der Antwort', () => {
  assert.equal(assumptionText({ lookAngleDeg: -27, windSpeed: 4, windFromDeg: 270 }), 'Gerechnet mit 27° Neigung und Wind von links.');
  assert.equal(assumptionText({ lookAngleDeg: 0, windSpeed: 0, windFromDeg: 90 }), 'Gerechnet für ebenen Schuss ohne Wind.');
});

test('Klicks: Richtung wie am Turm, bei null nichts zu drehen', () => {
  const plain = (r) => clickAdvice(r).lines.map((line) => line.replace('\u00a0', ' '));
  assert.deepEqual(plain({ elevationClicks: 7.1, windageClicks: -4.6 }), ['7 Klicks hoch', '5 Klicks links']);
  assert.deepEqual(plain({ elevationClicks: -1.2, windageClicks: 0.3 }), ['1 Klick tief']);
  assert.deepEqual(plain({ elevationClicks: 0.4, windageClicks: -0.4 }), ['Fleck halten']);
});
