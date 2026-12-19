// The stage the archipelago sits on: a low polar sun that casts the aircraft's shadow, a sky dome painted from apricot at the
// horizon to slate blue overhead, fog of the same horizon colour, and the cold sea.
import * as THREE from '../vendor/three.module.min.js';
import { PALETTE } from './config.js';

function buildSkyDome() {
  const geometry = new THREE.SphereGeometry(30000, 32, 16);
  const colours = [];
  const zenith = new THREE.Color(PALETTE.skyZenith);
  const horizon = new THREE.Color(PALETTE.skyHorizon);
  // A pale band between the warm horizon and the blue overhead, so the two never mix to grey.
  const band = new THREE.Color(0xd6dde3);
  const c = new THREE.Color();
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i) / 30000;
    const t = Math.pow(Math.max(0, y), 0.5);
    if (t < 0.3) c.copy(horizon).lerp(band, t / 0.3);
    else c.copy(band).lerp(zenith, Math.min(1, (t - 0.3) / 0.55));
    if (y < 0) c.copy(horizon).multiplyScalar(0.92);
    colours.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const dome = new THREE.Mesh(geometry, material);
  dome.renderOrder = -1;
  return dome;
}

function buildSun() {
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(700, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff1d6, fog: false, depthWrite: false }),
  );
  return disc;
}

function buildSea() {
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(80000, 80000), new THREE.MeshLambertMaterial({ color: PALETTE.sea }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0;
  return sea;
}

/** Make the scene with its sky, sun, lights and sea; the caller adds terrain and props. */
export function createStage() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PALETTE.fog, 1800, 13000);
  const sky = buildSkyDome();
  scene.add(sky);
  const sunDir = new THREE.Vector3(-0.55, 0.22, 0.8).normalize();
  const sunDisc = buildSun();
  scene.add(sunDisc);
  const sun = new THREE.DirectionalLight(0xffd6a8, 3.3);
  sun.position.copy(sunDir).multiplyScalar(1000);
  // The low March sun throws the Tern's shadow four times its height across the snow: one
  // shadow map, 300 m square, that travels with the aircraft.
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 1, far: 2400 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.4;
  scene.add(sun);
  scene.add(sun.target);
  // Sky fill a shade bluer than the sun is warm, so slopes facing away from it read cold.
  scene.add(new THREE.HemisphereLight(0xb2c8e2, 0x6c6870, 1.3));
  scene.add(buildSea());

  /** Keep the sky and the sun centred on the camera, and the shadow map on `focus` (the aircraft). */
  function follow(camera, focus = camera.position) {
    sun.target.position.copy(focus);
    sun.position.copy(focus).addScaledVector(sunDir, 1200);
    sky.position.copy(camera.position);
    sunDisc.position.copy(camera.position).addScaledVector(sunDir, 24000);
    sunDisc.lookAt(camera.position);
  }
  return { scene, follow, sunDir };
}
