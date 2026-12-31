import { describe, expect, it } from 'vitest';
import { placeName, safePage } from '../page';
import { browserName, readBugReport } from '../report';

describe('safePage', () => {
  it('keeps the page and the deck, and nothing else of the query', () => {
    expect(safePage('https://landofredemption.com/decklist/card-search?deckId=ab-12&q=x#top')).toBe('/decklist/card-search?deckId=ab-12');
    expect(safePage('/tracker/reset-password?code=secret')).toBe('/tracker/reset-password');
    expect(safePage('/')).toBe('/');
  });

  it('leaves out what works like a password', () => {
    expect(safePage('/invite/s3cret')).toBe('/invite/…');
    expect(safePage('/invite/poster/s3cret?a=1')).toBe('/invite/poster/…');
    expect(safePage('/articles/preview/s3cret')).toBe('/articles/preview/…');
    expect(safePage('/invite/judge#s3cret')).toBe('/invite/judge');
    expect(safePage('/articles/a-story')).toBe('/articles/a-story');
    // Cleaned a second time on the server.
    expect(safePage(safePage('/invite/s3cret'))).not.toContain('s3cret');
  });

  it('is empty for what is no address', () => {
    expect(safePage('http://')).toBe('');
  });
});

it('names a page by its title, or its address', () => {
  expect(placeName('Rulings | Land of Redemption', '/rulings')).toBe('Rulings');
  expect(placeName('Land of Redemption – Redemption CCG Strategy', '/play')).toBe('/play');
  expect(placeName('Land of Redemption', '/')).toBe('Home page');
});

it('names a browser', () => {
  expect(browserName('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe('Firefox on Windows');
  expect(browserName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')).toBe('Safari on iPhone');
  expect(browserName('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 Edg/140.0')).toBe('Edge on Windows');
  expect(browserName('curl')).toBe('');
});

describe('readBugReport', () => {
  const form = (fields: Record<string, string>) => {
    const f = new FormData();
    for (const [name, value] of Object.entries(fields)) f.set(name, value);
    return f;
  };

  it('trims, cuts and checks', () => {
    expect(readBugReport(form({
      note: ' It broke ', place: 'x'.repeat(300), page: '/invite/s3cret', screen: '390x844', email: ' a@b.co ',
      game: '{"id":"12","createdAtMicros":"1767200000000000","turn":5,"more":"x"}',
    }))).toEqual({
      note: 'It broke', place: 'x'.repeat(200), page: '/invite/…', screen: '390x844', email: 'a@b.co', error: null,
      game: { id: '12', createdAtMicros: '1767200000000000', turn: 5 },
    });
    expect(readBugReport(form({ note: 'a', screen: '<b>', game: '{"id":1}' }))).toMatchObject({ screen: '', game: null, email: null });
  });

  it('refuses no words, too many, and a bad address', () => {
    expect(readBugReport(form({ note: '  ' }))).toBe('no note');
    expect(readBugReport(form({ note: 'x'.repeat(2001) }))).toBe('no note');
    expect(readBugReport(form({ note: 'a', email: 'nope' }))).toBe('bad email');
    expect(readBugReport(form({ note: 'a', email: 'a@b.co?cc=c@d.co,e' }))).toBe('bad email');
  });
});
