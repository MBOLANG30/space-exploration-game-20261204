// Starfall Survey — configuration: every tunable number of the game in one place.
// A 2D canvas space-exploration game: pilot a survey ship across three star
// systems, scan planets, harvest Helium-3 and data cores, recover three lost
// artifacts, mind your fuel, and dodge asteroids and solar flares.

export const GAME_TITLE = 'STARFALL SURVEY';
export const GAME_SUBTITLE = 'a survey of the Vela Drift — three systems, twelve worlds, three lost artifacts';

// Canvas the game draws into (fixed internal resolution, scaled by CSS).
export const VIEW_W = 1280;
export const VIEW_H = 720;

// The star chart the ship flies in (world units, pixels).
export const WORLD_W = 5600;
export const WORLD_H = 3800;

// Fixed world seed: the same chart every run, so screenshots are reproducible.
export const WORLD_SEED = 20261204;

// Ship handling.
export const SHIP = {
  radius: 14,
  thrustAccel: 260,
  boostAccel: 430,
  drag: 0.35,
  maxSpeed: 330,
  boostMaxSpeed: 520,
  turnRate: 5.2,
  hullMax: 100,
  fuelMax: 100,
  thrustFuelPerSec: 1.1,
  boostFuelPerSec: 2.6,
  idleFuelPerSec: 0.05,
  scanFuelPerSec: 0.4,
  asteroidDamage: 14,
  flareDamagePerSec: 2.5,
};

// Scanning a planet: hold E inside scan range until the ring fills.
export const SCAN = {
  range: 118,
  seconds: 2.6,
};

// Solar flares: a warning, then radiation that hurts unless a planet shields you.
export const FLARE = {
  firstAtSec: 42,
  everySec: 55,
  warnSec: 5,
  activeSec: 9,
  shieldRange: 150,
};

// Fuel depots: dock close and hold E to turn Helium-3 into fuel.
export const DEPOT = {
  range: 90,
  he3PerRefuel: 10,
  fuelPerRefuel: 34,
};

// Win condition: survey every planet and recover every artifact.
export const WIN = {
  planetsToSurvey: 12,
  artifactsToFind: 3,
};

// Scoring, shown on the end screen.
export const SCORE = {
  perDataCore: 100,
  perHe3: 5,
  perArtifact: 500,
  timeBonusPerSec: 2,
};

// Colours of the fiction: deep space, warm stars, cold HUD glass.
export const COLORS = {
  spaceTop: '#070b1d',
  spaceBottom: '#02030a',
  hudPanel: 'rgba(8, 18, 38, 0.78)',
  hudBorder: 'rgba(120, 190, 255, 0.35)',
  hudText: '#cfe8ff',
  hudDim: '#7fa8cc',
  hudAccent: '#ffd166',
  hudDanger: '#ff5d5d',
  hudGood: '#7dff9e',
  logText: '#b8d4ea',
};
