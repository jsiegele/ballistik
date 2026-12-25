import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solve } from '../core/ballistics.js';
import { GRAINS_PER_GRAM, weightMismatch } from '../core/bullet.js';
import { LOADS } from '../loads.js';
import { upgradeState } from '../store.js';
import { weightProblem } from '../views/weight.js';

// Abgelesen von Strelok Pro (Dezember 2026). Die Seite ist nicht dabei,
// weil Strelok dort ohne Drallabweichung rechnete.
const base = { sightHeightCm: 5, zeroRangeM: 200, zeroHeightCm: 0, zeroTempC: 15, zeroPressureHpa: 850,
  twistMm: 305, twistRight: true, diameterMm: 7.82, lengthMm: 36, dragModel: 'G1', v0TempC: 15, powderSens: 0 };
const win = { ...base, weightG: 178 / GRAINS_PER_GRAM, bc: 0.535, v0: 960, clickUnit: 'mrad', clickValue: 0.05 };
const lapua = { ...base, weightG: 285 / GRAINS_PER_GRAM, bc: 0.775, v0: 860, clickUnit: 'moa', clickValue: 0.25 };
const rum = { ...base, weightG: 208 / GRAINS_PER_GRAM, bc: 0.67, v0: 970, clickUnit: 'moa', clickValue: 0.25 };
const CASES = [
  ['.300 Win 437 m, -3°', win, 437, -3, 64, 29],
  ['.300 Win 500 m, 16°', win, 500, 16, 91, 36],
  ['.338 Lapua 500 m, 16°', lapua, 500, 16, 106, 29],
  ['.300 RUM 500 m, 16°', rum, 500, 16, 83, 23],
];

for (const [name, profile, distance, lookAngleDeg, cm, clicks] of CASES) {
  test(`Höhe wie Strelok Pro: ${name}`, () => {
    const [row] = solve(profile, { tempC: 15, pressureHpa: 850, humidity: 78, windSpeed: 0, windFromDeg: 95, lookAngleDeg }, [distance]);
    assert.ok(Math.abs(-row.dropCm - cm) < 1, `${row.dropCm}`);
    assert.equal(Math.round(row.elevationClicks), clicks);
  });
}

test('Verwechselte Gewichtseinheit wird erkannt, echte Geschosse nicht', () => {
  for (const load of LOADS) assert.equal(weightMismatch(load.weightG, load.diameterMm), null, load.name);
  for (const [grains, mm] of [[17, 4.37], [40, 5.66], [55, 5.69], [90, 5.69], [156, 6.71], [178, 7.82], [230, 7.82], [300, 8.59], [750, 12.95]]) {
    assert.equal(weightMismatch(grains / GRAINS_PER_GRAM, mm), null, `${grains} gr`);
    assert.equal(weightMismatch(grains, mm), 'heavy', `${grains} g`);
    assert.equal(weightMismatch(grains / GRAINS_PER_GRAM ** 2, mm), 'light', `${grains} gr als Gramm`);
  }
  assert.equal(weightMismatch(178, NaN), 'heavy');
  assert.match(weightProblem(178, 7.82, 'g'), /^178 g .*Meinst du Grain/);
  assert.match(weightProblem(11.5 / GRAINS_PER_GRAM, 7.82, 'gr'), /^11,5 Grain .*Meinst du Gramm/);
});

test('Wer bisher Grain, Zoll und fps gewählt hatte, behält Grain', () => {
  assert.equal(upgradeState({ profiles: [{}], settings: { loadUnits: 'imperial' } }).settings.weightUnit, 'gr');
  assert.equal(upgradeState({ profiles: [{}], settings: { loadUnits: 'imperial', weightUnit: 'g' } }).settings.weightUnit, 'g');
  assert.equal(upgradeState({ profiles: [{}] }).settings.weightUnit, 'g');
});
