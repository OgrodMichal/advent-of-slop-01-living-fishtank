// One dog-fish: how it swims and how it is drawn, its body bending as it swims, with the dog parts on top.
import { breedById, type Breed } from './breeds';
import { rng } from './body';
import { sample, type Sprite } from './sprite';

export interface FishData {
  id: string;
  name: string;
  breed: string;
  img: string | null; // the drawing as a PNG data URL, or null for a ready-made fish
  z: number; // depth, 0 at the back of the tank, 1 at the front glass
  seed: number;
  collar: string;
  eyes: boolean;
  bones?: number; // treats eaten, each one makes the fish 5% bigger
  sex?: 'm' | 'f'; // males run 15% heavier than the breed's typical weight, females 10% lighter
  size?: number; // fixed weight factor instead of the random one, for the named residents
}

export interface Bounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const DEFLATE_TIME = 2.6; // seconds
export const DEFLATE_GRAMS = 5000;
export const STAR_DEFLATE_GRAMS = 12000; // the star of the tank is allowed to get much bigger

export const collars = ['#c62a3a', '#2f6fd6', '#2e9a52', '#e8a21c', '#8a3fc2', '#e0558f', '#1f9fa8'];

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

const darken = (hex: string, k: number): string => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (m === null) return hex;
  const n = parseInt(m[1] ?? '0', 16);
  const f = (v: number): number => Math.round(v * (1 - k));
  return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
};

export class Fish {
  readonly breed: Breed;
  readonly W: number; // length and height at scale 1
  readonly H: number;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  tx = 0;
  ty = 0;
  flip = 1;
  scale = 1;
  happy = 0;
  barking = 0;
  chasing = false;
  chaseTime = 0;
  deflate = 0; // seconds of deflating left
  private deflateFrom = 1;
  private deflated = false; // seconds spent going after treats without eating
  private swim = Math.random() * 10; // phase of the body wave
  private paddle = Math.random() * 10;
  private wag = Math.random() * 10;
  private blink = 2 + Math.random() * 4;
  private rest = 0;
  private readonly pace = 0.75 + Math.random() * 0.5;
  private readonly jitter = Math.random() * 10;

  constructor(readonly data: FishData, readonly sprite: Sprite) {
    this.breed = breedById(data.breed);
    const sw = sprite.canvas.width, sh = sprite.canvas.height;
    const k = Math.min(150 / sw, 82 / sh);
    this.H = sh * k;
    this.W = sw * k * this.breed.stretch;
  }

  // Each bone eaten makes the fish 5% bigger. While it deflates, it shrinks from where it was back to 1.
  get growth(): number {
    const full = Math.pow(1.05, this.data.bones ?? 0);
    if (this.deflate <= 0) return full;
    const k = this.deflate / DEFLATE_TIME; // 1 at the start, 0 at the end
    const eased = k * k * (3 - 2 * k);
    const wobble = 1 + Math.sin(this.deflate * 40) * 0.04 * k;
    return (1 + (this.deflateFrom - 1) * eased) * wobble;
  }

  // Past the limit, the fish lets the air out like a balloon.
  startDeflate(): void {
    this.deflateFrom = Math.pow(1.05, this.data.bones ?? 0);
    this.deflate = DEFLATE_TIME;
    this.barking = 0;
  }

  // True once, when a deflation has just finished.
  takeDeflated(): boolean {
    const done = this.deflated;
    this.deflated = false;
    return done;
  }

  // Weight before any treats: the breed's, give or take 15%, fixed for each fish.
  get baseGrams(): number {
    const sex = this.data.sex === 'm' ? 1.15 : this.data.sex === 'f' ? 0.9 : 1;
    return this.breed.grams * sex * (this.data.size ?? 0.85 + 0.3 * rng(this.data.seed + 101)());
  }

  // The name with a sex mark when known, as in "Kiba ♂".
  get label(): string {
    return this.data.name + (this.data.sex === 'm' ? ' ♂' : this.data.sex === 'f' ? ' ♀' : '');
  }

  // Weight in grams: grows with volume, so the cube of the size.
  get grams(): number {
    return this.baseGrams * Math.pow(this.growth, 3);
  }

  // How big the fish is drawn, before fitting to the screen. It follows from the weight alone, so a heavier fish
  // is always a bigger fish: its area on screen goes with weight to the power 2/3, as for a real body. Depth only adds haze, not size.
  get bodyScale(): number {
    // Divided by the drawing's footprint, so a long dachshund or a tall drawing doesn't look heavier than it is.
    const footprint = Math.sqrt((this.W * this.H) / (150 * 80));
    return (0.9 * Math.cbrt(this.baseGrams / 180) * this.growth) / footprint;
  }

  // The tip of the nose, in tank coordinates.
  get nose(): [number, number] {
    const s = this.scale;
    return [this.x + Math.sign(this.flip || 1) * this.W * 0.5 * s, this.y + this.sprite.noseV * this.H * s];
  }

  // A random place to swim to. With far set, one at least a third of the tank away, to leave a crowd.
  pickSpot(b: Bounds, far = false): void {
    const mx = this.W * this.scale * 0.6, my = this.H * this.scale * 0.8;
    const span = Math.max(1, b.right - b.left - 2 * mx);
    for (let i = 0; i < 8; i++) {
      this.tx = b.left + mx + Math.random() * span;
      this.ty = b.top + my + Math.random() * Math.max(1, b.bottom - b.top - 2 * my);
      if (!far || Math.abs(this.tx - this.x) > span / 3) break;
    }
  }

  update(dt: number, b: Bounds, food: { x: number; y: number } | null): void {
    const s = this.scale;
    if (this.deflate > 0) {
      this.balloon(dt, b);
      return;
    }
    const wasChasing = this.chasing;
    this.chasing = food !== null;
    if (food !== null) {
      // Aim so that the nose, not the middle of the body, lands on the treat.
      const side = Math.sign(food.x - this.x) || Math.sign(this.flip) || 1;
      this.tx = food.x - side * this.W * s * 0.42;
      this.ty = food.y - this.sprite.noseV * this.H * s;
      this.chaseTime += dt;
    } else if (wasChasing || Math.hypot(this.tx - this.x, this.ty - this.y) < 30 * s) {
      this.chaseTime = 0;
      // After a chase, no resting: everyone swims off in their own direction.
      this.rest = !wasChasing && Math.random() < 0.3 ? 1 + Math.random() * 2.5 : 0;
      this.pickSpot(b, wasChasing);
    }
    if (this.rest > 0 && food === null) this.rest -= dt;
    const dx = this.tx - this.x, dy = this.ty - this.y;
    const d = Math.hypot(dx, dy) || 1;
    // Slow down on arrival at a treat, so the fish doesn't overshoot it.
    let speed = (food !== null ? 150 * clamp(d / (90 * s), 0.3, 1) : this.rest > 0 ? 6 : 42 * this.pace) * s;
    if (this.barking > 0) speed *= 2.2;
    const ax = (dx / d) * speed, ay = (dy / d) * speed * 0.7;
    const k = Math.min(1, dt * (food !== null ? 2.4 : 1.1));
    this.vx += (ax - this.vx) * k;
    this.vy += (ay - this.vy) * k;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // A fish going for a treat may dive down to the sand; otherwise it keeps clear of it.
    const floor = food !== null ? Math.max(b.bottom - this.H * s * 0.5, food.y + this.H * s * 0.15) : b.bottom - this.H * s * 0.5;
    this.y = Math.min(this.y, floor);
    if (food === null && this.y > b.bottom - this.H * s * 0.5) this.y -= Math.min(this.y - (b.bottom - this.H * s * 0.5), 40 * s * dt);
    this.y = Math.max(this.y, b.top + this.H * s * 0.5);
    this.x = clamp(this.x, b.left - this.W * s * 0.3, b.right + this.W * s * 0.3);
    // Close to a treat, turn to face it; otherwise face the way it swims.
    const facing = food !== null && Math.abs(food.x - this.x) < this.W * s * 1.5 ? Math.sign(food.x - this.x) : Math.abs(this.vx) > 4 * s ? Math.sign(this.vx) : 0;
    if (facing !== 0) {
      const want = facing;
      this.flip += (want - this.flip) * Math.min(1, dt * 5);
    }
    this.advance(dt);
  }

  // Zooming about with the air rushing out: a new random direction every moment, fast, bouncing off the walls.
  private balloon(dt: number, b: Bounds): void {
    const s = this.scale;
    this.chasing = false;
    this.deflate -= dt;
    const angle = Math.atan2(this.vy, this.vx) + (Math.random() - 0.5) * 9 * dt * 4;
    const speed = 380 * Math.max(0.5, s) * (0.4 + 0.6 * (this.deflate / DEFLATE_TIME));
    this.vx += (Math.cos(angle) * speed - this.vx) * Math.min(1, dt * 8);
    this.vy += (Math.sin(angle) * speed - this.vy) * Math.min(1, dt * 8);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const hw = this.W * s * 0.5, hh = this.H * s * 0.5;
    if (this.x < b.left + hw || this.x > b.right - hw) this.vx *= -1;
    if (this.y < b.top + hh || this.y > b.bottom - hh) this.vy *= -1;
    this.x = clamp(this.x, b.left + hw, b.right - hw);
    this.y = clamp(this.y, b.top + hh, b.bottom - hh);
    this.flip += (Math.sign(this.vx || 1) - this.flip) * Math.min(1, dt * 10);
    this.advance(dt * 2.5);
    if (this.deflate <= 0) {
      this.deflate = 0;
      this.data.bones = 0;
      this.deflated = true;
      this.happy = 2;
      this.pickSpot(b, true);
    }
  }

  // Moves the animation along without moving the fish, for the preview.
  advance(dt: number): void {
    const v = Math.hypot(this.vx, this.vy) / Math.max(0.2, this.scale);
    this.swim += dt * (2.2 + v * 0.06);
    this.paddle += dt * (3 + v * 0.07);
    this.wag += dt * (this.happy > 0 ? 18 : 6);
    this.happy = Math.max(0, this.happy - dt);
    this.barking = Math.max(0, this.barking - dt);
    this.blink -= dt;
    if (this.blink < -0.14) this.blink = 2 + Math.random() * 5;
  }

  hit(px: number, py: number): boolean {
    const s = this.scale;
    const lx = (px - this.x) / (this.W * s * 0.55), ly = (py - this.y) / (this.H * s * 0.65);
    return lx * lx + ly * ly <= 1;
  }

  // ---- drawing ----

  private off(u: number): number {
    return Math.sin(this.swim * 2.4 - u * 3.4) * this.H * 0.09 * Math.pow(1 - u, 1.6);
  }

  private pt(u: number, v: number): [number, number] {
    return [(u - 0.5) * this.W, v * this.H + this.off(u)];
  }

  private top(u: number): number {
    return sample(this.sprite.top, u);
  }

  private bot(u: number): number {
    return sample(this.sprite.bot, u);
  }

  draw(g: CanvasRenderingContext2D): void {
    const s = this.scale;
    const f = Math.abs(this.flip) < 0.06 ? 0.06 * Math.sign(this.flip || 1) : this.flip;
    const ang = Math.sign(f) * clamp(Math.atan2(this.vy, Math.abs(this.vx) + 6 * s), -0.4, 0.4);
    g.save();
    g.translate(this.x, this.y);
    g.rotate(ang);
    g.scale(f * s, s);

    this.ear(g, false);
    this.leg(g, 0.66, false, 1.3);
    this.leg(g, 0.34, false, 4.4);
    if (this.breed.tail !== 'curl') this.tail(g);
    this.body(g);
    this.collar(g);
    this.leg(g, 0.6, true, 0);
    this.leg(g, 0.3, true, 3.1);
    if (this.data.sex === 'f') {
      const [bx, by] = this.pt(0.68, this.bot(0.68) - 0.03);
      this.bowTie(g, bx - this.H * 0.01, by + this.H * 0.02);
    }
    if (this.breed.tail === 'curl') this.tail(g);
    // The near ear goes before the face, so a forward-flopping ear never hides the eye.
    this.ear(g, true);
    if (this.data.eyes) this.eye(g);
    this.noseAndMouth(g);
    g.restore();
  }

  private body(g: CanvasRenderingContext2D): void {
    const c = this.sprite.canvas;
    const n = clamp(Math.round(this.W / 3), 24, 64);
    const sw = c.width / n;
    for (let i = 0; i < n; i++) {
      const u0 = i / n;
      const dy = this.off(u0 + 0.5 / n);
      g.drawImage(c, i * sw, 0, sw, c.height, (u0 - 0.5) * this.W, -this.H / 2 + dy, this.W / n + 0.7, this.H);
    }
  }

  private ear(g: CanvasRenderingContext2D, near: boolean): void {
    const b = this.breed, H = this.H;
    const u = near ? 0.8 : 0.74;
    const [ax, ay] = this.pt(u, this.top(u) + 0.07);
    const drag = clamp(Math.hypot(this.vx, this.vy) / (90 * this.scale), 0, 1);
    const twitch = Math.sin(this.swim * 0.7 + this.jitter) * 0.1 + (this.barking > 0 ? Math.sin(this.barking * 30) * 0.12 : 0);
    const color = near ? b.earColor : darken(b.earColor, 0.3);
    g.save();
    g.translate(ax + (near ? 0 : -H * 0.04), ay);
    g.fillStyle = color;
    g.strokeStyle = 'rgba(0,0,0,0.22)';
    g.lineWidth = 1.2;
    switch (b.ear) {
      case 'floppy': {
        const len = H * 0.56 * b.earSize, wid = H * 0.28 * b.earSize;
        g.rotate(1.95 + twitch + drag * 0.55);
        g.beginPath();
        g.moveTo(0, -wid * 0.35);
        g.bezierCurveTo(len * 0.4, -wid * 0.75, len, -wid * 0.65, len, 0);
        g.bezierCurveTo(len, wid * 0.6, len * 0.4, wid * 0.7, 0, wid * 0.35);
        g.closePath();
        g.fill();
        g.stroke();
        if (near) {
          g.fillStyle = 'rgba(255,255,255,0.12)';
          g.beginPath();
          g.ellipse(len * 0.45, -wid * 0.15, len * 0.35, wid * 0.16, 0, 0, Math.PI * 2);
          g.fill();
        }
        break;
      }
      case 'pointy':
      case 'corgi': {
        const big = b.ear === 'corgi';
        const len = H * (big ? 0.5 : 0.34) * b.earSize, wid = H * (big ? 0.32 : 0.22) * b.earSize;
        g.rotate(-1.72 + twitch * 0.6 - drag * 0.45);
        const tri = (l: number, w: number): void => {
          g.beginPath();
          g.moveTo(0, -w / 2);
          g.quadraticCurveTo(l * 0.6, -w * 0.34, l, 0);
          g.quadraticCurveTo(l * 0.6, w * 0.34, 0, w / 2);
          g.closePath();
        };
        tri(len, wid);
        g.fill();
        g.stroke();
        if (near) {
          g.fillStyle = b.earInner;
          g.translate(len * 0.08, 0);
          tri(len * 0.72, wid * 0.55);
          g.fill();
        }
        break;
      }
      case 'folded': {
        const len = H * 0.3 * b.earSize, wid = H * 0.26 * b.earSize;
        g.rotate(0.75 + twitch + drag * 0.3);
        g.beginPath();
        g.moveTo(0, -wid / 2);
        g.quadraticCurveTo(len * 0.9, -wid * 0.4, len, wid * 0.1);
        g.quadraticCurveTo(len * 0.5, wid * 0.5, 0, wid / 2);
        g.closePath();
        g.fill();
        g.stroke();
        if (near && b.coat.spots !== undefined) {
          g.fillStyle = b.coat.spots;
          g.beginPath();
          g.arc(len * 0.55, 0, wid * 0.13, 0, Math.PI * 2);
          g.fill();
        }
        break;
      }
      case 'pom': {
        g.rotate(2 + twitch + drag * 0.4);
        const r = H * 0.1 * b.earSize;
        for (let i = 0; i < 7; i++) {
          const along = (i / 6) * H * 0.42;
          g.fillStyle = i % 2 === 0 ? color : near ? b.earInner : color;
          g.beginPath();
          g.arc(along, Math.sin(i * 2.3) * r * 0.5, r * (0.9 + (i % 3) * 0.12), 0, Math.PI * 2);
          g.fill();
        }
        break;
      }
    }
    g.restore();
  }

  private leg(g: CanvasRenderingContext2D, u: number, near: boolean, phase: number): void {
    const b = this.breed, H = this.H;
    const [ax, ay] = this.pt(u, this.bot(u) - 0.1);
    const len = H * (b.leg + 0.08), wid = H * (b.ear === 'pom' ? 0.08 : 0.12);
    const swing = Math.sin(this.paddle * 2.2 + phase) * 0.75;
    g.save();
    g.translate(ax, ay);
    g.rotate(Math.PI / 2 - 0.3 + swing * 0.6);
    g.fillStyle = near ? b.legColor : darken(b.legColor.startsWith('#') ? b.legColor : '#888888', 0.3);
    g.strokeStyle = 'rgba(0,0,0,0.2)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(0, -wid / 2, len, wid, wid / 2);
    g.fill();
    g.stroke();
    if (b.ear === 'pom') {
      g.fillStyle = near ? b.earInner : b.earColor;
      g.beginPath();
      g.arc(len * 0.95, 0, wid * 1.1, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillStyle = near ? b.pawColor : darken(b.pawColor, 0.3);
      g.beginPath();
      g.ellipse(len, wid * 0.1, wid * 0.62, wid * 0.7, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      if (near) {
        g.strokeStyle = 'rgba(0,0,0,0.25)';
        for (const o of [-0.25, 0.25]) {
          g.beginPath();
          g.moveTo(len + wid * 0.25, wid * o);
          g.lineTo(len + wid * 0.62, wid * o * 1.1);
          g.stroke();
        }
      }
    }
    g.restore();
  }

  private tail(g: CanvasRenderingContext2D): void {
    const b = this.breed, H = this.H;
    const u = 0.22;
    const [ax, ay] = this.pt(u, this.top(u) + 0.06);
    const wag = Math.sin(this.wag) * (this.happy > 0 ? 0.6 : 0.3);
    g.save();
    g.translate(ax, ay);
    g.fillStyle = b.tailColor;
    g.strokeStyle = 'rgba(0,0,0,0.22)';
    g.lineWidth = 1.2;
    switch (b.tail) {
      case 'whip':
      case 'plume': {
        const bushy = b.tail === 'plume';
        const len = H * (bushy ? 0.7 : 0.62), wid = H * (bushy ? 0.26 : 0.11);
        g.rotate(-2.35 + wag);
        const bend = Math.sin(this.wag - 1) * len * 0.12 + len * 0.12;
        g.beginPath();
        g.moveTo(0, -wid / 2);
        g.quadraticCurveTo(len * 0.55, -wid * 0.55 + bend, len, bend * 1.6);
        g.quadraticCurveTo(len * 0.55, wid * 0.55 + bend, 0, wid / 2);
        g.closePath();
        g.fill();
        g.stroke();
        if (b.tailTip !== undefined) {
          g.save();
          g.clip();
          g.fillStyle = b.tailTip;
          g.beginPath();
          g.arc(len, bend * 1.6, len * 0.26, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
        break;
      }
      case 'curl': {
        g.rotate(wag * 0.35);
        g.lineCap = 'round';
        g.strokeStyle = b.tailColor;
        g.lineWidth = H * 0.14;
        g.beginPath();
        g.arc(-H * 0.02, -H * 0.2, H * 0.16, Math.PI * 0.45, Math.PI * 2.15);
        g.stroke();
        g.strokeStyle = b.tailTip ?? 'rgba(255,255,255,0.3)';
        g.lineWidth = H * 0.05;
        g.beginPath();
        g.arc(-H * 0.02, -H * 0.2, H * 0.12, Math.PI * 0.9, Math.PI * 1.9);
        g.stroke();
        break;
      }
      case 'stub': {
        g.rotate(-1.9 + wag * 1.4);
        for (let i = 0; i < 5; i++) {
          g.beginPath();
          g.arc(H * 0.08 + (i % 2) * H * 0.04, (i - 2) * H * 0.035, H * 0.09, 0, Math.PI * 2);
          g.fill();
        }
        break;
      }
      case 'pom': {
        g.rotate(-2.2 + wag);
        g.fillStyle = b.legColor;
        g.beginPath();
        g.roundRect(0, -H * 0.03, H * 0.38, H * 0.06, H * 0.03);
        g.fill();
        g.fillStyle = b.tailColor;
        for (let i = 0; i < 6; i++) {
          g.beginPath();
          g.arc(H * 0.42 + Math.cos(i) * H * 0.06, Math.sin(i * 1.7) * H * 0.06, H * 0.09, 0, Math.PI * 2);
          g.fill();
        }
        break;
      }
    }
    g.restore();
  }

  private collar(g: CanvasRenderingContext2D): void {
    const H = this.H, u = 0.68;
    const [x1, y1] = this.pt(u, this.top(u) + 0.03);
    const [x2, y2] = this.pt(u, this.bot(u) - 0.03);
    g.save();
    g.lineCap = 'round';
    g.strokeStyle = this.data.collar;
    g.lineWidth = H * 0.085;
    g.beginPath();
    g.moveTo(x1 + H * 0.04, y1);
    g.quadraticCurveTo((x1 + x2) / 2 + H * 0.05, (y1 + y2) / 2, x2 - H * 0.02, y2);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.25)';
    g.lineWidth = H * 0.02;
    g.stroke();
    if (this.data.sex === 'f') {
      // Girls wear a bow tie at the throat instead of a tag; it is drawn over the front legs, in draw().
      g.restore();
      return;
    }
    const sw = Math.sin(this.swim * 1.3) * 0.35;
    const tx = x2 + Math.sin(sw) * H * 0.1, ty = y2 + Math.cos(sw) * H * 0.1;
    const grad = g.createRadialGradient(tx - H * 0.02, ty - H * 0.02, 0, tx, ty, H * 0.07);
    grad.addColorStop(0, '#fff6c0');
    grad.addColorStop(0.5, '#e6b938');
    grad.addColorStop(1, '#94701a');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(tx, ty, H * 0.065, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // A pink polka-dot bow tie, wings along the body, with a little wobble as the fish swims.
  private bowTie(g: CanvasRenderingContext2D, x: number, y: number): void {
    const H = this.H, w = H * 0.24, h = H * 0.17;
    g.save();
    g.translate(x, y);
    g.rotate(Math.sin(this.swim * 1.3) * 0.15);
    g.fillStyle = '#ff4f9a';
    g.strokeStyle = 'rgba(90, 0, 40, 0.45)';
    g.lineWidth = Math.max(1, H * 0.012);
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(side * w * 0.6, -h * 0.75, side * w, -h * 0.55);
      g.quadraticCurveTo(side * w * 1.1, 0, side * w, h * 0.55);
      g.quadraticCurveTo(side * w * 0.6, h * 0.75, 0, 0);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [dx, dy] of [[0.45, -0.2], [0.75, 0.25], [0.7, -0.35]] as const) {
        g.beginPath();
        g.arc(side * w * dx, h * dy, H * 0.02, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#ff4f9a';
    }
    g.fillStyle = '#d93178';
    g.beginPath();
    g.roundRect(-H * 0.045, -h * 0.34, H * 0.09, h * 0.68, H * 0.02);
    g.fill();
    g.stroke();
    g.restore();
  }

  // Dark fur around the eye: the coat itself, or a dark face mask.
  private get darkCoat(): boolean {
    const m = /^#([0-9a-f]{6})$/i.exec(this.breed.coat.mask ?? this.breed.coat.base);
    if (m === null || this.data.img !== null) return false;
    const n = parseInt(m[1] ?? '0', 16);
    return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 70;
  }

  private eye(g: CanvasRenderingContext2D): void {
    const H = this.H, u = 0.85;
    const t = this.top(u), b = this.bot(u);
    const [ex, ey] = this.pt(u, t + (b - t) * 0.32);
    const r = H * 0.078;
    g.save();
    g.translate(ex, ey);
    if (this.darkCoat) {
      // On black fur a dark eye disappears: a faint light rim brings it back.
      g.fillStyle = 'rgba(255, 240, 220, 0.35)';
      g.beginPath();
      g.arc(0, 0, r * 1.25, 0, Math.PI * 2);
      g.fill();
    }
    if (this.blink < 0) g.scale(1, 0.12);
    g.fillStyle = '#120a06';
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = this.breed.eye;
    g.beginPath();
    g.arc(r * 0.08, 0, r * 0.74, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#050302';
    g.beginPath();
    g.arc(r * 0.12, 0, r * 0.42, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.arc(-r * 0.22, -r * 0.32, r * 0.28, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(r * 0.35, r * 0.3, r * 0.1, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // A worried puppy eyebrow.
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = H * 0.025;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(ex - r * 1.1, ey - r * 1.45);
    g.quadraticCurveTo(ex, ey - r * 2, ex + r * 0.9, ey - r * 1.35);
    g.stroke();
  }

  private noseAndMouth(g: CanvasRenderingContext2D): void {
    const H = this.H, b = this.breed;
    const [nx0, ny] = this.pt(1, this.sprite.noseV - 0.04);
    const nx = nx0 - H * 0.03;
    const small = b.id === 'pug' ? 0.75 : 1;
    // Mouth.
    g.strokeStyle = 'rgba(30,10,10,0.55)';
    g.lineWidth = H * 0.025;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(nx - H * 0.02, ny + H * 0.05);
    g.quadraticCurveTo(nx - H * 0.02, ny + H * 0.16, nx - H * 0.16, ny + H * 0.15);
    g.stroke();
    // Tongue, when happy or when the breed always pants.
    if (this.happy > 0 || this.barking > 0 || (b.tongue && Math.sin(this.swim * 0.25 + this.jitter) > -0.2)) {
      const len = H * (0.18 + 0.05 * Math.sin(this.swim * 6));
      g.save();
      g.translate(nx - H * 0.08, ny + H * 0.14);
      g.rotate(0.25 + Math.sin(this.swim * 3) * 0.1);
      g.fillStyle = '#e8637f';
      g.strokeStyle = 'rgba(120,20,40,0.5)';
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect(-H * 0.055, 0, H * 0.11, len, [0, 0, H * 0.055, H * 0.055]);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(0, len * 0.2);
      g.lineTo(0, len * 0.75);
      g.stroke();
      g.restore();
    }
    // Nose.
    const grad = g.createRadialGradient(nx - H * 0.02, ny - H * 0.03, 0, nx, ny, H * 0.09 * small);
    grad.addColorStop(0, '#5a4a48');
    grad.addColorStop(0.35, '#1d1514');
    grad.addColorStop(1, '#050303');
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(nx, ny, H * 0.08 * small, H * 0.062 * small, 0.15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath();
    g.ellipse(nx - H * 0.02, ny - H * 0.025, H * 0.022, H * 0.012, -0.3, 0, Math.PI * 2);
    g.fill();
  }
}
