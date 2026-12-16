'use client';

// Development only (`?lessondebug=1`, never in a production build): a panel
// for looking inside a lesson. It shows where the runner is, plays the lesson
// forward to a chosen step, lists refused attempts, outlines the rects the
// canvas reports, and can take the gate off the runner to open it by hand.
// The same things are on `window.__lessonDebug` for scripts.

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { RunnerOutput } from '@/app/learn/runner/lessonRunner';
import type { LessonCanvasHandle, LessonRect } from './lessonCanvasHandle';
import type { LessonControl, LessonDenied, LessonGate, LessonSeat } from './lessonGate';
import type { LessonTableSnapshot } from './lessonTable';
import type { LessonTableActions } from './LessonLayer';

/**
 * 'panel' with `?lessondebug=1` in the URL. 'hooks' when this tab's session
 * storage has `lessondebug` = `hooks`: `window.__lessonDebug` with nothing on
 * screen, for a script that starts from the /learn button and screenshots
 * what a learner sees. Always 'off' in a production build.
 */
export function useLessonDebugFlag(): 'off' | 'panel' | 'hooks' {
  const [mode, setMode] = useState<'off' | 'panel' | 'hooks'>('off');
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;
    if (new URLSearchParams(window.location.search).get('lessondebug') === '1') {
      setMode('panel');
      return;
    }
    try {
      if (sessionStorage.getItem('lessondebug') === 'hooks') setMode('hooks');
    } catch {
      // Storage is blocked: no debug hooks.
    }
  }, []);
  return mode;
}

const DEBUG_CONTROLS: LessonControl[] = [
  'end-turn', 'phase-bar', 'win-battle', 'battle-lost', 'end-battle', 'soul-chooser', 'draw', 'shuffle', 'roll',
];
const DEBUG_ZONES = [
  'hand', 'territory', 'battle', 'discard', 'deck', 'reserve', 'banish', 'land-of-bondage', 'land-of-redemption',
];

interface DebugMove { cardId: string; zone: string; seat: LessonSeat }

export interface LessonDebugPanelProps {
  lessonId: string;
  stepIds: string[];
  table: LessonTableSnapshot | null;
  /** The runner's latest answer. */
  out: RunnerOutput | null;
  canvas: LessonCanvasHandle | null;
  actions: LessonTableActions;
  endLesson: () => Promise<void>;
  /** Refused attempts, oldest first. */
  denied: LessonDenied[];
  clearDenied: () => void;
  /** True while this panel, not the runner, owns the gate. */
  manual: boolean;
  setManual: (on: boolean) => void;
  /** Only used while `manual`. */
  setManualGate: (gate: LessonGate) => void;
  fastForwardTo: (stepId: string | null) => void;
  /** Install `window.__lessonDebug` and draw nothing. */
  hooksOnly?: boolean;
}

export function LessonDebugPanel({
  lessonId, stepIds, table, out, canvas, actions, endLesson, denied, clearDenied,
  manual, setManual, setManualGate, fastForwardTo, hooksOnly = false,
}: LessonDebugPanelProps) {
  const [moves, setMoves] = useState<DebugMove[]>([]);
  const [controls, setControls] = useState<string[]>([]);
  const [banner, setBanner] = useState('');
  const [showRects, setShowRects] = useState(false);
  const [open, setOpen] = useState(true);
  const [pick, setPick] = useState<DebugMove>({ cardId: '', zone: 'territory', seat: 0 });
  const [jumpTo, setJumpTo] = useState('');

  const tableRef = useRef(table);
  tableRef.current = table;
  const outRef = useRef(out);
  outRef.current = out;
  const deniedRef = useRef(denied);
  deniedRef.current = denied;
  const manualGateRef = useRef({ moves, controls });
  manualGateRef.current = { moves, controls };

  // By hand: one gate object per change, as the runner's glue does.
  const manualGate = useMemo<LessonGate>(() => {
    const byCard = new Map<string, Array<{ zone: string; seat: LessonSeat }>>();
    for (const m of moves) {
      byCard.set(m.cardId, [...(byCard.get(m.cardId) ?? []), { zone: m.zone, seat: m.seat }]);
    }
    return { moves: [...byCard].map(([cardId, to]) => ({ cardId, to })), controls, battleBanner: banner };
  }, [moves, controls, banner]);
  useEffect(() => {
    if (manual) setManualGate(manualGate);
  }, [manual, manualGate, setManualGate]);

  useEffect(() => {
    const findCard = (card: string) =>
      tableRef.current?.cards.find((c) => c.id === card || c.name === card || c.name.startsWith(card));
    (window as any).__lessonDebug = {
      lessonId,
      actions,
      endLesson,
      table: () => tableRef.current,
      denied: () => deniedRef.current,
      clearDenied,
      /** Where the runner is: status, step id, Tim's line, the gate, what it pointed at, whether the opponent is thinking. */
      state: () => {
        const o = outRef.current;
        return o
          ? { status: o.status, stepId: o.stepId, tutor: o.tutor, gate: o.gate, highlight: o.highlight, thinking: o.thinking, next: o.next.kind, failure: o.failure, progress: o.progress }
          : null;
      },
      /** Play forward by itself, without pauses, until this step is showing. */
      fastForwardTo,
      /** manual(true): stop the runner and open the gate by hand with allow() / allowControl(). */
      manual: (on: boolean) => setManual(on),
      gate: () => manualGateRef.current,
      /** allow('Othniel', 'territory', 0) — by card name or id. */
      allow: (card: string, zone: string, seat: LessonSeat) => {
        const found = findCard(card);
        if (!found) return false;
        setMoves((m) => [...m, { cardId: found.id, zone, seat }]);
        return true;
      },
      allowControl: (control: string) => setControls((c) => (c.includes(control) ? c : [...c, control])),
      closeGate: () => { setMoves([]); setControls([]); setBanner(''); },
      /** While manual: the line for the banner over the battle zone ('' gives the table's own back). */
      banner: (text: string) => setBanner(text),
      showRects: (on: boolean) => setShowRects(on),
      showPanel: (on: boolean) => setOpen(on),
      cardRect: (card: string) => {
        const found = findCard(card);
        return found && canvas ? canvas.getCardRect(found.id) : null;
      },
      zoneRect: (zone: string, seat: LessonSeat) => (canvas ? canvas.getZoneRect(zone, seat) : null),
      battleTotalsRect: () => (canvas ? canvas.getBattleTotalsRect() : null),
      /** Where Organize would put that seat's Territory cards, to compare with where they are. */
      territoryLayout: (seat: LessonSeat) => (canvas ? canvas.getTerritoryLayout(seat) : null),
      showWholeBoard: () => canvas?.showWholeBoard(),
    };
    return () => { delete (window as any).__lessonDebug; };
  }, [lessonId, actions, endLesson, canvas, clearDenied, fastForwardTo, setManual]);

  const cards = table?.cards ?? [];
  const visibleCards = cards.filter((c) => c.zone !== 'deck');

  return (
    <>
      {showRects && canvas && <LessonRectOutlines canvas={canvas} cardIds={cards.map((c) => c.id)} />}
      {!hooksOnly && <div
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
            <div data-testid="lesson-debug-step">
              step: {out?.stepId ?? '?'} ({out?.status ?? 'no answer yet'}) · next: {out?.next.kind ?? '?'}
            </div>
            <div>
              turn: seat {table?.turnSeat ?? '?'} · phase: {table?.phase ?? '?'} · battle: {table?.battleState || 'none'}
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <select value={jumpTo} onChange={(e) => setJumpTo(e.target.value)} style={debugField}>
                <option value="">play forward to…</option>
                {stepIds.map((id) => <option key={id} value={id}>{id}</option>)}
              </select>
              <button type="button" disabled={!jumpTo} onClick={() => fastForwardTo(jumpTo)} style={debugButton}>go</button>
              <button type="button" onClick={() => fastForwardTo(null)} style={debugButton}>stop</button>
            </div>
            <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <input type="checkbox" data-testid="lesson-debug-manual" checked={manual} onChange={(e) => setManual(e.target.checked)} />
              open the gate by hand (stops the runner)
            </label>
            {manual && (
              <>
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
                <div>
                  gate moves: {moves.length === 0 ? 'none' : moves.map((m) => {
                    const name = cards.find((c) => c.id === m.cardId)?.name ?? m.cardId;
                    return `${name} → ${m.zone}/${m.seat}`;
                  }).join('; ')}
                </div>
              </>
            )}
            {!manual && (
              <div>
                gate: {out && out.gate.moves.length + out.gate.controls.length > 0
                  ? [...out.gate.moves.map((m) => `${m.cardName} → ${m.to.map((z) => `${z.zone}/${z.seat}`).join(', ')}`), ...out.gate.controls].join('; ')
                  : 'closed'}
              </div>
            )}
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {manual && (
                <button type="button" data-testid="lesson-debug-close" onClick={() => { setMoves([]); setControls([]); }} style={debugButton}>
                  close gate
                </button>
              )}
              <button type="button" data-testid="lesson-debug-rects" onClick={() => setShowRects((s) => !s)} style={debugButton}>
                {showRects ? 'hide rects' : 'show rects'}
              </button>
              <button type="button" onClick={clearDenied} style={debugButton}>clear denied</button>
            </div>
            <div data-testid="lesson-debug-denied">
              denied ({denied.length}): {denied.slice(-6).map((d) => JSON.stringify(d)).join(' ')}
            </div>
          </div>
        )}
      </div>}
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
