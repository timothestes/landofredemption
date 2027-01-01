'use client';

// A line of small buttons with its name in front ("Move  Territory  Discard  Reserve"), so that a
// card's menu takes one line where it took four.

const serif = 'var(--font-cinzel), Georgia, serif';

export function MenuChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div data-menu-chips style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '3px 14px' }}>
      <div
        style={{
          // As tall as a chip: in line with the first line of them.
          display: 'flex', alignItems: 'center', minHeight: 28, minWidth: 70, flexShrink: 0, color: 'var(--gf-text)', opacity: 0.75, fontFamily: serif, fontSize: 10,
          textTransform: 'uppercase', letterSpacing: '0.08em',
        }}
      >
        {label}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 5, minHeight: 28 }}>{children}</div>
    </div>
  );
}

interface MenuChipProps {
  children: React.ReactNode;
  onClick: () => void;
  /** For a mark the card can have: lit with a check when it has it. Left out for a plain button. */
  on?: boolean;
  /** The whole name, where the chip is short because its line says the rest ("Top" of "Deck"). */
  name?: string;
  lessonItem?: string;
}

export function MenuChip({ children, onClick, on, name, lessonItem }: MenuChipProps) {
  const background = on ? 'var(--gf-hover-strong)' : 'transparent';
  return (
    <button
      type="button"
      data-menu-chip
      data-lesson-item={lessonItem}
      aria-label={name}
      aria-pressed={on}
      title={on ? 'Click to take it off' : name}
      onClick={onClick}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--gf-hover)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = background; }}
      style={{
        padding: '4px 9px', background, cursor: 'pointer', textAlign: 'left',
        border: `1px solid ${on ? 'var(--gf-accent)' : 'var(--gf-border)'}`, borderRadius: 4,
        color: on ? 'var(--gf-text-bright)' : 'var(--gf-text)', fontSize: 12, fontFamily: serif,
      }}
    >
      {on && '✓ '}{children}
    </button>
  );
}
