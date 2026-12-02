// An original, silly chase tune in the style of a ragtime sax romp: honking runs over an oom-pah bass.
// It plays while the fish chase a treat. Synthesized with Web Audio, so there are no sound files.

const BPM = 152;
const STEP = 60 / BPM / 4; // a sixteenth note, in seconds

// The melody, one token per sixteenth: a note, or "." to hold the note before it.
const melody = [
  'C5 . E5 G5   A5 G5 E5 .    C5 D5 E5 F5   G5 . . .',
  'A5 . G5 F5   E5 . D5 .     C5 E5 D5 C5   B4 . G4 .',
  'F5 . A5 C6   D6 C6 A5 .    F5 G5 A5 B5   C6 . . .',
  'B5 A5 G5 F5  E5 D5 C5 B4   C5 . G4 .     C5 . . .',
  'E5 F5 F#5 G5 . E5 C5 .     E5 F5 F#5 G5  . E5 C5 .',
  'D5 D#5 E5 F5 . D5 B4 .     D5 D#5 E5 F5  . D5 B4 .',
  'C6 B5 A5 G5  F5 E5 D5 C5   A5 . F5 .     C6 . A5 .',
  'G5 F#5 G5 A5 B5 . D6 .     C6 . G5 .     C6 . . .',
].join(' ').split(/\s+/).filter((t) => t !== '');

// One chord per bar: root, and the notes for the off-beat piano stabs.
const chords: [string, string[]][] = [
  ['C2', ['E4', 'G4', 'C5']],
  ['G1', ['D4', 'G4', 'B4']],
  ['F1', ['F4', 'A4', 'C5']],
  ['G1', ['D4', 'F4', 'B4']],
  ['C2', ['E4', 'G4', 'C5']],
  ['G1', ['D4', 'F4', 'B4']],
  ['F1', ['F4', 'A4', 'C5']],
  ['G1', ['D4', 'G4', 'B4']],
];

const NOTE: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const freq = (name: string): number => {
  const m = /^([A-G]#?)(\d)$/.exec(name);
  if (m === null) return 440;
  const midi = (Number(m[2]) + 1) * 12 + (NOTE[m[1] ?? 'A'] ?? 9);
  return 440 * Math.pow(2, (midi - 69) / 12);
};

const PREF = 'dogfish-music';
const VOLUME = 0.14; // background level: the tune should sit under the scene, not over it

export class ChaseMusic {
  muted: boolean;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null; // sound effects, heard even when no tune is playing
  private noise: AudioBuffer | null = null;
  private playing = false;
  private step = 0;
  private nextTime = 0;
  private timer = 0;
  private stopTimer = 0;

  constructor() {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(PREF);
    } catch {
      saved = null;
    }
    this.muted = saved === 'off';
  }

  // Browsers only allow sound after the person has clicked or tapped, so this runs on every pointerdown.
  unlock(): void {
    if (this.ctx === null) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx === undefined) return;
      this.ctx = new Ctx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.connect(this.ctx.destination);
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(comp);
      this.sfx = this.ctx.createGain();
      this.sfx.gain.value = VOLUME * 1.6;
      this.sfx.connect(comp);
      const len = Math.floor(this.ctx.sampleRate * 0.2);
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    try {
      localStorage.setItem(PREF, m ? 'off' : 'on');
    } catch {
      // Not remembered, that's all.
    }
    if (m) this.setPlaying(false);
  }

  setPlaying(on: boolean): void {
    const want = on && !this.muted;
    const ctx = this.ctx, master = this.master;
    if (ctx === null || master === null || want === this.playing) return;
    this.playing = want;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    if (want) {
      clearTimeout(this.stopTimer);
      master.gain.linearRampToValueAtTime(VOLUME, now + 0.12);
      if (this.timer === 0) {
        this.step = 0;
        this.nextTime = now + 0.05;
        this.timer = window.setInterval(() => this.schedule(), 25);
      }
    } else {
      master.gain.linearRampToValueAtTime(0, now + 0.7);
      this.stopTimer = window.setTimeout(() => {
        clearInterval(this.timer);
        this.timer = 0;
      }, 800);
    }
  }

  // A balloon letting its air out: a squealing whistle sliding down, over a hiss of rushing air.
  deflate(seconds: number): void {
    const ctx = this.ctx, out = this.sfx;
    if (ctx === null || out === null || this.muted || this.noise === null) return;
    const t = ctx.currentTime, end = t + seconds;
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(900, t);
    for (let i = 1; i <= 12; i++) {
      // Wobbly, like the neck of a balloon flapping.
      const at = t + (seconds * i) / 12;
      o.frequency.linearRampToValueAtTime((900 - 700 * (i / 12)) * (1 + (i % 2 === 0 ? 0.12 : -0.12)), at);
    }
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3;
    bp.frequency.value = 1400;
    og.gain.setValueAtTime(0, t);
    og.gain.linearRampToValueAtTime(0.12, t + 0.05);
    og.gain.setValueAtTime(0.12, end - 0.4);
    og.gain.linearRampToValueAtTime(0, end);
    o.connect(bp).connect(og).connect(out);
    o.start(t);
    o.stop(end + 0.05);
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    const hf = ctx.createBiquadFilter();
    hf.type = 'bandpass';
    hf.Q.value = 0.8;
    hf.frequency.setValueAtTime(3000, t);
    hf.frequency.exponentialRampToValueAtTime(600, end);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0, t);
    hg.gain.linearRampToValueAtTime(0.35, t + 0.04);
    hg.gain.exponentialRampToValueAtTime(0.01, end);
    hiss.connect(hf).connect(hg).connect(out);
    hiss.start(t);
    hiss.stop(end + 0.05);
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime);
      this.step = (this.step + 1) % melody.length;
      this.nextTime += STEP;
    }
  }

  private playStep(i: number, t: number): void {
    const tok = melody[i] ?? '.';
    if (tok !== '.') {
      let len = 1;
      while (melody[(i + len) % melody.length] === '.' && len < 4) len++;
      this.sax(freq(tok), t, len * STEP);
    }
    const bar = Math.floor(i / 16), beat = i % 16;
    const [root, stab] = chords[bar % chords.length] ?? ['C2', []];
    if (beat % 4 === 0) {
      // Oom: the root on beats 1 and 3, pah: the fifth on 2 and 4.
      const f = freq(root) * (beat % 8 === 0 ? 1 : 1.5);
      this.bass(f, t);
      if (beat % 8 === 0) this.kick(t);
      else this.snare(t);
    }
    if (beat % 4 === 2) for (const n of stab) this.stab(freq(n), t);
  }

  private out(): GainNode {
    if (this.master === null) throw new Error('No audio');
    return this.master;
  }

  // A honky sax: two buzzy oscillators, a scoop up into the note, vibrato, and a filter that opens on the attack.
  private sax(f: number, t: number, dur: number): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 5;
    filter.frequency.setValueAtTime(1400, t);
    filter.frequency.linearRampToValueAtTime(3400, t + 0.03);
    filter.frequency.exponentialRampToValueAtTime(1800, t + dur);
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 6.5;
    depth.gain.value = f * 0.012;
    lfo.connect(depth);
    for (const [type, detune, level] of [['sawtooth', 0, 0.6], ['square', 8, 0.25]] as const) {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = type;
      o.detune.value = detune;
      o.frequency.setValueAtTime(f * 0.94, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.045);
      depth.connect(o.frequency);
      og.gain.value = level;
      o.connect(og).connect(filter);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.015);
    g.gain.linearRampToValueAtTime(0.14, t + 0.08);
    g.gain.setValueAtTime(0.14, t + dur * 0.85);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.03);
    filter.connect(g).connect(this.out());
  }

  private bass(f: number, t: number): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = f * 2;
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.out());
    o.start(t);
    o.stop(t + 0.25);
  }

  private stab(f: number, t: number): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2200;
    o.type = 'square';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.045, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(filter).connect(g).connect(this.out());
    o.start(t);
    o.stop(t + 0.1);
  }

  private kick(t: number): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.1);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g).connect(this.out());
    o.start(t);
    o.stop(t + 0.15);
  }

  private snare(t: number): void {
    const ctx = this.ctx;
    if (ctx === null || this.noise === null) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    src.connect(filter).connect(g).connect(this.out());
    src.start(t);
    src.stop(t + 0.12);
  }
}
