// Cinder Pass Rally — track geometry: a closed Catmull-Rom spline through the
// control points, plus nearest-point queries, checkpoints and lap logic.
import { CONFIG } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Flatten the loop into evenly-spaced samples: {x, y, angle, curvature}.
export function buildTrack() {
  const pts = CONFIG.controlPoints;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let s = 0; s < CONFIG.splineSamples / n; s++) {
      raw.push(catmullRom(p0, p1, p2, p3, s / (CONFIG.splineSamples / n)));
    }
  }
  // Resample to equal arc length so "progress" is honest distance.
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1], b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  const samples = [];
  let j = 0;
  for (let k = 0; k < CONFIG.splineSamples; k++) {
    const target = (k / CONFIG.splineSamples) * total;
    while (j < raw.length - 1 && cum[j + 1] < target) j++;
    const a = raw[j], b = raw[(j + 1) % raw.length];
    const seg = cum[j + 1] - cum[j] || 1;
    const f = (target - cum[j]) / seg;
    const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
    samples.push({ x, y, angle: 0, curvature: 0, dist: target });
  }
  for (let k = 0; k < samples.length; k++) {
    const a = samples[(k - 1 + samples.length) % samples.length];
    const b = samples[(k + 1) % samples.length];
    samples[k].angle = Math.atan2(b.y - a.y, b.x - a.x);
    const ahead = samples[(k + 8) % samples.length];
    let da = ahead.angle - samples[k].angle;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    samples[k].curvature = da;
  }
  return { samples, length: total };
}

// Nearest sample index to (x, y), searching near a hint index first so the
// result is stable frame to frame even on parallel straights.
export function nearestSample(track, x, y, hint = 0) {
  const { samples } = track;
  const n = samples.length;
  let best = hint, bestD = Infinity;
  const span = 40;
  for (let o = -span; o <= span; o++) {
    const i = (hint + o + n) % n;
    const dx = samples[i].x - x, dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD > 120 * 120) {
    // Far from the hint (teleport / staged shot): full scan.
    for (let i = 0; i < n; i++) {
      const dx = samples[i].x - x, dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function sampleAt(track, progress) {
  const n = track.samples.length;
  const i = ((Math.floor(progress * n) % n) + n) % n;
  return track.samples[i];
}

// Lap state per car: checkpoints passed, lap count, total progress for ranking.
export function createLapState() {
  return { lap: 1, nextCheckpoint: 0, finished: false, finishTime: 0, totalProgress: 0 };
}

export function updateLap(track, lapState, progress, raceTime) {
  // progress in [0,1) around the lap; checkpoints gate the lap count.
  const cps = CONFIG.checkpoints;
  if (!lapState.finished) {
    const cp = cps[lapState.nextCheckpoint];
    if (cp !== undefined && progress >= cp && progress < cp + 0.3) {
      lapState.nextCheckpoint++;
    }
    // Crossed the start line (wrapped from ~1 to ~0) with all checkpoints hit.
    if (progress < 0.03 && lapState.nextCheckpoint >= cps.length) {
      lapState.nextCheckpoint = 0;
      if (lapState.lap >= CONFIG.totalLaps) {
        lapState.finished = true;
        lapState.finishTime = raceTime;
      } else {
        lapState.lap++;
      }
    }
  }
  lapState.totalProgress = (lapState.lap - 1) + progress;
}
