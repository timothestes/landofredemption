/**
 * The sound of the magi game, all of it made here in Web Audio with no files:
 * a carol plucked softly on the road, a different one for each level, "What Child
 * Is This" (to Greensleeves, from the 1500s) at the house, and a short sound for
 * each thing that happens. All the tunes are old enough to be free for anyone to use.
 */
import { RIDES, flown, tipped, type Game } from './game';
import { SPITS, type Home } from './home';

export type Sound = 'jump' | 'boost' | 'boostTwice' | 'toss' | 'throw' | 'lob' | 'crash' | 'splat' | 'knock' | 'bonk' | 'spear' | 'hit' | 'lost' | 'friend' | 'catch' | 'pick' | 'card' | 'gift' | 'notice' | 'camel' | 'spit' | 'win';
/** The road, quicker where Herod rides, the house, and the way home by night. */
export type Mood = 'road' | 'herod' | 'house' | 'night';

/* ---- The carols ---- */

/** Notes as semitones over E4, with their length in beats. */
const [B3, CS4, D, DS, E, FS, G, A, B, C, CS, D5, E5] = [-5, -3, -2, -1, 0, 2, 3, 5, 7, 8, 9, 10, 12];
type Line = [note: number, beats: number][];
/** Notes of one beat each. */
const each = (...notes: number[]): Line => notes.map((note) => [note, 1]);
const KINGS: Line = [[B, 2], [A, 1], [G, 2], [E, 1], [FS, 1], [G, 1], [FS, 1], [E, 3]];
const STAR: Line = [[G, 2], [G, 1], [G, 2], [D, 1], [G, 2], [E, 1], [G, 3]];
const THREE_KINGS: Line = [
  ...KINGS,
  ...KINGS,
  [G, 2], [G, 1], [A, 2], [A, 1], [B, 2], [B, 1], [D5, 1], [C, 1], [B, 1],
  [A, 1], [B, 1], [A, 1], [G, 2], [FS, 1], [E, 6],
  [FS, 3], [A, 3],
  ...STAR,
  ...STAR,
  [G, 2], [G, 1], [A, 2], [B, 1], [C, 2], [B, 1], [A, 2], [B, 1],
  ...STAR,
];
/** The chord of each bar: its bass, then the two over it, in semitones over E4. */
const EM = [-12, -5, 0];
const B7 = [-17, -10, -7];
const GM = [-9, -2, 3];
const DM = [-14, -7, -2];
const CM = [-16, -9, -4];
const AM = [-19, -7, -4];
const A7 = [-19, -12, -3];
const THREE_KINGS_CHORDS = [
  EM, EM, B7, EM, EM, EM, B7, EM,
  GM, DM, GM, GM, AM, B7, EM, EM,
  DM, DM,
  GM, GM, CM, GM, GM, GM, CM, GM,
  GM, DM, AM, DM,
  GM, GM, CM, GM,
];

const WHAT_CHILD: Line = [[G, 2], [A, 1], [B, 1.5], [CS, 0.5], [B, 1], [A, 2], [FS, 1], [D, 1.5], [E, 0.5], [FS, 1]];
const LAID_TO_REST: Line = [[G, 2], [E, 1], [E, 1.5], [DS, 0.5], [E, 1], [FS, 2], [DS, 1]];
const SLEEPING: Line = [[G, 1.5], [FS, 0.5], [E, 1], [DS, 1.5], [CS4, 0.5], [DS, 1]];
const THIS_IS: Line = [[D5, 3], [D5, 1.5], [CS, 0.5], [B, 1], [A, 2], [FS, 1], [D, 1.5], [E, 0.5], [FS, 1]];

/** The other levels' carols that start before the bar have the end of their last line in their first bar here. */
const WENCESLAS: Line = [...each(G, G, G, A, G, G), [D, 2], ...each(E, D, E, FS), [G, 2], [G, 2]];
const REST_YE: Line = [...each(E, E, B, B, A, G, FS, E, D, E, FS, G, A), [B, 3]];
const EMMANUEL: Line = [...each(G, B, B, B, A, C, B, A), [G, 3]];
const CAPTIVE: Line = [...each(A, B, G, E, G, A, FS, E, D)];
const ANGELS: Line = [...each(B, B, B, D5), [D5, 1.5], [C, 0.5], [B, 2], ...each(B, A, B, D5), [B, 1.5], [A, 0.5], [G, 2]];
const GLORIA: Line = [
  [D5, 2], [E5, 0.5], [D5, 0.5], [C, 0.5], [B, 0.5], [C, 2], [D5, 0.5], [C, 0.5], [B, 0.5], [A, 0.5], [B, 2], [C, 0.5], [B, 0.5], [A, 0.5], [G, 0.5], [A, 1.5], [D, 0.5], [D, 2],
  ...each(G, A, B, C),
];

interface Carol {
  tune: Line;
  /** The chord of each bar. */
  chords: number[][];
  /** How many beats there are in a bar, and how many seconds in a beat. */
  bar: 3 | 4;
  beat: number;
  /** Seconds to its echo, where that is not one beat. */
  echo?: number;
  /** How many times longer the low notes and chords ring, to fill a slower beat. */
  ring?: number;
}
export const CAROLS = {
  /** "We Three Kings" (John Henry Hopkins Jr., 1857). */
  kings: { tune: THREE_KINGS, chords: THREE_KINGS_CHORDS, bar: 3, beat: 0.25, echo: 0.31 },
  /** "Good King Wenceslas", to a spring carol printed in 1582. */
  wenceslas: {
    tune: [
      ...WENCESLAS, ...WENCESLAS,
      ...each(D5, C, B, A, B, A), [G, 2], ...each(E, D, E, FS), [G, 2], [G, 2],
      ...each(D, D, E, FS, G, G), [A, 2], ...each(D5, C, B, A), [G, 2], [C, 2], [G, 4],
    ],
    chords: [GM, GM, CM, GM, GM, GM, CM, GM, GM, GM, CM, GM, DM, GM, DM, CM, GM],
    bar: 4,
    beat: 0.4,
    ring: 1.3,
  },
  /** "Joy to the World" (Lowell Mason, 1839), in eighths. */
  joy: {
    tune: [
      [D5, 2], [CS, 1.5], [B, 0.5], [A, 3], [G, 1], [FS, 2], [E, 2], [D, 3], [A, 1], [B, 3], [B, 1], [CS, 3], [CS, 1], [D5, 3], [D5, 1],
      ...each(D5, CS, B, A), [A, 1.5], [G, 0.5], [FS, 1], [D5, 1],
      ...each(D5, CS, B, A), [A, 1.5], [G, 0.5], ...each(FS, FS, FS, FS, FS), [FS, 0.5], [G, 0.5], [A, 3], [G, 0.5], [FS, 0.5],
      ...each(E, E, E), [E, 0.5], [FS, 0.5], [G, 3], [FS, 0.5], [E, 0.5], [D, 1], [D5, 2], [B, 1], [A, 1.5], [G, 0.5], [FS, 1], [G, 1], [FS, 2], [E, 2], [D, 4],
    ],
    chords: [DM, DM, DM, DM, GM, A7, DM, DM, DM, DM, DM, DM, DM, A7, A7, DM, DM, A7, DM],
    bar: 4,
    beat: 0.25,
    ring: 1.25,
  },
  /** "God Rest Ye Merry, Gentlemen", from the 1700s or before. */
  merry: {
    tune: [
      [E, 3],
      ...REST_YE, ...REST_YE,
      ...each(B, C, A, B, C, D5, E5, B, A, G, E, FS, G), [A, 2],
      ...each(G, A), [B, 2], ...each(C, B, B, A, G, FS), [E, 2], [G, 0.5], [FS, 0.5], [E, 1], [A, 2],
      ...each(G, A, B, C, D5, E5, B, A, G, FS),
    ],
    chords: [EM, EM, CM, EM, B7, EM, CM, EM, B7, AM, GM, EM, DM, GM, B7, EM, DM, GM, B7],
    bar: 4,
    beat: 0.375,
    ring: 1.3,
  },
  /** "O Come, O Come, Emmanuel", to a French tune of the 1400s. */
  emmanuel: {
    tune: [
      [E, 3], [E, 1],
      ...EMMANUEL, ...CAPTIVE, [E, 3],
      ...each(A, A, E, E, FS), [G, 2], ...each(FS, E), [D, 3], ...each(G, A, B, B, B, A, C, B, A), [G, 3],
      [D5, 1], [D5, 3], [B, 1], [B, 3], [B, 1], ...each(A, C, B, A), [G, 3], ...CAPTIVE,
    ],
    chords: [EM, EM, AM, GM, EM, DM, EM, AM, EM, DM, EM, AM, GM, GM, EM, AM, GM, EM, DM],
    bar: 4,
    beat: 0.48,
    ring: 1.7,
  },
  /** "Angels We Have Heard on High", to a French tune printed in the 1800s. */
  angels: {
    tune: [...ANGELS, ...ANGELS, ...GLORIA, [B, 2], [A, 2], ...GLORIA, [B, 2], [A, 2], [G, 4]],
    chords: [GM, GM, EM, GM, GM, GM, EM, GM, GM, AM, GM, DM, GM, DM, GM, AM, GM, DM, GM, DM, GM],
    bar: 4,
    beat: 0.4,
    ring: 1.55,
  },
  child: {
    // It starts on the last note of the bar before, so the first bar here is the end of the last line.
    tune: [
      [E, 2], [E, 1],
      ...WHAT_CHILD, ...LAID_TO_REST, [B3, 2], [E, 1],
      ...WHAT_CHILD, ...SLEEPING, [E, 6],
      ...THIS_IS, ...LAID_TO_REST, [B3, 3],
      ...THIS_IS, ...SLEEPING, [E, 3],
    ],
    chords: [
      EM,
      EM, EM, DM, DM, EM, EM, B7, B7,
      EM, EM, DM, DM, EM, B7, EM, EM,
      GM, GM, DM, DM, EM, EM, B7, B7,
      GM, GM, DM, DM, EM, B7, EM,
    ],
    bar: 3,
    beat: 0.3,
    echo: 0.31,
  },
} satisfies Record<string, Carol>;
export type CarolKey = keyof typeof CAROLS;
/** The carol of each level's road. */
export const ON_THE_ROAD: CarolKey[] = ['kings', 'wenceslas', 'joy', 'merry', 'emmanuel', 'angels'];

const hertz = (semitones: number) => 329.63 * 2 ** (semitones / 12);

/** A plucked string: a soft note that dies away. */
function pluck(ctx: BaseAudioContext, out: AudioNode, note: number, at: number, loud: number, ring: number) {
  for (const [times, share] of [[1, 1], [2, 0.28], [3, 0.08]]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = times === 1 ? 'triangle' : 'sine';
    osc.frequency.value = hertz(note) * times;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(loud * share, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + ring / times ** 0.5);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + ring + 0.05);
  }
}

/** A tone that slides from one pitch to another. */
function slide(ctx: BaseAudioContext, out: AudioNode, type: OscillatorType, from: number, to: number, at: number, long: number, loud: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + long);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(loud, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + long + 0.02);
}

const hisses = new WeakMap<BaseAudioContext, AudioBuffer>();
function hissOf(ctx: BaseAudioContext): AudioBuffer {
  let hiss = hisses.get(ctx);
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const samples = hiss.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    hisses.set(ctx, hiss);
  }
  return hiss;
}
/** A breath of noise about one pitch, sliding to another. */
function whoosh(ctx: BaseAudioContext, out: AudioNode, from: number, to: number, at: number, long: number, loud: number) {
  const source = ctx.createBufferSource();
  source.buffer = hissOf(ctx);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.4;
  band.frequency.setValueAtTime(from, at);
  band.frequency.exponentialRampToValueAtTime(to, at + long);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(loud, at + long * 0.25);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
  source.connect(band).connect(gain).connect(out);
  source.start(at);
  source.stop(at + long);
}

/** A swell of air that passes through the pitches in `path`. */
function air(ctx: BaseAudioContext, out: AudioNode, path: number[], at: number, long: number, loud: number, narrow = 1) {
  const source = ctx.createBufferSource();
  source.buffer = hissOf(ctx);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = narrow;
  band.frequency.setValueCurveAtTime(Float32Array.from(path), at, long);
  const gain = ctx.createGain();
  gain.gain.setValueCurveAtTime(Float32Array.from({ length: 33 }, (_, i) => loud * Math.sin(Math.PI * (i / 32) ** 0.7) ** 2), at, long);
  source.connect(band).connect(gain).connect(out);
  source.start(at, Math.random() * 0.2);
  source.stop(at + long);
}
/** Several plucked notes, one just after the other. */
const run = (ctx: BaseAudioContext, out: AudioNode, notes: number[], at: number, apart: number, loud: number, ring = 0.7) =>
  notes.forEach((note, i) => pluck(ctx, out, note, at + i * apart, loud, ring));

/** How much of each sound is let through, so that none stands far over the music, and those at the house stay under the carol. */
const SHARE: Partial<Record<Sound, number>> = { throw: 0.5, spear: 0.35, bonk: 0.6, hit: 0.6, lost: 0.6, notice: 0.7, camel: 0.8, spit: 0.22, friend: 0.5, catch: 0.5, card: 0.5, gift: 0.22, win: 0.25 };

export function sound(ctx: BaseAudioContext, to: AudioNode, name: Sound, at: number) {
  const out = ctx.createGain();
  out.gain.value = SHARE[name] ?? 1;
  out.connect(to);
  if (name === 'jump') slide(ctx, out, 'sine', 250, 480, at, 0.16, 0.28);
  else if (name === 'boost') slide(ctx, out, 'sine', 380, 760, at, 0.18, 0.3);
  // The third jump, higher again and just as loud.
  else if (name === 'boostTwice') slide(ctx, out, 'sine', 480, 960, at, 0.18, 0.26);
  else if (name === 'toss') {
    // The wind takes them up.
    air(ctx, out, [300, 900, 2200, 1400], at, 0.55, 0.7, 1.2);
    slide(ctx, out, 'sine', 240, 720, at, 0.34, 0.2);
  } else if (name === 'throw') {
    air(ctx, out, [450, 1500, 1900, 900], at, 0.3, 0.9, 1.3);
    air(ctx, out, [1500, 4200, 2400], at + 0.02, 0.22, 0.25, 0.7);
  } else if (name === 'spear') whoosh(ctx, out, 2400, 900, at, 0.3, 0.6);
  else if (name === 'lob') whoosh(ctx, out, 500, 1500, at, 0.5, 0.35);
  else if (name === 'splat') {
    air(ctx, out, [1500, 500, 260], at, 0.22, 0.6, 0.9);
    slide(ctx, out, 'sine', 210, 80, at, 0.14, 0.3);
  } else if (name === 'crash') {
    // The pot breaks, and the fire catches.
    slide(ctx, out, 'triangle', 1900, 700, at, 0.07, 0.12);
    air(ctx, out, [2600, 900, 500], at, 0.4, 0.4, 0.7);
  } else if (name === 'knock') {
    // A clink, and a thud under it.
    slide(ctx, out, 'sine', 2150, 2050, at, 0.09, 0.13);
    slide(ctx, out, 'sine', 3240, 3100, at, 0.06, 0.07);
    slide(ctx, out, 'sine', 170, 65, at, 0.13, 0.42);
    air(ctx, out, [1600, 700], at, 0.06, 0.4);
  } else if (name === 'bonk') {
    slide(ctx, out, 'triangle', 900, 170, at, 0.14, 0.6);
    run(ctx, out, [19, 24, 19, 24], at + 0.12, 0.09, 0.14, 0.4);
  } else if (name === 'hit' || name === 'lost') {
    // A dull thud, then low notes that sink: two for a man, and four, slower, for the last of them.
    slide(ctx, out, 'sine', 150, 48, at, 0.2, 0.6);
    air(ctx, out, [600, 220], at, 0.12, 0.7);
    if (name === 'hit') run(ctx, out, [CS4 - 1, B3], at + 0.13, 0.17, 0.34, 0.6);
    else run(ctx, out, [E, D, CS4 - 1, B3], at + 0.2, 0.3, 0.34, 1.1);
  } else if (name === 'camel') {
    // A thud on its side, and a long complaint.
    slide(ctx, out, 'sine', 170, 65, at, 0.13, 0.5);
    for (const [from, to, after, long] of [[150, 205, 0.12, 0.3], [205, 98, 0.36, 0.7]]) {
      slide(ctx, out, 'sawtooth', from, to, at + after, long, 0.2);
      slide(ctx, out, 'triangle', from * 2.04, to * 1.97, at + after, long, 0.2);
    }
  } else if (name === 'spit') {
    // It leaves, and it lands.
    air(ctx, out, [900, 3200, 1500], at, 0.16, 1.1, 0.8);
    air(ctx, out, [1300, 420], at + 0.35, 0.14, 1.1, 1.2);
    slide(ctx, out, 'sine', 420, 130, at + 0.35, 0.1, 0.4);
  } else if (name === 'notice') run(ctx, out, [B, 14], at, 0.07, 0.22, 0.25);
  else if (name === 'friend') run(ctx, out, [G, B, D5, 15], at, 0.08, 0.26);
  else if (name === 'catch') run(ctx, out, [12, 19], at, 0.07, 0.24, 0.6);
  else if (name === 'pick') run(ctx, out, [B, 19], at, 0.05, 0.12, 0.3);
  else if (name === 'card') run(ctx, out, [E, G, B, 12, 15], at, 0.055, 0.24, 1);
  else if (name === 'gift') run(ctx, out, [15, 22], at, 0.09, 0.2, 1.2);
  else if (name === 'win') run(ctx, out, [GM[0], GM[1], G, B, D5, 15, 22], at, 0.09, 0.26, 1.8);
}

/** Seconds in a beat: quicker with Herod there, and slower by night. */
const beatOf = (carol: CarolKey, mood: Mood) => CAROLS[carol].beat * (mood === 'herod' ? 0.9 : mood === 'night' ? 1.24 : 1);
/** Seconds to the echo. */
export const echoOf = (carol: CarolKey, mood: Mood) => (CAROLS[carol] as Carol).echo ?? beatOf(carol, mood);

/** Where a carol is played: what goes in is heard, and then its echo. */
export function voiceWith(ctx: BaseAudioContext, to: AudioNode, seconds: number): GainNode {
  const voice = ctx.createGain();
  const echo = ctx.createDelay(1);
  echo.delayTime.value = seconds;
  const fades = ctx.createGain();
  fades.gain.value = 0.26;
  voice.connect(to);
  voice.connect(echo).connect(fades).connect(echo);
  fades.connect(to);
  return voice;
}

/** Schedules bar `n` of a carol, with Herod's horse on `hooves`, and gives how long it lasts. */
export function bar(ctx: BaseAudioContext, out: AudioNode, hooves: AudioNode, n: number, at: number, carol: CarolKey, mood: Mood): number {
  const { tune, chords, bar: beats, ring = 1 }: Carol = CAROLS[carol];
  const beat = beatOf(carol, mood);
  const down = mood === 'night' ? 12 : 0;
  const which = n % chords.length;
  let when = -which * beats;
  for (const [note, long] of tune) {
    if (when >= 0 && when < beats) pluck(ctx, out, note - down + 12, at + when * beat, 0.2, 0.5 + long * beat);
    when += long;
  }
  const [bass, mid, high] = chords[which];
  pluck(ctx, out, bass, at, 0.2, 1.1 * ring);
  if (mood !== 'night') [mid, high, mid].slice(0, beats - 1).forEach((note, i) => pluck(ctx, out, note, at + (i + 1) * beat, 0.09, 0.6 * ring));
  if (mood === 'herod') for (let on = 0; on < beats; on += 2) slide(ctx, hooves, 'sine', 110, 46, at + on * beat, 0.2, on ? 0.3 : 0.55);
  return beats * beat;
}

/* ---- Playing it ---- */

const MUTED = 'magi-muted';
let playing: { ctx: AudioContext; all: GainNode; effects: GainNode; hooves: GainNode; stop: () => void } | null = null;
let mood: Mood = 'road';
let riding = false;
/** The level whose carol is played on the road. */
let level = 1;
const carolOf = (): CarolKey => (mood === 'house' ? 'child' : mood === 'night' ? 'kings' : ON_THE_ROAD[level - 1]);
/** Seconds for one carol to fade before the next. */
const FADE = 1.4;

export function isMuted(): boolean {
  try {
    return localStorage.getItem(MUTED) === '1';
  } catch {
    return false;
  }
}
export function setMuted(muted: boolean) {
  try {
    localStorage.setItem(MUTED, muted ? '1' : '0');
  } catch {
    // It holds for this game all the same.
  }
  if (playing) playing.all.gain.setTargetAtTime(muted ? 0 : 1, playing.ctx.currentTime, 0.03);
}
export function setMood(next: Mood) {
  mood = next;
}
export function setLevel(next: number) {
  level = next;
}
/** Herod's horse is heard only while he rides before them, and falls silent at once. */
export function setHooves(on: boolean) {
  if (!playing || on === riding) return;
  riding = on;
  playing.hooves.gain.setTargetAtTime(on ? 1 : 0, playing.ctx.currentTime, on ? 0.15 : 0.06);
}
export function play(name: Sound) {
  if (playing?.ctx.state === 'running') sound(playing.ctx, playing.effects, name, playing.ctx.currentTime);
}

/** Starts the music of a level, and gives what stops it. */
export function startSound(first: number): () => void {
  if (playing || typeof AudioContext === 'undefined') return () => {};
  const ctx = new AudioContext();
  const all = ctx.createGain();
  all.gain.value = isMuted() ? 0 : 1;
  // Keeps many sounds at once from crackling. It acts only on the loudest moments, or each effect would push the music down.
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -5;
  limit.knee.value = 0;
  limit.ratio.value = 20;
  limit.attack.value = 0.002;
  limit.release.value = 0.08;
  all.connect(limit).connect(ctx.destination);
  const effects = ctx.createGain();
  effects.gain.value = 1;
  effects.connect(all);
  const music = ctx.createGain();
  music.gain.value = 0.8;
  music.connect(all);
  const hooves = ctx.createGain();
  hooves.gain.value = 0;

  mood = 'road';
  level = first;
  riding = false;
  let carol = carolOf();
  let echo = 0;
  let voice: GainNode;
  /** Goes on in a new voice. What the last one has begun rings out with its own echo. */
  const newVoice = () => {
    echo = echoOf(carol, mood);
    voice = voiceWith(ctx, music, echo);
    hooves.disconnect();
    hooves.connect(voice);
  };
  newVoice();
  let next = ctx.currentTime + 0.4;
  let n = 0;
  const timer = window.setInterval(() => {
    if (ctx.state !== 'running') return;
    if (carolOf() !== carol) {
      carol = carolOf();
      voice.gain.setTargetAtTime(0, ctx.currentTime, FADE / 4);
      newVoice();
      // The one at the house comes forward.
      voice.gain.value = carol === 'child' ? 1.5 : 1;
      next = ctx.currentTime + FADE;
      n = 0;
    }
    // After a pause there is nothing to catch up on.
    next = Math.max(next, ctx.currentTime + 0.05);
    while (next < ctx.currentTime + 0.6) {
      // The beat is quicker while Herod is there, and the echo keeps to it.
      if (echoOf(carol, mood) !== echo) newVoice();
      next += bar(ctx, voice, hooves, n, next, carol, mood);
      n += 1;
    }
  }, 150);
  // A browser may hold the sound back until the player does something. An iPhone also stops it for a call or a locked
  // screen, and calls that 'interrupted'. It may refuse, and is then asked again at the next touch.
  const resume = () => void ctx.resume().catch(() => {});
  const wake = () => {
    if (ctx.state !== 'running' && !document.hidden) resume();
  };
  const seen = () => (document.hidden ? void ctx.suspend() : resume());
  // For a finger it is lifting it that counts, and not putting it down.
  const doings = ['pointerdown', 'pointerup', 'touchend', 'keydown'];
  doings.forEach((doing) => window.addEventListener(doing, wake));
  document.addEventListener('visibilitychange', seen);
  playing = {
    ctx,
    all,
    effects,
    hooves,
    stop: () => {
      window.clearInterval(timer);
      doings.forEach((doing) => window.removeEventListener(doing, wake));
      document.removeEventListener('visibilitychange', seen);
      void ctx.close();
      playing = null;
    },
  };
  return playing.stop;
}

/* ---- What happened since the last picture ---- */

/** What is remembered of a game from one picture to the next. */
const markOf = (g: Game) => ({
  time: g.time,
  grounded: g.grounded,
  hand: g.drawn,
  given: g.given.length,
  spears: g.herod?.next ?? 0,
  windup: g.herod?.windup != null,
  behind: g.hazards.filter((h) => h.kind === 'backSpears' && h.x > g.dist - RIDES).map((h) => h.id),
  tossed: g.tossed,
  picked: g.picked,
  lobbed: g.hazards.filter((h) => h.from !== undefined).map((h) => h.id),
  tipped: g.hazards.filter((h) => h.kind === 'trash' && tipped(g, h) >= 1).map((h) => h.id),
  landed: g.hazards.filter((h) => h.kind === 'fire' && h.from !== undefined && flown(g, h) >= 1).map((h) => h.id),
});
type Mark = ReturnType<typeof markOf>;

export function gameSounds(g: Game, was: Mark | null): { mark: Mark; sounds: Sound[] } {
  const mark = markOf(g);
  const sounds: Sound[] = [];
  // The first picture, or a new try.
  if (!was || g.time < was.time) return { mark, sounds };
  const since = (at: number | null | undefined) => at != null && at > was.time;
  if (g.pushes.some((p) => since(p.at) || p.at === was.time)) sounds.push(g.men.length - 1 - g.boosts > 1 ? 'boostTwice' : 'boost');
  else if (g.tossed && !was.tossed) sounds.push('toss');
  else if (was.grounded && !g.grounded && g.vy > 200) sounds.push('jump');
  if ((g.flying.length > 0 && g.thrownAt >= was.time) || g.friends.some((f) => since(f.slungAt))) sounds.push('throw');
  if (mark.lobbed.some((id) => !was.lobbed.includes(id))) sounds.push('lob');
  if (mark.landed.some((id) => !was.landed.includes(id))) sounds.push('crash');
  if (mark.tipped.some((id) => !was.tipped.includes(id))) sounds.push('splat');
  if (g.knocked.some((k) => since(k.at))) sounds.push('knock');
  if (g.fallen.some((man) => since(man.at))) sounds.push(g.phase === 'lost' ? 'lost' : 'hit');
  if (since(g.met) || g.friends.some((f) => f.who === 'shepherd' && since(f.met))) sounds.push('friend');
  if (g.friends.some((f) => f.who === 'camel' && since(f.met))) sounds.push('camel');
  if (g.picked > was.picked) sounds.push('pick');
  if (g.drawn > was.hand) sounds.push('catch');
  if (g.played && g.played.at >= was.time) sounds.push('card');
  if (g.given.length > was.given) sounds.push('gift');
  if (was.windup && !mark.windup && g.hazards.some((h) => h.id === 1000 + mark.spears)) sounds.push('spear');
  if (mark.behind.some((id) => !was.behind.includes(id))) sounds.push('spear');
  return { mark, sounds };
}

const homeMark = (h: Home) => ({ time: h.time, noticed: h.noticed > 0, stones: h.stones, phase: h.phase });
type HomeMark = ReturnType<typeof homeMark>;

export function homeSounds(h: Home, was: HomeMark | null): { mark: HomeMark; sounds: Sound[] } {
  const mark = homeMark(h);
  const sounds: Sound[] = [];
  if (!was || h.time < was.time) return { mark, sounds };
  if (h.flying && h.flying.at >= was.time) sounds.push('throw');
  if (h.fell && h.fell.at > was.time) sounds.push(h.fell.hit ? 'bonk' : h.camel === h.fell.at ? 'camel' : 'knock');
  if (h.camel !== null && h.camel + SPITS > was.time && h.camel + SPITS <= h.time) sounds.push('spit');
  if (h.stones > was.stones) sounds.push('catch');
  if (h.freed !== null && h.freed > was.time) sounds.push('friend');
  if (mark.noticed && !was.noticed) sounds.push('notice');
  if (h.phase === 'caught' && was.phase !== 'caught') sounds.push('hit');
  if (h.phase === 'lost' && was.phase !== 'lost') sounds.push('lost');
  if (h.phase === 'home' && was.phase !== 'home') sounds.push('win');
  return { mark, sounds };
}
