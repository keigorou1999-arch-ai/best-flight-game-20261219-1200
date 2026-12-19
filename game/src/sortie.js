// One flight from start to debrief: it owns the aircraft state and its payload (mail sacks,
// crates, the medevac patient), the referee and the crates,
// steps the flight model at 120 Hz, feeds the referee the flight's events, and keeps the
// notices and the last touchdown slip the HUD shows.
import { AIRFRAME, CARGO, STEP } from './config.js';
import { createAircraftState, placeInAir, placeOnRunway, readInstruments, stepFlight } from './flight.js';
import { createReferee, MISSIONS } from './missions.js';
import { fieldById } from './places.js';

/** Fly MISSIONS[index] with `sacks` mail sacks aboard (the mission's default when left out). */
export function createSortie(world, index, sacks = MISSIONS[index].sacks) {
  const mission = MISSIONS[index];
  const state = createAircraftState();
  const referee = createReferee(mission, sacks);
  if (mission.start.field) placeOnRunway(state, fieldById(mission.start.field), world.terrain);
  else {
    const a = mission.start.air;
    placeInAir(state, a.x, a.y, a.z, a.heading, a.speed);
  }
  state.fuel = mission.fuel;
  state.fuelCap = 80;
  state.cargo = mission.crates ?? 0;
  state.payloadKg = sacks * CARGO.sackKg + state.cargo * CARGO.crateKg;
  let patientAboard = false;
  readInstruments(state, world.terrain);
  world.crates.clear();
  world.gates.show(0, mission.objectives.some((o) => o.type === 'gates'));

  const notices = [];
  let touchdown = null;
  let accumulator = 0;
  let flapIndex = 0;
  const prev = state.pos.clone();

  function notice(text, tone = 'info', seconds = 2.4) {
    notices.push({ text, tone, until: referee.r.time + seconds });
  }

  function handle(events) {
    for (const e of events) {
      if (e.type === 'touchdown') {
        touchdown = { ...e, until: referee.r.time + 9, name: e.field ? fieldById(e.field).name : 'Open snow' };
        world.audio.thump(e.fpm / 900, false);
      } else if (e.type === 'crash') {
        world.audio.thump(1, true);
      } else if (e.type === 'stall') notice('STALL — lower the nose', 'warn', 1.6);
      else if (e.type === 'fuelOut') notice('ENGINE STOPPED — FUEL EXHAUSTED', 'warn', 5);
    }
  }

  /** Advance by a frame of `frameDt` seconds under the input's `controls`. */
  function frame(frameDt, controls) {
    accumulator += frameDt;
    const cmd = { ...controls, flap: flapIndex };
    while (accumulator >= STEP) {
      accumulator -= STEP;
      prev.copy(state.pos);
      const events = stepFlight(state, cmd, world.terrain, STEP);
      readInstruments(state, world.terrain);
      handle(events);
      const gateBefore = referee.r.gateIndex;
      const missedBefore = referee.r.gatesMissed;
      referee.onEvents(events, state);
      referee.tick(state, prev, STEP);
      if (mission.id === 'medevac' && !patientAboard && referee.r.index >= 1) {
        patientAboard = true;
        state.payloadKg += CARGO.patientKg;
        notice(`PATIENT ABOARD — +${CARGO.patientKg} KG`, 'info', 2.6);
      }
      if (referee.r.gateIndex !== gateBefore) {
        world.gates.show(referee.r.gateIndex, true);
        notice(referee.r.gatesMissed > missedBefore ? `MISSED GATE ${gateBefore + 1}` : `GATE ${gateBefore + 1} OF 8`, referee.r.gatesMissed > missedBefore ? 'warn' : 'info', 1.6);
      }
      world.crates.step(STEP, (x, z) => {
        const result = referee.crateLanded(x, z);
        notice(`CRATE ${referee.r.drops.length}: ${Math.round(result.distance)} m — ${result.grade}`, result.grade === 'MISSED' ? 'warn' : 'info', 3);
      });
    }
    while (notices.length && notices[0].until < referee.r.time) notices.shift();
    const warned = state.terrainWarn;
    state.terrainWarn = terrainAhead();
    if (state.terrainWarn && !warned) notice('TERRAIN — PULL UP', 'warn', 2);
  }

  /** True when the present flight path meets the ground within 6 seconds (not on approach to a strip). */
  function terrainAhead() {
    if (state.onGround || state.crashed || state.tel.agl < 3) return false;
    for (let t = 1; t <= 6; t += 1) {
      const x = state.pos.x + state.vel.x * t;
      const z = state.pos.z + state.vel.z * t;
      const y = state.pos.y + state.vel.y * t;
      const ground = world.terrain.surfaceAt(x, z).height;
      if (y - 1.55 < ground + 4 && !(state.flap > 0 && state.vel.y < 0 && t > 2)) return true;
    }
    return false;
  }

  function dropCrate() {
    const crate = referee.dropCrate(state);
    if (!crate) return false;
    state.cargo = referee.r.cratesLeft;
    state.payloadKg -= CARGO.crateKg;
    world.crates.launch(crate);
    notice(`CRATE AWAY — ${referee.r.cratesLeft} LEFT`, 'info', 1.5);
    return true;
  }

  function cycleFlaps() {
    flapIndex = (flapIndex + 1) % AIRFRAME.flapSteps.length;
    notice(`FLAPS ${[0, 20, 40][flapIndex]}°`, 'info', 1.2);
  }

  /** Litres per second at the current power: what the dispatch slip's fuel estimate uses. */
  function burnRate() {
    return AIRFRAME.fuelBurnIdle + (AIRFRAME.fuelBurnFull - AIRFRAME.fuelBurnIdle) * state.power;
  }

  return {
    mission,
    index,
    sacks,
    state,
    referee,
    frame,
    dropCrate,
    cycleFlaps,
    burnRate,
    get notices() {
      return notices;
    },
    get touchdown() {
      return touchdown && touchdown.until > referee.r.time ? touchdown : null;
    },
    set touchdown(v) {
      touchdown = v;
    },
    get over() {
      return referee.r.status !== 'flying' && world.crates.airborne === 0;
    },
    setFlaps(i) {
      flapIndex = i;
    },
  };
}
