// Cinder Pass Rally — car physics: arcade handling with drift.
// A car keeps a persistent forward speed scalar plus a lateral velocity that
// decays by grip. The scalar is the car's pace: the wall taxes it, but the
// pace is never re-derived from a deflected velocity vector (that used to pin
// a car against the wall at 7 km/h). Velocity each frame is rebuilt from the
// scalar and the lateral component, so a car pressed to the wall keeps
// sliding along it and can steer away.
import { CONFIG } from './config.js';
import { nearestSample } from './track.js';

export function createCar(stats, x, y, angle) {
  return {
    stats, x, y, angle, vx: 0, vy: 0, speed: 0, lat: 0,
    drifting: false, offTrack: false, scraping: false,
    steerVisual: 0, smokeTimer: 0, sampleIndex: 0, progress: 0,
  };
}

// dt in seconds. input: {up, down, left, right, brake} booleans.
export function stepCar(car, input, dt, track, spawnSmoke) {
  const s = car.stats;
  let speed = car.speed; // forward speed scalar, persistent across frames

  // Throttle / brake / reverse.
  if (input.up) speed += s.accel * dt;
  else if (input.down) speed -= (speed > 20 ? CONFIG.engineBrake * 2.2 : CONFIG.engineBrake) * dt;
  else speed -= Math.sign(speed) * Math.min(Math.abs(speed), 60 * dt); // coast drag
  if (input.down && speed < -CONFIG.reverseSpeed) speed = -CONFIG.reverseSpeed;
  if (speed > s.topSpeed) speed = s.topSpeed;

  // Steering: sharper at low speed, gentler flat-out; handbrake = drift.
  const steerInput = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const speedFactor = Math.min(1, Math.abs(speed) / 140);
  const steerRate = 2.6 * (1 - 0.45 * speedFactor);
  car.drifting = !!input.brake && Math.abs(speed) > 90 && steerInput !== 0;
  const grip = car.drifting ? CONFIG.driftGrip : s.grip;
  car.angle += steerInput * steerRate * (speed >= 0 ? 1 : -1) * dt * Math.min(1, Math.abs(speed) / 60 + 0.25);
  car.steerVisual += ((steerInput * 0.35) - car.steerVisual) * Math.min(1, dt * 10);

  // Lateral velocity decays by grip (slow decay while drifting: tail steps out).
  car.lat *= Math.exp(-grip * dt);
  const nx = Math.cos(car.angle), ny = Math.sin(car.angle);
  car.vx = nx * speed + (-ny) * car.lat;
  car.vy = ny * speed + (nx) * car.lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track limits: nearest centreline sample; outside the asphalt = runoff.
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.progress = near.index / track.samples.length;
  const halfW = CONFIG.trackHalfWidth;
  car.offTrack = near.dist > halfW;
  if (car.offTrack) speed *= 1 - CONFIG.offTrackDrag * dt; // grass drag

  // Wall: hard limit just past the runoff. Push the car back, bleed speed,
  // and ease the heading toward the track tangent so the car slides along
  // the wall instead of getting pinned against it.
  const wall = halfW + 26;
  car.scraping = false;
  if (near.dist > wall) {
    const sx = track.samples[near.index].x, sy = track.samples[near.index].y;
    const dx = car.x - sx, dy = car.y - sy;
    const d = Math.hypot(dx, dy) || 1;
    const push = near.dist - wall;
    car.x -= (dx / d) * push;
    car.y -= (dy / d) * push;
    const intoWall = (car.vx * dx + car.vy * dy) / d;
    if (intoWall > 0) {
      car.vx -= (dx / d) * intoWall * (1 + CONFIG.wallBounce);
      car.vy -= (dy / d) * intoWall * (1 + CONFIG.wallBounce);
      // Fold the deflection into the lateral component; the pace scalar
      // only pays a small scrape tax, so the car keeps sliding.
      car.lat = car.vx * (-ny) + car.vy * nx;
      speed *= 1 - 0.9 * dt;
      car.scraping = true;
      const tangent = track.samples[near.index].angle;
      const headingDot = Math.cos(car.angle) * Math.cos(tangent) + Math.sin(car.angle) * Math.sin(tangent);
      const dir = headingDot >= 0 ? tangent : tangent + Math.PI;
      let da = dir - car.angle;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      car.angle += da * Math.min(1, dt * 1.2);
    }
  }
  car.speed = speed;

  // Drift smoke + skid marks.
  if (car.drifting || (car.scraping && Math.abs(speed) > 60)) {
    car.smokeTimer -= dt;
    if (car.smokeTimer <= 0) {
      car.smokeTimer = CONFIG.driftSmokeRate;
      if (spawnSmoke) spawnSmoke(car, car.drifting ? 'smoke' : 'spark');
    }
  }
  return car;
}
