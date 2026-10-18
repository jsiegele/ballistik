// Darstellung: Ergebnis-Kacheln, Flugbahntabelle und generisches Absehen.
import { fromMrad } from './core/ballistics.js';

export const UNIT_LABEL = { mrad: 'mrad', moa: 'MOA' };

export function fmt(n, digits = 1) {
  const rounded = Number(n.toFixed(digits)) || 0; // verhindert "-0"
  return rounded.toLocaleString('de-AT', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function direction(value, positive, negative) {
  if (Math.abs(value) < 0.5) return '';
  return value > 0 ? positive : negative;
}

function belowMinEnergy(row, profile) {
  return profile.minEnergyJ > 0 && row.energyJ < profile.minEnergyJ;
}

export function renderShotResult(el, row, profile) {
  if (!row.reached) {
    el.innerHTML = '<div class="warn">Entfernung wird nicht erreicht (Geschoss zu langsam oder Bahn zu lang).</div>';
    return;
  }
  const unit = profile.reticleUnit;
  const up = Math.round(row.elevationClicks);
  const right = Math.round(row.windageClicks);
  el.innerHTML = `
    <div class="box">
      <h3>Höhe (Klicks)</h3>
      <div class="clicks">${direction(up, '↑', '↓')} ${Math.abs(up)}</div>
      <div class="sub">${fmt(fromMrad(row.elevationMrad, unit), 2)} ${UNIT_LABEL[unit]}</div>
      <div class="sub">Treffpunkt ${fmt(row.dropCm)} cm</div>
    </div>
    <div class="box">
      <h3>Seite (Klicks)</h3>
      <div class="clicks">${direction(right, 'R', 'L')} ${Math.abs(right)}</div>
      <div class="sub">${fmt(fromMrad(row.windageMrad, unit), 2)} ${UNIT_LABEL[unit]}</div>
      <div class="sub">Abdrift ${fmt(row.sideCm)} cm</div>
    </div>
    <div class="box wide">
      <span>${fmt(row.velocity, 0)} m/s</span>
      <span class="${belowMinEnergy(row, profile) ? 'low' : ''}">${fmt(row.energyJ, 0)} J</span>
      <span>${fmt(row.timeS, 2)} s</span>
    </div>
    ${belowMinEnergy(row, profile) ? `<div class="warn">Energie unter der Mindestenergie von ${fmt(profile.minEnergyJ, 0)} J.</div>` : ''}`;
}

export function renderTable(table, rows, profile) {
  const unit = UNIT_LABEL[profile.reticleUnit];
  const head = ['m', 'Höhe Kl.', `Höhe ${unit}`, 'Treffp. cm', 'Seite Kl.', `Seite ${unit}`, 'Abdrift cm', 'm/s', 'J', 's'];
  const body = rows.filter((r) => r.reached && r.distance > 0).map((r) => `<tr>
      <td>${r.distance}</td>
      <td class="hl">${fmt(r.elevationClicks, 0)}</td>
      <td>${fmt(fromMrad(r.elevationMrad, profile.reticleUnit), 2)}</td>
      <td>${fmt(r.dropCm)}</td>
      <td class="hl">${fmt(r.windageClicks, 0)}</td>
      <td>${fmt(fromMrad(r.windageMrad, profile.reticleUnit), 2)}</td>
      <td>${fmt(r.sideCm)}</td>
      <td>${fmt(r.velocity, 0)}</td>
      <td class="${belowMinEnergy(r, profile) ? 'low' : ''}">${fmt(r.energyJ, 0)}</td>
      <td>${fmt(r.timeS, 2)}</td>
    </tr>`).join('');
  table.innerHTML = `<thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody>`;
}

// Bei Absehen in der 2. Bildebene stimmt die Teilung nur bei reticleMag; bei kleinerer Vergrößerung
// deckt ein Strich mehr ab, man braucht also weniger Striche.
export function reticleScale(profile, magnification) {
  return profile.focalPlane === 'SFP' ? magnification / profile.reticleMag : 1;
}

// Haltepunkt = Stelle im Absehen, die auf das Ziel gelegt wird (Höhenkorrektur nach unten, Seitenkorrektur zur Gegenseite).
export function renderReticle(el, caption, row, profile, magnification) {
  const unit = profile.reticleUnit;
  const scale = reticleScale(profile, magnification);
  const minor = unit === 'mrad' ? 1 : 2;
  const major = unit === 'mrad' ? 5 : 10;
  const hold = row.reached
    ? { x: -fromMrad(row.windageMrad, unit) * scale, y: fromMrad(row.elevationMrad, unit) * scale }
    : { x: 0, y: 0 };
  const range = Math.max(major, Math.ceil(Math.max(Math.abs(hold.x), Math.abs(hold.y)) * 1.25 / minor) * minor);
  const w = range / 150;

  const marks = [];
  for (let v = minor; v <= range; v += minor) {
    const len = v % major === 0 ? range / 18 : range / 36;
    for (const s of [v, -v]) {
      marks.push(`<line x1="${s}" y1="${-len}" x2="${s}" y2="${len}"/>`, `<line x1="${-len}" y1="${s}" x2="${len}" y2="${s}"/>`);
    }
    if (v % major === 0) {
      const fs = range / 14;
      marks.push(`<text x="${v}" y="${-len * 1.4}" font-size="${fs}" text-anchor="middle">${v}</text>`,
        `<text x="${len * 1.4}" y="${v + fs / 3}" font-size="${fs}">${v}</text>`);
    }
  }

  el.innerHTML = `<svg viewBox="${-range * 1.05} ${-range * 1.05} ${range * 2.1} ${range * 2.1}" role="img" aria-label="Absehen mit Haltepunkt">
    <g stroke="#111" stroke-width="${w}" fill="#111">
      <line x1="${-range}" y1="0" x2="${range}" y2="0"/>
      <line x1="0" y1="${-range}" x2="0" y2="${range}"/>
      ${marks.join('')}
    </g>
    <circle cx="${hold.x}" cy="${hold.y}" r="${range / 30}" fill="#ff3b30" stroke="#fff" stroke-width="${w}"/>
  </svg>`;

  const holdUnit = profile.focalPlane === 'SFP' ? 'Striche' : UNIT_LABEL[unit];
  const sfpNote = profile.focalPlane === 'SFP'
    ? ` 2. Bildebene bei ${fmt(magnification, 0)}fach: 1 Strich = ${fmt(1 / scale, 2)} ${UNIT_LABEL[unit]}.`
    : '';
  caption.textContent = row.reached
    ? `${row.distance} m: Haltepunkt ${fmt(Math.abs(hold.y), 1)} ${holdUnit} ${hold.y >= 0 ? 'unter' : 'über'} und ${fmt(Math.abs(hold.x), 1)} ${holdUnit} ${hold.x <= 0 ? 'links' : 'rechts'} der Mitte.${sfpNote}`
    : 'Entfernung wird nicht erreicht.';
}

export function renderPointBlank(el, { current, optimal }, profile, zoneCm) {
  const half = fmt(zoneCm / 2, 0);
  const until = (z) => z.farRange ? `bis ${fmt(z.farRange, 0)} m` : 'über 1000 m hinaus';
  const overshoot = current.apexCm > zoneCm / 2
    ? ` Achtung: Scheitel ${fmt(current.apexCm)} cm bei ${fmt(current.apexRange, 0)} m liegt über der Zone.`
    : '';
  el.innerHTML = `
    <p>Mit Einschuss auf ${fmt(profile.zeroRangeM, 0)} m: Treffer in ±${half} cm ${until(current)}.${overshoot}</p>
    <p><b>GEE für ±${half} cm:</b> Einschuss auf <b>${fmt(optimal.zeroRange, 0)} m</b>,
      das heißt <b>${fmt(optimal.heightAt100Cm)} cm hoch auf 100 m</b>. Scheitel bei ${fmt(optimal.apexRange, 0)} m,
      Treffer in ±${half} cm ${until(optimal)} ohne Korrektur.</p>`;
}
