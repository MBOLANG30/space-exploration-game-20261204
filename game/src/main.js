// Starfall Survey — the game loop: states (title / playing / paused / won /
// lost), the camera, the discovery log, depot refuelling and the score.
// The only file that touches the DOM and the clock.

import { COLORS, DEPOT, SCORE, SHIP, VIEW_H, VIEW_W, WIN, WORLD_SEED } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { clamp, distance, formatClock } from './random.js';
import { drawEnd, drawHud, drawNavTarget, drawParticles, drawTitle, drawWorld } from './render.js';
import { applyShot } from './shots.js';
import { checkAsteroids, checkFlare, createShip, shipDestroyed, shipOutOfFuel, updateShip } from './ship.js';
import { artifactsFound, createWorld, depotAt, planetAt, surveyedCount, updateScan, updateWorld } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const input = createInput(canvas);
const audio = createAudio();

let world = createWorld(WORLD_SEED);
let ship = createShip(world);
let state = 'title'; // title | playing | paused | won | lost
let endReason = '';
let camera = { x: 0, y: 0 };
let lastTime = performance.now();
let time = 0;
let logEntries = [];
let scanSoundAt = 0;
let flareWarned = false;
let particles = [];

function spawnExhaust() {
  if (!ship.thrusting) return;
  const back = ship.angle + Math.PI;
  particles.push({
    x: ship.x + Math.cos(back) * 16 + (Math.random() - 0.5) * 6,
    y: ship.y + Math.sin(back) * 16 + (Math.random() - 0.5) * 6,
    vx: Math.cos(back) * 90 + (Math.random() - 0.5) * 30,
    vy: Math.sin(back) * 90 + (Math.random() - 0.5) * 30,
    life: 0.5,
    maxLife: 0.5,
    size: 3.5,
    color: ship.boosting ? '#7fb8ff' : '#ffd166',
  });
}

function spawnSparks(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 140;
    particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.6,
      maxLife: 0.6,
      size: 2.5,
      color,
    });
  }
}

function updateParticles(dt) {
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 2 * dt;
    p.vy *= 1 - 2 * dt;
    p.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
  if (particles.length > 240) particles.splice(0, particles.length - 240);
}

function addLog(text, kind = 'info') {
  logEntries.push({ t: formatClock(world.elapsed), text: `[${formatClock(world.elapsed)}] ${text}`, kind });
  if (logEntries.length > 40) logEntries.shift();
}

function objective() {
  const s = surveyedCount(world);
  const a = artifactsFound(world);
  if (a < WIN.artifactsToFind) return `OBJECTIVE: survey ${s}/${WIN.planetsToSurvey} planets · recover artifacts ${a}/${WIN.artifactsToFind}`;
  if (s < WIN.planetsToSurvey) return `OBJECTIVE: survey the last ${WIN.planetsToSurvey - s} planet${WIN.planetsToSurvey - s === 1 ? '' : 's'} — artifacts secured!`;
  return 'OBJECTIVE COMPLETE — survey filed!';
}

function resetGame() {
  world = createWorld(WORLD_SEED);
  ship = createShip(world);
  logEntries = [];
  state = 'playing';
  flareWarned = false;
  addLog('SS Wayfinder launched from Vela Prime. Survey the Drift.', 'info');
  addLog('Objective: survey 12 planets, recover 3 artifacts.', 'info');
  statusEl.textContent = 'Survey started. Fly with WASD or click the chart to set a course.';
}

function endGame(won, reason) {
  state = won ? 'won' : 'lost';
  endReason = reason;
  ship.score = Math.round(
    ship.data * SCORE.perDataCore + ship.he3 * SCORE.perHe3 + ship.artifacts * SCORE.perArtifact +
    (won ? Math.max(0, 3600 - world.elapsed) * SCORE.timeBonusPerSec : 0),
  );
  if (won) audio.win();
  else audio.lose();
  statusEl.textContent = reason;
}

function update(dt) {
  if (state !== 'playing') return;
  updateWorld(world, dt, addLog);
  updateShip(ship, input.keys, dt, world);

  // Flare warning sound once per flare.
  if (world.flare.state === 'warning' && !flareWarned) {
    flareWarned = true;
    audio.alarm();
  }
  if (world.flare.state === 'calm') flareWarned = false;

  // Scanning: hold E near an unsurveyed planet.
  if (input.keys.scan) {
    const hit = planetAt(world, ship.x, ship.y);
    if (hit && !hit.planet.surveyed) {
      ship.fuel = Math.max(0, ship.fuel - 0.4 * dt);
      if (time - scanSoundAt > 0.25) {
        scanSoundAt = time;
        audio.scanBlip(hit.planet.scanProgress);
      }
      const found = updateScan(world, ship, dt, addLog);
      if (found) {
        ship.he3 += found.he3;
        ship.data += found.data;
        if (found.artifact) {
          ship.artifacts += 1;
          audio.artifact();
        } else {
          audio.scanDone();
        }
      }
    } else {
      // Not near a planet: maybe a depot — hold E to turn He-3 into fuel.
      const dock = depotAt(world, ship.x, ship.y);
      if (dock && ship.he3 >= DEPOT.he3PerRefuel && ship.fuel < SHIP.fuelMax) {
        ship.he3 -= DEPOT.he3PerRefuel;
        ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + DEPOT.fuelPerRefuel);
        audio.refuel();
        addLog(`Refuelled at ${dock.depot.name}: -${DEPOT.he3PerRefuel} He-3, +${DEPOT.fuelPerRefuel} fuel.`, 'good');
      }
    }
  } else {
    updateScan(world, ship, 0, addLog);
  }

  // Hazards.
  const bump = checkAsteroids(world, ship, dt, addLog);
  if (bump.hit && bump.damage > 0) {
    audio.hit();
    spawnSparks(ship.x, ship.y, '#ffb066', 14);
  }
  checkFlare(world, ship, dt, addLog);
  audio.setThrust(ship.thrusting);
  spawnExhaust();
  updateParticles(dt);

  // Win / lose.
  if (surveyedCount(world) >= WIN.planetsToSurvey && artifactsFound(world) >= WIN.artifactsToFind) {
    endGame(true, 'All twelve worlds surveyed and all three artifacts recovered. The Drift is charted.');
    return;
  }
  if (shipDestroyed(ship)) {
    endGame(false, 'Hull integrity zero — the Wayfinder broke apart in the Drift.');
    return;
  }
  if (shipOutOfFuel(ship)) {
    endGame(false, 'Fuel exhausted — the Wayfinder drifts cold and silent between the stars.');
  }
}

function render() {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (state === 'title') {
    // Title over a slow drift across Vela Prime.
    camera.x = clamp(1000 - VIEW_W / 2 + Math.sin(time * 0.05) * 120, 0, world.width - VIEW_W);
    camera.y = clamp(900 - VIEW_H / 2 + Math.cos(time * 0.04) * 60, 0, world.height - VIEW_H);
    drawTitle(ctx, world, ship, camera, time);
    return;
  }
  // Camera follows the ship.
  camera.x = clamp(ship.x - VIEW_W / 2, 0, world.width - VIEW_W);
  camera.y = clamp(ship.y - VIEW_H / 2, 0, world.height - VIEW_H);
  drawWorld(ctx, world, ship, camera, time);
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  drawParticles(ctx, particles);
  ctx.restore();
  drawNavTarget(ctx, ship, camera);
  drawHud(ctx, world, ship, logEntries, objective());
  if (state === 'paused') {
    ctx.fillStyle = 'rgba(2, 4, 12, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 44px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.font = '16px monospace';
    ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 36);
  }
  if (state === 'won' || state === 'lost') {
    drawEnd(ctx, world, ship, logEntries, state === 'won', endReason);
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  time += dt;

  // Mouse: click sets a nav course (world coordinates from screen coordinates).
  if (input.mouse.clicked && state === 'playing') {
    ship.navTarget = { x: input.mouse.clickX + camera.x, y: input.mouse.clickY + camera.y };
    audio.click();
  }
  if (input.mouse.clicked && state === 'title') {
    audio.unlock();
    resetGame();
  }

  if (input.wasPressed('Enter') && state === 'title') {
    audio.unlock();
    resetGame();
  }
  if (input.wasPressed('KeyP') && (state === 'playing' || state === 'paused')) {
    state = state === 'playing' ? 'paused' : 'playing';
    audio.setThrust(false);
  }
  if (input.wasPressed('KeyR') && (state === 'won' || state === 'lost')) {
    resetGame();
  }
  if (input.wasPressed('Escape') && ship.navTarget) {
    ship.navTarget = null;
  }

  update(dt);
  render();
  input.endFrame();
  requestAnimationFrame(frame);
}

// Screenshot staging (?shot=start|play|play2|end) renders a fixed, real game
// state for the maker's screenshots; a plain load shows the title screen.
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) {
  const staged = applyShot(shot, world, ship, addLog);
  if (staged) {
    state = staged.state;
    if (staged.state === 'won' || staged.state === 'lost') endReason = staged.reason;
    if (staged.score) ship.score = staged.score;
    if (staged.log) logEntries = staged.log;
  }
}

requestAnimationFrame(frame);
