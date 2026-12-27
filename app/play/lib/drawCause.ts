// Which card probably caused each draw this phase.
//
// Most draws are made with the Draw button, so the log does not name a card.
// This reads the abilities of the cards that came into play before the draw
// and picks the one whose text allows it. When two cards would fit it says
// nothing: a wrong tick in the Negate prompt is worse than no tick.

import { isCharacterCard } from '@/lib/cards/cardAbilities';
import { currentPhase, type LoggedAction } from '@/spacetimedb/src/negate';

interface DrawRule {
  /** Who draws, seen from the player who played the card. */
  by: 'controller' | 'opponent' | 'anyone';
  allows: (count: number) => boolean;
}

export interface DrawCause {
  /** '' when the log names the card without its id. */
  cardId: string;
  cardName: string;
  /** True when the log says so (a right-click ability); false for a guess. */
  known: boolean;
}

const WORDS: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };

/** The draws a card's ability allows when it is played. */
export function drawRules(ability: string): DrawRule[] {
  const text = ability
    .replace(/STAR:.*?(?= \/ |\b[A-Z]{2,}:|$)/g, ' ') // used in the pre-game phase
    .replace(/\b([ON])\.T\./g, '$1T');
  const rules: DrawRule[] = [];
  for (const sentence of text.split(/[.;:]/)) {
    if (/\bupkeep\b/i.test(sentence)) continue;
    const draw = /\bdraws? (?:and\/or \w+ )?(up to )?(an equal|until|the top|\d+|x|a|one|two|three|four|five|six|seven|eight)\b/gi;
    for (const m of sentence.matchAll(draw)) {
      const before = sentence.slice(0, m.index);
      const after = sentence.slice(m.index + m[0].length);
      const word = m[2].toLowerCase();
      const count = word === 'the top' ? 1 : WORDS[word] ?? Number(word); // NaN: X, an equal number, until
      const limit = Number(after.match(/^ (?:cards )?\((?:limit|max|maximum) (\d+)/i)?.[1] ?? Infinity);
      const instead = Number(after.match(/^ (?:cards )?\(or (\d+)/i)?.[1]);
      rules.push({
        by: /\b(?:each|every|all|both) players? (?:must |may )?$|\bowner (?:must |may )?$/i.test(before) ? 'anyone'
          : /\bopponents? (?:must |may )?$/i.test(before) ? 'opponent' : 'controller',
        allows: (n) => n === instead || (Number.isNaN(count) ? n <= limit : m[1] ? n <= count : n === count),
      });
    }
  }
  return rules;
}

type Logged = LoggedAction & { playerId: bigint };
export interface CardRow { id: bigint; cardName: string; cardType: string; specialAbility: string }

/** Log entry id → the card that probably caused that draw. `actions` is the
 *  game's log, oldest first. */
export function drawCauses(actions: readonly Logged[], cards: readonly CardRow[], battleOpen: boolean): Map<string, DrawCause> {
  const log = currentPhase(actions, battleOpen).map((a) => ({ ...a, p: read(a.payload) }));
  const causes = new Map<string, DrawCause>();
  /** Cards played this phase that no draw has been matched to yet. */
  let waiting: { cardId: string; cardName: string; playerId: bigint; rules: DrawRule[] }[] = [];
  const seen = new Set<string>();

  const play = (card: CardRow | undefined, playerId: bigint, to: string) => {
    if (!card) return;
    // A character's ability starts when it enters battle.
    if (to !== 'battle' && isCharacterCard(card)) return;
    const rules = drawRules(card.specialAbility);
    if (rules.length > 0) waiting.push({ cardId: card.id.toString(), cardName: card.cardName, playerId, rules });
  };

  log.forEach((a, i) => {
    const id = a.id.toString();
    if (seen.has(id)) return;
    if (a.actionType === 'ENTER_BATTLE') return play(cards.find((c) => c.id.toString() === a.p.cardInstanceId), a.playerId, 'battle');
    if (a.actionType === 'MOVE_CARD' && isPlayed(a.p.from, a.p.to)) {
      return play(cards.find((c) => c.id.toString() === a.p.cardInstanceId), a.playerId, a.p.to);
    }
    if (a.actionType === 'MOVE_CARDS_BATCH' && isPlayed(a.p.fromSource, a.p.toZone)) {
      // A batch logs names only: with two copies in the game, take the first.
      for (const { name } of a.p.cards ?? []) play(cards.find((c) => c.cardName === name), a.playerId, a.p.toZone);
      return;
    }
    if (a.p.sourceCardName) {
      causes.set(id, { cardId: '', cardName: a.p.sourceCardName, known: true });
      waiting = waiting.filter((w) => w.cardName !== a.p.sourceCardName);
      return;
    }

    let run = [id];
    let count = Number(a.p.count);
    if (a.actionType === 'DRAW') {
      // Pressing Draw twice is one "draw 2".
      for (const b of log.slice(i + 1)) {
        if (b.playerId !== a.playerId || b.p.redirected === 'drew') continue;
        if (b.actionType !== 'DRAW') break;
        run = [...run, b.id.toString()];
      }
      count = run.length;
    } else if (a.actionType !== 'DRAW_MULTIPLE') return;
    run.forEach((r) => seen.add(r));

    const fits = waiting.filter((w) => w.rules.some((r) => r.allows(count)
      && (r.by === 'anyone' || (r.by === 'controller') === (w.playerId === a.playerId))));
    if (fits.length !== 1) return;
    const { cardId, cardName } = fits[0];
    run.forEach((r) => causes.set(r, { cardId, cardName, known: false }));
    waiting = waiting.filter((w) => w !== fits[0]);
  });
  return causes;
}

/** Into play, or from hand straight to the discard pile. */
export function isPlayed(from: string, to: string): boolean {
  if (from === to) return false;
  return to === 'battle' || to === 'territory' || to === 'land-of-bondage' || (from === 'hand' && to === 'discard');
}

export function read(payload: string): Record<string, any> {
  try {
    return JSON.parse(payload) ?? {};
  } catch {
    return {}; // a single draw logs no payload
  }
}
