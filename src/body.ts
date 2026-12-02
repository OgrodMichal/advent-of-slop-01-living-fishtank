// Paints the ready-made fish body for a breed: fins, coat, markings, scales and light.
import type { Breed } from './breeds';
import { canvas2d, crop } from './sprite';

export const rng = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const paintBody = (breed: Breed, seed: number): HTMLCanvasElement => {
  const r = rng(seed);
  const w = 320, h = 170;
  const [c, g] = canvas2d(w, h);
  const P = (x: number, y: number): [number, number] => [x * w, y * h];
  const coat = breed.coat;

  // Fins, behind the body.
  g.fillStyle = coat.fin;
  const caudal = new Path2D();
  caudal.moveTo(...P(0.26, 0.44));
  caudal.quadraticCurveTo(...P(0.12, 0.28), ...P(0.02, 0.08));
  caudal.quadraticCurveTo(...P(0.1, 0.5), ...P(0.02, 0.92));
  caudal.quadraticCurveTo(...P(0.12, 0.72), ...P(0.26, 0.56));
  caudal.closePath();
  g.fill(caudal);
  const dorsal = new Path2D();
  dorsal.moveTo(...P(0.4, 0.24));
  dorsal.quadraticCurveTo(...P(0.48, 0.02), ...P(0.66, 0.13));
  dorsal.lineTo(...P(0.64, 0.24));
  dorsal.closePath();
  g.fill(dorsal);
  const anal = new Path2D();
  anal.moveTo(...P(0.38, 0.76));
  anal.quadraticCurveTo(...P(0.44, 0.97), ...P(0.56, 0.82));
  anal.closePath();
  g.fill(anal);
  g.strokeStyle = 'rgba(0,0,0,0.16)';
  g.lineWidth = 1.2;
  for (let i = 0; i <= 8; i++) {
    const a = i / 8;
    g.beginPath();
    g.moveTo(...P(0.25, 0.5));
    g.lineTo(...P(0.03 + Math.abs(a - 0.5) * 0.06, 0.1 + a * 0.8));
    g.stroke();
  }
  for (let i = 0; i <= 5; i++) {
    g.beginPath();
    g.moveTo(...P(0.42 + i * 0.044, 0.24));
    g.lineTo(...P(0.47 + i * 0.035, 0.06 + i * 0.012));
    g.stroke();
  }

  // The body.
  const body = new Path2D();
  body.moveTo(...P(0.97, 0.52));
  body.bezierCurveTo(...P(0.96, 0.18), ...P(0.64, 0.1), ...P(0.46, 0.18));
  body.bezierCurveTo(...P(0.35, 0.23), ...P(0.29, 0.36), ...P(0.24, 0.44));
  body.lineTo(...P(0.24, 0.56));
  body.bezierCurveTo(...P(0.29, 0.64), ...P(0.37, 0.8), ...P(0.5, 0.84));
  body.bezierCurveTo(...P(0.7, 0.9), ...P(0.97, 0.82), ...P(0.97, 0.52));
  body.closePath();

  g.save();
  g.clip(body);
  g.fillStyle = coat.base;
  g.fillRect(0, 0, w, h);
  const blob = (x: number, y: number, rx: number, ry: number, color: string, rot = 0): void => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x * w, y * h, rx * w, ry * h, rot, 0, Math.PI * 2);
    g.fill();
  };
  if (coat.back !== undefined) blob(0.52, 0.14, 0.24, 0.2, coat.back, -0.08);
  blob(0.62, 0.95, 0.42, 0.28, coat.belly);
  if (coat.mask !== undefined) blob(0.92, 0.6, 0.1, 0.24, coat.mask, 0.2);
  if (coat.spots !== undefined) {
    for (let i = 0; i < 26; i++) blob(0.25 + r() * 0.72, 0.15 + r() * 0.7, 0.008 + r() * 0.018, 0.012 + r() * 0.03, coat.spots, r() * 3);
  }
  // Fur.
  g.lineCap = 'round';
  for (let i = 0; i < 520; i++) {
    const x = 0.24 + r() * 0.74, y = 0.1 + r() * 0.8;
    g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)';
    g.lineWidth = 1 + r();
    g.beginPath();
    g.moveTo(x * w, y * h);
    g.lineTo(x * w - 5 - r() * 5, y * h + (r() - 0.5) * 3);
    g.stroke();
  }
  if (coat.curly === true) {
    for (let i = 0; i < 240; i++) {
      g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.25)' : 'rgba(120,70,30,0.16)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc((0.24 + r() * 0.74) * w, (0.1 + r() * 0.8) * h, 2.5 + r() * 3.5, r() * 6, r() * 6 + 4);
      g.stroke();
    }
  }
  // Scales, barely there.
  g.strokeStyle = 'rgba(0,0,0,0.06)';
  g.lineWidth = 1;
  for (let y = 0.2; y < 0.85; y += 0.07) {
    for (let x = 0.3; x < 0.82; x += 0.05) {
      g.beginPath();
      g.arc((x + (Math.round(y * 14) % 2) * 0.025) * w, y * h, 7, -1.2, 1.2);
      g.stroke();
    }
  }
  // Gill.
  g.strokeStyle = 'rgba(0,0,0,0.18)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(...P(0.74, 0.5), h * 0.3, -0.7, 0.7);
  g.stroke();
  // Light from above.
  const shade = g.createLinearGradient(0, h * 0.1, 0, h * 0.9);
  shade.addColorStop(0, 'rgba(255,255,255,0.3)');
  shade.addColorStop(0.3, 'rgba(255,255,255,0.04)');
  shade.addColorStop(0.65, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);
  g.restore();

  g.strokeStyle = 'rgba(0,0,0,0.28)';
  g.lineWidth = 2;
  g.stroke(body);
  return crop(c) ?? c;
};
