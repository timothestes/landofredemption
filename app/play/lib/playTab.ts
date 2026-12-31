/** The two sides of the Play page. */
export type PlayTab = 'computer' | 'people';

/** A cookie, so that the server already draws the right tab. */
export const PLAY_TAB_COOKIE = 'lor-play-tab';

export const asPlayTab = (value: string | undefined): PlayTab | undefined =>
  value === 'computer' || value === 'people' ? value : undefined;

/** What the player last started in this browser: a game against the computer, or one with people. */
export function lastPlayed(): PlayTab | undefined {
  const cookie = document.cookie.split('; ').find((c) => c.startsWith(`${PLAY_TAB_COOKIE}=`));
  return asPlayTab(cookie?.slice(PLAY_TAB_COOKIE.length + 1));
}

/** Called as a game starts, not when a tab is only looked at. */
export function rememberPlayed(tab: PlayTab) {
  document.cookie = `${PLAY_TAB_COOKIE}=${tab}; path=/; max-age=31536000; samesite=lax`;
}
