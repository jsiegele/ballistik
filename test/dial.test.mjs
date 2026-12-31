import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canSend, checkDialState, listAfterDeleting, listAfterSending, parseMessage, profileChoices, sameBallistics, sameProfiles, toDialProfile, toHex, uploadCommands, withUniqueNames } from '../core/dial.js';
import { newProfile } from '../store.js';

// Ausgaben von test/phone_test.cpp im Projekt des Dial
const STATE = '{"menu":false,"profile":0,"distance":437,"angle":-3,"pressure":850,"temp":15,"reached":true,"clicks":29.47,"dropCm":-64.4,"mach":2.19}';
const PROFILE = '{"slot":0,"count":3,"name":".300 Win Mag","model":"G1","bc":0.5350,"v0":960.00,"v0Temp":15.0,"sens":0.000,"sight":5.00,"zero":200.0,"zeroHigh":0.00,"zeroTemp":15.0,"zeroHpa":850.0,"unit":"mrad","click":0.0500}';
const magnum = { ...newProfile(), name: 'Bergbüchse', bc: 0.535, dragModel: 'G1', v0: 960, v0TempC: 20, sightHeightCm: 5, zeroRangeM: 200, zeroPressureHpa: 850, clickValue: 0.05 };

test('Dial: Livedaten lesen und nachrechnen, Abweichungen fallen auf', () => {
  const state = parseMessage(toHex(STATE)), profile = parseMessage(toHex(PROFILE));
  const { clicks, same } = checkDialState(state, profile);
  assert.ok(same && Math.abs(clicks - 29.47) < 0.05, `App: ${clicks}`);
  assert.equal(checkDialState({ ...state, clicks: 30.47 }, profile).same, false);
  assert.equal(checkDialState({ ...state, pressure: 1013 }, profile).same, false);
  assert.equal(checkDialState({ ...state, reached: false }, profile).same, false);
});

test('Dial: Profile werden so geschickt, wie er sie liest', () => {
  const profile = { ...newProfile(), name: '.308 Win Öffi 1', bc: 0.223, v0: 790, v0TempC: 15, powderSens: 0.6, sightHeightCm: 4.5, zeroRangeM: 100, zeroHeightCm: 4, zeroTempC: 10, zeroPressureHpa: 950, clickUnit: 'moa', clickValue: 0.25 };
  // dieselbe Zeile wie PUT in test/phone_test.cpp
  assert.deepEqual(uploadCommands([toDialProfile(profile)]), ['put 0 G7 0.223 790 15 0.6 4.5 100 4 10 950 moa 0.25 .308 Win Öffi 1', 'commit 1']);
});

test('Dial: Namen passen aufs Display und sind eindeutig', () => {
  const name = (text) => toDialProfile({ ...magnum, name: text }).name;
  assert.equal(name('  "Bock"  \\ 🦌 Zeiss '), 'Bock Zeiss');
  assert.equal(name('🦌'), 'Profil');
  assert.equal(name('Ein sehr langer Name für ein Profil').length, 20);
  assert.ok(new TextEncoder().encode(name('ÄÖÜÄÖÜÄÖÜÄÖÜÄÖÜÄÖÜÄÖÜ')).length <= 31);
  const long = 'Repetierer mit langem Namen';
  const names = withUniqueNames([long, long, long].map((text) => toDialProfile({ ...magnum, name: text }))).map((p) => p.name);
  assert.equal(new Set(names).size, 3);
  assert.ok(names.every((text) => text.length <= 20), names.join());
});

test('Dial: Gegenüberstellung zeigt nur, was sich am Dial ändert', () => {
  const stored = parseMessage(toHex(PROFILE)), onlyDial = { ...stored, name: '.338 Lapua', v0: 860 };
  const broken = { ...magnum, name: '.338 Lapua', v0: 150, zeroRangeM: 600, bc: 0.03 };
  const app = [{ ...newProfile(), isExample: true }, { ...magnum, name: 'Neu', v0: 800 }, magnum, { ...magnum, name: '.300 RUM', v0: 975 }, broken];
  const list = profileChoices(app, [onlyDial, { ...stored, name: '.300 RUM', v0: 970 }, stored]);
  assert.deepEqual(list.map(({ title, profile, usable, stored: s }) => [title, profile !== null, usable, s !== null]), [
    ['.338 Lapua', false, true, true], ['.300 RUM', true, true, true], ['Bergbüchse', true, true, true], ['Neu', true, true, false], ['.338 Lapua', true, false, false],
  ]);

  assert.deepEqual(list.map(({ fields }) => fields), [[], [{ key: 'v0', from: 970, to: 975 }], [{ key: 'name', from: '.300 Win Mag', to: 'Bergbüchse' }], [], []]);
  assert.deepEqual(list.map(canSend), [false, true, true, true, false]);
});

test('Dial: nur Ausgewähltes wird übertragen oder gelöscht', () => {
  const stored = parseMessage(toHex(PROFILE)), onlyDial = { ...stored, name: '.338 Lapua', v0: 860 }, rum = { ...stored, name: '.300 RUM', v0: 970 };
  const app = [{ ...magnum, name: 'Neu', v0: 800 }, { ...magnum, name: '.300 Win Mag' }, { ...magnum, name: '.300 RUM', v0: 975 }];
  const list = profileChoices(app, [onlyDial, rum, stored]);
  const brief = (profiles) => profiles.map((p) => [p.name, p.v0]);
  const [lapua, changed, same, added] = list;
  assert.deepEqual(brief(listAfterSending(list, [])), [['.338 Lapua', 860], ['.300 RUM', 970], ['.300 Win Mag', 960]]);
  assert.deepEqual(brief(listAfterSending(list, [added])), [['.338 Lapua', 860], ['.300 RUM', 970], ['.300 Win Mag', 960], ['Neu', 800]]);
  assert.deepEqual(brief(listAfterSending(list, [lapua, changed, same])), [['.338 Lapua', 860], ['.300 RUM', 975], ['.300 Win Mag', 960]]);

  const left = listAfterDeleting(list, [same, added]);
  assert.deepEqual(brief(left), [['.338 Lapua', 860], ['.300 RUM', 970]]);
  const offered = profileChoices(app, left).find(({ title }) => title === '.300 Win Mag');
  assert.ok(offered.stored === null && canSend(offered), 'Gelöschtes lässt sich wieder übertragen');
});

test('Dial: nach dem Übertragen gibt es nichts mehr zu ändern, auch bei gleichen Namen', () => {
  const app = [magnum, { ...magnum, v0: 900 }, { ...magnum, v0: 850 }];
  const list = profileChoices(app, [parseMessage(toHex(PROFILE))]);
  const again = profileChoices(app, listAfterSending(list, list));
  assert.equal(again.length, 3);
  assert.ok(!again.some(canSend));
});

test('Dial: Rückmeldung wird Wert für Wert verglichen', () => {
  const sent = toDialProfile(magnum);
  assert.ok(sameProfiles([sent], [{ ...sent, v0: 960.004 }]));
  assert.ok(!sameProfiles([sent], []));
  assert.ok(!sameProfiles([sent], [{ ...sent, name: 'anders' }]));
  for (const key of ['bc', 'v0', 'sens', 'sight', 'zero', 'zeroHigh', 'zeroTemp', 'zeroHpa', 'click']) assert.ok(!sameBallistics(sent, { ...sent, [key]: sent[key] + 1 }), key);
});
