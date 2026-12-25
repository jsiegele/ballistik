import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simpleAdvice } from '../views/simple.js';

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
