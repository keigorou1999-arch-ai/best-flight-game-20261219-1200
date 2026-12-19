// The Tern K-2's flight model, stepped at 120 Hz: thrust from a propeller that loses bite with
// speed, lift from angle of attack with a real stall past 15 degrees, drag that grows with lift
// and flaps, a steady north-westerly wind, rate-command controls that soften as the airspeed
// falls, and skis that slide on packed snow. Touchdowns are judged by sink rate, bank and
// pitch; terrain, water and wingtip strikes end the sortie with the reason spelled out.
import * as THREE from '../vendor/three.module.min.js';
import { AIRFRAME as AF, CARGO, CRASH_BANK_DEG, CRASH_PITCH_DEG, G, GROUND, LANDING_GRADES, MAX_TOUCHDOWN_KT, MS_TO_FPM, MS_TO_KT, WIND } from './config.js';
import { clamp, smoothstep } from './noise.js';
import { fieldUnder, headingVector, runwayFrame } from './places.js';

const RAD = 180 / Math.PI;
const fwd = new THREE.Vector3();
const up = new THREE.Vector3();
const right = new THREE.Vector3();
const air = new THREE.Vector3();
const force = new THREE.Vector3();
const tmp = new THREE.Vector3();
const spin = new THREE.Quaternion();
const axis = new THREE.Vector3();
const euler = new THREE.Euler(0, 0, 0, 'YXZ');

/** The wind as a velocity: it blows toward the opposite of where it comes from. */
export function windVector() {
  const d = headingVector(WIND.fromDeg + 180);
  return new THREE.Vector3(d.x * WIND.speed, 0, d.z * WIND.speed);
}
const wind = windVector();

/** All-up weight in kilograms: airframe, pilot, payload and the fuel still in the tanks. */
export function grossMass(state) {
  return AF.emptyMass + state.payloadKg + state.fuel * CARGO.fuelKgPerL;
}

/** Wings-level stall speed in knots at `state`'s weight and flap setting (or at `flap`). */
export function stallSpeedKt(state, flap = state.flap) {
  const clPeak = AF.clMax + 0.38 * AF.flapSteps[flap];
  return Math.sqrt((2 * grossMass(state) * G) / (AF.airDensity * AF.wingArea * clPeak)) * MS_TO_KT;
}

/** A fresh aircraft state; `placeOnRunway` or `placeInAir` puts it somewhere. */
export function createAircraftState() {
  return {
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    rates: { pitch: 0, yaw: 0, roll: 0 },
    throttle: 0,
    power: 0,
    flap: 0,
    fuel: 60,
    fuelCap: 150,
    damage: 0,
    onGround: false,
    braking: false,
    engineOn: true,
    crashed: false,
    crashReason: '',
    stalled: false,
    terrainWarn: false,
    cargo: 0,
    /** Mail sacks, crates and passengers aboard, in kilograms (fuel is counted separately). */
    payloadKg: 0,
    tel: { ias: 0, gs: 0, alt: 0, agl: 0, heading: 0, pitch: 0, bank: 0, vs: 0, alpha: 0, rpm: 0 },
  };
}

/** Sit the aircraft on `field`'s threshold, lined up for take-off, engine at idle. */
export function placeOnRunway(state, field, terrain, alongFromCentre = -field.length / 2 + 40) {
  const d = headingVector(field.heading);
  const x = field.x + d.x * alongFromCentre;
  const z = field.z + d.z * alongFromCentre;
  state.pos.set(x, terrain.surfaceAt(x, z).height + AF.gearHeight, z);
  state.vel.set(0, 0, 0);
  euler.set(GROUND.restPitch, -(field.heading / RAD), 0);
  state.quat.setFromEuler(euler);
  state.onGround = true;
  state.throttle = 0;
  state.power = 0.05;
}

/** Put the aircraft in level flight at (x, y, z) on `heading` at `speed` m/s. */
export function placeInAir(state, x, y, z, heading, speed, bankDeg = 0, pitchDeg = 2) {
  const d = headingVector(heading);
  state.pos.set(x, y, z);
  state.vel.set(d.x * speed, 0, d.z * speed);
  euler.set(pitchDeg / RAD, -(heading / RAD), -bankDeg / RAD);
  state.quat.setFromEuler(euler);
  state.onGround = false;
  state.throttle = 0.62;
  state.power = 0.62;
}

function axes(state) {
  fwd.set(0, 0, -1).applyQuaternion(state.quat);
  up.set(0, 1, 0).applyQuaternion(state.quat);
  right.set(1, 0, 0).applyQuaternion(state.quat);
}

/** Fill state.tel with what the instruments show. */
export function readInstruments(state, terrain) {
  axes(state);
  air.copy(state.vel).sub(wind);
  const t = state.tel;
  t.ias = state.onGround && state.vel.lengthSq() < 0.01 ? 0 : Math.max(0, air.dot(fwd));
  t.gs = Math.hypot(state.vel.x, state.vel.z);
  t.alt = state.pos.y;
  t.agl = state.pos.y - AF.gearHeight - terrain.surfaceAt(state.pos.x, state.pos.z).height;
  t.heading = (Math.atan2(fwd.x, -fwd.z) * RAD + 360) % 360;
  t.pitch = Math.asin(clamp(fwd.y, -1, 1)) * RAD;
  t.bank = Math.atan2(-right.y, up.y) * RAD;
  t.vs = state.vel.y;
  t.rpm = state.engineOn ? 650 + 1950 * state.power : Math.min(900, t.ias * 14);
  return t;
}

function crash(state, reason, events) {
  state.crashed = true;
  state.crashReason = reason;
  state.vel.set(0, 0, 0);
  state.damage = 100;
  events.push({ type: 'crash', reason });
}

/** Judge the moment the skis meet the ground; returns false when it was a crash. */
function judgeTouchdown(state, terrain, surface, events) {
  const t = readInstruments(state, terrain);
  const fpm = Math.max(0, -state.vel.y * MS_TO_FPM);
  const kt = t.gs * MS_TO_KT;
  if (surface.water) {
    crash(state, `Ditched in the sea at ${Math.round(kt)} kt`, events);
    return false;
  }
  if (fpm > LANDING_GRADES[LANDING_GRADES.length - 1].maxFpm) {
    crash(state, `Hit the ground sinking ${Math.round(fpm)} ft/min`, events);
    return false;
  }
  if (Math.abs(t.bank) > CRASH_BANK_DEG) {
    crash(state, `Caught a wingtip at ${Math.round(Math.abs(t.bank))}° of bank`, events);
    return false;
  }
  if (t.pitch < CRASH_PITCH_DEG) {
    crash(state, `Nosed in ${Math.round(-t.pitch)}° nose-down at ${Math.round(kt)} kt`, events);
    return false;
  }
  const field = fieldUnder(state.pos.x, state.pos.z);
  const slope = terrain.slopeAt(state.pos.x, state.pos.z);
  if (!field && slope > 0.2) {
    crash(state, `Landed on a ${Math.round(Math.atan(slope) * RAD)}° slope at ${Math.round(kt)} kt`, events);
    return false;
  }
  const limit = field ? MAX_TOUCHDOWN_KT.strip : MAX_TOUCHDOWN_KT.open;
  if (kt > limit) {
    crash(state, `Skis dug in touching down at ${Math.round(kt)} kt${field ? '' : ' on open snow'}`, events);
    return false;
  }
  const band = LANDING_GRADES.find((g) => fpm <= g.maxFpm);
  state.damage = Math.min(99, state.damage + band.damage + (field ? 0 : 12));
  const frame = field ? runwayFrame(field, state.pos.x, state.pos.z) : null;
  events.push({
    type: 'touchdown',
    field: field ? field.id : null,
    grade: field ? band.grade : 'OFF-FIELD',
    bonus: field ? band.bonus : 0,
    fpm: Math.round(fpm),
    kt: Math.round(kt),
    across: frame ? frame.across : 0,
    fromThreshold: frame ? frame.along + field.length / 2 : 0,
  });
  return true;
}

function stepGround(state, cmd, terrain, surface, dt, events) {
  // The skis hold the aircraft up; lift greater than its weight lets it rise off them.
  if (state.pos.y < surface.height + AF.gearHeight) state.pos.y = surface.height + AF.gearHeight;
  if (state.vel.y < 0) state.vel.y = 0;
  axes(state);
  const flatFwd = tmp.set(fwd.x, 0, fwd.z).normalize();
  const along = state.vel.x * flatFwd.x + state.vel.z * flatFwd.z;
  const lateralX = state.vel.x - flatFwd.x * along;
  const lateralZ = state.vel.z - flatFwd.z * along;
  const grip = Math.exp(-GROUND.sideGrip * dt * 4);
  const mu = state.braking ? GROUND.braking : GROUND.rolling;
  const slowed = Math.sign(along) * Math.max(0, Math.abs(along) - mu * G * dt);
  const sideways = Math.hypot(lateralX, lateralZ) < 0.15 ? 0 : grip;
  state.vel.x = flatFwd.x * slowed + lateralX * sideways;
  state.vel.z = flatFwd.z * slowed + lateralZ * sideways;

  const heading = Math.atan2(fwd.x, -fwd.z);
  const speed = Math.abs(slowed);
  const steer = cmd.yaw * 0.55 * clamp(speed / 6, 0, 1) + cmd.roll * 0.12 * clamp(speed / 6, 0, 1);
  let pitch = Math.asin(clamp(fwd.y, -1, 1));
  // The tail ski lifts and the nose comes up once the wing has 43 kt of air over it.
  const rotate = cmd.pitch > 0 && state.tel.ias > 22 ? cmd.pitch * 0.4 * dt : 0;
  pitch = clamp(pitch + rotate - (pitch - GROUND.restPitch) * dt * 1.5 * (rotate ? 0 : 1), GROUND.restPitch, 0.24);
  euler.set(pitch, -(heading + steer * dt), 0);
  state.quat.setFromEuler(euler);
  state.rates.roll = 0;
  state.rates.yaw = 0;

  const field = fieldUnder(state.pos.x, state.pos.z);
  if (surface.water) crash(state, `Slid off the ice into the sea`, events);
  else if (!field && speed > 9 && terrain.slopeAt(state.pos.x, state.pos.z) > 0.26) crash(state, `Ran off the strip into rocks at ${Math.round(speed * MS_TO_KT)} kt`, events);
}

function checkStrikes(state, terrain, events) {
  const kt = Math.round(state.vel.length() * MS_TO_KT);
  for (const side of [-1, 1]) {
    tmp.copy(state.pos).addScaledVector(right, side * AF.halfSpan).addScaledVector(up, 0.9);
    const s = terrain.surfaceAt(tmp.x, tmp.z);
    if (tmp.y < s.height) {
      crash(state, s.water ? `Dug a wingtip into the sea at ${kt} kt` : `${side < 0 ? 'Left' : 'Right'} wingtip struck the ground at ${kt} kt`, events);
      return;
    }
  }
  tmp.copy(state.pos).addScaledVector(fwd, 4.4);
  const nose = terrain.surfaceAt(tmp.x, tmp.z);
  if (tmp.y < nose.height + 0.3) crash(state, nose.water ? `Flew into the sea at ${kt} kt` : `Flew into rising ground at ${kt} kt`, events);
}

/**
 * Advance the aircraft by `dt` seconds under `cmd` ({ pitch, roll, yaw } in -1..1, throttle
 * 0..1, brake), returning the events of this step (touchdown, liftoff, crash, stall, fuelOut).
 */
export function stepFlight(state, cmd, terrain, dt) {
  const events = [];
  if (state.crashed) return events;
  axes(state);

  state.throttle = cmd.throttle;
  state.braking = cmd.brake;
  state.flap = cmd.flap;
  const target = state.engineOn ? state.throttle : 0;
  state.power += (target - state.power) * Math.min(1, dt * 1.8);
  if (state.engineOn) {
    state.fuel -= (AF.fuelBurnIdle + (AF.fuelBurnFull - AF.fuelBurnIdle) * state.power) * dt;
    if (state.fuel <= 0) {
      state.fuel = 0;
      state.engineOn = false;
      events.push({ type: 'fuelOut' });
    }
  }

  air.copy(state.vel).sub(wind);
  const V = air.length();
  const u = air.dot(fwd);
  const w = air.dot(up);
  const s = air.dot(right);
  const alpha = Math.atan2(-w, Math.max(u, 1));
  const beta = Math.atan2(s, Math.max(u, 1));
  const flap = AF.flapSteps[state.flap];
  const stallAlpha = AF.stallAlpha + 0.02 * flap;
  const clPeak = AF.clMax + 0.38 * flap;
  let cl = AF.cl0 + 0.32 * flap + AF.clSlope * alpha;
  const wasStalled = state.stalled;
  state.stalled = alpha > stallAlpha && V > 8 && !state.onGround;
  if (alpha > stallAlpha) cl = clPeak * (1 - 0.55 * smoothstep(stallAlpha, stallAlpha + 0.18, alpha));
  cl = clamp(cl, -0.9, clPeak);
  if (state.stalled && !wasStalled) events.push({ type: 'stall' });

  const qbar = 0.5 * AF.airDensity * V * V;
  const mass = grossMass(state);
  force.set(0, -mass * G, 0);
  if (V > 0.5) {
    const airDir = tmp.copy(air).divideScalar(V);
    const liftDir = new THREE.Vector3().crossVectors(right, airDir).normalize();
    force.addScaledVector(liftDir, qbar * AF.wingArea * cl);
    const cd = AF.cd0 + 0.045 * flap + AF.inducedK * cl * cl + state.damage * 0.0004;
    force.addScaledVector(airDir, -qbar * AF.wingArea * cd);
    force.addScaledVector(right, -qbar * AF.wingArea * 0.5 * beta * AF.sideForce);
  }
  const bite = Math.max(0.3, 1 - Math.max(0, u) / 118);
  force.addScaledVector(fwd, state.power * AF.maxThrust * bite * (state.engineOn ? 1 : 0));
  state.vel.addScaledVector(force, dt / mass);

  if (!state.onGround) {
    const auth = clamp(V / 42, 0.35, 1.2) * (1 - state.damage / 260);
    const lag = 1 - Math.exp(-dt * 7);
    state.rates.pitch += (cmd.pitch * AF.pitchRate * auth - state.rates.pitch) * lag;
    state.rates.roll += (cmd.roll * AF.rollRate * auth - state.rates.roll) * lag;
    state.rates.yaw += (cmd.yaw * AF.yawRate * auth - state.rates.yaw) * lag;
    const sf = clamp(V / 40, 0, 1.3);
    const bank = Math.atan2(-right.y, up.y);
    const turn = (G * Math.tan(clamp(bank, -1.3, 1.3))) / Math.max(V, 22);
    let pitchRate = state.rates.pitch - (alpha - 0.06) * 0.18 * sf + turn * Math.sin(bank) * 0.95;
    if (alpha > stallAlpha) pitchRate -= (alpha - stallAlpha) * 6;
    const yawRate = state.rates.yaw + beta * 2.4 * sf + turn * Math.cos(bank) * 0.85;
    // Hands off, the K-2's dihedral rolls it gently back toward wings level.
    let rollRate = state.rates.roll - (Math.abs(cmd.roll) < 0.05 ? bank * 0.3 * sf : 0);
    if (state.stalled) rollRate += Math.sin(performance.now() * 0.0031) * 0.5;
    axis.set(pitchRate, -yawRate, -rollRate);
    const mag = axis.length();
    if (mag > 1e-6) {
      spin.setFromAxisAngle(axis.divideScalar(mag), mag * dt);
      state.quat.multiply(spin).normalize();
    }
    if (V > AF.vne) state.damage = Math.min(99, state.damage + 7 * dt);
  }

  state.pos.addScaledVector(state.vel, dt);
  const surface = terrain.surfaceAt(state.pos.x, state.pos.z);
  const skis = state.pos.y - AF.gearHeight;
  if (!state.onGround && skis <= surface.height) {
    if (!judgeTouchdown(state, terrain, surface, events)) return events;
    state.onGround = true;
  }
  if (state.onGround) {
    if (skis > surface.height + 0.35 && state.vel.y > 0.2) {
      state.onGround = false;
      events.push({ type: 'liftoff' });
    } else stepGround(state, cmd, terrain, surface, dt, events);
  } else {
    axes(state);
    checkStrikes(state, terrain, events);
  }
  if (state.damage >= 99 && !state.crashed) crash(state, 'The airframe failed from accumulated damage', events);
  state.tel.alpha = alpha;
  return events;
}
