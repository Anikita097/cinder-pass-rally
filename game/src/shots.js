// Cinder Pass Rally — deterministic staged scenes for screenshots.
// Reads ?shot=<name>&seed=<n> and arranges the cars, HUD and overlays, then
// sets window.__shotReady = true once the scene is ready to capture.
// Scenes are frozen (state 'staged'): nothing moves after staging.
import { sampleAt, nearestSample } from './track.js';
import { CONFIG } from './config.js';

function placeOnTrack(api, carIndex, progress, lateral, speed) {
  const cars = api.getCars();
  const car = cars[carIndex];
  const s = sampleAt(api.track, progress);
  const px = Math.cos(s.angle + Math.PI / 2), py = Math.sin(s.angle + Math.PI / 2);
  car.x = s.x + px * lateral;
  car.y = s.y + py * lateral;
  car.angle = s.angle;
  car.vx = Math.cos(s.angle) * speed;
  car.vy = Math.sin(s.angle) * speed;
  car.speed = speed;
  car.sampleIndex = nearestSample(api.track, car.x, car.y, 0).index;
  car.progress = car.sampleIndex / api.track.samples.length;
  return car;
}

function ready() {
  window.__shotReady = true;
}

export function stageShot(shot, api) {
  if (shot === 'start') {
    // Title screen: cars on the grid, start lights, full title overlay.
    api.setupRace();
    api.showTitle();
    api.setHud({ lap: 'LAP 1/3', speed: '0', pos: '4th', time: '0:00.00' });
    api.setCamOffset(376, -236); // grid sits bottom-left, clear of the title
    api.setState('staged');
    requestAnimationFrame(() => requestAnimationFrame(ready));
  } else if (shot === 'play') {
    // Mid-race, lap 2: the field bunched through the S-curves, player 2nd.
    api.setupRace();
    const laps = api.getLapStates();
    const order = [0.465, 0.472, 0.458, 0.44]; // player, EMBER, ASH, SOOT
    const laterals = [18, -22, -30, 26];
    const speeds = [272, 278, 260, 250];
    order.forEach((p, i) => placeOnTrack(api, i, p, laterals[i], speeds[i]));
    laps[0].lap = 2; laps[0].totalProgress = 1 + 0.465;
    laps[1].lap = 2; laps[1].totalProgress = 1 + 0.472;
    laps[2].lap = 2; laps[2].totalProgress = 1 + 0.458;
    laps[3].lap = 2; laps[3].totalProgress = 1 + 0.44;
    api.setRaceTime(64.82);
    api.setHud({ lap: 'LAP 2/3', speed: '150', pos: '2nd', time: '1:04.82' });
    api.setState('staged');
    requestAnimationFrame(() => requestAnimationFrame(ready));
  } else if (shot === 'drift') {
    // Hairpin drift: player sideways through the left hairpin, smoke + skids.
    api.setupRace();
    const laps = api.getLapStates();
    const hairpin = nearestSample(api.track, 250, 850, 0);
    const progress = hairpin.index / api.track.samples.length;
    const player = placeOnTrack(api, 0, progress, 10, 235);
    player.angle += 0.8; // tail out, nose pointing into the corner
    player.drifting = true;
    api.addDriftTrail(player);
    placeOnTrack(api, 1, progress - 0.012, -24, 200);
    placeOnTrack(api, 2, progress - 0.025, 24, 190);
    placeOnTrack(api, 3, progress - 0.04, -8, 185);
    laps[0].lap = 2; laps[0].totalProgress = 1 + progress;
    laps[1].lap = 2; laps[1].totalProgress = 1 + progress - 0.012;
    laps[2].lap = 2; laps[2].totalProgress = 1 + progress - 0.025;
    laps[3].lap = 2; laps[3].totalProgress = 1 + progress - 0.04;
    api.setRaceTime(88.41);
    api.setHud({ lap: 'LAP 2/3', speed: '129', pos: '1st', time: '1:28.41' });
    api.setState('staged');
    requestAnimationFrame(() => requestAnimationFrame(ready));
  } else if (shot === 'finish') {
    // Results screen after the finish line: player wins, full table.
    api.setupRace();
    const laps = api.getLapStates();
    placeOnTrack(api, 0, 0.02, 0, 40);
    placeOnTrack(api, 1, 0.99, -24, 30);
    placeOnTrack(api, 2, 0.97, 24, 30);
    placeOnTrack(api, 3, 0.95, -10, 30);
    laps.forEach((l, i) => {
      l.lap = CONFIG.totalLaps;
      l.finished = true;
      l.finishTime = [171.24, 172.08, 174.55, 178.31][i];
      l.totalProgress = CONFIG.totalLaps;
    });
    api.setRaceTime(178.31);
    api.setHud({ lap: 'LAP 3/3', speed: '22', pos: '1st', time: '2:58.31' });
    api.finishRace();
    requestAnimationFrame(() => requestAnimationFrame(ready));
  } else {
    api.setupRace();
    api.setState('staged');
    requestAnimationFrame(() => requestAnimationFrame(ready));
  }
}
