'use client';

import { useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { DOCS } from '@/lib/resources';
import type { LessonInfo, PlannedLessonInfo } from '../lessonList';
import { markLessonDone } from '../lessonProgress';
import BaboonyTim from './BaboonyTim';
import { planSpeech } from './baboonyTimMotion';
import { SpeechBalloon, TIM_PX, TimSeat, speechRow, speechText } from './TutorBubble';
import { isCompactViewport } from './tutorBubblePlacement';
import { useTimTease } from './useTimTease';
import { useViewportSize } from './useViewportSize';

/** Over everything on the table, like its own result modal. */
const COMPLETE_Z = 900;
/** The card is never wider than this. */
const CARD_MAX_PX = 560;

export interface LessonCompleteProps {
  /** Which lesson was finished. Remembered in this browser so /learn can show it as done. */
  lessonId: string;
  /** What the lesson covered, a few words each. Shown as one quiet line. */
  learned: string[];
  /** "Play again". */
  onPlayAgain: () => void;
  /** Tim's closing line. */
  line?: string;
  /** One line on how a real game differs. */
  note?: string;
  /** The learner followed one of the links off the table. */
  onLeave?: () => void;
  /** The lesson after this one (lessonAfter in ../lessonList). Left out (or null) after the last lesson. */
  nextLesson?: LessonInfo | null;
  /** The lesson after this one when it is not written yet (plannedAfter in ../lessonList): said to be coming soon. */
  comingSoon?: PlannedLessonInfo | null;
  /** "Next lesson": start `nextLesson`. */
  onNextLesson?: () => void;
  /** The learner knows enough for a whole game (readyForFullGame in ../lessonList): the game against the computer gets a button, not a quiet link. */
  offerFullGame?: boolean;
}

const LABEL: CSSProperties = {
  margin: 0,
  fontFamily: 'var(--font-cinzel), Georgia, serif',
  fontSize: 10,
  letterSpacing: '0.18em',
  textTransform: 'uppercase',
  color: 'rgba(var(--gf-accent-rgb), 0.7)',
};

const BODY: CSSProperties = {
  margin: 0,
  fontFamily: 'Georgia, serif',
  fontSize: 14,
  lineHeight: 1.45,
  color: 'var(--gf-text)',
};

const BUTTON: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  boxSizing: 'border-box',
  minHeight: 44,
  padding: '8px 18px',
  borderRadius: 6,
  fontFamily: 'var(--font-cinzel), Georgia, serif',
  fontSize: 13,
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  textDecoration: 'none',
  cursor: 'pointer',
  transition: 'background 0.14s, border-color 0.14s',
};

const QUIET_LINK: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 44,
  fontFamily: 'Georgia, serif',
  fontSize: 13,
  color: 'var(--gf-text)',
  textDecoration: 'underline',
  textUnderlineOffset: 3,
};

/**
 * The lesson's own ending, shown in place of the table's game-over overlay.
 * It is short on purpose: Tim's last line, one way on (the next lesson, or
 * practice when there is none), and a quiet row of the other places to go.
 */
export default function LessonComplete({
  lessonId,
  learned,
  onPlayAgain,
  line = 'Well done. You won the game!',
  note,
  onLeave,
  nextLesson = null,
  comingSoon = null,
  onNextLesson,
  offerFullGame = false,
}: LessonCompleteProps) {
  const viewport = useViewportSize();
  const compact = viewport ? isCompactViewport(viewport.width, viewport.height) : false;
  const [talking, setTalking] = useState(true);
  const [onwardHover, setOnwardHover] = useState(false);
  const [againHover, setAgainHover] = useState(false);
  const [homeHover, setHomeHover] = useState(false);
  const [computerHover, setComputerHover] = useState(false);
  const [starting, setStarting] = useState(false);
  // Taps on him: faces, then bananas.
  const tim = useTimTease(compact ? 'head' : 'body');

  useEffect(() => {
    markLessonDone(lessonId);
  }, [lessonId]);

  // The card sits over the table, not over the panel beside it (the card
  // preview): with that panel open, the middle of the screen is well to the
  // right of the middle of the table. On a screen too narrow to hold the card
  // beside the panel, it keeps the middle of the screen.
  const [panelWidth, setPanelWidth] = useState(0);
  const viewportWidth = viewport?.width;
  useLayoutEffect(() => {
    const panel = document.querySelector('[data-right-panel]')?.getBoundingClientRect();
    setPanelWidth(panel ? Math.max(0, window.innerWidth - panel.left) : 0);
  }, [viewportWidth]);
  const besidePanel = viewportWidth !== undefined && viewportWidth - panelWidth >= CARD_MAX_PX + 24 ? panelWidth : 0;

  // He says his line, then sits and blinks.
  useEffect(() => {
    const id = setTimeout(() => setTalking(false), planSpeech(line).durationMs);
    return () => clearTimeout(id);
  }, [line]);

  // The one filled button: the way on.
  const onward: CSSProperties = {
    ...BUTTON,
    flex: '1 1 220px',
    border: 'none',
    background: onwardHover && !starting ? 'var(--gf-gold)' : 'var(--gf-text-bright)',
    color: 'var(--gf-bg)',
    opacity: starting ? 0.7 : 1,
  };
  const onwardHoverProps = { onMouseEnter: () => setOnwardHover(true), onMouseLeave: () => setOnwardHover(false) };

  return (
    <div
      data-lesson-complete
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: COMPLETE_Z,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
        paddingRight: 12 + besidePanel,
        background: 'rgba(var(--gf-deep-rgb), 0.8)',
        backdropFilter: 'blur(3px)',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Lesson complete"
        style={{
          boxSizing: 'border-box',
          width: '100%',
          maxWidth: CARD_MAX_PX,
          maxHeight: '100%',
          overflowY: 'auto',
          padding: compact ? '14px 16px' : '24px 28px',
          background: 'rgba(var(--gf-bg-dark-rgb), 0.97)',
          border: '1px solid rgba(var(--gf-accent-rgb), 0.4)',
          borderRadius: 10,
          boxShadow: '0 8px 48px rgba(0,0,0,0.6), 0 0 0 1px rgba(var(--gf-accent-rgb), 0.08)',
        }}
      >
        {/* He says his last line the way he said the rest: in a balloon. On a
            phone the heading goes beside him, over the balloon, to save a row. */}
        {!compact && <p style={LABEL}>Lesson complete</p>}
        <div style={{ ...speechRow(compact), marginTop: compact ? 0 : 4 }}>
          <TimSeat compact={compact} bananaLayer={tim.layer}>
            <BaboonyTim
              variant={compact ? 'head' : 'body'}
              mood={tim.angry ? 'angry' : 'happy'}
              funnyFace={tim.funnyFace}
              eyesShut={tim.eyesShut}
              snow={tim.snow}
              onTap={tim.onTap}
              talking={talking}
              saying={line}
              {...tim.gestureFor('dance')}
              size={compact ? TIM_PX.head : TIM_PX.body}
            />
          </TimSeat>
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
            {compact && <p style={LABEL}>Lesson complete</p>}
            <SpeechBalloon compact={compact}>
              <h2 style={speechText(compact)}>{line}</h2>
            </SpeechBalloon>
          </div>
        </div>

        {learned.length > 0 && (
          <p data-lesson-learned style={{ ...BODY, marginTop: compact ? 10 : 18 }}>
            <span style={{ color: 'var(--gf-text-bright)' }}>You learned: </span>
            {learned.join(' · ')}
          </p>
        )}
        {note && <p style={{ ...BODY, marginTop: 6 }}>{note}</p>}
        {offerFullGame && (
          <p data-lesson-full-game style={{ ...BODY, marginTop: 6 }}>
            <span style={{ color: 'var(--gf-text-bright)' }}>Ready for a full game? </span>
            Play the computer with a starter deck. First to five Lost Souls wins.
          </p>
        )}
        {comingSoon && (
          <p data-lesson-coming-soon={comingSoon.number} style={{ ...BODY, marginTop: 6 }}>
            <span style={{ color: 'var(--gf-text-bright)' }}>Coming soon: </span>
            Lesson {comingSoon.number}, {comingSoon.title}. It isn&apos;t out yet.
          </p>
        )}

        <div style={{ marginTop: compact ? 12 : 20, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {/* The biggest button: the next lesson, or else Go home to /learn
              (Tim, 12/03: "It should be the biggest button, not practice with
              a starter deck"). */}
          {nextLesson && onNextLesson ? (
            <button
              type="button"
              data-lesson-next-lesson={nextLesson.id}
              data-lesson-primary="next-lesson"
              disabled={starting}
              onClick={() => {
                setStarting(true);
                onNextLesson();
              }}
              style={{ ...onward, cursor: starting ? 'default' : 'pointer' }}
              {...onwardHoverProps}
            >
              {starting ? 'Starting…' : `Next lesson: ${nextLesson.title}`}
              <span aria-hidden>→</span>
            </button>
          ) : (
            <Link href="/learn" data-lesson-go-home data-lesson-primary="go-home" onClick={onLeave} style={onward} {...onwardHoverProps}>
              Go home
              <span aria-hidden>→</span>
            </Link>
          )}
          {offerFullGame && (
            <Link
              href="/play/ai?level=easy"
              prefetch={false}
              data-lesson-play-computer
              onClick={onLeave}
              onMouseEnter={() => setComputerHover(true)}
              onMouseLeave={() => setComputerHover(false)}
              style={{
                ...BUTTON,
                flex: '0 1 auto',
                border: `1px solid rgba(var(--gf-accent-rgb), ${computerHover ? 0.75 : 0.45})`,
                background: `rgba(var(--gf-accent-rgb), ${computerHover ? 0.3 : 0.15})`,
                color: 'var(--gf-text-bright)',
              }}
            >
              Play the computer
            </Link>
          )}
          {nextLesson && onNextLesson && !offerFullGame && (
            <Link
              href="/learn"
              data-lesson-go-home
              onClick={onLeave}
              onMouseEnter={() => setHomeHover(true)}
              onMouseLeave={() => setHomeHover(false)}
              style={{
                ...BUTTON,
                flex: '0 1 auto',
                border: `1px solid rgba(var(--gf-accent-rgb), ${homeHover ? 0.75 : 0.45})`,
                background: `rgba(var(--gf-accent-rgb), ${homeHover ? 0.3 : 0.15})`,
                color: 'var(--gf-text-bright)',
              }}
            >
              Go home
            </Link>
          )}
          {!(offerFullGame && nextLesson && onNextLesson) && (
            <button
              type="button"
              onClick={onPlayAgain}
              onMouseEnter={() => setAgainHover(true)}
              onMouseLeave={() => setAgainHover(false)}
              style={{
                ...BUTTON,
                flex: '0 1 auto',
                border: `1px solid rgba(var(--gf-accent-rgb), ${againHover ? 0.75 : 0.45})`,
                background: `rgba(var(--gf-accent-rgb), ${againHover ? 0.3 : 0.15})`,
                color: 'var(--gf-text-bright)',
              }}
            >
              Play again
            </button>
          )}
        </div>

        {/* The short guide, not the full rulebook: this is a learner's next read. */}
        <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', columnGap: 20 }}>
          {/* The game against the computer has its place among the buttons. */}
          {offerFullGame && nextLesson && onNextLesson && (
            <>
              <button type="button" onClick={onPlayAgain} style={{ ...QUIET_LINK, padding: 0, border: 0, background: 'none', cursor: 'pointer' }}>
                Play again
              </button>
              <Link href="/learn" data-lesson-go-home onClick={onLeave} style={QUIET_LINK}>
                Go home
              </Link>
            </>
          )}
          {!offerFullGame && (
            <Link href="/play/ai?level=easy" prefetch={false} data-lesson-play-computer onClick={onLeave} style={QUIET_LINK}>
              Play the computer with a starter deck
            </Link>
          )}
          <a href={DOCS.quickStartGuide} target="_blank" rel="noopener noreferrer" style={QUIET_LINK}>
            Read the rules
          </a>
        </div>
      </div>
    </div>
  );
}
