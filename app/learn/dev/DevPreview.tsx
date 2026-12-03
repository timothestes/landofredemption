'use client';

import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import BaboonyTim, { type TimMood } from '../components/BaboonyTim';
import LessonComplete from '../components/LessonComplete';
import TutorBubble from '../components/TutorBubble';
import { isCompactViewport, type Rect } from '../components/tutorBubblePlacement';
import { useViewportSize } from '../components/useViewportSize';

export type DevView = 'bubble' | 'frames' | 'complete';

const MOODS: TimMood[] = ['happy', 'question', 'surprised', 'sad', 'angry'];

const LINES: Record<TimMood, string> = {
  question: 'Not that one. Pick up Silas.',
  surprised: 'Jezebel blocks! She is 6/6, and Silas is only 4/4.',
  sad: 'Ahab lost that battle. Put him in your discard pile.',
  angry: 'Stop poking me!',
  happy: 'Nice. That soul is yours now.',
};

/** The shortest and the longest line in the first lesson, in place of the mood's own. */
const SHORT_LINE = 'End your turn.';
const LONG_LINE =
  'Strength is an enhancement. It adds its numbers to a character of the same brigade, which means the same colour.';

const LEARNED = [
  'A Hero makes a rescue attempt.',
  'An Evil Character can block it.',
  'The first number is strength, the second is toughness.',
  'An enhancement adds its numbers to a character of the same color.',
  'A Dominant can be played at any time.',
];

const TARGET = { width: 70, height: 98 };
const BAR_PX = 48;

const CONTROL: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  fontFamily: 'Georgia, serif',
  fontSize: 12,
  color: 'var(--gf-text)',
  whiteSpace: 'nowrap',
};

const FIELD: CSSProperties = {
  background: 'rgba(var(--gf-panel-rgb), 1)',
  color: 'var(--gf-text-bright)',
  border: '1px solid rgba(var(--gf-border-rgb), 0.6)',
  borderRadius: 4,
  fontSize: 12,
  padding: '2px 6px',
};

const ZONE: CSSProperties = {
  position: 'absolute',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 6,
  background: 'rgba(var(--gf-accent-rgb), 0.1)',
  color: 'rgba(var(--gf-accent-rgb), 0.6)',
  fontFamily: 'var(--font-cinzel), Georgia, serif',
  fontSize: 11,
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
};

function Frames() {
  const cell = (label: string, node: React.ReactNode) => (
    <figure key={label} style={{ margin: 0, textAlign: 'center' }}>
      {node}
      <figcaption style={{ ...CONTROL, display: 'block', marginTop: 4 }}>{label}</figcaption>
    </figure>
  );
  const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-end' };
  const heading: CSSProperties = {
    margin: '24px 0 10px',
    fontFamily: 'var(--font-cinzel), Georgia, serif',
    fontSize: 12,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    color: 'var(--gf-text-bright)',
  };
  return (
    <div style={{ position: 'absolute', inset: `${BAR_PX}px 0 0 0`, overflowY: 'auto', padding: '0 20px 32px' }}>
      <h2 style={heading}>Body: each mood, idle then talking</h2>
      <div style={row}>
        {MOODS.flatMap((mood) => [
          cell(`${mood}`, <BaboonyTim mood={mood} size={110} />),
          cell(`${mood}, talking`, <BaboonyTim mood={mood} talking size={110} />),
        ])}
      </div>
      <h2 style={heading}>Body: pointing, and pointing the other way</h2>
      <div style={row}>
        {cell('pointing', <BaboonyTim pointing size={110} />)}
        {cell('pointing, flipped', <BaboonyTim pointing flip size={110} />)}
      </div>
      <h2 style={heading}>Head: each mood, idle then talking</h2>
      <div style={row}>
        {MOODS.flatMap((mood) => [
          cell(`${mood}`, <BaboonyTim variant="head" mood={mood} size={64} />),
          cell(`${mood}, talking`, <BaboonyTim variant="head" mood={mood} talking size={64} />),
        ])}
      </div>
    </div>
  );
}

export default function DevPreview({ initialView }: { initialView: DevView }) {
  const viewport = useViewportSize();
  const compact = viewport ? isCompactViewport(viewport.width, viewport.height) : false;

  const [view, setView] = useState<DevView>(initialView);
  const [mood, setMood] = useState<TimMood>('happy');
  const [length, setLength] = useState<'mood' | 'short' | 'long'>('mood');
  const [hasNext, setHasNext] = useState(true);
  const [hasTarget, setHasTarget] = useState(true);
  const [battleOpen, setBattleOpen] = useState(false);
  const [replay, setReplay] = useState(0);
  const [reaction, setReaction] = useState<'' | 'cheer' | 'oops'>('');
  const [pos, setPos] = useState({ x: 120, y: 90 });
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  const w = viewport?.width ?? 1280;
  const h = viewport?.height ?? 800;
  const handRect: Rect = { left: w * 0.2, top: h - (compact ? 74 : 124), width: w * 0.6, height: compact ? 66 : 112 };
  const battleRect: Rect = { left: w * 0.2, top: h * 0.4, width: w * 0.6, height: h * 0.2 };
  const targetRect: Rect = { left: pos.x, top: pos.y, ...TARGET };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setPos({ x: e.clientX - drag.current.dx, y: e.clientY - drag.current.dy });
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'var(--gf-bg)', overflow: 'hidden' }}>
      {/* Stands in for the table's turn bar. */}
      <div
        style={{
          position: 'absolute',
          inset: '0 0 auto 0',
          height: BAR_PX,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '0 12px',
          overflowX: 'auto',
          background: 'var(--gf-deep)',
          borderBottom: '1px solid rgba(var(--gf-border-rgb), 0.5)',
        }}
      >
        <label style={CONTROL}>
          View
          <select data-dev="view" value={view} onChange={(e) => setView(e.target.value as DevView)} style={FIELD}>
            <option value="bubble">Bubble</option>
            <option value="frames">Frames</option>
            <option value="complete">Completion</option>
          </select>
        </label>
        {view === 'bubble' && (
          <>
            <label style={CONTROL}>
              Mood
              <select data-dev="mood" value={mood} onChange={(e) => setMood(e.target.value as TimMood)} style={FIELD}>
                {MOODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label style={CONTROL}>
              Line
              <select data-dev="line" value={length} onChange={(e) => setLength(e.target.value as typeof length)} style={FIELD}>
                <option value="mood">the mood&apos;s own</option>
                <option value="short">three words</option>
                <option value="long">longest</option>
              </select>
            </label>
            <label style={CONTROL}>
              Reaction
              <select data-dev="reaction" value={reaction} onChange={(e) => setReaction(e.target.value as typeof reaction)} style={FIELD}>
                <option value="">new line</option>
                <option value="cheer">cheer</option>
                <option value="oops">oops</option>
              </select>
            </label>
            <label style={CONTROL}>
              <input data-dev="next" type="checkbox" checked={hasNext} onChange={(e) => setHasNext(e.target.checked)} />
              Next button
            </label>
            <label style={CONTROL}>
              <input data-dev="target" type="checkbox" checked={hasTarget} onChange={(e) => setHasTarget(e.target.checked)} />
              Points at the card
            </label>
            <label style={CONTROL}>
              <input data-dev="battle" type="checkbox" checked={battleOpen} onChange={(e) => setBattleOpen(e.target.checked)} />
              Battle zone open
            </label>
            <button data-dev="replay" type="button" onClick={() => setReplay((n) => n + 1)} style={{ ...FIELD, cursor: 'pointer' }}>
              Say it again
            </button>
          </>
        )}
      </div>

      {view === 'frames' && <Frames />}

      {view === 'bubble' && (
        <>
          <div style={{ ...ZONE, ...handRect }}>Your hand (kept clear)</div>
          {battleOpen && <div style={{ ...ZONE, ...battleRect }}>Battle zone (kept clear)</div>}
          {hasTarget && (
            <div
              data-dev="card"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={() => (drag.current = null)}
              style={{
                ...ZONE,
                ...targetRect,
                background: 'rgba(var(--gf-accent-rgb), 0.25)',
                color: 'var(--gf-text-bright)',
                outline: '2px solid var(--gf-gold)',
                outlineOffset: 3,
                cursor: 'grab',
                touchAction: 'none',
                userSelect: 'none',
              }}
            >
              Drag me
            </div>
          )}
          <TutorBubble
            key={`${mood}-${replay}`}
            text={length === 'short' ? SHORT_LINE : length === 'long' ? LONG_LINE : LINES[mood]}
            mood={mood}
            reaction={reaction || undefined}
            targetRect={hasTarget ? targetRect : null}
            avoidRects={battleOpen ? [handRect, battleRect] : [handRect]}
            onNext={hasNext ? () => setMood(MOODS[(MOODS.indexOf(mood) + 1) % MOODS.length]) : undefined}
          />
        </>
      )}

      {view === 'complete' && (
        <LessonComplete lessonId="dev-preview" learned={LEARNED} onPlayAgain={() => setView('bubble')} />
      )}
    </div>
  );
}
