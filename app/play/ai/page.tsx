import type { Metadata } from 'next';
import AiGame from './AiGame';

export const metadata: Metadata = {
  title: 'Play the computer',
  description: 'Play a starter deck game of Redemption against the computer',
};

export default function PlayAiPage() {
  return <AiGame />;
}
