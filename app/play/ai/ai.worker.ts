// The AI thinks here, off the page's own thread, so the table never freezes.
import { chooseMove, quickMove } from '@/lib/battleRules/ai';
import type { GameState } from '@/lib/battleRules/game';
import type { Level } from './savedGame';

self.onmessage = ({ data: { state: s, level } }: MessageEvent<{ state: GameState; level: Level }>) => {
  // Easy: first glances, and one move in five at random.
  if (level === 'easy') return self.postMessage(quickMove(s, Math.random, 0.2));
  // A Dominant is offered after every action, so those questions get less time.
  const milliseconds = s.decision?.kind === 'dominant' ? 300 : 700;
  self.postMessage(chooseMove(s, { playouts: Infinity, milliseconds }));
};
