// Starfall Survey — the star chart: three systems, twelve planets, asteroid
// belts, fuel depots and the solar-flare clock. Pure data and logic, no DOM,
// so the rules can be tested headlessly.

import { COLORS, DEPOT, FLARE, SCAN, SHIP, WIN, WORLD_H, WORLD_SEED, WORLD_W } from './config.js';
import { clamp, distance, mulberry32, pick, range } from './random.js';

// Planet kinds, each with its own palette and the resources it hides.
const KINDS = {
  rocky: { colors: ['#b08968', '#7f6a55', '#d9b48f'], he3: [6, 14], data: [0, 1] },
  ocean: { colors: ['#2e6fb0', '#1d4e89', '#7fc4e8'], he3: [10, 20], data: [1, 2] },
  desert: { colors: ['#c98f3d', '#a86f2a', '#e8c07a'], he3: [8, 16], data: [1, 2] },
  ice: { colors: ['#bcd8e8', '#8fb8cc', '#eef7ff'], he3: [14, 26], data: [1, 3] },
  gas: { colors: ['#c9a86a', '#9c7f4e', '#e8d49a'], he3: [22, 34], data: [2, 3] },
  jungle: { colors: ['#3f8f4f', '#2a6b38', '#8fd07a'], he3: [8, 15], data: [2, 3] },
};

const SYSTEM_DEFS = [
  {
    name: 'VELA PRIME',
    star: { x: 1000, y: 900, radius: 74, color: '#ffd166', glow: '#ff9d00' },
    planets: [
      { name: 'Tarsis', kind: 'rocky', orbit: 250, angle: 0.6, radius: 30, artifact: false },
      { name: 'Mirell', kind: 'ocean', orbit: 360, angle: 2.4, radius: 38, artifact: false },
      { name: 'Kargath', kind: 'desert', orbit: 480, angle: 4.1, radius: 34, artifact: true },
      { name: 'Halcyon', kind: 'ice', orbit: 600, angle: 5.5, radius: 28, artifact: false },
    ],
  },
  {
    name: 'KESTREL REACH',
    star: { x: 2900, y: 850, radius: 66, color: '#ff9a5c', glow: '#ff5c1f' },
    planets: [
      { name: 'Ostrum', kind: 'gas', orbit: 240, angle: 1.2, radius: 46, artifact: false },
      { name: 'Venn', kind: 'jungle', orbit: 350, angle: 3.0, radius: 36, artifact: false },
      { name: 'Sable', kind: 'rocky', orbit: 470, angle: 4.6, radius: 30, artifact: true },
      { name: 'Ilyra', kind: 'ocean', orbit: 590, angle: 0.2, radius: 34, artifact: false },
    ],
  },
  {
    name: 'AURIGA DEEP',
    star: { x: 4400, y: 2700, radius: 80, color: '#7fb8ff', glow: '#2f6bff' },
    planets: [
      { name: 'Nereid', kind: 'ice', orbit: 260, angle: 2.0, radius: 32, artifact: false },
      { name: 'Caldera', kind: 'desert', orbit: 370, angle: 3.8, radius: 40, artifact: false },
      { name: 'Voss', kind: 'gas', orbit: 490, angle: 5.2, radius: 48, artifact: true },
      { name: 'Thalassa', kind: 'ocean', orbit: 610, angle: 1.0, radius: 36, artifact: false },
    ],
  },
];

export function createWorld(seed = WORLD_SEED) {
  const rng = mulberry32(seed);
  const systems = SYSTEM_DEFS.map((def) => {
    const planets = def.planets.map((p) => {
      const kind = KINDS[p.kind];
      return {
        ...p,
        kind: p.kind,
        colors: kind.colors,
        orbitSpeed: (0.02 + rng() * 0.02) * (rng() < 0.5 ? 1 : -1),
        he3: Math.round(range(rng, kind.he3[0], kind.he3[1])),
        data: Math.round(range(rng, kind.data[0], kind.data[1])),
        surveyed: false,
        scanProgress: 0,
        x: def.star.x + Math.cos(p.angle) * p.orbit,
        y: def.star.y + Math.sin(p.angle) * p.orbit,
        hasRing: p.kind === 'gas' || rng() < 0.18,
      };
    });
    return {
      name: def.name,
      star: { ...def.star },
      planets,
      depot: {
        name: def.name.split(' ')[0] + ' Depot',
        x: def.star.x + 150,
        y: def.star.y - 190,
        radius: 20,
      },
    };
  });

  // Asteroid belts: a ring around each system plus scattered drifters.
  const asteroids = [];
  for (const system of systems) {
    const beltRadius = 700 + rng() * 120;
    const count = 14;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rng() * 0.4;
      const r = beltRadius + range(rng, -50, 50);
      asteroids.push({
        x: system.star.x + Math.cos(a) * r,
        y: system.star.y + Math.sin(a) * r,
        vx: range(rng, -14, 14),
        vy: range(rng, -14, 14),
        radius: range(rng, 9, 22),
        spin: range(rng, -1.2, 1.2),
        angle: rng() * Math.PI * 2,
        shade: pick(rng, ['#8a7f74', '#6e6a63', '#a39a8c']),
      });
    }
  }
  for (let i = 0; i < 16; i++) {
    asteroids.push({
      x: range(rng, 200, WORLD_W - 200),
      y: range(rng, 200, WORLD_H - 200),
      vx: range(rng, -10, 10),
      vy: range(rng, -10, 10),
      radius: range(rng, 8, 18),
      spin: range(rng, -1, 1),
      angle: rng() * Math.PI * 2,
      shade: pick(rng, ['#8a7f74', '#6e6a63', '#a39a8c']),
    });
  }

  // Nebula clouds: one soft tint per system, so each system reads as its
  // own place instead of the same black field everywhere.
  const nebulas = [];
  const nebulaTint = ['#2a1a5e', '#5e2a1a', '#1a3a5e'];
  systems.forEach((system, i) => {
    for (let n = 0; n < 3; n++) {
      nebulas.push({
        x: system.star.x + range(rng, -620, 620),
        y: system.star.y + range(rng, -520, 520),
        radius: range(rng, 260, 520),
        color: nebulaTint[i % nebulaTint.length],
        alpha: range(rng, 0.05, 0.11),
      });
    }
  });
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    const count = 90 + layer * 60;
    for (let i = 0; i < count; i++) {
      stars.push({
        x: rng() * WORLD_W,
        y: rng() * WORLD_H,
        layer,
        size: 0.6 + layer * 0.5 + rng() * 0.8,
        twinkle: rng() * Math.PI * 2,
        color: pick(rng, ['#ffffff', '#cfe8ff', '#ffe9b0', '#ffb0b0']),
      });
    }
  }

  return {
    seed,
    width: WORLD_W,
    height: WORLD_H,
    systems,
    asteroids,
    stars,
    nebulas,
    flare: { state: 'calm', systemIndex: 0, timer: FLARE.firstAtSec, activeTimer: 0 },
    elapsed: 0,
  };
}

export function allPlanets(world) {
  return world.systems.flatMap((s) => s.planets.map((p) => ({ ...p, system: s.name })));
}

export function surveyedCount(world) {
  return world.systems.reduce((n, s) => n + s.planets.filter((p) => p.surveyed).length, 0);
}

export function artifactsFound(world) {
  return world.systems.reduce((n, s) => n + s.planets.filter((p) => p.surveyed && p.artifact).length, 0);
}

export function nearestSystem(world, x, y) {
  let best = world.systems[0];
  let bestD = Infinity;
  for (const s of world.systems) {
    const d = distance(x, y, s.star.x, s.star.y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

export function planetAt(world, x, y, maxExtra = 0) {
  for (const s of world.systems) {
    for (const p of s.planets) {
      if (distance(x, y, p.x, p.y) <= p.radius + SCAN.range + maxExtra) return { planet: p, system: s };
    }
  }
  return null;
}

export function depotAt(world, x, y) {
  for (const s of world.systems) {
    if (distance(x, y, s.depot.x, s.depot.y) <= DEPOT.range) return { depot: s.depot, system: s };
  }
  return null;
}

export function updateWorld(world, dt, log) {
  world.elapsed += dt;
  for (const s of world.systems) {
    for (const p of s.planets) {
      p.angle += p.orbitSpeed * dt;
      p.x = s.star.x + Math.cos(p.angle) * p.orbit;
      p.y = s.star.y + Math.sin(p.angle) * p.orbit;
    }
  }
  for (const a of world.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.angle += a.spin * dt;
    if (a.x < 40) a.x = world.width - 40;
    if (a.x > world.width - 40) a.x = 40;
    if (a.y < 40) a.y = world.height - 40;
    if (a.y > world.height - 40) a.y = 40;
  }

  // Solar flare clock: calm -> warning -> active -> calm, rotating systems.
  const f = world.flare;
  if (f.state === 'calm') {
    f.timer -= dt;
    if (f.timer <= 0) {
      f.state = 'warning';
      f.timer = FLARE.warnSec;
      f.systemIndex = (f.systemIndex + 1) % world.systems.length;
      const sys = world.systems[f.systemIndex];
      log(`SOLAR FLARE WARNING — ${sys.name} in ${FLARE.warnSec}s. Shelter behind a planet!`, 'warn');
    }
  } else if (f.state === 'warning') {
    f.timer -= dt;
    if (f.timer <= 0) {
      f.state = 'active';
      f.timer = FLARE.activeSec;
      log(`SOLAR FLARE ACTIVE over ${world.systems[f.systemIndex].name} — take cover!`, 'warn');
    }
  } else {
    f.timer -= dt;
    if (f.timer <= 0) {
      f.state = 'calm';
      f.timer = FLARE.everySec;
      log('Flare passed. Radiation levels normal.', 'info');
    }
  }
}

// Is the ship shielded from the active flare by any nearby planet?
export function flareShielded(world, x, y) {
  if (world.flare.state !== 'active') return true;
  for (const s of world.systems) {
    for (const p of s.planets) {
      if (distance(x, y, p.x, p.y) <= p.radius + FLARE.shieldRange) return true;
    }
  }
  return false;
}

// Scan channel: returns an event object when a scan completes, else null.
export function updateScan(world, ship, dt, log) {
  const hit = planetAt(world, ship.x, ship.y);
  if (!hit) {
    for (const s of world.systems) for (const p of s.planets) p.scanProgress = Math.max(0, p.scanProgress - dt * 0.4);
    return null;
  }
  const p = hit.planet;
  if (p.surveyed) return null;
  p.scanProgress = clamp(p.scanProgress + dt / SCAN.seconds, 0, 1);
  if (p.scanProgress >= 1) {
    p.surveyed = true;
    const found = { planet: p.name, system: hit.system.name, he3: p.he3, data: p.data, artifact: p.artifact };
    log(`SURVEYED ${p.name} (${hit.system.name}) — +${p.he3} He-3, +${p.data} data core${p.data === 1 ? '' : 's'}`, 'good');
    if (p.artifact) log(`ARTIFACT RECOVERED on ${p.name}! An ancient star-chart fragment. (${artifactsFound(world)}/${WIN.artifactsToFind})`, 'good');
    return found;
  }
  return null;
}

export { COLORS, SHIP, WIN };
