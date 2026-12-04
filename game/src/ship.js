// Starfall Survey — the survey ship: thrust-and-drift flight, fuel, hull and
// the cargo it carries home. Pure logic, no DOM, testable headlessly.

import { SHIP } from './config.js';
import { clamp, distance } from './random.js';

export function createShip(world) {
  // Start parked beside Tarsis, the first world of Vela Prime.
  const home = world.systems[0].planets[0];
  return {
    x: home.x + home.radius + 90,
    y: home.y - 40,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
    boosting: false,
    fuel: SHIP.fuelMax,
    hull: SHIP.hullMax,
    he3: 0,
    data: 0,
    artifacts: 0,
    score: 0,
    navTarget: null,
    asteroidCooldown: 0,
    flareCooldown: 0,
  };
}

// Steer toward the mouse nav target: returns a thrust vector, or null.
export function autopilotVector(ship) {
  if (!ship.navTarget) return null;
  const d = distance(ship.x, ship.y, ship.navTarget.x, ship.navTarget.y);
  if (d < 46) return null;
  const speed = Math.hypot(ship.vx, ship.vy);
  const want = Math.min(SHIP.maxSpeed, d * 1.6);
  const tx = ((ship.navTarget.x - ship.x) / d) * want - ship.vx;
  const ty = ((ship.navTarget.y - ship.y) / d) * want - ship.vy;
  const len = Math.hypot(tx, ty);
  if (len < 1) return null;
  return { x: tx / len, y: ty / len, strength: Math.min(1, len / 160) };
}

export function updateShip(ship, keys, dt, world) {
  // Keyboard thrust: WASD / arrows. Mouse nav target steers when no key held.
  let ax = 0;
  let ay = 0;
  const boost = keys.boost && ship.fuel > 0;
  if (keys.up) ay -= 1;
  if (keys.down) ay += 1;
  if (keys.left) ax -= 1;
  if (keys.right) ax += 1;
  if (ax === 0 && ay === 0) {
    const auto = autopilotVector(ship);
    if (auto) {
      ax = auto.x * auto.strength;
      ay = auto.y * auto.strength;
    }
  }
  const len = Math.hypot(ax, ay);
  ship.thrusting = len > 0 && ship.fuel > 0;
  ship.boosting = Boolean(boost && ship.thrusting);
  if (ship.thrusting) {
    const accel = ship.boosting ? SHIP.boostAccel : SHIP.thrustAccel;
    ship.vx += (ax / (len || 1)) * accel * dt;
    ship.vy += (ay / (len || 1)) * accel * dt;
    ship.angle = Math.atan2(ay, ax);
    ship.fuel = Math.max(0, ship.fuel - (ship.boosting ? SHIP.boostFuelPerSec : SHIP.thrustFuelPerSec) * dt);
  } else {
    ship.fuel = Math.max(0, ship.fuel - SHIP.idleFuelPerSec * dt);
  }

  // Drag and speed cap.
  const dragF = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= dragF;
  ship.vy *= dragF;
  const speed = Math.hypot(ship.vx, ship.vy);
  const cap = ship.boosting ? SHIP.boostMaxSpeed : SHIP.maxSpeed;
  if (speed > cap) {
    ship.vx = (ship.vx / speed) * cap;
    ship.vy = (ship.vy / speed) * cap;
  }

  ship.x = clamp(ship.x + ship.vx * dt, 30, world.width - 30);
  ship.y = clamp(ship.y + ship.vy * dt, 30, world.height - 30);
  if (ship.x <= 30 || ship.x >= world.width - 30) ship.vx *= -0.4;
  if (ship.y <= 30 || ship.y >= world.height - 30) ship.vy *= -0.4;

  ship.asteroidCooldown = Math.max(0, ship.asteroidCooldown - dt);
  ship.flareCooldown = Math.max(0, ship.flareCooldown - dt);
  return ship;
}

// Asteroid impacts: bounce off and take hull damage, once per cooldown.
export function checkAsteroids(world, ship, dt, log) {
  for (const a of world.asteroids) {
    const d = distance(ship.x, ship.y, a.x, a.y);
    if (d < a.radius + SHIP.radius) {
      const nx = (ship.x - a.x) / (d || 1);
      const ny = (ship.y - a.y) / (d || 1);
      ship.x = a.x + nx * (a.radius + SHIP.radius + 2);
      ship.y = a.y + ny * (a.radius + SHIP.radius + 2);
      ship.vx = nx * 140 + a.vx;
      ship.vy = ny * 140 + a.vy;
      if (ship.asteroidCooldown <= 0) {
        ship.hull = Math.max(0, ship.hull - SHIP.asteroidDamage);
        ship.asteroidCooldown = 1.2;
        log(`HULL HIT — asteroid impact! Hull ${Math.round(ship.hull)}%.`, 'bad');
        return { hit: true, damage: SHIP.asteroidDamage };
      }
      return { hit: true, damage: 0 };
    }
  }
  return { hit: false, damage: 0 };
}

// Flare radiation while unshielded: steady hull loss, logged once per second.
export function checkFlare(world, ship, dt, log) {
  if (world.flare.state !== 'active') return 0;
  const sys = world.systems[world.flare.systemIndex];
  if (distance(ship.x, ship.y, sys.star.x, sys.star.y) > 900) return 0;
  let shielded = false;
  for (const p of sys.planets) {
    if (distance(ship.x, ship.y, p.x, p.y) <= p.radius + 150) {
      shielded = true;
      break;
    }
  }
  if (shielded) return 0;
  ship.hull = Math.max(0, ship.hull - SHIP.flareDamagePerSec * dt);
  if (ship.flareCooldown <= 0) {
    ship.flareCooldown = 1;
    log('RADIATION — hull burning in the flare! Find a planet shadow.', 'bad');
  }
  return SHIP.flareDamagePerSec * dt;
}

export function shipOutOfFuel(ship) {
  return ship.fuel <= 0;
}

export function shipDestroyed(ship) {
  return ship.hull <= 0;
}
