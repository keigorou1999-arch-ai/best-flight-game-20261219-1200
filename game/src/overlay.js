// Everything drawn over the 3D view during a sortie except the panel: the typed dispatch slip
// (objective, distance, time and fuel to get there), the amber marker on the next objective,
// the touchdown slip that reads out a landing, and short notices such as STALL.
import { MS_TO_KT } from './config.js';
import { clamp } from './noise.js';

const PAPER = '#ece3cf';
const INK = '#2a2620';
const INK_SOFT = '#6b6255';
const TYPE = '"Courier New", "Courier", monospace';
const LABEL = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", sans-serif';

function wrap(g, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (g.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** A sheet of paper with a soft drop shadow and a torn-off top edge. */
export function paperSlip(g, x, y, w, h) {
  g.fillStyle = 'rgba(20, 16, 10, 0.28)';
  g.fillRect(x + 4, y + 5, w, h);
  g.fillStyle = PAPER;
  g.beginPath();
  g.moveTo(x, y + 3);
  for (let i = 0; i <= 24; i += 1) g.lineTo(x + (w * i) / 24, y + (i % 2 ? 0 : 3));
  g.lineTo(x + w, y + h);
  g.lineTo(x, y + h);
  g.closePath();
  g.fill();
}

/** Text in typewriter ink; returns the y below it. */
export function typed(g, text, x, y, size = 14, color = INK, maxWidth = 0, lead = 1.35) {
  g.font = `${size}px ${TYPE}`;
  g.fillStyle = color;
  g.textAlign = 'left';
  g.textBaseline = 'top';
  const lines = maxWidth ? wrap(g, text, maxWidth) : [text];
  for (const line of lines) {
    g.fillText(line, x, y);
    y += size * lead;
  }
  return y;
}

/** The dispatch slip in the top-left corner: sortie, objective, and what it takes to get there. */
export function drawDispatch(g, info) {
  const x = 18;
  const y = 16;
  const w = 330;
  g.font = `14px ${TYPE}`;
  const objectiveLines = wrap(g, info.objective, w - 28).length;
  const h = 34 + objectiveLines * 19 + info.lines.length * 18 + 12;
  paperSlip(g, x, y, w, h);
  g.font = `700 13px ${LABEL}`;
  g.fillStyle = '#9b2f22';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText(`HALDE AIR POST · ${info.title.toUpperCase()}`, x + 14, y + 12);
  let ty = typed(g, info.objective, x + 14, y + 32, 14, INK, w - 28);
  for (const line of info.lines) ty = typed(g, line, x + 14, ty + 1, 13, INK_SOFT);
}

/** The amber diamond over the next objective, or an arrow at the screen edge when it is behind. */
export function drawMarker(g, w, h, screen, name, metres) {
  if (!screen) return;
  const bottom = h - 190;
  let { x, y } = screen;
  const behind = screen.z > 1;
  const inside = !behind && x > 30 && x < w - 30 && y > 30 && y < bottom;
  const dist = metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${Math.round(metres)} m`;
  g.strokeStyle = '#f0a43a';
  g.fillStyle = '#f0a43a';
  g.lineWidth = 2.5;
  if (inside) {
    g.beginPath();
    g.moveTo(x, y - 11);
    g.lineTo(x + 11, y);
    g.lineTo(x, y + 11);
    g.lineTo(x - 11, y);
    g.closePath();
    g.stroke();
    g.font = `700 14px ${LABEL}`;
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(30,24,16,0.6)';
    g.strokeText(`${name}  ${dist}`, x, y + 16);
    g.fillText(`${name}  ${dist}`, x, y + 16);
    return;
  }
  if (behind) {
    x = w - x;
    y = bottom;
  }
  const cx = w / 2;
  const cy = bottom / 2;
  const a = Math.atan2(y - cy, x - cx);
  const ex = clamp(cx + Math.cos(a) * w, 40, w - 40);
  const ey = clamp(cy + Math.sin(a) * w, 40, bottom - 20);
  g.save();
  g.translate(ex, ey);
  g.rotate(a);
  g.beginPath();
  g.moveTo(14, 0);
  g.lineTo(-8, -10);
  g.lineTo(-8, 10);
  g.closePath();
  g.fill();
  g.restore();
  g.font = `700 13px ${LABEL}`;
  g.textAlign = ex > w / 2 ? 'right' : 'left';
  g.textBaseline = 'middle';
  g.fillText(`${name} ${dist}`, ex + (ex > w / 2 ? -20 : 20), ey + (ey > bottom - 40 ? -18 : 18));
}

/** A notice across the upper middle of the view (STALL, GATE 3, ENGINE STOPPED). */
export function drawNotice(g, w, text, tone) {
  g.font = `700 22px ${LABEL}`;
  const width = g.measureText(text).width + 40;
  const x = w / 2 - width / 2;
  g.fillStyle = tone === 'warn' ? '#b8322a' : '#ece3cf';
  g.fillRect(x, 92, width, 38);
  g.fillStyle = tone === 'warn' ? '#fff3e0' : '#2a2620';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, 112);
}

/** The touchdown slip: sink rate, speed, centre-line offset, distance past the threshold, grade. */
export function drawTouchdown(g, w, td, fieldName) {
  const x = w - 318;
  const y = 16;
  paperSlip(g, x, y, 300, 150);
  g.font = `700 13px ${LABEL}`;
  g.fillStyle = '#9b2f22';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText(`TOUCHDOWN · ${fieldName.toUpperCase()}`, x + 14, y + 12);
  let ty = y + 34;
  ty = typed(g, `Sink rate   ${td.fpm} ft/min`, x + 14, ty, 14);
  ty = typed(g, `Speed       ${td.kt} kt`, x + 14, ty, 14);
  ty = typed(g, `Centre line ${Math.abs(td.across).toFixed(1)} m ${td.across < 0 ? 'left' : 'right'}`, x + 14, ty, 14);
  ty = typed(g, `Past thresh ${Math.max(0, Math.round(td.fromThreshold))} m`, x + 14, ty, 14);
  g.font = `700 22px ${LABEL}`;
  g.fillStyle = td.grade === 'HARD' || td.grade === 'OFF-FIELD' ? '#b8322a' : '#2f5d3a';
  g.fillText(td.grade, x + 14, ty + 4);
}

/** What the dispatch slip lists under the objective: distance, time and fuel at this power. */
export function routeLines(state, target, burnPerSecond) {
  if (!target) return [];
  const dx = target.x - state.pos.x;
  const dz = target.z - state.pos.z;
  const dist = Math.hypot(dx, dz);
  const gs = Math.max(8, state.tel.gs);
  const secs = dist / gs;
  const need = secs * burnPerSecond;
  const bearing = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const brg = String(Math.round((bearing + 360) % 360)).padStart(3, '0');
  return [
    `Steer ${brg}°   ${(dist / 1000).toFixed(1)} km   GS ${Math.round(state.tel.gs * MS_TO_KT)} kt`,
    `ETA ${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}   needs ${need.toFixed(1)} L of ${state.fuel.toFixed(1)} L`,
  ];
}
