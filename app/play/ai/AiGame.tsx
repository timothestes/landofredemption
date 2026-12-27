'use client';

// A starter deck game against the computer: K against L, nothing else.
// Pick a deck here; AiTable plays the game on the online table.

import { useState } from 'react';
import dynamic from 'next/dynamic';
import TopNav from '@/components/top-nav';
import { getCardImageUrl, CARD_IMAGE_ASPECT_RATIO } from '@/app/shared/utils/cardImageUrl';
import { defOf } from '@/lib/battleRules/engine';
import { cn } from '@/lib/utils';

// The table draws on a canvas, so it is never rendered on the server.
const AiTable = dynamic(() => import('./AiTable'), { ssr: false });

const DECKS = [
  { deck: 'K', brigades: 'Green, Purple and Pale Green', faces: ['David, Giant Slayer', 'Pharaoh, Ramses II'] },
  { deck: 'L', brigades: 'Clay, White and Black', faces: ['Moses, the Deliverer', 'Goliath, Fear Bringer'] },
] as const;

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

export default function AiGame() {
  const [game, setGame] = useState<{ deck: 'K' | 'L'; seed: number } | null>(null);
  if (!game) return <PickDeck onPick={(deck) => setGame({ deck, seed: newSeed() })} />;
  return (
    <AiTable
      key={game.seed}
      {...game}
      onAgain={() => setGame({ ...game, seed: newSeed() })}
      onSwitch={() => setGame({ deck: game.deck === 'K' ? 'L' : 'K', seed: newSeed() })}
    />
  );
}

function PickDeck({ onPick }: { onPick: (deck: 'K' | 'L') => void }) {
  return (
    <>
      <TopNav />
      <div className="mx-auto w-full max-w-lg px-4 py-6 sm:py-10">
        <h1 className="font-cinzel text-3xl font-bold tracking-tight">Play the computer</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Pick a starter deck and the computer plays the other one. The first to rescue 5 Lost Souls wins. The computer can’t see your hand.
        </p>
        <p className="mt-2 text-sm font-semibold">
          Only the two starter decks can be played for now. Bringing your own deck is planned.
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
