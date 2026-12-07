// The dog breeds a fish can have. Each one decides the ears, tail, paws and, for the ready-made fish, the coat.
export type EarKind = 'floppy' | 'pointy' | 'corgi' | 'folded' | 'pom';
export type TailKind = 'whip' | 'curl' | 'stub' | 'plume' | 'pom';

export interface Coat {
  base: string;
  belly: string;
  fin: string;
  back?: string; // a saddle over the back
  mask?: string; // the face
  spots?: string;
  curly?: boolean;
}

export interface Breed {
  id: string;
  name: string;
  blurb: string;
  stretch: number; // how much longer than an ordinary fish
  ear: EarKind;
  earSize: number;
  earColor: string;
  earInner: string;
  tail: TailKind;
  tailColor: string;
  tailTip?: string;
  grams: number; // typical weight before any treats; the fish's size follows from it
  leg: number; // leg length, as a share of the body height
  legColor: string;
  pawColor: string;
  eye: string;
  tongue: boolean; // pants all the time
  coat: Coat;
}

export const breeds: Breed[] = [
  {
    id: 'dachshund',
    name: 'Dachshund',
    blurb: 'Extra long. Ears like wet socks.',
    stretch: 1.5,
    ear: 'floppy',
    earSize: 1.15,
    earColor: '#5c2c10',
    earInner: '#7a3d1a',
    tail: 'whip',
    tailColor: '#7a3f18',
    grams: 120,
    leg: 0.17,
    legColor: '#6b3412',
    pawColor: '#8a4a20',
    eye: '#2a1408',
    tongue: false,
    coat: { base: '#9c5020', belly: '#c47c40', back: '#6a3210', fin: 'rgba(120, 60, 24, 0.75)' },
  },
  {
    id: 'corgi',
    name: 'Corgi',
    blurb: 'Huge ears, tiny legs, fluffy loaf.',
    stretch: 1.1,
    ear: 'corgi',
    earSize: 1.2,
    earColor: '#d47e2c',
    earInner: '#f6c9a8',
    tail: 'stub',
    tailColor: '#f6eee2',
    grams: 150,
    leg: 0.14,
    legColor: '#f5ede2',
    pawColor: '#ffffff',
    eye: '#1d1008',
    tongue: true,
    coat: { base: '#e2883a', belly: '#fbf4ea', mask: '#fbf4ea', fin: 'rgba(240, 190, 130, 0.7)' },
  },
  {
    id: 'akita',
    name: 'Akita',
    blurb: 'Dignified. Tail curled like a cinnamon roll.',
    stretch: 1.1,
    ear: 'pointy',
    earSize: 0.9,
    earColor: '#c58244',
    earInner: '#f2d4b4',
    tail: 'curl',
    tailColor: '#d8995c',
    tailTip: '#f6ead9',
    grams: 300,
    leg: 0.26,
    legColor: '#f2e6d6',
    pawColor: '#fbf4ea',
    eye: '#1a0e06',
    tongue: false,
    coat: { base: '#cf8a4c', belly: '#f6ecdf', mask: '#f6ecdf', fin: 'rgba(230, 180, 130, 0.7)' },
  },
  {
    id: 'beagle',
    name: 'Beagle',
    blurb: 'Follows its nose, even underwater.',
    stretch: 1.15,
    ear: 'floppy',
    earSize: 0.9,
    earColor: '#8f5826',
    earInner: '#a8692e',
    tail: 'whip',
    tailColor: '#2a2220',
    tailTip: '#ffffff',
    grams: 170,
    leg: 0.22,
    legColor: '#fbf6ee',
    pawColor: '#ffffff',
    eye: '#2a1608',
    tongue: false,
    coat: { base: '#bb7430', belly: '#fbf6ee', back: '#2a2220', mask: '#fbf6ee', fin: 'rgba(190, 130, 70, 0.7)' },
  },
  {
    id: 'dalmatian',
    name: 'Dalmatian',
    blurb: 'One of 101. Spots go all the way to the fins.',
    stretch: 1.15,
    ear: 'folded',
    earSize: 1,
    earColor: '#f4f2ec',
    earInner: '#2a2522',
    tail: 'whip',
    tailColor: '#f4f2ec',
    grams: 240,
    leg: 0.26,
    legColor: '#f6f5f0',
    pawColor: '#ffffff',
    eye: '#2a1a10',
    tongue: false,
    coat: { base: '#f6f5f0', belly: '#ffffff', spots: '#1d1d1d', fin: 'rgba(235, 235, 230, 0.7)' },
  },
  {
    id: 'husky',
    name: 'Husky',
    blurb: 'Ice-blue eyes. Very loud. Woo-woo.',
    stretch: 1.15,
    ear: 'pointy',
    earSize: 1.05,
    earColor: '#6a737d',
    earInner: '#f1dfe0',
    tail: 'plume',
    tailColor: '#7a838c',
    tailTip: '#f4f6f8',
    grams: 260,
    leg: 0.26,
    legColor: '#eef1f4',
    pawColor: '#ffffff',
    eye: '#5fc0f5',
    tongue: true,
    coat: { base: '#7b8590', belly: '#f4f6f8', back: '#4c535b', mask: '#f4f6f8', fin: 'rgba(170, 180, 190, 0.7)' },
  },
  {
    id: 'pug',
    name: 'Pug',
    blurb: 'Round. Snorts bubbles.',
    stretch: 0.85,
    ear: 'folded',
    earSize: 0.7,
    earColor: '#2b2522',
    earInner: '#2b2522',
    tail: 'curl',
    tailColor: '#d8b98a',
    grams: 90,
    leg: 0.14,
    legColor: '#d8bb8c',
    pawColor: '#c9a87a',
    eye: '#140c08',
    tongue: true,
    coat: { base: '#d9bd8f', belly: '#ecd9b5', mask: '#2b2522', fin: 'rgba(210, 180, 130, 0.7)' },
  },
  {
    id: 'poodle',
    name: 'Poodle',
    blurb: 'Fresh from the groomer. Pom-poms included.',
    stretch: 1,
    ear: 'pom',
    earSize: 1,
    earColor: '#e7b685',
    earInner: '#f3cfa6',
    tail: 'pom',
    tailColor: '#e7b685',
    grams: 160,
    leg: 0.3,
    legColor: '#ecc89c',
    pawColor: '#f3d6b2',
    eye: '#1a0e08',
    tongue: false,
    coat: { base: '#efcfa4', belly: '#f8e6cc', curly: true, fin: 'rgba(240, 205, 160, 0.75)' },
  },
  {
    id: 'jackrussell',
    name: 'Jack Russell',
    blurb: 'Black and white. Fits in a pocket, acts like a shark.',
    stretch: 1,
    ear: 'folded',
    earSize: 0.85,
    earColor: '#1f1c1b',
    earInner: '#1f1c1b',
    tail: 'whip',
    tailColor: '#f4f2ec',
    tailTip: '#1f1c1b',
    grams: 110,
    leg: 0.2,
    legColor: '#f6f4ef',
    pawColor: '#ffffff',
    eye: '#1a100a',
    tongue: true,
    coat: { base: '#f6f4ef', belly: '#ffffff', back: '#1f1c1b', mask: '#1f1c1b', fin: 'rgba(230, 228, 222, 0.7)' },
  },
  {
    id: 'cocker',
    name: 'Cocker Spaniel',
    blurb: 'Red, silky, and the ears are basically wigs.',
    stretch: 1.05,
    ear: 'floppy',
    earSize: 1.3,
    earColor: '#a3401a',
    earInner: '#b8521f',
    tail: 'stub',
    tailColor: '#b8521f',
    grams: 180,
    leg: 0.24,
    legColor: '#a8461c',
    pawColor: '#c25a24',
    eye: '#1d0e06',
    tongue: false,
    coat: { base: '#bf5420', belly: '#d77436', back: '#9c3c16', curly: true, fin: 'rgba(190, 90, 40, 0.72)' },
  },
  {
    id: 'labjack',
    name: 'Lab × Jack Russell',
    blurb: 'A black mix: Labrador manners, Jack Russell batteries.',
    stretch: 1.1,
    ear: 'folded',
    earSize: 1.05,
    earColor: '#1b1918',
    earInner: '#1b1918',
    tail: 'whip',
    tailColor: '#1f1d1c',
    grams: 230,
    leg: 0.24,
    legColor: '#211f1e',
    pawColor: '#2c2928',
    eye: '#7a4a22',
    tongue: true,
    coat: { base: '#242120', belly: '#2f2b29', back: '#171514', fin: 'rgba(40, 38, 37, 0.8)' },
  },
  {
    id: 'westie',
    name: 'West Highland Terrier',
    blurb: 'Small, white and scruffy. Convinced it is the biggest fish in the tank.',
    stretch: 1,
    ear: 'pointy',
    earSize: 0.95,
    earColor: '#f1ebdd',
    earInner: '#e9b9ae',
    tail: 'whip',
    tailColor: '#f3eee2',
    grams: 130,
    leg: 0.18,
    legColor: '#efe8d9',
    pawColor: '#e3d3b8',
    eye: '#1c120b',
    tongue: false,
    coat: { base: '#f4efe4', belly: '#fffdf8', curly: true, fin: 'rgba(240, 234, 220, 0.75)' },
  },
];

export const breedById = (id: string): Breed => breeds.find((b) => b.id === id) ?? breeds[0]!;

export const names = [
  'Biscuit', 'Sir Wagsalot', 'Bubbles McBark', 'Captain Kibble', 'Noodle', 'Fishbone', 'Pickles', 'Barkuda',
  'Goldie Hound', 'Mochi', 'Sushi', 'Waffles', 'Gill Murray', 'Muttfin', 'Snoop Dogfish', 'Paddles',
  'Baron von Splash', 'Scampi', 'Corgfish', 'Admiral Woof', 'Salmon Chase', 'Kelpie', 'Squeaky', 'Puddle',
  'Hot Dogfish', 'Furbelly', 'Tuna Turner', 'Chewbarka', 'Finnegan', 'Sir Paddington',
];

export const randomName = (): string => names[Math.floor(Math.random() * names.length)] ?? 'Biscuit';
