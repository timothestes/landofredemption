'use client';

// A starter deck game against the computer: K against L, nothing else.
// Pick a deck here; AiTable plays the game on the online table.

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import TopNav from '@/components/top-nav';
import { getCardImageUrl, CARD_IMAGE_ASPECT_RATIO } from '@/app/shared/utils/cardImageUrl';
import { defOf } from '@/lib/battleRules/engine';
import { cn } from '@/lib/utils';
import { soulsRescuedBy } from '@/lib/battleRules/game';
import type { Table } from './offers';
import { loadGame, type Level, type SavedGame } from './savedGame';

// The table draws on a canvas, so it is never rendered on the server.
const AiTable = dynamic(() => import('./AiTable'), { ssr: false });

const DECKS = [
  { deck: 'K', brigades: 'Green, Purple and Pale Green', faces: ['David, Giant Slayer', 'Pharaoh, Ramses II'] },
  { deck: 'L', brigades: 'Clay, White and Black', faces: ['Moses, the Deliverer', 'Goliath, Fear Bringer'] },
] as const;

const LEVELS = [
  { level: 'easy', name: 'Easy', about: 'Makes mistakes. Good for your first games.' },
  { level: 'normal', name: 'Normal', about: 'Thinks ahead.' },
] as const;

const fresh = () => ({ id: crypto.randomUUID() as string, seed: Math.floor(Math.random() * 2 ** 31) });

/** A game to open with, in place of the deck picker. */
export type Start = 'continue' | { deck: 'K' | 'L'; level: Level };

interface AiGameProps {
  start?: Start;
  /** The level the picker opens on. */
  level?: Level;
  /** Played while waiting for an online opponent: the way back to the waiting room, which nothing here may leave by itself. */
  onWaitingRoom?: () => void;
}

export default function AiGame({ start, level = 'normal', onWaitingRoom }: AiGameProps) {
  const [game, setGame] = useState<{ id: string; deck: 'K' | 'L'; seed: number; level: Level; table?: Table } | null>(null);
  // The browser holds the saved game, so what to open with is settled after mount.
  const [opening, setOpening] = useState(start !== undefined);
  useEffect(() => {
    if (!start) return;
    if (start === 'continue') {
      const saved = loadGame();
      if (saved) setGame({ id: crypto.randomUUID(), ...saved });
    } else setGame({ ...start, ...fresh() });
    // A reload offers the game to go on with, not a new one.
    window.history.replaceState(null, '', '/play/ai');
    setOpening(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (opening) return null;
  if (!game) return <PickDeck level={level} inWaitingRoom={!!onWaitingRoom} onPick={(deck, level) => setGame({ deck, level, ...fresh() })} onContinue={(saved) => setGame({ id: crypto.randomUUID(), ...saved })} />;
  return (
    <AiTable
      key={game.seed}
      {...game}
      onWaitingRoom={onWaitingRoom}
      onAgain={() => setGame({ deck: game.deck, level: game.level, ...fresh() })}
      onSwitch={() => setGame({ deck: game.deck === 'K' ? 'L' : 'K', level: game.level, ...fresh() })}
      onLevel={() => setGame({ deck: game.deck, level: game.level === 'easy' ? 'normal' : 'easy', ...fresh() })}
    />
  );
}

function PickDeck({ level: firstLevel, inWaitingRoom, onPick, onContinue }: { level: Level; inWaitingRoom: boolean; onPick: (deck: 'K' | 'L', level: Level) => void; onContinue: (game: SavedGame) => void }) {
  const [saved, setSaved] = useState<SavedGame | null>(null);
  const [level, setLevel] = useState<Level>(firstLevel);
  useEffect(() => setSaved(loadGame()), []);
  return (
    <>
      {!inWaitingRoom && <TopNav />}
      <div className="mx-auto w-full max-w-lg px-4 py-6 sm:py-10">
        <h1 className="font-cinzel text-3xl font-bold tracking-tight">Play the computer</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Pick a starter deck and the computer plays the other one. The first to rescue 5 Lost Souls wins. The computer can’t see your hand.
        </p>
        <p className="mt-2 text-sm font-semibold">
          Only the two starter decks can be played for now. Bringing your own deck is planned.
        </p>
        {saved && (
          <button
            type="button"
            onClick={() => onContinue(saved)}
            className="mt-6 flex w-full items-center justify-between rounded-md bg-primary px-4 py-3 text-left font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Continue your game
            <span className="text-sm font-normal">
              Deck {saved.deck}, turn {saved.table.state.game.turn}, {soulsRescuedBy(saved.table.state, 0)} to {soulsRescuedBy(saved.table.state, 1)}
            </span>
          </button>
        )}
        <fieldset className="mt-6 grid grid-cols-2 gap-2">
          <legend className="mb-2 text-sm font-semibold">How well should it play?</legend>
          {LEVELS.map((l) => (
            <label
              key={l.level}
              className={cn(
                'cursor-pointer rounded-md border px-3 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                level === l.level ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted/40',
              )}
            >
              <input type="radio" name="level" className="sr-only" checked={level === l.level} onChange={() => setLevel(l.level)} />
              <span className="block font-semibold">{l.name}</span>
              <span className="block text-sm text-muted-foreground">{l.about}</span>
            </label>
          ))}
        </fieldset>
        <div className="mt-6 divide-y divide-border/60 border-y border-border/60">
          {DECKS.map(({ deck, brigades, faces }) => (
            <button
              key={deck}
              type="button"
              onClick={() => onPick(deck, level)}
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
