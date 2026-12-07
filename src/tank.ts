// The aquarium: water, light, sand, plants, bubbles, treats, and the dog-fish living in it.
import { rng } from './body';
import { DEFLATE_GRAMS, STAR_DEFLATE_GRAMS, type Bounds, type Fish } from './dogfish';
import { canvas2d } from './sprite';

interface Bubble { x: number; y: number; r: number; vy: number; ph: number }
interface Treat { x: number; y: number; vy: number; rot: number; landed: number; spin: number }
interface Particle { kind: 'heart' | 'text'; x: number; y: number; vx: number; vy: number; life: number; max: number; text: string; size: number }
interface Plant { x: number; h: number; w: number; color: string; ph: number; blades: number }

const barks = ['Woof!', 'Arf!', 'Bork!', 'Blub-woof!', 'Yip!', 'Awoo!', 'Ruff!', 'Bloop-arf!'];

export class Tank {
  readonly g: CanvasRenderingContext2D;
  w = 0;
  h = 0;
  floorY = 0;
  surfaceY = 0;
  sizeFactor = 1;
  fish: Fish[] = [];
  hovered: Fish | null = null;
  star: string | null = null; // the id of the fish with the gold name tag
  residents = new Set<string>(); // ids of the fish whose name tags are always shown
  onFishClick: (f: Fish) => void = () => {};
  onEat: (f: Fish) => void = () => {};
  onDeflate: (f: Fish, done: boolean) => void = () => {};
  private dpr = 1;
  private backdrop: HTMLCanvasElement | null = null;
  private caustic: HTMLCanvasElement;
  private causticG: CanvasRenderingContext2D;
  private causticImg: ImageData;
  private bubbles: Bubble[] = [];
  private treats: Treat[] = [];
  private particles: Particle[] = [];
  private backPlants: Plant[] = [];
  private frontPlants: Plant[] = [];
  private bubbleClock = 0;
  private last = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    const g = canvas.getContext('2d');
    if (g === null) throw new Error('No 2D canvas');
    this.g = g;
    [this.caustic, this.causticG] = canvas2d(144, 56);
    this.causticImg = this.causticG.createImageData(144, 56);
    this.resize();
    addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointermove', (e) => {
      this.hovered = this.fishAt(e.offsetX, e.offsetY);
      canvas.style.cursor = this.hovered !== null ? 'pointer' : 'crosshair';
    });
    canvas.addEventListener('pointerleave', () => (this.hovered = null));
    canvas.addEventListener('pointerdown', (e) => {
      const f = this.fishAt(e.offsetX, e.offsetY);
      if (f !== null) {
        this.bark(f);
        this.onFishClick(f);
      } else {
        this.dropTreat(e.offsetX, e.offsetY);
      }
    });
  }

  get bounds(): Bounds {
    return { left: 0, right: this.w, top: this.surfaceY + 10, bottom: this.floorY + (this.h - this.floorY) * 0.25 };
  }

  resize(): void {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.w = innerWidth;
    this.h = innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.floorY = this.h * 0.82;
    this.surfaceY = Math.max(36, this.h * 0.07);
    this.sizeFactor = Math.min(1.15, Math.max(0.5, Math.min(this.w * 1.1, this.h * 1.5) / 950));
    this.backdrop = this.paintBackdrop();
    this.makePlants();
    for (const f of this.fish) {
      f.scale = f.bodyScale * this.sizeFactor;
      const b = this.bounds;
      f.pickSpot(b);
      if (f.x < b.left || f.x > b.right || f.y < b.top || f.y > b.bottom) {
        f.x = f.tx;
        f.y = f.ty;
        f.pickSpot(b);
      }
    }
  }

  add(f: Fish, splash = false): void {
    f.scale = f.bodyScale * this.sizeFactor;
    const b = this.bounds;
    if (splash) {
      f.x = this.w * (0.2 + Math.random() * 0.6);
      f.y = this.surfaceY + 20;
      f.vy = 120;
      for (let i = 0; i < 24; i++) {
        this.bubbles.push({ x: f.x + (Math.random() - 0.5) * 60, y: f.y + Math.random() * 60, r: 2 + Math.random() * 6, vy: 40 + Math.random() * 60, ph: Math.random() * 6 });
      }
      f.happy = 3;
    } else {
      f.pickSpot(b);
      f.x = f.tx;
      f.y = f.ty;
    }
    f.pickSpot(b);
    this.fish.push(f);
    this.fish.sort((a, c) => a.data.z - c.data.z);
  }

  remove(f: Fish): void {
    this.fish = this.fish.filter((x) => x !== f);
    if (this.hovered === f) this.hovered = null;
  }

  fishAt(x: number, y: number): Fish | null {
    for (let i = this.fish.length - 1; i >= 0; i--) {
      const f = this.fish[i];
      if (f !== undefined && f.hit(x, y)) return f;
    }
    return null;
  }

  bark(f: Fish): void {
    f.barking = 1.1;
    f.happy = Math.max(f.happy, 1.5);
    const [nx, ny] = f.nose;
    this.particles.push({ kind: 'text', x: nx, y: ny - 20 * f.scale, vx: Math.sign(f.flip) * 20, vy: -40, life: 0, max: 1.4, text: barks[Math.floor(Math.random() * barks.length)] ?? 'Woof!', size: 14 + 12 * f.scale });
    for (let i = 0; i < 7; i++) {
      this.bubbles.push({ x: nx + (Math.random() - 0.5) * 10, y: ny + (Math.random() - 0.5) * 10, r: 1.5 + Math.random() * 4 * f.scale, vy: 50 + Math.random() * 60, ph: Math.random() * 6 });
    }
  }

  dropTreat(x: number, y: number): void {
    if (this.treats.length > 25) this.treats.shift();
    this.treats.push({ x, y: Math.min(Math.max(y, this.surfaceY + 6), this.floorY), vy: 30, rot: Math.random() * 6, landed: 0, spin: (Math.random() - 0.5) * 2 });
  }

  start(): void {
    const loop = (now: number): void => {
      const t = now / 1000;
      const dt = Math.min(0.05, this.last === 0 ? 0.016 : t - this.last);
      this.last = t;
      this.step(dt);
      this.render(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // ---- simulation ----

  private step(dt: number): void {
    const b = this.bounds;
    const sandY = (x: number): number => this.floorY + (this.h - this.floorY) * 0.25 + Math.sin(x * 0.012) * 6;
    for (const tr of this.treats) {
      const ground = sandY(tr.x);
      if (tr.y < ground) {
        tr.y += tr.vy * dt;
        tr.x += Math.sin(tr.rot * 2) * 8 * dt;
        tr.rot += tr.spin * dt;
        if (tr.y >= ground) tr.y = ground;
      } else {
        tr.landed += dt;
      }
    }
    this.treats = this.treats.filter((tr) => tr.landed < 25);

    for (const f of this.fish) {
      f.scale = f.bodyScale * this.sizeFactor;
      let best: Treat | null = null, bestD = Infinity;
      for (const tr of this.treats) {
        const d = Math.hypot(tr.x - f.x, tr.y - f.y);
        if (d < bestD) {
          bestD = d;
          best = tr;
        }
      }
      // Never bigger than fits on screen, however much it has eaten.
      const fit = Math.min(1, ((b.bottom - b.top) * 0.42) / (f.H * f.scale), (this.w * 0.6) / (f.W * f.scale));
      f.scale *= fit;
      f.update(dt, b, f.deflate > 0 ? null : best);
      if (f.deflate > 0) {
        // The air rushing out of the tail.
        const tail = f.x - Math.sign(f.flip || 1) * f.W * f.scale * 0.5;
        for (let i = 0; i < 2; i++) {
          this.bubbles.push({ x: tail + (Math.random() - 0.5) * 8, y: f.y + (Math.random() - 0.5) * f.H * f.scale * 0.3, r: 1.5 + Math.random() * 4, vy: 20 + Math.random() * 40, ph: Math.random() * 6 });
        }
      }
      if (f.takeDeflated()) this.onDeflate(f, true);
      if (best !== null && f.deflate <= 0) {
        const [nx, ny] = f.nose;
        const close = Math.hypot(best.x - nx, best.y - ny) < 30 * f.scale + 10 || f.hit(best.x, best.y);
        // A fish that has been circling a treat for a while gets it anyway.
        const persistent = f.chaseTime > 6 && Math.hypot(best.x - f.x, best.y - f.y) < f.W * f.scale;
        if (close || persistent) {
          f.chaseTime = 0;
          this.treats = this.treats.filter((x) => x !== best);
          f.happy = 5;
          f.data.bones = (f.data.bones ?? 0) + 1;
          this.particles.push({ kind: 'text', x: nx, y: ny - 24 * f.scale, vx: 0, vy: -35, life: 0, max: 1.3, text: 'Nom! +5%', size: 13 + 8 * Math.min(1.2, f.scale) });
          this.onEat(f);
          if (f.grams > (f.data.id === this.star ? STAR_DEFLATE_GRAMS : DEFLATE_GRAMS)) {
            f.startDeflate();
            this.particles.push({ kind: 'text', x: f.x, y: f.y - f.H * f.scale * 0.6, vx: 0, vy: -30, life: 0, max: 2, text: 'Pfffffft!', size: 22 + 10 * Math.min(1.5, f.scale) });
            this.onDeflate(f, false);
          }
          for (let i = 0; i < 4; i++) {
            this.particles.push({ kind: 'heart', x: nx, y: ny, vx: (Math.random() - 0.5) * 50, vy: -30 - Math.random() * 40, life: 0, max: 1.6 + Math.random() * 0.6, text: '', size: (8 + Math.random() * 6) * (0.6 + f.scale * 0.5) });
          }
        }
      }
      // Now and then a stray bubble from the nose.
      if (Math.random() < dt * 0.25) {
        const [nx, ny] = f.nose;
        this.bubbles.push({ x: nx, y: ny, r: 1.5 + Math.random() * 2.5, vy: 40 + Math.random() * 30, ph: Math.random() * 6 });
      }
    }

    this.separate(dt);

    // The air stone.
    this.bubbleClock += dt;
    while (this.bubbleClock > 0.07) {
      this.bubbleClock -= 0.07;
      this.bubbles.push({ x: this.w * 0.1 + (Math.random() - 0.5) * 12, y: this.floorY + (this.h - this.floorY) * 0.2, r: 1.5 + Math.random() * 5, vy: 30 + Math.random() * 30, ph: Math.random() * 6 });
    }
    for (const bu of this.bubbles) {
      bu.vy = Math.min(bu.vy + dt * 60, 90 + bu.r * 12);
      bu.y -= bu.vy * dt;
      bu.ph += dt * 6;
      bu.x += Math.sin(bu.ph) * bu.r * 4 * dt;
    }
    this.bubbles = this.bubbles.filter((bu) => bu.y > this.surfaceY + 2);
    if (this.bubbles.length > 400) this.bubbles.splice(0, this.bubbles.length - 400);

    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt;
    }
    this.particles = this.particles.filter((p) => p.life < p.max);
  }

  // Fish that overlap nudge each other apart, gently while they jostle for a treat, firmly otherwise.
  // Fish far apart in depth mind each other less, as they only look close.
  private separate(dt: number): void {
    const list = this.fish;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a === undefined) continue;
      for (let j = i + 1; j < list.length; j++) {
        const c = list[j];
        if (c === undefined) continue;
        const rx = (a.W * a.scale + c.W * c.scale) * 0.45, ry = (a.H * a.scale + c.H * c.scale) * 0.55;
        const dx = c.x - a.x, dy = c.y - a.y;
        const e = Math.hypot(dx / rx, dy / ry);
        if (e >= 1) continue;
        const both = a.chasing && c.chasing ? 0.3 : 1;
        const depth = 1 - Math.min(0.5, Math.abs(a.data.z - c.data.z));
        const push = (1 - e) * 260 * this.sizeFactor * both * depth * dt;
        const len = Math.hypot(dx, dy * 1.5) || 1;
        const nx = len < 1e-3 ? 1 : dx / len, ny = len < 1e-3 ? 0 : (dy * 1.5) / len;
        a.x -= nx * push;
        a.y -= ny * push;
        c.x += nx * push;
        c.y += ny * push;
        if (!a.chasing) a.tx -= nx * push * 4;
        if (!c.chasing) c.tx += nx * push * 4;
      }
    }
  }

  get anyChasing(): boolean {
    return this.treats.length > 0 && this.fish.length > 0;
  }

  // ---- drawing ----

  private render(t: number): void {
    const g = this.g;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    if (this.backdrop !== null) g.drawImage(this.backdrop, 0, 0, this.w, this.h);
    this.rays(t);
    this.caustics(t);
    for (const p of this.backPlants) this.plant(p, t, true);

    const fog = (a: number): void => {
      g.fillStyle = `rgba(14, 70, 88, ${a})`;
      g.fillRect(0, 0, this.w, this.h);
    };
    const bands = [0.34, 0.67, 1.01];
    let i = 0;
    bands.forEach((edge, k) => {
      while (i < this.fish.length && (this.fish[i]?.data.z ?? 2) < edge) {
        this.fish[i]?.draw(g);
        i++;
      }
      if (k === 0) fog(0.2);
      if (k === 1) {
        fog(0.1);
        this.drawBubbles();
        this.airStone();
      }
    });
    this.drawTreats();
    for (const p of this.frontPlants) this.plant(p, t, false);
    this.drawParticles();
    this.label();
    this.surface(t);
    this.glass();
  }

  private paintBackdrop(): HTMLCanvasElement {
    const w = this.w, h = this.h, fy = this.floorY;
    const [c, g] = canvas2d(w, h);
    const r = rng(7);
    const water = g.createLinearGradient(0, 0, 0, h);
    water.addColorStop(0, '#3e9fb3');
    water.addColorStop(0.45, '#17657e');
    water.addColorStop(1, '#0a2e3e');
    g.fillStyle = water;
    g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(w * 0.55, -h * 0.2, 0, w * 0.55, -h * 0.2, h * 1.1);
    glow.addColorStop(0, 'rgba(200, 255, 250, 0.35)');
    glow.addColorStop(1, 'rgba(200, 255, 250, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);

    // Rocks far in the back, fading into the water.
    const ridge = (base: number, amp: number, color: string, seed: number): void => {
      const rr = rng(seed);
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, h);
      g.lineTo(0, base);
      let x = 0;
      while (x < w) {
        const nx = x + 40 + rr() * 120;
        g.quadraticCurveTo((x + nx) / 2, base - amp * (0.3 + rr()), nx, base - rr() * amp * 0.4);
        x = nx;
      }
      g.lineTo(w, h);
      g.closePath();
      g.fill();
    };
    ridge(fy - h * 0.06, h * 0.22, 'rgba(18, 74, 88, 0.55)', 3);
    ridge(fy - h * 0.01, h * 0.14, 'rgba(14, 58, 70, 0.7)', 11);

    // The kennel, sunk long ago.
    this.kennel(g, w * 0.74, fy + (h - fy) * 0.12, Math.min(w, h) * 0.17);

    // Sand.
    g.fillStyle = (() => {
      const s = g.createLinearGradient(0, fy, 0, h);
      s.addColorStop(0, '#b9a37a');
      s.addColorStop(0.4, '#9e865d');
      s.addColorStop(1, '#5e4c33');
      return s;
    })();
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 10) g.lineTo(x, fy + Math.sin(x * 0.012) * 6 + Math.sin(x * 0.041) * 3);
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    for (let i = 0; i < (w * (h - fy)) / 60; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(255,240,210,0.18)' : 'rgba(60,40,20,0.18)';
      g.fillRect(r() * w, fy + r() * (h - fy), 1 + r() * 1.5, 1 + r() * 1.5);
    }
    // The bone, half buried.
    this.bone(g, w * 0.3, fy + (h - fy) * 0.55, Math.min(w, h) * 0.11, -0.12, '#e9dfc8');
    // Pebbles.
    for (let i = 0; i < Math.round(w / 14); i++) {
      const px = r() * w, py = fy + (h - fy) * (0.3 + r() * 0.7), pr = 3 + r() * 9;
      const shade = 70 + r() * 90;
      const pg = g.createRadialGradient(px - pr * 0.3, py - pr * 0.4, 0, px, py, pr);
      pg.addColorStop(0, `rgb(${shade + 60}, ${shade + 55}, ${shade + 45})`);
      pg.addColorStop(1, `rgb(${shade * 0.5}, ${shade * 0.48}, ${shade * 0.42})`);
      g.fillStyle = pg;
      g.beginPath();
      g.ellipse(px, py, pr, pr * 0.65, r() - 0.5, 0, Math.PI * 2);
      g.fill();
    }
    // Everything at the back is seen through water.
    const depth = g.createLinearGradient(0, 0, 0, h);
    depth.addColorStop(0, 'rgba(20, 90, 110, 0.15)');
    depth.addColorStop(0.8, 'rgba(10, 50, 60, 0.05)');
    depth.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
    g.fillStyle = depth;
    g.fillRect(0, 0, w, h);
    return c;
  }

  private kennel(g: CanvasRenderingContext2D, x: number, base: number, s: number): void {
    g.save();
    g.translate(x, base);
    g.rotate(0.06);
    const wall = g.createLinearGradient(-s * 0.5, 0, s * 0.5, 0);
    wall.addColorStop(0, '#6b4a2e');
    wall.addColorStop(1, '#8c6440');
    g.fillStyle = wall;
    g.fillRect(-s * 0.5, -s * 0.7, s, s * 0.7);
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 2;
    for (let i = 1; i < 6; i++) {
      g.beginPath();
      g.moveTo(-s * 0.5, -s * 0.7 + (i * s * 0.7) / 6);
      g.lineTo(s * 0.5, -s * 0.7 + (i * s * 0.7) / 6);
      g.stroke();
    }
    g.fillStyle = '#8f2e28';
    g.beginPath();
    g.moveTo(-s * 0.62, -s * 0.66);
    g.lineTo(0, -s * 1.12);
    g.lineTo(s * 0.62, -s * 0.66);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.2)';
    g.fillRect(-s * 0.62, -s * 0.7, s * 1.24, s * 0.05);
    g.fillStyle = '#120c0a';
    g.beginPath();
    g.moveTo(-s * 0.2, 0);
    g.lineTo(-s * 0.2, -s * 0.32);
    g.arc(0, -s * 0.32, s * 0.2, Math.PI, 0);
    g.lineTo(s * 0.2, 0);
    g.closePath();
    g.fill();
    g.fillStyle = '#d9c9a2';
    g.fillRect(-s * 0.2, -s * 0.66, s * 0.4, s * 0.13);
    g.fillStyle = '#4a2d18';
    g.font = `700 ${s * 0.09}px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('WOOF', 0, -s * 0.595);
    // Algae.
    const r = rng(5);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(${60 + r() * 40}, ${110 + r() * 50}, 60, 0.35)`;
      g.beginPath();
      g.arc((r() - 0.5) * s * 1.1, -r() * s * 1.0, 2 + r() * 6, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  private bone(g: CanvasRenderingContext2D, x: number, y: number, len: number, rot: number, color: string): void {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    const r = len * 0.16;
    g.fillStyle = color;
    g.strokeStyle = 'rgba(60,40,20,0.35)';
    g.lineWidth = Math.max(1, len * 0.02);
    g.beginPath();
    g.roundRect(-len / 2, -r * 0.6, len, r * 1.2, r * 0.3);
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        g.moveTo(sx * len * 0.5 + r, sy * r * 0.65);
        g.arc(sx * len * 0.5, sy * r * 0.65, r, 0, Math.PI * 2);
      }
    }
    g.fill();
    g.stroke();
    g.restore();
  }

  private makePlants(): void {
    const r = rng(42);
    const greens = ['#2f6b3a', '#3d7d3c', '#285e46', '#4b8a3e', '#5c7f2e'];
    const tall = Math.min(this.h, 760);
    const clump = (x: number, n: number, front: boolean): Plant[] =>
      Array.from({ length: n }, () => ({
        x: x + (r() - 0.5) * 50,
        h: tall * (front ? 0.22 + r() * 0.28 : 0.18 + r() * 0.42),
        w: 6 + r() * 10,
        color: greens[Math.floor(r() * greens.length)] ?? '#2f6b3a',
        ph: r() * 6,
        blades: 0,
      }));
    const narrow = this.w < 640;
    this.backPlants = narrow
      ? [...clump(this.w * 0.08, 4, false), ...clump(this.w * 0.88, 5, false)]
      : [
          ...clump(this.w * 0.06, 6, false), ...clump(this.w * 0.22, 5, false), ...clump(this.w * 0.5, 4, false),
          ...clump(this.w * 0.62, 6, false), ...clump(this.w * 0.9, 7, false),
        ];
    this.frontPlants = [...clump(this.w * 0.015, 5, true), ...clump(this.w * 0.985, 5, true)];
  }

  private plant(p: Plant, t: number, back: boolean): void {
    const g = this.g;
    const base = this.floorY + (this.h - this.floorY) * (back ? 0.15 : 0.9);
    const segs = 14;
    const left: [number, number][] = [], right: [number, number][] = [];
    let x = p.x, y = base, ang = -Math.PI / 2;
    for (let i = 0; i <= segs; i++) {
      const k = i / segs;
      const wid = p.w * (1 - k * 0.85) * (0.8 + 0.3 * Math.sin(k * 9 + p.ph));
      const nx = Math.cos(ang + Math.PI / 2) * wid, ny = Math.sin(ang + Math.PI / 2) * wid;
      left.push([x - nx, y - ny]);
      right.push([x + nx, y + ny]);
      ang = -Math.PI / 2 + Math.sin(t * 0.9 + p.ph + k * 2.2) * 0.35 * k + Math.sin(t * 0.37 + p.ph) * 0.15;
      x += Math.cos(ang) * (p.h / segs);
      y += Math.sin(ang) * (p.h / segs);
    }
    g.beginPath();
    const [fx, fy] = left[0] ?? [p.x, base];
    g.moveTo(fx, fy);
    for (const [px, py] of left) g.lineTo(px, py);
    for (const [px, py] of right.reverse()) g.lineTo(px, py);
    g.closePath();
    const grad = g.createLinearGradient(0, base - p.h, 0, base);
    grad.addColorStop(0, back ? 'rgba(110, 170, 110, 0.75)' : '#6fae5a');
    grad.addColorStop(1, p.color);
    g.fillStyle = grad;
    g.globalAlpha = back ? 0.75 : 0.95;
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(0,0,0,0.15)';
    g.lineWidth = 1;
    g.stroke();
  }

  private rays(t: number): void {
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const cx = this.w * (0.08 + i * 0.17) + Math.sin(t * 0.13 + i * 1.7) * this.w * 0.04;
      const spread = this.w * (0.05 + (i % 3) * 0.03);
      const slant = this.w * 0.08;
      const a = 0.05 + 0.04 * (0.5 + 0.5 * Math.sin(t * 0.4 + i * 2.1));
      const grad = g.createLinearGradient(0, this.surfaceY, 0, this.floorY);
      grad.addColorStop(0, `rgba(220, 255, 240, ${a})`);
      grad.addColorStop(1, 'rgba(220, 255, 240, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(cx - this.w * 0.012, this.surfaceY);
      g.lineTo(cx + this.w * 0.012, this.surfaceY);
      g.lineTo(cx + slant + spread, this.floorY);
      g.lineTo(cx + slant - spread, this.floorY);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  private caustics(t: number): void {
    const cw = this.caustic.width, ch = this.caustic.height;
    const d = this.causticImg.data;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const px = x * 0.16, py = y * 0.32;
        const v = Math.sin(px + t * 0.9) + Math.sin(py * 1.3 - t * 1.1 + Math.sin(px * 0.5 + t * 0.3) * 2)
          + Math.sin((px + py) * 0.7 + t * 0.6) + Math.sin(Math.hypot(px - 9, py - 4) * 1.1 - t * 1.4);
        const c = Math.pow(Math.max(0, 1 - Math.abs(v) / 0.9), 3);
        const i = (y * cw + x) * 4;
        d[i] = 230;
        d[i + 1] = 255;
        d[i + 2] = 235;
        d[i + 3] = c * 255;
      }
    }
    this.causticG.putImageData(this.causticImg, 0, 0);
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.imageSmoothingEnabled = true;
    g.globalAlpha = 0.32;
    g.drawImage(this.caustic, 0, this.floorY - 8, this.w, this.h - this.floorY + 8);
    g.globalAlpha = 0.05;
    g.drawImage(this.caustic, 0, this.surfaceY, this.w, this.floorY - this.surfaceY);
    g.restore();
  }

  private airStone(): void {
    const g = this.g;
    const x = this.w * 0.1, y = this.floorY + (this.h - this.floorY) * 0.22;
    const grad = g.createRadialGradient(x - 4, y - 4, 1, x, y, 14);
    grad.addColorStop(0, '#9aa3a6');
    grad.addColorStop(1, '#3d4447');
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(x, y, 16, 9, 0, 0, Math.PI * 2);
    g.fill();
  }

  private drawBubbles(): void {
    const g = this.g;
    for (const b of this.bubbles) {
      g.strokeStyle = 'rgba(230, 255, 255, 0.6)';
      g.lineWidth = 1;
      g.fillStyle = 'rgba(200, 240, 255, 0.12)';
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.beginPath();
      g.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.28, 0, Math.PI * 2);
      g.fill();
    }
  }

  private drawTreats(): void {
    const s = 26 * this.sizeFactor;
    for (const tr of this.treats) {
      this.g.globalAlpha = tr.landed > 20 ? Math.max(0, (25 - tr.landed) / 5) : 1;
      this.bone(this.g, tr.x, tr.y, s, tr.rot, '#d9a45e');
    }
    this.g.globalAlpha = 1;
  }

  private drawParticles(): void {
    const g = this.g;
    for (const p of this.particles) {
      const a = 1 - p.life / p.max;
      g.globalAlpha = Math.min(1, a * 1.5);
      if (p.kind === 'heart') {
        const s = p.size;
        g.fillStyle = '#ff5a7a';
        g.beginPath();
        g.moveTo(p.x, p.y + s * 0.35);
        g.bezierCurveTo(p.x - s, p.y - s * 0.3, p.x - s * 0.35, p.y - s, p.x, p.y - s * 0.4);
        g.bezierCurveTo(p.x + s * 0.35, p.y - s, p.x + s, p.y - s * 0.3, p.x, p.y + s * 0.35);
        g.fill();
      } else {
        g.font = `800 ${p.size}px ui-rounded, "Comic Sans MS", system-ui, sans-serif`;
        g.textAlign = 'center';
        g.lineWidth = 4;
        g.strokeStyle = 'rgba(10, 40, 50, 0.8)';
        g.strokeText(p.text, p.x, p.y);
        g.fillStyle = '#fffbe8';
        g.fillText(p.text, p.x, p.y);
      }
    }
    g.globalAlpha = 1;
  }

  private label(): void {
    // The named residents always wear their name tags, Lola's gold; any other fish shows its name while hovered.
    for (const f of this.fish) {
      if (f !== this.hovered && this.residents.has(f.data.id)) {
        const star = f.data.id === this.star;
        this.tag(f, `${star ? '★ ' : ''}${f.label}`, star);
      }
    }
    const f = this.hovered;
    if (f !== null) this.tag(f, `${f.data.id === this.star ? '★ ' : ''}${f.label} · ${f.breed.name}-fish`, f.data.id === this.star);
  }

  private tag(f: Fish, text: string, gold: boolean): void {
    const g = this.g;
    g.font = `${gold ? 700 : 600} 13px system-ui, sans-serif`;
    const tw = g.measureText(text).width;
    const x = f.x, y = f.y - f.H * f.scale * 0.75 - 18;
    g.fillStyle = gold ? 'rgba(242, 179, 61, 0.95)' : 'rgba(6, 30, 38, 0.78)';
    g.beginPath();
    g.roundRect(x - tw / 2 - 10, y - 13, tw + 20, 26, 13);
    g.fill();
    g.fillStyle = gold ? '#2b1a02' : '#f4fbfb';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, x, y);
    g.textBaseline = 'alphabetic';
  }

  private surface(t: number): void {
    const g = this.g, sy = this.surfaceY;
    const wave = (x: number): number => sy + Math.sin(x * 0.018 + t * 1.4) * 3 + Math.sin(x * 0.047 - t * 1.1) * 1.5;
    // Air above the water, and the lid.
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(this.w, 0);
    for (let x = this.w; x >= 0; x -= 8) g.lineTo(x, wave(x));
    g.closePath();
    const air = g.createLinearGradient(0, 0, 0, sy);
    air.addColorStop(0, '#0b1a20');
    air.addColorStop(1, '#2b5662');
    g.fillStyle = air;
    g.fill();
    // The underside of the surface catches the light.
    const under = g.createLinearGradient(0, sy, 0, sy + 40);
    under.addColorStop(0, 'rgba(220, 255, 255, 0.28)');
    under.addColorStop(1, 'rgba(220, 255, 255, 0)');
    g.fillStyle = under;
    g.fillRect(0, sy - 4, this.w, 44);
    g.strokeStyle = 'rgba(235, 255, 255, 0.7)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, wave(0));
    for (let x = 8; x <= this.w + 8; x += 8) g.lineTo(x, wave(x));
    g.stroke();
  }

  private glass(): void {
    const g = this.g, w = this.w, h = this.h;
    const v = g.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.35, w / 2, h * 0.5, Math.max(w, h) * 0.8);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0, 10, 16, 0.55)');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
    const streak = g.createLinearGradient(w * 0.02, 0, w * 0.2, h);
    streak.addColorStop(0, 'rgba(255,255,255,0)');
    streak.addColorStop(0.45, 'rgba(255,255,255,0.05)');
    streak.addColorStop(0.5, 'rgba(255,255,255,0.0)');
    streak.addColorStop(0.56, 'rgba(255,255,255,0.03)');
    streak.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = streak;
    g.fillRect(0, 0, w, h);
  }
}
