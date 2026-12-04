// How Baboony Tim moves: the rhythm of a line he says, and the keyframes of
// each move. No React and no DOM here, so it is tested in node. BaboonyTim.tsx
// plays these with the Web Animations API. Every move is a transform, so
// nothing around him shifts.

import type { TimVariant } from './baboonyTimFrames';

// ---------------------------------------------------------------------------
// The rhythm of a line
// ---------------------------------------------------------------------------

/** One character of a line appears this often: 50 a second. */
export const CHAR_MS = 20;
/** He stops this long after a comma, and this long at the end of a sentence. */
const COMMA_MS = 120;
const STOP_MS = 240;
/** Short words run together until a beat is at least this long. */
const MIN_BEAT_MS = 140;
/** The mouth stays open at least this long, so it never flickers. */
const MIN_OPEN_MS = 80;

/** The mark a beat stops on. `,` stands for any short stop (comma, colon, semicolon). */
export type BeatEnd = '' | ',' | '.' | '!' | '?';

export interface SpeechPlan {
  /** When the last character has appeared. */
  durationMs: number;
  /** Each word with the space after it: when it starts to appear, and where it is in the text. */
  words: Array<{ atMs: number; from: number; to: number }>;
  /**
   * A beat is one opening of the mouth and one bob: a word, or a run of short
   * words. `ms` is the time he spends saying it, without the pause after.
   */
  beats: Array<{ atMs: number; ms: number; end: BeatEnd }>;
}

function endOf(word: string): BeatEnd {
  const mark = /([,;:.!?])\W*$/.exec(word)?.[1];
  if (!mark) return '';
  return mark === '.' || mark === '!' || mark === '?' ? mark : ',';
}

/**
 * Times a line as he says it. The words appear at a steady rate with a pause
 * at each comma and full stop, and the bubble's text, his mouth and his bob
 * all follow this one plan, so they keep together.
 */
export function planSpeech(text: string): SpeechPlan {
  const words: SpeechPlan['words'] = [];
  const beats: SpeechPlan['beats'] = [];
  const tokens = [...text.matchAll(/\S+\s*/g)];
  let ms = 0;
  let beatAt = 0;
  tokens.forEach((token, i) => {
    words.push({ atMs: ms, from: token.index, to: token.index + token[0].length });
    ms += token[0].length * CHAR_MS;
    const end = endOf(token[0]);
    const last = i === tokens.length - 1;
    if (end || last || ms - beatAt >= MIN_BEAT_MS) {
      beats.push({ atMs: beatAt, ms: ms - beatAt, end });
      if (end && !last) ms += end === ',' ? COMMA_MS : STOP_MS;
      beatAt = ms;
    }
  });
  return { durationMs: ms, words, beats };
}

/** How many characters of the line are showing `ms` after it began. */
export function charsShownAt(plan: SpeechPlan, ms: number): number {
  let shown = 0;
  for (const word of plan.words) {
    if (ms < word.atMs) break;
    shown = Math.min(word.to, word.from + Math.floor((ms - word.atMs) / CHAR_MS));
  }
  return shown;
}

/** When his mouth opens and shuts over the line, in order. It is shut through every pause. */
export function mouthTimes(plan: SpeechPlan): Array<{ atMs: number; open: boolean }> {
  return plan.beats.flatMap((beat) => [
    { atMs: beat.atMs, open: true },
    { atMs: beat.atMs + Math.max(MIN_OPEN_MS, beat.ms * 0.55), open: false },
  ]);
}

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

/** One move, as Web Animations keyframes. */
export interface TimMotion {
  durationMs: number;
  keyframes: Array<{ offset: number; transform: string; easing: string }>;
}

/**
 * Where his body is at one moment of a move. `lift` and `shift` are percent of
 * his own size (up, and to the viewer's right), `tilt` is degrees clockwise,
 * and `stretch` makes him that much taller and a little thinner (negative
 * squashes him).
 */
interface Pose {
  lift?: number;
  shift?: number;
  tilt?: number;
  stretch?: number;
}

type Step = [atMs: number, pose: Pose, easing?: string];

const REST: Pose = {};
const round = (n: number) => Math.round(n * 1000) / 1000;

function motion(durationMs: number, steps: Step[]): TimMotion {
  return {
    durationMs,
    keyframes: steps.map(([atMs, { lift = 0, shift = 0, tilt = 0, stretch = 0 }, easing = 'ease-in-out']) => ({
      offset: round(atMs / durationMs),
      // Always the same three functions, so the browser moves between two
      // keyframes one function at a time.
      transform: `translate(${round(shift)}%, ${round(-lift)}%) rotate(${round(tilt)}deg) scale(${round(1 - stretch * 0.6)}, ${round(1 + stretch)})`,
      easing,
    })),
  };
}

/**
 * The point he turns and stretches about: where the drawing meets the ground
 * (the neck, for the head alone), so his feet stay planted.
 */
export const MOTION_ORIGIN: Record<TimVariant, string> = {
  body: '50% 92%',
  head: '50% 100%',
};

/** The head is a third the size of the body on a phone, so it moves more for its size. */
const gainOf = (variant: TimVariant) => (variant === 'head' ? 1.6 : 1);

/**
 * His bob over a line: one for each beat, bigger on a long word. He hops on
 * "!", cocks his head on "?", nods at a full stop, and is still through every
 * pause and at the end.
 */
export function talkMotion(plan: SpeechPlan, variant: TimVariant): TimMotion {
  const gain = gainOf(variant);
  const steps: Step[] = [];
  plan.beats.forEach((beat, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const weight = 0.6 + 0.4 * Math.min(1, beat.ms / 240);
    const size = gain * weight;
    const at = (part: number) => beat.atMs + beat.ms * part;
    steps.push([at(0), REST, 'ease-out']);
    if (beat.end === '!') {
      steps.push(
        // The hop itself is not made bigger for the head: its bubble has no room above him.
        [at(0.5), { lift: 5 * weight, stretch: 0.04 * size, tilt: side * 2 * size }, 'ease-in'],
        [at(0.85), { stretch: -0.04 * size }],
      );
    } else if (beat.end === '?') {
      steps.push([at(0.6), { tilt: side * 5 * size, stretch: 0.02 * size }]);
    } else {
      steps.push([at(0.4), { stretch: 0.045 * size, tilt: side * 2 * size }]);
      if (beat.end === '.') steps.push([at(0.8), { stretch: -0.025 * size }]);
    }
    steps.push([at(1), REST]);
  });
  return motion(plan.durationMs, steps);
}

/**
 * Leaning towards what he points at (`side` 1 is the viewer's right): a little
 * past it, then back. Meant to be held at its last keyframe.
 */
export function leanMotion(variant: TimVariant, side: 1 | -1): TimMotion {
  const lean = side * 3 * gainOf(variant);
  return motion(420, [
    [0, REST],
    [200, { tilt: lean * 1.6, stretch: 0.03 }],
    [420, { tilt: lean }],
  ]);
}

/** Idle: two slow breaths, swaying a touch one way and then the other. Made to loop. */
export const BREATH: TimMotion = motion(7200, [
  [0, REST],
  [1800, { stretch: 0.018, tilt: 0.7 }],
  [3600, REST],
  [5400, { stretch: 0.018, tilt: -0.7 }],
  [7200, REST],
]);

export type TimGesture = 'pop' | 'cheer' | 'oops' | 'dance' | 'wiggle' | 'raspberry' | 'jiggle';

const hop = (atMs: number, lift: number, tilt: number): Step[] => [
  [atMs, REST],
  [atMs + 100, { stretch: -0.09 }, 'ease-out'],
  [atMs + 270, { lift, tilt, stretch: 0.07 }, 'ease-in'],
  [atMs + 410, { stretch: -0.09 }],
];

/** One-off moves. Each starts and ends at rest. */
export const GESTURES: Record<TimGesture, TimMotion> = {
  /** A new line: a quick squash and stretch, which also covers the change of face. */
  pop: motion(320, [
    [0, REST],
    [90, { stretch: -0.06 }],
    [200, { stretch: 0.04 }],
    [320, REST],
  ]),
  /** The learner did what the step asked: one hop. */
  cheer: motion(540, [...hop(0, 8, 0), [540, REST]]),
  /** A refused move: a slow shake, side to side. Kind, nothing sharp. */
  oops: motion(640, [
    [0, REST],
    [130, { shift: -5, tilt: -4 }],
    [300, { shift: 4, tilt: 3 }],
    [460, { shift: -2, tilt: -2 }],
    [640, REST],
  ]),
  /** The end of the lesson: three hops, leaning one way and then the other. */
  dance: motion(1560, [...hop(0, 12, 6), ...hop(480, 12, -6), ...hop(960, 12, 6), [1560, REST]]),
  /** A tap on him. */
  wiggle: motion(420, [
    [0, REST],
    [100, { tilt: -6, stretch: -0.04 }],
    [220, { tilt: 5, stretch: 0.03 }],
    [320, { tilt: -2 }],
    [420, REST],
  ]),
  /** Pulling a face, tongue out: he sits up, then shakes his head quickly. */
  raspberry: motion(720, [
    [0, REST],
    [90, { stretch: 0.05 }, 'ease-out'],
    [170, { tilt: -4, stretch: 0.03 }],
    [250, { tilt: 4, stretch: 0.03 }],
    [330, { tilt: -4, stretch: 0.03 }],
    [410, { tilt: 4, stretch: 0.03 }],
    [500, { tilt: -2 }],
    [720, REST],
  ]),
  /** A banana on the head, or losing his temper: the smallest shiver. */
  jiggle: motion(320, [
    [0, REST],
    [60, { stretch: -0.025, tilt: -1.2 }],
    [150, { stretch: 0.012, tilt: 1 }],
    [240, { tilt: -0.4 }],
    [320, REST],
  ]),
};
