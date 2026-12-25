// Alle Werte eines Profils zum Nachlesen, geöffnet durch langes Drücken.
import { stabilityFactor } from '../core/ballistics.js';
import { confirmedDistance } from '../core/confirm.js';
import { GRAINS_PER_GRAM } from '../core/bullet.js';
import { $, esc, fmt, UNIT_LABEL } from '../ui.js';
import { RETICLE_STYLES } from './reticle.js';
import { twistText, stabilityIsKnown } from './rifles.js';

const LONG_PRESS_MS = 500;
const FINGER_WOBBLE_PX = 10;

const heightText = (cm) => (cm === 0 ? 'Fleck' : `${fmt(Math.abs(cm))} cm ${cm > 0 ? 'hoch' : 'tief'}`);

export function profileInfo(p) {
  const confirmed = confirmedDistance(p);
  const sg = stabilityFactor(p, p.v0, p.zeroTempC, p.zeroPressureHpa);
  return [
    ['Am Stand', confirmed === null ? 'nicht geprüft' : `geprüft bis ${fmt(confirmed, 0)} m`],
    ['Kaliber', p.caliber || 'nicht eingetragen'],
    ['Waffe', p.rifle || 'nicht eingetragen'],
    ['Drall', `${twistText(p.twistMm)}, ${p.twistRight ? 'rechts' : 'links'}`],
    ['Eingeschossen auf', `${fmt(p.zeroRangeM, 0)} m, ${heightText(p.zeroHeightCm)}`],
    ['Luft beim Einschießen', `${fmt(p.zeroTempC, 0)} °C, ${p.zeroPressureHpa.toFixed(0)} hPa`],
    ['Geschossgewicht', `${fmt(p.weightG)} g (${fmt(p.weightG * GRAINS_PER_GRAM, 0)} Grain)`],
    ['Durchmesser', `${fmt(p.diameterMm, 2)} mm`],
    ['Geschosslänge', `${fmt(p.lengthMm)} mm${p.lengthEstimated ? ', geschätzt' : ''}`],
    ['BC', `${fmt(p.bc, 3)} ${p.dragModel}`],
    ['V0', `${fmt(p.v0, 0)} m/s bei ${fmt(p.v0TempC, 0)} °C`],
    ['Stabilität', `Sg ${fmt(sg, 2)}${stabilityIsKnown(p) ? '' : ', geschätzt'}`],
    ['Visierhöhe', `${fmt(p.sightHeightCm)} cm`],
    ['1 Klick', p.clickKnown ? `${p.clickValue.toLocaleString('de-AT')} ${UNIT_LABEL[p.clickUnit]}` : 'unbekannt'],
    ['Absehen', `${RETICLE_STYLES.find(([key]) => key === p.reticleStyle)[1]}, ${p.focalPlane === 'SFP' ? `2. Bildebene, stimmt bei ${fmt(p.reticleMag, 0)}-fach` : '1. Bildebene'}`],
  ];
}

export function showProfileInfo(profile) {
  $('info-title').textContent = profile.name;
  $('info-body').innerHTML = profileInfo(profile).map(([name, value]) => `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join('');
  $('profile-info').showModal();
}

export function onLongPress(element, action) {
  let timer, start;
  const cancel = () => clearTimeout(timer);
  element.addEventListener('pointerdown', (e) => {
    start = e;
    clearTimeout(timer);
    timer = setTimeout(() => {
      // Das Loslassen erzeugt noch einen Klick, der sonst auswählen oder das Popup gleich wieder schließen würde.
      const swallow = (click) => { click.preventDefault(); click.stopPropagation(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.addEventListener('pointerdown', () => window.removeEventListener('click', swallow, true), { capture: true, once: true });
      action(start.target);
    }, LONG_PRESS_MS);
  });
  element.addEventListener('pointermove', (e) => { if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > FINGER_WOBBLE_PX) cancel(); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) element.addEventListener(type, cancel);
  element.addEventListener('contextmenu', (e) => e.preventDefault()); // Android öffnet sonst sein eigenes Menü
}
