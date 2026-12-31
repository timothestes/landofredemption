/** The two sides of the Play page. */
export type PlayTab = 'computer' | 'people';

/** A cookie, so that the server already draws the right tab. */
export const PLAY_TAB_COOKIE = 'lor-play-tab';

export const asPlayTab = (value: string | undefined): PlayTab | undefined =>
  value === 'computer' || value === 'people' ? value : undefined;

/**
 * Where someone starts who has no last game in this browser: on people when
 * their account is more than 7 months old, as they most likely play online already.
 */
export function firstTab(accountCreatedAt: string | undefined, now = new Date()): PlayTab {
  if (!accountCreatedAt) return 'computer';
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - 7);
  return new Date(accountCreatedAt) < cutoff ? 'people' : 'computer';
}

/** What the player last started in this browser: a game against the computer, or one with people. */
export function lastPlayed(): PlayTab | undefined {
  const cookie = document.cookie.split('; ').find((c) => c.startsWith(`${PLAY_TAB_COOKIE}=`));
  return asPlayTab(cookie?.slice(PLAY_TAB_COOKIE.length + 1));
}

/** Called as a game starts, not when a tab is only looked at. */
export function rememberPlayed(tab: PlayTab) {
  document.cookie = `${PLAY_TAB_COOKIE}=${tab}; path=/; max-age=31536000; samesite=lax`;
}
