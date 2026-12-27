import Link from 'next/link';
import { Button } from '@/components/ui/button';

/**
 * The way into a game against the computer, on /play. It says which decks it
 * takes, because the lobby under it is where people pick their own.
 */
export function PlayComputerRow({ signedOut = false }: { signedOut?: boolean }) {
  return (
    <section
      data-play-computer
      aria-labelledby="play-computer"
      className="flex flex-col gap-3 border-y border-border/60 py-4 text-left sm:flex-row sm:items-center sm:justify-between sm:gap-6"
    >
      <div className="min-w-0">
        <h2 id="play-computer" className="font-semibold">Play the computer</h2>
        <p className="mt-0.5 text-sm font-medium">Starter decks only</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Pick Starter Deck K or L and the computer plays the other one. You can&apos;t bring your own deck yet.
          {signedOut && ' No account needed.'}
        </p>
      </div>
      <Button asChild variant="outline" className="h-11 shrink-0">
        <Link href="/play/ai" prefetch={false}>Pick a starter deck</Link>
      </Button>
    </section>
  );
}
