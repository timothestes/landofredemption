// The AI thinks here, off the page's own thread, so the table never freezes.
import { chooseMove } from '@/lib/battleRules/ai';
import type { GameState } from '@/lib/battleRules/game';

self.onmessage = ({ data: s }: MessageEvent<GameState>) => {
  // A Dominant is offered after every action, so those questions get less time.
  const milliseconds = s.decision?.kind === 'dominant' ? 300 : 700;
  self.postMessage(chooseMove(s, { playouts: Infinity, milliseconds }));
};
