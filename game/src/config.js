// Cinder Pass Rally — configuration: track constants, car stats, colours.
// All tuning lives here so the other modules stay pure logic.
export const CONFIG = {
  world: { width: 2400, height: 1600 },
  trackHalfWidth: 58,
  totalLaps: 3,
  // Centreline control points (closed loop, clockwise). The shape: a long main
  // straight along the bottom, a sweeping right-hander, an S-curve across the
  // top, then a tight hairpin on the left back onto the straight.
  controlPoints: [
    [400, 1250], [900, 1250], [1500, 1250], [1950, 1200],
    [2150, 950], [2050, 650], [1750, 450], [1400, 550],
    [1100, 350], [700, 400], [400, 600], [250, 850], [300, 1100],
  ],
  // How many samples the Catmull-Rom spline is flattened into.
  splineSamples: 720,
  // Checkpoint fractions of the lap (start line is 0). A lap only counts after
  // every checkpoint has been passed, so cutting a corner cannot cheat a lap.
  checkpoints: [0.25, 0.5, 0.75],
  cars: [
    { name: 'YOU', colour: '#e63b2e', accent: '#ffd23f', topSpeed: 335, accel: 210, grip: 3.4, isPlayer: true },
    { name: 'EMBER', colour: '#2e86e6', accent: '#ffffff', topSpeed: 328, accel: 200, grip: 3.2, isPlayer: false },
    { name: 'ASH', colour: '#f2a007', accent: '#222222', topSpeed: 322, accel: 215, grip: 3.0, isPlayer: false },
    { name: 'SOOT', colour: '#7d4fd1', accent: '#ffffff', topSpeed: 318, accel: 205, grip: 3.1, isPlayer: false },
  ],
  // Physics (world units are roughly "pixels at zoom 1"; speeds in units/sec).
  engineBrake: 150,
  reverseSpeed: 120,
  offTrackDrag: 0.55,
  wallBounce: 0.45,
  driftGrip: 1.15,
  driftSmokeRate: 0.02,
};

// Deterministic RNG (mulberry32) so staged screenshots are reproducible.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
