'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { useInputMode } from '@/app/shared/hooks/useInputMode';
import { hasActiveToastNav } from '@/app/shared/components/toastKeyboardNav';
import { LINE_ICONS } from '../lessons/types';
import { OVERLAY_SELECTOR, isFieldTarget, lessonArrowKey } from './lessonArrowKey';
import BaboonyTim, { type TimMood } from './BaboonyTim';
import { FRAME_SIZE, keepsQuestionFace } from './baboonyTimFrames';
import { ART_SIZE, HEAD_ART } from './baboonyTimGaze';
import { charsShownAt, planSpeech } from './baboonyTimMotion';
import { boxAtSeat, placeSeat, seatIn, type Seat, type SeatPlacement } from './timSeat';
import { isCompactViewport, placeTutorBubble, timGlide, type BubblePlacement, type BubbleSide, type Rect } from './tutorBubblePlacement';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';
import { useTimTease } from './useTimTease';
import { useViewportSize } from './useViewportSize';

/** Above the table, its toasts and banners (800); below its result modal (900) and dialogs (1000). */
export const TUTOR_BUBBLE_Z = 850;

/** The play table's turn bar, which the bubble sits under when no `bounds` is given. */
const TURN_BAR_PX = 48;

/** The text on screen is brought up to date this often. How fast it appears is in planSpeech. */
const TYPE_MS = 60;

// The waiting dots brighten one after another, about once every 1.3 seconds,
// as the "Opponent is thinking" note's do.
const WAIT_CSS = '@keyframes lesson-wait-dot { 0%, 70%, 100% { opacity: 0.2; } 35% { opacity: 0.8; } }';

/** How much of him shows while a card is held on the table. */
const FADED_OPACITY = 0.3;

/** The box on a desktop: Tim and his balloon. */
const WIDE_PX = 500;
/** The narrower box tried when the wide one has no room near what it points at. */
const NARROW_PX = 400;
/** Further than this from what he points at, the wide box has "no room near". */
const FAR_PX = 260;

const cornerOf = ({ left, top }: Rect) => ({ left, top });

/** How far apart two boxes are. 0 when they touch or overlap. */
function gapTo(a: Rect, b: Rect): number {
  const dx = Math.max(0, b.left - (a.left + a.width), a.left - (b.left + b.width));
  const dy = Math.max(0, b.top - (a.top + a.height), a.top - (b.top + b.height));
  return Math.hypot(dx, dy);
}

/** How long he takes to glide to a new place. The table's cards glide in 200 ms. */
const GLIDE_MS = 250;
/** A long way takes him longer, so that the eye can follow him: this much more for each pixel... */
const GLIDE_MS_PER_PX = 0.4;
/** ...and never more than this in all. */
const GLIDE_MAX_MS = 450;

/**
 * The room a seat for a whole battle must have (see timSeat): the widths the
 * box can be drawn at, each as tall as the longest line said in a battle makes
 * it. On a desktop that is four rows of words at the full width and six at the
 * narrow one, with a hint and the buttons under them; then without the hint;
 * then, between a window and the hand, three rows and four. On a phone it is
 * three rows.
 */
const SEAT_SHAPES = {
  body: [{ width: WIDE_PX, heights: [198, 177, 150] }, { width: NARROW_PX, heights: [252, 231, 177] }],
  head: [WIDE_PX, 475, 450, 425, NARROW_PX].map((width) => ({ width, heights: [79] })),
};

/** The row height, in ems, that gets a line of four rows into the strip under a phone's battle zone (speechText's is 1.4). */
const CLOSE_ROWS = 1.25;

// ---------------------------------------------------------------------------
// Tim and his balloon. LessonComplete uses these too, so he talks the same
// way at the end of the lesson as he does during it.
// ---------------------------------------------------------------------------

/**
 * The balloon is drawn the way Tim is: a flat light fill inside a dark line.
 * The fill is the table's parchment (its bright text colour); the line and the
 * words are its two darkest browns, so the words are dark on light whatever
 * card is underneath.
 */
const PAPER = 'var(--gf-text-bright)';
const INK = 'var(--gf-bg-dark)';
const WORDS = 'var(--gf-bg)';
const LINE_PX = 2;

/** Which side of the balloon Tim is on. The tail is on that side. */
export type SpeechSide = 'left' | 'right';

/** His width beside a balloon: the sitting figure, or on a phone the head alone. */
export const TIM_PX = { body: 132, head: 64 };

/**
 * The tail, drawn for a balloon on Tim's right. x `width - 3` is the middle of
 * the balloon's line and x 2 is the tip, which droops towards his mouth.
 * `fill` covers the balloon's line where the tail joins it; `line` is the
 * tail's two edges. The balloon is centred on him, and his mouth is just
 * under his middle, so the tail leaves the middle of the balloon's side
 * however tall the balloon is.
 */
const TAILS = {
  body: { width: 40, height: 28, fill: 'M40 3H37Q20 5 2 22Q22 20 37 23H40Z', line: 'M37 3Q20 5 2 22Q22 20 37 23' },
  head: { width: 16, height: 16, fill: 'M16 3H13Q7 4 2 13Q8 12 13 14H16Z', line: 'M13 3Q7 4 2 13Q8 12 13 14' },
};

/** A balloon is at least this tall, so its side has a straight run for the tail to leave from. */
const MIN_BALLOON_PX = { body: 64, head: 44 };

/** The round frame his head sits in on a phone, and its ring. */
const DISC_PX = 68;
const RING_PX = 2;
/** The frame's width, open above its middle (room for a hop), and the inside of its lower half. */
const DISC_CLIP = `path("M0 -24H${DISC_PX}V${DISC_PX / 2}H${DISC_PX - RING_PX}A${DISC_PX / 2 - RING_PX} ${DISC_PX / 2 - RING_PX} 0 0 1 ${RING_PX} ${DISC_PX / 2}H0Z")`;

/** A dark edge around him, so he stands clear of the cards he sits in front of. */
const HALO = 'drop-shadow(0 0 4px rgb(var(--gf-bg-dark-rgb))) drop-shadow(0 0 12px rgba(var(--gf-bg-dark-rgb), 0.9))';

/** The row Tim and his balloon sit in. Put a TimSeat and a SpeechBalloon inside. */
export function speechRow(compact: boolean, side: SpeechSide = 'left'): CSSProperties {
  return {
    display: 'flex',
    flexDirection: side === 'left' ? 'row' : 'row-reverse',
    alignItems: 'center',
    gap: compact ? 8 : 6,
  };
}

/** The words in a balloon. */
export function speechText(compact: boolean): CSSProperties {
  return { margin: 0, fontFamily: 'Georgia, serif', fontSize: compact ? 16 : 19, fontWeight: 400, lineHeight: 1.4, color: WORDS };
}

const ICONS = Object.values(LINE_ICONS);
const ICON_CHARS = new RegExp(`([${ICONS.map((icon) => icon.char).join('')}])`);
const EVERY_ICON_CHAR = new RegExp(ICON_CHARS.source, 'g');

// How an icon is drawn in a line: its height in ems, how far it hangs below
// the baseline, and the shape of its file. A card's type icon is a wide box.
// The class icons (the shield under the corner box) are upright and plainer,
// so they are drawn a little taller. Both stay inside the row of text they
// are in, so a row with an icon is no taller than one without.
const TYPE_ICON = { height: 1.15, drop: 0.22, shape: '172 / 138' };
const CLASS_ICON = { height: 1.25, drop: 0.25, shape: '81 / 97' };
const CLASS_ICON_FILES = new Set<string>([LINE_ICONS.weapon.src, LINE_ICONS.warrior.src]);

/**
 * A line of Tim's as it is drawn: its words, with the small card icons a line
 * can carry (LINE_ICONS) drawn where their characters are. `unseen` is for the
 * part of a line he has not said yet, which takes its room and shows nothing.
 */
export function speechLine(text: string, unseen = false): ReactNode[] {
  return text.split(ICON_CHARS).map((part, i) => {
    const icon = ICONS.find((x) => x.char === part);
    if (!icon) return part;
    const draw = CLASS_ICON_FILES.has(icon.src) ? CLASS_ICON : TYPE_ICON;
    return (
      <img
        key={i}
        src={icon.src}
        alt={unseen ? '' : icon.alt}
        draggable={false}
        style={{
          display: 'inline-block',
          height: `${draw.height}em`,
          width: 'auto',
          // Its room is kept before the file has loaded, so the words after
          // it do not move over when it does.
          aspectRatio: draw.shape,
          margin: '0 1px',
          verticalAlign: `${-draw.drop}em`,
          visibility: unseen ? 'hidden' : undefined,
        }}
      />
    );
  });
}

/** The empty box bananas fall in (useTimTease's `layer`), the size of his whole drawing. */
const WHOLE: CSSProperties = { position: 'absolute', inset: 0, pointerEvents: 'none' };
/** The same box on a phone, laid around the head: most of the drawing is not there. */
const AROUND_HEAD: CSSProperties = {
  position: 'absolute',
  left: `${(-HEAD_ART.left / HEAD_ART.width) * 100}%`,
  top: `${(-HEAD_ART.top / HEAD_ART.height) * 100}%`,
  width: `${(ART_SIZE / HEAD_ART.width) * 100}%`,
  aspectRatio: '1',
  pointerEvents: 'none',
};

/** Tapping him fast must not zoom the page on a phone. */
const SEAT: CSSProperties = { flexShrink: 0, pointerEvents: 'auto', touchAction: 'manipulation' };

/**
 * Where Tim sits beside his balloon. Give it a BaboonyTim of TIM_PX: the
 * sitting figure, which sits straight on the table, or on a phone the head,
 * which goes in a round frame. `bananaLayer` is useTimTease's `layer`.
 */
export function TimSeat({
  compact,
  bananaLayer,
  children,
}: {
  compact: boolean;
  bananaLayer?: RefObject<HTMLSpanElement | null>;
  children: ReactNode;
}) {
  if (!compact) {
    return (
      <span data-tim-seat style={{ ...SEAT, position: 'relative', display: 'block', filter: HALO }}>
        {children}
        <span ref={bananaLayer} aria-hidden style={WHOLE} />
      </span>
    );
  }
  // The head is drawn down to the shoulders and stops, so the lower half of
  // the frame trims it. The upper half is open: his hair and ears stand out
  // over the ring.
  return (
    <span data-tim-seat style={{ ...SEAT, position: 'relative', display: 'block', width: DISC_PX, height: DISC_PX }}>
      <span
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          boxSizing: 'border-box',
          borderRadius: '50%',
          background: INK,
          border: `${RING_PX}px solid var(--gf-accent)`,
          boxShadow: '0 6px 12px rgba(0, 0, 0, 0.5)',
        }}
      />
      <span
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          clipPath: DISC_CLIP,
        }}
      >
        {children}
      </span>
      {/* Laid out as the head is, but outside its frame, which would cut the bananas off. */}
      <span
        aria-hidden
        style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', pointerEvents: 'none' }}
      >
        <span
          style={{
            position: 'relative',
            flexShrink: 0,
            width: TIM_PX.head,
            aspectRatio: `${FRAME_SIZE.head.width} / ${FRAME_SIZE.head.height}`,
          }}
        >
          <span ref={bananaLayer} style={AROUND_HEAD} />
        </span>
      </span>
    </span>
  );
}

/**
 * A speech balloon with its tail towards Tim, who is on `side` of it. Each
 * time `popKey` changes (a new line) the balloon pops out from its tail.
 */
export function SpeechBalloon({
  side = 'left',
  compact,
  popKey,
  hidden = false,
  children,
}: {
  side?: SpeechSide;
  compact: boolean;
  popKey?: string;
  /** Out of sight, with its room kept, so Tim does not move over. */
  hidden?: boolean;
  children: ReactNode;
}) {
  const variant = compact ? 'head' : 'body';
  const tail = TAILS[variant];
  const ref = useRef<HTMLDivElement | null>(null);
  const moving = !usePrefersReducedMotion();

  useEffect(() => {
    if (!moving || popKey === undefined) return;
    const pop = ref.current?.animate?.(
      [
        { transform: 'scale(0.92)', opacity: 0.5 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 160, easing: 'ease-out' },
    );
    return () => pop?.cancel();
  }, [moving, popKey]);

  return (
    <div
      ref={ref}
      style={{
        position: 'relative',
        visibility: hidden ? 'hidden' : undefined,
        transformOrigin: side === 'left' ? '0 50%' : '100% 50%',
        boxSizing: 'border-box',
        minWidth: 0,
        minHeight: MIN_BALLOON_PX[variant],
        display: 'flex',
        flexDirection: compact ? 'row' : 'column',
        alignItems: compact ? 'center' : 'stretch',
        justifyContent: 'center',
        gap: compact ? 8 : 10,
        padding: compact ? '4px 10px' : '12px 16px',
        background: PAPER,
        border: `${LINE_PX}px solid ${INK}`,
        borderRadius: compact ? 14 : 18,
        // One shadow for the balloon and its tail together.
        filter: 'drop-shadow(0 6px 12px rgba(0, 0, 0, 0.5))',
        pointerEvents: 'auto',
      }}
    >
      <svg
        aria-hidden
        width={tail.width}
        height={tail.height}
        viewBox={`0 0 ${tail.width} ${tail.height}`}
        style={{
          position: 'absolute',
          top: `calc(50% - ${tail.height / 2}px)`,
          [side]: -(tail.width - LINE_PX),
          transform: side === 'right' ? 'scaleX(-1)' : undefined,
          overflow: 'visible',
        }}
      >
        <path d={tail.fill} fill={PAPER} />
        <path d={tail.line} fill="none" stroke={INK} strokeWidth={LINE_PX} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The bubble on the play table
// ---------------------------------------------------------------------------

export interface TutorBubbleProps {
  /** What Tim says. One or two short sentences. */
  text: string;
  /** Default `happy`. */
  mood?: TimMood;
  /**
   * A small line under the words, for a gesture a mouse and a touch screen
   * do differently (a line itself never names one). `card-menu`: how to open
   * a card's menu.
   */
  hint?: 'card-menu' | 'game-actions' | null;
  /** Page rect of the card, zone or control this bubble points at. The bubble never covers it. */
  targetRect?: Rect | null;
  /** Page rects the bubble must also keep off: the learner's hand, the open battle zone. */
  avoidRects?: Rect[];
  /**
   * The straight ways each card the learner may move can be dragged to each
   * place it may go (dragWays in tutorBubblePlacement). The bubble leaves a
   * way of each clear when it can.
   */
  ways?: Rect[][][];
  /**
   * The page rect the bubble may use. Default: the whole viewport below the
   * turn bar. Pass the table's own rect when a side panel is open.
   */
  bounds?: Rect | null;
  /** `say` steps pass this and get a Next button. `do` steps leave it out. */
  onNext?: () => void;
  /** Default "Next". */
  nextLabel?: string;
  /**
   * This line gets its Next button in a moment (an opponent's line, once
   * their cards have landed). The button's room is kept from the first word,
   * so the words do not move over when it comes.
   */
  nextComing?: boolean;
  /**
   * The lesson is about to move on by itself and there is nothing to press
   * (the opponent is still playing, or their line is being left up to be
   * read): three quiet dots show where the Next button would be, from the
   * line's first word, so the learner is not left hunting for a button.
   */
  waiting?: boolean;
  /**
   * A card is being dragged, or the table is still moving (a card just let
   * go, cards going home after a battle). He keeps the place he has for the
   * line he is saying, whatever moves under him, and steps clear once it is
   * over.
   */
  frozen?: boolean;
  /**
   * A card is held on the table. He is seen through, so a card dragged under
   * him is not lost from sight. A quick press and release does not show: the
   * fade starts a moment after the press.
   */
  faded?: boolean;
  /** Given, the balloon has a quiet Back control: a look at the line before this one. */
  onBack?: () => void;
  /**
   * A new value says the line afresh: the text types out again, even when it
   * is the same text as before.
   */
  sayKey?: string;
  /** A line he has said before: all of it shows at once, with no typing. */
  said?: boolean;
  /**
   * Called once for each line (each `sayKey` and text) when all of it is on
   * show: typed out, skipped to the end with a press, or shown at once.
   */
  onSaid?: () => void;
  /**
   * How Tim takes the line: `cheer` when the learner has just done what was
   * asked, `oops` when a move was refused. Left out, he gives a small pop, as
   * he does for every new line.
   */
  reaction?: 'cheer' | 'oops';
  /**
   * For the one moment the table puts a full-screen sheet up (the soul
   * chooser on a phone): sit above it, and squeeze into whatever strip it
   * leaves. `zIndex` defaults to TUTOR_BUBBLE_Z; `margin` and `clearance` to
   * the placement's own defaults (see tutorBubblePlacement).
   */
  zIndex?: number;
  margin?: number;
  clearance?: number;
  /**
   * The battle zone is open, or about to be. He takes one seat for the whole
   * battle (see timSeat): one glide in, one glide out, and in between only
   * the ring and his arm go from thing to thing. Default false.
   */
  battleOpen?: boolean;
  /** The strip under the battle zone, down to the learner's hand: where that seat is. */
  battleRoom?: Rect | null;
  /**
   * Page rects of the cards on the learner's side that this line has no use
   * for. Kept off like the rest, but with no clear room under the battle
   * zone his seat for the battle may cover one (see timSeat).
   */
  idleRects?: Rect[];
  /**
   * The opponent is about to act and he has nothing to say: he sits where he
   * is, with no balloon. `text` and `sayKey` are still those of the line he
   * said last, so the box keeps its size and he his place.
   */
  quiet?: boolean;
  /** This line is the first after such a wait: he says it from where he sits, if he can. */
  keepSeat?: boolean;
  /**
   * What he points at may be partly under his seat for a battle: a whole zone
   * that he sits in (its cards are in `avoidRects`), or on touch a card that
   * has been tapped, which is drawn lifted under the bar of places.
   */
  sitsOnTarget?: boolean;
}

/**
 * How many characters of the line he has said so far, and whether that is all
 * of it. A new `sayKey` or new text starts again from nothing; `started` is
 * false while he is not on screen yet, and the line waits for him.
 */
function useTypedText(text: string, sayKey: string, started: boolean, instant: boolean) {
  const line = `${sayKey}\n${text}`;
  const [count, setCount] = useState(0);
  const [typing, setTyping] = useState(line);
  if (typing !== line) {
    setTyping(line);
    setCount(0);
  }
  const done = instant || count >= text.length;

  // The same plan times Tim's mouth and his bob, so the words appear as he says them.
  useEffect(() => {
    if (done || !started) return;
    const plan = planSpeech(text);
    const start = performance.now();
    const id = setInterval(() => setCount(charsShownAt(plan, performance.now() - start)), TYPE_MS);
    return () => clearInterval(id);
  }, [done, started, line, text]);

  return { count: done ? text.length : count, done, finish: () => setCount(text.length) };
}

/**
 * Baboony Tim talking: a DOM overlay for the play table. He sits on the table
 * beside a speech balloon whose tail comes from him. He and the balloon are
 * one box, with the table showing between them: the box measures itself and
 * picks a spot clear of what it is pointing at (see tutorBubblePlacement).
 *
 * He is never seen arriving. The box stays out of sight until it has its own
 * size, then it is simply there, and the line starts. From then on he stays in
 * view: while he has nothing to say (`quiet`) only his balloon is gone. For a
 * battle, and for the line after such a wait, he keeps his seat, and a move
 * he does have to make is a glide (see timSeat). Any other line is said
 * beside what it points at: a move that is mostly up or down is a short glide
 * and a hop across the table is instant (see timGlide). The caller gives him a
 * line only once the table under him is at rest (see lineHold).
 */
export default function TutorBubble({
  text,
  mood = 'happy',
  hint = null,
  targetRect = null,
  avoidRects,
  ways,
  bounds = null,
  onNext,
  nextLabel = 'Next',
  nextComing = false,
  waiting = false,
  frozen = false,
  faded = false,
  onBack,
  sayKey = '',
  said = false,
  onSaid,
  reaction,
  zIndex = TUTOR_BUBBLE_Z,
  margin,
  clearance,
  battleOpen = false,
  battleRoom = null,
  idleRects,
  quiet = false,
  keepSeat = false,
  sitsOnTarget = false,
}: TutorBubbleProps) {
  const reducedMotion = usePrefersReducedMotion();
  const isTouch = useInputMode() === 'touch';

  const ref = useRef<HTMLDivElement | null>(null);
  const line = `${sayKey}\n${text}`;
  /** On a phone, the line whose rows are set closer together (see `tooTall`). */
  const [closeLine, setCloseLine] = useState('');
  const close = closeLine === line;
  /** The box as last measured, and what was in it: the line, and how its rows were set. */
  const [size, setSize] = useState<{ width: number; height: number; of: string } | null>(null);
  const drawn = close ? `${line}\nclose` : line;
  const viewport = useViewportSize();
  const [nextHover, setNextHover] = useState(false);
  const [backHover, setBackHover] = useState(false);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const next = { width: el.offsetWidth, height: el.offsetHeight, of: drawn };
    setSize((prev) => (prev && prev.width === next.width && prev.height === next.height && prev.of === drawn ? prev : next));
  }, [drawn]);
  // A new line can make the box a new size. It is measured before that line
  // is painted, so the box is never seen at its old place in its new size.
  useLayoutEffect(measure);
  // And whenever it changes size by itself (the window, a font arriving).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  const compact = viewport ? isCompactViewport(viewport.width, viewport.height) : false;
  const viewportWidth = viewport?.width;
  const viewportHeight = viewport?.height;
  const area: Rect | null = useMemo(
    () =>
      bounds ??
      (viewportWidth !== undefined && viewportHeight !== undefined
        ? { left: 0, top: TURN_BAR_PX, width: viewportWidth, height: viewportHeight - TURN_BAR_PX }
        : null),
    [bounds, viewportWidth, viewportHeight],
  );
  const timWidth = compact ? DISC_PX : TIM_PX.body;

  // He sits right beside what he points at, and stays where he is for a line
  // that points at nothing (see tutorBubblePlacement). Worked out again only
  // when something it depends on has moved, not on every letter typed.
  // `placedRef` is where he was last seen: until he has been seen there is
  // nowhere to stay, and every answer is the best spot outright.
  //
  // Once he has a place for a line he holds it. What he is asked to do is one
  // `occasion`: the line, the size it makes the box (a new line is first
  // drawn at the old line's size, and that is not yet its place), whether it
  // points at something, and whether a card may be moved. Within one, only a
  // box that comes well under him moves him (`held`, see placeTutorBubble),
  // so a card that grows a pixel under the mouse does not. And while `frozen`
  // nothing at all moves him off the place he has for the line: he never
  // steps into the way of a card being dragged, and a card that has just been
  // let go (its ring gone, its way closed) does not send him across the table
  // a moment before the next line does.
  const placedRef = useRef<{
    left: number; top: number; line: string; occasion: string; under: number; place: BubblePlacement;
    /** Where he himself sits in it, how wide the box is drawn, and whether he kept his seat for the line. */
    seat: Seat; width: number; seated: boolean;
    /** It is the seat he took for a battle: he has not left it since. */
    battle: boolean;
  } | null>(null);
  // A line he began from his seat is finished from it, also when the battle closes under it.
  const seated = battleOpen || keepSeat || (placedRef.current?.line === line && placedRef.current.seated);
  /** In his seat for a battle, or on his way to it. */
  const inBattle = seated && (battleOpen || placedRef.current?.battle === true);
  // On a phone a line of four rows is taller than the strip he sits in for a
  // battle, and would end over the battle's totals and on the cards in the
  // hand. Its rows are set closer, and it fits. Once per line, before it is
  // painted, and not for the line that is up as the zone opens.
  const measured = size?.of === drawn;
  const tooTall =
    compact && inBattle && !close && measured && battleRoom !== null && size.height > battleRoom.height &&
    (placedRef.current?.line !== line || placedRef.current.battle);
  useLayoutEffect(() => {
    if (tooTall) setCloseLine(line);
  });
  /** Which width this line's box has settled on, if it has (see below, where `far` is worked out). */
  const [shaped, setShaped] = useState<{ line: string; shape: 'narrow' | 'wide' } | null>(null);
  const shape = shaped?.line === line ? shaped.shape : 'untried';
  const narrow = !compact && !seated && shape === 'narrow';
  const occasion =[line, size?.width, size?.height, targetRect ? 'target' : '', ways?.length ? 'lanes' : ''].join('\n');
  const placement = useMemo(
    (): BubblePlacement | SeatPlacement | null => {
      const placed = placedRef.current;
      // It is his seat that is held, not the box's corner: losing its Next
      // button can make the box a row taller. Nor does he leave a seat for a
      // line until its box has been measured: the first time round it is
      // still as big as the line before made it.
      if (placed !== null && (placed.line === line ? frozen || quiet : seated && (!measured || tooTall))) {
        return size ? { ...placed.place, spot: 'stay', ...cornerOf(boxAtSeat(placed.seat, size, timWidth)) } : placed.place;
      }
      const same = placed !== null && placed.occasion === occasion;
      if (seated && size && area) {
        return placeSeat({
          bounds: area,
          size,
          timWidth,
          compact,
          // Coming into a battle he takes a seat for it; in one he has his.
          seat: placed && (placed.battle || !battleOpen) ? placed.seat : null,
          room: battleOpen ? battleRoom : null,
          target: sitsOnTarget ? null : targetRect,
          avoid: [...(avoidRects ?? []), ...(inBattle ? [] : idleRects ?? [])],
          idle: inBattle ? idleRects : undefined,
          // A phone's cards are tapped, not dragged.
          ways: compact ? undefined : ways,
          // After a wait outside a battle, it is for this one line.
          shapes: inBattle ? SEAT_SHAPES[compact ? 'head' : 'body'] : [{ width: size.width, heights: [size.height] }],
          margin,
          clearance,
          held: same ? placed.under : null,
        });
      }
      return size && area
        ? placeTutorBubble({
            bounds: area,
            bubble: size,
            target: targetRect,
            avoid: [...(avoidRects ?? []), ...(idleRects ?? [])],
            ways,
            margin,
            clearance,
            timWidth,
            timSide: compact ? 'left' : 'near',
            // Out of a battle, a line that points at nothing leaves him in his seat.
            previous: placed?.battle ? boxAtSeat(placed.seat, size, timWidth) : placed,
            held: same ? placed.under : null,
          })
        : null;
    },
    [
      size, area, targetRect, avoidRects, ways, margin, clearance, timWidth, compact, line, occasion, frozen,
      quiet, seated, inBattle, battleOpen, battleRoom, idleRects, sitsOnTarget, measured, tooTall,
    ],
  );
  const visible = placement !== null;
  /** How wide the box may be drawn. In his seat for a battle, as wide as the seat was taken for. */
  const drawnWidth = inBattle
    ? (placement && 'width' in placement ? placement.width : null) ?? placedRef.current?.width ?? WIDE_PX
    : narrow ? NARROW_PX : WIDE_PX;

  // A line about a card should be said beside it, and for a card in the hand
  // that is where the site owner wants him (2026-11-28). With cards lying in
  // the learner's territory the full-width box may fit nowhere near, and he
  // would go to the far end of the table. A narrower, taller box often does
  // fit: so when the full-width place is far from its target the narrow box
  // is tried, once per line, and kept only if it brings him near. All of it
  // happens before the line is painted.
  const boxWidth = viewportWidth === undefined ? null : Math.min(narrow ? NARROW_PX : WIDE_PX, viewportWidth - 24);
  const far =
    placement !== null && size !== null && targetRect !== null &&
    gapTo({ left: placement.left, top: placement.top, ...size }, targetRect) > FAR_PX;
  useLayoutEffect(() => {
    const el = ref.current;
    // Only once the box has been measured at the width it is drawn at.
    if (seated || compact || frozen || !el || !size || size.width !== boxWidth || size.height !== el.offsetHeight) return;
    if (shape === 'untried' && far) setShaped({ line, shape: 'narrow' });
    else if (shape === 'narrow' && far) setShaped({ line, shape: 'wide' });
  });

  // The line starts when he is there to say it.
  const { count, done, finish } = useTypedText(text, sayKey, visible, reducedMotion || said || quiet);
  const onSaidRef = useRef(onSaid);
  onSaidRef.current = onSaid;
  const reportedLine = useRef('');
  useEffect(() => {
    if (!done || !visible || reportedLine.current === line) return;
    reportedLine.current = line;
    onSaidRef.current?.();
  }, [done, visible, line]);
  // A new line, or the same one said again: his pop, and the balloon's.
  const lineKey = visible ? line : '';
  // Taps on him: faces, then bananas.
  const tim = useTimTease(compact ? 'head' : 'body', lineKey);

  // Kept once it is on screen, not while rendering: React can render a line
  // twice before showing it, and the second time round its own new place
  // must not pass for where he already was (a hop across the table would
  // then be eased like a nudge, and he would be seen sliding).
  // `easedRef`: a move to this line's place is a glide however far it takes
  // him. So it is for every line he says from his seat, and for the one that
  // takes him out of his seat for a battle. A line can be placed twice before
  // it is painted, so it is kept for the line.
  const easedRef = useRef(false);
  useLayoutEffect(() => {
    if (!placement || !size) return;
    const was = placedRef.current;
    if (seated && was && was.line !== line && (!measured || tooTall)) return;
    const sitsAt: BubbleSide = compact ? 'left' : placement.side ?? sideRef.current;
    const box = { left: placement.left, top: placement.top, ...size };
    const kept = 'seat' in placement;
    const holding = was?.line === line && (frozen || quiet);
    easedRef.current = seated || was?.battle === true || (was?.line === line && easedRef.current);
    placedRef.current = {
      left: placement.left, top: placement.top, line, occasion, under: placement.under, place: placement,
      seat: kept ? placement.seat : was && placement.spot === 'stay' && was.battle ? was.seat : seatIn(box, sitsAt, timWidth),
      width: drawnWidth,
      seated,
      // A line that is only being held has taken no seat: the zone opens
      // under the line before the one that takes it.
      battle: (battleOpen && kept && !holding) || (was?.battle === true && placement.spot === 'stay'),
    };
  });

  // The sitting figure points with a whole arm, so he sits at the end of the
  // box nearer the target and points away from his own words; the balloon is
  // behind him. He stays at that end through lines that point at nothing.
  // The box is the same size either way, so this never moves the box. The
  // head has no arm: it keeps to the left.
  const sideRef = useRef<SpeechSide>('left');
  if (placement?.side) sideRef.current = placement.side;
  const side: SpeechSide = compact ? 'left' : sideRef.current;

  // He points once he has finished talking: the pointing pose has one mouth.
  // The drawn arm reaches to the viewer's right; it is mirrored for a target
  // on his other side.
  // While he is being teased his arm comes down: the pointing pose has one face.
  // The same for a question he asks: it keeps its questioning look.
  const pointing = Boolean(targetRect) && done && !quiet && !tim.teased && !keepsQuestionFace(mood, text);
  const timCentre = placement && size ? (side === 'left' ? placement.left + timWidth / 2 : placement.left + size.width - timWidth / 2) : 0;
  const targetIsLeft = targetRect && placement ? targetRect.left + targetRect.width / 2 < timCentre : false;

  // Where Tim was in the last frame drawn, part way through a glide included.
  const drawnAt = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!visible) return;
    let frame = requestAnimationFrame(function note() {
      const seat = ref.current?.querySelector('[data-tim-seat]')?.getBoundingClientRect();
      if (seat) drawnAt.current = { x: seat.left + seat.width / 2, y: seat.top + seat.height / 2 };
      frame = requestAnimationFrame(note);
    });
    return () => {
      cancelAnimationFrame(frame);
      drawnAt.current = null;
    };
  }, [visible]);

  // When he is put somewhere new, he glides there from where he was drawn. It
  // is read off the page after layout, so the end he sits at and the box's
  // height count too. A line can be placed twice before it is painted (the box
  // is measured, then moved): the second glide starts where the first did.
  const goingTo = useRef<{ x: number; y: number } | null>(null);
  const glideRef = useRef<Animation | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const seat = el?.querySelector<HTMLElement>('[data-tim-seat]');
    if (!el || !seat || !visible) return;
    const to = {
      x: el.offsetLeft + seat.offsetLeft + seat.offsetWidth / 2,
      y: el.offsetTop + seat.offsetTop + seat.offsetHeight / 2,
    };
    // A pixel is only the box's size being rounded.
    const going = goingTo.current;
    if (going && Math.abs(going.x - to.x) <= 1.5 && Math.abs(going.y - to.y) <= 1.5) return;
    goingTo.current = to;
    glideRef.current?.cancel();
    const from = drawnAt.current && !reducedMotion ? timGlide(drawnAt.current, to, easedRef.current) : null;
    glideRef.current = from
      ? el.animate?.(
          [{ transform: `translate(${from.x}px, ${from.y}px)` }, { transform: 'none' }],
          { duration: Math.min(GLIDE_MAX_MS, GLIDE_MS + Math.hypot(from.x, from.y) * GLIDE_MS_PER_PX), easing: 'ease-in-out' },
        ) ?? null
      : null;
  });

  const handleNext = () => {
    if (!done) finish();
    else onNext?.();
  };

  // The arrow keys press the same two buttons, through the same handlers.
  // Right is Next, Left is Back. The latest handlers are kept in a ref, so the
  // listener is put up once.
  const keyRef = useRef({ handleNext, onNext, onBack, nextLabel });
  keyRef.current = { handleNext, onNext, onBack, nextLabel };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { handleNext: next, onNext: canNext, onBack: back, nextLabel: label } = keyRef.current;
      const action = lessonArrowKey(e, {
        canNext: !!canNext,
        canBack: !!back,
        nextRestarts: label === 'Restart',
        inField: isFieldTarget(e.target as HTMLElement | null),
        overlayOpen: document.querySelector(OVERLAY_SELECTOR) !== null,
        // The toast's own listener runs first and swallows its keys; this is
        // the same answer for a toast that has not handled this one.
        toastActive: e.defaultPrevented || hasActiveToastNav(),
      });
      if (!action) return;
      e.preventDefault();
      if (action === 'next') next();
      else back?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const controlText: CSSProperties = {
    fontFamily: 'var(--font-cinzel), Georgia, serif',
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    whiteSpace: 'nowrap',
    cursor: 'pointer',
  };

  // Quiet: no fill, the words' own colour, and on a phone the arrow alone.
  const back = onBack && (
    <button
      type="button"
      data-lesson-back
      aria-keyshortcuts="ArrowLeft"
      aria-label="Back to the line before"
      onClick={(e) => {
        e.stopPropagation();
        onBack();
      }}
      onMouseEnter={() => setBackHover(true)}
      onMouseLeave={() => setBackHover(false)}
      style={{
        ...controlText,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        flexShrink: 0,
        // On a phone it fills the start of the balloon, as Next fills the end.
        margin: compact ? '0 -4px 0 -6px' : '0 0 0 -6px',
        padding: compact ? 0 : '0 6px',
        minWidth: compact ? 32 : undefined,
        minHeight: isTouch || compact ? 44 : 32,
        border: 'none',
        borderRadius: 6,
        background: 'none',
        color: WORDS,
        opacity: backHover ? 1 : 0.6,
        fontSize: 12,
        transition: 'opacity 0.14s',
      }}
    >
      <svg aria-hidden width="7" height="12" viewBox="0 0 7 12" fill="none">
        <path d="M6 1L1 6L6 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {!compact && 'Back'}
    </button>
  );

  // The end of the balloon: the Next button, or the room kept for one that
  // is coming, or nothing. All three are one size, so the words never move
  // over when one gives way to another.
  const endBox: CSSProperties = {
    ...controlText,
    alignSelf: 'center',
    flexShrink: 0,
    // On a phone it fills the end of the balloon.
    marginRight: compact ? -4 : undefined,
    marginLeft: 'auto',
    padding: '6px 16px',
    minHeight: isTouch || compact ? 44 : 32,
    borderRadius: compact ? 8 : 6,
    border: 'none',
    fontSize: compact ? 13 : 14,
  };
  // Nothing to press: the lesson moves on by itself in a moment.
  const dots = waiting && !onNext && (
    <span data-lesson-waiting aria-hidden style={{ display: 'inline-flex', gap: 4 }}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{
            width: 5,
            height: 5,
            borderRadius: '50%',
            background: WORDS,
            // Still, and plainly three dots, when motion is turned down.
            opacity: reducedMotion ? 0.6 : 0.2,
            animation: reducedMotion ? undefined : `lesson-wait-dot 1.3s ease-in-out ${i * 0.2}s infinite`,
          }}
        />
      ))}
    </span>
  );
  const end = onNext ? (
    <button
      type="button"
      data-lesson-next
      aria-keyshortcuts={nextLabel === 'Restart' ? undefined : 'ArrowRight'}
      onClick={(e) => {
        e.stopPropagation();
        handleNext();
      }}
      onMouseEnter={() => setNextHover(true)}
      onMouseLeave={() => setNextHover(false)}
      style={{ ...endBox, background: nextHover ? 'var(--gf-border-dim)' : WORDS, color: PAPER, transition: 'background 0.14s' }}
    >
      {nextLabel}
    </button>
  ) : nextComing ? (
    <span style={{ ...endBox, cursor: undefined, position: 'relative', display: 'flex', alignItems: 'center' }}>
      <span style={{ visibility: 'hidden' }}>{nextLabel}</span>
      {dots && <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{dots}</span>}
    </span>
  ) : dots ? (
    <span
      style={{
        alignSelf: 'center',
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        marginLeft: 'auto',
        padding: compact ? '0 2px 0 4px' : '0 6px',
        minHeight: compact ? undefined : isTouch ? 44 : 32,
      }}
    >
      {dots}
    </span>
  ) : null;

  return (
    <div
      ref={ref}
      role="status"
      data-lesson-bubble={placement?.spot ?? ''}
      // A press on the balloon (Back, Next, or skipping his typing) is not a
      // press outside a window the lesson has open.
      data-modal-keep-open
      onClick={done ? undefined : finish}
      style={{
        ...speechRow(compact, side),
        position: 'fixed',
        left: placement?.left,
        top: placement?.top,
        visibility: visible ? 'visible' : 'hidden',
        zIndex,
        boxSizing: 'border-box',
        // On a desktop the box is always full width, so Tim keeps his place
        // from line to line and only the balloon changes size. On a phone the
        // table has little room: a short line gets a short box.
        width: compact ? 'max-content' : `min(${drawnWidth}px, calc(100vw - 24px))`,
        maxWidth: `min(${drawnWidth}px, calc(100vw - 24px))`,
        // The table shows around him and the balloon, and can be used there.
        pointerEvents: 'none',
        opacity: faded ? FADED_OPACITY : 1,
        // Out a moment after the press, back at once when the card is let go.
        transition: faded ? 'opacity 0.15s ease-out 0.12s' : 'opacity 0.12s ease-out',
      }}
    >
      {dots && !reducedMotion && <style>{WAIT_CSS}</style>}
      <TimSeat compact={compact} bananaLayer={tim.layer}>
        <BaboonyTim
          variant={compact ? 'head' : 'body'}
          mood={tim.angry ? 'angry' : mood}
          funnyFace={tim.funnyFace}
          onTap={tim.onTap}
          talking={visible && !done}
          saying={text}
          {...tim.gestureFor(reaction ?? 'pop')}
          pointing={pointing}
          flip={pointing && targetIsLeft}
          size={compact ? TIM_PX.head : TIM_PX.body}
        />
      </TimSeat>

      <SpeechBalloon side={side} compact={compact} popKey={lineKey} hidden={quiet}>
        {compact && back}
        <p style={{ ...speechText(compact), ...(close ? { lineHeight: CLOSE_ROWS } : {}), position: 'relative', flex: compact ? 1 : undefined }}>
          {/* For a screen reader the line is all there from the start. */}
          <span className="sr-only">{text.replace(EVERY_ICON_CHAR, '')}</span>
          {/* One layout of the whole line, with the part he has not said yet
              taking its room unseen: a half-typed word is already on the row
              it will end up on, so no word changes row as he says it. */}
          <span aria-hidden>
            {speechLine(text.slice(0, count))}
            {count < text.length && <span style={{ visibility: 'hidden' }}>{speechLine(text.slice(count), true)}</span>}
          </span>
          {/* Shown once he has said the line; its room is kept from the start,
              so the balloon does not grow when it comes. */}
          {/* `game-actions`: on a phone the game buttons are folded away; with
              a mouse they are on screen, so there is nothing to say. */}
          {(hint === 'card-menu' || (hint === 'game-actions' && isTouch)) && (
            <span
              data-lesson-hint
              style={{
                display: 'block',
                marginTop: compact ? 2 : 4,
                fontSize: compact ? 13 : 14,
                lineHeight: 1.3,
                opacity: 0.7,
                visibility: done ? 'visible' : 'hidden',
              }}
            >
              {hint === 'game-actions'
                ? 'Tap ˄ at the bottom left to open the game buttons.'
                : isTouch ? 'Press and hold the card to open its menu.' : 'Right-click the card to open its menu.'}
            </span>
          )}
        </p>
        {compact
          ? end
          : (back || end) && (
              <div style={{ display: 'flex', alignItems: 'center' }}>
                {back}
                {end}
              </div>
            )}
      </SpeechBalloon>
    </div>
  );
}
