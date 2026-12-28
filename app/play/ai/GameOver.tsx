'use client';

import Link from 'next/link';
import type { Level } from './savedGame';

interface GameOverProps {
  title: string;
  detail: string;
  onAgain: () => void;
  onSwitch: () => void;
  won: boolean;
  level: Level;
  onLevel: () => void;
  onReport: () => void;
  /** While waiting for an online opponent: back to the waiting room, in place of the links to other pages. */
  onWaitingRoom?: () => void;
  /** Look at the table as it ended. */
  onClose: () => void;
}

export function GameOver({ title, detail, won, level, onAgain, onSwitch, onLevel, onReport, onWaitingRoom, onClose }: GameOverProps) {
  const button: React.CSSProperties = {
    display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '4px 14px', borderRadius: 4, cursor: 'pointer',
    fontSize: 14, fontWeight: 600, color: 'var(--gf-text-bright)', background: 'rgba(var(--gf-accent-rgb), 0.12)', border: '1px solid rgba(var(--gf-accent-rgb), 0.5)',
  };
  const quiet: React.CSSProperties = { minHeight: 44, display: 'inline-flex', alignItems: 'center', padding: '0 8px', fontSize: 13, color: 'var(--gf-text)', textDecoration: 'underline', background: 'none', border: 0, cursor: 'pointer' };
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0, 0, 0, 0.55)' }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-ai-over
        style={{ width: 'min(400px, calc(100vw - 24px))', maxHeight: 'calc(100dvh - 24px)', overflowY: 'auto', padding: '18px 20px 10px', borderRadius: 8, textAlign: 'center', background: 'var(--gf-bg)', border: '1px solid var(--gf-border)', boxShadow: '0 12px 40px rgba(0,0,0,0.6)' }}
      >
        <h2 style={{ margin: 0, fontFamily: 'var(--font-cinzel), Georgia, serif', fontSize: 26, fontWeight: 700, color: 'var(--gf-text-bright)' }}>{title}</h2>
        <p style={{ margin: '4px 0 14px', fontSize: 14, color: 'var(--gf-text)' }}>{detail}</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button type="button" autoFocus onClick={onAgain} style={{ ...button, color: 'var(--gf-bg-dark)', background: 'var(--gf-accent)' }}>Play again</button>
          <button type="button" onClick={onSwitch} style={button}>Switch decks</button>
          {onWaitingRoom ? (
            <button type="button" onClick={onWaitingRoom} style={{ ...button, gridColumn: '1 / -1' }}>Back to the waiting room</button>
          ) : (
            <>
              <Link href="/learn" style={button}>Back to lessons</Link>
              <Link href="/play" style={button}>Play other people</Link>
            </>
          )}
        </div>
        {won === (level === 'easy') && <button type="button" onClick={onLevel} style={quiet}>Play on {level === 'easy' ? 'Normal' : 'Easy'}</button>}
        <button type="button" onClick={onClose} style={quiet}>Look at the table</button>
        {!onWaitingRoom && <Link href="/achievements" style={quiet}>Achievements</Link>}
        <button type="button" onClick={onReport} style={quiet}>Report a problem</button>
      </div>
    </div>
  );
}
