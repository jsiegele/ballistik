// Zeigt unter dem Ergebnis alle Werte, aus denen es entstanden ist.
import { muzzleVelocity } from '../core/ballistics.js';
import { esc, fmt, windText, clockText, UNIT_LABEL } from '../ui.js';

const upTo = (value, digits) => value.toLocaleString('de-AT', { maximumFractionDigits: digits });

export function basisValues(profile, c) {
  const v0 = muzzleVelocity(profile, c.powderTempC ?? c.tempC);
  return [
    ['Entfernung', `${upTo(c.distance, 1)} m`],
    ['Winkel', `${upTo(c.lookAngleDeg, 1)}°`],
    ['Wind', c.windSpeed > 0 ? `${windText(c.windSpeed)}, ${clockText(c.windFromDeg)}` : 'ohne'],
    ['Luftdruck', `${c.pressureHpa.toFixed(0)} hPa`],
    ['Temperatur', `${upTo(c.tempC, 1)} °C`],
    ['Einschuss', `${fmt(profile.zeroRangeM, 0)} m`],
    ['V0', `${fmt(v0, 0)} m/s`],
    ['BC', `${upTo(profile.bc, 3)} ${profile.dragModel}`],
    ['1 Klick', profile.clickKnown ? `${upTo(profile.clickValue, 3)} ${UNIT_LABEL[profile.clickUnit]}` : 'unbekannt'],
  ];
}

export function basisHtml(profile, conditions) {
  return `<dl class="basis" aria-label="Gerechnet mit">${basisValues(profile, conditions).map(([name, value]) => `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
}
