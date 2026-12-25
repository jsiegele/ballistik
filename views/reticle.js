// Absehen mit Ziel am Haltepunkt, Vorhalt für bewegte Ziele und Entfernungsschätzung.
import { fromMrad, toMrad } from '../core/ballistics.js';
import { state, activeProfile, changed } from '../store.js';
import { $, fmt, UNIT_LABEL } from '../ui.js';

export const RETICLE_STYLES = [['hash', 'Strichplatte'], ['dots', 'Punkte (Mil-Dot)'], ['tree', 'Baum mit Windpunkten'], ['hunting', 'Jagdabsehen 4']];

// Bei Absehen in der 2. Bildebene stimmt die Teilung nur bei reticleMag; bei kleinerer Vergrößerung
// deckt ein Strich mehr ab, man braucht also weniger Striche.
export function reticleScale(profile, magnification) {
  return profile.focalPlane === 'SFP' ? magnification / profile.reticleMag : 1;
}

export function leadMrad(targetSpeed, direction, row) {
  return (direction === 'right' ? 1 : -1) * targetSpeed * row.timeS / row.distance * 1000;
}

// Stelle im Absehen, die auf das Ziel gelegt wird: Höhenkorrektur nach unten, Seitenkorrektur und Vorhalt zur Gegenseite.
export function holdPoint(row, profile, { mag, dialed, targetSpeed, targetDirection }) {
  const scale = reticleScale(profile, mag);
  const marks = (mrad) => fromMrad(mrad, profile.reticleUnit) * scale;
  return {
    x: -marks(row.windageMrad + leadMrad(targetSpeed, targetDirection, row)),
    y: dialed ? 0 : marks(row.elevationMrad),
  };
}

function scaleMarks(style, range, minor, major) {
  const labelStep = range > 12 * minor ? major : 2 * minor;
  const parts = [];
  for (let v = minor; v <= range; v += minor) {
    const isMajor = v % major === 0;
    const len = range / (isMajor ? 22 : 40);
    for (const s of [v, -v]) {
      if (style === 'dots') parts.push(`<circle cx="${s}" r="${range / 70}"/><circle cy="${s}" r="${range / 70}"/>`);
      else parts.push(`<line x1="${s}" x2="${s}" y1="${-len}" y2="${len}"/><line y1="${s}" y2="${s}" x1="${-len}" x2="${len}"/>`);
    }
    if (style === 'tree') for (let w = minor; w <= v * 0.6; w += minor) parts.push(`<circle cx="${w}" cy="${v}" r="${range / 130}"/><circle cx="${-w}" cy="${v}" r="${range / 130}"/>`);
    if (v % labelStep === 0 && v < range * 0.9) parts.push(`<text x="${range / 14}" y="${v + range / 42}" font-size="${range / 14}">${v}</text>`);
  }
  return parts.join('');
}

function reticleSvg(style, range, minor, major) {
  const thin = `<line x1="${-range}" x2="${range}"/><line y1="${-range}" y2="${range}"/>`;
  if (style !== 'hunting') return thin + scaleMarks(style, range, minor, major);
  const gap = range * 0.35;
  const thick = `<g stroke-width="${range / 22}"><line x1="${-range}" x2="${-gap}"/><line x1="${gap}" x2="${range}"/><line y1="${gap}" y2="${range}"/></g>`;
  return thin + thick;
}

function renderPicture(row, profile, hold) {
  const [minor, major] = profile.reticleUnit === 'mrad' ? [1, 5] : [2, 10];
  const targetRadius = fromMrad(state.table.zoneCm / 2 / row.distance * 10, profile.reticleUnit) * reticleScale(profile, state.reticle.mag);
  const farthest = Math.max(Math.abs(hold.x), Math.abs(hold.y)) + targetRadius;
  const range = Math.max(major + minor, Math.ceil(farthest * 1.2 / minor) * minor);
  $('reticle').innerHTML = `<svg viewBox="${-range} ${-range} ${range * 2} ${range * 2}" role="img" aria-label="Absehen mit Ziel am Haltepunkt">
    <circle class="target-zone" cx="${hold.x}" cy="${hold.y}" r="${targetRadius}"/>
    <g class="lines" stroke-width="${range / 200}">${reticleSvg(profile.reticleStyle, range, minor, major)}</g>
    <circle class="hold" cx="${hold.x}" cy="${hold.y}" r="${range / 60}"/></svg>`;
}

function captionText(row, profile, hold) {
  const unit = profile.focalPlane === 'SFP' ? 'Striche' : UNIT_LABEL[profile.reticleUnit];
  const part = (value, words) => (Math.abs(value) < 0.05 ? '' : `${fmt(Math.abs(value))} ${unit} ${words[value > 0 ? 0 : 1]}`);
  const parts = [part(hold.y, ['unter', 'über']), part(hold.x, ['rechts', 'links'])].filter(Boolean);
  const where = parts.length ? `${parts.join(' und ')} der Mitte` : 'genau in der Mitte';
  return `Auf ${fmt(row.distance, 0)} m liegt das Ziel ${where}.`;
}

function renderLead(row) {
  const { targetSpeed, targetDirection } = state.reticle;
  $('lead').textContent = targetSpeed > 0
    ? `Vorhalt auf ${fmt(row.distance, 0)} m: ${fmt(targetSpeed * row.timeS * 100, 0)} cm nach ${targetDirection === 'right' ? 'rechts' : 'links'}. Im Absehen schon enthalten, Reaktionszeit nicht.`
    : 'Bei 0 steht das Ziel. Zum Vergleich: Ziehendes Wild geht etwa 1 bis 2 m/s.';
}

function rangedDistance(profile) {
  const { rangingCm, rangingMarks, mag } = state.reticle;
  if (rangingMarks === null) return null;
  return Math.round(rangingCm * 10 / (toMrad(rangingMarks, profile.reticleUnit) / reticleScale(profile, mag)));
}

function renderRanging(profile) {
  const distance = rangedDistance(profile);
  $('ranging-result').textContent = distance === null ? 'Größe im Absehen ablesen und eintragen.' : `Das Ziel steht auf etwa ${fmt(distance, 0)} m.`;
  $('ranging-apply').hidden = distance === null;
  $('ranging-apply').textContent = `Mit ${distance} m rechnen`;
}

export function renderReticle({ row }) {
  const profile = activeProfile();
  $('reticle-mag-wrap').hidden = profile.focalPlane !== 'SFP';
  renderRanging(profile);
  if (!row.reached) {
    $('reticle').innerHTML = '';
    $('reticle-caption').textContent = 'Das Geschoss erreicht diese Entfernung nicht.';
    return;
  }
  const hold = holdPoint(row, profile, state.reticle);
  renderPicture(row, profile, hold);
  $('reticle-caption').textContent = captionText(row, profile, hold);
  renderLead(row);
}

export function initReticle() {
  $('ranging-apply').addEventListener('click', () => {
    state.conditions.distance = rangedDistance(activeProfile());
    changed();
    location.hash = 'shot';
  });
}
