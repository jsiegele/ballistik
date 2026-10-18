// Vergleicht den Rechenkern mit py_ballisticcalc (test/reference.json, erzeugt durch tools/make_reference.py).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { solve, trueV0, muzzleVelocity, pressureFromAltitude, pointBlank } from '../core/ballistics.js';

const cases = JSON.parse(readFileSync(new URL('./reference.json', import.meta.url)));
const BASE = { clickValue: 0.1, clickUnit: 'mrad' };

for (const ref of cases) {
  test(ref.name, () => {
    const profile = { ...BASE, ...ref.profile };
    const rows = solve(profile, ref.conditions, ref.rows.map((r) => r.distance));
    // py_ballisticcalc versetzt die Visierhöhe senkrecht, die App rechtwinklig zur Visierlinie
    // (so sitzt das Zielfernrohr auf der Waffe). Bei Schusswinkel ergibt das h·(1−cos α)/d.
    // Außerdem bezieht py_ballisticcalc den Seitenwinkel auf die Horizontal-, die App auf die Schrägentfernung.
    const h = profile.sightHeightCm / 100;
    const cosLook = Math.cos(ref.conditions.lookAngleDeg * Math.PI / 180);
    ref.rows.forEach((row, i) => {
      const expected = {
        ...row,
        elevationMrad: row.elevationMrad + h * (1 - cosLook) / row.distance * 1000,
        windageMrad: row.windageMrad * cosLook,
      };
      const got = rows[i];
      const at = `${expected.distance} m`;
      // Toleranz: 0,5 % der Korrektur bzw. 0,03 mrad (≈ 0,1 MOA), was größer ist.
      const tol = (v) => Math.max(0.03, Math.abs(v) * 0.005);
      assert.ok(Math.abs(got.elevationMrad - expected.elevationMrad) <= tol(expected.elevationMrad),
        `Höhe ${at}: ${got.elevationMrad.toFixed(3)} statt ${expected.elevationMrad.toFixed(3)}`);
      assert.ok(Math.abs(got.windageMrad - expected.windageMrad) <= tol(expected.windageMrad),
        `Seite ${at}: ${got.windageMrad.toFixed(3)} statt ${expected.windageMrad.toFixed(3)}`);
      assert.ok(Math.abs(got.velocity - expected.velocity) <= expected.velocity * 0.005,
        `v ${at}: ${got.velocity.toFixed(1)} statt ${expected.velocity.toFixed(1)}`);
    });
  });
}

test('Truing findet die V0 wieder, mit der die Messung entstanden ist', () => {
  const ref = cases[0];
  const profile = { ...BASE, ...ref.profile };
  const [measured] = solve({ ...profile, v0: 770 }, ref.conditions, [600]);
  const v0 = trueV0(profile, ref.conditions, 600, measured.elevationMrad);
  assert.ok(Math.abs(v0 - 770) < 0.5, `V0 ${v0}`);
});

test('Pulvertemperatur-Sensitivität verschiebt V0 linear', () => {
  const profile = { v0: 800, v0TempC: 15, powderSens: 1.2 };
  assert.equal(muzzleVelocity(profile, -5), 776);
});

test('ICAO-Druck auf 1000 m', () => {
  assert.ok(Math.abs(pressureFromAltitude(1000) - 898.75) < 0.1);
});

test('GEE: Scheitel erreicht genau die obere Zonengrenze, Einschuss-Nullstelle stimmt', () => {
  const ref = cases[0];
  const profile = { ...BASE, ...ref.profile };
  const { current, optimal } = pointBlank(profile, ref.conditions, 8);
  assert.ok(Math.abs(current.zeroRange - profile.zeroRangeM) < 1, `Nullstelle ${current.zeroRange}`);
  assert.ok(Math.abs(optimal.apexCm - 4) < 0.05, `Scheitel ${optimal.apexCm}`);
  assert.ok(optimal.zeroRange > current.zeroRange && optimal.farRange > current.farRange);
});

test('Pulvertemperatur getrennt von Lufttemperatur', () => {
  const profile = { ...BASE, ...cases[0].profile, powderSens: 1 };
  const [cold] = solve(profile, { ...cases[0].conditions, powderTempC: -5 }, [300]);
  const [warm] = solve(profile, cases[0].conditions, [300]);
  assert.ok(warm.velocity - cold.velocity > 15, `${warm.velocity} vs ${cold.velocity}`);
});
