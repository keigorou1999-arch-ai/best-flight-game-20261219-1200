// The Svalbard-like Halde archipelago's named places: three ski strips, the Mosshamn drop zone
// and the Ravn Fjord, whose course the terrain carves and whose gates the survey flies through.
// Headings are compass degrees (0 = north = -Z, 90 = east = +X); positions are metres.

export const FIELDS = [
  { id: 'halde', name: 'Port Halde', short: 'HALDE', x: -3800, z: 2400, heading: 255, length: 950, width: 34, elev: 14, home: true },
  { id: 'kvitness', name: 'Kvitness Station', short: 'KVITNESS', x: 3000, z: -2300, heading: 290, length: 800, width: 30, elev: 160 },
  { id: 'ravn', name: 'Ravnfjord Camp', short: 'RAVN CAMP', x: 3900, z: 3300, heading: 320, length: 560, width: 26, elev: 45 },
];

/** Mosshamn Hut: a flat shelf where the serum crates are dropped onto three painted targets. */
export const DROP_ZONE = {
  id: 'mosshamn',
  name: 'Mosshamn Hut',
  x: -1200,
  z: -3400,
  elev: 210,
  radius: 260,
  targets: [
    { x: -1340, z: -3420 },
    { x: -1200, z: -3400 },
    { x: -1060, z: -3380 },
  ],
};

/** The centre line of the Ravn Fjord, west to east: a deep channel between steep walls. */
export const FJORD_PATH = [
  [-6400, -300],
  [-4700, -900],
  [-3300, -1150],
  [-1900, -500],
  [-500, 450],
  [900, 650],
  [2000, 150],
  [2900, 900],
];

/** The eight survey gates, each standing across the fjord at its own height. */
export const SURVEY_GATES = [
  { x: -4700, z: -900, y: 70 },
  { x: -3900, z: -1080, y: 60 },
  { x: -3000, z: -1050, y: 85 },
  { x: -2200, z: -660, y: 55 },
  { x: -1300, z: -60, y: 95 },
  { x: -400, z: 500, y: 70 },
  { x: 700, z: 640, y: 60 },
  { x: 1700, z: 330, y: 110 },
];

export function fieldById(id) {
  return FIELDS.find((f) => f.id === id);
}

/** Unit vector of a compass heading on the ground plane. */
export function headingVector(deg) {
  const r = (deg * Math.PI) / 180;
  return { x: Math.sin(r), z: -Math.cos(r) };
}

/**
 * Where (x, z) sits on a field's runway: `along` metres from the centre toward the heading,
 * `across` metres right of the centre line, and whether that is on the strip itself.
 */
export function runwayFrame(field, x, z) {
  const d = headingVector(field.heading);
  const dx = x - field.x;
  const dz = z - field.z;
  const along = dx * d.x + dz * d.z;
  const across = dx * -d.z + dz * d.x;
  const on = Math.abs(along) <= field.length / 2 && Math.abs(across) <= field.width / 2 + 4;
  return { along, across, on };
}

/** The field whose strip (x, z) is on, or null. */
export function fieldUnder(x, z) {
  for (const field of FIELDS) if (runwayFrame(field, x, z).on) return field;
  return null;
}
