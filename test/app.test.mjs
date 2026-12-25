import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { upgradeState, newProfile, profilesFromFile } from '../store.js';
import { LOADS } from '../loads.js';
import { holdPoint } from '../views/reticle.js';
import { profileFromLoad, exportName } from '../views/profiles.js';
import { profileInfo } from '../views/profile-info.js';
import { rifleChoices, twistNote, stabilityIsKnown } from '../views/rifles.js';
import { RIFLES, CALIBER_TWISTS } from '../rifles.js';

const root = new URL('../', import.meta.url);

test('Offline-Cache enthält alle Programmdateien', () => {
  const worker = readFileSync(new URL('sw.js', root), 'utf8');
  const files = ['', 'core/', 'views/', 'fonts/'].flatMap((dir) => readdirSync(new URL(`./${dir}`, root))
    .filter((name) => /\.(js|css|woff2)$/.test(name) && name !== 'sw.js').map((name) => dir + name));
  for (const file of files) assert.ok(worker.includes(`'${file}'`), `${file} fehlt in sw.js`);
});

test('Über diese App nennt die aktuelle Version, Lizenztexte sind offline dabei', () => {
  const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  assert.ok(readFileSync(new URL('index.html', root), 'utf8').includes(`Version ${version.replace(/\.0$/, '')}.`));
  assert.ok(readFileSync(new URL('sw.js', root), 'utf8').includes("'licenses.txt'"));
});

test('Haftungsausschluss: bestehende Nutzer sehen ihn einmal, bestätigt bleibt bestätigt', () => {
  const profiles = [{ id: 'a', name: 'Alt' }];
  assert.equal(upgradeState({ profiles }).termsAccepted, false);
  assert.equal(upgradeState({ profiles, termsAccepted: true }).termsAccepted, true);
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

test('Drall: Munition aus der Liste bekommt den Richtwert ihres Kalibers', () => {
  for (const load of LOADS) {
    const profile = profileFromLoad(load, {});
    assert.equal(profile.twistMm, CALIBER_TWISTS[load.caliber].twistMm, load.caliber);
    assert.equal(profile.twistSource, 'caliber');
    assert.equal(stabilityIsKnown(profile), false); // Richtwert: keine Stabilitätswarnung
  }
});

test('Weitere Munition für dieselbe Waffe behält Waffe, Drall und Glas', () => {
  const load = LOADS.find((l) => l.caliber === '.308 Win');
  const base = { ...profileFromLoad(load, {}), rifle: 'Test X', twistMm: 254, twistSource: 'rifle', sightHeightCm: 6, clickValue: 0.05 };
  const next = profileFromLoad(load, base);
  assert.notEqual(next.id, base.id);
  assert.deepEqual([next.rifle, next.twistMm, next.twistSource, next.sightHeightCm, next.clickValue], ['Test X', 254, 'rifle', 6, 0.05]);
});

test('Waffenliste: plausible Werte mit Quelle, nur passende Kaliber zur Auswahl', () => {
  for (const rifle of RIFLES) {
    assert.ok(rifle.source.startsWith('https://'), rifle.model);
    for (const [caliber, mm] of Object.entries(rifle.twistMm)) assert.ok(CALIBER_TWISTS[caliber] && mm >= 150 && mm <= 500, `${rifle.model} ${caliber}`);
  }
  assert.ok(rifleChoices('.308 Win', '').every((c) => c.caliber === '.308 Win'));
  assert.ok(rifleChoices('', '').length > rifleChoices('.308 Win', '').length);
});

test('Drall-Hinweis: alter Vorgabewert 279 mm fällt bei .223 auf, bei .308 nicht', () => {
  const profile = { twistMm: 279, twistSource: 'manual' };
  assert.equal(twistNote({ ...profile, caliber: '.223 Rem' }).offerUsual, CALIBER_TWISTS['.223 Rem'].twistMm < 245 ? true : undefined);
  assert.equal(twistNote({ ...profile, caliber: '.308 Win' }).offerUsual, undefined);
});

test('Profil exportieren und wieder laden: Werte bleiben, ID ist neu, Unbekanntes fliegt raus', () => {
  const original = { ...newProfile(), name: 'R8 / .308 „Bock“', v0: 812, bc: 0.231 };
  const [loaded] = profilesFromFile(JSON.stringify({ profiles: [original] }));
  assert.deepEqual({ ...loaded, id: '' }, { ...original, id: '' });
  assert.notEqual(loaded.id, original.id);
  const [broken] = profilesFromFile('{"profiles":[{"name":"X","v0":"<img>","fremd":1}]}');
  assert.equal(broken.v0, newProfile().v0);
  assert.equal('fremd' in broken, false);
  assert.throws(() => profilesFromFile('{}'));
  assert.equal(exportName(original.name), 'ballistik-R8-.308-Bock.json');
});

test('Stabilitätswarnung nur, wenn Länge und Drall wirklich bekannt sind', () => {
  assert.equal(stabilityIsKnown({ lengthEstimated: false, twistSource: 'rifle' }), true);
  assert.equal(stabilityIsKnown({ lengthEstimated: true, twistSource: 'rifle' }), false);
});

test('Profil-Info: Werte lesbar, Geschätztes und Fehlendes gekennzeichnet', () => {
  const info = Object.fromEntries(profileInfo({ ...newProfile(), caliber: '.338 Lapua Mag', weightG: 18.4677, lengthEstimated: true, zeroRangeM: 200, zeroHeightCm: -2, zeroPressureHpa: 850, clickKnown: false }));
  assert.equal(info.Geschossgewicht, '18,5 g (285 Grain)');
  assert.match(info.Geschosslänge, /geschätzt/);
  assert.equal(info['Eingeschossen auf'], '200 m, 2,0 cm tief');
  assert.equal(info['1 Klick'], 'unbekannt');
  assert.equal(info.Waffe, 'nicht eingetragen');
});
