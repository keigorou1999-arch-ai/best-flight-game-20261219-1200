// The archipelago's ground: a seeded height field (ridged mountains inside an island mask),
// carved by the Ravn Fjord and levelled under each ski strip and the drop zone, then built as a
// faceted, flat-shaded mesh coloured by height and slope: snow, wind-scoured rock, grey shingle.
// heightAt() reads the same grid the mesh is built from, so the skis meet the ground you see.
import * as THREE from '../vendor/three.module.min.js';
import { PALETTE, WORLD } from './config.js';
import { clamp, fbm, lerp, smoothstep, valueNoise } from './noise.js';
import { DROP_ZONE, FIELDS, FJORD_PATH, headingVector } from './places.js';

function distanceToPath(x, z, path) {
  let best = Infinity;
  for (let i = 0; i < path.length - 1; i += 1) {
    const [ax, az] = path[i];
    const [bx, bz] = path[i + 1];
    const vx = bx - ax;
    const vz = bz - az;
    const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
    best = Math.min(best, Math.hypot(x - (ax + vx * t), z - (az + vz * t)));
  }
  return best;
}

/** Raw mountains and coast before any carving: about -90 m offshore up to 900 m on the ridges. */
function naturalHeight(x, z, seed) {
  const half = WORLD.size / 2;
  const nx = x / half;
  const nz = z / half;
  const coast = Math.hypot(nx * 1.02, nz * 1.12) + fbm(x * 0.00045, z * 0.00045, seed + 5, 3) * 0.2;
  const land = smoothstep(0.96, 0.7, coast);
  const hills = fbm(x * 0.00042, z * 0.00042, seed, 5) * 0.5 + 0.5;
  const ridge = 1 - Math.abs(valueNoise(x * 0.00062 + 11.3, z * 0.00062 - 4.1, seed + 99));
  const ridge2 = 1 - Math.abs(valueNoise(x * 0.0014 - 2.7, z * 0.0014 + 8.9, seed + 7));
  const mountains = ridge ** 3 * 640 + ridge2 ** 2 * 120;
  return land * (hills * 260 + mountains) - (1 - land) * 90 - 18;
}

function fieldBlend(x, z, field) {
  const d = headingVector(field.heading);
  const dx = x - field.x;
  const dz = z - field.z;
  const along = Math.abs(dx * d.x + dz * d.z);
  const across = Math.abs(dx * -d.z + dz * d.x);
  const out = Math.max(along - (field.length / 2 + 160), across - 120, 0);
  return smoothstep(260, 0, out);
}

/**
 * Each strip keeps its approaches clear: within 3 km of either end, a corridor along the
 * extended centre line is cut down to a 4 percent slope rising away from the threshold.
 */
function clearApproaches(h, x, z) {
  for (const field of FIELDS) {
    const d = headingVector(field.heading);
    const dx = x - field.x;
    const dz = z - field.z;
    const beyond = Math.abs(dx * d.x + dz * d.z) - field.length / 2;
    const across = Math.abs(dx * -d.z + dz * d.x);
    if (beyond < 0 || beyond > 3200 || across > 520) continue;
    const cap = field.elev - 4 + beyond * 0.026 + Math.max(0, across - 160) * 0.3;
    if (h > cap) h = lerp(h, cap, smoothstep(520, 260, across) * smoothstep(3200, 2600, beyond));
  }
  return h;
}

/** The finished height at (x, z): nature, then the fjord, then the levelled strips. */
export function shapeHeight(x, z, seed = WORLD.seed) {
  let h = naturalHeight(x, z, seed);
  const s = distanceToPath(x, z, FJORD_PATH);
  const walls = smoothstep(1000, 450, s) * smoothstep(150, 450, s);
  h += walls * 95;
  const floor = smoothstep(560, 140, s);
  h = lerp(h, -40, floor * floor * (3 - 2 * floor));
  h = clearApproaches(h, x, z);
  // Each strip sits in an open basin: the ground rises from it at no more than a 12 percent grade.
  for (const field of FIELDS) {
    const dist = Math.hypot(x - field.x, z - field.z);
    const rim = field.elev + Math.max(0, dist - field.length / 2) * 0.12;
    if (h > rim) h = lerp(h, rim, smoothstep(2000, 700, dist));
  }
  for (const field of FIELDS) h = lerp(h, field.elev, fieldBlend(x, z, field));
  const dz = Math.hypot(x - DROP_ZONE.x, z - DROP_ZONE.z);
  h = lerp(h, DROP_ZONE.elev, smoothstep(DROP_ZONE.radius + 260, DROP_ZONE.radius, dz));
  return h;
}

function faceColour(h, slope, x, z, seed) {
  const n = valueNoise(x * 0.01, z * 0.01, seed + 31) * 0.5 + 0.5;
  if (h < 2.5) return PALETTE.shingle;
  // Steep faces show the bedding of the rock: bands about 40 m thick, alternately dark and pale.
  if (slope > 0.62) return Math.floor(h / 40 + n * 0.8) % 2 ? PALETTE.rock : PALETTE.rockLight;
  if (h < 9 && slope > 0.08) return PALETTE.shingle;
  if (slope > 0.44 && n > 0.35) return PALETTE.rockLight;
  if (h < 40 && slope < 0.2 && n > 0.72) return PALETTE.moss;
  return n > 0.45 ? PALETTE.snow : PALETTE.snowShade;
}

/** Build the height grid, the mesh and the ground queries the flight model needs. */
export function createTerrain(seed = WORLD.seed) {
  const n = WORLD.cells;
  const size = WORLD.size;
  const cell = size / n;
  const half = size / 2;
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j += 1) {
    for (let i = 0; i <= n; i += 1) heights[j * (n + 1) + i] = shapeHeight(-half + i * cell, -half + j * cell, seed);
  }
  const at = (i, j) => heights[clamp(j, 0, n) * (n + 1) + clamp(i, 0, n)];

  /** Ground height under (x, z), interpolated on the same triangles the mesh draws. */
  function heightAt(x, z) {
    const gx = (x + half) / cell;
    const gz = (z + half) / cell;
    const i = Math.floor(gx);
    const j = Math.floor(gz);
    const fx = gx - i;
    const fz = gz - j;
    const h00 = at(i, j);
    const h10 = at(i + 1, j);
    const h01 = at(i, j + 1);
    const h11 = at(i + 1, j + 1);
    if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }

  /** What the skis meet: the ground, or the sea's surface where the ground is under water. */
  function surfaceAt(x, z) {
    const h = heightAt(x, z);
    return { height: Math.max(h, WORLD.seaLevel), water: h < WORLD.seaLevel };
  }

  /** Slope at (x, z): 0 is level, 1 is a 45 degree face. */
  function slopeAt(x, z) {
    const e = cell * 0.5;
    const gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
    const gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
    return Math.hypot(gx, gz);
  }

  const positions = new Float32Array(n * n * 18);
  const colours = new Float32Array(n * n * 18);
  let p = 0;
  const push = (x, y, z, c) => {
    positions[p] = x;
    positions[p + 1] = y;
    positions[p + 2] = z;
    colours[p] = c[0];
    colours[p + 1] = c[1];
    colours[p + 2] = c[2];
    p += 3;
  };
  const tri = (ax, az, ay, bx, bz, by, cx, cz, cy) => {
    const mh = (ay + by + cy) / 3;
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const slope = Math.hypot(nx, nz) / Math.abs(ny || 1e-6);
    const c = faceColour(mh, slope, (ax + bx + cx) / 3, (az + bz + cz) / 3, seed);
    push(ax, ay, az, c);
    push(bx, by, bz, c);
    push(cx, cy, cz, c);
  };
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const x0 = -half + i * cell;
      const z0 = -half + j * cell;
      const x1 = x0 + cell;
      const z1 = z0 + cell;
      tri(x0, z0, at(i, j), x0, z1, at(i, j + 1), x1, z0, at(i + 1, j));
      tri(x1, z1, at(i + 1, j + 1), x1, z0, at(i + 1, j), x0, z1, at(i, j + 1));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.receiveShadow = false;

  return { mesh, heightAt, surfaceAt, slopeAt, heights, cells: n, size };
}
