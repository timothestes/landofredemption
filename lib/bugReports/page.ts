// Pages whose address works like a password.
const SECRET = /^(\/invite\/poster|\/invite(?!\/(?:poster|judge)(?:\/|$))|\/articles\/preview)\/[^/]+/;

/** The address of a page as a report may keep it: no fragment, no secrets, and of the query only the deck. */
export function safePage(address: string): string {
  let url: URL;
  try {
    url = new URL(address, 'https://landofredemption.com');
  } catch {
    return '';
  }
  const deck = url.searchParams.get('deckId');
  const path = url.pathname.replace(SECRET, '$1/…');
  return (path + (deck && /^[\w-]{1,64}$/.test(deck) ? `?deckId=${deck}` : '')).slice(0, 300);
}

/** What to call the page in the form: its title, or its address when it has none of its own. */
export function placeName(title: string, page: string): string {
  if (page === '/') return 'Home page';
  const name = title.split(' | ')[0].trim();
  return (name && !name.startsWith('Land of Redemption') ? name : page).slice(0, 200);
}
