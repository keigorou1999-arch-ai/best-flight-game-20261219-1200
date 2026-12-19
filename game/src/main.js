// Boot and the one loop of Ice Mail. It builds the world once (terrain, strips, gates, the
// Tern K-2, the chart), then moves between four screens: the dispatch board, flying, paused
// and the debrief. The flight model runs in fixed 1/120 s steps inside the sortie; this loop
// reads input once a frame, renders the 3D view and paints the 2D overlay on top.
//
// ?shot=approach|gates|drop|debrief stages a scene for a screenshot instead (see shots.js).
import * as THREE from '../vendor/three.module.min.js';
import { BEST_KEY, CARGO } from './config.js';
import { createStage } from './scene.js';
import { createTerrain } from './terrain.js';
import { buildPlaces } from './airfields.js';
import { buildAircraft } from './aircraft.js';
import { createCameraRig } from './camera.js';
import { buildGates, createCrates } from './markers.js';
import { createAudio } from './audio.js';
import { ACTION_BACK, ACTION_CAMERA, ACTION_CONFIRM, ACTION_DOWN, ACTION_DROP, ACTION_FLAPS, ACTION_LEFT, ACTION_PAUSE, ACTION_RESTART, ACTION_RIGHT, ACTION_UP, ACTION_YOKE, createInput } from './input.js';
import { renderChart } from './mapview.js';
import { MISSIONS } from './missions.js';
import { createSortie } from './sortie.js';
import { drawFlightHud } from './hud.js';
import { drawBoard, drawDebrief, drawPause, lastSortieReport } from './screens.js';
import { stageShot } from './shots.js';
import { createWreck } from './wreck.js';

const SCREEN_BOARD = 'board';
const SCREEN_FLY = 'fly';
const SCREEN_PAUSE = 'pause';
const SCREEN_DEBRIEF = 'debrief';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const view = document.getElementById('view');
const hud = document.getElementById('hud');
const status = document.getElementById('status');
const g = hud.getContext('2d');

const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, preserveDrawingBuffer: Boolean(shot) });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const stage = createStage();
const terrain = createTerrain();
stage.scene.add(terrain.mesh);
buildPlaces(stage.scene);
const plane = buildAircraft();
stage.scene.add(plane.group);
const rig = createCameraRig(window.innerWidth / window.innerHeight, (x, z) => terrain.surfaceAt(x, z).height);
const gates = buildGates(stage.scene, terrain);
const crates = createCrates(stage.scene, terrain);
const wreck = createWreck(stage.scene);
const audio = createAudio();
const input = createInput(hud);
const world = { terrain, gates, crates, audio };
const chart = renderChart(terrain, 600);

function readLedger() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}') || {};
  } catch {
    return {};
  }
}

function saveLedger(ledger) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(ledger));
  } catch {
    // Storage can be off (private windows): the ledger then lasts this visit only.
  }
}

let width = 0;
let height = 0;
function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setSize(width, height, false);
  hud.width = Math.round(width * dpr);
  hud.height = Math.round(height * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  rig.setAspect(width / height);
}
window.addEventListener('resize', resize);
resize();

/** Put the model where the flight model says the aircraft is, wrecked if it crashed. */
function syncModel(state, controls, dt) {
  plane.group.position.copy(state.pos);
  plane.group.quaternion.copy(state.quat);
  if (state.crashed) wreck.pose(plane.group);
  plane.animate(controls, state.crashed ? 0 : state.tel.rpm, dt);
}

function render() {
  stage.follow(rig.camera, plane.group.position);
  renderer.render(stage.scene, rig.camera);
}

if (shot) {
  stageShot(shot, { world, plane, rig, wreck, input, render, syncModel, g, size: () => ({ width, height }), chart, readLedger });
} else runGame();

function runGame() {
  let screen = SCREEN_BOARD;
  let selected = 0;
  let sortie = null;
  let overFor = 0;
  let paid = 0;
  let boardRects = [];
  let last = performance.now();
  const idle = { pitch: 0, roll: 0, yaw: 0 };
  let ledger = readLedger();
  let lastReport = null;
  /** Mail sacks the pilot has chosen to load for each sortie (← / → on the board). */
  const loads = MISSIONS.map((m) => m.sacks);

  const wake = () => audio.start();
  window.addEventListener('keydown', wake);
  window.addEventListener('mousedown', wake);

  function announce(message) {
    status.textContent = message;
  }

  function startSortie(index, sacks = loads[index]) {
    wreck.clear();
    sortie = createSortie(world, index, sacks);
    input.setThrottle(sortie.state.throttle);
    rig.snap(sortie.state);
    overFor = 0;
    screen = SCREEN_FLY;
    announce(`${sortie.mission.title}. ${sortie.mission.objectives[0].label}.`);
  }

  function finish() {
    screen = SCREEN_DEBRIEF;
    const pay = sortie.referee.paySheet(sortie.state);
    paid = pay.reduce((s, l) => s + l.kr, 0);
    lastReport = lastSortieReport(sortie.mission, sortie.referee, Math.max(0, paid));
    if (sortie.referee.r.status === 'success' && paid > (ledger[sortie.mission.id] ?? 0)) {
      ledger = { ...ledger, [sortie.mission.id]: paid };
      saveLedger(ledger);
    }
    announce(sortie.referee.r.status === 'success' ? `Delivered. Paid ${paid} kroner.` : `Sortie lost: ${sortie.referee.r.failReason}.`);
  }

  function boardInput(actions, click) {
    if (actions & ACTION_UP) selected = (selected + MISSIONS.length - 1) % MISSIONS.length;
    if (actions & ACTION_DOWN) selected = (selected + 1) % MISSIONS.length;
    if (actions & ACTION_LEFT) loads[selected] = Math.max(0, loads[selected] - 1);
    if (actions & ACTION_RIGHT) loads[selected] = Math.min(CARGO.maxSacks, loads[selected] + 1);
    if (actions & ACTION_YOKE) input.toggleYoke();
    if (actions & ACTION_CAMERA) rig.toggle();
    if (click) {
      const hit = boardRects.find((r) => click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h);
      if (hit && hit.index === selected) startSortie(selected);
      else if (hit) selected = hit.index;
    }
    if (actions & ACTION_CONFIRM) startSortie(selected);
  }

  function flyInput(actions) {
    if (actions & (ACTION_PAUSE | ACTION_BACK)) {
      screen = SCREEN_PAUSE;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_CAMERA) rig.toggle();
    if (actions & ACTION_FLAPS) sortie.cycleFlaps();
    if (actions & ACTION_DROP) sortie.dropCrate();
    if (actions & ACTION_YOKE) sortie.notices.push({ text: input.toggleYoke() ? 'MOUSE YOKE ON' : 'MOUSE YOKE OFF', tone: 'info', until: sortie.referee.r.time + 1.5 });
    if (actions & ACTION_RESTART) startSortie(sortie.index, sortie.sacks);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const actions = input.takeActions();
    const click = input.takeClick();
    if (screen === SCREEN_BOARD) {
      boardInput(actions, click);
      if (screen === SCREEN_BOARD) {
        g.clearRect(0, 0, width, height);
        boardRects = drawBoard(g, width, height, chart, selected, ledger, lastReport, loads);
        audio.update(0, 0, false, false, true);
        return;
      }
    }
    if (screen === SCREEN_FLY) flyInput(actions);
    else if (screen === SCREEN_PAUSE) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) screen = SCREEN_FLY;
      else if (actions & ACTION_BACK) screen = SCREEN_BOARD;
      else if (actions & ACTION_RESTART) startSortie(sortie.index, sortie.sacks);
    } else if (screen === SCREEN_DEBRIEF) {
      if (actions & (ACTION_CONFIRM | ACTION_BACK)) screen = SCREEN_BOARD;
      else if (actions & ACTION_RESTART) startSortie(sortie.index, sortie.sacks);
    }
    if (screen === SCREEN_BOARD) return;

    const state = sortie.state;
    const controls = screen === SCREEN_FLY ? input.controls(dt) : { ...idle, throttle: state.throttle, brake: false };
    if (screen === SCREEN_FLY) {
      sortie.frame(dt, controls);
      if (state.crashed && !wreck.active) wreck.start(state.pos);
      if (sortie.over) {
        overFor += dt;
        if (overFor > (state.crashed ? 3.5 : 2.5)) finish();
      }
    }
    wreck.step(dt);
    syncModel(state, screen === SCREEN_FLY ? controls : idle, screen === SCREEN_PAUSE ? 0 : dt);
    rig.update(state, screen === SCREEN_PAUSE ? 0 : dt, state.crashed || screen === SCREEN_DEBRIEF);
    if (screen === SCREEN_DEBRIEF && width > 1000) rig.camera.setViewOffset(width, height, width * 0.2, 0, width, height);
    else rig.camera.clearViewOffset();
    audio.update(state.tel.rpm, state.tel.ias, state.stalled, state.engineOn && !state.crashed, screen !== SCREEN_FLY);
    render();
    g.clearRect(0, 0, width, height);
    if (screen === SCREEN_DEBRIEF) drawDebrief(g, width, height, sortie.mission, sortie.referee, sortie.referee.paySheet(state));
    else {
      drawFlightHud(g, width, height, sortie, rig.camera);
      if (screen === SCREEN_PAUSE) drawPause(g, width, height, input.yoke);
    }
  }

  // A read-only window onto the running game, for testing from the browser console.
  window.icemail = { get sortie() { return sortie; }, get screen() { return screen; } };
  announce('Ice Mail. Halde Air Post dispatch board. Choose a sortie and press Enter.');
  requestAnimationFrame(frame);
}
