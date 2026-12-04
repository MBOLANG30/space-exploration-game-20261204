// Starfall Survey — screenshot staging: ?shot= on the URL renders one fixed,
// real game state for the maker's screenshots. A plain load shows the title
// screen; these presets only set starting values the game itself then owns.

import { formatClock } from './random.js';

function findPlanet(world, name) {
  for (const s of world.systems) {
    for (const p of s.planets) {
      if (p.name === name) return { planet: p, system: s };
    }
  }
  return null;
}

function placeShipNear(ship, planet, dx, dy) {
  ship.x = planet.x + dx;
  ship.y = planet.y + dy;
  ship.vx = 40;
  ship.vy = -25;
  ship.angle = Math.atan2(-25, 40);
  ship.thrusting = true;
  // Hold station off the planet's shoulder, not on top of it.
  ship.navTarget = { x: planet.x + dx + 40, y: planet.y + dy - 30 };
}

function surveyedLine(p, systemName) {
  return `SURVEYED ${p.name} (${systemName}) — +${p.he3} He-3, +${p.data} data core${p.data === 1 ? '' : 's'}`;
}

export function applyShot(shot, world, ship, addLog) {
  const t = (text, kind) => addLog(text, kind);
  if (shot === 'start') {
    // Title screen: nothing to stage, the loop draws Vela Prime behind it.
    return null;
  }

  if (shot === 'play') {
    world.elapsed = 252;
    const tarsis = findPlanet(world, 'Tarsis').planet;
    const kargath = findPlanet(world, 'Kargath').planet;
    tarsis.surveyed = true;
    kargath.surveyed = true;
    const { planet } = findPlanet(world, 'Mirell');
    placeShipNear(ship, planet, 70, -45);
    planet.scanProgress = 0.55;
    ship.fuel = 71;
    ship.hull = 92;
    ship.he3 = tarsis.he3 + kargath.he3 - 10;
    ship.data = tarsis.data + kargath.data;
    ship.artifacts = 1;
    t('SS Wayfinder launched from Vela Prime. Survey the Drift.', 'info');
    t(surveyedLine(tarsis, 'VELA PRIME'), 'good');
    t(`ARTIFACT RECOVERED on Kargath! An ancient star-chart fragment. (1/3)`, 'good');
    t('HULL HIT — asteroid impact! Hull 92%.', 'bad');
    t('Refuelled at Vela Depot: -10 He-3, +34 fuel.', 'good');
    t('Scanning Mirell… hold E to complete the survey.', 'info');
    return { state: 'playing', log: null, score: 0, reason: '' };
  }

  if (shot === 'play2') {
    world.elapsed = 618;
    const tarsis = findPlanet(world, 'Tarsis').planet;
    const kargath = findPlanet(world, 'Kargath').planet;
    const ostrum = findPlanet(world, 'Ostrum').planet;
    const venn = findPlanet(world, 'Venn').planet;
    const sable = findPlanet(world, 'Sable').planet;
    tarsis.surveyed = true;
    kargath.surveyed = true;
    ostrum.surveyed = true;
    venn.surveyed = true;
    sable.surveyed = true;
    const { planet } = findPlanet(world, 'Ilyra');
    placeShipNear(ship, planet, 80, -40);
    planet.scanProgress = 0.8;
    ship.fuel = 48;
    ship.hull = 76;
    ship.he3 = tarsis.he3 + kargath.he3 + ostrum.he3 + venn.he3 + sable.he3 - 20;
    ship.data = tarsis.data + kargath.data + ostrum.data + venn.data + sable.data;
    ship.artifacts = 2;
    world.flare.state = 'warning';
    world.flare.systemIndex = 1;
    world.flare.timer = 3;
    t(surveyedLine(ostrum, 'KESTREL REACH'), 'good');
    t(surveyedLine(venn, 'KESTREL REACH'), 'good');
    t('ARTIFACT RECOVERED on Sable! An ancient star-chart fragment. (2/3)', 'good');
    t('SOLAR FLARE WARNING — KESTREL REACH in 5s. Shelter behind a planet!', 'warn');
    t('Scanning Ilyra… hold E to complete the survey.', 'info');
    return { state: 'playing', log: null, score: 0, reason: '' };
  }

  if (shot === 'end') {
    world.elapsed = 1247;
    let totalHe3 = 0;
    let totalData = 0;
    for (const s of world.systems) {
      for (const p of s.planets) {
        p.surveyed = true;
        totalHe3 += p.he3;
        totalData += p.data;
      }
    }
    const { planet } = findPlanet(world, 'Voss');
    placeShipNear(ship, planet, 120, -40);
    ship.thrusting = false;
    ship.fuel = 36;
    ship.hull = 81;
    ship.he3 = totalHe3;
    ship.data = totalData;
    ship.artifacts = 3;
    ship.score = totalData * 100 + totalHe3 * 5 + 3 * 500 + Math.round((3600 - 1247) * 2);
    const tarsis = findPlanet(world, 'Tarsis').planet;
    const ostrum = findPlanet(world, 'Ostrum').planet;
    const nereid = findPlanet(world, 'Nereid').planet;
    const thalassa = findPlanet(world, 'Thalassa').planet;
    t(surveyedLine(tarsis, 'VELA PRIME'), 'good');
    t('ARTIFACT RECOVERED on Kargath! An ancient star-chart fragment. (1/3)', 'good');
    t(surveyedLine(ostrum, 'KESTREL REACH'), 'good');
    t('ARTIFACT RECOVERED on Sable! An ancient star-chart fragment. (2/3)', 'good');
    t(surveyedLine(nereid, 'AURIGA DEEP'), 'good');
    t('ARTIFACT RECOVERED on Voss! An ancient star-chart fragment. (3/3)', 'good');
    t(surveyedLine(thalassa, 'AURIGA DEEP'), 'good');
    t('Flare passed. Radiation levels normal.', 'info');
    t('All twelve worlds surveyed. The Drift is charted.', 'good');
    return {
      state: 'won',
      log: null,
      score: ship.score,
      reason: 'All twelve worlds surveyed and all three artifacts recovered. The Drift is charted.',
    };
  }

  return null;
}

export { formatClock };
