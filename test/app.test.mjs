import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { upgradeState } from '../store.js';
import { LOADS } from '../loads.js';
import { holdPoint } from '../views/reticle.js';

const root = new URL('../', import.meta.url);

test('Offline-Cache enthält alle Programmdateien', () => {
  const worker = readFileSync(new URL('sw.js', root), 'utf8');
  const files = ['', 'core/', 'views/', 'fonts/'].flatMap((dir) => readdirSync(new URL(`./${dir}`, root))
    .filter((name) => /\.(js|css|woff2)$/.test(name) && name !== 'sw.js').map((name) => dir + name));
  for (const file of files) assert.ok(worker.includes(`'${file}'`), `${file} fehlt in sw.js`);
});

test('Stand aus Version 1: Windrichtung als Uhrzeit wird übernommen', () => {
  const old = { profiles: [{ id: 'a', name: 'Alt', v0: 800 }], activeId: 'a', conditions: { windDir: 12, windDirUnit: 'clock' }, truing: { measured: '' } };
  const state = upgradeState(old);
  assert.equal(state.conditions.windFromDeg, 0);
  assert.equal(state.profiles[0].zeroHeightCm, 0);
  assert.equal(state.profiles[0].v0, 800);
  assert.equal(state.truing.measured, null);
});

test('Munitionsliste: plausible Werte mit Quelle', () => {
  for (const load of LOADS) {
    assert.ok(load.bc > 0.05 && load.bc < 1 && load.v0 > 250 && load.v0 < 1300 && load.weightG > 1, load.name);
    assert.ok(load.source.startsWith('https://'), load.name);
  }
});

test('Haltepunkt: 2. Bildebene bei halber Vergrößerung, Vorhalt nach rechts legt das Ziel links', () => {
  const row = { distance: 200, elevationMrad: 2, windageMrad: 0, timeS: 0.3 };
  const profile = { reticleUnit: 'mrad', focalPlane: 'SFP', reticleMag: 10 };
  const hold = holdPoint(row, profile, { mag: 5, dialed: false, targetSpeed: 2, targetDirection: 'right' });
  assert.equal(hold.y, 1);
  assert.ok(Math.abs(hold.x + 1.5) < 1e-9);
});
