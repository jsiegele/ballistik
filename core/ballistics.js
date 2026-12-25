// Rechenkern: 3DOF-Punktmassenmodell mit Standard-Widerstandstabellen (G1/G7).
// Eigene Implementierung, keine Abhängigkeiten. Alle Größen intern in SI-Einheiten.
import { G1, G7 } from './drag-tables.js';

const GRAVITY = 9.80665;
const LB_PER_IN2_TO_KG_PER_M2 = 703.0696;
const MOA_IN_MRAD = 0.2908882;
const EARTH_ROTATION = 7.2921e-5; // rad/s
const DT = 0.001; // Integrationsschritt in s
const MAX_TIME = 10;

export function pressureFromAltitude(altitudeM) {
  return 1013.25 * Math.pow(1 - 0.0065 * altitudeM / 288.15, 5.255876);
}

export function altitudeFromPressure(pressureHpa) {
  return (1 - Math.pow(pressureHpa / 1013.25, 1 / 5.255876)) * 288.15 / 0.0065;
}

export function airDensity(tempC, pressureHpa, humidityPct) {
  const tK = tempC + 273.15;
  const saturationHpa = 6.1078 * Math.pow(10, 7.5 * tempC / (tempC + 237.3));
  const vaporHpa = saturationHpa * humidityPct / 100;
  const dryHpa = pressureHpa - vaporHpa;
  return (dryHpa * 100) / (287.058 * tK) + (vaporHpa * 100) / (461.495 * tK);
}

function speedOfSound(tempC) {
  return 20.0467 * Math.sqrt(tempC + 273.15);
}

function dragCoefficient(table, mach) {
  if (mach <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [m1, cd1] = table[i];
    if (mach <= m1) {
      const [m0, cd0] = table[i - 1];
      return cd0 + (cd1 - cd0) * (mach - m0) / (m1 - m0);
    }
  }
  return table[table.length - 1][1];
}

export function muzzleVelocity(profile, tempC) {
  return profile.v0 + (profile.powderSens || 0) * (tempC - profile.v0TempC);
}

// Miller-Stabilitätsformel; erwartet Grain, Zoll, Zoll/Umdrehung, ft/s, °F, inHg.
export function stabilityFactor(profile, v0, tempC, pressureHpa) {
  const grains = profile.weightG * 15.4323584;
  const dIn = profile.diameterMm / 25.4;
  const lCal = profile.lengthMm / profile.diameterMm;
  const twistCal = profile.twistMm / profile.diameterMm;
  const sg = 30 * grains / (twistCal ** 2 * dIn ** 3 * lCal * (1 + lCal ** 2));
  const velocityFactor = Math.cbrt((v0 / 0.3048) / 2800);
  const tempF = tempC * 9 / 5 + 32;
  const atmoFactor = ((tempF + 460) / 519) * (29.92 / (pressureHpa * 0.02953));
  return sg * velocityFactor * atmoFactor;
}

// Litz-Näherung für Drallabweichung in m (positiv = nach rechts bei Rechtsdrall).
function spinDrift(sg, timeS, twistRight) {
  const inches = 1.25 * (sg + 1.2) * Math.pow(timeS, 1.83);
  return (twistRight ? 1 : -1) * inches * 0.0254;
}

// Litz-Näherung für den aerodynamischen Sprung: Seitenwind kippt den Abgangswinkel nach oben oder unten.
// Bei Rechtsdrall hebt Wind von rechts den Treffpunkt.
export function aerodynamicJumpMrad(profile, sg, windSpeed, windFromDeg) {
  const crossMph = windSpeed * Math.sin(windFromDeg * Math.PI / 180) * 2.236936;
  const moaPerMph = 0.01 * sg - 0.0024 * profile.lengthMm / profile.diameterMm + 0.032;
  return (profile.twistRight ? 1 : -1) * crossMph * moaPerMph * MOA_IN_MRAD;
}

// Erdrotation im Schützensystem (x = Schussrichtung, y = oben, z = rechts).
function earthRotation(latitudeDeg, azimuthDeg) {
  const lat = latitudeDeg * Math.PI / 180, az = azimuthDeg * Math.PI / 180;
  return [
    EARTH_ROTATION * Math.cos(lat) * Math.cos(az),
    EARTH_ROTATION * Math.sin(lat),
    -EARTH_ROTATION * Math.cos(lat) * Math.sin(az),
  ];
}

// Fliegt die Bahn und liefert Stützpunkte relativ zur Visierlinie (s = Schrägentfernung).
function fly({ profile, v0, barrelAngle, lookAngle, density, tempC, wind, maxRange, rotation = [0, 0, 0] }) {
  const table = profile.dragModel === 'G7' ? G7 : G1;
  const k = density * Math.PI / (8 * profile.bc * LB_PER_IN2_TO_KG_PER_M2);
  const h = profile.sightHeightCm / 100;
  const [ox, oy, oz] = rotation;
  const cosL = Math.cos(lookAngle), sinL = Math.sin(lookAngle);

  // Bei Berg-/Talschüssen ändern sich Luftdichte und Schallgeschwindigkeit entlang der Bahn (ICAO-Gradient).
  const accel = (y, vx, vy, vz) => {
    const rx = vx - wind[0], ry = vy - wind[1], rz = vz - wind[2];
    const speed = Math.hypot(rx, ry, rz);
    const sound = speedOfSound(tempC - 0.0065 * y);
    const f = k * Math.exp(-y / 10400) * dragCoefficient(table, speed / sound) * speed;
    return [
      -f * rx - 2 * (oy * vz - oz * vy),
      -f * ry - GRAVITY - 2 * (oz * vx - ox * vz),
      -f * rz - 2 * (ox * vy - oy * vx),
    ];
  };

  let state = [h * sinL, -h * cosL, 0, v0 * Math.cos(barrelAngle), v0 * Math.sin(barrelAngle), 0];
  const deriv = (s) => [s[3], s[4], s[5], ...accel(s[1], s[3], s[4], s[5])];
  const samples = [];
  let t = 0;
  while (t < MAX_TIME) {
    const [x, y, z, vx, vy, vz] = state;
    const slant = x * cosL + y * sinL;
    samples.push({ s: slant, height: -x * sinL + y * cosL, side: z, v: Math.hypot(vx, vy, vz), t });
    if (slant > maxRange) break;
    state = rk4Step(state, deriv, DT);
    t += DT;
  }
  return samples;
}

function rk4Step(s, deriv, dt) {
  const add = (a, b, f) => a.map((v, i) => v + b[i] * f);
  const k1 = deriv(s);
  const k2 = deriv(add(s, k1, dt / 2));
  const k3 = deriv(add(s, k2, dt / 2));
  const k4 = deriv(add(s, k3, dt));
  return s.map((v, i) => v + dt / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

function sampleAt(samples, distance) {
  const i = samples.findIndex((p) => p.s >= distance);
  if (i < 1) return null;
  const a = samples[i - 1], b = samples[i];
  const f = (distance - a.s) / (b.s - a.s);
  const mix = (key) => a[key] + (b[key] - a[key]) * f;
  return { height: mix('height'), side: mix('side'), v: mix('v'), t: mix('t') };
}

// Laufwinkel relativ zur Visierlinie, bei dem die Bahn auf Einschussentfernung um zeroHeightCm
// über der Visierlinie liegt (0 = Fleckschuss, 4 = klassisch „4 cm hoch auf 100 m“).
export function zeroAngle(profile) {
  const v0 = muzzleVelocity(profile, profile.zeroTempC);
  const base = {
    profile, v0, lookAngle: 0, wind: [0, 0, 0], maxRange: profile.zeroRangeM + 1,
    density: airDensity(profile.zeroTempC, profile.zeroPressureHpa, 0),
    tempC: profile.zeroTempC,
  };
  const target = (profile.zeroHeightCm || 0) / 100;
  let angle = 0;
  for (let i = 0; i < 20; i++) {
    const hit = sampleAt(fly({ ...base, barrelAngle: angle }), profile.zeroRangeM);
    if (!hit) throw new Error('Mit diesen Profildaten erreicht das Geschoss die Einschussentfernung nicht.');
    const miss = hit.height - target;
    if (Math.abs(miss) < 1e-5) break;
    angle -= miss / profile.zeroRangeM;
  }
  return angle;
}

export function toMrad(value, unit) {
  return unit === 'moa' ? value * MOA_IN_MRAD : value;
}

export function fromMrad(mrad, unit) {
  return unit === 'moa' ? mrad / MOA_IN_MRAD : mrad;
}

// conditions: tempC, powderTempC (optional, sonst = tempC), pressureHpa, humidity,
// windSpeed (m/s), windFromDeg (0 = von vorn, 90 = von rechts), lookAngleDeg,
// latitudeDeg + azimuthDeg (optional, für Coriolis), v0Delta (optional, Abweichung eines einzelnen Schusses)
export function solve(profile, conditions, distances) {
  const v0 = muzzleVelocity(profile, conditions.powderTempC ?? conditions.tempC) + (conditions.v0Delta || 0);
  const lookAngle = conditions.lookAngleDeg * Math.PI / 180;
  const windFrom = conditions.windFromDeg * Math.PI / 180;
  const wind = [-conditions.windSpeed * Math.cos(windFrom), 0, -conditions.windSpeed * Math.sin(windFrom)];
  const knowsDirection = conditions.latitudeDeg != null && conditions.azimuthDeg != null;
  const samples = fly({
    profile, v0, lookAngle, wind,
    rotation: knowsDirection ? earthRotation(conditions.latitudeDeg, conditions.azimuthDeg) : undefined,
    barrelAngle: lookAngle + zeroAngle(profile),
    density: airDensity(conditions.tempC, conditions.pressureHpa, conditions.humidity),
    tempC: conditions.tempC,
    maxRange: Math.max(...distances) + 1,
  });
  const sg = stabilityFactor(profile, v0, conditions.tempC, conditions.pressureHpa);
  const jumpMrad = aerodynamicJumpMrad(profile, sg, conditions.windSpeed, conditions.windFromDeg);
  const sound = speedOfSound(conditions.tempC);
  const massKg = profile.weightG / 1000;
  const clickMrad = toMrad(profile.clickValue, profile.clickUnit);

  return distances.map((distance) => {
    const hit = distance > 0 ? sampleAt(samples, distance) : null;
    if (!hit) return { distance, reached: distance === 0 };
    const side = hit.side + spinDrift(sg, hit.t, profile.twistRight);
    const height = hit.height + jumpMrad * distance / 1000;
    const elevationMrad = -height / distance * 1000;
    const windageMrad = -side / distance * 1000;
    return {
      distance, reached: true,
      dropCm: height * 100,
      sideCm: side * 100,
      elevationMrad, windageMrad,
      elevationClicks: elevationMrad / clickMrad,
      windageClicks: windageMrad / clickMrad,
      velocity: hit.v,
      mach: hit.v / sound,
      energyJ: 0.5 * massKg * hit.v ** 2,
      timeS: hit.t,
    };
  });
}

// Passt V0 oder BC (key) so an, dass die berechnete Höhenkorrektur auf Distanz der am Schießstand
// ermittelten entspricht. Liefert null, wenn das nur mit unplausiblen Werten (über ±30 %) ginge.
export function trueParameter(profile, conditions, distance, measuredElevationMrad, key) {
  const elevation = (value) => {
    const [row] = solve({ ...profile, [key]: value }, conditions, [distance]);
    return row.reached ? row.elevationMrad : Infinity;
  };
  let low = profile[key] * 0.7, high = profile[key] * 1.3;
  if (elevation(low) < measuredElevationMrad || elevation(high) > measuredElevationMrad) return null;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (elevation(mid) > measuredElevationMrad) low = mid; else high = mid;
  }
  return (low + high) / 2;
}

// Flache Bahn ohne Wind unter aktuellen Bedingungen, für die Treffbereichs-Rechnung.
function flatSamples(profile, conditions, barrelAngle, maxRange) {
  return fly({
    profile, barrelAngle, maxRange, lookAngle: 0, wind: [0, 0, 0],
    v0: muzzleVelocity(profile, conditions.powderTempC ?? conditions.tempC),
    density: airDensity(conditions.tempC, conditions.pressureHpa, conditions.humidity),
    tempC: conditions.tempC,
  });
}

// Scheitel und Grenzen, innerhalb derer die Bahn höchstens halfM über/unter der Visierlinie liegt.
function zone(samples, halfM) {
  let apex = samples[0];
  for (const p of samples) if (p.height > apex.height) apex = p;
  const far = samples.find((p) => p.s > apex.s && p.height < -halfM);
  const zero = samples.find((p) => p.s > apex.s && p.height < 0);
  return { apexRange: apex.s, apexCm: apex.height * 100, farRange: far ? far.s : null, zeroRange: zero ? zero.s : null };
}

const ZONE_MAX_RANGE = 1000;

// Treffbereich für eine Zielzone (z. B. 8 cm = ±4 cm um den Haltepunkt):
// "current" mit dem eingeschossenen Laufwinkel, "optimal" mit der günstigsten Einschießentfernung (GEE),
// bei der der Scheitel genau die obere Zonengrenze erreicht.
export function pointBlank(profile, conditions, zoneCm) {
  const half = zoneCm / 200;
  const current = zone(flatSamples(profile, conditions, zeroAngle(profile), ZONE_MAX_RANGE), half);

  let low = 0, high = 0.02; // Laufwinkel in rad
  for (let i = 0; i < 18; i++) {
    const mid = (low + high) / 2;
    if (zone(flatSamples(profile, conditions, mid, 300), half).apexCm > zoneCm / 2) high = mid; else low = mid;
  }
  const samples = flatSamples(profile, conditions, low, ZONE_MAX_RANGE);
  const optimal = { ...zone(samples, half), heightAt100Cm: sampleAt(samples, 100).height * 100 };
  return { current, optimal };
}
