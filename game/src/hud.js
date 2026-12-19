// The in-flight overlay, put together each frame from its parts: the instrument panel along
// the bottom, the dispatch slip, the objective marker projected from the 3D world, the
// notices and the touchdown slip.
import * as THREE from '../vendor/three.module.min.js';
import { CARGO } from './config.js';
import { grossMass, stallSpeedKt } from './flight.js';
import { drawPanel } from './instruments.js';
import { drawDispatch, drawMarker, drawNotice, drawTouchdown, routeLines } from './overlay.js';

const projected = new THREE.Vector3();

function objectiveText(sortie) {
  const o = sortie.referee.objective();
  const r = sortie.referee.r;
  if (!o) return r.status === 'success' ? 'Sortie complete.' : r.failReason;
  if (o.type === 'gates') return `${o.label}: next is gate ${r.gateIndex + 1}, ${r.gatesHit} flown, ${r.gatesMissed} missed.`;
  if (o.type === 'drop') return `${o.label}: ${r.cratesLeft} aboard, ${r.drops.length} down.`;
  return `${o.label} (${r.index + 1} of ${sortie.mission.objectives.length}).`;
}

/** Paint the whole flight HUD for `sortie` seen through `camera` on a `w` by `h` overlay. */
export function drawFlightHud(g, w, h, sortie, camera, options = {}) {
  const state = sortie.state;
  const target = sortie.referee.target();
  let bearing = null;
  let screen = null;
  let metres = 0;
  if (target) {
    const dx = target.x - state.pos.x;
    const dz = target.z - state.pos.z;
    metres = Math.hypot(dx, dz, target.y - state.pos.y);
    bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
    projected.set(target.x, target.y, target.z).project(camera);
    screen = { x: (projected.x * 0.5 + 0.5) * w, y: (-projected.y * 0.5 + 0.5) * h, z: projected.z };
  }
  if (!options.hideMarker && target) drawMarker(g, w, h, screen, target.name, metres);
  const lines = routeLines(state, target, sortie.burnRate());
  const r = sortie.referee.r;
  if (sortie.mission.timeLimit) lines.push(`Clock ${Math.floor(r.time)} s of ${sortie.mission.timeLimit} s`);
  const stallKt = stallSpeedKt(state);
  lines.push(`Load ${sortie.sacks} sacks (+${sortie.sacks * CARGO.sackPay} kr) · stall ${Math.round(stallKt)} kt`);
  drawDispatch(g, { title: sortie.mission.title, objective: objectiveText(sortie), lines });
  const td = sortie.touchdown;
  if (td) drawTouchdown(g, w, td, td.name);
  const latest = sortie.notices[sortie.notices.length - 1];
  if (latest) drawNotice(g, w, latest.text, latest.tone);
  drawPanel(g, w, h, state, { bearing, clock: r.time, stallKt, grossKg: grossMass(state), sacks: sortie.sacks });
}
