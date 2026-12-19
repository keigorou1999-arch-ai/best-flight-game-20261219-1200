// Keyboard and mouse, read once a frame into stick, rudder, throttle and flap commands.
// Keys: W/S or arrows pitch, A/D or arrows roll, Q/E rudder, Shift/Ctrl or the wheel throttle,
// ← / → on the dispatch board load a mail sack less or more. F flaps, B ski brakes, Space drops a crate, C camera, M mouse yoke, P pauses, Enter confirms.
// With the mouse yoke on, the pointer's offset from the screen centre is the stick.
import { clamp } from './noise.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DROP = 4;
export const ACTION_CAMERA = 8;
export const ACTION_FLAPS = 16;
export const ACTION_YOKE = 32;
export const ACTION_UP = 64;
export const ACTION_DOWN = 128;
export const ACTION_BACK = 256;
export const ACTION_RESTART = 512;
export const ACTION_LEFT = 1024;
export const ACTION_RIGHT = 2048;

const PRESS_ACTIONS = {
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_BACK,
  Space: ACTION_DROP,
  KeyC: ACTION_CAMERA,
  KeyF: ACTION_FLAPS,
  KeyM: ACTION_YOKE,
  ArrowUp: ACTION_UP,
  ArrowDown: ACTION_DOWN,
  ArrowLeft: ACTION_LEFT,
  ArrowRight: ACTION_RIGHT,
  KeyR: ACTION_RESTART,
};

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let throttle = 0;
  let wheel = 0;
  let yoke = false;
  const mouse = { x: 0, y: 0 };
  let clickAt = null;

  window.addEventListener('keydown', (e) => {
    if (!e.repeat && PRESS_ACTIONS[e.code]) actions |= PRESS_ACTIONS[e.code];
    held.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('mousemove', (e) => {
    const r = target.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  target.addEventListener('mousedown', (e) => {
    const r = target.getBoundingClientRect();
    clickAt = { x: e.clientX - r.left, y: e.clientY - r.top, button: e.button };
  });
  target.addEventListener('contextmenu', (e) => e.preventDefault());
  target.addEventListener(
    'wheel',
    (e) => {
      wheel += -Math.sign(e.deltaY) * 0.06;
      e.preventDefault();
    },
    { passive: false },
  );

  // Keys are on or off; the stick they move is not. It travels to full deflection in about a
  // quarter second and centres a little faster, so a tap is a nudge and a hold is a firm input.
  const stick = { pitch: 0, roll: 0, yaw: 0 };
  const ease = (axis, target, dt) => {
    const rate = target === 0 || Math.sign(target) !== Math.sign(stick[axis]) ? 6 : 4;
    const step = rate * dt;
    stick[axis] += Math.max(-step, Math.min(step, target - stick[axis]));
    return stick[axis];
  };

  const axisOf = (neg, pos) => (held.has(pos[0]) || held.has(pos[1]) ? 1 : 0) - (held.has(neg[0]) || held.has(neg[1]) ? 1 : 0);

  return {
    /** Stick, rudder and throttle for this frame; `dt` sets how fast Shift/Ctrl move the lever. */
    controls(dt) {
      let pitch = axisOf(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
      let roll = axisOf(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']);
      const yaw = axisOf(['KeyQ', 'KeyQ'], ['KeyE', 'KeyE']);
      if (yoke) {
        const dead = (v) => (Math.abs(v) < 0.04 ? 0 : (v - Math.sign(v) * 0.04) / 0.96);
        pitch = clamp(pitch + dead(mouse.y) * 1.6, -1, 1);
        roll = clamp(roll + dead(mouse.x) * 1.6, -1, 1);
      }
      const lever = (held.has('ShiftLeft') || held.has('ShiftRight') || held.has('Equal') ? 1 : 0) - (held.has('ControlLeft') || held.has('ControlRight') || held.has('Minus') ? 1 : 0);
      throttle = clamp(throttle + lever * dt * 0.6 + wheel, 0, 1);
      wheel = 0;
      if (!yoke) {
        pitch = ease('pitch', pitch, dt);
        roll = ease('roll', roll, dt);
      }
      return { pitch, roll, yaw: ease('yaw', yaw, dt), throttle, brake: held.has('KeyB') };
    },
    setThrottle(v) {
      throttle = clamp(v, 0, 1);
    },
    toggleYoke() {
      yoke = !yoke;
      return yoke;
    },
    get yoke() {
      return yoke;
    },
    /** Presses since the last call, as ACTION_* bits. */
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    /** The last mouse click since the last call (canvas pixels), or null. */
    takeClick() {
      const c = clickAt;
      clickAt = null;
      return c;
    },
  };
}
