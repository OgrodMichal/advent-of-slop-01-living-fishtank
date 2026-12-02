// A fish body as a picture, facing right, plus its outline: where its top and bottom edges are along its length,
// so ears, paws and the tail can be stuck on to any drawing.
const N = 48;

export interface Sprite {
  canvas: HTMLCanvasElement;
  top: Float32Array; // per column, the top edge as a share of the height, from -0.5 to 0.5
  bot: Float32Array;
  noseV: number; // where the nose goes, at the very front
}

export const canvas2d = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g === null) throw new Error('No 2D canvas');
  return [c, g];
};

const bbox = (c: HTMLCanvasElement): { x: number; y: number; w: number; h: number } | null => {
  const g = c.getContext('2d', { willReadFrequently: true });
  if (g === null) return null;
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if ((d[(y * c.width + x) * 4 + 3] ?? 0) > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
};

// Cuts the drawing out of its empty surroundings and fits it into maxW by maxH. Null when nothing is drawn.
export const crop = (src: HTMLCanvasElement, maxW = 320, maxH = 220, shade = false): HTMLCanvasElement | null => {
  const b = bbox(src);
  if (b === null || b.w < 6 || b.h < 4) return null;
  const k = Math.min(1, maxW / b.w, maxH / b.h);
  const [c, g] = canvas2d(b.w * k, b.h * k);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, b.x, b.y, b.w, b.h, 0, 0, c.width, c.height);
  if (shade) {
    // Light from above, as in water, so a flat drawing looks round.
    g.globalCompositeOperation = 'source-atop';
    const grad = g.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, 'rgba(255,255,255,0.22)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0)');
    grad.addColorStop(0.7, 'rgba(0,0,0,0.05)');
    grad.addColorStop(1, 'rgba(0,0,0,0.3)');
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
  }
  return c;
};

export const analyse = (canvas: HTMLCanvasElement): Sprite => {
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (g === null) throw new Error('No 2D canvas');
  const { width: w, height: h } = canvas;
  const d = g.getImageData(0, 0, w, h).data;
  const top = new Float32Array(N).fill(NaN);
  const bot = new Float32Array(N).fill(NaN);
  const columnExtent = (x: number): [number, number] | null => {
    let a = -1, b = -1;
    for (let y = 0; y < h; y++) {
      if ((d[(y * w + x) * 4 + 3] ?? 0) > 40) {
        if (a < 0) a = y;
        b = y;
      }
    }
    return a < 0 ? null : [a, b];
  };
  for (let i = 0; i < N; i++) {
    const e = columnExtent(Math.round((i / (N - 1)) * (w - 1)));
    if (e !== null) {
      top[i] = e[0] / h - 0.5;
      bot[i] = (e[1] + 1) / h - 0.5;
    }
  }
  // Fill the gaps in a drawing with holes from the nearest column that has something.
  for (const arr of [top, bot]) {
    for (let i = 0; i < N; i++) {
      if (!Number.isNaN(arr[i] ?? NaN)) continue;
      let best = 0, dist = Infinity;
      for (let j = 0; j < N; j++) {
        const v = arr[j] ?? NaN;
        if (!Number.isNaN(v) && Math.abs(j - i) < dist) {
          dist = Math.abs(j - i);
          best = v;
        }
      }
      arr[i] = best;
    }
  }
  // The nose: the middle of the frontmost few pixels of the drawing.
  let noseV = 0;
  for (let x = w - 1; x >= 0; x--) {
    const e = columnExtent(x);
    if (e !== null) {
      const back = Math.max(0, x - Math.round(w * 0.02));
      const e2 = columnExtent(back) ?? e;
      noseV = ((e[0] + e[1]) / 2 * 0.5 + (e2[0] + e2[1]) / 2 * 0.5) / h - 0.5;
      break;
    }
  }
  return { canvas, top, bot, noseV };
};

export const loadSprite = (dataUrl: string): Promise<Sprite> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const [c, g] = canvas2d(img.naturalWidth, img.naturalHeight);
      g.drawImage(img, 0, 0);
      resolve(analyse(c));
    };
    img.onerror = () => reject(new Error('Could not load a fish drawing'));
    img.src = dataUrl;
  });

export const sample = (arr: Float32Array, u: number): number => {
  const f = Math.min(1, Math.max(0, u)) * (N - 1);
  const i = Math.floor(f);
  const a = arr[i] ?? 0;
  const b = arr[Math.min(N - 1, i + 1)] ?? a;
  return a + (b - a) * (f - i);
};
