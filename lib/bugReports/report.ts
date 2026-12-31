import { safePage } from './page';

export const LONGEST_NOTE = 2000;
export const MOST_SCREENSHOTS = 3;

/** An online game a report came from. The first two name its row in game_records. */
export interface ReportedGame {
  id: string;
  createdAtMicros: string;
  turn: number;
}

export interface BugReport {
  note: string;
  place: string;
  page: string;
  screen: string;
  email: string | null;
  error: string | null;
  game: ReportedGame | null;
}

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
};

function readGame(json: string): ReportedGame | null {
  try {
    const { id, createdAtMicros, turn } = JSON.parse(json);
    const isNumber = (s: unknown) => typeof s === 'string' && /^\d{1,20}$/.test(s);
    return isNumber(id) && isNumber(createdAtMicros) && Number.isSafeInteger(turn) ? { id, createdAtMicros, turn } : null;
  } catch {
    return null;
  }
}

/** What a browser sent, or what is wrong with it. */
export function readBugReport(form: FormData): BugReport | 'no note' | 'bad email' {
  const note = text(form, 'note');
  if (!note || note.length > LONGEST_NOTE) return 'no note';
  const email = text(form, 'email');
  if (email && !/^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/.test(email.slice(0, 255))) return 'bad email';
  const screen = text(form, 'screen');
  return {
    note,
    place: text(form, 'place').slice(0, 200),
    page: safePage(text(form, 'page')),
    screen: /^\d{1,5}x\d{1,5}$/.test(screen) ? screen : '',
    email: email.slice(0, 255) || null,
    error: text(form, 'error').slice(0, 300) || null,
    game: readGame(text(form, 'game')),
  };
}

/** "Firefox on Windows", from the user agent. */
export function browserName(agent: string): string {
  const browser = [['Edg', 'Edge'], ['OPR', 'Opera'], ['SamsungBrowser', 'Samsung Internet'], ['Firefox', 'Firefox'], ['FxiOS', 'Firefox'], ['CriOS', 'Chrome'], ['Chrome', 'Chrome'], ['Safari', 'Safari']]
    .find(([mark]) => agent.includes(mark))?.[1];
  const system = [['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Android', 'Android'], ['Windows', 'Windows'], ['CrOS', 'ChromeOS'], ['Mac OS', 'Mac'], ['Linux', 'Linux']]
    .find(([mark]) => agent.includes(mark))?.[1];
  return [browser, system].filter(Boolean).join(' on ');
}
