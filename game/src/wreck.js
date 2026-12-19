// What a crash leaves behind: the Tern K-2 slumped on one wing with its nose down, and a
// column of grey smoke puffs that rise, swell and thin out downwind.
import * as THREE from '../vendor/three.module.min.js';
import { windVector } from './flight.js';

const SLUMP = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32, 0.4, 0.55));
const drift = windVector().multiplyScalar(0.35);

export function createWreck(scene) {
  const puffs = [];
  const group = new THREE.Group();
  scene.add(group);
  let origin = null;
  const geometry = new THREE.IcosahedronGeometry(1, 1);

  function start(pos) {
    origin = pos.clone();
    for (let i = 0; i < 26; i += 1) {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: 0x5b5754, transparent: true, opacity: 0.6, depthWrite: false }));
      group.add(mesh);
      puffs.push({ mesh, age: -i * 0.22 });
    }
  }

  /** Rise and fade the smoke by `dt`; each puff loops back to the wreck when it has thinned out. */
  function step(dt) {
    if (!origin) return;
    for (const p of puffs) {
      p.age += dt;
      if (p.age > 5.5) p.age -= 5.7;
      const a = Math.max(0, p.age);
      p.mesh.visible = p.age >= 0;
      p.mesh.position.set(origin.x + drift.x * a, origin.y + 1 + a * 4.2, origin.z + drift.z * a);
      p.mesh.scale.setScalar(1.2 + a * 1.4);
      p.mesh.material.opacity = Math.max(0, 0.6 - a * 0.11);
      p.mesh.rotation.set(a * 0.7, a * 1.3, 0);
    }
  }

  function clear() {
    for (const p of puffs) {
      group.remove(p.mesh);
      p.mesh.material.dispose();
    }
    puffs.length = 0;
    origin = null;
  }

  return {
    start,
    step,
    clear,
    /** Slump the model: nose down, one wing on the ground. */
    pose(model) {
      model.quaternion.multiply(SLUMP);
    },
    get active() {
      return origin !== null;
    },
  };
}
