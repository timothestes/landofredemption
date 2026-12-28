'use client';

import { ArrowLeft } from 'lucide-react';
import AiGame from '../ai/AiGame';
import WinAchievements from '../ai/WinAchievements';

/**
 * A game against the computer while the online game waits for someone to join.
 * It never leaves the page, which would close the online game. The game is kept
 * in the browser, so it can go on after the online one.
 */
export default function WaitingRoomComputerGame({ code, onBack }: { code: string; onBack: () => void }) {
  return (
    <div data-waiting-computer-game className="fixed inset-0 flex flex-col bg-background">
      <div className="flex h-9 shrink-0 items-center justify-between gap-3 border-b border-border px-2 text-sm">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-9 items-center gap-1.5 px-2 text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="h-4 w-4" />
          Waiting room
        </button>
        <p className="truncate px-2 text-muted-foreground">
          <span className="font-mono font-bold tracking-wider text-foreground">{code}</span> Waiting for an opponent
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <AiGame level="easy" onWaitingRoom={onBack} />
      </div>
      <WinAchievements inWaitingRoom />
    </div>
  );
}
