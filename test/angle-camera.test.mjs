import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cameraElevationDeg, cameraAzimuthDeg } from '../angle-camera.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} statt ${b}`);

test('Handy aufrecht: Kamera horizontal', () => near(cameraElevationDeg(90, 0), 0));
test('Handy flach mit Display nach oben: Kamera senkrecht nach unten', () => near(cameraElevationDeg(0, 0), -90));
test('Oberkante 20° nach hinten gekippt: 20° bergauf', () => near(cameraElevationDeg(110, 0), 20));
test('Oberkante 25° nach vorn gekippt: 25° bergab', () => near(cameraElevationDeg(65, 0), -25));
test('Querformat (γ = 90°, β = 0): Kamera horizontal', () => near(cameraElevationDeg(0, 90), 0));
test('Handy aufrecht, α = 0: Blick nach Norden', () => near(cameraAzimuthDeg(0, 90, 0), 0));
test('α zählt gegen den Uhrzeigersinn: 90 = Westen, 270 = Osten', () => {
  near(cameraAzimuthDeg(90, 90, 0), 270);
  near(cameraAzimuthDeg(270, 90, 0), 90);
});
