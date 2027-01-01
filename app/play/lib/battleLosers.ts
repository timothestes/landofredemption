import type { BattleSeat, SideTotals } from './battleMath';
import { isCharacter, type TableCard } from './tableCard';

/**
 * Who is discarded when a battle ends: the characters beaten by the numbers,
 * on both sides (REG, Battle Resolution). Where the table cannot tell, it asks:
 * first strike in a mutual destruction, an unknown X, or numbers that do not
 * agree with the button that was pressed.
 *
 * Protection is not looked at (Tim, 12/31): a protected character is discarded
 * like any other. "Ignore" means "withdraw" (REG, Withdraw): an ignored
 * character has left the battle, so one that is still in it was not ignored.
 */

/** `seat`: the side it fights for, whoever owns it. */
export interface Fighter { card: TableCard; seat: BattleSeat }

export interface LoserQuestion { ids: string[]; text: string }

export interface Losers { discard: string[]; ask: LoserQuestion[] }

/**
 * `won`: the attacker won (Win Battle, or Battle Lost). Otherwise the battle
 * just ended (End Battle).
 */
export function losersOf({ won, attacker, fighters, totals, cards, isNegated }: {
  won: boolean;
  attacker: BattleSeat;
  fighters: readonly Fighter[];
  totals: Record<BattleSeat, SideTotals>;
  /** Every card on the table. */
  cards: readonly TableCard[];
  isNegated: (id: string) => boolean;
}): Losers {
  const defender: BattleSeat = attacker === '0' ? '1' : '0';
  const sideOf = (seat: BattleSeat) => fighters.filter((f) => f.seat === seat).map((f) => f.card);
  const none: Losers = { discard: [], ask: [] };
  if (sideOf(attacker).length === 0 || sideOf(defender).length === 0) return none;

  const quick = cards.filter((c) => c.zone === 'battle' && !c.faceDown && !c.isMeek && !isNegated(c.id) && /\bfirst strike\b/i.test(c.specialAbility));
  const unknown = totals[attacker].hasUnknown || totals[defender].hasUnknown;
  const beaten = (seat: BattleSeat) => totals[seat === attacker ? defender : attacker].str >= totals[seat].tgh;
  const mutual = beaten(attacker) && beaten(defender);

  const judge = (seat: BattleSeat): Losers => {
    const side = sideOf(seat);
    const lostByButton = won && seat === defender;
    const everyone = (): Losers => ({ discard: [], ask: [{ ids: side.map((c) => c.id), text: whose(side) }] });
    // End Battle says that the attacker did not win.
    if (!won && seat === defender && (unknown || !beaten(seat))) return none;
    if (unknown) return everyone();
    if (!beaten(seat)) return lostByButton ? everyone() : none;
    if (!won && seat === defender) return everyone();
    // The attacker won though only the attacker's side is beaten: something the numbers do not show.
    if (won && !mutual && seat === attacker) return everyone();
    const doubtful = !mutual ? [] : side.filter((c) => quick.some((q) => (isCharacter(q.type) ? q.id === c.id : q.ownerId === c.ownerId)));
    return {
      discard: side.filter((c) => !doubtful.includes(c)).map((c) => c.id),
      ask: doubtful.map((c) => ({ ids: [c.id], text: whose([c]) })),
    };
  };
  const [theirs, ours] = [judge(defender), judge(attacker)];
  return { discard: [...theirs.discard, ...ours.discard], ask: [...theirs.ask, ...ours.ask] };
}

/** One character has a gold edge, so it needs no name. */
function whose(side: TableCard[]): string {
  if (side.length === 1) return 'Was this character defeated?';
  const heroes = side.every((c) => /\bhero\b/i.test(c.type) && !/evil character/i.test(c.type));
  const evil = side.every((c) => /evil character/i.test(c.type) && !/\bhero\b/i.test(c.type));
  return `Were the ${heroes ? 'Heroes' : evil ? 'Evil Characters' : 'characters'} defeated?`;
}
