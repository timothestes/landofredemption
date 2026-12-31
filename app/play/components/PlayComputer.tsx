'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { GiLaurelsTrophy } from 'react-icons/gi';
import { Button } from '@/components/ui/button';
import { getCardImageUrl, CARD_IMAGE_ASPECT_RATIO } from '@/app/shared/utils/cardImageUrl';
import { countWins, earnedByWins, MANY_WINS, winsOnAccount } from '@/lib/achievements/aiWins';
import { earn } from '@/lib/achievements/earn';
import { cn } from '@/lib/utils';
import { createClient } from '@/utils/supabase/client';
import { loadGame, savedScore, type Level, type SavedGame } from '../ai/savedGame';
import { STARTER_FACES, type StarterDeck } from '../lib/starterFaces';

const LEVELS: { level: Level; name: string }[] = [
  { level: 'easy', name: 'Easy' },
  { level: 'normal', name: 'Normal' },
];

interface PlayComputerProps {
  /** Says that no account is needed. */
  signedOut?: boolean;
  /** At the end of another page: smaller cards, a heading and no win count. */
  small?: boolean;
}

/**
 * The game against the computer, started right from the page: the two starter
 * decks face to face, or the game left unfinished in this browser.
 */
export function PlayComputer({ signedOut = false, small = false }: PlayComputerProps) {
  // Read after mount: the server cannot know what this browser holds.
  const [saved, setSaved] = useState<SavedGame | null>(null);
  useEffect(() => setSaved(loadGame()), []);

  return (
    <section data-play-computer aria-labelledby="play-computer" className={cn(small && 'border-y border-border/60 py-5 text-left')}>
      {saved
        ? <Unfinished game={saved} quiet={small} onNew={() => setSaved(null)} />
        : <FaceOff signedOut={signedOut} small={small} />}
      {!small && <Wins />}
    </section>
  );
}

function Face({ card, className, style }: { card: { name: string; img: string }; className?: string; style?: React.CSSProperties }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getCardImageUrl(card.img)}
      alt=""
      style={{ aspectRatio: CARD_IMAGE_ASPECT_RATIO, ...style }}
      className={cn('block rounded-sm bg-muted object-cover', className)}
    />
  );
}

function FaceOff({ signedOut, small }: { signedOut: boolean; small: boolean }) {
  const [level, setLevel] = useState<Level>('easy');
  const side = (deck: StarterDeck) => {
    const { hero, villain, about } = STARTER_FACES[deck];
    const width = small ? 'w-[64px] sm:w-[84px]' : 'w-[78px] sm:w-[108px]';
    // The Heroes stand in the middle, in front.
    const cards = deck === 'K' ? [villain, hero] : [hero, villain];
    return (
      <Link
        href={`/play/ai?deck=${deck}&level=${level}`}
        prefetch={false}
        className="group flex min-w-0 flex-col items-center rounded-md py-2 text-center"
      >
        <span className="flex justify-center py-2">
          {cards.map((card, i) => (
            <Face
              key={card.img}
              card={card}
              className={cn('relative', width, i === 1 && '-ml-[18%]', card === hero && 'z-[1]')}
              style={{ transform: `rotate(${i === 0 ? -6 : 6}deg)` }}
            />
          ))}
        </span>
        <span className="mt-3 inline-flex min-h-11 items-center rounded-md border border-border px-4 font-semibold transition-colors group-hover:bg-muted/40">
          Play Deck {deck}
        </span>
        <span className="mt-1.5 text-sm text-muted-foreground">{about}</span>
      </Link>
    );
  };
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h2 id="play-computer" className="text-lg font-semibold">{small ? 'Play the computer' : 'Pick a starter deck'}</h2>
        <div role="group" aria-label="How well the computer plays" className="flex shrink-0 rounded-md border border-border p-0.5">
          {LEVELS.map((l) => (
            <button
              key={l.level}
              type="button"
              aria-pressed={level === l.level}
              onClick={() => setLevel(l.level)}
              className={cn('min-h-10 rounded px-3 text-sm', level === l.level ? 'bg-muted font-semibold' : 'text-muted-foreground transition-colors hover:text-foreground')}
            >
              {l.name}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-1 sm:gap-3">
        {side('K')}
        <span className="pb-20 text-lg font-semibold text-muted-foreground">vs</span>
        {side('L')}
      </div>
      <p className="mt-3 text-balance text-center text-sm text-muted-foreground">
        Starter decks only for now. The computer plays the other one.
        {signedOut && ' No account needed.'}
      </p>
    </>
  );
}

function Unfinished({ game, quiet, onNew }: { game: SavedGame; quiet: boolean; onNew: () => void }) {
  const { state } = game.table;
  const [mine, theirs] = savedScore(game);
  const picture = 'w-[84px] sm:w-[104px]';
  return (
    <>
      {/* Where the page has a green button of its own, this one is not green. */}
      <h2 id="play-computer" className="text-lg font-semibold">Your game against the computer</h2>
      <div className="mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-4">
        <Face card={STARTER_FACES[game.deck].hero} className={picture} />
        <div className="text-center">
          <p className="text-4xl font-semibold tabular-nums">{mine} to {theirs}</p>
          <p className="mt-1 text-sm">Lost Souls rescued</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Turn {state.game.turn}{state.decision?.player === 0 && ', your move'}
          </p>
        </div>
        <Face card={STARTER_FACES[game.deck === 'K' ? 'L' : 'K'].villain} className={picture} />
      </div>
      <div className="mt-5 flex gap-3">
        <Button asChild variant={quiet ? 'outline' : 'default'} className="h-12 flex-1 text-base">
          <Link href="/play/ai?continue=1" prefetch={false}>Continue</Link>
        </Button>
        <Button variant="ghost" className="h-12" onClick={onNew}>New game</Button>
      </div>
    </>
  );
}

/** How far the player is to the achievement for many wins. */
function Wins() {
  const [wins, setWins] = useState<number | null>(null);
  useEffect(() => {
    const supabase = createClient();
    winsOnAccount(supabase).then((onAccount) => {
      const count = countWins(onAccount);
      setWins(count);
      // It took ten wins at first: whoever already had enough gets it here.
      if (count >= MANY_WINS) earn(supabase, earnedByWins(count));
    });
  }, []);
  return (
    <Link href="/achievements" prefetch={false} className="group mt-4 flex items-center gap-3 border-t border-border/60 pt-4">
      <GiLaurelsTrophy aria-hidden className={cn('h-8 w-8 shrink-0', wins !== null && wins >= MANY_WINS ? 'text-primary' : 'text-muted-foreground')} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between text-sm">
          <span className="font-medium underline-offset-2 group-hover:underline">Battle-tested</span>
          <span className="tabular-nums text-muted-foreground">
            {wins !== null && (wins >= MANY_WINS ? `${wins} wins` : `${wins} of ${MANY_WINS} wins`)}
          </span>
        </span>
        <span aria-hidden className="mt-2 grid grid-cols-5 gap-1">
          {Array.from({ length: MANY_WINS }, (_, i) => (
            <span key={i} className={cn('h-1.5 rounded-full', wins !== null && i < wins ? 'bg-primary' : 'bg-muted')} />
          ))}
        </span>
      </span>
    </Link>
  );
}
