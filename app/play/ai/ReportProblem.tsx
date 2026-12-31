'use client';

import { useCallback, useState } from 'react';
import { Bug, Mic, Square } from 'lucide-react';
import { LONGEST_NOTE, type GameReport } from '@/lib/aiGames/replay';
import { useDictation } from './useDictation';
import { overBoard } from '@/app/shared/layout/boardArea';

interface ReportProblemProps {
  /** Everything but the player's words. */
  game: () => Omit<GameReport, 'note' | 'screen'>;
  onClose: () => void;
}

/** A few words about what went wrong. The game goes with them, so nobody has to describe the table. */
export function ReportProblem({ game, onClose }: ReportProblemProps) {
  const [note, setNote] = useState('');
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'failed'>('writing');

  const speech = useDictation(note, useCallback((text: string) => setNote(text.slice(0, LONGEST_NOTE)), []));

  const send = async () => {
    speech.stop('as written');
    setState('sending');
    const report: GameReport = { ...game(), note, screen: `${window.innerWidth}x${window.innerHeight}` };
    const sent = await fetch('/api/ai-games/reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report) })
      .then((r) => r.ok, () => false);
    setState(sent ? 'sent' : 'failed');
  };

  const button: React.CSSProperties = {
    minHeight: 44, padding: '4px 18px', borderRadius: 4, cursor: 'pointer', fontSize: 14, fontWeight: 600,
    color: 'var(--gf-text-bright)', background: 'rgba(var(--gf-accent-rgb), 0.12)', border: '1px solid rgba(var(--gf-accent-rgb), 0.5)',
  };
  const ready = note.trim() !== '' && state !== 'sending';
  return (
    <div
      data-modal-keep-open
      onKeyDown={(e) => {
        // The table has keys of its own.
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
      }}
      style={{ ...overBoard(), pointerEvents: 'auto', zIndex: 900, background: 'rgba(0, 0, 0, 0.55)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Report a problem"
        style={{ width: 'min(440px, calc(100% - 24px))', maxHeight: 'calc(100dvh - 24px)', overflowY: 'auto', padding: '16px 20px', borderRadius: 8, color: 'var(--gf-text)', background: 'var(--gf-bg)', border: '1px solid var(--gf-border)', boxShadow: '0 12px 40px rgba(0,0,0,0.6)' }}
      >
        {state === 'sent' ? (
          <>
            <p role="status" style={{ margin: '0 0 12px', color: 'var(--gf-text-bright)' }}>Thank you. Your report was sent.</p>
            <button type="button" autoFocus onClick={onClose} style={button}>Back to the game</button>
          </>
        ) : (
          <>
            <label htmlFor="ai-report" style={{ display: 'block', marginBottom: 6, fontSize: 16, fontWeight: 700, color: 'var(--gf-text-bright)' }}>What went wrong?</label>
            <textarea
              id="ai-report"
              autoFocus
              rows={3}
              maxLength={LONGEST_NOTE}
              value={note}
              onChange={(e) => {
                // Typing takes over: words still coming in would undo it.
                speech.stop('as written');
                setNote(e.target.value);
              }}
              // 16px keeps a phone from zooming in.
              style={{ width: '100%', padding: 8, borderRadius: 4, fontSize: 16, resize: 'vertical', color: 'var(--gf-text-bright)', background: 'var(--gf-bg-dark)', border: '1px solid var(--gf-border)' }}
            />
            {speech.supported && (
              <button
                type="button"
                onClick={() => (speech.listening ? speech.stop() : speech.start())}
                style={{ ...button, display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0 8px', ...(speech.listening && { background: 'rgba(var(--gf-accent-rgb), 0.35)' }) }}
              >
                {speech.listening ? <Square size={16} fill="currentColor" aria-hidden /> : <Mic size={18} aria-hidden />}
                {speech.listening ? 'Listening. Tap to stop' : 'Speak instead of typing'}
              </button>
            )}
            {speech.blocked && <p role="alert" style={{ margin: '0 0 8px', fontSize: 14, color: 'var(--gf-text-bright)' }}>The microphone could not be used. Allow it for this site in your browser, or type instead.</p>}
            <p style={{ margin: '4px 0 12px', fontSize: 13 }}>This game’s moves are sent with it, so we can play it back.</p>
            {state === 'failed' && <p role="alert" style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--gf-text-bright)' }}>It could not be sent. Try again in a minute.</p>}
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" disabled={!ready} onClick={send} style={{ ...button, color: 'var(--gf-bg-dark)', background: 'var(--gf-accent)', opacity: ready ? 1 : 0.5 }}>{state === 'sending' ? 'Sending' : 'Send'}</button>
              <button type="button" onClick={onClose} style={button}>Cancel</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Beside the table's settings button, and like it. */
export function ReportButton({ isTouch, onClick }: { isTouch: boolean; onClick: () => void }) {
  const size = isTouch ? 44 : 36;
  return (
    <button
      type="button"
      onClick={onClick}
      title="Report a problem"
      aria-label="Report a problem"
      style={{
        position: 'absolute', zIndex: 200, width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center',
        bottom: isTouch ? 'calc(8px + env(safe-area-inset-bottom))' : 8,
        left: isTouch ? 'calc(58px + env(safe-area-inset-left))' : 54,
        color: 'var(--gf-text)', background: 'rgba(var(--gf-panel-rgb),0.92)', border: '1px solid var(--gf-border)', borderRadius: 8, cursor: 'pointer',
      }}
    >
      <Bug size={18} aria-hidden />
    </button>
  );
}
