import type { Metadata } from 'next';
import AiGame, { type Start } from './AiGame';

export const metadata: Metadata = {
  title: 'Play the computer',
  description: 'Play a starter deck game of Redemption against the computer',
};

/** The Play page links here with the deck and level already picked, or to go on with a game. The lessons only set the level. */
export default async function PlayAiPage({ searchParams }: { searchParams: Promise<{ deck?: string; level?: string; continue?: string }> }) {
  const params = await searchParams;
  const level = params.level === 'easy' ? 'easy' : 'normal';
  const start: Start | undefined = params.continue ? 'continue' : params.deck === 'K' || params.deck === 'L' ? { deck: params.deck, level } : undefined;
  return <AiGame start={start} level={level} />;
}
