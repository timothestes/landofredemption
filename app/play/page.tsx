import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import Link from 'next/link';
import TopNav from '@/components/top-nav';
import { GameLobby } from './components/GameLobby';
import { PlayTabs } from './components/PlayTabs';
import { asPlayTab, PLAY_TAB_COOKIE } from './lib/playTab';
import { Button } from '@/components/ui/button';

export const metadata = {
  title: 'Play',
  description: 'Play Redemption in your browser, against the computer or other people',
};

export default async function PlayPage({ searchParams }: { searchParams: Promise<{ join?: string; tab?: string }> }) {
  const params = await searchParams;
  const asked = asPlayTab(params.tab);
  const first = asPlayTab((await cookies()).get(PLAY_TAB_COOKIE)?.value) ?? 'computer';
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const returnPath = params.join ? `/play?join=${encodeURIComponent(params.join)}` : '/play?tab=people';
    const signIn = (
      <>
        <p className="text-muted-foreground mb-6">
          Sign in to your account to create or join games.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Button asChild size="lg">
            <Link href={`/sign-in?redirectTo=${encodeURIComponent(returnPath)}`}>Sign in</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/sign-up">Create an account</Link>
          </Button>
        </div>
      </>
    );
    const learnFirst = (
      <p className="mt-6 text-center text-sm text-muted-foreground">
        New here?{' '}
        <Link
          href="/learn"
          prefetch={false}
          className="inline-flex min-h-11 items-center underline underline-offset-2 transition-colors hover:text-foreground"
        >
          Learn to play first
        </Link>
      </p>
    );

    return (
      <>
        <TopNav />
        {params.join ? (
          <div className="container mx-auto px-4 py-16 max-w-md text-center">
            <h1 className="text-3xl font-bold mb-3 font-cinzel custom-gradient-text">Play Online</h1>
            {signIn}
            {learnFirst}
          </div>
        ) : (
          <div className="container mx-auto px-4 py-8 max-w-lg">
            <h1 className="text-3xl font-bold mb-6 font-cinzel custom-gradient-text">Play</h1>
            <PlayTabs asked={asked} first={first} lobby={null}>
              <div className="py-6 text-center">{signIn}</div>
            </PlayTabs>
            {learnFirst}
          </div>
        )}
      </>
    );
  }

  const [{ data: decks }, { data: profile }] = await Promise.all([
    supabase
      .from('decks')
      .select('id, name, format, card_count, preview_card_1, preview_card_2, paragon, last_played_at')
      .eq('user_id', user.id)
      .order('last_played_at', { ascending: false, nullsFirst: false })
      .order('updated_at', { ascending: false }),
    supabase
      .from('profiles')
      .select('username')
      .eq('id', user.id)
      .single(),
  ]);

  const username = profile?.username ?? null;

  const lobby = {
    decks: decks || [],
    userId: user.id,
    displayName: username || user.user_metadata?.display_name || user.email?.split('@')[0] || 'Player',
    hasUsername: !!username,
  };

  return (
    <>
    <TopNav />
    <div className="container mx-auto px-4 py-8 max-w-lg">
      <h1 className="text-3xl font-bold mb-6 font-cinzel custom-gradient-text">{params.join ? 'Play Online' : 'Play'}</h1>
      {params.join ? <GameLobby {...lobby} /> : <PlayTabs asked={asked} first={first} lobby={lobby} />}
    </div>
    </>
  );
}
