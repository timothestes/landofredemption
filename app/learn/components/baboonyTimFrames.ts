// Which Baboony Tim frame to show, and the list of frames to preload. No React
// here so it can be tested in node. The files are written by
// scripts/learn/convert-baboony-tim.mjs.

// The artist also drew an "excited" face. The site owner does not want it used.
// `angry` is only for the easter egg (see baboonyTimTease): no lesson line uses it.
export type TimMood = 'happy' | 'question' | 'surprised' | 'sad' | 'angry';
export type TimVariant = 'body' | 'head';

/** One pose's frames. Only `rest` (eyes open, mouth closed) is always drawn. */
export interface FrameSet {
  rest: string;
  /** Eyes closed, mouth closed. */
  blink?: string;
  /** Eyes open, mouth open. */
  talk?: string;
  /** Eyes closed, mouth open. */
  talkBlink?: string;
}

const BASE = '/learn/baboony-tim';

const four = (name: string): FrameSet => ({
  rest: `${BASE}/${name}-eyes-open-mouth-closed.webp`,
  blink: `${BASE}/${name}-eyes-closed-mouth-closed.webp`,
  talk: `${BASE}/${name}-eyes-open-mouth-open.webp`,
  talkBlink: `${BASE}/${name}-eyes-closed-mouth-open.webp`,
});

const BODY: Record<TimMood, FrameSet> = {
  happy: four('happy'),
  question: four('question'),
  surprised: four('surprised'),
  sad: four('sad'),
  angry: four('angry'),
};

const HEAD: Record<TimMood, FrameSet> = {
  happy: four('head-happy'),
  question: four('head-question'),
  surprised: four('head-surprised'),
  sad: four('head-sad'),
  angry: four('head-angry'),
};

/** The one pointing pose (full body, arm out to his left, the viewer's right). */
export const POINTING_FRAME = `${BASE}/pointing.webp`;

/**
 * Whether a line keeps its own face when it points at something. The pointing
 * pose is one drawing with a happy face, so a question Tim asks the learner
 * ("Why would they block with that?") is said with the questioning look and
 * his arm down. An instruction has the same mood but ends with a full stop,
 * and there he points at the card.
 */
export function keepsQuestionFace(mood: TimMood, text: string): boolean {
  return mood === 'question' && text.trim().endsWith('?');
}

/** Intrinsic pixel size of each variant's files. */
export const FRAME_SIZE: Record<TimVariant, { width: number; height: number }> = {
  body: { width: 512, height: 512 },
  head: { width: 256, height: 236 },
};

export function frameSetFor(variant: TimVariant, mood: TimMood): FrameSet {
  return (variant === 'head' ? HEAD : BODY)[mood];
}

export function canTalk(set: FrameSet): boolean {
  return Boolean(set.talk || set.talkBlink);
}

/**
 * The frame for a moment in the animation. A pose with no eyes-open talking
 * frame keeps its eyes shut for as long as it talks, so the eyes do not flicker
 * in time with the mouth.
 */
export function pickFrame(
  set: FrameSet,
  state: { talking: boolean; mouthOpen: boolean; eyesClosed: boolean },
): string {
  const talking = state.talking && canTalk(set);
  const shut = state.eyesClosed || (talking && !set.talk);
  if (talking && state.mouthOpen) {
    const open = shut ? set.talkBlink ?? set.talk : set.talk;
    if (open) return open;
  }
  return (shut && set.blink) || set.rest;
}

const framesOf = (set: FrameSet): string[] =>
  [set.rest, set.blink, set.talk, set.talkBlink].filter((f): f is string => Boolean(f));

/** Every frame a variant can show, in any mood, talking or pointing. */
export function baboonyTimFrames(variant: TimVariant): string[] {
  if (variant === 'head') return Object.values(HEAD).flatMap(framesOf);
  return [...Object.values(BODY).flatMap(framesOf), POINTING_FRAME];
}

/** Every frame of every variant. */
export const BABOONY_TIM_FRAMES: string[] = [
  ...baboonyTimFrames('body'),
  ...baboonyTimFrames('head'),
];

/** The frames preloadBaboonyTim loads: every one of the variants', or only those of `moods`. */
export function framesToPreload(variants: TimVariant[], moods?: TimMood[]): string[] {
  return moods
    ? variants.flatMap((variant) => moods.flatMap((mood) => framesOf(frameSetFor(variant, mood))))
    : variants.flatMap(baboonyTimFrames);
}

// Loaded images are kept so the browser does not drop them: an image this
// document has already loaded is swapped in with no blank frame.
const loaded = new Map<string, Promise<void>>();
const retained: HTMLImageElement[] = [];

/**
 * Loads the frames of the given variants (all of them by default) and resolves
 * when they are ready to show. With `moods`, only those faces are loaded: for
 * a page that shows few of them. A frame that fails to load does not reject:
 * the mascot is decoration and must not hold the lesson up. Safe to call twice.
 */
export function preloadBaboonyTim(variants: TimVariant[] = ['body', 'head'], moods?: TimMood[]): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  const urls = framesToPreload(variants, moods);
  return Promise.all(
    urls.map((url) => {
      let ready = loaded.get(url);
      if (!ready) {
        const img = new Image();
        retained.push(img);
        ready = new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
        });
        img.src = url;
        loaded.set(url, ready);
      }
      return ready;
    }),
  ).then(() => undefined);
}
