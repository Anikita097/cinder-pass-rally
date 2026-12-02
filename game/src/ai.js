// Cinder Pass Rally — AI opponents: follow the racing line (centreline plus a
// per-car lateral offset), brake for corners by curvature, and rubber-band so
// the field stays close and the race stays a race.
import { CONFIG } from './config.js';
import { sampleAt } from './track.js';

export function createDriver(stats, laneOffset) {
  return { stats, laneOffset, targetSpeed: stats.topSpeed, aggression: 0.85 + Math.random() * 0.3 };
}

// Returns an input object {up, down, left, right, brake} for the AI car.
export function driveAI(car, driver, track, raceTime, playerProgress, allProgress) {
  const lookAhead = 0.018 + Math.min(0.02, car.speed / 9000);
  const ahead = sampleAt(track, car.progress + lookAhead);
  // Aim at a point on the racing line, offset sideways per car.
  const nx = Math.cos(ahead.angle), ny = Math.sin(ahead.angle);
  const tx = ahead.x + (-ny) * driver.laneOffset;
  const ty = ahead.y + (nx) * driver.laneOffset;
  const dx = tx - car.x, dy = ty - car.y;
  const desired = Math.atan2(dy, dx);
  let diff = desired - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;

  // Corner speed: slow for sharp curvature ahead.
  const corner = sampleAt(track, car.progress + 0.035);
  const sharp = Math.abs(corner.curvature);
  const cornerSpeed = 150 + Math.max(0, 190 - sharp * 2600);
  let target = Math.min(driver.stats.topSpeed, cornerSpeed);

  // Rubber-banding: a car far behind the leader gets a little extra pace,
  // the leader gets none — the field never spreads into a procession.
  const leader = Math.max(...allProgress);
  const gap = leader - car.progress;
  if (gap > 0.05) target *= 1 + Math.min(0.12, gap * 1.2);
  if (playerProgress !== undefined && car.progress > playerProgress + 0.08) target *= 0.97;

  const input = { up: false, down: false, left: false, right: false, brake: false };
  const speed = Math.hypot(car.vx, car.vy);
  if (speed < target) input.up = true;
  else if (speed > target + 25) input.down = true;
  if (diff > 0.08) input.right = true;
  else if (diff < -0.08) input.left = true;
  // Handbrake through the hairpin when well off-line at speed.
  if (Math.abs(diff) > 0.55 && speed > 170) input.brake = true;
  return input;
}
