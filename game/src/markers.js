// Objects that belong to a sortie rather than the map: the survey gates standing in the fjord
// (orange rings on a buoy cable, the next one bright, flown ones grey) and the serum crates,
// which fall under a small canvas parachute with drag and wind drift until they hit the snow.
import * as THREE from '../vendor/three.module.min.js';
import { G, PALETTE } from './config.js';
import { SURVEY_GATES } from './places.js';
import { windVector } from './flight.js';

const wind = windVector();

export function buildGates(scene, terrain) {
  const group = new THREE.Group();
  const live = new THREE.MeshLambertMaterial({ color: PALETTE.ringOrange, emissive: 0x5a1a04 });
  const next = new THREE.MeshLambertMaterial({ color: 0xffa040, emissive: 0xa04010 });
  const done = new THREE.MeshLambertMaterial({ color: 0x8a8580 });
  const cable = new THREE.MeshLambertMaterial({ color: 0x2a2a2a });
  const rings = SURVEY_GATES.map((g, i) => {
    const after = SURVEY_GATES[i + 1] ?? { x: g.x * 2 - SURVEY_GATES[i - 1].x, z: g.z * 2 - SURVEY_GATES[i - 1].z };
    const ring = new THREE.Mesh(new THREE.TorusGeometry(24, 1.5, 8, 40), live);
    ring.position.set(g.x, g.y, g.z);
    ring.lookAt(after.x, g.y, after.z);
    group.add(ring);
    const floor = Math.max(0, terrain.heightAt(g.x, g.z));
    const h = g.y - 24 - floor;
    if (h > 0) {
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, h, 4), cable);
      line.position.set(g.x, floor + h / 2, g.z);
      group.add(line);
      const buoy = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 6), live);
      buoy.position.set(g.x, floor + 1, g.z);
      group.add(buoy);
    }
    return ring;
  });
  scene.add(group);
  return {
    group,
    /** Colour the rings: those before `index` flown, `index` next, the rest waiting. */
    show(index, visible) {
      group.visible = visible;
      rings.forEach((ring, i) => {
        ring.material = i < index ? done : i === index ? next : live;
      });
    },
  };
}

function crateMesh() {
  const group = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), new THREE.MeshLambertMaterial({ color: 0x7a5a36, flatShading: true }));
  group.add(box);
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.2), new THREE.MeshLambertMaterial({ color: 0xd8d2c4 }));
  cross.position.y = 0.1;
  group.add(cross);
  const chute = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2.4),
    new THREE.MeshLambertMaterial({ color: 0xf2eee4, side: THREE.DoubleSide, flatShading: true }),
  );
  chute.position.y = 5.4;
  chute.name = 'chute';
  group.add(chute);
  return group;
}

/** The crates in the air; `step` moves them and reports each landing. */
export function createCrates(scene, terrain) {
  const flying = [];
  const resting = [];

  function launch(from) {
    const mesh = crateMesh();
    mesh.position.copy(from.pos).y -= 1.6;
    scene.add(mesh);
    flying.push({ mesh, vel: from.vel.clone(), age: 0 });
  }

  /** Advance the falling crates by `dt`; calls `onLand(x, z)` for each that reaches the ground. */
  function step(dt, onLand) {
    for (let i = flying.length - 1; i >= 0; i -= 1) {
      const c = flying[i];
      c.age += dt;
      const open = c.age > 0.8;
      const drag = open ? 0.9 : 0.08;
      const rel = c.vel.clone().sub(wind);
      c.vel.addScaledVector(rel, -drag * dt);
      c.vel.y -= G * dt;
      if (open && c.vel.y < -6) c.vel.y += (-6 - c.vel.y) * Math.min(1, dt * 3);
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.getObjectByName('chute').visible = open;
      const ground = terrain.heightAt(c.mesh.position.x, c.mesh.position.z);
      if (c.mesh.position.y < Math.max(ground, 0) + 0.35) {
        c.mesh.position.y = Math.max(ground, 0) + 0.35;
        c.mesh.getObjectByName('chute').visible = false;
        flying.splice(i, 1);
        resting.push(c.mesh);
        onLand(c.mesh.position.x, c.mesh.position.z);
      }
    }
  }

  function clear() {
    for (const c of flying) scene.remove(c.mesh);
    for (const m of resting) scene.remove(m);
    flying.length = 0;
    resting.length = 0;
  }

  /** Put a crate at rest at (x, z), as a staged screenshot does. */
  function placeResting(x, z) {
    const mesh = crateMesh();
    mesh.getObjectByName('chute').visible = false;
    mesh.position.set(x, terrain.heightAt(x, z) + 0.35, z);
    scene.add(mesh);
    resting.push(mesh);
  }

  /** Put a crate in the air under its open chute, as a staged screenshot does. */
  function placeFalling(pos) {
    const mesh = crateMesh();
    mesh.position.copy(pos);
    scene.add(mesh);
    resting.push(mesh);
  }

  return { launch, step, clear, placeResting, placeFalling, get airborne() { return flying.length; } };
}
