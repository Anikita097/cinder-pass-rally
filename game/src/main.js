// Cinder Pass Rally — game loop and state machine:
// title -> countdown -> race -> results. Owns the cars, the HUD and the camera.
import { CONFIG, makeRng } from './config.js';
import { buildTrack, createLapState, updateLap, sampleAt, nearestSample } from './track.js';
import { createCar, stepCar } from './physics.js';
import { createDriver, driveAI } from './ai.js';
import { drawWorld, drawMinimap } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hud = {
  lap: document.getElementById('hud-lap'),
  speed: document.getElementById('hud-speed'),
  pos: document.getElementById('hud-pos'),
  time: document.getElementById('hud-time'),
  msg: document.getElementById('hud-msg'),
  off: document.getElementById('hud-off'),
};
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySub = document.getElementById('overlay-sub');
const overlayBtn = document.getElementById('overlay-btn');
const minimap = document.getElementById('minimap');
const mmCtx = minimap.getContext('2d');

const track = buildTrack();
const input = createInput();
const audio = createAudio();
const rng = makeRng(20261202);

// Static scenery: trees scattered off the asphalt.
const trees = [];
{
  const r = makeRng(77);
  let guard = 0;
  while (trees.length < 90 && guard++ < 3000) {
    const x = 60 + r() * (CONFIG.world.width - 120);
    const y = 60 + r() * (CONFIG.world.height - 120);
    if (nearestSample(track, x, y, 0).dist > CONFIG.trackHalfWidth + 55) trees.push({ x, y });
  }
}

let state = 'title'; // title | countdown | race | paused | results
let cars = [];
let drivers = [];
let lapStates = [];
let particles = [];
let skids = [];
let raceTime = 0;
let countdownT = 0;
let lastCount = 4;
let cam = { x: 0, y: 0, zoom: 0.85, viewX: 0, viewY: 0, viewW: 1280, viewH: 720, shake: 0 };
let camOffset = { x: 0, y: 0 }; // staged shots may shift the framing
let results = null;
let finishOrder = [];

function fmtTime(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function gridSpot(i, progress) {
  // Grid slots: two columns just behind the start line.
  const s = sampleAt(track, progress - (0.004 + Math.floor(i / 2) * 0.008));
  const side = i % 2 === 0 ? -28 : 28;
  const px = Math.cos(s.angle + Math.PI / 2), py = Math.sin(s.angle + Math.PI / 2);
  return { x: s.x + px * side, y: s.y + py * side, angle: s.angle };
}

export function setupRace(gridProgress = 0.0) {
  cars = [];
  drivers = [];
  lapStates = [];
  particles = [];
  skids = [];
  raceTime = 0;
  results = null;
  finishOrder = [];
  CONFIG.cars.forEach((stats, i) => {
    const spot = gridSpot(i, gridProgress);
    const car = createCar(stats, spot.x, spot.y, spot.angle);
    car.sampleIndex = nearestSample(track, spot.x, spot.y, 0).index;
    car.progress = car.sampleIndex / track.samples.length;
    cars.push(car);
    drivers.push(createDriver(stats, [-30, 30, -12, 12][i]));
    lapStates.push(createLapState());
  });
}

function spawnSmoke(car, kind) {
  const bx = car.x - Math.cos(car.angle) * 22, by = car.y - Math.sin(car.angle) * 22;
  if (kind === 'smoke') {
    particles.push({ kind, x: bx + (Math.random() - 0.5) * 14, y: by + (Math.random() - 0.5) * 14, size: 6 + Math.random() * 8, alpha: 0.55, life: 0.7 });
    // Skid mark segment behind the rear wheels.
    const rx = car.x - Math.cos(car.angle) * 18, ry = car.y - Math.sin(car.angle) * 18;
    const px = Math.cos(car.angle + Math.PI / 2), py = Math.sin(car.angle + Math.PI / 2);
    for (const side of [-11, 11]) {
      skids.push({ x1: rx + px * side, y1: ry + py * side, x2: rx + px * side - car.vx * 0.03, y2: ry + py * side - car.vy * 0.03, alpha: 0.5 });
    }
    if (skids.length > 400) skids.splice(0, skids.length - 400);
  } else {
    particles.push({ kind, x: bx, y: by, size: 3, alpha: 0.9, life: 0.3 });
  }
}

function positionOf(carIndex) {
  const order = cars.map((c, i) => i).sort((a, b) => lapStates[b].totalProgress - lapStates[a].totalProgress);
  return order.indexOf(carIndex) + 1;
}

function ordinal(n) { return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`; }

function showOverlay(title, sub, btnLabel, onBtn) {
  overlayTitle.textContent = title;
  overlaySub.innerHTML = sub;
  overlayBtn.textContent = btnLabel;
  overlay.classList.remove('hidden');
  overlayBtn.onclick = () => { audio.unlock(); onBtn(); };
}

function hideOverlay() { overlay.classList.add('hidden'); }

function startCountdown() {
  setupRace();
  state = 'countdown';
  countdownT = 3.6;
  lastCount = 4;
  hideOverlay();
  hud.msg.textContent = '';
}

function startRace() {
  state = 'race';
  raceTime = 0;
}

function finishRace() {
  state = 'results';
  const order = cars.map((c, i) => i).sort((a, b) => {
    const fa = lapStates[a].finishTime || Infinity, fb = lapStates[b].finishTime || Infinity;
    if (fa !== fb) return fa - fb;
    return lapStates[b].totalProgress - lapStates[a].totalProgress;
  });
  results = order.map((i, rank) => ({
    rank: rank + 1, name: CONFIG.cars[i].name, colour: CONFIG.cars[i].colour,
    time: lapStates[i].finishTime ? fmtTime(lapStates[i].finishTime) : 'DNF',
    isPlayer: CONFIG.cars[i].isPlayer,
  }));
  const playerRank = results.find((r) => r.isPlayer).rank;
  showOverlay(
    playerRank === 1 ? '🏆 YOU WIN THE RALLY!' : `FINISH — ${ordinal(playerRank)} PLACE`,
    results.map((r) => `<div class="res-row${r.isPlayer ? ' you' : ''}"><span>${r.rank}. <b style="color:${r.colour}">●</b> ${r.name}</span><span>${r.time}</span></div>`).join('') +
    `<p class="hint">3 laps of Cinder Pass · ${fmtTime(raceTime)} total · Press R to race again</p>`,
    'RACE AGAIN',
    startCountdown,
  );
}

function update(dt) {
  if (state === 'countdown') {
    countdownT -= dt;
    const count = Math.ceil(countdownT);
    if (count !== lastCount && count >= 0) {
      lastCount = count;
      audio.beep(count === 0);
      hud.msg.textContent = count === 0 ? 'GO!' : String(count);
      hud.msg.className = count === 0 ? 'go' : '';
    }
    if (countdownT <= 0) { hud.msg.textContent = ''; startRace(); }
    return;
  }
  if (state !== 'race') return;
  raceTime += dt;
  const player = cars[0];
  const allProgress = cars.map((c, i) => lapStates[i].totalProgress);
  cars.forEach((car, i) => {
    const inp = i === 0 ? input : driveAI(car, drivers[i], track, raceTime, lapStates[0].totalProgress, allProgress);
    stepCar(car, inp, dt, track, spawnSmoke);
    updateLap(track, lapStates[i], car.progress, raceTime);
    if (lapStates[i].finished && !finishOrder.includes(i)) finishOrder.push(i);
  });
  // HUD.
  const kmh = Math.round(Math.abs(player.speed) * 0.55);
  hud.speed.textContent = `${kmh}`;
  hud.lap.textContent = `LAP ${Math.min(lapStates[0].lap, CONFIG.totalLaps)}/${CONFIG.totalLaps}`;
  hud.pos.textContent = ordinal(positionOf(0));
  hud.time.textContent = fmtTime(raceTime);
  hud.off.textContent = player.offTrack ? 'OFF TRACK — SLOWING' : '';
  // Particles age.
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.alpha = Math.max(0, p.life / 0.7) * (p.kind === 'smoke' ? 0.55 : 0.9);
    p.size += dt * 14;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = skids.length - 1; i >= 0; i--) {
    skids[i].alpha -= dt * 0.08;
    if (skids[i].alpha <= 0) skids.splice(i, 1);
  }
  audio.engine(Math.abs(player.speed), player.drifting, true);
  // Camera shake grows with speed.
  cam.shake = Math.min(6, player.speed / 70);
  if (input.pausePressed) { input.pausePressed = false; state = 'paused'; showOverlay('PAUSED', 'Take a breath. The cinders will wait.<p class="hint">P — resume · R — restart</p>', 'RESUME', () => { state = 'race'; hideOverlay(); }); }
  if (input.restartPressed) { input.restartPressed = false; startCountdown(); }
  if (lapStates[0].finished) finishRace();
}

function render() {
  const player = cars[0];
  const px = player ? player.x : 1200, py = player ? player.y : 1250;
  const zoom = 0.85;
  const shakeX = (Math.random() - 0.5) * cam.shake, shakeY = (Math.random() - 0.5) * cam.shake;
  cam.zoom = zoom;
  cam.viewW = canvas.width / zoom;
  cam.viewH = canvas.height / zoom;
  cam.viewX = px - cam.viewW / 2 + shakeX + camOffset.x;
  cam.viewY = py - cam.viewH / 2 + shakeY + camOffset.y;
  cam.x = -cam.viewX * zoom;
  cam.y = -cam.viewY * zoom;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawWorld(ctx, { track, cars, particles, skids, trees }, cam);
  // Speed lines at high speed: faint streaks at the screen edges.
  if (player && Math.abs(player.speed) > 260 && state === 'race') {
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = ((i * 137 + raceTime * 900) % 760);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(40, y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(canvas.width, 760 - y); ctx.lineTo(canvas.width - 40, 760 - y); ctx.stroke();
    }
  }
  drawMinimap(mmCtx, { track, cars }, 8, 8, 184, 114);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state === 'title' || state === 'paused' || state === 'results' || state === 'staged') {
    // Idle animation on the title: cars sit on the grid, camera drifts.
    if (input.confirmPressed) { input.confirmPressed = false; if (state === 'title') startCountdown(); }
    if (input.restartPressed) { input.restartPressed = false; if (state === 'results') startCountdown(); }
    if (input.pausePressed) { input.pausePressed = false; if (state === 'paused') { state = 'race'; hideOverlay(); } }
  } else {
    update(dt);
  }
  render();
  requestAnimationFrame(frame);
}

function showTitle() {
  setupRace();
  showOverlay(
    'CINDER PASS RALLY',
    '3 laps · 4 cars · one dusty mountain pass.<br>Out-brake into the hairpin, drift the S-curves, own the straight.<p class="hint">↑↓←→ / WASD — drive &nbsp;·&nbsp; SPACE — handbrake drift &nbsp;·&nbsp; P — pause &nbsp;·&nbsp; R — restart</p>',
    'START ENGINES',
    startCountdown,
  );
}

// --- boot ---
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  // Staged screenshot scene (see shots.js): deterministic, frozen, no input.
  stageShot(shot, {
    track, setupRace, startCountdown, startRace, finishRace, showTitle,
    setState: (s) => { state = s; },
    getCars: () => cars,
    getLapStates: () => lapStates,
    setRaceTime: (t) => { raceTime = t; },
    setHud: (o) => { if (o.lap) hud.lap.textContent = o.lap; if (o.speed) hud.speed.textContent = o.speed; if (o.pos) hud.pos.textContent = o.pos; if (o.time) hud.time.textContent = o.time; },
    setCamOffset: (x, y) => { camOffset = { x, y }; },
    addSmoke: (car, n) => { for (let i = 0; i < n; i++) spawnSmoke(car, 'smoke'); },
    // A visible drift trail: smoke puffs + paired skid marks laid along the
    // car's recent path, so a frozen drift shot still reads as a drift.
    addDriftTrail: (car) => {
      const hx = Math.cos(car.angle), hy = Math.sin(car.angle);
      const px = -hy, py = hx;
      for (let i = 0; i < 16; i++) {
        const d = 14 + i * 9;
        const cx = car.x - hx * d + (Math.random() - 0.5) * 10;
        const cy = car.y - hy * d + (Math.random() - 0.5) * 10;
        particles.push({ kind: 'smoke', x: cx, y: cy, size: 8 + i * 0.9, alpha: 0.5, life: 0.7 });
        for (const side of [-11, 11]) {
          skids.push({ x1: cx + px * side, y1: cy + py * side, x2: cx + px * side - hx * 9, y2: cy + py * side - hy * 9, alpha: 0.5 });
        }
      }
    },
    fmtTime,
  });
  requestAnimationFrame(frame);
} else {
  setupRace();
  showTitle();
  requestAnimationFrame(frame);
}
