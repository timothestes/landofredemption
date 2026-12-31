'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { lastPlayed, type PlayTab } from '../lib/playTab';
import { GameLobby, type GameLobbyProps } from './GameLobby';
import { PlayComputer } from './PlayComputer';

const TABS: { tab: PlayTab; name: string }[] = [
  { tab: 'computer', name: 'The computer' },
  { tab: 'people', name: 'Other people' },
];

interface PlayTabsProps {
  /** The tab a link asked for. */
  asked?: PlayTab;
  /** The tab to open on when no link asked for one. */
  first: PlayTab;
  /** What the lobby needs, or null when signed out. */
  lobby: Pick<GameLobbyProps, 'decks' | 'userId' | 'displayName' | 'hasUsername'> | null;
  /** The people tab when signed out. */
  children?: ReactNode;
}

export function PlayTabs({ asked, first, lobby, children }: PlayTabsProps) {
  const [tab, setTab] = useState<PlayTab>(asked ?? first);
  const [waiting, setWaiting] = useState(0);
  const buttons = useRef<Partial<Record<PlayTab, HTMLButtonElement | null>>>({});

  // The browser's Back button shows this page as it was before the game.
  useEffect(() => {
    const last = lastPlayed();
    if (!asked && last) setTab(last);
  }, [asked]);

  const open = (next: PlayTab) => {
    setTab(next);
    buttons.current[next]?.focus();
  };

  return (
    <>
      <div role="tablist" aria-label="Who to play" className="flex border-b border-border">
        {TABS.map(({ tab: key, name }) => (
          <button
            key={key}
            ref={(el) => { buttons.current[key] = el; }}
            id={`play-tab-${key}`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls={`play-panel-${key}`}
            tabIndex={tab === key ? 0 : -1}
            onClick={() => setTab(key)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') open(key === 'computer' ? 'people' : 'computer');
            }}
            className={cn(
              '-mb-px flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap border-b-2 px-1 font-semibold sm:text-lg transition-colors',
              tab === key ? 'border-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {name}
            {key === 'people' && waiting > 0 && (
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium tabular-nums text-foreground">
                {waiting} waiting
              </span>
            )}
          </button>
        ))}
      </div>
      <div id="play-panel-computer" role="tabpanel" aria-labelledby="play-tab-computer" hidden={tab !== 'computer'} className="pt-6">
        <PlayComputer signedOut={!lobby} />
      </div>
      {/* The lobby stays connected behind the other tab, so that the tab can say when someone is waiting. */}
      <div id="play-panel-people" role="tabpanel" aria-labelledby="play-tab-people" hidden={tab !== 'people'} className="pt-6">
        {lobby ? <GameLobby {...lobby} onWaiting={setWaiting} onPlayComputer={() => open('computer')} /> : children}
      </div>
    </>
  );
}
