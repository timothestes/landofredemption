import { noteStampWord } from '@/app/shared/utils/negatedStamp';
import { usersOf } from './conditions';
import { shortName } from './lostSouls';
import { choicesFor, mayPick, pickOf } from './picks';
import { liveLog, loggedMoves, optionOf, preventsInBattle, startOf, type BattlePrevents, type LoggedAction, type Supposed } from './preventNext';
import { tossOffers, undoneTosses, type TossOffer } from './toss';
import { isEnhancement, type TableCard } from './tableCard';
import { valueOfX } from './xValue';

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
  negate?: { /** When the card that asks was played: what was done after that is not the picked card's doing. */ since?: bigint; cards: TableCard[]; /** Written on the card; null for the battle's own "Negated". */ note: string | null; /** In the battle and of the kind asked for, but cannot be negated. */ firm?: string[] };
  /** The characters that may have used the Enhancement. */
  users?: TableCard[];
  /** Characters to toss the card at. */
  toss?: { targets: TableCard[] };
  /** Characters to choose from, for a "choose opponent" ability used from the card menu. */
  choose?: { targets: TableCard[]; to: 'block' | 'attack' };
  /** The card goes back where it was played from: its toss was negated. The table does that itself when it is certain (`putsBack`). */
  putBack?: true;
  putsBack?: boolean;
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
  // The battle has been won or lost: only what goes on after it.
  const live = liveLog(context.actions);
  if (live.findLastIndex((a) => a.actionType === 'RESOLVE_BATTLE') > startOf(live)) return [...putBacks(context), ...woes(context)];
  const offers = tossOffers(context.actions, context.attackerOwnerId, context.now);
  // An Enhancement that has to be tossed is not used, so nothing is asked about using it.
  const unused = new Set(offers.filter((o) => o.sure).map((o) => o.card.id));
  return [...putBacks(context), ...tosses(offers, context), ...[...options(context), ...questions(context), ...picks(context)].filter((a) => !unused.has(a.card.id)), ...woes(context)];
}

/** An Enhancement of this player that is tossed, whoever has the card that does it: at whom? */
const tosses = (offers: TossOffer[], { me, now }: AskContext): Ask[] => offers.filter((o) => o.card.ownerId === me).map(({ card, targets }) => (
  { key: `toss:${card.id}:${now.arrivals.get(card.id)!.actionId}`, card, text: 'Choose who to toss it at', toss: { targets } }));

/** An Enhancement of this player that was tossed by a card that has been negated since. */
const putBacks = ({ actions, attackerOwnerId, me, now }: AskContext): Ask[] => undoneTosses(actions, attackerOwnerId, now).filter((u) => u.card.ownerId === me).map(({ key, card, sure }) => (
  { key, card, putsBack: sure, text: `${shortName(card.name)} was not tossed`, putBack: true }));

/** "You may discard an animal to prevent Enhancements": did they? Asked until they say so, as it leaves every card it would stop in doubt. */
const options = ({ me, now }: AskContext): Ask[] => now.plays.flatMap(({ card, actionId }): Ask[] => {
  const open = [...now.mass, ...now.standing].some((m) => m.card.id === card.id && m.effect.optional) || now.waiting.some((w) => w.card.id === card.id && w.prevent.optional);
  const option = card.ownerId === me && open && optionOf(card);
  if (!option) return [];
  const verb = option.split(' ')[0];
  return [{ key: `option:${card.id}:${actionId}`, card, text: `${option}?`, answers: [{ label: 'Yes', note: `${verb} used` }, { label: 'No', note: `${verb} not used` }] }];
});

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
    const own = then.plays.find((p) => p.card.id === card.id);
    const pick = own && pickOf(own.card);
    return outcome(then) + (pick ? mayPick(own.card, pick, own.table, own.card.ownerId === attackerOwnerId) : '');
  };
  const asks: Ask[] = [];
  for (const { card } of now.plays) {
    if (card.ownerId !== me || !isEnhancement(card.type) || noteStampWord(card.notes)) continue;
    if (/\bGE\b/.test(card.type) && /\bEE\b/.test(card.type)) {
      if (suppose(card, { playedAs: 'good' }) !== suppose(card, { playedAs: 'evil' })) {
        asks.push({ key: `side:${card.id}`, card, text: 'Played as good or evil?', answers: [{ label: 'Good', note: 'Played as good' }, { label: 'Evil', note: 'Played as evil' }] });
      }
      continue;
    }
    const users = usersOf(card, now.table);
    if (card.equippedTo || users.length < 2 || users.some((u) => u.id === card.user)) continue;
    if (new Set(users.map((u) => suppose(card, { user: u.id }))).size > 1) {
      asks.push({ key: `user:${card.id}`, card, text: 'Who used it?', users });
    }
  }
  return asks;
}

/** The cards on the table that answer the question. */
export const answersOnTable = (ask: Ask): TableCard[] => ask.negate?.cards ?? ask.toss?.targets ?? ask.choose?.targets ?? ask.users ?? [];

/** A note holds 40 characters. */
export const usedByNote = (name: string) => `Used by ${shortName(name)}`.slice(0, 40).trim();

const isTakenOff = (data: Record<string, unknown>, id: unknown) => data.cardInstanceId === id && /^negated$/i.test(String(data.previousNote)) && data.note === '';

/**
 * "Negate an evil card", for each such card of the player that is in the battle
 * and has not had its pick yet. The ability is used as the card is played: it
 * can negate only what was there then, and its moment is over once the opponent
 * puts a card in the battle or the player goes on to an Enhancement.
 */
function picks({ actions, attackerOwnerId, me, now }: AskContext): Ask[] {
  if (attackerOwnerId === undefined) return [];
  const open = now.plays.flatMap(({ card, actionId, table }, i) => {
    if (card.ownerId !== me || !now.table.battle.some((c) => c.id === card.id)) return [];
    if (now.plays.slice(i + 1).some((p) => p.actionId !== actionId && (p.card.ownerId !== me || isEnhancement(p.card.type)))) return [];
    const pick = pickOf(card);
    return pick && mayPick(card, pick, table, me === attackerOwnerId)
      ? [{ card, pick, since: actionId, left: pick.count ?? valueOfX(card, table) ?? Infinity, table, before: now.plays.slice(0, i).map((p) => p.card) }] : [];
  });
  // Each negate made since goes to the latest card that could have made it. The
  // other player may have marked their own card for this one.
  const live = liveLog(actions);
  const owner = (id: unknown) => [...now.table.battle, ...now.table.others].find((c) => c.id === String(id))?.ownerId;
  for (const [i, action] of live.entries()) {
    const data = parse(action.payload);
    const by = String(action.playerId);
    if (!(by === me || by === owner(data.cardInstanceId)) || !(action.actionType === 'NEGATE' || (action.actionType === 'SET_NOTE' && data.note !== data.previousNote && /^negated$/i.test(String(data.note))))) continue;
    // Taken off again by whoever put it there: a slip.
    if (live.slice(i + 1).some((a) => a.actionType === 'SET_NOTE' && String(a.playerId) === by && isTakenOff(parse(a.payload), data.cardInstanceId))) continue;
    const from = open.filter((o) => o.since < action.id && o.left > 0).at(-1);
    if (from) from.left--;
  }
  return open.filter((o) => o.left > 0).flatMap(({ card, pick, since, table, before }): Ask[] => {
    if (!now.stands(card)) return [];
    const there = new Set(choicesFor(card, pick, table, () => true, before).map((c) => c.id));
    const choices = choicesFor(card, { ...pick, last: false }, now.table, (c, source) => now.stands(c, source)).filter((c) => there.has(c.id));
    const firm = choicesFor(card, { ...pick, last: false }, now.table, () => true)
      .filter((c) => c.zone === 'battle' && there.has(c.id) && !choices.some((x) => x.id === c.id) && now.hits.get(c.id)?.result !== 'stopped' && !noteStampWord(c.notes)).map((c) => c.id);
    return choices.length === 0 ? [] : [{ key: `pick:${card.id}:${since}`, card, text: `Choose ${pick.label} to negate`, negate: { since, cards: choices, note: null, firm } }];
  });
}

const IN_PLAY = ['battle', 'territory', 'land-of-bondage'];
const cameIntoPlay = (actions: readonly LoggedAction[], since: bigint, id: string) => actions.some((a) => a.id > since
  && loggedMoves(a).some((m) => m.id === id && IN_PLAY.includes(m.to) && !!m.from && !IN_PLAY.includes(m.from)));

/** How many turns have ended since this action. The game's own turn number goes up only once both players have had a turn. */
const turnsSince = (actions: readonly LoggedAction[], id: bigint) => actions.filter((a) => a.actionType === 'END_TURN' && a.id > id).length;

/** "When put in play choose to be good or evil. Negate a card of a different alignment for one round", again each upkeep. */
function woes({ actions: logged, cards, me, now, phase, myTurn }: AskContext): Ask[] {
  const actions = liveLog(logged);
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
    const chosen = actions.some((a) => a.actionType === 'SET_NOTE' && String(a.playerId) === me && a.id > (justPlayed ? played.id : turnBegan) && parse(a.payload).note === WOES_NOTE);
    if (chosen) return [];
    const source: TableCard = { ...card, alignment: side };
    const colors = side === 'good' ? ['evil', 'neutral'] as const : ['good', 'neutral'] as const;
    const choices = choicesFor(source, { colors: [...colors], kind: 'card', place: null, last: false, count: 1, ifBlocking: false, conditions: [], label: '' }, now.table, (c, by) => now.stands(c, by))
      .filter((c) => !justPlayed || !cameIntoPlay(actions, played.id, c.id));
    return choices.length === 0 ? [] : [{ key: `woes:${card.id}:${turnBegan}`, card, text: `Choose ${side === 'good' ? 'an evil' : 'a good'} or neutral card to negate`, negate: { cards: choices, note: WOES_NOTE } }];
  });
}

const OPTION_NOTE = /^(?:Negate|Prevent) (?:not )?used$/;
/** The cards of this player that still say, after the battle, whether they used an option in it. */
export const optionsOver = ({ cards, attackerOwnerId, me }: Pick<AskContext, 'cards' | 'attackerOwnerId' | 'me'>): string[] =>
  (attackerOwnerId === undefined ? cards.filter((c) => c.ownerId === me && OPTION_NOTE.test(c.notes)).map((c) => c.id) : []);

/** The cards on which this player's Three Woes has lasted its round: from the upkeep after both players' turns have ended. */
export function woesOver({ actions, cards, me, phase }: Pick<AskContext, 'actions' | 'cards' | 'me' | 'phase'>): string[] {
  return cards.filter((c) => c.notes === WOES_NOTE).filter((c) => {
    const put = actions.findLast((a) => a.actionType === 'SET_NOTE' && parse(a.payload).cardInstanceId === c.id && parse(a.payload).note === WOES_NOTE);
    return put && String(put.playerId) === me && turnsSince(actions, put.id) >= (phase === 'draw' ? 3 : 2);
  }).map((c) => c.id);
}
