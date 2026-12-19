// The four sorties of the Halde Air Post and the referee that runs one. Each sortie sets the
// start, the fuel loaded and a list of objectives: land and stop at a named strip, fly through
// survey gates against the clock, or drop serum crates onto painted targets. The referee
// watches the flight's events, keeps the log, decides success or failure and works out the
// pay: base pay plus landing and accuracy bonuses, 60 kr for each mail sack carried, plus
// unburnt fuel, less repairs.
import { CARGO, MS_TO_KT } from './config.js';
import { DROP_ZONE, SURVEY_GATES, fieldById, fieldUnder, headingVector } from './places.js';

export const MISSIONS = [
  {
    id: 'mail',
    title: 'Morning Mail',
    route: 'Port Halde → Kvitness Station',
    brief: 'Letters, parcels and a crate of oranges for the weather station, 8.3 km north-east. Cross the Ravn Fjord and land on the Kvitness plateau strip, 160 m up, into the 17 kt north-westerly. 26 L aboard: the trip takes about 10 L at cruise power, and every litre you bring back pays 12 kr.',
    start: { field: 'halde' },
    fuel: 26,
    sacks: 6,
    basePay: 1200,
    objectives: [{ type: 'land', field: 'kvitness', label: 'Land and stop at Kvitness Station' }],
  },
  {
    id: 'serum',
    title: 'Serum Drop',
    route: 'Airborne → Mosshamn Hut',
    brief: 'The Mosshamn trappers need diphtheria serum and the shelf is too short to land on. Fly low and slow (under 70 kt, 30–60 m above the snow) and press Space to drop each of the 3 crates onto the orange targets.',
    start: { air: { x: -2400, y: 420, z: -800, heading: 330, speed: 46 } },
    fuel: 18,
    sacks: 2,
    basePay: 900,
    crates: 3,
    objectives: [{ type: 'drop', label: 'Drop 3 crates on the Mosshamn targets', need: 2 }],
  },
  {
    id: 'survey',
    title: 'Fjord Survey',
    route: 'Ravn Fjord, west to east',
    brief: 'The harbour office wants new soundings of the Ravn Fjord. Fly through the 8 survey gates in order inside 3 minutes. Miss more than 2 and the run is void. The walls rise 300 m on either side, and 14 L is all the survey budget buys.',
    start: { air: { x: -6100, y: 150, z: -420, heading: 104, speed: 52 } },
    fuel: 14,
    sacks: 2,
    basePay: 1000,
    timeLimit: 180,
    objectives: [{ type: 'gates', label: 'Fly the 8 survey gates in order', gates: SURVEY_GATES, allowedMisses: 2 }],
  },
  {
    id: 'medevac',
    title: 'Last Light Medevac',
    route: 'Port Halde → Ravnfjord Camp → Port Halde',
    brief: 'A geologist at Ravnfjord Camp, 7.8 km east, has a broken leg. Land on the short camp strip (560 m), take the patient aboard, and be home at Port Halde before sunset in 10 minutes. 22 L in the tank and a headwind home: lean the throttle, or stop with the engine idling at the camp to buy fuel (15 kr/L, 1.2 L/s).',
    start: { field: 'halde' },
    fuel: 22,
    sacks: 2,
    timeLimit: 600,
    timeLimitReason: 'Sunset: it is too dark to land on snow',
    basePay: 1800,
    objectives: [
      { type: 'land', field: 'ravn', label: 'Land and stop at Ravnfjord Camp' },
      { type: 'land', field: 'halde', label: 'Bring the patient home to Port Halde' },
    ],
  },
];

const GATE_RADIUS = 24;

/** Run `mission` carrying `sacks` mail sacks: call `onEvents` with each step's events, `tick` every step. */
export function createReferee(mission, sacks = mission.sacks) {
  const r = {
    mission,
    sacks,
    index: 0,
    time: 0,
    status: 'flying',
    failReason: '',
    log: [],
    landings: [],
    drops: [],
    gatesHit: 0,
    gatesMissed: 0,
    gateIndex: 0,
    cratesLeft: mission.crates ?? 0,
    stoppedFor: 0,
    bonus: 0,
    fuelBought: 0,
    idleFor: 0,
  };

  /**
   * Stopped on a strip with the throttle closed for 2 s, the ground crew pump fuel from the
   * drums at 1.2 L/s, up to 80 L: it costs kroner and the clock keeps running.
   */
  function refuel(state, dt) {
    const parked = state.onGround && state.tel.gs < 1 && state.throttle < 0.08 && fieldUnder(state.pos.x, state.pos.z);
    r.idleFor = parked ? r.idleFor + dt : 0;
    if (r.idleFor < 2 || state.fuel >= 80 || r.status !== 'flying') return;
    const litres = Math.min(1.2 * dt, 80 - state.fuel);
    if (r.fuelBought === 0) note(`Refuelling at ${fieldUnder(state.pos.x, state.pos.z).name}.`);
    state.fuel += litres;
    r.fuelBought += litres;
  }

  const objective = () => mission.objectives[r.index];

  function note(text) {
    r.log.push({ t: r.time, text });
  }

  function advance() {
    r.index += 1;
    if (r.index >= mission.objectives.length) r.status = 'success';
  }

  function fail(reason) {
    if (r.status !== 'flying') return;
    r.status = 'failed';
    r.failReason = reason;
  }

  /** Where the pilot should be heading now, as a point and a name, for the HUD's marker. */
  function target() {
    const o = objective();
    if (!o || r.status !== 'flying') return null;
    if (o.type === 'land') {
      const f = fieldById(o.field);
      return { x: f.x, y: f.elev + 10, z: f.z, name: f.short };
    }
    if (o.type === 'gates') {
      const g = o.gates[r.gateIndex];
      return g ? { x: g.x, y: g.y, z: g.z, name: `GATE ${r.gateIndex + 1}` } : null;
    }
    return { x: DROP_ZONE.x, y: DROP_ZONE.elev + 20, z: DROP_ZONE.z, name: 'MOSSHAMN' };
  }

  function onEvents(events, state) {
    for (const e of events) {
      if (e.type === 'crash') {
        note(`Crashed: ${e.reason}.`);
        fail(e.reason);
      } else if (e.type === 'touchdown') {
        const where = e.field ? fieldById(e.field).name : 'open snow';
        r.landings.push(e);
        note(`Touched down on ${where}: ${e.fpm} ft/min, ${e.kt} kt, ${Math.abs(e.across).toFixed(1)} m ${e.across < 0 ? 'left' : 'right'} of centre — ${e.grade}.`);
      } else if (e.type === 'liftoff') note(`Airborne at ${Math.round(state.tel.ias * MS_TO_KT)} kt.`);
      else if (e.type === 'stall') note('Stall warning.');
      else if (e.type === 'fuelOut') note('Engine stopped: fuel exhausted.');
    }
  }

  /** Drop a crate from `state`; returns the crate's launch state or null if none is left. */
  function dropCrate(state) {
    const o = objective();
    if (!o || o.type !== 'drop' || r.cratesLeft <= 0 || state.onGround) return null;
    r.cratesLeft -= 1;
    return { pos: state.pos.clone(), vel: state.vel.clone() };
  }

  /** A crate has reached the ground at (x, z): score it against the nearest target. */
  function crateLanded(x, z) {
    let best = Infinity;
    for (const t of DROP_ZONE.targets) best = Math.min(best, Math.hypot(x - t.x, z - t.z));
    const grade = best < 10 ? 'BULLSEYE' : best < 24 ? 'ON TARGET' : best < 60 ? 'CLOSE' : 'MISSED';
    const points = best < 10 ? 250 : best < 24 ? 150 : best < 60 ? 60 : 0;
    r.drops.push({ distance: best, grade, points });
    r.bonus += points;
    note(`Crate ${r.drops.length} landed ${Math.round(best)} m from a target — ${grade}.`);
    const o = objective();
    if (r.drops.length >= mission.crates && o && o.type === 'drop') {
      const hits = r.drops.filter((d) => d.grade !== 'MISSED').length;
      if (hits >= o.need) advance();
      else fail(`Only ${hits} of ${mission.crates} crates reached the targets`);
    }
    return { distance: best, grade };
  }

  /** Called each physics step with the aircraft state and where it was a step ago. */
  function tick(state, prev, dt) {
    if (r.status !== 'flying') return;
    r.time += dt;
    if (mission.timeLimit && r.time > mission.timeLimit) fail(mission.timeLimitReason ?? `Out of time: ${mission.timeLimit} s limit`);
    refuel(state, dt);
    const o = objective();
    if (!o) return;
    if (o.type === 'land') {
      const f = fieldById(o.field);
      const onIt = state.onGround && Math.hypot(state.pos.x - f.x, state.pos.z - f.z) < f.length / 2 + 30;
      if (onIt && state.tel.gs < 1.5) r.stoppedFor += dt;
      else r.stoppedFor = 0;
      if (r.stoppedFor > 1.2) {
        const last = r.landings[r.landings.length - 1];
        if (last && last.field === f.id) r.bonus += last.bonus;
        note(`Stopped at ${f.name}${last ? ` after a ${last.grade.toLowerCase()} landing` : ''}.`);
        r.stoppedFor = 0;
        advance();
      }
    } else if (o.type === 'gates') {
      const g = o.gates[r.gateIndex];
      if (!g) return;
      // Each gate faces along the fjord toward the next one; passing its plane scores it.
      const nextG = o.gates[r.gateIndex + 1] ?? { x: g.x + (g.x - o.gates[r.gateIndex - 1].x), z: g.z + (g.z - o.gates[r.gateIndex - 1].z) };
      const nx = nextG.x - g.x;
      const nz = nextG.z - g.z;
      const len = Math.hypot(nx, nz);
      const before = ((prev.x - g.x) * nx + (prev.z - g.z) * nz) / len;
      const after = ((state.pos.x - g.x) * nx + (state.pos.z - g.z) * nz) / len;
      if (before < 0 && after >= 0) {
        const miss = Math.hypot(state.pos.x - g.x - (nx / len) * after, state.pos.y - g.y, state.pos.z - g.z - (nz / len) * after);
        if (miss <= GATE_RADIUS) {
          r.gatesHit += 1;
          r.bonus += 80;
          note(`Gate ${r.gateIndex + 1} at ${Math.round(r.time)} s, ${miss.toFixed(1)} m from centre.`);
        } else {
          r.gatesMissed += 1;
          note(`Missed gate ${r.gateIndex + 1} by ${Math.round(miss - GATE_RADIUS)} m.`);
          if (r.gatesMissed > o.allowedMisses) fail(`Missed ${r.gatesMissed} gates: the survey is void`);
        }
        r.gateIndex += 1;
        if (r.gateIndex >= o.gates.length && r.status === 'flying') advance();
      }
    }
    if (!state.engineOn && state.onGround && state.tel.gs < 1 && r.status === 'flying') fail('Out of fuel, stranded on the snow');
  }

  /** The pay sheet once the sortie is over: each line a label and kroner. */
  function paySheet(state) {
    if (r.status !== 'success') return [{ label: 'Sortie failed — no pay', kr: 0 }];
    const lines = [{ label: 'Base pay', kr: mission.basePay }];
    if (r.bonus) lines.push({ label: mission.objectives.some((o) => o.type === 'land') ? 'Landing bonus' : 'Accuracy bonus', kr: r.bonus });
    if (r.sacks) lines.push({ label: `Mail ${r.sacks} sacks × ${CARGO.sackPay} kr`, kr: r.sacks * CARGO.sackPay });
    lines.push({ label: `Fuel left ${state.fuel.toFixed(1)} L × 12 kr`, kr: Math.round(state.fuel * 12) });
    if (r.fuelBought > 0.05) lines.push({ label: `Fuel bought ${r.fuelBought.toFixed(1)} L × 15 kr`, kr: -Math.round(r.fuelBought * 15) });
    if (state.damage > 0.5) lines.push({ label: `Repairs, ${Math.round(state.damage)}% damage`, kr: -Math.round(state.damage * 22) });
    return lines;
  }

  return { r, target, onEvents, tick, dropCrate, crateLanded, paySheet, objective, fail };
}

/** The start position for `mission`: a runway threshold or a point in the air. */
export function missionStart(mission) {
  if (mission.start.field) return { field: fieldById(mission.start.field) };
  const a = mission.start.air;
  return { air: a, dir: headingVector(a.heading) };
}
