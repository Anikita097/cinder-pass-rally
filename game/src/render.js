// Cinder Pass Rally — rendering: grass, asphalt with curbs, trees and tyre
// walls, cars with distinct silhouettes, particles, skid marks, minimap.
import { CONFIG } from './config.js';

const GRASS_A = '#3f7a34', GRASS_B = '#37702e';

export function drawWorld(ctx, state, cam) {
  const { track, cars, particles, skids, trees } = state;
  ctx.save();
  ctx.translate(cam.x, cam.y);
  ctx.scale(cam.zoom, cam.zoom);
  // Grass with a subtle checker of mowing stripes.
  ctx.fillStyle = GRASS_A;
  ctx.fillRect(cam.viewX - 200, cam.viewY - 200, cam.viewW + 400, cam.viewH + 400);
  ctx.fillStyle = GRASS_B;
  const stripe = 160;
  const x0 = Math.floor((cam.viewX - 200) / stripe) * stripe;
  for (let x = x0; x < cam.viewX + cam.viewW + 200; x += stripe * 2) {
    ctx.fillRect(x, cam.viewY - 200, stripe, cam.viewH + 400);
  }

  // Track ribbon: dark asphalt, red/white curbs, centre dashes.
  const pts = track.samples;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = '#c8c8c8'; ctx.lineWidth = CONFIG.trackHalfWidth * 2 + 22; ctx.stroke();
  ctx.strokeStyle = '#3a3a40'; ctx.lineWidth = CONFIG.trackHalfWidth * 2; ctx.stroke();
  ctx.setLineDash([26, 34]);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 4; ctx.stroke();
  ctx.setLineDash([]);
  // Red/white curb blocks on the edges.
  ctx.strokeStyle = '#d23b2e'; ctx.lineWidth = 8;
  ctx.beginPath();
  pts.forEach((p, i) => { if (i % 2 === 0) return; const a = p.angle + Math.PI / 2; ctx.moveTo(p.x + Math.cos(a) * (CONFIG.trackHalfWidth + 4), p.y + Math.sin(a) * (CONFIG.trackHalfWidth + 4)); ctx.lineTo(p.x + Math.cos(a) * (CONFIG.trackHalfWidth + 12), p.y + Math.sin(a) * (CONFIG.trackHalfWidth + 12)); });
  ctx.stroke();

  // Start/finish: checkered line across the track at sample 0.
  const s0 = pts[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle + Math.PI / 2);
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f5f5';
      ctx.fillRect(-CONFIG.trackHalfWidth + r * (CONFIG.trackHalfWidth * 2 / 10), -8 + c * 8, CONFIG.trackHalfWidth * 2 / 10, 8);
    }
  }
  ctx.restore();

  // Trees and tyre walls (static scenery, placed off the asphalt).
  for (const t of trees) {
    ctx.fillStyle = '#1d4d1a';
    ctx.beginPath(); ctx.arc(t.x, t.y, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2f7a28';
    ctx.beginPath(); ctx.arc(t.x - 4, t.y - 4, 9, 0, Math.PI * 2); ctx.fill();
  }

  // Skid marks (fading dark arcs behind drifting cars).
  for (const s of skids) {
    ctx.strokeStyle = `rgba(20,20,20,${s.alpha})`;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }

  // Particles: smoke puffs and sparks.
  for (const p of particles) {
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(220,220,220,${p.alpha})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255,200,60,${p.alpha})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
  }

  // Cars, furthest first so the player draws on top.
  const order = [...cars].sort((a, b) => (a.stats.isPlayer ? 1 : 0) - (b.stats.isPlayer ? 1 : 0));
  for (const car of order) drawCar(ctx, car);
  ctx.restore();
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(-24, -12, 48, 26);
  // Body: a long-nose rally silhouette, distinct per car by colour.
  ctx.fillStyle = car.stats.colour;
  roundRect(ctx, -24, -13, 48, 26, 7); ctx.fill();
  // Nose + spoiler.
  ctx.fillStyle = car.stats.accent;
  ctx.fillRect(16, -13, 8, 26);
  ctx.fillStyle = '#222';
  ctx.fillRect(-27, -14, 5, 28);
  // Cabin / windshield.
  ctx.fillStyle = '#1b2a3a';
  roundRect(ctx, -6, -10, 16, 20, 4); ctx.fill();
  // Wheels (front pair turns with steering).
  ctx.fillStyle = '#111';
  ctx.save(); ctx.translate(14, -13); ctx.rotate(car.steerVisual); ctx.fillRect(-6, -3, 12, 6); ctx.restore();
  ctx.save(); ctx.translate(14, 13); ctx.rotate(car.steerVisual); ctx.fillRect(-6, -3, 12, 6); ctx.restore();
  ctx.fillRect(-16, -16, 11, 5); ctx.fillRect(-16, 11, 11, 5);
  // Player marker: a small yellow chevron above the car.
  if (car.stats.isPlayer) {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(-7, -34); ctx.lineTo(7, -34); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Minimap in the corner: whole track + car dots.
export function drawMinimap(ctx, state, x, y, w, h) {
  const { track, cars } = state;
  const sx = w / CONFIG.world.width, sy = h / CONFIG.world.height;
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,10,0.72)';
  roundRect(ctx, x - 8, y - 8, w + 16, h + 16, 10); ctx.fill();
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const px = x + p.x * sx, py = y + p.y * sy;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = '#eee'; ctx.lineWidth = 3; ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.stats.colour;
    ctx.beginPath(); ctx.arc(x + car.x * sx, y + car.y * sy, car.stats.isPlayer ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
    if (car.stats.isPlayer) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.stroke(); }
  }
  ctx.restore();
}
