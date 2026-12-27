import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchWeather } from '../weather.js';

const position = { coords: { latitude: 47.2812, longitude: 11.1934 } };

// answers: je Ortungsversuch entweder eine Position oder ein Fehler.
function fakeDevice(answers) {
  const calls = [];
  const getCurrentPosition = (resolve, reject, options) => {
    calls.push(options);
    const answer = answers[calls.length - 1];
    if (answer.coords) resolve(answer); else reject(answer);
  };
  Object.defineProperty(globalThis, 'navigator', { value: { geolocation: { getCurrentPosition } }, configurable: true });
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ current: { temperature_2m: 3 } }) });
  return calls;
}

test('Wetter: findet die schnelle Ortung nichts, wird einmal mit GPS nachgefasst', async () => {
  for (const code of [2, 3]) {
    const calls = fakeDevice([{ code }, position]);
    assert.equal((await fetchWeather()).tempC, 3);
    assert.deepEqual(calls.map((c) => Boolean(c.enableHighAccuracy)), [false, true]);
  }
});

test('Wetter: klappt es sofort, bleibt es bei einem Versuch', async () => {
  const calls = fakeDevice([position]);
  await fetchWeather();
  assert.equal(calls.length, 1);
});

test('Wetter: verweigerte Freigabe wird nicht wiederholt, zwei Fehlversuche werden gemeldet', async () => {
  const denied = fakeDevice([{ code: 1 }]);
  await assert.rejects(fetchWeather(), { code: 1 });
  assert.equal(denied.length, 1);
  const lost = fakeDevice([{ code: 3 }, { code: 2 }]);
  await assert.rejects(fetchWeather(), { code: 2 });
  assert.equal(lost.length, 2);
});
