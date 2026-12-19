// Every tuning number of Ice Mail in one place: the world, the Tern K-2's airframe, the wind,
// the landing grades and the palette. Units are SI (metres, seconds, kilograms) unless a name
// says otherwise; the HUD converts to knots, feet and feet per minute for the pilot.

/** Fixed physics step: the flight model advances 120 times a simulated second. */
export const STEP = 1 / 120;

export const M_TO_FT = 3.28084;
export const MS_TO_KT = 1.94384;
export const MS_TO_FPM = 196.85;
export const G = 9.81;

/** The Svalbard-like archipelago: a square of terrain, sea all round it. */
export const WORLD = {
  size: 14000,
  cells: 280,
  seaLevel: 0,
  seed: 1931,
};

/** The Tern K-2, a fictional high-wing ski plane: numbers sized like a real four-seat bush plane. */
export const AIRFRAME = {
  /** Empty mass with the pilot; fuel and cargo are added on top (see CARGO). */
  emptyMass: 1060,
  wingArea: 17.4,
  airDensity: 1.25,
  maxThrust: 3700,
  cl0: 0.22,
  clSlope: 4.9,
  clMax: 1.45,
  stallAlpha: 0.26,
  cd0: 0.032,
  inducedK: 0.055,
  sideForce: 2.2,
  /** Rate-command authority at full deflection, radians per second. */
  pitchRate: 0.62,
  rollRate: 1.45,
  yawRate: 0.4,
  /** Height of the centre of gravity above the skis. */
  gearHeight: 1.55,
  halfSpan: 5.6,
  /** Never-exceed speed: beyond it the airframe takes damage. */
  vne: 86,
  fuelBurnIdle: 0.010,
  fuelBurnFull: 0.062,
  flapSteps: [0, 0.5, 1],
};

/**
 * Ice Mail's one rule: every mail sack pays, and every mail sack weighs. The pilot loads 0–12
 * sacks on the dispatch board; each adds 25 kg, the stall speed climbs with the square root of
 * the gross weight, and the pay sheet credits 60 kr a sack only if the sortie is delivered.
 * Avgas weighs 0.72 kg a litre, serum crates 30 kg each, the medevac patient 85 kg.
 */
export const CARGO = { sackKg: 25, sackPay: 60, maxSacks: 12, fuelKgPerL: 0.72, crateKg: 30, patientKg: 85 };

/** Surface friction of the skis on packed snow, and with the ski brakes down. */
export const GROUND = {
  rolling: 0.05,
  braking: 0.42,
  sideGrip: 2.6,
  restPitch: 0.035,
};

/** Wind from the north-west at 9 m/s (about 17 kt): a headwind outbound to the east. */
export const WIND = { fromDeg: 300, speed: 9 };

/** Touchdown sink rates in feet per minute, and the grade each band earns. */
export const LANDING_GRADES = [
  { maxFpm: 240, grade: 'GREASED', damage: 0, bonus: 300 },
  { maxFpm: 480, grade: 'SMOOTH', damage: 0, bonus: 180 },
  { maxFpm: 760, grade: 'FIRM', damage: 6, bonus: 60 },
  { maxFpm: 1100, grade: 'HARD', damage: 34, bonus: 0 },
];
export const CRASH_BANK_DEG = 14;
export const CRASH_PITCH_DEG = -7;
/** Fastest touchdown the skis survive, in knots: on a prepared strip and on open snow. */
export const MAX_TOUCHDOWN_KT = { strip: 82, open: 58 };

export const PALETTE = {
  skyZenith: 0x3f6690,
  skyHorizon: 0xf0cfae,
  fog: 0xdcc9b5,
  sea: 0x2c4a55,
  snow: [0.93, 0.94, 0.95],
  snowShade: [0.84, 0.87, 0.9],
  rock: [0.37, 0.35, 0.34],
  rockLight: [0.49, 0.46, 0.43],
  shingle: [0.55, 0.52, 0.47],
  moss: [0.56, 0.55, 0.43],
  runway: 0x4d4a47,
  paint: 0xf2eee4,
  hullRed: 0xb8322a,
  hullCream: 0xefe4cc,
  tipYellow: 0xe2b23a,
  ringOrange: 0xe0642c,
};

export const BEST_KEY = 'icemail.ledger.v1';
