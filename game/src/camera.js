// Two views of the Tern K-2. The chase view sits behind and above, follows heading and pitch
// with a soft lag but keeps the horizon level, so a hard bank never tilts the pilot's world;
// it pulls back a little as speed builds. The cabin view rides at the pilot's eyes, rolling
// with the aircraft. After a crash or a landing the camera swings slowly around the aircraft.
import * as THREE from '../vendor/three.module.min.js';

const back = new THREE.Vector3();
const want = new THREE.Vector3();
const look = new THREE.Vector3();
const flat = new THREE.Vector3();

export const VIEW_CHASE = 'chase';
export const VIEW_CABIN = 'cabin';

export function createCameraRig(aspect, groundAt) {
  const camera = new THREE.PerspectiveCamera(62, aspect, 0.3, 42000);
  let view = VIEW_CHASE;
  let orbit = 0;
  const smoothed = new THREE.Vector3(0, 0, -1);

  /** Snap the camera behind the aircraft (no lag), for a new sortie or a staged screenshot. */
  function snap(state) {
    smoothed.set(0, 0, -1).applyQuaternion(state.quat);
    update(state, 1, false, 1e3);
  }

  /** Follow `state` for `dt` seconds; `orbiting` swings around a stopped or crashed aircraft. */
  function update(state, dt, orbiting, stiffness = 3.2) {
    const nose = back.set(0, 0, -1).applyQuaternion(state.quat);
    smoothed.lerp(nose, 1 - Math.exp(-dt * stiffness)).normalize();
    if (orbiting) {
      orbit += dt * 0.25;
      const r = 22;
      const x = state.pos.x + Math.sin(orbit) * r;
      const z = state.pos.z + Math.cos(orbit) * r;
      camera.position.set(x, Math.max(state.pos.y + 7, groundAt(x, z) + 3), z);
      camera.up.set(0, 1, 0);
      camera.lookAt(state.pos);
      return;
    }
    orbit = Math.atan2(-smoothed.x, -smoothed.z);
    if (view === VIEW_CABIN) {
      const eye = want.set(0, 0.55, -1.55).applyQuaternion(state.quat).add(state.pos);
      camera.position.copy(eye);
      camera.up.set(0, 1, 0).applyQuaternion(state.quat);
      look.set(0, 0.35, -40).applyQuaternion(state.quat).add(state.pos);
      camera.lookAt(look);
      return;
    }
    const speed = state.vel.length();
    const distance = 15 + Math.min(speed, 80) * 0.06;
    flat.copy(smoothed);
    flat.y = Math.max(-0.5, Math.min(0.5, flat.y * 0.75));
    flat.normalize();
    want.copy(state.pos).addScaledVector(flat, -distance);
    want.y = Math.max(want.y + 3.6, groundAt(want.x, want.z) + 2.5);
    camera.position.copy(want);
    camera.up.set(0, 1, 0);
    look.copy(state.pos).addScaledVector(flat, 18);
    look.y += 1.2;
    camera.lookAt(look);
  }

  return {
    camera,
    snap,
    update,
    toggle() {
      view = view === VIEW_CHASE ? VIEW_CABIN : VIEW_CHASE;
      return view;
    },
    get view() {
      return view;
    },
    setAspect(a) {
      camera.aspect = a;
      camera.updateProjectionMatrix();
    },
  };
}
