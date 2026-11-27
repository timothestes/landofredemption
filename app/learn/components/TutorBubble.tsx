'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useInputMode } from '@/app/shared/hooks/useInputMode';
import { LINE_ICONS } from '../lessons/types';
import BaboonyTim, { type TimMood } from './BaboonyTim';
import { charsShownAt, planSpeech } from './baboonyTimMotion';
import { isCompactViewport, placeTutorBubble, type Rect } from './tutorBubblePlacement';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';
import { useViewportSize } from './useViewportSize';

/** Above the table, its toasts and banners (800); below its result modal (900) and dialogs (1000). */
export const TUTOR_BUBBLE_Z = 850;

/** The play table's turn bar, which the bubble sits under when no `bounds` is given. */
const TURN_BAR_PX = 48;

/** The text on screen is brought up to date this often. How fast it appears is in planSpeech. */
const TYPE_MS = 60;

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

/**
 * A line of Tim's as it is drawn: its words, with the small card icons a line
 * can carry (LINE_ICONS) drawn where their characters are. `unseen` is for the
 * copy of the line that only holds the balloon's size.
 */
export function speechLine(text: string, unseen = false): ReactNode[] {
  return text.split(ICON_CHARS).map((part, i) => {
    const icon = ICONS.find((x) => x.char === part);
    if (!icon) return part;
    return (
      <img
        key={i}
        src={icon.src}
        alt={unseen ? '' : icon.alt}
        draggable={false}
        style={{
          display: 'inline-block',
          height: '1.15em',
          width: 'auto',
          margin: '0 1px',
          verticalAlign: '-0.22em',
          visibility: unseen ? 'hidden' : undefined,
        }}
      />
    );
  });
}

/**
 * Where Tim sits beside his balloon. Give it a BaboonyTim of TIM_PX: the
 * sitting figure, which sits straight on the table, or on a phone the head,
 * which goes in a round frame.
 */
export function TimSeat({ compact, children }: { compact: boolean; children: ReactNode }) {
  if (!compact) {
    return <span style={{ display: 'block', flexShrink: 0, pointerEvents: 'auto', filter: HALO }}>{children}</span>;
  }
  // The head is drawn down to the shoulders and stops, so the lower half of
  // the frame trims it. The upper half is open: his hair and ears stand out
  // over the ring.
  return (
    <span style={{ position: 'relative', display: 'block', flexShrink: 0, width: DISC_PX, height: DISC_PX, pointerEvents: 'auto' }}>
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
  children,
}: {
  side?: SpeechSide;
  compact: boolean;
  popKey?: string;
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
  /** Page rect of the card, zone or control this bubble points at. The bubble never covers it. */
  targetRect?: Rect | null;
  /** Page rects the bubble must also keep off: the learner's hand, the open battle zone. */
  avoidRects?: Rect[];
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
}

/** The text so far, and whether all of it is showing. */
function useTypedText(text: string, instant: boolean) {
  const [count, setCount] = useState(0);
  const [typing, setTyping] = useState(text);
  if (typing !== text) {
    setTyping(text);
    setCount(0);
  }
  const done = instant || count >= text.length;

  // The same plan times Tim's mouth and his bob, so the words appear as he says them.
  useEffect(() => {
    if (done) return;
    const plan = planSpeech(text);
    const start = performance.now();
    const id = setInterval(() => setCount(charsShownAt(plan, performance.now() - start)), TYPE_MS);
    return () => clearInterval(id);
  }, [done, text]);

  return { shown: done ? text : text.slice(0, count), done, finish: () => setCount(text.length) };
}

/**
 * Baboony Tim talking: a DOM overlay for the play table. He sits on the table
 * beside a speech balloon whose tail comes from him. He and the balloon are
 * one box, with the table showing between them: the box measures itself and
 * picks a spot clear of what it is pointing at (see tutorBubblePlacement). To
 * say the same line twice in a row, give it a new `key` so the text types out
 * again.
 */
export default function TutorBubble({
  text,
  mood = 'happy',
  targetRect = null,
  avoidRects,
  bounds = null,
  onNext,
  nextLabel = 'Next',
  reaction,
  zIndex = TUTOR_BUBBLE_Z,
  margin,
  clearance,
}: TutorBubbleProps) {
  const reducedMotion = usePrefersReducedMotion();
  const isTouch = useInputMode() === 'touch';
  const { shown, done, finish } = useTypedText(text, reducedMotion);

  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const viewport = useViewportSize();
  const [nextHover, setNextHover] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const next = { width: el.offsetWidth, height: el.offsetHeight };
      setSize((prev) => (prev && prev.width === next.width && prev.height === next.height ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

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
  const placedRef = useRef<{ left: number; top: number } | null>(null);
  const placement = useMemo(
    () =>
      size && area
        ? placeTutorBubble({
            bounds: area,
            bubble: size,
            target: targetRect,
            avoid: avoidRects ?? [],
            margin,
            clearance,
            timWidth,
            timSide: compact ? 'left' : 'near',
            previous: placedRef.current,
          })
        : null,
    [size, area, targetRect, avoidRects, margin, clearance, timWidth, compact],
  );
  if (placement) placedRef.current = { left: placement.left, top: placement.top };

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
  const pointing = Boolean(targetRect) && done;
  const timCentre = placement && size ? (side === 'left' ? placement.left + timWidth / 2 : placement.left + size.width - timWidth / 2) : 0;
  const targetIsLeft = targetRect && placement ? targetRect.left + targetRect.width / 2 < timCentre : false;

  const handleNext = () => {
    if (!done) finish();
    else onNext?.();
  };

  return (
    <div
      ref={ref}
      role="status"
      data-lesson-bubble={placement?.spot ?? ''}
      onClick={done ? undefined : finish}
      style={{
        ...speechRow(compact, side),
        position: 'fixed',
        left: placement?.left,
        top: placement?.top,
        visibility: placement ? 'visible' : 'hidden',
        zIndex,
        boxSizing: 'border-box',
        // On a desktop the box is always full width, so Tim keeps his place
        // from line to line and only the balloon changes size. On a phone the
        // table has little room: a short line gets a short box.
        width: compact ? 'max-content' : 'min(500px, calc(100vw - 24px))',
        maxWidth: 'min(500px, calc(100vw - 24px))',
        // The table shows around him and the balloon, and can be used there.
        pointerEvents: 'none',
        transition: placement && !reducedMotion ? 'left 0.2s ease-out, top 0.2s ease-out' : undefined,
      }}
    >
      <TimSeat compact={compact}>
        <BaboonyTim
          variant={compact ? 'head' : 'body'}
          mood={mood}
          talking={!done}
          saying={text}
          gesture={reaction ?? 'pop'}
          gestureKey={text}
          pointing={pointing}
          flip={pointing && targetIsLeft}
          size={compact ? TIM_PX.head : TIM_PX.body}
        />
      </TimSeat>

      <SpeechBalloon side={side} compact={compact} popKey={text}>
        {/* The whole line is laid out unseen so the balloon keeps one size while it types. */}
        <p style={{ ...speechText(compact), position: 'relative', flex: compact ? 1 : undefined, color: 'transparent' }}>
          {speechLine(text, true)}
          <span aria-hidden style={{ position: 'absolute', inset: 0, color: WORDS }}>
            {speechLine(shown)}
          </span>
        </p>

        {onNext && (
          <button
            type="button"
            data-lesson-next
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            onMouseEnter={() => setNextHover(true)}
            onMouseLeave={() => setNextHover(false)}
            style={{
              alignSelf: compact ? 'center' : 'flex-end',
              flexShrink: 0,
              // On a phone it fills the end of the balloon.
              marginRight: compact ? -4 : undefined,
              padding: '6px 16px',
              minHeight: isTouch || compact ? 44 : 32,
              borderRadius: compact ? 8 : 6,
              border: 'none',
              background: nextHover ? 'var(--gf-border-dim)' : WORDS,
              color: PAPER,
              fontFamily: 'var(--font-cinzel), Georgia, serif',
              fontSize: compact ? 13 : 14,
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
              transition: 'background 0.14s',
            }}
          >
            {nextLabel}
          </button>
        )}
      </SpeechBalloon>
    </div>
  );
}
