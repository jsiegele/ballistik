// Geschossmasse und -länge: Schätzung der Länge und Erkennen von verwechselten Gewichtseinheiten.
export const GRAINS_PER_GRAM = 15.4323584;

const HEAVIEST_G = 80; // auch .50 BMG liegt darunter
const LIGHTEST_G = 0.5;
const LONGEST_CALIBERS = 8; // schlanke Matchgeschosse erreichen etwa 6
const SHORTEST_CALIBERS = 0.8; // Rundkugeln liegen bei 1

// Hersteller nennen die Geschosslänge selten. Übliche Bleikerngeschosse sind etwa 1,43-mal so lang wie
// ein Bleizylinder gleicher Masse; bleifreie sind wegen der geringeren Dichte länger.
export function estimateLengthMm({ weightG, diameterMm, leadFree }) {
  const area = Math.PI / 4 * diameterMm ** 2;
  const density = leadFree ? 0.0088 : 0.0104; // g/mm³
  return Math.round(1.43 * weightG / (area * density) * 10) / 10;
}

// 55 g statt 55 Grain wäre als Zahl noch möglich, ergäbe bei .22 aber ein 30 cm langes Geschoss.
// Fehlt der Durchmesser noch (NaN), greifen nur die festen Grenzen.
export function weightMismatch(weightG, diameterMm) {
  const calibers = estimateLengthMm({ weightG, diameterMm }) / diameterMm;
  if (weightG > HEAVIEST_G || calibers > LONGEST_CALIBERS) return 'heavy';
  if (weightG < LIGHTEST_G || calibers < SHORTEST_CALIBERS) return 'light';
  return null;
}
