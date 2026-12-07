import './style.css';
import { paintBody } from './body';
import { breedById, breeds, names } from './breeds';
import { collars, DEFLATE_TIME, Fish, type FishData } from './dogfish';
import { createDrawer } from './drawer';
import { analyse, loadSprite, type Sprite } from './sprite';
import { loadFish, MAX_FISH, saveFish } from './store';
import { ChaseMusic } from './chase-music';
import { Tank } from './tank';

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

app.innerHTML = `
  <canvas class="tank" aria-label="An aquarium full of dog-fish. Click the water to drop a treat, click a fish to make it bark."></canvas>
  <header class="title">
    <h1>Living fishtank</h1>
    <p>Meet <b>Lola</b> the dachshund and her friends. Click the water to drop a treat, click a fish to hear it bark.</p>
  </header>
  <aside class="board" aria-label="Weight leaderboard">
    <button type="button" class="board-toggle" aria-expanded="true">Weigh-in</button>
    <ol class="board-list"></ol>
    <p class="board-note">Each bone eaten: +5% bigger. Over 5 kg (Lola: 12 kg): pfffft.</p>
  </aside>
  <div class="bar">
    <button type="button" class="primary draw">Draw a dog-fish</button>
    <span class="count"></span>
    <button type="button" class="ghost music" aria-pressed="true"></button>
    <button type="button" class="ghost reset">Reset tank</button>
  </div>
  <div class="card" hidden>
    <div><b class="card-name"></b><span class="card-breed"></span></div>
    <button type="button" class="ghost release">Rehome</button>
  </div>`;

const tank = new Tank(app.querySelector<HTMLCanvasElement>('.tank') as HTMLCanvasElement);
const LOLA = 'starter-dachshund';
tank.star = LOLA;
if (location.search.includes('debug')) (window as unknown as { tank: Tank }).tank = tank;
const countEl = app.querySelector<HTMLElement>('.count') as HTMLElement;
const card = app.querySelector<HTMLElement>('.card') as HTMLElement;

// The chase tune plays while there is a treat in the water.
const music = new ChaseMusic();
const musicBtn = app.querySelector<HTMLButtonElement>('.music') as HTMLButtonElement;
const showMusic = (): void => {
  musicBtn.textContent = music.muted ? '♪ Music off' : '♪ Music on';
  musicBtn.setAttribute('aria-pressed', String(!music.muted));
};
showMusic();
musicBtn.addEventListener('click', () => {
  music.setMuted(!music.muted);
  showMusic();
});
addEventListener('pointerdown', () => music.unlock(), { capture: true });
setInterval(() => music.setPlaying(tank.anyChasing), 100);
if (location.search.includes('debug')) (window as unknown as { music: ChaseMusic }).music = music;

const spriteFor = async (d: FishData): Promise<Sprite> =>
  d.img !== null ? loadSprite(d.img) : analyse(paintBody(breedById(d.breed), d.seed));

const persist = (): void => {
  if (!saveFish(tank.fish.map((f) => f.data))) {
    countEl.title = 'This browser could not save the tank, so it will be fresh next time.';
  }
};

const board = app.querySelector<HTMLElement>('.board') as HTMLElement;
const boardList = app.querySelector<HTMLOListElement>('.board-list') as HTMLOListElement;
const boardToggle = app.querySelector<HTMLButtonElement>('.board-toggle') as HTMLButtonElement;
const setBoardOpen = (open: boolean): void => {
  board.classList.toggle('closed', !open);
  boardToggle.setAttribute('aria-expanded', String(open));
};
setBoardOpen(innerWidth > 640);
boardToggle.addEventListener('click', () => setBoardOpen(board.classList.contains('closed')));

const weight = (g: number): string => (g >= 1000 ? `${(g / 1000).toFixed(g >= 10000 ? 1 : 2)} kg` : `${Math.round(g)} g`);

// The heaviest fish first. Ties go to whoever ate more bones.
const renderBoard = (): void => {
  const ranked = [...tank.fish].sort((a, b) => b.grams - a.grams || (b.data.bones ?? 0) - (a.data.bones ?? 0));
  boardList.replaceChildren(
    ...ranked.map((f) => {
      const li = document.createElement('li');
      if (f.data.id === LOLA) li.className = 'star';
      const name = document.createElement('span');
      name.className = 'who';
      name.textContent = `${f.data.id === LOLA ? '★ ' : ''}${f.label}`;
      const breed = document.createElement('small');
      breed.textContent = `${f.breed.name} · ${f.data.bones ?? 0} bone${f.data.bones === 1 ? '' : 's'}`;
      name.append(breed);
      const w = document.createElement('span');
      w.className = 'kg';
      w.textContent = weight(f.grams);
      li.append(name, w);
      return li;
    }),
  );
};

const updateCount = (): void => {
  const n = tank.fish.length;
  countEl.textContent = n === 0 ? 'The tank is empty' : `${n} dog-fish swimming`;
  renderBoard();
};

tank.onEat = () => {
  persist();
  renderBoard();
};

// Past 5 kg a fish deflates back to its starting weight. The weigh-in follows it down.
let boardTimer = 0;
tank.onDeflate = (_f, done) => {
  if (!done) {
    music.deflate(DEFLATE_TIME);
    clearInterval(boardTimer);
    boardTimer = window.setInterval(renderBoard, 200);
    return;
  }
  if (!tank.fish.some((f) => f.deflate > 0)) clearInterval(boardTimer);
  persist();
  renderBoard();
};

// Lola the dachshund is the star of the tank: she swims at the front, closest to the glass, always in her name tag.

// The named residents: always in the tank, always wearing their name tags, never rehomed.
const residents: FishData[] = [
  { id: LOLA, name: 'Lola', breed: 'dachshund', sex: 'f', z: 1, seed: 1000, collar: '#c62a3a' },
  { id: 'resident-kiba', name: 'Kiba', breed: 'akita', sex: 'm', z: 0.85, seed: 2101, collar: '#2f6fd6' },
  { id: 'resident-koda', name: 'Koda', breed: 'akita', sex: 'f', z: 0.62, seed: 2202, collar: '#8a3fc2' },
  { id: 'resident-bajgiel', name: 'Bajgiel', breed: 'beagle', z: 0.74, seed: 2303, collar: '#e8a21c' },
  { id: 'resident-bobi', name: 'Bobi', breed: 'jackrussell', z: 0.93, seed: 2404, collar: '#2e9a52' },
  { id: 'resident-tobi', name: 'Tobi', breed: 'cocker', z: 0.5, seed: 2505, collar: '#1f9fa8' },
  { id: 'resident-carbon', name: 'Carbon', breed: 'labjack', z: 0.7, seed: 2606, collar: '#e8a21c' },
  { id: 'resident-kokos', name: 'Kokos', breed: 'westie', sex: 'm', z: 0.8, seed: 2707, collar: '#2a2a2e' },
].map((d) => ({ img: null, eyes: true, size: 1, ...d }) as FishData);
const residentIds = new Set(residents.map((d) => d.id));
tank.residents = residentIds;

// The residents, plus one ready-made fish of each breed that has no resident yet.
const starters = (): FishData[] => [
  ...residents,
  ...breeds
    .filter((b) => !residents.some((r) => r.breed === b.id))
    .map((b, i) => ({
      id: `starter-${b.id}`,
      name: names[(i * 7) % names.length] ?? 'Biscuit',
      breed: b.id,
      img: null,
      z: ((i + 0.5) / breeds.length) * 0.9,
      seed: 1000 + (i + 1) * 77,
      collar: collars[i % collars.length] ?? '#c62a3a',
      eyes: true,
    })),
];

const populate = async (list: FishData[]): Promise<void> => {
  for (const d of list) {
    try {
      tank.add(new Fish(d, await spriteFor(d)));
    } catch {
      // A drawing that no longer loads is simply left out.
    }
  }
  updateCount();
};

let cardTimer = 0;
let selected: Fish | null = null;
tank.onFishClick = (f) => {
  selected = f;
  (card.querySelector('.card-name') as HTMLElement).textContent = f.label;
  (card.querySelector('.card-breed') as HTMLElement).textContent = ` the ${f.breed.name}-fish`;
  (card.querySelector('.release') as HTMLElement).hidden = residentIds.has(f.data.id);
  card.hidden = false;
  clearTimeout(cardTimer);
  cardTimer = window.setTimeout(() => (card.hidden = true), 4500);
};
card.querySelector('.release')?.addEventListener('click', () => {
  if (selected !== null) {
    tank.remove(selected);
    selected = null;
    persist();
    updateCount();
  }
  card.hidden = true;
});

const drawer = createDrawer(({ data, sprite }) => {
  if (tank.fish.length >= MAX_FISH) {
    const oldest = tank.fish.find((f) => f.data.id.startsWith('starter-')) ?? tank.fish.find((f) => !residentIds.has(f.data.id));
    if (oldest !== undefined) tank.remove(oldest);
  }
  tank.add(new Fish(data, sprite), true);
  persist();
  updateCount();
});

app.querySelector('.draw')?.addEventListener('click', () => drawer.open());
app.querySelector('.reset')?.addEventListener('click', () => {
  if (!confirm('Send every dog-fish home and start again with the original crew?')) return;
  for (const f of [...tank.fish]) tank.remove(f);
  const list = starters();
  saveFish(list);
  void populate(list);
});

// The residents are always in the tank, also in tanks saved before they joined. Their saved bones are kept.
const saved = loadFish();
const list =
  saved === null
    ? starters()
    : [
        ...residents.map((r) => {
          const old = saved.find((d) => d.id === r.id);
          return old === undefined ? r : { ...r, bones: old.bones };
        }),
        ...saved.filter((d) => !residentIds.has(d.id)),
      ];
saveFish(list);
void populate(list);
tank.start();
