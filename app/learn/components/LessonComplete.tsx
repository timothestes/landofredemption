'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { DOCS } from '@/lib/resources';
import type { LessonInfo } from '../lessonList';
import { markLessonDone } from '../lessonProgress';
import BaboonyTim from './BaboonyTim';
import { planSpeech } from './baboonyTimMotion';
import { SpeechBalloon, TIM_PX, TimSeat, speechRow, speechText } from './TutorBubble';
import { isCompactViewport } from './tutorBubblePlacement';
import { useViewportSize } from './useViewportSize';

/** Over everything on the table, like its own result modal. */
const COMPLETE_Z = 900;

export interface LessonCompleteProps {
  /** Which lesson was finished. Remembered in this browser so /learn can show it as done. */
  lessonId: string;
  /** Four or five things the learner just did, one short line each. */
  learned: string[];
  /** "Play the lesson again". */
  onPlayAgain: () => void;
  /** Tim's closing line. */
  line?: string;
  /** One line on how a real game differs, under the list. */
  note?: string;
  /** The learner followed one of the links off the table. */
  onLeave?: () => void;
  /** The lesson after this one (lessonAfter in ../lessonList). Left out after the last lesson. */
  nextLesson?: LessonInfo | null;
  /** "Next lesson": start `nextLesson`. */
  onNextLesson?: () => void;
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
  fontFamily: 'Georgia, serif',
  fontSize: 14,
  lineHeight: 1.45,
  color: 'var(--gf-text)',
};

function NextStep({
  title,
  detail,
  href,
  external = false,
  onFollow,
}: {
  title: string;
  detail: string;
  href: string;
  external?: boolean;
  /** Called when a link that leaves this page is followed. */
  onFollow?: () => void;
}) {
  const [hover, setHover] = useState(false);
  const style: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 44,
    padding: '6px 12px',
    borderRadius: 6,
    background: `rgba(var(--gf-accent-rgb), ${hover ? 0.2 : 0.08})`,
    textDecoration: 'none',
    transition: 'background 0.14s',
  };
  const body: ReactNode = (
    <>
      <span>
        <span style={{ display: 'block', fontFamily: 'Georgia, serif', fontSize: 14, color: 'var(--gf-text-bright)' }}>
          {title}
        </span>
        <span style={{ display: 'block', fontFamily: 'Georgia, serif', fontSize: 12, color: 'var(--gf-text)' }}>
          {detail}
        </span>
      </span>
      <span aria-hidden style={{ color: 'rgba(var(--gf-accent-rgb), 0.7)', fontSize: 14 }}>
        {external ? '↗' : '→'}
      </span>
    </>
  );
  const hoverProps = { onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false) };

  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" style={style} {...hoverProps}>
      {body}
    </a>
  ) : (
    <Link href={href} prefetch={false} style={style} onClick={onFollow} {...hoverProps}>
      {body}
    </Link>
  );
}

/** The way on to the lesson after this one: the one filled button on the end screen. */
function NextLesson({ lesson, onStart }: { lesson: LessonInfo; onStart: () => void }) {
  const [hover, setHover] = useState(false);
  const [started, setStarted] = useState(false);
  const ink = 'var(--gf-bg)';
  return (
    <button
      type="button"
      data-lesson-next-lesson={lesson.id}
      disabled={started}
      onClick={() => {
        setStarted(true);
        onStart();
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        width: '100%',
        minHeight: 44,
        padding: '6px 12px',
        borderRadius: 6,
        border: 'none',
        background: hover && !started ? 'var(--gf-gold)' : 'var(--gf-text-bright)',
        opacity: started ? 0.7 : 1,
        textAlign: 'left',
        cursor: started ? 'default' : 'pointer',
        transition: 'background 0.14s',
      }}
    >
      <span>
        <span style={{ display: 'block', fontFamily: 'Georgia, serif', fontSize: 14, fontWeight: 700, color: ink }}>
          {started ? 'Starting…' : `Next lesson: ${lesson.title}`}
        </span>
        <span style={{ display: 'block', fontFamily: 'Georgia, serif', fontSize: 12, color: ink }}>
          {lesson.teaches}. About {lesson.minutes} minutes.
        </span>
      </span>
      <span aria-hidden style={{ color: ink, fontSize: 14 }}>
        →
      </span>
    </button>
  );
}

/**
 * The lesson's own ending, shown in place of the table's game-over overlay:
 * a line from Tim, what the learner did, and where to go next. When another
 * lesson follows, that comes first.
 */
export default function LessonComplete({
  lessonId,
  learned,
  onPlayAgain,
  line = 'Well done. You rescued three Lost Souls.',
  note = 'A real game goes to five Lost Souls. This lesson stopped at three.',
  onLeave,
  nextLesson = null,
  onNextLesson,
}: LessonCompleteProps) {
  const viewport = useViewportSize();
  const compact = viewport ? isCompactViewport(viewport.width, viewport.height) : false;
  const [talking, setTalking] = useState(true);
  const [againHover, setAgainHover] = useState(false);

  useEffect(() => {
    markLessonDone(lessonId);
  }, [lessonId]);

  // He says his line, then sits and blinks.
  useEffect(() => {
    const id = setTimeout(() => setTalking(false), planSpeech(line).durationMs);
    return () => clearTimeout(id);
  }, [line]);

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
          maxWidth: 720,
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
          <TimSeat compact={compact}>
            <BaboonyTim
              variant={compact ? 'head' : 'body'}
              talking={talking}
              saying={line}
              gesture="dance"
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

        <div
          style={{
            marginTop: compact ? 12 : 22,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: compact ? '12px 24px' : '20px 32px',
          }}
        >
          <div>
            <p style={LABEL}>What you learned</p>
            <ul style={{ ...BODY, margin: '8px 0 0', padding: '0 0 0 18px', listStyle: 'disc' }}>
              {learned.map((item) => (
                <li key={item} style={{ marginTop: 3 }}>
                  {item}
                </li>
              ))}
            </ul>
            <p style={{ ...BODY, margin: '12px 0 0', color: 'var(--gf-text-bright)' }}>
              {note}
            </p>
          </div>

          <div>
            <p style={LABEL}>What to do next</p>
            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {nextLesson && onNextLesson && <NextLesson lesson={nextLesson} onStart={onNextLesson} />}
              <NextStep title="Practice alone" detail="Play a starter deck by yourself. No account needed." href="/goldfish" onFollow={onLeave} />
              <NextStep title="Read the rules" detail="The official rulebook (PDF)." href={DOCS.reg} external />
              {/* On a phone the next lesson takes this row's place, so "Play the
                  lesson again" stays on screen; the last lesson shows it again. */}
              {!(compact && nextLesson && onNextLesson) && (
                <NextStep title="Create an account" detail="Build decks and play other people." href="/sign-up" onFollow={onLeave} />
              )}
            </div>
            <button
              type="button"
              onClick={onPlayAgain}
              onMouseEnter={() => setAgainHover(true)}
              onMouseLeave={() => setAgainHover(false)}
              style={{
                marginTop: 12,
                width: '100%',
                minHeight: 44,
                padding: '8px 16px',
                borderRadius: 4,
                border: `1px solid rgba(var(--gf-accent-rgb), ${againHover ? 0.75 : 0.45})`,
                background: `rgba(var(--gf-accent-rgb), ${againHover ? 0.3 : 0.15})`,
                color: 'var(--gf-text-bright)',
                fontFamily: 'var(--font-cinzel), Georgia, serif',
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                cursor: 'pointer',
                transition: 'background 0.14s, border-color 0.14s',
              }}
            >
              Play the lesson again
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
