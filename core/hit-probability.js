// Trefferwahrscheinlichkeit auf eine runde Zielzone, wenn für die angesagten Werte korrigiert wurde
// und Entfernung, Wind, V0 und Waffe streuen. Fehler werden linearisiert und als normalverteilt angenommen.
import { solve } from './ballistics.js';

// Erwartungswert der Streuung (größter Abstand) einer 5-Schuss-Gruppe in Standardabweichungen je Achse.
const GROUP5_IN_SIGMA = 3.066;
const SLICES = 200;

function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly = t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const tail = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * poly;
  return z >= 0 ? 1 - tail : tail;
}

export function probabilityInCircle(sigmaX, sigmaY, radius) {
  let sum = 0;
  const dx = 2 * radius / SLICES;
  for (let i = 0; i < SLICES; i++) {
    const x = -radius + (i + 0.5) * dx;
    const halfHeight = Math.sqrt(radius ** 2 - x ** 2);
    const inSlice = normalCdf((x + dx / 2) / sigmaX) - normalCdf((x - dx / 2) / sigmaX);
    sum += inSlice * (2 * normalCdf(halfHeight / sigmaY) - 1);
  }
  return sum;
}

// errors: rangeM und windMs sind ±-Angaben (rund 95 % der Fälle, also 2 Standardabweichungen),
// v0Sd ist die Standardabweichung der V0, groupCm der 5-Schuss-Streukreis auf 100 m.
export function hitProbabilities(profile, conditions, distances, zoneCm, errors) {
  const sigmaRange = errors.rangeM / 2;
  const base = solve(profile, conditions, distances);
  const farther = solve(profile, conditions, distances.map((d) => d + 1));
  const faster = solve(profile, { ...conditions, v0Delta: errors.v0Sd }, distances);
  const calm = solve(profile, { ...conditions, windSpeed: 0 }, distances);
  const crosswind = solve(profile, { ...conditions, windSpeed: errors.windMs / 2, windFromDeg: 90 }, distances);

  return distances.map((distance, i) => {
    if (![base, farther, faster, calm, crosswind].every((rows) => rows[i].reached)) return 0;
    const group = errors.groupCm / GROUP5_IN_SIGMA * distance / 100;
    const cmPerMrad = distance / 10;
    const byRange = (farther[i].elevationMrad - base[i].elevationMrad) * cmPerMrad * sigmaRange;
    const byV0 = faster[i].dropCm - base[i].dropCm;
    const byWind = crosswind[i].sideCm - calm[i].sideCm;
    return probabilityInCircle(Math.hypot(group, byWind), Math.hypot(group, byRange, byV0), zoneCm / 2);
  });
}
