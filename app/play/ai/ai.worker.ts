// The AI thinks here, off the page's own thread, so the table never freezes.
import { chooseMove, quickMove } from '@/lib/battleRules/ai';
import type { GameState } from '@/lib/battleRules/game';
import type { Level } from './savedGame';

self.onmessage = ({ data: { state: s, level } }: MessageEvent<{ state: GameState; level: Level }>) => {
  // Easy: first glances, and a third of its moves at random. In 100 test games, a player making 30% random moves won 66.
  if (level === 'easy') return self.postMessage(quickMove(s, Math.random, 0.35));
  // A Dominant is offered after every action, so those questions get less time.
  const milliseconds = s.decision?.kind === 'dominant' ? 300 : 700;
  self.postMessage(chooseMove(s, { playouts: Infinity, milliseconds }));
};
