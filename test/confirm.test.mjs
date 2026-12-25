import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ballisticKey, confirmedDistance } from '../core/confirm.js';
import { compareHit, statusText } from '../views/check.js';
import { newProfile, profilesFromFile, state, markSaved, unsavedProfiles } from '../store.js';

test('Bestätigung verfällt bei ballistischen Änderungen, nicht beim Umbenennen', () => {
  const profile = newProfile();
  assert.equal(confirmedDistance(profile), null);
  profile.checked = { key: ballisticKey(profile), distance: 200, time: 1 };
  assert.equal(confirmedDistance({ ...profile, name: 'Neu', reticleStyle: 'dots' }), 200);
  for (const change of [{ v0: 800 }, { zeroHeightCm: 4 }, { bc: 0.2 }, { sightHeightCm: 5 }]) assert.equal(confirmedDistance({ ...profile, ...change }), null);
  assert.equal(statusText(profile, 200), null);
  assert.match(statusText(profile, 250), /nur bis 200 m/);
});

test('Vergleich am Stand: zu nah, passend, zu große Abweichung', () => {
  const profile = newProfile(); // Einschuss 100 m
  assert.equal(compareHit(profile, 100, 0, 0).ok, false);
  assert.equal(compareHit(profile, 200, -12, -14.3).ok, true);
  assert.equal(compareHit(profile, 200, -20, -14.3).ok, false);
  assert.equal(compareHit(profile, 200, 0, null).ok, false);
});

test('Bestätigung übersteht Export und Laden, unbrauchbare fliegt raus', () => {
  const profile = newProfile();
  profile.checked = { key: ballisticKey(profile), distance: 200, time: 5 };
  assert.equal(confirmedDistance(profilesFromFile(JSON.stringify({ profiles: [profile] }))[0]), 200);
  assert.equal(profilesFromFile(JSON.stringify({ profiles: [{ ...profile, checked: { key: 'x', distance: '<b>' } }] }))[0].checked, null);
});

test('Sicherungsstand: neu und geändert gilt als ungesichert, das Beispiel nie', () => {
  const profile = newProfile();
  state.profiles = [{ ...newProfile(), isExample: true }, profile];
  assert.deepEqual(unsavedProfiles(), [profile]);
  markSaved([profile]);
  assert.deepEqual(unsavedProfiles(), []);
  profile.v0 = 801;
  assert.deepEqual(unsavedProfiles(), [profile]);
});
