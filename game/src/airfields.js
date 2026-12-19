// What stands on the ground at each named place: the ski strips with their painted markings,
// orange edge cones and threshold lamps, the station huts, radio masts, fuel drums and a
// windsock that hangs downwind, and the Mosshamn hut beside its three drop targets.
import * as THREE from '../vendor/three.module.min.js';
import { PALETTE, WIND } from './config.js';
import { DROP_ZONE, FIELDS } from './places.js';

const mat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const lamp = (color) => new THREE.MeshBasicMaterial({ color });

/** A canvas-painted strip: compacted snow, threshold bars, runway numbers and a dashed centre line. */
function runwayTexture(field) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 2048;
  const g = canvas.getContext('2d');
  g.fillStyle = '#6e695f';
  g.fillRect(0, 0, 128, 2048);
  for (let i = 0; i < 900; i += 1) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    g.fillRect(Math.random() * 128, Math.random() * 2048, 3 + Math.random() * 8, 2);
  }
  g.fillStyle = '#f1ece0';
  const bars = 6;
  for (let b = 0; b < bars; b += 1) {
    const x = 10 + b * 19;
    g.fillRect(x, 14, 9, 90);
    g.fillRect(x, 2048 - 104, 9, 90);
  }
  for (let y = 300; y < 2048 - 300; y += 90) g.fillRect(61, y, 6, 46);
  const from = Math.round(((field.heading + 180) % 360) / 10) || 36;
  const to = Math.round(field.heading / 10) || 36;
  g.font = 'bold 64px "Avenir Next Condensed", "Arial Narrow", sans-serif';
  g.textAlign = 'center';
  // The canvas top is the strip's far end (the heading's direction). A pilot landing on the
  // heading reads its number upright at the near end; the reciprocal is painted at the far end,
  // turned round for pilots landing the other way.
  g.save();
  g.translate(64, 2048 - 150);
  g.fillText(String(to).padStart(2, '0'), 0, 0);
  g.restore();
  g.save();
  g.translate(64, 150);
  g.rotate(Math.PI);
  g.fillText(String(from).padStart(2, '0'), 0, 0);
  g.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function hut(width, depth, height, wallColor, roofColor) {
  const group = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat(wallColor));
  walls.position.y = height / 2;
  group.add(walls);
  // A three-sided cylinder laid along X with its apex up is a gable roof; squash it to a 25 degree pitch.
  const r = depth * 0.62;
  const roofGeom = new THREE.CylinderGeometry(r, r, width * 1.08, 3, 1);
  roofGeom.rotateZ(Math.PI / 2);
  roofGeom.rotateX(-Math.PI / 2);
  roofGeom.scale(1, 0.45, 1);
  const roof = new THREE.Mesh(roofGeom, mat(roofColor));
  roof.position.y = height + r * 0.5 * 0.45;
  group.add(roof);
  return group;
}

function radioMast(height) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.45, height, 5), mat(0xd0cbc2));
  pole.position.y = height / 2;
  group.add(pole);
  for (let i = 0; i < 4; i += 1) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, height / 9, 5), mat(PALETTE.hullRed));
    band.position.y = height * (0.15 + i * 0.22);
    group.add(band);
  }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.7, 6, 4), lamp(0xff5a3a));
  beacon.position.y = height + 0.4;
  group.add(beacon);
  return group;
}

/** A windsock on a post, its cone pointing the way the wind blows. */
function windsock() {
  const group = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 6, 5), mat(0x3a3a3a));
  post.position.y = 3;
  group.add(post);
  const sockGeom = new THREE.CylinderGeometry(0.75, 0.3, 4, 8, 1, true);
  sockGeom.rotateX(Math.PI / 2);
  const sock = new THREE.Mesh(sockGeom, new THREE.MeshLambertMaterial({ color: 0xe8692e, side: THREE.DoubleSide }));
  sock.position.set(0, 5.8, -2);
  group.add(sock);
  group.rotation.y = -((WIND.fromDeg + 180) * Math.PI) / 180;
  return group;
}

function fuelDrums(count) {
  const group = new THREE.Group();
  for (let i = 0; i < count; i += 1) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.3, 8), mat(i % 3 === 0 ? 0x2f5d7c : 0x8c2a22));
    drum.position.set((i % 4) * 1.4, 0.65, Math.floor(i / 4) * 1.4);
    group.add(drum);
  }
  return group;
}

function buildStrip(field) {
  const group = new THREE.Group();
  group.position.set(field.x, field.elev, field.z);
  group.rotation.y = -(field.heading * Math.PI) / 180;
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(field.width, field.length),
    new THREE.MeshLambertMaterial({ map: runwayTexture(field) }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = 0.08;
  strip.receiveShadow = true;
  group.add(strip);
  const cone = new THREE.ConeGeometry(0.8, 1.6, 5);
  const coneMat = mat(0xe36a2c);
  for (let z = -field.length / 2; z <= field.length / 2; z += 50) {
    for (const side of [-1, 1]) {
      const c = new THREE.Mesh(cone, coneMat);
      c.position.set(side * (field.width / 2 + 2.5), 0.55, z);
      group.add(c);
    }
  }
  const box = new THREE.BoxGeometry(1.1, 0.7, 0.7);
  for (let i = -3; i <= 3; i += 1) {
    const near = new THREE.Mesh(box, lamp(0x6fe08a));
    near.position.set(i * (field.width / 7), 0.35, field.length / 2 + 3);
    group.add(near);
    const far = new THREE.Mesh(box, lamp(0xff5040));
    far.position.set(i * (field.width / 7), 0.35, -field.length / 2 - 3);
    group.add(far);
  }
  const huts = [
    [14, 9, 4.2, 0x8e2f25, 0x3b3532, 0],
    [10, 8, 3.6, 0xc8963a, 0x3b3532, 22],
    [18, 12, 6.5, 0x4d6a7c, 0x2f2c2a, -26],
  ];
  const baseX = field.width / 2 + 48;
  huts.forEach(([w, d, h, wall, roof, z], i) => {
    if (!field.home && i === 2) return;
    const building = hut(w, d, h, wall, roof);
    building.position.set(baseX + (i % 2) * 6, -0.2, z);
    group.add(building);
  });
  const mast = radioMast(field.home ? 26 : 18);
  mast.position.set(baseX + 22, 0, 12);
  group.add(mast);
  const sock = windsock();
  sock.position.set(-(field.width / 2 + 18), 0, field.length / 2 - 120);
  sock.rotation.y += (field.heading * Math.PI) / 180;
  group.add(sock);
  const drums = fuelDrums(field.home ? 11 : 6);
  drums.position.set(baseX - 6, 0, 40);
  group.add(drums);
  return group;
}

/** The painted drop targets and the hut at Mosshamn; `targets` come back for the drop mission. */
function buildDropZone() {
  const group = new THREE.Group();
  const targets = [];
  for (const t of DROP_ZONE.targets) {
    const target = new THREE.Group();
    target.position.set(t.x, DROP_ZONE.elev + 0.12, t.z);
    const radii = [[30, 34], [18, 22], [0, 8]];
    radii.forEach(([inner, outer]) => {
      const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40), new THREE.MeshLambertMaterial({ color: PALETTE.ringOrange }));
      ring.rotation.x = -Math.PI / 2;
      ring.receiveShadow = true;
      target.add(ring);
    });
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.2, 7, 0.2), mat(0x333333));
    flag.position.set(36, 3.5, 0);
    target.add(flag);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshLambertMaterial({ color: 0xe36a2c, side: THREE.DoubleSide }));
    cloth.position.set(37.3, 6.2, 0);
    target.add(cloth);
    group.add(target);
    targets.push(target);
  }
  const shed = hut(9, 7, 3.4, 0x8e2f25, 0x3b3532);
  shed.position.set(DROP_ZONE.x + 20, DROP_ZONE.elev - 0.2, DROP_ZONE.z + 80);
  group.add(shed);
  return { group, targets };
}

/** Put every strip and the drop zone into `scene`. */
export function buildPlaces(scene) {
  for (const field of FIELDS) scene.add(buildStrip(field));
  const drop = buildDropZone();
  scene.add(drop.group);
  return { dropTargets: drop.targets };
}
