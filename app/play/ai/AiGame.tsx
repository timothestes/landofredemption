'use client';

// A starter deck game against the computer: K against L, nothing else.
// The rules (lib/battleRules) list every legal move, so the table only shows
// the cards and offers those moves. The computer picks its own in a worker.

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import TopNav from '@/components/top-nav';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { getCardImageUrl, CARD_IMAGE_ASPECT_RATIO } from '@/app/shared/utils/cardImageUrl';
import {
  charactersOf, defOf, handOf, isNegated, numbersOf, type Card, type Player,
} from '@/lib/battleRules/engine';
import { createGame, soulsRescuedBy, SOULS_TO_WIN, type GameState } from '@/lib/battleRules/game';
import { cn } from '@/lib/utils';
import { advanceTable, settle, type Table } from './offers';

const ME: Player = 0;
const AI: Player = 1;
/** How long each of the computer's moves stays on screen before the next, so it can be followed. */
const PACE_MS = 1100;

const DECKS = [
  { deck: 'K', brigades: 'Green, Purple and Pale Green', faces: ['David, Giant Slayer', 'Pharaoh, Ramses II'] },
  { deck: 'L', brigades: 'Clay, White and Black', faces: ['Moses, the Deliverer', 'Goliath, Fear Bringer'] },
] as const;

/** One thing the person can do. `from` is the state it is a move in. */
interface Action {
  label: string;
  cards: number[];
  from: 'state' | 'held';
  index: number;
}

export default function AiGame() {
  const [table, setTable] = useState<Table | null>(null);

  function start(deck: 'K' | 'L') {
    const seed = Math.floor(Math.random() * 2 ** 31);
    setTable(settle(createGame({ decks: deck === 'K' ? ['K', 'L'] : ['L', 'K'], seed }), ME));
  }

  if (!table) return <PickDeck onPick={start} />;
  return <Board table={table} setTable={setTable} onNewGame={() => setTable(null)} />;
}

function PickDeck({ onPick }: { onPick: (deck: 'K' | 'L') => void }) {
  return (
    <>
      <TopNav />
      <div className="mx-auto w-full max-w-lg px-4 py-6 sm:py-10">
        <h1 className="font-cinzel text-3xl font-bold tracking-tight">Play the computer</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          A full game with the two starter decks. Pick yours and the computer plays the other. It can’t see your hand.
        </p>
        <div className="mt-6 divide-y divide-border/60 border-y border-border/60">
          {DECKS.map(({ deck, brigades, faces }) => (
            <button
              key={deck}
              type="button"
              onClick={() => onPick(deck)}
              className="flex w-full items-center gap-4 px-2 py-4 text-left transition-colors hover:bg-muted/40"
            >
              <span className="flex shrink-0 gap-1">
                {faces.map((name) => (
                  <Picture key={name} name={name} deck={deck} className="w-14" />
                ))}
              </span>
              <span>
                <span className="block font-semibold">Play Starter Deck {deck}</span>
                <span className="block text-sm text-muted-foreground">{brigades}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

// ─── The table ──────────────────────────────────────────────────────

interface BoardProps {
  table: Table;
  setTable: (t: Table) => void;
  onNewGame: () => void;
}

function Board({ table, setTable, onNewGame }: BoardProps) {
  const s = table.state;
  const myChoice = s.decision?.player === ME;
  const over = s.game.stage === 'over';
  const [openCard, setOpenCard] = useState<number | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState<{ title: string; cards: Card[] } | null>(null);

  // The computer's move.
  useEffect(() => {
    if (!s.decision || s.decision.player !== AI) return;
    const { decision } = s;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const worker = new Worker(new URL('./ai.worker.ts', import.meta.url));
    worker.onmessage = ({ data: index }: MessageEvent<number>) => {
      // Declining a Dominant is not something to watch.
      const quiet = decision.kind === 'dominant' && index === decision.options.length - 1;
      timer = setTimeout(() => setTable(advanceTable(table, index, ME)), quiet ? 0 : Math.max(0, PACE_MS - (Date.now() - started)));
    };
    worker.onerror = () => setFailed(true);
    worker.postMessage({ ...s, log: [] });
    return () => {
      worker.terminate();
      clearTimeout(timer);
    };
  }, [s, table, setTable]);

  // "You may look at a hand": show it.
  const read = useRef(0);
  useEffect(() => {
    const fresh = s.log.slice(read.current);
    read.current = s.log.length;
    const me = s.names[ME].replace(/^The/, 'the');
    const look = fresh.find((line) => line.includes(`lets ${me} look at`));
    if (!look) return;
    setShown({
      title: look.includes('Reserve') ? 'The computer’s hand and Reserve' : 'The computer’s hand',
      cards: s.cards.filter((c) => c.owner === AI && (c.zone === 'hand' || (c.zone === 'reserve' && look.includes('Reserve')))),
    });
  }, [s]);

  const actions = useMemo((): Action[] => {
    if (!s.decision || s.decision.player !== ME) return [];
    const list: Action[] = s.decision.options.map((o, index) => ({ label: o.label, cards: o.cards, from: 'state', index }));
    const held = table.held?.decision?.options.slice(0, -1) ?? [];
    return [...list, ...held.map((o, index): Action => ({ label: o.label, cards: o.cards, from: 'held', index }))];
  }, [s, table.held]);

  function act(a: Action) {
    setOpenCard(null);
    setTable(advanceTable(a.from === 'held' ? { state: table.held! } : table, a.index, ME));
  }

  const actionsFor = (id: number) => actions.filter((a) => a.cards[0] === id);
  const onTable = (c: Card) => c.zone === 'territory' || c.zone === 'battle' || c.zone === 'bondage' || (c.zone === 'hand' && c.owner === ME);
  // Cards that can't be tapped on the table (in a deck, a Reserve, a pile) are laid out in the panel.
  const elsewhere = [...new Set(actions.map((a) => a.cards[0]))].filter((id) => id !== undefined && !onTable(s.cards[id])).map((id) => s.cards[id]);
  const plain = actions.filter((a) => a.cards.length === 0);
  const tile = (c: Card) => (
    <Tile key={c.id} s={s} card={c} live={actionsFor(c.id).length > 0} onOpen={() => setOpenCard(c.id)} />
  );

  const fighting = charactersOf(s, ME).length > 0 || charactersOf(s, AI).length > 0;
  const battle = useRef<HTMLElement>(null);
  useEffect(() => {
    if (fighting) battle.current?.scrollIntoView({ block: 'center' });
  }, [fighting]);
  const zone = (owner: Player, name: Card['zone']) => s.cards.filter((c) => c.owner === owner && c.zone === name);
  // Each weapon sits right after the character carrying it.
  const territory = (owner: Player) => {
    const cards = zone(owner, 'territory');
    return cards.filter((c) => c.equippedTo === undefined).flatMap((c) => [c, ...cards.filter((w) => w.equippedTo === c.id)]);
  };
  // "Look at the top cards": the ones that can't be taken are shown too.
  const look = s.decision?.options[0].then.find((t) => t.t === 'top');
  const seenOnly = myChoice && look?.t === 'top' ? s.decks[ME].slice(0, look.look).filter((id) => !actionsFor(id).length).map((id) => s.cards[id]) : [];
  const inBattle = (side: Player) => s.cards.filter((c) => c.zone === 'battle' && c.side === side);

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex min-h-11 items-center justify-between gap-2 border-b border-border px-3 text-sm">
        <Link href="/play" className="inline-flex min-h-11 items-center text-muted-foreground transition-colors hover:text-foreground">
          Leave
        </Link>
        <span className="tabular-nums">
          {over ? 'Game over' : `Turn ${s.game.turn}: ${s.active === ME ? 'yours' : 'the computer’s'}`}
        </span>
        <button type="button" onClick={() => setShowLog(true)} className="min-h-11 text-muted-foreground transition-colors hover:text-foreground">
          Game log
        </button>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-3">
          <Side label="Computer" s={s} player={AI} />
          <Row label="Computer’s territory" empty="Nothing in territory">
            {zone(AI, 'bondage').map((c) => tile(c))}
            {territory(AI).map((c) => tile(c))}
          </Row>

          {fighting && (
            <section ref={battle} aria-label="Battle" className="border-y border-primary/60 bg-muted/40 py-2">
              {[AI, ME].map((p) => (
                <div key={p} className="flex items-center gap-3 px-1 py-1">
                  <div className="w-16 shrink-0 text-center">
                    <div className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{p === ME ? 'You' : 'Computer'}</div>
                    <div className="text-lg font-semibold tabular-nums">
                      {numbersOf(s, p as Player).strength} / {numbersOf(s, p as Player).toughness}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">{inBattle(p as Player).map((c) => tile(c))}</div>
                </div>
              ))}
            </section>
          )}

          <Row label="Your territory" empty="Nothing in territory">
            {territory(ME).map((c) => tile(c))}
            {zone(ME, 'bondage').map((c) => tile(c))}
          </Row>
          <Side label="You" s={s} player={ME} />
        </div>
      </main>

      <footer className="border-t border-border bg-card px-3 py-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-5xl">
          {/* Always in reach: one row that scrolls sideways. */}
          <section aria-label="Your hand" className="-mx-3 flex gap-1.5 overflow-x-auto px-3 py-1">
            {handOf(s, ME).map((c) => tile(c))}
          </section>
          <p className="mt-1 truncate text-xs text-muted-foreground">{s.log.at(-1)}</p>
          {over ? (
            <div className="mt-1 flex items-center justify-between gap-3">
              <p className="font-semibold">{result(s)}</p>
              <Button size="lg" onClick={onNewGame}>New game</Button>
            </div>
          ) : failed ? (
            <div className="mt-1 flex items-center justify-between gap-3">
              <p className="text-sm">The computer stopped working. Its turn can’t go on.</p>
              <Button size="lg" onClick={onNewGame}>New game</Button>
            </div>
          ) : myChoice ? (
            <>
              <p className="mt-1 text-sm font-medium">{s.decision!.prompt}</p>
              {elsewhere.length + seenOnly.length > 0 && (
                <div className="mt-2 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto p-1">{[...elsewhere, ...seenOnly].map((c) => tile(c))}</div>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {plain.map((a) => (
                  <Button key={`${a.from}${a.index}`} size="lg" variant={s.decision!.kind === 'turn' ? 'default' : 'outline'} className="px-4" onClick={() => act(a)}>
                    {a.label}
                  </Button>
                ))}
                {actions.some((a) => a.cards.length > 0) && (
                  <span className="text-xs text-muted-foreground">Or tap a card outlined in green.</span>
                )}
              </div>
            </>
          ) : (
            <p className="mt-1 text-sm font-medium">The computer is thinking…</p>
          )}
        </div>
      </footer>

      <Dialog open={openCard !== null} onOpenChange={() => setOpenCard(null)}>
        {openCard !== null && (
          <div className="flex max-h-[95dvh] w-[min(92vw,22rem)] flex-col gap-2 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <Picture name={s.cards[openCard].name} deck={s.cards[openCard].deck} className="mx-auto w-[min(70vw,17rem)]" />
            {actionsFor(openCard).map((a) => (
              <Button key={`${a.from}${a.index}`} size="lg" className="h-auto min-h-11 whitespace-normal py-2" onClick={() => act(a)}>
                {a.label}
              </Button>
            ))}
            <Button size="lg" variant="outline" onClick={() => setOpenCard(null)}>Close</Button>
          </div>
        )}
      </Dialog>

      <Dialog open={shown !== null} onOpenChange={() => setShown(null)}>
        {shown && (
          <Panel title={shown.title} onClose={() => setShown(null)}>
            <div className="flex flex-wrap gap-2">
              {shown.cards.map((c) => <Picture key={c.id} name={c.name} deck={c.deck} className="w-24" />)}
            </div>
          </Panel>
        )}
      </Dialog>

      <Dialog open={showLog} onOpenChange={setShowLog}>
        <Panel title="Game log" onClose={() => setShowLog(false)}>
          <ol className="space-y-1 text-sm">
            {s.log.map((line, i) => (
              <li key={i} className={cn(line.startsWith('Turn ') && 'pt-3 font-semibold')}>{line}</li>
            ))}
          </ol>
        </Panel>
      </Dialog>
    </div>
  );
}

function result(s: GameState): string {
  const score = `${soulsRescuedBy(s, ME)} to ${soulsRescuedBy(s, AI)}`;
  if (s.game.winner === 'tie') return `A tie, ${score}.`;
  return `${s.game.winner === ME ? 'You win' : 'The computer wins'}${s.game.timeout ? ' on time' : ''}, ${score}.`;
}

function Side({ label, s, player }: { label: string; s: GameState; player: Player }) {
  const count = (zone: Card['zone']) => s.cards.filter((c) => c.owner === player && c.zone === zone).length;
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border/60 py-2 text-xs text-muted-foreground">
      <span className="text-sm font-semibold text-foreground">
        {label} ({s.names[player].replace(/^The | player$/g, '')})
      </span>
      <span className="text-sm font-semibold tabular-nums text-foreground">
        {soulsRescuedBy(s, player)} of {SOULS_TO_WIN} souls
      </span>
      <span className="tabular-nums">Hand {count('hand')}</span>
      <span className="tabular-nums">Deck {count('deck')}</span>
      <span className="tabular-nums">Reserve {count('reserve')}</span>
      <span className="tabular-nums">Discard {count('discard')}</span>
      {count('pile') > 0 && <span className="tabular-nums">Face-down Artifacts {count('pile')}</span>}
    </div>
  );
}

function Row({ label, empty, children }: { label: string; empty: string; children: React.ReactNode }) {
  const none = Array.isArray(children) && children.flat().length === 0;
  return (
    <section aria-label={label} className="py-2">
      {none ? <p className="py-4 text-xs text-muted-foreground">{empty}</p> : <div className="flex flex-wrap gap-1.5">{children}</div>}
    </section>
  );
}

function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div
      className="flex max-h-[85dvh] w-[min(92vw,32rem)] flex-col rounded-md border border-border bg-card p-4"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Button variant="ghost" size="lg" className="px-3" onClick={onClose}>Close</Button>
      </div>
      <div className="overflow-y-auto">{children}</div>
    </div>
  );
}

/** A card on the table: green when there is something to do with it. */
function Tile({ s, card, live, onOpen }: { s: GameState; card: Card; live: boolean; onOpen: () => void }) {
  const carried = card.zone === 'territory' && card.equippedTo !== undefined;
  const negated = isNegated(s, card.id);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${card.name}${carried ? `, carried by ${s.cards[card.equippedTo!].name}` : ''}${negated ? ', negated' : ''}${live ? ', can be played' : ''}`}
      className={cn('relative shrink-0 rounded-sm', carried && '-ml-8 translate-y-3', live && 'outline outline-[3px] outline-primary')}
    >
      <Picture name={card.name} deck={card.deck} className={cn('w-14 sm:w-20', negated && 'opacity-50 grayscale')} />
      {negated && <span className="absolute inset-x-0 top-1/2 bg-background/90 text-[11px] font-semibold">Negated</span>}
    </button>
  );
}

function Picture({ name, deck, className }: { name: string; deck: 'K' | 'L'; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getCardImageUrl(defOf({ name, deck }).imgFile)}
      alt={name}
      style={{ aspectRatio: CARD_IMAGE_ASPECT_RATIO }}
      className={cn('block rounded-sm bg-muted object-cover', className)}
    />
  );
}
