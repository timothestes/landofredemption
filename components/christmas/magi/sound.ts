/**
 * The sound of the magi game, all of it made here in Web Audio with no files:
 * "We Three Kings" (John Henry Hopkins Jr., 1857) plucked softly, and a short
 * sound for each thing that happens.
 */
import type { Game } from './game';
import type { Home } from './home';

export type Sound = 'jump' | 'boost' | 'duck' | 'throw' | 'knock' | 'bonk' | 'spear' | 'hit' | 'friend' | 'catch' | 'card' | 'gift' | 'notice' | 'win';
/** The road, with a drum under it once Herod is there, and the way home by night. */
export type Mood = 'road' | 'herod' | 'night';

/* ---- The carol ---- */

/** Notes as semitones over E4, with their length in eighths, three to a bar. */
const [D, E, FS, G, A, B, C, D5] = [-2, 0, 2, 3, 5, 7, 8, 10];
type Line = [note: number, eighths: number][];
const KINGS: Line = [[B, 2], [A, 1], [G, 2], [E, 1], [FS, 1], [G, 1], [FS, 1], [E, 3]];
const STAR: Line = [[G, 2], [G, 1], [G, 2], [D, 1], [G, 2], [E, 1], [G, 3]];
export const TUNE: Line = [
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
export const CHORDS = [
  EM, EM, B7, EM, EM, EM, B7, EM,
  GM, DM, GM, GM, AM, B7, EM, EM,
  DM, DM,
  GM, GM, CM, GM, GM, GM, CM, GM,
  GM, DM, AM, DM,
  GM, GM, CM, GM,
];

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
/** A breath of noise about one pitch, sliding to another. */
function whoosh(ctx: BaseAudioContext, out: AudioNode, from: number, to: number, at: number, long: number, loud: number) {
  let hiss = hisses.get(ctx);
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const samples = hiss.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    hisses.set(ctx, hiss);
  }
  const source = ctx.createBufferSource();
  source.buffer = hiss;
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

/** Several plucked notes, one just after the other. */
const run = (ctx: BaseAudioContext, out: AudioNode, notes: number[], at: number, apart: number, loud: number, ring = 0.7) =>
  notes.forEach((note, i) => pluck(ctx, out, note, at + i * apart, loud, ring));

export function sound(ctx: BaseAudioContext, out: AudioNode, name: Sound, at: number) {
  if (name === 'jump') slide(ctx, out, 'sine', 250, 480, at, 0.16, 0.28);
  else if (name === 'boost') slide(ctx, out, 'sine', 380, 760, at, 0.18, 0.3);
  else if (name === 'duck') whoosh(ctx, out, 700, 260, at, 0.18, 1);
  else if (name === 'throw') whoosh(ctx, out, 700, 2000, at, 0.2, 0.9);
  else if (name === 'spear') whoosh(ctx, out, 2400, 900, at, 0.3, 0.6);
  else if (name === 'knock') {
    slide(ctx, out, 'triangle', 620, 240, at, 0.09, 0.5);
    whoosh(ctx, out, 1800, 700, at, 0.1, 0.35);
  } else if (name === 'hit') {
    slide(ctx, out, 'triangle', 300, 85, at, 0.4, 0.5);
    whoosh(ctx, out, 600, 180, at, 0.25, 0.5);
  } else if (name === 'bonk') {
    slide(ctx, out, 'triangle', 900, 170, at, 0.14, 0.6);
    run(ctx, out, [19, 24, 19, 24], at + 0.12, 0.09, 0.14, 0.4);
  } else if (name === 'notice') run(ctx, out, [B, 14], at, 0.07, 0.22, 0.25);
  else if (name === 'friend') run(ctx, out, [G, B, D5, 15], at, 0.08, 0.26);
  else if (name === 'catch') run(ctx, out, [12, 19], at, 0.07, 0.24, 0.6);
  else if (name === 'card') run(ctx, out, [E, G, B, 12, 15], at, 0.055, 0.24, 1);
  else if (name === 'gift') run(ctx, out, [15, 22], at, 0.09, 0.2, 1.2);
  else run(ctx, out, [GM[0], GM[1], G, B, D5, 15, 22], at, 0.09, 0.26, 1.8);
}

/** Schedules one bar of the carol, and gives how long it lasts. */
export function bar(ctx: BaseAudioContext, out: AudioNode, n: number, at: number, mood: Mood): number {
  const eighth = mood === 'night' ? 0.31 : mood === 'herod' ? 0.225 : 0.25;
  const down = mood === 'night' ? 12 : 0;
  const which = n % CHORDS.length;
  let when = 0;
  for (const [note, eighths] of TUNE) {
    if (when >= which * 3 && when < which * 3 + 3) pluck(ctx, out, note - down + 12, at + (when - which * 3) * eighth, 0.2, 0.5 + eighths * eighth);
    when += eighths;
  }
  const [bass, mid, high] = CHORDS[which];
  pluck(ctx, out, bass, at, 0.2, 1.1);
  if (mood !== 'night') {
    pluck(ctx, out, mid, at + eighth, 0.09, 0.6);
    pluck(ctx, out, high, at + 2 * eighth, 0.09, 0.6);
  }
  if (mood === 'herod') for (const beat of [0, 2]) slide(ctx, out, 'sine', 110, 46, at + beat * eighth, 0.2, beat ? 0.3 : 0.55);
  return 3 * eighth;
}

/* ---- Playing it ---- */

const MUTED = 'magi-muted';
let playing: { ctx: AudioContext; all: GainNode; effects: GainNode; stop: () => void } | null = null;
let mood: Mood = 'road';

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
export function play(name: Sound) {
  if (playing?.ctx.state === 'running') sound(playing.ctx, playing.effects, name, playing.ctx.currentTime);
}

/** Starts the music, and gives what stops it. */
export function startSound(): () => void {
  if (playing || typeof AudioContext === 'undefined') return () => {};
  const ctx = new AudioContext();
  const all = ctx.createGain();
  all.gain.value = isMuted() ? 0 : 1;
  // Keeps many sounds at once from crackling.
  all.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  const effects = ctx.createGain();
  effects.gain.value = 0.55;
  effects.connect(all);
  const music = ctx.createGain();
  music.gain.value = 0.42;
  music.connect(all);
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 0.31;
  const fades = ctx.createGain();
  fades.gain.value = 0.26;
  music.connect(echo).connect(fades).connect(echo);
  fades.connect(all);

  let next = ctx.currentTime + 0.4;
  let n = 0;
  const timer = window.setInterval(() => {
    if (ctx.state !== 'running') return;
    // After a pause there is nothing to catch up on.
    next = Math.max(next, ctx.currentTime + 0.05);
    while (next < ctx.currentTime + 0.6) {
      next += bar(ctx, music, n, next, mood);
      n += 1;
    }
  }, 150);
  // A browser may hold the sound back until the player does something.
  const wake = () => {
    if (ctx.state === 'suspended' && !document.hidden) void ctx.resume();
  };
  const seen = () => void (document.hidden ? ctx.suspend() : ctx.resume());
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);
  document.addEventListener('visibilitychange', seen);
  mood = 'road';
  playing = {
    ctx,
    all,
    effects,
    stop: () => {
      window.clearInterval(timer);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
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
  duck: g.duck,
  hand: g.drawn,
  given: g.given.length,
  spears: g.herod?.next ?? 0,
  windup: g.herod?.windup != null,
});
type Mark = ReturnType<typeof markOf>;

export function gameSounds(g: Game, was: Mark | null): { mark: Mark; sounds: Sound[] } {
  const mark = markOf(g);
  const sounds: Sound[] = [];
  // The first picture, or a new try.
  if (!was || g.time < was.time) return { mark, sounds };
  const since = (at: number | null | undefined) => at != null && at > was.time;
  if (g.pushes.some((p) => since(p.at) || p.at === was.time)) sounds.push('boost');
  else if (was.grounded && !g.grounded && g.vy > 200) sounds.push('jump');
  if (g.duck && !was.duck) sounds.push('duck');
  if (g.flying.length > 0 && g.thrownAt >= was.time) sounds.push('throw');
  if (g.knocked.some((k) => since(k.at))) sounds.push('knock');
  if (g.fallen.some((man) => since(man.at))) sounds.push('hit');
  if (since(g.met)) sounds.push('friend');
  if (g.drawn > was.hand) sounds.push('catch');
  if (g.played && g.played.at >= was.time) sounds.push('card');
  if (g.given.length > was.given) sounds.push('gift');
  if (was.windup && !mark.windup && g.hazards.some((h) => h.id === 1000 + mark.spears)) sounds.push('spear');
  return { mark, sounds };
}

const homeMark = (h: Home) => ({ time: h.time, noticed: h.noticed > 0, stones: h.stones, phase: h.phase });
type HomeMark = ReturnType<typeof homeMark>;

export function homeSounds(h: Home, was: HomeMark | null): { mark: HomeMark; sounds: Sound[] } {
  const mark = homeMark(h);
  const sounds: Sound[] = [];
  if (!was || h.time < was.time) return { mark, sounds };
  if (h.flying && h.flying.at >= was.time) sounds.push('throw');
  if (h.fell && h.fell.at > was.time) sounds.push(h.fell.hit ? 'bonk' : 'knock');
  if (h.stones > was.stones) sounds.push('catch');
  if (h.freed !== null && h.freed > was.time) sounds.push('friend');
  if (mark.noticed && !was.noticed) sounds.push('notice');
  if (h.phase === 'caught' && was.phase !== 'caught') sounds.push('hit');
  if (h.phase === 'home' && was.phase !== 'home') sounds.push('win');
  return { mark, sounds };
}
