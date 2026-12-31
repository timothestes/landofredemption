import { noteStampWord } from '@/app/shared/utils/negatedStamp';
import { usersOf } from './conditions';
import { shortName } from './lostSouls';
import { choicesFor, mayPick, pickOf } from './picks';
import { preventsInBattle, type BattlePrevents, type LoggedAction, type Supposed } from './preventNext';
import { tossOffers, tossStrength, undoneTosses, type TossOffer } from './toss';
import { isEnhancement, type TableCard } from './tableCard';

/**
 * What the table asks a player: which card to negate, and what it cannot see
 * for itself. A question is put only when its answers lead to different
 * results. The answers are notes on the cards, so both players' tables have them.
 */
export interface Ask {
  /** The same for as long as it is the same question. */
  key: string;
  /** The card it is about. */
  card: TableCard;
  text: string;
  /** Answers with words of their own. */
  answers?: { label: string; note: string }[];
  /** Cards to negate. */
  negate?: { cards: TableCard[]; /** Written on the card; null for the battle's own "Negated". */ note: string | null };
  /** Characters to toss the card at. */
  toss?: { targets: TableCard[] };
  /** The card goes back into battle: its toss was negated. */
  putBack?: true;
}

export interface AskContext {
  actions: readonly LoggedAction[];
  cards: readonly TableCard[];
  attackerOwnerId: string | undefined;
  handSizes: ReadonlyMap<string, number>;
  /** Who is asked. */
  me: string;
  /** What the table has worked out so far. */
  now: BattlePrevents;
  phase: string;
  myTurn: boolean;
}

export const WOES_NOTE = 'Negated by Three Woes';
const isWoes = (card: TableCard) => /^Three Woes\b/.test(card.name) && card.zone === 'territory' && !card.faceDown;

const parse = (payload: string): Record<string, unknown> => {
  try {
    return JSON.parse(payload) ?? {};
  } catch {
    return {};
  }
};

export function asksFor(context: AskContext): Ask[] {
  const offers = tossOffers(context.actions, context.attackerOwnerId, context.now);
  // An Enhancement that has to be tossed is not used, so nothing is asked about using it.
  const unused = new Set(offers.filter((o) => o.sure).map((o) => o.card.id));
  return [...putBacks(context), ...tosses(offers, context), ...[...questions(context), ...picks(context)].filter((a) => !unused.has(a.card.id)), ...woes(context)];
}

/** An Enhancement that a card of this player tosses: at whom? */
const tosses = (offers: TossOffer[], { me, now }: AskContext): Ask[] => offers.filter((o) => o.source.ownerId === me).map(({ card, source, targets }) => {
  const strength = tossStrength(card);
  const by = strength === null ? '−X' : strength < 0 ? `+${-strength}` : `−${strength}`;
  return { key: `toss:${card.id}:${now.arrivals.get(card.id)!.actionId}`, card, text: `${shortName(source.name)}: toss ${shortName(card.name)} (${by}) at`, toss: { targets } };
});

/** An Enhancement of this player that was tossed by a card that has been negated since. */
const putBacks = ({ actions, attackerOwnerId, me, now }: AskContext): Ask[] => undoneTosses(actions, attackerOwnerId, now).filter((u) => u.card.ownerId === me).map(({ card, source }) => (
  { key: `putBack:${card.id}:${now.arrivals.get(card.id)!.actionId}`, card, text: `${shortName(source.name)} is negated, so ${shortName(card.name)} was not tossed.`, putBack: true }));

/** Everything that would look different, in one string. */
const outcome = ({ hits, waiting, mass, standing }: BattlePrevents) => JSON.stringify([
  [...hits].map(([id, h]) => [id, h.result, h.word]).sort(),
  waiting.map((w) => [w.card.id, w.prevent.sure]),
  [...mass, ...standing].map((m) => [m.card.id, m.effect.label, m.effect.sure]),
]);

/** Who used an Enhancement, and whether a two-sided one was played as good or as evil. */
function questions({ actions, cards, attackerOwnerId, handSizes, me, now }: AskContext): Ask[] {
  if (attackerOwnerId === undefined) return [];
  const inDoubt = [...now.hits.values()].some((h) => h.result === 'maybe') || now.waiting.some((w) => !w.prevent.sure) || now.mass.some((m) => !m.effect.sure)
    || now.plays.some(({ card }) => pickOf(card)?.conditions.some((c) => c.kind === 'usedBy'));
  if (!inDoubt) return [];
  const suppose = (card: TableCard, said: Supposed) => {
    const then = preventsInBattle(actions, cards, attackerOwnerId, handSizes, new Map([[card.id, said]]));
    const own = then.plays.find((p) => p.card.id === card.id)?.card;
    const pick = own && pickOf(own);
    return outcome(then) + (pick ? mayPick(own, pick, then.table, own.ownerId === attackerOwnerId) : '');
  };
  const asks: Ask[] = [];
  for (const { card } of now.plays) {
    if (card.ownerId !== me || !isEnhancement(card.type) || noteStampWord(card.notes)) continue;
    const name = shortName(card.name);
    if (/\bGE\b/.test(card.type) && /\bEE\b/.test(card.type)) {
      if (suppose(card, { playedAs: 'good' }) !== suppose(card, { playedAs: 'evil' })) {
        asks.push({ key: `side:${card.id}`, card, text: `${name} was played as`, answers: [{ label: 'Good', note: 'Played as good' }, { label: 'Evil', note: 'Played as evil' }] });
      }
      continue;
    }
    const users = usersOf(card, now.table);
    if (card.equippedTo || users.length < 2 || users.some((u) => u.id === card.user)) continue;
    if (new Set(users.map((u) => suppose(card, { user: u.id }))).size > 1) {
      asks.push({ key: `user:${card.id}`, card, text: `Who used ${name}?`, answers: users.map((u) => ({ label: shortName(u.name), note: usedByNote(u.name) })) });
    }
  }
  return asks;
}

/** A note holds 40 characters. */
export const usedByNote = (name: string) => `Used by ${shortName(name)}`.slice(0, 40).trim();

/** "Negate an evil card", for each such card of the player that is in the battle and has not had its pick yet. */
function picks({ actions, attackerOwnerId, me, now }: AskContext): Ask[] {
  if (attackerOwnerId === undefined) return [];
  const open = now.plays.filter((p) => p.card.ownerId === me && now.table.battle.some((c) => c.id === p.card.id)).flatMap(({ card, actionId }) => {
    const pick = pickOf(card);
    return pick && mayPick(card, pick, now.table, me === attackerOwnerId) ? [{ card, pick, since: actionId, left: pick.count ?? Infinity }] : [];
  });
  // Each negate this player has made since goes to the latest card that could have made it.
  for (const action of actions) {
    const data = parse(action.payload);
    if (String(action.playerId) !== me || !(action.actionType === 'NEGATE' || (action.actionType === 'SET_NOTE' && data.note !== data.previousNote && /^negated$/i.test(String(data.note))))) continue;
    const by = open.filter((o) => o.since < action.id && o.left > 0).at(-1);
    if (by) by.left--;
  }
  return open.filter((o) => o.left > 0).flatMap(({ card, pick, since }): Ask[] => {
    if (!now.stands(card)) return [];
    const choices = choicesFor(card, pick, now.table, (c, source) => now.stands(c, source), now.plays.map((p) => p.card));
    return choices.length === 0 ? [] : [{ key: `pick:${card.id}:${since}`, card, text: `${shortName(card.name)}: negate ${pick.label}`, negate: { cards: choices, note: null } }];
  });
}

/** How many turns have ended since this action. The game's own turn number goes up only once both players have had a turn. */
const turnsSince = (actions: readonly LoggedAction[], id: bigint) => actions.filter((a) => a.actionType === 'END_TURN' && a.id > id).length;

/** "When put in play choose to be good or evil. Negate a card of a different alignment for one round", again each upkeep. */
function woes({ actions, cards, me, now, phase, myTurn }: AskContext): Ask[] {
  const turnBegan = actions.findLast((a) => a.actionType === 'END_TURN')?.id ?? 0n;
  return cards.filter((c) => isWoes(c) && c.ownerId === me).flatMap((card): Ask[] => {
    const played = actions.findLast((a) => {
      const p = parse(a.payload);
      return (a.actionType === 'MOVE_CARD' && p.cardInstanceId === card.id && p.to === 'territory')
        || (a.actionType === 'MOVE_CARDS_BATCH' && p.toZone === 'territory' && Array.isArray(p.cards) && p.cards.some((c: any) => (c?.id ? c.id === card.id : c?.name === card.name)));
    });
    const justPlayed = !!played && played.id > turnBegan;
    if (!justPlayed && !(myTurn && phase === 'upkeep')) return [];
    // The table's "Choose Good" / "Choose Evil" asks for the side.
    const side = card.chosenSide;
    if (!side) return [];
    const name = shortName(card.name);
    const chosen = actions.some((a) => a.actionType === 'SET_NOTE' && String(a.playerId) === me && a.id > (justPlayed ? played.id : turnBegan) && parse(a.payload).note === WOES_NOTE);
    if (chosen) return [];
    const source: TableCard = { ...card, alignment: side };
    const colors = side === 'good' ? ['evil', 'neutral'] as const : ['good', 'neutral'] as const;
    const choices = choicesFor(source, { colors: [...colors], kind: 'card', place: null, last: false, count: 1, ifBlocking: false, conditions: [], label: '' }, now.table, (c, by) => now.stands(c, by), [], true);
    return choices.length === 0 ? [] : [{ key: `woes:${card.id}:${turnBegan}`, card, text: `${name}: negate ${side === 'good' ? 'an evil' : 'a good'} or neutral card`, negate: { cards: choices, note: WOES_NOTE } }];
  });
}

/** The cards on which this player's Three Woes has lasted its round: from the upkeep after both players' turns have ended. */
export function woesOver({ actions, cards, me, phase }: Pick<AskContext, 'actions' | 'cards' | 'me' | 'phase'>): string[] {
  return cards.filter((c) => c.notes === WOES_NOTE).filter((c) => {
    const put = actions.findLast((a) => a.actionType === 'SET_NOTE' && parse(a.payload).cardInstanceId === c.id && parse(a.payload).note === WOES_NOTE);
    return put && String(put.playerId) === me && turnsSince(actions, put.id) >= (phase === 'draw' ? 3 : 2);
  }).map((c) => c.id);
}
