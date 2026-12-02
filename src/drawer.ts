// The drawing pad: draw a fish (or upload a photo of one), pick a breed and a name, and see it come alive.
import { paintBody } from './body';
import { breedById, breeds, randomName } from './breeds';
import { collars, Fish, type FishData } from './dogfish';
import { analyse, crop, type Sprite } from './sprite';

const PAD_W = 640, PAD_H = 360;
const colors = ['#1b1b1b', '#5c2c10', '#9c5020', '#e2883a', '#f2d6a2', '#ffffff', '#7b8590', '#c62a3a', '#f2c230', '#3d9a4a', '#2f6fd6', '#8a3fc2'];

const html = `
<div class="drawer-head">
  <h2>Draw a dog-fish</h2>
  <button type="button" class="icon close" aria-label="Close">✕</button>
</div>
<div class="drawer-body">
  <div class="pad-col">
    <div class="pad-wrap">
      <canvas class="pad-guide" width="${PAD_W}" height="${PAD_H}"></canvas>
      <canvas class="pad" width="${PAD_W}" height="${PAD_H}"></canvas>
    </div>
    <div class="tools">
      <div class="swatches" role="radiogroup" aria-label="Colour"></div>
      <div class="tool-row">
        <div class="seg" role="radiogroup" aria-label="Tool">
          <button type="button" data-tool="brush" class="on">Brush</button>
          <button type="button" data-tool="fill">Fill</button>
          <button type="button" data-tool="eraser">Eraser</button>
        </div>
        <label class="size">Size <input type="range" min="2" max="48" value="10" /></label>
      </div>
      <div class="tool-row">
        <button type="button" class="undo">Undo</button>
        <button type="button" class="clear">Clear</button>
        <label class="upload button">Upload a drawing<input type="file" accept="image/*" hidden /></label>
      </div>
    </div>
    <p class="hint">Draw a fish facing <b>right</b>: head on the right, tail on the left. Fill it in so it isn't see-through.
    The breed adds ears, a nose, paddling paws, a collar and a waggy tail. Leave the pad empty to adopt a ready-made one.</p>
  </div>
  <div class="side-col">
    <h3>Breed</h3>
    <div class="breeds" role="radiogroup" aria-label="Breed"></div>
    <p class="blurb"></p>
    <label class="name-row">Name
      <span><input class="name" maxlength="24" /><button type="button" class="dice">Random</button></span>
    </label>
    <div class="sex-row">
      <span>Is it a</span>
      <div class="seg" role="radiogroup" aria-label="Girl or boy">
        <button type="button" data-sex="f">Girl</button>
        <button type="button" data-sex="m">Boy</button>
        <button type="button" data-sex="" class="on">Not saying</button>
      </div>
    </div>
    <canvas class="preview" width="560" height="300" aria-label="Preview of your dog-fish"></canvas>
    <label class="check"><input type="checkbox" class="eyes" checked /> Add puppy eyes</label>
    <p class="error" hidden></p>
    <button type="button" class="primary add">Release into the tank</button>
  </div>
</div>`;

export interface DrawerResult {
  data: FishData;
  sprite: Sprite;
}

const $ = <T extends Element>(root: ParentNode, sel: string): T => {
  const el = root.querySelector<T>(sel);
  if (el === null) throw new Error(`Missing ${sel}`);
  return el;
};

const floodFill = (g: CanvasRenderingContext2D, sx: number, sy: number, hex: string): void => {
  const { width: w, height: h } = g.canvas;
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const n = parseInt(hex.slice(1), 16);
  const fr = (n >> 16) & 255, fg = (n >> 8) & 255, fb = n & 255;
  const at = (i: number): number => d[i] ?? 0;
  const i0 = (sy * w + sx) * 4;
  const [r0, g0, b0, a0] = [at(i0), at(i0 + 1), at(i0 + 2), at(i0 + 3)];
  if (a0 === 255 && r0 === fr && g0 === fg && b0 === fb) return;
  const same = (i: number): boolean => {
    const a = at(i + 3);
    if (a0 < 40) return a < 110; // filling empty space: stop at anything drawn
    return Math.abs(at(i) - r0) + Math.abs(at(i + 1) - g0) + Math.abs(at(i + 2) - b0) + Math.abs(a - a0) < 120;
  };
  const seen = new Uint8Array(w * h);
  const stack = [sy * w + sx];
  while (stack.length > 0) {
    const p = stack.pop() ?? 0;
    if (seen[p] === 1) continue;
    seen[p] = 1;
    const i = p * 4;
    if (!same(i)) continue;
    d[i] = fr;
    d[i + 1] = fg;
    d[i + 2] = fb;
    d[i + 3] = 255;
    const x = p % w, y = (p - x) / w;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }
  g.putImageData(img, 0, 0);
};

export const createDrawer = (onAdd: (r: DrawerResult) => void): { open: () => void } => {
  const dialog = document.createElement('dialog');
  dialog.className = 'drawer';
  dialog.innerHTML = html;
  document.body.append(dialog);

  const pad = $<HTMLCanvasElement>(dialog, '.pad');
  const pg = pad.getContext('2d', { willReadFrequently: true });
  const guide = $<HTMLCanvasElement>(dialog, '.pad-guide').getContext('2d');
  const preview = $<HTMLCanvasElement>(dialog, '.preview');
  const vg = preview.getContext('2d');
  if (pg === null || guide === null || vg === null) throw new Error('No 2D canvas');
  const nameInput = $<HTMLInputElement>(dialog, '.name');
  const eyes = $<HTMLInputElement>(dialog, '.eyes');
  const error = $<HTMLParagraphElement>(dialog, '.error');
  const blurb = $<HTMLParagraphElement>(dialog, '.blurb');

  let color = colors[2] ?? '#000';
  let tool: 'brush' | 'fill' | 'eraser' = 'brush';
  let size = 10;
  let breed = 'dachshund';
  const undo: ImageData[] = [];
  const snapshot = (): void => {
    undo.push(pg.getImageData(0, 0, PAD_W, PAD_H));
    if (undo.length > 25) undo.shift();
  };

  // The faint fish shape to draw over.
  guide.setLineDash([10, 8]);
  guide.strokeStyle = 'rgba(30, 90, 110, 0.25)';
  guide.lineWidth = 3;
  guide.beginPath();
  guide.ellipse(PAD_W * 0.56, PAD_H * 0.5, PAD_W * 0.32, PAD_H * 0.28, 0, 0, Math.PI * 2);
  guide.moveTo(PAD_W * 0.24, PAD_H * 0.5);
  guide.lineTo(PAD_W * 0.08, PAD_H * 0.24);
  guide.lineTo(PAD_W * 0.08, PAD_H * 0.76);
  guide.closePath();
  guide.stroke();
  guide.setLineDash([]);
  guide.fillStyle = 'rgba(30, 90, 110, 0.35)';
  guide.font = '600 18px system-ui, sans-serif';
  guide.textAlign = 'right';
  guide.fillText('head this way →', PAD_W - 16, 30);
  guide.textAlign = 'left';
  guide.fillText('← tail', 16, 30);

  // Colours.
  const swatches = $<HTMLDivElement>(dialog, '.swatches');
  for (const c of colors) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = c;
    b.setAttribute('aria-label', c);
    b.addEventListener('click', () => {
      color = c;
      for (const s of swatches.children) s.classList.toggle('on', s === b);
      if (tool === 'eraser') setTool('brush');
    });
    if (c === color) b.classList.add('on');
    swatches.append(b);
  }
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.value = '#40a0c0';
  picker.title = 'Any colour';
  picker.addEventListener('input', () => {
    color = picker.value;
    for (const s of swatches.children) s.classList.remove('on');
    if (tool === 'eraser') setTool('brush');
  });
  swatches.append(picker);

  const toolButtons = dialog.querySelectorAll<HTMLButtonElement>('[data-tool]');
  const setTool = (t: typeof tool): void => {
    tool = t;
    for (const b of toolButtons) b.classList.toggle('on', b.dataset.tool === t);
  };
  for (const b of toolButtons) b.addEventListener('click', () => setTool(b.dataset.tool as typeof tool));
  $<HTMLInputElement>(dialog, '.size input').addEventListener('input', (e) => (size = Number((e.target as HTMLInputElement).value)));

  // Breeds.
  const breedBox = $<HTMLDivElement>(dialog, '.breeds');
  const setBreed = (id: string): void => {
    breed = id;
    for (const b of breedBox.children) b.classList.toggle('on', (b as HTMLElement).dataset.breed === id);
    blurb.textContent = breedById(id).blurb;
    refresh();
  };
  for (const b of breeds) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.breed = b.id;
    btn.textContent = b.name;
    btn.addEventListener('click', () => setBreed(b.id));
    breedBox.append(btn);
  }
  $<HTMLButtonElement>(dialog, '.dice').addEventListener('click', () => (nameInput.value = randomName()));

  // Drawing.
  const toPad = (e: PointerEvent): [number, number] => {
    const r = pad.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * PAD_W, ((e.clientY - r.top) / r.height) * PAD_H];
  };
  let drawing = false;
  let lx = 0, ly = 0;
  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const [x, y] = toPad(e);
    snapshot();
    if (tool === 'fill') {
      floodFill(pg, Math.floor(x), Math.floor(y), color);
      refresh();
      return;
    }
    drawing = true;
    pad.setPointerCapture(e.pointerId);
    lx = x;
    ly = y;
    stroke(x, y);
  });
  const stroke = (x: number, y: number): void => {
    pg.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    pg.strokeStyle = color;
    pg.lineWidth = tool === 'eraser' ? size * 2 : size;
    pg.lineCap = 'round';
    pg.lineJoin = 'round';
    pg.beginPath();
    pg.moveTo(lx, ly);
    pg.lineTo(x + 0.01, y);
    pg.stroke();
    pg.globalCompositeOperation = 'source-over';
    lx = x;
    ly = y;
  };
  pad.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    for (const ev of e.getCoalescedEvents?.() ?? [e]) {
      const [x, y] = toPad(ev);
      stroke(x, y);
    }
  });
  const end = (): void => {
    if (!drawing) return;
    drawing = false;
    refresh();
  };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);

  $<HTMLButtonElement>(dialog, '.undo').addEventListener('click', () => {
    const img = undo.pop();
    if (img !== undefined) pg.putImageData(img, 0, 0);
    refresh();
  });
  $<HTMLButtonElement>(dialog, '.clear').addEventListener('click', () => {
    snapshot();
    pg.clearRect(0, 0, PAD_W, PAD_H);
    refresh();
  });

  // A photo of a drawing on paper: fit it on the pad and make the paper see-through.
  $<HTMLInputElement>(dialog, '.upload input').addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file === undefined) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      snapshot();
      pg.clearRect(0, 0, PAD_W, PAD_H);
      const k = Math.min((PAD_W * 0.92) / img.naturalWidth, (PAD_H * 0.92) / img.naturalHeight);
      const w = img.naturalWidth * k, h = img.naturalHeight * k;
      pg.drawImage(img, (PAD_W - w) / 2, (PAD_H - h) / 2, w, h);
      const data = pg.getImageData(0, 0, PAD_W, PAD_H);
      const d = data.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i] ?? 0, g = d[i + 1] ?? 0, b = d[i + 2] ?? 0;
        const lo = Math.min(r, g, b), hi = Math.max(r, g, b);
        if (lo > 200 && hi - lo < 40) d[i + 3] = 0;
        else if (lo > 165 && hi - lo < 40) d[i + 3] = Math.round(((200 - lo) / 35) * (d[i + 3] ?? 0));
      }
      pg.putImageData(data, 0, 0);
      refresh();
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  });

  // The live preview.
  let previewFish: Fish | null = null;
  let previewSprite: Sprite | null = null;
  let drawn: HTMLCanvasElement | null = null;
  const seed = Math.floor(Math.random() * 1e9);
  const refresh = (): void => {
    error.hidden = true;
    drawn = crop(pad, 320, 220, true);
    previewSprite = analyse(drawn ?? paintBody(breedById(breed), seed));
    previewFish = new Fish(
      { id: 'preview', name: '', breed, img: null, z: 1, seed, collar: collars[seed % collars.length] ?? '#c62a3a', eyes: eyes.checked, sex },
      previewSprite,
    );
    previewFish.vx = 40;
  };
  eyes.addEventListener('change', refresh);
  let sex: 'm' | 'f' | undefined;
  const sexButtons = dialog.querySelectorAll<HTMLButtonElement>('[data-sex]');
  const setSex = (v: string): void => {
    sex = v === 'm' || v === 'f' ? v : undefined;
    for (const b of sexButtons) b.classList.toggle('on', b.dataset.sex === v);
    refresh();
  };
  for (const b of sexButtons) b.addEventListener('click', () => setSex(b.dataset.sex ?? ''));
  let raf = 0;
  let last = 0;
  const animate = (now: number): void => {
    const dt = Math.min(0.05, last === 0 ? 0.016 : (now - last) / 1000);
    last = now;
    vg.setTransform(1, 0, 0, 1, 0, 0);
    const grad = vg.createLinearGradient(0, 0, 0, preview.height);
    grad.addColorStop(0, '#2f8ea3');
    grad.addColorStop(1, '#0d3d4f');
    vg.fillStyle = grad;
    vg.fillRect(0, 0, preview.width, preview.height);
    const f = previewFish;
    if (f !== null) {
      f.scale = Math.min((preview.width * 0.62) / f.W, (preview.height * 0.6) / f.H);
      f.x = preview.width * 0.5;
      f.y = preview.height * 0.5 + Math.sin(now / 700) * 6;
      f.advance(dt);
      f.draw(vg);
    }
    raf = requestAnimationFrame(animate);
  };

  $<HTMLButtonElement>(dialog, '.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => cancelAnimationFrame(raf));
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });

  $<HTMLButtonElement>(dialog, '.add').addEventListener('click', () => {
    if (previewSprite === null) refresh();
    const sprite = previewSprite;
    if (sprite === null) return;
    const id = `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
    const data: FishData = {
      id,
      name: nameInput.value.trim() || randomName(),
      breed,
      img: drawn === null ? null : drawn.toDataURL('image/png'),
      z: 0.15 + Math.random() * 0.85,
      seed,
      collar: collars[Math.floor(Math.random() * collars.length)] ?? '#c62a3a',
      eyes: eyes.checked,
      ...(sex === undefined ? {} : { sex }),
    };
    onAdd({ data, sprite });
    dialog.close();
  });

  return {
    open: () => {
      pg.clearRect(0, 0, PAD_W, PAD_H);
      undo.length = 0;
      nameInput.value = randomName();
      sex = undefined;
      for (const b of sexButtons) b.classList.toggle('on', b.dataset.sex === '');
      setBreed(breeds[Math.floor(Math.random() * breeds.length)]?.id ?? 'dachshund');
      dialog.showModal();
      last = 0;
      raf = requestAnimationFrame(animate);
    },
  };
};
