// The Tern K-2's instrument panel, painted on the 2D overlay each frame: six round gauges with
// cream markings on black faces (airspeed, attitude, altimeter, heading, vertical speed, fuel),
// a readout plate under each, and beside them the throttle lever, flap position, wind, clock
// and the warning lamps (stall, brakes, low fuel, damage).
import { AIRFRAME, MS_TO_FPM, MS_TO_KT, M_TO_FT, WIND } from './config.js';
import { clamp } from './noise.js';

const CREAM = '#efe6cf';
const DIM = '#9c947f';
const FACE = '#141512';
const PANEL = '#3a3d35';
const PANEL_EDGE = '#2a2c27';
const AMBER = '#f0a43a';
const RED = '#d8432f';
const GREEN = '#6fae5c';
const LABEL_FONT = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", sans-serif';

export const PANEL_HEIGHT = 178;

function bezel(g, x, y, r) {
  g.fillStyle = '#202220';
  g.beginPath();
  g.arc(x, y, r + 7, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#5d6057';
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = FACE;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#7b7d74';
  for (const a of [0.78, 2.36, 3.93, 5.5]) {
    g.beginPath();
    g.arc(x + Math.cos(a) * (r + 13), y + Math.sin(a) * (r + 13), 2.2, 0, Math.PI * 2);
    g.fill();
  }
}

/** The cover glass: a faint highlight across the upper left of a dial, as a lamp catches it. */
function glass(g, x, y, r) {
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = 'rgba(255, 246, 225, 0.07)';
  g.beginPath();
  g.ellipse(x - r * 0.35, y - r * 0.45, r * 0.95, r * 0.42, -0.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function ticks(g, x, y, r, from, to, count, major, len = 8) {
  g.strokeStyle = CREAM;
  for (let i = 0; i <= count; i += 1) {
    const a = from + ((to - from) * i) / count;
    const big = i % major === 0;
    g.lineWidth = big ? 2 : 1;
    const inner = r - (big ? len + 3 : len - 2);
    g.beginPath();
    g.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    g.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
    g.stroke();
  }
}

function arc(g, x, y, r, a0, a1, color, width = 4) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.arc(x, y, r, a0, a1);
  g.stroke();
}

function needle(g, x, y, r, angle, width = 3, color = CREAM) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-r * 0.18, -width);
  g.lineTo(r * 0.86, -1);
  g.lineTo(r * 0.92, 0);
  g.lineTo(r * 0.86, 1);
  g.lineTo(-r * 0.18, width);
  g.closePath();
  g.fill();
  g.restore();
  g.fillStyle = '#2b2c29';
  g.beginPath();
  g.arc(x, y, 4, 0, Math.PI * 2);
  g.fill();
}

function caption(g, x, y, text, size = 10, color = DIM) {
  g.fillStyle = color;
  g.font = `600 ${size}px ${LABEL_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x, y);
}

/** A readout plate below a gauge: what it measures and the number, large enough to read shrunk. */
function plate(g, x, y, label, value) {
  g.fillStyle = '#1d1e1b';
  g.fillRect(x - 52, y - 12, 104, 25);
  g.strokeStyle = '#56594f';
  g.lineWidth = 1;
  g.strokeRect(x - 52 + 0.5, y - 12 + 0.5, 103, 24);
  g.font = `600 11px ${LABEL_FONT}`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillStyle = DIM;
  g.fillText(label, x - 46, y + 1);
  g.font = `700 17px ${LABEL_FONT}`;
  g.textAlign = 'right';
  g.fillStyle = CREAM;
  g.fillText(value, x + 46, y + 1);
}

/** The weight-driven stall mark: a red wedge on the dial's rim that walks up as sacks go aboard. */
function stallMark(g, x, y, r, angle, kt) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = RED;
  g.beginPath();
  g.moveTo(r - 2, 0);
  g.lineTo(r - 16, -6);
  g.lineTo(r - 16, 6);
  g.closePath();
  g.fill();
  g.restore();
  g.font = `700 10px ${LABEL_FONT}`;
  g.fillStyle = RED;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(`STALL ${Math.round(kt)}`, x, y + r * 0.62);
}

function airspeed(g, x, y, r, kt, stallKt) {
  bezel(g, x, y, r);
  const a0 = Math.PI * 0.6;
  const span = Math.PI * 1.8;
  const at = (v) => a0 + (clamp(v, 0, 200) / 200) * span;
  arc(g, x, y, r - 4, at(45), at(95), CREAM, 3);
  arc(g, x, y, r - 8, at(55), at(140), GREEN);
  arc(g, x, y, r - 8, at(140), at(167), AMBER);
  arc(g, x, y, r - 8, at(167), at(171), RED, 6);
  ticks(g, x, y, r, a0, a0 + span, 20, 2);
  g.font = `700 11px ${LABEL_FONT}`;
  g.fillStyle = CREAM;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let v = 0; v <= 180; v += 40) g.fillText(String(v), x + Math.cos(at(v)) * (r - 24), y + Math.sin(at(v)) * (r - 24));
  caption(g, x, y + r * (stallKt ? 0.3 : 0.42), 'KNOTS');
  if (stallKt) stallMark(g, x, y, r, at(stallKt), stallKt);
  needle(g, x, y, r, at(kt));
}

function attitude(g, x, y, r, pitch, bank) {
  bezel(g, x, y, r);
  g.save();
  g.beginPath();
  g.arc(x, y, r - 1, 0, Math.PI * 2);
  g.clip();
  g.translate(x, y);
  g.rotate((-bank * Math.PI) / 180);
  const off = clamp(pitch, -30, 30) * (r / 32);
  g.fillStyle = '#3d6c93';
  g.fillRect(-r * 2, -r * 2 + off, r * 4, r * 2);
  g.fillStyle = '#6b4a2e';
  g.fillRect(-r * 2, off, r * 4, r * 2);
  g.strokeStyle = CREAM;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-r * 2, off);
  g.lineTo(r * 2, off);
  g.stroke();
  g.lineWidth = 1;
  for (const p of [-20, -10, 10, 20]) {
    const w = Math.abs(p) === 10 ? r * 0.3 : r * 0.45;
    const py = off - p * (r / 32);
    g.beginPath();
    g.moveTo(-w / 2, py);
    g.lineTo(w / 2, py);
    g.stroke();
  }
  g.restore();
  ticks(g, x, y, r, -Math.PI / 2 - Math.PI / 3, -Math.PI / 2 + Math.PI / 3, 4, 2, 9);
  g.strokeStyle = AMBER;
  g.lineWidth = 3.5;
  g.beginPath();
  g.moveTo(x - r * 0.55, y);
  g.lineTo(x - r * 0.18, y);
  g.lineTo(x - r * 0.1, y + 7);
  g.moveTo(x + r * 0.55, y);
  g.lineTo(x + r * 0.18, y);
  g.lineTo(x + r * 0.1, y + 7);
  g.stroke();
  g.fillStyle = AMBER;
  g.beginPath();
  g.arc(x, y, 3, 0, Math.PI * 2);
  g.fill();
}

function altimeter(g, x, y, r, feet) {
  bezel(g, x, y, r);
  const a0 = -Math.PI / 2;
  ticks(g, x, y, r, a0, a0 + Math.PI * 2, 50, 5);
  g.font = `700 13px ${LABEL_FONT}`;
  g.fillStyle = CREAM;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let d = 0; d < 10; d += 1) {
    const a = a0 + (d / 10) * Math.PI * 2;
    g.fillText(String(d), x + Math.cos(a) * (r - 21), y + Math.sin(a) * (r - 21));
  }
  caption(g, x, y - r * 0.34, 'ALT');
  caption(g, x, y + r * 0.36, '100 FT');
  const f = Math.max(0, feet);
  needle(g, x, y, r * 0.62, a0 + ((f / 10000) % 1) * Math.PI * 2, 4.5, '#d9cfb6');
  needle(g, x, y, r, a0 + ((f / 1000) % 1) * Math.PI * 2, 2.5);
}

function headingIndicator(g, x, y, r, heading, bearing) {
  bezel(g, x, y, r);
  g.save();
  g.translate(x, y);
  g.rotate((-heading * Math.PI) / 180);
  g.strokeStyle = CREAM;
  for (let d = 0; d < 360; d += 5) {
    const big = d % 30 === 0;
    g.lineWidth = big ? 2 : 1;
    const a = (d * Math.PI) / 180 - Math.PI / 2;
    const inner = r - (big ? 11 : d % 10 === 0 ? 8 : 5);
    g.beginPath();
    g.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    g.lineTo(Math.cos(a) * (r - 2), Math.sin(a) * (r - 2));
    g.stroke();
  }
  const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 30) {
    g.save();
    g.rotate((d * Math.PI) / 180);
    g.font = `700 ${names[d] ? 14 : 10}px ${LABEL_FONT}`;
    g.fillStyle = names[d] ? CREAM : DIM;
    g.fillText(names[d] ?? String(d / 10), 0, -r + 22);
    g.restore();
  }
  if (bearing !== null) {
    g.save();
    g.rotate((bearing * Math.PI) / 180);
    g.fillStyle = AMBER;
    g.beginPath();
    g.moveTo(0, -r + 3);
    g.lineTo(-6, -r + 14);
    g.lineTo(6, -r + 14);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.restore();
  g.strokeStyle = AMBER;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, y - r * 0.5);
  g.lineTo(x, y + r * 0.35);
  g.moveTo(x - r * 0.3, y - r * 0.08);
  g.lineTo(x + r * 0.3, y - r * 0.08);
  g.moveTo(x - r * 0.12, y + r * 0.3);
  g.lineTo(x + r * 0.12, y + r * 0.3);
  g.stroke();
  g.fillStyle = AMBER;
  g.beginPath();
  g.moveTo(x, y - r + 1);
  g.lineTo(x - 5, y - r - 6);
  g.lineTo(x + 5, y - r - 6);
  g.fill();
}

function verticalSpeed(g, x, y, r, fpm) {
  bezel(g, x, y, r);
  const at = (v) => Math.PI + (clamp(v, -2000, 2000) / 2000) * Math.PI * 0.85;
  ticks(g, x, y, r, at(-2000), at(2000), 20, 5);
  g.font = `700 12px ${LABEL_FONT}`;
  g.fillStyle = CREAM;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const v of [-2000, -1000, 0, 1000, 2000]) {
    const a = at(v);
    g.fillText(String(Math.abs(v / 1000)), x + Math.cos(a) * (r - 22), y + Math.sin(a) * (r - 22));
  }
  caption(g, x + r * 0.15, y - r * 0.4, 'UP');
  caption(g, x + r * 0.15, y + r * 0.4, 'DOWN');
  caption(g, x + r * 0.38, y, '1000 FPM', 8);
  needle(g, x, y, r, at(fpm));
}

function fuelGauge(g, x, y, r, litres, cap, rpm) {
  bezel(g, x, y, r);
  const a0 = Math.PI * 0.8;
  const span = Math.PI * 1.4;
  const at = (v) => a0 + (clamp(v, 0, 80) / 80) * span;
  arc(g, x, y, r - 7, at(0), at(10), RED, 5);
  ticks(g, x, y, r, a0, a0 + span, 16, 4);
  g.font = `700 11px ${LABEL_FONT}`;
  g.fillStyle = CREAM;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const v of [0, 20, 40, 60, 80]) g.fillText(String(v), x + Math.cos(at(v)) * (r - 22), y + Math.sin(at(v)) * (r - 22));
  caption(g, x, y + r * 0.25, 'FUEL  L');
  caption(g, x, y + r * 0.5, `${Math.round(rpm)} RPM`, 10, CREAM);
  needle(g, x, y, r, at(litres));
}

function lamp(g, x, y, label, on, color) {
  g.fillStyle = on ? color : '#2a2b27';
  g.fillRect(x, y, 62, 18);
  g.strokeStyle = '#55584f';
  g.strokeRect(x + 0.5, y + 0.5, 61, 17);
  g.font = `700 10px ${LABEL_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = on ? '#1a1206' : '#6e6d63';
  g.fillText(label, x + 31, y + 9.5);
}

function throttleQuadrant(g, x, y, throttle, flap) {
  g.fillStyle = '#23241f';
  g.fillRect(x, y, 30, 118);
  g.fillStyle = '#121310';
  g.fillRect(x + 12, y + 8, 6, 102);
  const ky = y + 10 + (1 - throttle) * 92;
  g.fillStyle = '#1b1b1a';
  g.fillRect(x + 3, ky - 6, 24, 14);
  g.fillStyle = '#d8d1bf';
  g.fillRect(x + 5, ky - 4, 20, 10);
  caption(g, x + 15, y + 128, `THR ${Math.round(throttle * 100)}%`, 11, CREAM);
  const fx = x + 44;
  g.fillStyle = '#23241f';
  g.fillRect(fx, y, 30, 118);
  for (let i = 0; i < 3; i += 1) {
    const sy = y + 18 + i * 40;
    g.fillStyle = i === flap ? AMBER : '#4a4c45';
    g.fillRect(fx + 6, sy - 6, 18, 12);
  }
  caption(g, fx + 15, y + 128, `FLAP ${[0, 20, 40][flap]}°`, 11, CREAM);
}

/** Paint the whole panel along the bottom of a `w` by `h` overlay. */
export function drawPanel(g, w, h, state, extra) {
  const t = state.tel;
  const top = h - PANEL_HEIGHT;
  g.fillStyle = PANEL;
  g.fillRect(0, top, w, PANEL_HEIGHT);
  g.fillStyle = PANEL_EDGE;
  g.fillRect(0, top, w, 5);
  g.fillStyle = '#4a4d44';
  g.fillRect(0, top + 5, w, 1);

  const r = 54;
  const gap = 132;
  const n = 6;
  const startX = w / 2 - (gap * (n - 1)) / 2;
  const gy = top + 72;
  const kt = t.ias * MS_TO_KT;
  const ft = t.alt * M_TO_FT;
  const fpm = t.vs * MS_TO_FPM;
  airspeed(g, startX, gy, r, kt, extra.stallKt);
  attitude(g, startX + gap, gy, r, t.pitch, t.bank);
  altimeter(g, startX + gap * 2, gy, r, ft);
  headingIndicator(g, startX + gap * 3, gy, r, t.heading, extra.bearing);
  verticalSpeed(g, startX + gap * 4, gy, r, fpm);
  fuelGauge(g, startX + gap * 5, gy, r, state.fuel, state.fuelCap, t.rpm);
  for (let i = 0; i < n; i += 1) glass(g, startX + gap * i, gy, r);
  const py = top + 155;
  plate(g, startX, py, 'IAS', `${Math.round(kt)} KT`);
  plate(g, startX + gap, py, 'BANK', `${Math.round(t.bank)}°`);
  plate(g, startX + gap * 2, py, 'ALT', `${Math.round(ft).toLocaleString('en-US')} FT`);
  plate(g, startX + gap * 3, py, 'HDG', `${String(Math.round(t.heading) % 360).padStart(3, '0')}°`);
  plate(g, startX + gap * 4, py, 'V/S', `${fpm >= 0 ? '+' : '−'}${Math.abs(Math.round(fpm / 10) * 10)}`);
  plate(g, startX + gap * 5, py, 'FUEL', `${state.fuel.toFixed(1)} L`);

  const rightX = startX + gap * 5 + 86;
  if (rightX + 160 < w) {
    throttleQuadrant(g, rightX, top + 18, state.throttle, state.flap);
    const lx = rightX + 90;
    lamp(g, lx, top + 16, 'STALL', state.stalled, RED);
    lamp(g, lx, top + 37, 'TERRAIN', state.terrainWarn, RED);
    lamp(g, lx, top + 58, 'LOW FUEL', state.fuel < 8, AMBER);
    lamp(g, lx, top + 79, 'BRAKES', state.braking && state.onGround, AMBER);
    lamp(g, lx, top + 100, 'ON SKIS', state.onGround, GREEN);
    caption(g, lx + 31, top + 124, `DAMAGE ${Math.round(state.damage)}%`, 11, state.damage > 30 ? AMBER : CREAM);
    g.fillStyle = '#1d1e1b';
    g.fillRect(lx, top + 134, 62, 8);
    g.fillStyle = state.damage > 30 ? RED : AMBER;
    g.fillRect(lx, top + 134, 62 * clamp(state.damage / 100, 0, 1), 8);
  }
  const leftX = startX - 92 - 120;
  if (leftX > 8) {
    caption(g, leftX + 60, top + 24, 'WIND', 11);
    g.save();
    g.translate(leftX + 60, top + 66);
    g.strokeStyle = '#5d6057';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(0, 0, 28, 0, Math.PI * 2);
    g.stroke();
    g.rotate((((WIND.fromDeg + 180 - t.heading) % 360) * Math.PI) / 180);
    g.strokeStyle = CREAM;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 20);
    g.lineTo(0, -18);
    g.moveTo(-7, -9);
    g.lineTo(0, -19);
    g.lineTo(7, -9);
    g.stroke();
    g.restore();
    caption(g, leftX + 60, top + 108, `${WIND.fromDeg}° / ${Math.round(WIND.speed * MS_TO_KT)} KT`, 12, CREAM);
    const s = Math.floor(extra.clock);
    caption(g, leftX + 60, top + 128, `CLOCK ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, 12, CREAM);
    if (extra.grossKg) {
      caption(g, leftX + 60, top + 148, 'GROSS WEIGHT', 10);
      caption(g, leftX + 60, top + 166, `${Math.round(extra.grossKg).toLocaleString('en-US')} KG`, 17, extra.sacks > 8 ? AMBER : CREAM);
    }
  }
  return AIRFRAME;
}
