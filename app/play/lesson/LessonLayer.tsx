'use client';

// The lesson layer: everything a "Learn to play" lesson puts on top of the
// play table (the tutor, his speech bubble, the highlight, the completion
// screen) and the script that plays the far seat.
//
// THIS FILE IS A STUB. It closes the gate (the learner can do nothing but
// read cards and leave) and, in development with `?lessondebug=1` in the URL,
// shows a panel for opening the gate by hand and drawing the rects the canvas
// reports. Whoever builds the real tutor replaces the body of LessonLayer and
// keeps LessonLayerProps.

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { GameState } from '@/app/play/hooks/useGameState';
import type { LessonCanvasHandle, LessonRect } from './lessonCanvasHandle';
import type { LessonControl, LessonDenied, LessonGate, LessonSeat } from './lessonGate';
import { readLessonTable } from './lessonTable';

/**
 * Reducer calls for the script to play the far seat (and to put right
 * anything that got through). These go straight to the game server: they are
 * NOT checked against the gate. Each promise settles when the call has been
 * applied to the client cache, or rejects with the server's error.
 *
 * Card ids are card instance ids (string or bigint). Positions are strings,
 * as the reducers take them: owner-local 0 to 1, or '' to let the server
 * place the card.
 */
export interface LessonTableActions {
  /** `toSeat` names the seat that will own the card (sent as that seat's
   *  player id); null leaves the card with its owner. Always null for
   *  'battle': the Field of Battle never changes a card's owner. */
  moveCard: (cardId: string | bigint, toZone: string, posX: string, posY: string, toSeat: LessonSeat | null) => Promise<void>;
  /** Acts as the card's owner. Opens the battle if none is open. */
  enterBattle: (cardId: string | bigint, posX: string, posY: string) => Promise<void>;
  /** Acts as whoever's turn it is: the attacker claims the battle. */
  resolveBattle: () => Promise<void>;
  /** Acts as whoever's turn it is: closes the battle with no soul. */
  endBattle: () => Promise<void>;
  /** Acts as the seat that chooses (Type 1: the defender). */
  surrenderSoul: (cardId: string | bigint) => Promise<void>;
  /** Acts as the seat that does not own the soul. */
  rescueLostSoul: (cardId: string | bigint) => Promise<void>;
  /** Acts as whoever's turn it is. */
  setPhase: (phase: string) => Promise<void>;
  /** Acts as whoever's turn it is. */
  endTurn: () => Promise<void>;
  moveCardToTopOfDeck: (cardId: string | bigint) => Promise<void>;
}

export interface LessonLayerProps {
  /** The lesson being taken, from the session parameters ('first-battle'). */
  lessonId: string;
  /**
   * The table, from the play page's useGameState. In a lesson `myPlayer` and
   * `myCards` are always the learner's and `opponentPlayer` /
   * `opponentCards` the scripted seat's, whoever's turn it is.
   * `readLessonTable(gameState, canvas?.getBattleCardRelWidth())` turns one
   * render's worth into a plain snapshot (every card's id, name, zone,
   * zoneIndex, position, owner seat and home seat, plus turn, phase and
   * battle state).
   */
  gameState: GameState;
  /** Reducer calls, ungated. See LessonTableActions. */
  actions: LessonTableActions;
  /** Where cards and zones are on screen, and when that changes. Null until
   *  the canvas has mounted. */
  canvas: LessonCanvasHandle | null;
  /**
   * What the learner may do. The table starts closed and stays closed until
   * this is called; pass `{ moves: [], controls: [] }` (or null) to close it
   * again. Put `onDenied` on the gate to hear about refused attempts. Pass a
   * new object only when the gate changes: the table re-renders on each one.
   */
  setGate: (gate: LessonGate | null) => void;
  /**
   * Delete the lesson game on the server. Resolves once it is gone. It does
   * not navigate: call it from the completion screen, and before starting
   * the lesson again. "Leave lesson" in the turn bar does this itself and
   * then goes to /learn.
   */
  endLesson: () => Promise<void>;
}

export function LessonLayer(props: LessonLayerProps) {
  const { setGate } = props;
  const debug = useLessonDebugFlag();

  // The stub's whole job: keep the table closed.
  useEffect(() => {
    if (debug) return; // the debug panel owns the gate
    setGate({ moves: [], controls: [] });
    return () => setGate(null);
  }, [setGate, debug]);

  return debug ? <LessonDebugPanel {...props} /> : null;
}

// ---------------------------------------------------------------------------
// Development only: open the gate by hand, see what the canvas reports
// ---------------------------------------------------------------------------

function useLessonDebugFlag(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;
    setOn(new URLSearchParams(window.location.search).get('lessondebug') === '1');
  }, []);
  return on;
}

const DEBUG_CONTROLS: LessonControl[] = [
  'end-turn', 'phase-bar', 'win-battle', 'battle-lost', 'end-battle', 'soul-chooser', 'draw', 'shuffle', 'roll',
];
const DEBUG_ZONES = [
  'hand', 'territory', 'battle', 'discard', 'deck', 'reserve', 'banish', 'land-of-bondage', 'land-of-redemption',
];

interface DebugMove { cardId: string; zone: string; seat: LessonSeat }

function LessonDebugPanel({ gameState, canvas, setGate, endLesson, lessonId, actions }: LessonLayerProps) {
  const [moves, setMoves] = useState<DebugMove[]>([]);
  const [controls, setControls] = useState<string[]>([]);
  const [denied, setDenied] = useState<LessonDenied[]>([]);
  const [showRects, setShowRects] = useState(false);
  const [open, setOpen] = useState(true);
  const [pick, setPick] = useState<DebugMove>({ cardId: '', zone: 'territory', seat: 0 });

  const table = readLessonTable(gameState, canvas?.getBattleCardRelWidth() ?? 0);
  const tableRef = useRef(table);
  tableRef.current = table;

  // One gate object per change, as the real tutor must do.
  const gate = useMemo<LessonGate>(() => {
    const byCard = new Map<string, Array<{ zone: string; seat: LessonSeat }>>();
    for (const m of moves) {
      byCard.set(m.cardId, [...(byCard.get(m.cardId) ?? []), { zone: m.zone, seat: m.seat }]);
    }
    return {
      moves: [...byCard].map(([cardId, to]) => ({ cardId, to })),
      controls,
      onDenied: (what) => setDenied((d) => [...d, what]),
    };
  }, [moves, controls]);
  useEffect(() => {
    setGate(gate);
    return () => setGate(null);
  }, [gate, setGate]);

  // For Playwright and the console.
  const hook = useRef({ denied, moves, controls });
  hook.current = { denied, moves, controls };
  useEffect(() => {
    (window as any).__lessonDebug = {
      lessonId,
      actions,
      endLesson,
      denied: () => hook.current.denied,
      gate: () => ({ moves: hook.current.moves, controls: hook.current.controls }),
      table: () => tableRef.current,
      /** allow('Othniel', 'territory', 0) — by card name or id. */
      allow: (card: string, zone: string, seat: LessonSeat) => {
        const found = tableRef.current?.cards.find((c) => c.id === card || c.name === card || c.name.startsWith(card));
        if (!found) return false;
        setMoves((m) => [...m, { cardId: found.id, zone, seat }]);
        return true;
      },
      allowControl: (control: string) => setControls((c) => (c.includes(control) ? c : [...c, control])),
      closeGate: () => { setMoves([]); setControls([]); },
      clearDenied: () => setDenied([]),
      showRects: (on: boolean) => setShowRects(on),
      showPanel: (on: boolean) => setOpen(on),
      cardRect: (card: string) => {
        const found = tableRef.current?.cards.find((c) => c.id === card || c.name === card || c.name.startsWith(card));
        return found && canvas ? canvas.getCardRect(found.id) : null;
      },
      zoneRect: (zone: string, seat: LessonSeat) => (canvas ? canvas.getZoneRect(zone, seat) : null),
      showWholeBoard: () => canvas?.showWholeBoard(),
    };
    return () => { delete (window as any).__lessonDebug; };
  }, [lessonId, actions, endLesson, canvas]);

  const cards = table?.cards ?? [];
  const visibleCards = cards.filter((c) => c.zone !== 'deck');

  return (
    <>
      {showRects && canvas && <LessonRectOutlines canvas={canvas} cardIds={cards.map((c) => c.id)} />}
      <div
        data-lesson-debug
        style={{
          // Top right: over the card preview on a desktop, clear of both hands,
          // both Lands of Bondage and the turn bar's buttons.
          position: 'fixed', top: 56, right: 8, zIndex: 2000, width: open ? 300 : 'auto',
          maxHeight: 'calc(100dvh - 72px)', overflowY: 'auto',
          background: 'rgba(10, 10, 14, 0.94)', color: '#e5e5e5', border: '1px solid #555', borderRadius: 6,
          font: '11px/1.35 ui-monospace, monospace', padding: 8,
        }}
      >
        <button type="button" onClick={() => setOpen((o) => !o)} style={debugButton}>
          {open ? 'lesson debug (hide)' : 'lesson debug'}
        </button>
        {open && (
          <div style={{ marginTop: 6, display: 'grid', gap: 6 }}>
            <div>
              turn: seat {table?.turnSeat ?? '?'} · phase: {table?.phase ?? '?'} · battle: {table?.battleState || 'none'}
            </div>
            <div style={{ display: 'grid', gap: 4 }}>
              <select
                data-testid="lesson-debug-card"
                value={pick.cardId}
                onChange={(e) => setPick((p) => ({ ...p, cardId: e.target.value }))}
                style={debugField}
              >
                <option value="">card…</option>
                {visibleCards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (seat {c.ownerSeat}, {c.zone})
                  </option>
                ))}
              </select>
              <div style={{ display: 'flex', gap: 4 }}>
                <select
                  data-testid="lesson-debug-zone"
                  value={pick.zone}
                  onChange={(e) => setPick((p) => ({ ...p, zone: e.target.value }))}
                  style={debugField}
                >
                  {DEBUG_ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
                </select>
                <select
                  data-testid="lesson-debug-seat"
                  value={pick.seat}
                  onChange={(e) => setPick((p) => ({ ...p, seat: e.target.value === '1' ? 1 : 0 }))}
                  style={debugField}
                >
                  <option value={0}>seat 0</option>
                  <option value={1}>seat 1</option>
                </select>
                <button
                  type="button"
                  data-testid="lesson-debug-allow-move"
                  disabled={!pick.cardId}
                  onClick={() => setMoves((m) => [...m, pick])}
                  style={debugButton}
                >
                  allow
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {DEBUG_CONTROLS.map((c) => (
                <label key={c} style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
                  <input
                    type="checkbox"
                    data-testid={`lesson-debug-control-${c}`}
                    checked={controls.includes(c)}
                    onChange={(e) => setControls((cur) => (e.target.checked ? [...cur, c] : cur.filter((x) => x !== c)))}
                  />
                  {c}
                </label>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              <button type="button" data-testid="lesson-debug-close" onClick={() => { setMoves([]); setControls([]); }} style={debugButton}>
                close gate
              </button>
              <button type="button" data-testid="lesson-debug-rects" onClick={() => setShowRects((s) => !s)} style={debugButton}>
                {showRects ? 'hide rects' : 'show rects'}
              </button>
              <button type="button" onClick={() => setDenied([])} style={debugButton}>clear denied</button>
            </div>
            <div>
              gate moves: {moves.length === 0 ? 'none' : moves.map((m) => {
                const name = cards.find((c) => c.id === m.cardId)?.name ?? m.cardId;
                return `${name} → ${m.zone}/${m.seat}`;
              }).join('; ')}
            </div>
            <div data-testid="lesson-debug-denied">
              denied ({denied.length}): {denied.slice(-6).map((d) => JSON.stringify(d)).join(' ')}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

const debugButton: CSSProperties = {
  background: '#2a2a33', color: '#e5e5e5', border: '1px solid #666', borderRadius: 4,
  padding: '2px 6px', font: 'inherit', cursor: 'pointer',
};
const debugField: CSSProperties = {
  background: '#16161c', color: '#e5e5e5', border: '1px solid #666', borderRadius: 4,
  padding: '2px 4px', font: 'inherit', minWidth: 0, flex: 1,
};

/** Outlines every card and zone rect the canvas reports, re-measured whenever
 *  the canvas says they may have moved. */
function LessonRectOutlines({ canvas, cardIds }: { canvas: LessonCanvasHandle; cardIds: string[] }) {
  const [, setTick] = useState(0);
  useEffect(() => canvas.subscribe(() => setTick((t) => t + 1)), [canvas]);

  const boxes: Array<{ key: string; rect: LessonRect; color: string; label?: string }> = [];
  for (const seat of [0, 1] as const) {
    for (const zone of DEBUG_ZONES) {
      if (zone === 'battle' && seat === 1) continue;
      const rect = canvas.getZoneRect(zone, seat);
      if (rect) boxes.push({ key: `z-${zone}-${seat}`, rect, color: seat === 0 ? '#38bdf8' : '#f472b6', label: zone === 'battle' ? 'battle' : `${zone}/${seat}` });
    }
  }
  for (const id of cardIds) {
    const rect = canvas.getCardRect(id);
    if (rect) boxes.push({ key: `c-${id}`, rect, color: '#a3e635' });
  }

  // On <body>, so `absolute` left/top are page coordinates.
  return createPortal(
    <div data-lesson-rects style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, pointerEvents: 'none', zIndex: 1900 }}>
      {boxes.map(({ key, rect, color, label }) => (
        <div
          key={key}
          data-rect={key}
          style={{
            position: 'absolute', left: rect.x, top: rect.y, width: rect.width, height: rect.height,
            boxSizing: 'border-box', border: `1.5px ${label ? 'dashed' : 'solid'} ${color}`, color,
            font: '9px ui-monospace, monospace',
          }}
        >
          {label}
        </div>
      ))}
    </div>,
    document.body,
  );
}
