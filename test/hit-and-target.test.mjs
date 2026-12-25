import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { probabilityInCircle, hitProbabilities } from '../core/hit-probability.js';
import { groupStats, sightCorrection } from '../core/target.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} statt ${b}`);

test('Kreistreffer bei gleicher Streuung entspricht der Rayleigh-Verteilung', () => {
  near(probabilityInCircle(1, 1, 2), 1 - Math.exp(-2), 0.002);
  near(probabilityInCircle(2, 2, 2), 1 - Math.exp(-0.5), 0.002);
});

test('Trefferwahrscheinlichkeit sinkt mit Entfernung und Windunsicherheit', () => {
  const [ref] = JSON.parse(readFileSync(new URL('./reference.json', import.meta.url)));
  const profile = { clickValue: 0.1, clickUnit: 'mrad', ...ref.profile };
  const errors = { rangeM: 10, windMs: 2, v0Sd: 4, groupCm: 3 };
  const p = hitProbabilities(profile, ref.conditions, [100, 300, 600], 15, errors);
  assert.ok(p[0] > 0.99 && p[0] > p[1] && p[1] > p[2], `${p}`);
  const [calm] = hitProbabilities(profile, ref.conditions, [300], 15, { ...errors, windMs: 0 });
  assert.ok(calm > p[1]);
});

test('Trefferbild: Mittelpunkt, Streukreis und Korrektur', () => {
  const stats = groupStats([{ x: 1, y: -3 }, { x: 3, y: -3 }, { x: 2, y: -6 }]);
  near(stats.center.x, 2, 1e-9);
  near(stats.center.y, -4, 1e-9);
  near(stats.spreadCm, Math.hypot(1, 3), 1e-9);
  const fix = sightCorrection(stats.center, { x: 0, y: 4 }, 100);
  near(fix.elevationMrad, 0.8, 1e-9);
  near(fix.windageMrad, -0.2, 1e-9);
});
