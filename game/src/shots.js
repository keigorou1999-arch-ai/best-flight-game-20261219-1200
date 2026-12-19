// The screenshot scenes behind ?shot=approach|gates|drop|debrief|board. Each sets a real sortie
// to a moment of a real flight (the same flight model, referee, HUD and camera the game uses),
// renders it once and sets window.__shotReady, so a headless browser can take the picture and
// the same URL always gives the same frame.
import * as THREE from '../vendor/three.module.min.js';
import { placeInAir, placeOnRunway, readInstruments, stallSpeedKt } from './flight.js';
import { createSortie } from './sortie.js';
import { drawFlightHud } from './hud.js';
import { drawBoard, drawDebrief } from './screens.js';
import { DROP_ZONE, SURVEY_GATES, fieldById, headingVector } from './places.js';

const RAD = Math.PI / 180;

function headingBetween(a, b) {
  return ((Math.atan2(b.x - a.x, -(b.z - a.z)) / RAD) + 360) % 360;
}

function approach(world) {
  // The cover: a heavy load (10 of 12 sacks) on short final, the stall mark pushed up the dial.
  const s = createSortie(world, 0, 10);
  const f = fieldById('kvitness');
  const d = headingVector(f.heading);
  // In the flare, 70 m past the threshold and 2.5 m up: the low sun lays the shadow beside the skis.
  const back = f.length / 2 - 70;
  const x = f.x - d.x * back;
  const z = f.z - d.z * back;
  placeInAir(s.state, x, f.elev + 1.55 + 2.5, z, f.heading - 2, 29, -3, 5);
  s.state.vel.y = -0.9;
  s.state.throttle = 0.34;
  s.state.power = 0.34;
  s.setFlaps(1);
  s.state.flap = 1;
  s.state.fuel = 16.4;
  s.referee.r.time = 251;
  s.referee.r.log.push({ t: 4, text: 'Airborne at 61 kt.' });
  s.notices.push({ text: `10 SACKS ABOARD · +600 KR · STALLS AT ${Math.round(stallSpeedKt(s.state, 1))} KT`, tone: 'warn', until: 999 });
  return s;
}

function gates(world) {
  const s = createSortie(world, 2);
  const a = SURVEY_GATES[1];
  const b = SURVEY_GATES[2];
  const h = headingBetween(a, b);
  const d = headingVector(h);
  placeInAir(s.state, b.x - d.x * 210, b.y + 3, b.z - d.z * 210, h + 3, 51, 14, 1);
  s.state.vel.y = -0.8;
  s.state.fuel = 9.6;
  s.state.throttle = 0.7;
  s.state.power = 0.7;
  Object.assign(s.referee.r, { gateIndex: 2, gatesHit: 2, time: 41, bonus: 160 });
  world.gates.show(2, true);
  s.notices.push({ text: 'GATE 2 OF 8', tone: 'info', until: 99 });
  return s;
}

function drop(world) {
  const s = createSortie(world, 1);
  const t0 = DROP_ZONE.targets[0];
  placeInAir(s.state, t0.x - 260, DROP_ZONE.elev + 46, t0.z - 30, 84, 33, 6, 3);
  s.state.vel.y = -0.5;
  s.setFlaps(1);
  s.state.flap = 1;
  s.state.throttle = 0.45;
  s.state.power = 0.45;
  s.state.fuel = 12.4;
  const r = s.referee.r;
  r.cratesLeft = 1;
  r.time = 96;
  r.drops.push({ distance: 7, grade: 'BULLSEYE', points: 250 });
  r.bonus = 250;
  world.crates.placeResting(DROP_ZONE.targets[0].x + 5, DROP_ZONE.targets[0].z - 4);
  world.crates.placeFalling(new THREE.Vector3(t0.x - 150, DROP_ZONE.elev + 26, t0.z - 27));
  s.notices.push({ text: 'CRATE 1: 7 m — BULLSEYE', tone: 'info', until: 999 });
  return s;
}

function debrief(world) {
  const s = createSortie(world, 0);
  const f = fieldById('kvitness');
  placeOnRunway(s.state, f, world.terrain, 40);
  s.state.fuel = 15.8;
  s.state.throttle = 0.08;
  s.state.power = 0.08;
  const r = s.referee.r;
  Object.assign(r, { status: 'success', time: 274, bonus: 300, index: 1 });
  r.log.push(
    { t: 4, text: 'Airborne at 61 kt.' },
    { t: 252, text: 'Touched down on Kvitness Station: 186 ft/min, 63 kt, 1.8 m left of centre — GREASED.' },
    { t: 272, text: 'Stopped at Kvitness Station after a greased landing.' },
  );
  return s;
}

/** Stage `name`, render it and flag it ready for the screenshot. */
export function stageShot(name, ctx) {
  const { world, rig, g } = ctx;
  const { width, height } = ctx.size();
  const idle = { pitch: 0, roll: 0, yaw: 0 };
  const finish = () => {
    window.__shotReady = true;
    document.title += ' · ready';
  };
  if (name === 'board') {
    const last = {
      title: 'Fjord Survey',
      ok: false,
      headline: 'SORTIE LOST',
      lines: ['Right wingtip struck the ground at 74 kt', 'Gates: 5 flown, 1 missed in 97 s'],
    };
    drawBoard(g, width, height, ctx.chart, 0, { mail: 2393, serum: 1665, survey: 1760 }, last, [9, 2, 2, 2]);
    finish();
    return;
  }
  const scenes = { approach, gates, drop, debrief };
  const s = (scenes[name] ?? approach)(world);
  readInstruments(s.state, world.terrain);
  ctx.syncModel(s.state, name === 'gates' ? { pitch: 0.3, roll: 0.4, yaw: 0 } : idle, 0.37);
  rig.snap(s.state);
  if (name === 'drop') {
    const cam = rig.camera;
    const d = headingVector(84);
    cam.position.set(s.state.pos.x - d.x * 30, s.state.pos.y + 16, s.state.pos.z - d.z * 30);
    cam.lookAt(s.state.pos.x + d.x * 80, s.state.pos.y - 34, s.state.pos.z + d.z * 80);
  }
  if (name === 'approach') {
    // A chase view raised and set a little right of the tail, so the strip shows past the wing.
    const cam = rig.camera;
    const f = fieldById('kvitness');
    const d = headingVector(f.heading);
    const st = s.state.pos;
    cam.position.set(st.x - d.x * 20 - d.z * 7, st.y + 6.5, st.z - d.z * 20 + d.x * 7);
    cam.lookAt(st.x + d.x * 120 + d.z * 4, st.y - 12, st.z + d.z * 120 - d.x * 4);
  }
  if (name === 'debrief') {
    rig.update(s.state, 3.4, true);
    rig.camera.setViewOffset(width, height, width * 0.2, 0, width, height);
  }
  rig.camera.updateMatrixWorld();
  ctx.render();
  if (name === 'debrief') drawDebrief(g, width, height, s.mission, s.referee, s.referee.paySheet(s.state));
  else drawFlightHud(g, width, height, s, rig.camera);
  finish();
}
