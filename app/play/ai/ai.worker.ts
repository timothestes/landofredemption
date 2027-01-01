// The AI thinks here, off the page's own thread, so the table never freezes.
import { chooseMove, easyMove } from '@/lib/battleRules/ai';
import type { GameState } from '@/lib/battleRules/game';
import type { Level } from './savedGame';

self.onmessage = ({ data: { state: s, level } }: MessageEvent<{ state: GameState; level: Level }>) => {
  // In 400 test games against Easy, a player making 30% random moves won 58%.
  if (level === 'easy') return self.postMessage(easyMove(s, Math.random));
  // A Dominant is offered after every action, so those questions get less time.
  const milliseconds = s.decision?.kind === 'dominant' ? 300 : 700;
  self.postMessage(chooseMove(s, { playouts: Infinity, milliseconds }));
};
