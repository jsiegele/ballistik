// Auswertung eines Trefferbilds. Treffer in cm relativ zum Haltepunkt, x nach rechts, y nach oben.

export function groupStats(hits) {
  const mean = (key) => hits.reduce((sum, h) => sum + h[key], 0) / hits.length;
  const center = { x: mean('x'), y: mean('y') };
  const meanRadiusCm = hits.reduce((sum, h) => sum + Math.hypot(h.x - center.x, h.y - center.y), 0) / hits.length;
  let spreadCm = 0;
  for (const a of hits) for (const b of hits) spreadCm = Math.max(spreadCm, Math.hypot(a.x - b.x, a.y - b.y));
  return { center, spreadCm, meanRadiusCm };
}

// Verstellung in mrad, damit der mittlere Treffpunkt auf den Soll-Treffpunkt wandert (positiv = hoch/rechts).
export function sightCorrection(center, desired, distanceM) {
  return {
    elevationMrad: (desired.y - center.y) / distanceM * 10,
    windageMrad: (desired.x - center.x) / distanceM * 10,
  };
}
