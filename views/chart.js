// Liniendiagramm über die Entfernung mit Fadenkreuz-Ablesung.
import { $, fmt } from '../ui.js';

const HEIGHT = 240;
const PAD = { left: 48, right: 14, top: 14, bottom: 26 };
let current; // zuletzt gezeichnetes Diagramm, für die Ablesung

function niceStep(span, count) {
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * power).find((step) => step >= raw);
}

function ticks(min, max, count) {
  const step = niceStep(max - min, count);
  const list = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step / 1000; v += step) list.push(v);
  return list;
}

function domain(values, metric, { band = 0, limit, max }) {
  const low = Math.min(...values, -band, metric.fromZero ? 0 : Infinity);
  const high = max ?? Math.max(...values, band, limit ? limit.value : -Infinity);
  const air = (high - low || 1) * 0.06;
  return [metric.fromZero ? 0 : low - air, max ? high : high + air];
}

export function renderChart(rows, metric, options) {
  const svg = $('chart');
  const width = svg.clientWidth;
  const [min, max] = domain(rows.map(metric.value), metric, options);
  const x = (d) => PAD.left + d / options.to * (width - PAD.left - PAD.right);
  const y = (v) => PAD.top + (max - v) / (max - min) * (HEIGHT - PAD.top - PAD.bottom);
  const right = width - PAD.right;

  const yGrid = ticks(min, max, 5).map((v) => `<line class="grid-line" x1="${PAD.left}" x2="${right}" y1="${y(v)}" y2="${y(v)}"/>
    <text x="${PAD.left - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v, 0)}</text>`).join('');
  const xLabels = ticks(0, options.to, 5).map((d) => `<text x="${x(d)}" y="${HEIGHT - 6}" text-anchor="${d === 0 ? 'start' : x(d) > right - 12 ? 'end' : 'middle'}">${fmt(d, 0)}</text>`).join('');
  const band = options.band
    ? `<rect class="zone-band" x="${PAD.left}" width="${right - PAD.left}" y="${y(options.band)}" height="${y(-options.band) - y(options.band)}"/>` : '';
  const limit = options.limit
    ? `<line class="limit" x1="${PAD.left}" x2="${right}" y1="${y(options.limit.value)}" y2="${y(options.limit.value)}"/>
       <text x="${PAD.left + 6}" y="${y(options.limit.value) + 15}">${options.limit.label}</text>` : '';
  const line = rows.map((r, i) => `${i ? 'L' : 'M'}${x(r.distance).toFixed(1)} ${y(metric.value(r)).toFixed(1)}`).join('');

  svg.setAttribute('viewBox', `0 0 ${width} ${HEIGHT}`);
  svg.setAttribute('aria-label', `${metric.title} in ${metric.unit} über die Entfernung in m. Werte stehen in der Tabelle darunter.`);
  svg.innerHTML = `${band}${yGrid}${xLabels}${limit}<path class="line ${metric.color}" d="${line}"/>
    <g id="cursor"><line class="cursor-line" y1="${PAD.top}" y2="${HEIGHT - PAD.bottom}"/><circle class="dot ${metric.color}" r="5"/></g>`;
  current = { rows, metric, options, x, y, width };
  showCursor(options.start);
}

function showCursor(distance) {
  const { rows, metric, x, y } = current;
  const row = rows.reduce((best, r) => (Math.abs(r.distance - distance) < Math.abs(best.distance - distance) ? r : best));
  const px = x(row.distance);
  const cursor = $('cursor');
  cursor.querySelector('line').setAttribute('x1', px);
  cursor.querySelector('line').setAttribute('x2', px);
  cursor.querySelector('circle').setAttribute('cx', px);
  cursor.querySelector('circle').setAttribute('cy', y(metric.value(row)));
  $('chart-readout').innerHTML = `<span>${metric.title}</span><b>${fmt(metric.value(row), metric.digits)} ${metric.unit}</b><span>auf ${fmt(row.distance, 0)} m</span>`;
}

export function moveCursor(event) {
  const px = event.clientX - $('chart').getBoundingClientRect().left;
  const { options, width } = current;
  showCursor((px - PAD.left) / (width - PAD.left - PAD.right) * options.to);
}
