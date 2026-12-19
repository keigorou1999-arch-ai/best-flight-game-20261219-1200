// The full-screen pages around a sortie: the Halde Air Post dispatch board (the chart, the four
// sorties with their briefs and the pilot's ledger), the pause card with the controls, and the
// debrief slip with the flight log and the pay sheet.
import { CARGO } from './config.js';
import { stallSpeedKt } from './flight.js';
import { MISSIONS } from './missions.js';
import { DROP_ZONE, SURVEY_GATES, fieldById } from './places.js';
import { paperSlip, typed } from './overlay.js';

const LABEL = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", sans-serif';
const WALL = '#46535a';
const INK = '#2a2620';
const RED_INK = '#9b2f22';

export const CONTROLS = [
  ['← / → on the board', 'Load a mail sack less / more'],
  ['W / S  or  ↑ / ↓', 'Nose down / nose up'],
  ['A / D  or  ← / →', 'Roll left / right'],
  ['Q / E', 'Rudder'],
  ['Shift / Ctrl, wheel', 'Throttle up / down'],
  ['F', 'Flaps 0 → 20 → 40°'],
  ['B', 'Ski brakes'],
  ['Space', 'Drop a crate'],
  ['M', 'Mouse yoke on / off'],
  ['C', 'Chase / cabin view'],
  ['P', 'Pause'],
];

function pin(g, x, y) {
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath();
  g.arc(x + 2, y + 3, 6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#b8322a';
  g.beginPath();
  g.arc(x, y, 6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.beginPath();
  g.arc(x - 2, y - 2, 2, 0, Math.PI * 2);
  g.fill();
}

/** One canvas mail sack: a tied-off sack in post-office canvas, or its empty outline. */
function sack(g, x, y, full) {
  g.beginPath();
  g.moveTo(x - 7, y + 9);
  g.quadraticCurveTo(x - 9, y - 2, x - 3, y - 6);
  g.lineTo(x + 3, y - 6);
  g.quadraticCurveTo(x + 9, y - 2, x + 7, y + 9);
  g.closePath();
  if (full) {
    g.fillStyle = '#b08d5a';
    g.fill();
    g.fillStyle = RED_INK;
    g.fillRect(x - 4, y - 9, 8, 3);
    g.fillStyle = 'rgba(42,38,32,0.55)';
    g.fillRect(x - 5, y + 1, 10, 1.5);
  } else {
    g.strokeStyle = '#b9ae96';
    g.lineWidth = 1.2;
    g.stroke();
  }
}

/**
 * The load row of the chosen sortie: twelve sack pegs, the kilos and kroner they add, and the
 * stall speed the pilot will be flying at, clean and with full flap, at take-off weight.
 */
function drawLoad(g, x, y, w, mission, sacks) {
  g.font = `700 13px ${LABEL}`;
  g.fillStyle = INK;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText('LOAD  ◀ ▶', x, y + 2);
  for (let i = 0; i < CARGO.maxSacks; i += 1) sack(g, x + 84 + i * 19, y + 1, i < sacks);
  const kg = sacks * CARGO.sackKg;
  const crates = (mission.crates ?? 0) * CARGO.crateKg;
  const at = { payloadKg: kg + crates, fuel: mission.fuel, flap: 0 };
  const clean = Math.round(stallSpeedKt(at, 0));
  const full = Math.round(stallSpeedKt(at, 2));
  g.font = `700 13px ${LABEL}`;
  g.fillStyle = RED_INK;
  g.textAlign = 'right';
  g.fillText(`+${(sacks * CARGO.sackPay).toLocaleString('en-US')} kr`, x + w, y + 2);
  g.textAlign = 'left';
  typed(g, `${sacks} sacks · ${kg} kg · stalls at ${clean} kt clean, ${full} kt flaps 40°`, x, y + 14, 12, '#6b6255');
}

function routePoints(mission) {
  const pts = [];
  if (mission.start.field) pts.push(fieldById(mission.start.field));
  else pts.push(mission.start.air);
  for (const o of mission.objectives) {
    if (o.type === 'land') pts.push(fieldById(o.field));
    else if (o.type === 'gates') pts.push(...SURVEY_GATES);
    else pts.push(DROP_ZONE);
  }
  return pts;
}

/** The dispatch board; returns the clickable rectangles of the sortie list. */
export function drawBoard(g, w, h, chart, selected, ledger, last = null, loads = MISSIONS.map((m) => m.sacks)) {
  g.fillStyle = WALL;
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);

  const size = Math.min(h - 120, w * 0.46, 600);
  const mx = Math.max(24, w * 0.05);
  const my = 84;
  g.font = `700 30px ${LABEL}`;
  g.fillStyle = '#ece3cf';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.fillText('HALDE AIR POST', mx, 54);
  g.font = `500 17px ${LABEL}`;
  g.fillStyle = '#c9c1ad';
  g.fillText('ICE MAIL · every sack pays 60 kr and weighs 25 kg · Tern K-2 ski plane, March', mx + 236, 53);

  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.fillRect(mx + 6, my + 7, size, size);
  g.drawImage(chart.canvas, mx, my, size, size);
  pin(g, mx + 14, my + 12);
  pin(g, mx + size - 14, my + 12);
  const mission = MISSIONS[selected];
  const pts = routePoints(mission).map((p) => {
    const c = chart.toChart(p.x, p.z);
    return { x: mx + (c.x / chart.canvas.width) * size, y: my + (c.y / chart.canvas.height) * size };
  });
  g.strokeStyle = RED_INK;
  g.lineWidth = 2.5;
  g.setLineDash([9, 6]);
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = RED_INK;
  g.beginPath();
  g.arc(pts[0].x, pts[0].y, 5, 0, Math.PI * 2);
  g.fill();

  const lx = mx + size + 36;
  const lw = Math.min(w - lx - mx, 520);
  const rects = [];
  let y = my;
  MISSIONS.forEach((m, i) => {
    const on = i === selected;
    const hgt = on ? 222 : 52;
    paperSlip(g, lx, y, lw, hgt);
    if (on) {
      g.fillStyle = RED_INK;
      g.fillRect(lx, y + 3, 6, hgt - 3);
    }
    g.font = `700 19px ${LABEL}`;
    g.fillStyle = on ? RED_INK : INK;
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(`${i + 1}  ${m.title.toUpperCase()}`, lx + 18, y + 12);
    g.font = `500 14px ${LABEL}`;
    g.fillStyle = '#6b6255';
    g.textAlign = 'right';
    const best = ledger[m.id];
    g.fillText(best ? `best ${best.toLocaleString('en-US')} kr` : `${m.basePay.toLocaleString('en-US')} kr`, lx + lw - 16, y + 15);
    g.textAlign = 'left';
    g.fillText(m.route, lx + 18, y + 34);
    if (on) {
      let ty = typed(g, m.brief, lx + 18, y + 58, 13, INK, lw - 36);
      ty = typed(g, `Fuel loaded ${m.fuel} L${m.timeLimit ? ` · limit ${m.timeLimit / 60} min` : ''}${m.crates ? ` · ${m.crates} crates` : ''}`, lx + 18, ty + 4, 13, RED_INK);
      drawLoad(g, lx + 18, y + hgt - 36, lw - 36, m, loads[i]);
    }
    rects.push({ x: lx, y, w: lw, h: hgt, index: i });
    y += hgt + 10;
  });
  g.font = `700 15px ${LABEL}`;
  g.fillStyle = '#ece3cf';
  g.fillText('↑ ↓ choose · ← → load sacks: each pays 60 kr, weighs 25 kg · Enter to fly', lx, y + 8);
  const total = Object.values(ledger).reduce((s, v) => s + v, 0);
  g.font = `500 14px ${LABEL}`;
  g.fillStyle = '#c9c1ad';
  g.fillText(`Ledger: ${total.toLocaleString('en-US')} kr earned across ${Object.keys(ledger).length} of 4 sorties`, lx, y + 32);
  if (last) drawLastSortie(g, lx, y + 52, lw, Math.min(h - (y + 52) - 24, 150), last);
  return rects;
}

/** The pinned report of the pilot's last sortie: outcome, the deciding moment and the pay. */
function drawLastSortie(g, x, y, w, maxH, last) {
  if (maxH < 90) return;
  paperSlip(g, x, y, w, maxH);
  pin(g, x + w / 2, y + 8);
  g.font = `700 13px ${LABEL}`;
  g.fillStyle = '#6b6255';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText(`LAST SORTIE · ${last.title.toUpperCase()}`, x + 18, y + 18);
  g.font = `700 22px ${LABEL}`;
  g.fillStyle = last.ok ? '#2f5d3a' : RED_INK;
  g.fillText(last.headline, x + 18, y + 36);
  let ty = y + 66;
  for (const line of last.lines.slice(0, 3)) ty = typed(g, line, x + 18, ty, 13, INK, w - 36, 1.3);
}

/** What the board pins up after a sortie: built from the referee's record and the pay sheet. */
export function lastSortieReport(mission, referee, paid) {
  const r = referee.r;
  const ok = r.status === 'success';
  const lines = [];
  const td = r.landings[r.landings.length - 1];
  if (td) lines.push(`Touchdown ${td.field ? fieldById(td.field).name : 'open snow'}: ${td.fpm} ft/min, ${td.kt} kt, ${Math.abs(td.across).toFixed(1)} m off centre — ${td.grade}`);
  if (r.drops.length) lines.push(`Crates: ${r.drops.map((d) => `${Math.round(d.distance)} m`).join(', ')} from the targets`);
  if (r.gatesHit || r.gatesMissed) lines.push(`Gates: ${r.gatesHit} flown, ${r.gatesMissed} missed in ${Math.round(r.time)} s`);
  if (!ok) lines.unshift(r.failReason);
  return { title: mission.title, ok, headline: ok ? `DELIVERED · PAID ${paid.toLocaleString('en-US')} KR` : 'SORTIE LOST', lines };
}

/** The pause card: how to fly the Tern K-2. */
export function drawPause(g, w, h, yokeOn) {
  g.fillStyle = 'rgba(30, 36, 40, 0.55)';
  g.fillRect(0, 0, w, h);
  const cw = 440;
  const ch = 70 + CONTROLS.length * 24 + 60;
  const x = w / 2 - cw / 2;
  const y = Math.max(20, (h - 180) / 2 - ch / 2);
  paperSlip(g, x, y, cw, ch);
  g.font = `700 20px ${LABEL}`;
  g.fillStyle = RED_INK;
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText('PAUSED · FLYING THE TERN K-2', x + 22, y + 18);
  let ty = y + 56;
  for (const [key, what] of CONTROLS) {
    typed(g, key, x + 22, ty, 14);
    typed(g, what, x + 220, ty, 14, '#6b6255');
    ty += 24;
  }
  typed(g, `Mouse yoke is ${yokeOn ? 'ON' : 'OFF'}. P resume · R restart · Esc board`, x + 22, ty + 14, 13, RED_INK);
}

/** The debrief slip: outcome, the flight log and the pay sheet. */
export function drawDebrief(g, w, h, mission, referee, pay) {
  const cw = Math.min(600, w - 40);
  const logLines = referee.r.log.slice(-9);
  const ch = 128 + logLines.length * 36 + pay.length * 22 + 74;
  // Pinned to the right, so the aircraft stays in view on the left (the camera is offset to match).
  const x = w > 1000 ? w - cw - 36 : w / 2 - cw / 2;
  const y = Math.max(16, (h - ch) / 2);
  paperSlip(g, x, y, cw, ch);
  const ok = referee.r.status === 'success';
  g.font = `700 14px ${LABEL}`;
  g.fillStyle = '#6b6255';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText(`DEBRIEF · ${mission.title.toUpperCase()} · ${mission.route}`, x + 24, y + 18);
  g.font = `700 30px ${LABEL}`;
  g.fillStyle = ok ? '#2f5d3a' : RED_INK;
  g.fillText(ok ? 'DELIVERED' : 'SORTIE LOST', x + 24, y + 38);
  if (!ok) typed(g, referee.r.failReason, x + 24, y + 74, 15, INK, cw - 48);
  let ty = y + 104;
  const t = Math.round(referee.r.time);
  ty = typed(g, `Flight log · ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} airborne and taxiing`, x + 24, ty, 13, '#6b6255');
  for (const entry of logLines) {
    const s = Math.round(entry.t);
    ty = typed(g, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}  ${entry.text}`, x + 24, ty + 2, 13, INK, cw - 48, 1.3);
  }
  ty += 12;
  g.strokeStyle = '#b9ae96';
  g.beginPath();
  g.moveTo(x + 24, ty);
  g.lineTo(x + cw - 24, ty);
  g.stroke();
  ty += 8;
  let total = 0;
  for (const line of pay) {
    typed(g, line.label, x + 24, ty, 14);
    g.font = `14px "Courier New", monospace`;
    g.textAlign = 'right';
    g.fillText(`${line.kr < 0 ? '−' : ''}${Math.abs(line.kr).toLocaleString('en-US')} kr`, x + cw - 24, ty);
    g.textAlign = 'left';
    total += line.kr;
    ty += 22;
  }
  g.font = `700 18px ${LABEL}`;
  g.fillStyle = INK;
  g.fillText('PAID', x + 24, ty + 6);
  g.textAlign = 'right';
  g.fillText(`${Math.max(0, total).toLocaleString('en-US')} kr`, x + cw - 24, ty + 6);
  g.textAlign = 'left';
  typed(g, 'Enter: back to the board · R: fly it again', x + 24, ty + 36, 13, RED_INK);
  return Math.max(0, total);
}
