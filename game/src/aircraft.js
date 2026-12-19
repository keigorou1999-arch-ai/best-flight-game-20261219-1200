// The Tern K-2 as a model: a tapered red fuselage with a cream cheat line, a strut-braced high
// wing with yellow tips, skis on sprung legs, a glazed cabin and a two-blade propeller. The
// ailerons, elevator and rudder hang on their own hinges and move with the pilot's inputs.
// The nose points along -Z and the centre of gravity is the group's origin.
import * as THREE from '../vendor/three.module.min.js';
import { PALETTE } from './config.js';
import { smoothstep } from './noise.js';

const paint = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });

function fuselageGeometry() {
  const g = new THREE.BoxGeometry(1.3, 1.5, 7.8, 2, 2, 8);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const z = pos.getZ(i);
    const taper = 1 - 0.74 * smoothstep(-0.4, 3.9, z);
    const nose = 1 - 0.22 * smoothstep(-2.6, -3.9, z);
    const s = taper * nose;
    pos.setX(i, pos.getX(i) * s);
    pos.setY(i, pos.getY(i) * s + (1 - taper) * 0.45);
  }
  g.computeVertexNormals();
  return g;
}

/** A control surface: a box hung from a pivot on its leading edge. */
function hinged(width, depth, thickness, material) {
  const pivot = new THREE.Group();
  const surface = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, depth), material);
  surface.position.z = depth / 2;
  pivot.add(surface);
  return pivot;
}

function ski(length) {
  const group = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, length), paint(0x2a2a2c));
  group.add(board);
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.6), paint(0x2a2a2c));
  tip.position.set(0, 0.16, -length / 2 - 0.22);
  tip.rotation.x = 0.6;
  group.add(tip);
  return group;
}

function strut(from, to, radius, material) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const length = a.distanceTo(b);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 5), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return mesh;
}

/** Build the aircraft; `animate` moves its surfaces and propeller each frame. */
export function buildAircraft() {
  const group = new THREE.Group();
  const red = paint(PALETTE.hullRed);
  const cream = paint(PALETTE.hullCream);
  const yellow = paint(PALETTE.tipYellow);
  const dark = paint(0x26282b);
  const glass = new THREE.MeshLambertMaterial({ color: 0x23323d, flatShading: true });
  const metal = paint(0x9a9a98);

  const body = new THREE.Mesh(fuselageGeometry(), red);
  body.position.set(0, 0, 0.3);
  group.add(body);
  const cheat = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.16, 4.6), cream);
  cheat.position.set(0, -0.12, -0.6);
  group.add(cheat);
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 1.1, 10), dark);
  cowl.rotation.x = Math.PI / 2;
  cowl.position.set(0, 0.02, -3.85);
  group.add(cowl);

  const windscreen = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.62, 0.9), glass);
  windscreen.position.set(0, 0.62, -2.1);
  windscreen.rotation.x = -0.55;
  group.add(windscreen);
  for (const side of [-1, 1]) {
    const window = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 1.6), glass);
    window.position.set(side * 0.66, 0.38, -1.2);
    group.add(window);
  }

  const span = 11.2;
  const chord = 1.6;
  const wing = new THREE.Mesh(new THREE.BoxGeometry(span - 1.4, 0.2, chord), red);
  wing.position.set(0, 0.92, -1.3);
  group.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, chord), yellow);
    tip.position.set(side * (span / 2 - 0.35), 0.92, -1.3);
    group.add(tip);
    group.add(strut([side * 0.6, -0.55, -1.2], [side * 3.1, 0.82, -1.15], 0.05, metal));
    group.add(strut([side * 0.6, -0.55, -1.0], [side * 3.1, 0.82, -0.75], 0.05, metal));
  }
  const aileronL = hinged(2.4, 0.42, 0.12, cream);
  aileronL.position.set(-3.4, 0.92, -0.5);
  group.add(aileronL);
  const aileronR = hinged(2.4, 0.42, 0.12, cream);
  aileronR.position.set(3.4, 0.92, -0.5);
  group.add(aileronR);

  const stab = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 0.8), red);
  stab.position.set(0, 0.42, 3.55);
  group.add(stab);
  const elevator = hinged(3.4, 0.45, 0.1, cream);
  elevator.position.set(0, 0.42, 3.95);
  group.add(elevator);
  const finGeom = new THREE.BoxGeometry(0.12, 1.5, 1.1);
  finGeom.translate(0, 0.75, 0);
  const fin = new THREE.Mesh(finGeom, red);
  fin.position.set(0, 0.5, 3.6);
  fin.rotation.x = -0.32;
  group.add(fin);
  const rudderGeom = new THREE.BoxGeometry(0.1, 1.45, 0.5);
  rudderGeom.translate(0, 0.72, 0.25);
  const rudder = new THREE.Group();
  rudder.add(new THREE.Mesh(rudderGeom, cream));
  rudder.position.set(0, 0.5, 4.05);
  group.add(rudder);

  for (const side of [-1, 1]) {
    group.add(strut([side * 0.45, -0.6, -1.7], [side * 1.25, -1.35, -1.5], 0.07, dark));
    group.add(strut([side * 0.45, -0.6, -0.9], [side * 1.25, -1.35, -1.2], 0.07, dark));
    const s = ski(2.5);
    s.position.set(side * 1.25, -1.48, -1.35);
    group.add(s);
  }
  const tailSki = ski(0.8);
  tailSki.position.set(0, -0.15, 3.9);
  group.add(tailSki);

  const prop = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.5, 8), cream);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.25;
  prop.add(spinner);
  for (const side of [-1, 1]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.0, 0.05), dark);
    blade.position.y = side * 0.55;
    blade.rotation.y = side * 0.25;
    prop.add(blade);
    const bladeTip = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.14, 0.06), yellow);
    bladeTip.position.y = side * 1.05;
    prop.add(bladeTip);
  }
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.1, 24),
    new THREE.MeshBasicMaterial({ color: 0x3a3a3a, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  prop.add(disc);
  prop.position.set(0, 0.02, -4.45);
  group.add(prop);

  /** Move the surfaces to `controls` (each -1..1) and turn the propeller at `rpm`. */
  function animate(controls, rpm, dt) {
    aileronL.rotation.x = controls.roll * 0.35;
    aileronR.rotation.x = -controls.roll * 0.35;
    elevator.rotation.x = -controls.pitch * 0.4;
    rudder.rotation.y = -controls.yaw * 0.4;
    prop.rotation.z += rpm * 0.105 * dt;
    disc.visible = rpm > 900;
  }

  group.traverse((part) => {
    if (part.isMesh && part !== disc) part.castShadow = true;
  });
  return { group, animate };
}
