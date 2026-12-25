// Schusskarte als Bild (zum Ausdrucken oder Aufkleben) und Tabelle als CSV.
import { fromMrad } from '../core/ballistics.js';
import { fmt, UNIT_LABEL } from '../ui.js';
import { shareFile } from '../share.js';

const COLUMNS = [
  ['m', (r) => fmt(r.distance, 0)],
  ['Höhe Kl.', (r) => fmt(r.elevationClicks, 0)],
  ['Höhe', (r, p) => fmt(fromMrad(r.elevationMrad, p.reticleUnit), 2)],
  ['Seite Kl.', (r) => fmt(r.windageClicks, 0)],
  ['Seite', (r, p) => fmt(fromMrad(r.windageMrad, p.reticleUnit), 2)],
  ['cm', (r) => fmt(r.dropCm)],
  ['J', (r) => fmt(r.energyJ, 0)],
];
const COL_WIDTH = 140, ROW_HEIGHT = 44, MARGIN = 40, HEADER = 190;

function drawRow(ctx, cells, y, font) {
  ctx.font = font;
  ctx.textAlign = 'right';
  cells.forEach((text, i) => ctx.fillText(text, MARGIN + (i + 1) * COL_WIDTH - 16, y));
}

export async function shareRangeCard(rows, profile, subtitle) {
  const canvas = document.createElement('canvas');
  canvas.width = 2 * MARGIN + COLUMNS.length * COL_WIDTH;
  canvas.height = HEADER + rows.length * ROW_HEIGHT + 80;
  const ctx = canvas.getContext('2d');
  const family = '"Barlow Semi Condensed", sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#111';
  ctx.font = `700 44px ${family}`;
  ctx.fillText(profile.name, MARGIN, 66, canvas.width - 2 * MARGIN);
  ctx.font = `500 26px ${family}`;
  ctx.fillText(`${subtitle}, Einschuss ${fmt(profile.zeroRangeM, 0)} m, Winkel in ${UNIT_LABEL[profile.reticleUnit]}`, MARGIN, 108, canvas.width - 2 * MARGIN);
  drawRow(ctx, COLUMNS.map(([title]) => title), HEADER - 24, `600 26px ${family}`);
  rows.forEach((row, i) => {
    const y = HEADER + i * ROW_HEIGHT;
    if (i % 2 === 0) {
      ctx.fillStyle = '#e9edea';
      ctx.fillRect(MARGIN, y - 6, canvas.width - 2 * MARGIN, ROW_HEIGHT);
      ctx.fillStyle = '#111';
    }
    drawRow(ctx, COLUMNS.map(([, cell]) => cell(row, profile)), y + 27, `600 30px ${family}`);
  });
  ctx.textAlign = 'left';
  ctx.font = `500 22px ${family}`;
  ctx.fillText('Positiv = hoch/rechts verstellen. Näherungswerte, am Schießstand prüfen.', MARGIN, canvas.height - 28);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  await shareFile('schusskarte.png', blob);
}

export function csvText(rows, profile) {
  const unit = UNIT_LABEL[profile.reticleUnit];
  const number = (n, digits) => (Number(n.toFixed(digits)) || 0).toFixed(digits).replace('.', ','); // || 0 verhindert "-0"
  const head = ['Entfernung m', 'Höhe Klicks', `Höhe ${unit}`, 'Treffpunkt cm', 'Seite Klicks', `Seite ${unit}`, 'Abdrift cm', 'V m/s', 'Energie J', 'Zeit s', 'Treffer %'];
  const lines = rows.map((r) => [
    number(r.distance, 0), number(r.elevationClicks, 0), number(fromMrad(r.elevationMrad, profile.reticleUnit), 2), number(r.dropCm, 1),
    number(r.windageClicks, 0), number(fromMrad(r.windageMrad, profile.reticleUnit), 2), number(r.sideCm, 1),
    number(r.velocity, 0), number(r.energyJ, 0), number(r.timeS, 3), number(r.hit * 100, 0),
  ]);
  return [head, ...lines].map((cells) => cells.join(';')).join('\r\n');
}

export function shareCsv(rows, profile) {
  // Das BOM am Anfang sorgt dafür, dass Excel die Umlaute richtig liest.
  return shareFile('ballistik-tabelle.csv', new Blob(['\ufeff', csvText(rows, profile)], { type: 'text/csv' }));
}
