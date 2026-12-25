// Bestätigung am Schießstand: gilt nur für genau die Werte, mit denen geprüft wurde.

const BALLISTIC_FIELDS = ['sightHeightCm', 'zeroRangeM', 'zeroHeightCm', 'twistMm', 'twistRight', 'weightG', 'diameterMm', 'lengthMm',
  'bc', 'dragModel', 'v0', 'v0TempC', 'powderSens', 'zeroTempC', 'zeroPressureHpa'];

export const ballisticKey = (profile) => JSON.stringify(BALLISTIC_FIELDS.map((field) => profile[field]));

// Auf Einschussentfernung stimmt jede Rechnung. Erst deutlich dahinter zeigt sich, ob V0 und BC passen.
export const minCheckDistance = (profile) => profile.zeroRangeM + 50;

// Übliche Streuung und Ablesefehler einer Gruppe, wächst mit der Entfernung.
export const toleranceCm = (distance) => Math.max(3, distance / 100 * 2);

export function confirmedDistance(profile) {
  return profile.checked && profile.checked.key === ballisticKey(profile) ? profile.checked.distance : null;
}
