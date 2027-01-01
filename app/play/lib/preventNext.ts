import { noteStampWord } from '@/app/shared/utils/negatedStamp';
import { conditionsOfOption, massEffectsOf, massHits, territoryEffectsOf, type MassEffect } from './massNegate';
import { grantedBy, MODIFIER, PLAIN, SHIELD } from './grants';
import { asPlayed, every, holds, inGroup, readConditions, readGroup, usedBy, type Condition, type Group, type HandSize, type Table } from './conditions';
import { humbleFor } from './humble';
import { negatesLostSouls, negatesPlaces, shortName } from './lostSouls';
import { isTossNote } from './tossNote';
import { atWork, comesBack, hitsNeutral, noted, onlyAsPlayed, OUTSIDE, overruled, placedAcross, reachesOutside, replay, standingEffects, targeted, type Moment, type Resists, type Standing } from './standingNegate';
import { colorOf, isCharacter, isEnhancement, isLostSoul, sentencesOf, type Answer, type TableCard } from './tableCard';

/**
 * "Prevent the next good card played in battle" and "Negate evil cards in
 * battle", followed through a battle.
 *
 * Reads the move log and the cards' own text, and says which of them are
 * working and which cards they have landed on. The table enforces nothing:
 * where the text leaves a choice or a condition the table cannot see, the
 * answer is "maybe" and the players decide.
 *
 * REG 11.1: "next" is the first qualifying card played after the prevent
 * activates. A card that cannot be prevented or negated is still that card (it
 * is targeted, just not affected), so it uses the prevent up. The mass effects
 * (massNegate.ts) are not used up: they last until the battle ends.
 */

export interface PreventNext {
  color: 'good' | 'evil' | 'opposite' | null;
  /** Only an Enhancement; otherwise any card. */
  enhancement: boolean;
  /** Only a card the preventing card's opponent plays. */
  byOpponent: boolean;
  /** Works only for a blocker ("If blocking, prevent …"). */
  ifBlocking: boolean;
  /** What must hold for it to work, when the table can check it. */
  conditions?: Condition[];
  /** "(except a Daniel Enhancement)". */
  except?: Group;
  /** "unless it is used by a meek character". */
  exceptUsedBy?: Group;
  /** "You may prevent …", "prevent … or …": its player says whether they do. */
  optional?: true;
  /** False when the text has a choice or condition the table cannot check. */
  sure: boolean;
}

/** The "prevent the next …" on a card, or null. */
export function preventNextOf(ability: string): PreventNext | null {
  const sentences = sentencesOf(ability);
  for (let i = 0; i < sentences.length; i++) {
    const found = /\bprevent the (?:special ability (?:of|on) the )?next (good |evil )?(card|enhancement)\b(.*)$/i.exec(sentences[i]);
    if (!found) continue;
    const [, color, kind, rest] = found;
    const lead = sentences[i].slice(0, found.index).replace(/^TOP: ?/, '').trim();
    // A dual card's label ("EE:"): the table cannot tell which half was played.
    // "TOP:" is the side a character enters battle with.
    const labelled = sentences.slice(0, i + 1).some((s) => /\b(?!TOP:)[A-Z]{2,}:/.test(s));
    const ifBlocking = /^if blocking,$/i.test(lead);
    const other = /^ (?:[\w ]*),? or (?=take|play|you may)/i.exec(rest);
    const option = /(?:^|, or )you may$/i.test(lead) || /^select up to \d:$/i.test(lead) ? [] : conditionsOfOption(lead) ?? (other && !lead ? [] : null);
    const conditions = option ?? (lead && !ifBlocking ? readConditions(lead) : []);
    const except = readGroup(/\(except an? (.*?)\)/i.exec(rest)?.[1] ?? '') ?? undefined;
    const exceptUsedBy = readGroup(/,? unless it is used by an? (.*)$/i.exec(rest)?.[1] ?? '') ?? undefined;
    const opposite = /\bof opposite alignment\b/i.test(rest);
    const unread = rest.replace(option && other ? /,? or (?:take|play|you may)\b.*$/i : '', '').replace(except ? /\(except .*?\)/i : '', '').replace(exceptUsedBy ? /,? unless .*$/i : '', '');
    return {
      ...(conditions?.length && { conditions }),
      ...(except && { except }),
      ...(exceptUsedBy && { exceptUsedBy }),
      color: opposite ? 'opposite' : color ? (color.trim().toLowerCase() as 'good' | 'evil') : null,
      enhancement: kind.toLowerCase() === 'enhancement',
      byOpponent: /\bopponent\b/i.test(rest),
      ifBlocking,
      sure: conditions !== null && !option && !labelled && !/\b(or|unless|except|used by|if)\b/i.test(unread),
      ...(option && !labelled && !/\b(or|unless|except|used by|if)\b/i.test(unread) && { optional: true as const }),
    };
  }
  return null;
}

const NO_TABLE: Table = { others: [], battle: [] };

/** Does `card` shrug off a prevent coming from `source`? */
export function resistsPrevent(card: TableCard, source: TableCard, shield = SHIELD.fromEarlier, table?: Table): Answer {
  const text = card.specialAbility.replace(/\s*\/?\s*BOTTOM: Meek\.?\s*$/, '');
  const split = (text.match(/\b[A-Z]{2,}:/g) ?? []).filter((label) => label !== 'STAR:').length > 1;
  const sentences = sentencesOf(text);
  let answer: Answer = 'no';
  sentences.forEach((sentence, i) => {
    const found = MODIFIER.exec(sentence);
    if (!found || !shield.test(found[1])) return;
    // "If used by a Herod, this cannot be …"
    const [, when, subject] = /^(?:((?:if|while|unless) [^,]*), )?(.*)$/i.exec(sentence.slice(0, found.index).replace(/^[A-Z]{2,}: ?/, ''))!;
    // About other cards: see grants.ts.
    const own = subject.replace(/^.*\band (?=this card $)/i, '');
    if (!PLAIN.test(own) && !/^\W*(this|it|this effect)?\W*$/i.test(own)) return;
    const applies = /^it /i.test(own) ? 'maybe' : every([when ? conditionHolds(when, card, table) : 'yes', appliesTo(found[2].trim(), card, source, table)]);
    if (applies === 'no') return;
    // The sentence covers the abilities before it, so one with more after it covers only part of the card.
    const all = applies === 'yes' && !split && i === sentences.length - 1;
    answer = all ? 'yes' : answer === 'yes' ? 'yes' : 'maybe';
  });
  return answer;
}

function conditionHolds(text: string, card: TableCard, table: Table = NO_TABLE): Answer {
  const conditions = table === NO_TABLE ? null : readConditions(text);
  return conditions ? every(conditions.map((c) => holds(c, card, table))) : 'maybe';
}

/** "by an evil card", "if used by a meek Hero", "by a good card if …": does that fit `source` and the table? */
function appliesTo(text: string, card: TableCard, source: TableCard, table?: Table): Answer {
  const [, by, when] = /^(?:by (.*?))?(?:(?:^| )((?:if|while|unless) .*|in battle))?$/i.exec(text) ?? [];
  if (text !== '' && !by && !when) return 'maybe';
  return every([
    !by ? 'yes' : byWhom(by, card, source),
    // "by a card in battle": only a Lost Soul stops cards from anywhere else.
    !when || when === 'in battle' ? (by && when && source.zone !== 'battle' ? 'no' : 'yes') : conditionHolds(when, card, table),
  ]);
}

function byWhom(by: string, card: TableCard, source: TableCard): Answer {
  if (/^(?:an )?opponents?$/i.test(by)) return source.ownerId !== card.ownerId ? 'yes' : 'no';
  if (/^a card in battle$/i.test(by)) return source.zone === 'battle' ? 'yes' : 'no';
  const groups = by.replace(/^an? /i, '').split(/ or (?:an? )?/).map(readGroup);
  if (groups.some((g) => g === null || g.match?.some((m) => m.names))) return 'maybe';
  const answers = groups.map((g) => inGroup(source, g!));
  return answers.includes('yes') ? 'yes' : answers.includes('maybe') ? 'maybe' : 'no';
}

/**
 * A Dominant is not played in battle, and nothing on it can be prevented (REG
 * 11.1: "All abilities on Dominants cannot be negated"). One put down in the
 * battle area gets no stamp and does not use a prevent up.
 */
const isDominant = (type: string) => type.trim().toLowerCase() === 'dominant';
/** Is `card` the kind of card `prevent` waits for? */
function qualifies(card: TableCard, prevent: PreventNext, source: TableCard, table: Table): Answer {
  if (prevent.byOpponent && card.ownerId === source.ownerId) return 'no';
  let answer: Answer = 'yes';
  if (prevent.enhancement) {
    if (!isEnhancement(card.type)) return 'no';
    if (isCharacter(card.type)) answer = 'maybe';
  }
  if (prevent.color) {
    const color = colorOf(card);
    if (color === null || prevent.color === 'opposite') answer = 'maybe';
    else if (color !== prevent.color) return 'no';
  }
  const { except, exceptUsedBy } = prevent;
  const spared = except ? inGroup(card, except) : exceptUsedBy ? usedBy(card, table, (user) => inGroup(user, exceptUsedBy)) : 'no';
  if (spared === 'yes') return 'no';
  return spared === 'maybe' ? 'maybe' : answer;
}

export interface LoggedAction {
  id: bigint;
  playerId: bigint;
  actionType: string;
  payload: string;
  timestamp: { microsSinceUnixEpoch: bigint };
}

export interface PreventHit {
  /** 'stopped', 'maybe' (the players decide), or 'resisted' (it cannot be prevented or negated). */
  result: 'stopped' | 'maybe' | 'resisted';
  /** What the card that did it says. */
  word: 'PREVENTED' | 'NEGATED';
  /** The play it landed with: a card played twice is hit twice. */
  actionId: string;
  /** The "Humble" Lost Soul that made it 'resisted'. */
  savedBy?: string;
  /** The Lost Soul that did it or, on a Lost Soul, the card that negates it. */
  by?: string;
}

export interface BattlePrevents {
  waiting: { card: TableCard; prevent: PreventNext }[];
  mass: { card: TableCard; effect: MassEffect }[];
  /** What negates neutral cards, or characters in territories, as long as it lies there or its battle lasts. */
  standing: { card: TableCard; effect: MassEffect }[];
  /** On cards in the battle, and on what lies on the table with an ability that would be working. */
  hits: Map<string, PreventHit>;
  /** The table as it is now, a card in battle by the half it is played as. */
  table: Table;
  /** Each card that came into the battle, also one from a Territory: with which action, and the table right then. */
  arrivals: ReadonlyMap<string, { actionId: bigint; table: Table }>;
  /** What was played in this battle, in order, with which action, and the table as it was then. */
  plays: { card: TableCard; actionId: bigint; table: Table }[];
  /** Is this card's ability working, and would it be negated by `source`? */
  stands: (card: TableCard, source?: TableCard) => boolean;
}

/** What a player said about a card, or might say. */
export interface Supposed { user?: string; playedAs?: 'good' | 'evil'; optionUsed?: boolean }
/** Answers to the table's questions, kept as a note: not a ruling on the card. */
const ANSWER = /^(?:Used by (.+)|Played as (good|evil)|(?:Negate|Prevent) (not )?used)$/;

/** "Negate evil cards", for a card that "may" do so; null for any other, and for one with two of them. */
export function optionOf(card: TableCard): string | null {
  const options = sentencesOf(card.specialAbility).filter((s) => [...massEffectsOf(s), negatesLostSouls(s), preventNextOf(s)].some((e) => e?.optional));
  const words = options.length === 1 && /\b(negate|prevent) (.*)$/i.exec(options[0].replace(/ \([^)]*\)/g, ''));
  return words ? `${words[1][0].toUpperCase()}${words[1].slice(1)} ${words[2].replace(/(?: and|,? or) (?:add|take|play|you may)\b.*$/i, '')}` : null;
}
/** "Convert this card to meek to negate …": seen as it is done. */
const BY_CONVERTING = /\bconvert (?:this card|an? [\w ]+) to meek to (?:negate|prevent)\b/i;

/** What a "you may" on `card` comes to, once its player has said whether they use it: nothing, or a certain effect. */
function asSaid(effect: { sure: boolean; optional?: true }, card: TableCard): boolean {
  if (!effect.optional || card.optionUsed === undefined) return true;
  delete effect.optional;
  effect.sure = card.optionUsed;
  return card.optionUsed;
}

/** A card that leaves the battle this soon, for where it came from, was a change of mind. */
const TAKE_BACK_MICROS = 5_000_000n;

const parse = (payload: string): any => {
  try {
    return JSON.parse(payload) ?? {};
  } catch {
    return {};
  }
};

/** The log without what Undo took back, and what a negate put back. */
export function liveLog(actions: readonly LoggedAction[]): LoggedAction[] {
  const gone = new Set<number>();
  // Newest first, so a negate that was itself taken back no longer hides anything.
  for (let i = actions.length - 1; i >= 0; i--) {
    if (gone.has(i) || !['UNDO', 'NEGATE'].includes(actions[i].actionType)) continue;
    for (const undone of parse(actions[i].payload).undone ?? []) {
      let at = i - 1;
      while (at >= 0 && (gone.has(at) || actions[at].actionType !== undone?.actionType || actions[at].payload !== undone?.payload)) at--;
      if (at >= 0) gone.add(at);
    }
  }
  return actions.filter((a, i) => !gone.has(i) && a.actionType !== 'UNDO');
}

export const startOf = (live: readonly LoggedAction[]) => live.findLastIndex((a) => ['BATTLE_END', 'END_TURN', 'GAME_STARTED'].includes(a.actionType));

interface Move { card: TableCard; from: string; to: string }

interface LoggedMove { id?: string; name: unknown; img: unknown; from?: string; to: string }

/** The cards an action moved. Games logged before 2027 have a dragged or exchanged group by name and image only. */
export function loggedMoves(action: LoggedAction): LoggedMove[] {
  const data = parse(action.payload);
  const one = { id: typeof data.cardInstanceId === 'string' ? data.cardInstanceId : undefined, name: data.cardName, img: data.cardImgFile };
  switch (action.actionType) {
    case 'MOVE_CARDS_BATCH':
      return [
        ...(data.cards ?? []).map((c: any) => ({ id: c?.id, name: c?.name, img: c?.img, from: c?.from, to: data.toZone })),
        // A Lost Soul drawn or discarded goes to a Land of Bondage instead.
        ...(data.redirectedLostSouls ?? []).filter((c: any) => c?.id).map((c: any) => ({ id: c.id, name: c.name, img: c.img, from: c.from, to: 'land-of-bondage' })),
      ];
    case 'MOVE_CARD':
    case 'ENTER_BATTLE':
      return [{ ...one, from: data.from, to: data.to ?? 'battle' }];
    // Older games do not say where the card was.
    case 'MOVE_TO_TOP_OF_DECK':
    case 'MOVE_TO_BOTTOM_OF_DECK':
    case 'SHUFFLE_INTO_DECK':
      return [{ ...one, from: data.from, to: 'deck' }];
    case 'SURRENDER_SOUL':
    case 'SURRENDER_LOST_SOUL':
    case 'RESCUE_LOST_SOUL':
      return [{ ...one, from: 'land-of-bondage', to: 'land-of-redemption' }];
    // The card from deck takes the place of the one that goes back.
    case 'EXCHANGE':
      return [
        ...(data.cards ?? []).map((c: any) => ({ id: c?.id, name: c?.name, img: c?.img, from: c?.fromZone, to: 'deck' })),
        ...(data.received ?? []).map((c: any, i: number) => ({ id: c?.id, name: c?.name, img: c?.img, from: 'deck', to: data.cards?.[i]?.fromZone })),
      ];
    default:
      return [];
  }
}

type Place = Pick<TableCard, 'zone' | 'ownerId' | 'isMeek' | 'faceDown' | 'notes'>;

/**
 * Where every card was after each action, and which way up: "if a martyr is in
 * discard pile" is about the moment a card was played. Worked out backwards
 * from where they are now. `since`: the first action to tell it for.
 */
function placesAfter(log: readonly LoggedAction[], cards: readonly TableCard[], since = 0): Map<string, Place>[] {
  const places = new Map<string, Place>(cards.map(({ id, zone, ownerId, isMeek, faceDown, notes }) => [id, { zone, ownerId, isMeek, faceDown, notes }]));
  const after: Map<string, Place>[] = [];
  const moves = log.map(loggedMoves);
  // The end of a battle in an older game does not log which cards it sent home.
  const fought = new Map<number, Set<string>>();
  let inBattle = new Set<string>();
  // A card that leaves play is turned back from its meek side, which the log does not say.
  const meek = new Set<string>();
  const turnedBack = new Map<number, string[]>();
  moves.forEach((moved, i) => {
    const turned = turnedBefore(log[i])?.was.isMeek;
    if (turned !== undefined) meek[turned ? 'delete' : 'add'](String(parse(log[i].payload).cardInstanceId));
    for (const m of moved) {
      const same = m.id ? [m.id] : cards.filter((c) => c.name === m.name && c.img === m.img).map((c) => c.id);
      const id = same.find((one) => inBattle.has(one) === (m.to !== 'battle')) ?? same[0];
      if (id && m.to === 'battle') inBattle.add(id);
      else inBattle.delete(id);
      if (!['territory', 'land-of-bondage', 'battle'].includes(m.to) && meek.delete(id)) turnedBack.set(i, [...(turnedBack.get(i) ?? []), id]);
    }
    if (log[i].actionType !== 'BATTLE_END') return;
    const sentHome = parse(log[i].payload).cards;
    fought.set(i, sentHome ? new Set(sentHome) : inBattle);
    inBattle = new Set();
  });
  for (let i = log.length - 1; i >= since; i--) {
    after.unshift(new Map(places));
    for (const id of turnedBack.get(i) ?? []) if (places.has(id)) places.set(id, { ...places.get(id)!, isMeek: true });
    for (const id of fought.get(i) ?? []) if (places.has(id)) places.set(id, { ...places.get(id)!, zone: 'battle' });
    // A token was nowhere before it was made.
    if (log[i].actionType === 'SPAWN_TOKEN') for (const id of parse(log[i].payload).tokenIds ?? []) if (places.has(id)) places.set(id, { ...places.get(id)!, zone: '' });
    const turned = turnedBefore(log[i]);
    if (turned && places.has(turned.id)) places.set(turned.id, { ...places.get(turned.id)!, ...turned.was });
    for (const m of [...moves[i]].reverse()) {
      const card = cards.find((c) => (m.id ? c.id === m.id : c.name === m.name && c.img === m.img) && places.get(c.id)!.zone === m.to);
      const from = m.from ?? moves.slice(0, i).flat().findLast((x) => x.id && x.id === m.id)?.to;
      if (!card || !from) continue;
      let { ownerId } = places.get(card.id)!;
      // A rescued Lost Soul now belongs to the player who rescued it.
      if (from === 'land-of-bondage' && m.to === 'land-of-redemption') ownerId = cards.find((c) => c.ownerId !== ownerId)?.ownerId ?? ownerId;
      places.set(card.id, { ...places.get(card.id)!, zone: from, ownerId });
    }
  }
  return after;
}

/** The card an action turned over or put a note on, and how it was before that. */
function turnedBefore({ actionType, payload }: LoggedAction): { id: string; was: Partial<Place> } | null {
  if (!['MEEK', 'UNMEEK', 'FLIP', 'SET_NOTE', 'NEGATE'].includes(actionType)) return null;
  const data = parse(payload);
  return { id: String(data.cardInstanceId), was: actionType === 'MEEK' ? { isMeek: false } : actionType === 'UNMEEK' ? { isMeek: true }
    : actionType === 'FLIP' ? { faceDown: !data.isFlipped } : { notes: String(data.previousNote ?? '') } };
}

/** How many cards an action put in (or took from) each hand. `unsure`: the log does not say if one came from there. */
function handChanges(action: LoggedAction, cards: readonly TableCard[], earlier: readonly LoggedMove[]): { ownerId: string; by: number; unsure?: boolean }[] {
  const data = parse(action.payload);
  const player = String(action.playerId);
  const one = (by: number) => [{ ownerId: player, by }];
  switch (action.actionType) {
    case 'DRAW': return one(1);
    case 'DRAW_MULTIPLE':
    case 'DRAW_BOTTOM_OF_DECK':
    case 'DISCARD_SELF_AND_DRAW': return one(Number(data.count ?? 0));
    case 'MATTHEW_DRAW_BRIGADES': return one(data.cards?.length ?? 0);
    case 'DRAW_AND_TOPDECK_SELF': return one(data.drewCard ? 1 : 0);
    case 'SHUFFLE_AND_DRAW':
    case 'KEEP_ONE_SHUFFLE_DRAW': return one(Number(data.drawn ?? 0) - Number(data.shuffled ?? 0));
    case 'UNDO_KEEP_ONE_SHUFFLE_DRAW': return one(Number(data.shuffled ?? 0) - Number(data.drawn ?? 0));
    case 'RANDOM_HAND_TO_ZONE': return one(-Number(data.count ?? 0));
    case 'RANDOM_OPPONENT_HAND_TO_ZONE': return [{ ownerId: String(data.targetPlayerId), by: -Number(data.count ?? 0) }];
    case 'MOVE_OPPONENT_CARD':
      return [{ ownerId: String(data.cardOwnerId), by: Number(data.to === 'hand') - Number(data.from === 'hand') }];
    default:
      return loggedMoves(action).flatMap((m) => {
        const from = m.from ?? earlier.findLast((x) => x.id && x.id === m.id)?.to;
        const card = cards.find((c) => (m.id ? c.id === m.id : c.name === m.name && c.img === m.img));
        return [
          ...(!from || from === 'hand' ? [{ ownerId: player, by: -1, unsure: !from }] : []),
          ...(m.to === 'hand' ? [{ ownerId: card?.ownerId ?? player, by: 1 }] : []),
        ];
      });
  }
}

/** How many cards each player held after each action, worked out backwards from now. */
function handsAfter(log: readonly LoggedAction[], cards: readonly TableCard[], now: ReadonlyMap<string, number>): Map<string, HandSize>[] {
  const hands = new Map<string, HandSize>([...now].map(([owner, n]) => [owner, { low: n, high: n }]));
  const after: Map<string, HandSize>[] = [];
  const moves = log.map(loggedMoves);
  for (let i = log.length - 1; i >= 0; i--) {
    after.unshift(new Map(hands));
    for (const { ownerId, by, unsure } of handChanges(log[i], cards, moves.slice(0, i).flat())) {
      const hand = hands.get(ownerId);
      if (hand) hands.set(ownerId, { low: hand.low - (unsure ? 0 : by), high: hand.high - by });
    }
  }
  return after;
}

/**
 * `actions` is the whole log, oldest first; `cards` every card on the table,
 * wherever it is now (a used Enhancement may already be in Discard); `handSizes`
 * how many cards each player holds now, by owner id. `attackerOwnerId` is
 * undefined when there is no battle: then only what works without one is told.
 */
export function preventsInBattle(
  actions: readonly LoggedAction[],
  onTable: readonly TableCard[],
  attackerOwnerId: string | undefined,
  handSizes: ReadonlyMap<string, number> = new Map(),
  suppose: ReadonlyMap<string, Supposed> = new Map(),
): BattlePrevents {
  const live = liveLog(actions);
  const start = startOf(live);
  // First a step in which nothing moves: the table as the battle's part of the log begins.
  const opening = { id: live[start]?.id ?? 0n, playerId: 0n, actionType: 'BATTLE_OPENS', payload: '', timestamp: { microsSinceUnixEpoch: 0n } };
  const log = attackerOwnerId === undefined ? [opening] : [opening, ...live.slice(start + 1)];
  const answers = new Map(suppose);
  for (const action of log) {
    const { actionType, payload } = action;
    // Played again: that is another play.
    for (const m of loggedMoves(action)) if (m.id && m.to === 'battle' && !suppose.has(m.id)) answers.delete(m.id);
    const data = ['SET_NOTE', 'MEEK', 'UNMEEK'].includes(actionType) ? parse(payload) : null;
    const turned = actionType !== 'SET_NOTE' && data && onTable.find((c) => c.id === String(data.cardInstanceId));
    if (turned && BY_CONVERTING.test(turned.specialAbility) && optionOf(turned)) answers.set(turned.id, { ...answers.get(turned.id), optionUsed: actionType === 'MEEK' || undefined });
    const said = ANSWER.exec(String(data?.note ?? ''));
    if (!said || suppose.has(String(data.cardInstanceId))) continue;
    const id = String(data.cardInstanceId);
    const owner = onTable.find((c) => c.id === id)?.ownerId;
    // The note may have been cut short.
    const user = said[1] && onTable.find((c) => c.ownerId === owner && isCharacter(c.type) && c.zone === 'battle' && shortName(c.name).startsWith(said[1]))?.id;
    answers.set(id, { ...answers.get(id), ...(user && { user }), ...(said[2] && { playedAs: said[2] as 'good' | 'evil' }), ...(/ used$/.test(said[0]) && { optionUsed: !said[3] }) });
  }
  const cards = answers.size === 0 ? onTable : onTable.map((c) => ({ ...c, ...answers.get(c.id) }));
  const byId = new Map(cards.map((c) => [c.id, c]));

  // Older games log a dragged group by name and image only, so copies of one card
  // are told apart by which is in battle.
  const entered = new Set<string>();
  const find = ({ id, name, img, to }: LoggedMove): TableCard | undefined => {
    if (id) return byId.get(id);
    const same = cards.filter((c) => c.name === name && c.img === img && entered.has(c.id) === (to !== 'battle'));
    return same.find((c) => c.zone === to) ?? same[0];
  };
  const movesIn = (action: LoggedAction): Move[] =>
    loggedMoves(action).flatMap((m) => {
      const from = m.from ?? (m.id && entered.has(m.id) ? 'battle' : 'deck');
      if (from === m.to || (from !== 'battle' && m.to !== 'battle')) return [];
      const card = find(m);
      if (!card) return [];
      if (m.to === 'battle') entered.add(card.id);
      else entered.delete(card.id);
      return [{ card, from, to: m.to }];
    });

  // Plays, less the ones taken straight back.
  type Step = { action: LoggedAction; plays: Move[]; left: string[]; note?: { id: string; text: string } };
  const steps: Step[] = [];
  const firstNote = new Map<string, string>();
  for (const action of log) {
    const step: Step = { action, plays: [], left: [] };
    if (action.actionType === 'SET_NOTE' || action.actionType === 'NEGATE') {
      const data = parse(action.payload);
      const id = String(data.cardInstanceId ?? '');
      // An answer changes nothing, but keeps its step: places and hands are counted by them.
      if (!ANSWER.test(String(data.note ?? ''))) {
        if (!firstNote.has(id)) firstNote.set(id, String(data.previousNote ?? ''));
        step.note = { id, text: action.actionType === 'NEGATE' ? 'Negated' : String(data.note ?? '') };
      }
    }
    for (const move of movesIn(action)) {
      if (move.to === 'battle') {
        step.plays.push(move);
        continue;
      }
      step.left.push(move.card.id);
      const at = steps.findLastIndex((s) => s.plays.some((p) => p.card.id === move.card.id));
      if (at === -1) continue;
      const play = steps[at].plays.find((p) => p.card.id === move.card.id)!;
      const soon = action.timestamp.microsSinceUnixEpoch - steps[at].action.timestamp.microsSinceUnixEpoch <= TAKE_BACK_MICROS;
      if (soon && play.from === move.to) steps[at].plays = steps[at].plays.filter((p) => p !== play);
    }
    steps.push(step);
  }

  // What works from outside the battle: "Pigs", an active Artifact, a territory class character.
  const outsiders: Standing[] = cards.flatMap((card) => standingEffects(card).map((effect) => ({ card, effect: { ...effect } })));
  const ruledOut = overruled(actions);
  const before = attackerOwnerId === undefined ? live.length : start + 1;

  const notes = new Map<string, string>();
  const noteOn = (c: TableCard) => notes.get(c.id) ?? firstNote.get(c.id) ?? c.notes;
  /** `ifs`: whether its "if" held when its card was played, which is when that counts. */
  type Waiting = { card: TableCard; prevent: PreventNext; ifs: Answer };
  let waiting: Waiting[] = [];
  /**
   * `struck`: the cards it has already dealt with, or the players have ruled on.
   * `step`: when it started working; `met`: whether its conditions held last time.
   * `outside`: it works from outside the battle, for as long as its card stays there.
   * `wasOn`: it was working after the last step, so it comes before one that starts now.
   * `held`: negated since before the battle, so when it returns it only prevents what comes after.
   * `offSince`: the phase it was negated in. Back in a later one, it leaves alone what is active outside the battle.
   */
  type Mass = { card: TableCard; effect: MassEffect; ifs: Answer; step: number; met: boolean; struck: Set<string>; outside?: boolean; wasOn?: boolean; held?: boolean; from?: number; offSince?: number };
  let mass: Mass[] = [];
  type Landing = Omit<PreventHit, 'by'> & { on: string; by?: Mass; wasThere: boolean };
  let landings: Landing[] = [];
  const inBattle = new Map<string, { card: TableCard; step: number; played: boolean }>();

  // The firmest thing that has landed on a card counts. What a mass effect did
  // is undone when that effect is itself negated: a card that was already in
  // the battle gets its ability back, and one played later only if it is ongoing
  // (REG 11.1: an instant ability that was prevented stays lost).
  const RANK = { resisted: 0, maybe: 1, stopped: 2 };
  const hitOn = (id: string, asking: readonly string[] = []): PreventHit | null => {
    let best: PreventHit | null = null;
    for (const { on, by, wasThere, result: landed, word, actionId, savedBy } of landings) {
      if (on !== id) continue;
      // What is in doubt itself leaves what it does in doubt.
      const inDoubt = landed === 'stopped' && by?.outside && !asking.includes(by.card.id) && hitOn(by.card.id, [...asking, id])?.result === 'maybe';
      const result = inDoubt ? 'maybe' : landed;
      const over = by && !asking.includes(by.card.id) && !isOn(by, [...asking, id]);
      if (over && (wasThere || result === 'resisted' || comesBack(byId.get(id)!))) continue;
      const now = result;
      const source = by && (by.outside || hitsNeutral(by.effect)) ? by.card.id : undefined;
      if (!best || RANK[now] > RANK[best.result]) best = { result: now, word, actionId, ...(savedBy && now === 'resisted' && { savedBy }), ...(source && { by: source }) };
    }
    return best;
  };
  // A card that is itself stamped, or that something landed on, does nothing.
  // Nor does a tossed Enhancement: it is discarded instead of used (REG 11.1, Toss).
  const works = (c: TableCard, asking?: readonly string[]) => noteStampWord(noteOn(c)) === null && !isTossNote(noteOn(c)) && hitOn(c.id, asking)?.result !== 'stopped';
  // From the whole game: a card may have turned meek before the battle.
  const places = placesAfter([...live.slice(0, start + 1), ...log], cards, start + 1);
  const hands = handsAfter(log, cards, handSizes);
  let table: Table = { others: [], battle: [] };
  let current = 0;
  /** `c` as it lay at this step. */
  const at = (c: TableCard, where = places[current]): TableCard => ({ ...c, ...where.get(c.id) });
  /** The table as each card was played in this battle, which is when "Humble" counts for it. */
  const tableAtPlay = new Map<string, Table>();
  /** When a card was played outside the battle while it went on: a Lost Soul that was drawn. */
  const playedOutside = new Map<string, number>();
  /** For the cards that lie outside the battle, from before it began. */
  let playedAt: ReadonlyMap<string, Table> = new Map();
  /** Everything put in battle, in order, also what has left it. */
  const allPlays: TableCard[] = [];
  const playedWith = new Map<string, bigint>();
  /** Heroes that came into the battle from deck, and the cards that went back there from it, with when they had come in. */
  const fromDeck: { card: TableCard; step: number }[] = [];
  /** Cards taken from deck to hand, and when: a Hero may be exchanged by way of the hand. */
  const taken = new Map<string, number>();
  const intoDeck = new Map<string, number>();
  const swapped = () => new Map([...intoDeck].flatMap(([id, since]) => {
    const hero = fromDeck.find((f) => f.step > since && f.card.ownerId === byId.get(id)!.ownerId);
    return hero ? [[id, hero.card] as const] : [];
  }));
  const playedEarlier = (id: string) => allPlays.slice(0, allPlays.findLastIndex((c) => c.id === id));
  const seeTable = (step: number) => {
    current = step;
    table = {
      // Without a battle nothing works from there, but a card in it is still in play.
      battle: attackerOwnerId === undefined ? cards.filter((c) => c.zone === 'battle') : [...inBattle.values()].map((c) => c.card),
      others: cards.filter((c) => !inBattle.has(c.id) && (attackerOwnerId !== undefined || c.zone !== 'battle')).map((c) => at(c)),
      hands: hands[step],
      left: allPlays.filter((c, i) => !inBattle.has(c.id) && allPlays.findLastIndex((one) => one.id === c.id) === i),
      swapped: swapped(),
    };
  };
  /** When a card came to lie outside the battle in this part of the log, from anywhere; and which came from the battle. */
  const arrived = new Map<string, number>();
  let fromBattle = new Set<string>();
  /** Was `m` there, not negated by a note, when `card` came to lie outside the battle? */
  const cameUnder = (card: TableCard, m: Mass) => (arrived.has(card.id) ? arrived.get(card.id)! > m.step
    : !!playedAt.get(card.id)?.others.some((c) => c.id === m.card.id && atWork(c) && !noted(c)));
  const allHold = (conditions: readonly Condition[], c: TableCard) => every(conditions.map((one) => holds(one, c, table)));
  const ifsOf = (conditions: readonly Condition[] = []) => conditions.filter((c) => !c.lasting);
  const meets = (c: TableCard, conditions: readonly Condition[] = [], ifs: Answer): Answer => every([ifs, allHold(conditions.filter((one) => one.lasting), c)]);
  const isMet = (m: Mass) => meets(m.card, m.effect.conditions, m.ifs);
  // REG 11.1, Duration: what a character or an Enhancement does in battle lasts until the battle is
  // over, also when its card has left. An Artifact, Fortress, Site or Lost Soul stops as it leaves.
  const staysOut = (m: Mass) => !inBattle.has(m.card.id) && atWork(at(m.card));
  const lasts = (m: Mass) => !m.effect.whileThere && (isCharacter(m.card.type) || isEnhancement(m.card.type));
  const isOn = (m: Mass, asking?: readonly string[]) => isMet(m) !== 'no' && (m.outside ? staysOut(m) : lasts(m) || inBattle.has(m.card.id)) && works(m.card, asking);

  const resultOn = (card: TableCard, source: TableCard, sure: boolean, shield: RegExp): Pick<PreventHit, 'result' | 'savedBy'> => {
    const resists = resistsPrevent(card, source, shield, table);
    if (resists === 'yes') return { result: 'resisted' };
    // "Cannot be prevented" does nothing against a negate that comes after the card.
    const humble = shield === SHIELD.fromEarlier ? humbleFor(card, source, tableAtPlay.get(card.id) ?? table) : null;
    if (humble?.sure) return { result: 'resisted', savedBy: humble.card.id };
    const here = inBattle.get(card.id);
    const given = grantedBy(card, source, shield, tableAtPlay.get(card.id) ?? playedAt.get(card.id) ?? table, byWhom, here !== undefined, here ? playedEarlier(card.id) : []);
    if (given?.sure) return { result: 'resisted', savedBy: given.card.id };
    return { result: resists === 'maybe' || humble || given || !sure || hitOn(source.id)?.result === 'maybe' ? 'maybe' : 'stopped' };
  };

  // What a standing effect that has stopped did to the others that stand is over, for good.
  const letGo = () => {
    landings = landings.filter(({ on, by, wasThere }) => {
      if (!by || isOn(by) || (inBattle.has(on) && !(by.outside && wasThere))) return true;
      if (!notes.has(on)) by.struck.delete(on);
      return false;
    });
  };
  const resists: Resists = (card, source, wasThere, on, atPlay) => {
    const shield = wasThere ? SHIELD.fromLater : SHIELD.fromEarlier;
    return resistsPrevent(card, source, shield, on) === 'yes' || !!grantedBy(card, source, shield, atPlay, byWhom, card.zone === 'battle')?.sure;
  };

  let phase = 0;
  steps.forEach(({ action, plays, left, note }, step) => {
    const actionId = String(action.id);
    if (action.actionType === 'SET_PHASE') phase++;
    if (note) {
      notes.set(note.id, note.text);
      // The players have ruled on this card.
      landings = landings.filter((l) => l.on !== note.id);
      for (const m of mass) m.struck.add(note.id);
    }
    for (const id of left) {
      if (inBattle.has(id) && places[step].get(id)!.zone === 'deck') intoDeck.set(id, inBattle.get(id)!.step);
      inBattle.delete(id);
    }
    for (const m of loggedMoves(action)) if (m.id && m.from === 'deck' && m.to === 'hand') taken.set(m.id, step);
    for (const { card, from } of plays) {
      intoDeck.delete(card.id);
      const left = from === 'deck' ? step : from === 'hand' ? taken.get(card.id) : undefined;
      if (left !== undefined && /\bhero\b/i.test(card.type)) fromDeck.push({ card, step: left });
    }
    const came = plays.filter((p) => !isDominant(p.card.type)).map((p) => ({
      card: { ...p.card, isMeek: places[step].get(p.card.id)!.isMeek } as TableCard,
      // An Enhancement that comes in from a Territory was already in play.
      played: isCharacter(p.card.type) || !['territory', 'land-of-bondage'].includes(p.from),
    }));
    // REG 11.1, Block: a character that comes in for the defender blocks the Heroes there, until an
    // Enhancement is played or another character joins the attack.
    const firstBlock = allPlays.findIndex((c) => isCharacter(c.type) && c.ownerId !== attackerOwnerId);
    const canBlock = firstBlock === -1 || allPlays.slice(firstBlock).every((c) => isCharacter(c.type) && c.ownerId !== attackerOwnerId);
    const blockers = plays.filter((p) => canBlock && p.from === 'hand' && isCharacter(p.card.type) && p.card.ownerId !== attackerOwnerId).map((p) => p.card.id);
    for (const c of came) if (blockers.includes(c.card.id)) c.card.blockedFromHand = action.id;
    if (blockers.length > 0) {
      for (const here of inBattle.values()) {
        if (here.card.ownerId !== attackerOwnerId || !isCharacter(here.card.type)) continue;
        const card = { ...here.card, blockedFromHand: here.card.blockedFromHand ?? action.id };
        inBattle.set(card.id, { ...here, card });
        const last = allPlays.findLastIndex((c) => c.id === card.id);
        if (last !== -1) allPlays[last] = card;
      }
    }
    // A card that turned over in battle. One that came in meek starts its ability now.
    const opened: typeof came = [];
    for (const here of inBattle.values()) {
      const { isMeek } = places[step].get(here.card.id)!;
      if (!isMeek === !here.card.isMeek) continue;
      const card = { ...here.card, isMeek, began: true };
      const starts = !!here.card.isMeek && !here.card.began;
      if (starts) opened.push({ card, played: here.played });
      inBattle.set(card.id, { ...here, card, step: starts ? step : here.step });
      const last = allPlays.findLastIndex((c) => c.id === card.id);
      if (last !== -1) allPlays[last] = card;
    }
    for (const { card, played } of came) {
      landings = landings.filter((l) => l.on !== card.id);
      // What it began before it turned meek goes on; its ability does not start again.
      if (!card.isMeek) mass = mass.filter((m) => m.outside || m.card.id !== card.id);
      for (const m of mass) m.struck.delete(card.id);
      inBattle.set(card.id, { card, step, played });
      if (isTossNote(notes.get(card.id) ?? '')) notes.delete(card.id);
    }
    // Which half of a two-part card this is, the characters first: an Enhancement goes by them.
    for (const c of [...came].sort((a, b) => Number(isCharacter(b.card.type)) - Number(isCharacter(a.card.type)))) {
      const own = [...inBattle.values()].map((x) => x.card).filter((x) => x.ownerId === c.card.ownerId && x.id !== c.card.id);
      c.card = asPlayed(c.card, c.card.ownerId === attackerOwnerId, own);
      inBattle.set(c.card.id, { card: c.card, step, played: c.played });
    }
    seeTable(step);
    letGo();
    mass = mass.filter((m) => !m.outside || staysOut(m));
    const start = step === 0 ? replay(momentsOf(live.slice(0, before), live, cards, outsiders), outsiders, resists, ruledOut) : null;
    for (const one of start ? [...start.on, ...outsiders.filter((o) => !start.on.includes(o))] : outsiders) {
      const { card, effect } = one;
      if (inBattle.has(card.id) || !atWork(at(card)) || mass.some((m) => m.outside && m.effect === effect)) continue;
      const m: Mass = { card, effect, ifs: allHold(ifsOf(effect.conditions), card), step, met: true, struck: new Set([card.id, ...(start?.slips.get(one) ?? [])]), outside: true };
      m.held = !!start && !start.on.includes(one) && isMet(m) === 'yes';
      mass.push(m);
    }
    if (start) ({ playedAt, fromBattle } = start);
    else for (const c of table.others) {
      const was = places[step - 1].get(c.id)!;
      if (OUTSIDE.includes(c.zone) && was.zone !== c.zone) {
        arrived.set(c.id, step);
        fromBattle[was.zone === 'battle' ? 'add' : 'delete'](c.id);
      }
      if (c.faceDown || !OUTSIDE.includes(c.zone) || (!was.faceDown && [...OUTSIDE, 'battle'].includes(was.zone))) continue;
      playedOutside.set(c.id, step);
      tableAtPlay.set(c.id, table);
      landings = landings.filter((l) => l.on !== c.id);
      for (const m of mass) if (m.card.id !== c.id) m.struck.delete(c.id);
    }
    for (const { card, played } of came) {
      tableAtPlay.set(card.id, table);
      if (played) allPlays.push(card);
      playedWith.set(card.id, action.id);
    }
    for (const { card, played } of came) {
      if (!played) continue;
      waiting = waiting.filter((w) => {
        const met = meets(w.card, w.prevent.conditions, w.ifs);
        if (!works(w.card) || met === 'no') return true;
        const qualified = qualifies(card, w.prevent, w.card, table);
        if (qualified === 'no') return true;
        const result = resultOn(card, w.card, qualified === 'yes' && met === 'yes' && w.prevent.sure, SHIELD.fromEarlier);
        landings.push({ on: card.id, ...result, word: 'PREVENTED', actionId, wasThere: false });
        return false;
      });
    }
    // Cards that came in together do not prevent each other.
    for (const { card, played } of [...came, ...opened]) {
      if (card.isMeek) continue;
      const attacking = card.ownerId === attackerOwnerId;
      const prevent = played ? preventNextOf(card.specialAbility) : null;
      if (prevent?.color === 'opposite') {
        const own = colorOf(card);
        if (own) prevent.color = own === 'good' ? 'evil' : 'good';
      }
      if (prevent && !(prevent.ifBlocking && attacking) && asSaid(prevent, card)) waiting.push({ card, prevent, ifs: allHold(ifsOf(prevent.conditions), card) });
      const onTable = [negatesLostSouls(card.specialAbility), negatesPlaces(card.specialAbility)].filter((e) => e !== null);
      for (const effect of [...massEffectsOf(card.specialAbility), ...territoryEffectsOf(card.specialAbility), ...onTable]) {
        if ((effect.ifBlocking && attacking) || !asSaid(effect, card)) continue;
        mass.push({ card, effect, ifs: allHold(ifsOf(effect.conditions), card), step, met: true, struck: new Set([card.id]) });
      }
    }
    // One whose "while" has just come true starts working now.
    for (const m of mass) {
      const met = isMet(m) !== 'no';
      if (met && !m.met) m.step = step;
      m.met = met;
    }
    // What was already working goes first (REG 11.1).
    mass.sort((a, b) => Number(!!b.wasOn) - Number(!!a.wasOn));
    // Again after each hit: a card whose ability comes back can hit others.
    // What negates from outside sees to the others there before the cards in battle are touched.
    for (let again = true, inside = false; again || !inside;) {
      if (!again) inside = true;
      again = false;
      for (const m of mass) {
        if (!inside && !m.outside) continue;
        if (m.offSince !== undefined && isOn(m)) {
          if (m.offSince < phase) for (const c of table.others) if (works(c) && playedOutside.get(c.id) !== step) m.struck.add(c.id);
          m.offSince = undefined;
        }
        const source = m.outside ? at(m.card) : { ...m.card, zone: 'battle' };
        const reach = [
          // Step 0: a card on the table has its ability back as soon as nothing negates it.
          ...table.others.filter((c) => reachesOutside(m.effect, c) && !ruledOut.has(c.id)).map((c) => ({ card: targeted(c, source), step: 0, played: true, outside: true })),
          ...(!inside || hitsNeutral(m.effect) || m.effect.place === 'territories' ? [] : [...inBattle.values()].map((c) => ({ ...c, outside: false }))),
        ];
        for (const { card, step: since, played, outside } of reach) {
          if (m.struck.has(card.id) || !isOn(m) || !works(card)) continue;
          const wasThere = since <= m.step;
          m.from ??= step;
          // Nothing on it to negate, until it is turned back.
          if (card.isMeek) continue;
          m.struck.add(card.id);
          if (m.held && Math.max(since, outside ? playedOutside.get(card.id) ?? 0 : 0) < m.from) continue;
          if (outside && isCharacter(card.type)) {
            const under = cameUnder(card, m);
            // It did all that where it was played.
            if (onlyAsPlayed(card) && (!under || fromBattle.has(card.id))) continue;
            if (under && placedAcross(card)) {
              // Of two players, the one whose side it is not on.
              const home = source.ownerId === card.ownerId ? '' : source.ownerId;
              if (!fromBattle.has(card.id) && massHits({ ...card, ownerId: home }, m.effect, source, table) === 'yes') {
                landings.push({ on: card.id, by: m, result: 'stopped', word: 'NEGATED', actionId: 'standing', wasThere: true });
                again = true;
              }
              continue;
            }
            // "Cannot be prevented", and it came after.
            if (under && resistsPrevent(card, source, SHIELD.fromEarlier, table) === 'yes') continue;
          }
          if (m.effect.verb === 'prevent' && !outside && (wasThere || !played)) continue;
          const answer = massHits(card, m.effect, source, table);
          if (answer === 'no') continue;
          const playedLater = !wasThere || (outside && (playedOutside.get(card.id) ?? 0) > m.step);
          const result = resultOn(card, source, answer === 'yes' && isMet(m) === 'yes', playedLater ? SHIELD.fromEarlier : SHIELD.fromLater);
          // It is safe from what was there before it. The same effect may stop and start again after it.
          if (outside && playedLater && result.result === 'resisted') m.struck.delete(card.id);
          // Outside the battle, only what is certain, and not each time what does not work.
          if (outside && (result.result === 'resisted' || (result.result === 'maybe' && !outsiders.some((o) => o.card.id === card.id)))) continue;
          landings.push({ on: card.id, by: m, ...result, word: m.effect.verb === 'negate' ? 'NEGATED' : 'PREVENTED', actionId: outside && m.outside ? 'standing' : actionId, wasThere });
          again = true;
        }
      }
    }
    letGo();
    for (const m of mass) {
      m.wasOn = isOn(m);
      // One whose "while" is not true has ended, and starts afresh.
      m.offSince = m.outside && !m.wasOn && isMet(m) !== 'no' ? m.offSince ?? phase : undefined;
    }
  });

  const doubtful = (c: TableCard) => hitOn(c.id)?.result === 'maybe';
  const hits = new Map<string, PreventHit>();
  for (const { on, by } of landings) {
    // It has turned to its meek side since: nothing on it to stamp.
    if (by && byId.get(on)!.isMeek) continue;
    const hit = hitOn(on);
    if (hit) hits.set(on, hit);
  }
  // A badge says "may" when anything about it is in doubt.
  const unsureIf = <T extends { sure: boolean }>(effect: T, c: TableCard, met: Answer): T =>
    (met === 'maybe' || doubtful(c) ? { ...effect, sure: false } : effect);
  return {
    waiting: waiting.map((w) => ({ ...w, met: meets(w.card, w.prevent.conditions, w.ifs) })).filter((w) => works(w.card) && w.met !== 'no')
      .map(({ card, prevent, met }) => ({ card, prevent: unsureIf(prevent, card, met) })),
    mass: mass.filter((m) => !hitsNeutral(m.effect) && m.effect.place !== 'territories' && isOn(m)).map((m) => ({ card: m.card, effect: unsureIf(m.effect, m.card, isMet(m)) })),
    standing: mass.filter((m) => (hitsNeutral(m.effect) || m.effect.place === 'territories') && isOn(m)).map((m) => ({ card: m.card, effect: unsureIf(m.effect, m.card, isMet(m)) })),
    hits,
    table,
    arrivals: new Map([...playedWith].map(([id, actionId]) => [id, { actionId, table: tableAtPlay.get(id)! }])),
    // One that went out and came in again: only the last time.
    plays: allPlays.filter((card, i) => !allPlays.slice(i + 1).some((c) => c.id === card.id)).map((card) => ({ card, actionId: playedWith.get(card.id)!, table: tableAtPlay.get(card.id)! })),
    stands: (card, source) => works(byId.get(card.id)!) && (!source || resultOn(card, source, true, SHIELD.fromLater).result !== 'resisted'),
  };
}

/**
 * The game up to here, one table for each action that changed something. Only
 * the last one when there is no standing effect: then what came before makes no
 * difference.
 */
function momentsOf(before: readonly LoggedAction[], live: readonly LoggedAction[], cards: readonly TableCard[], all: readonly Standing[]): Moment[] {
  const after = placesAfter(live, cards);
  // A card that has not moved is the same object in the next table: a long game has hundreds of them.
  const laid = new Map<string, { place?: Place; card: TableCard }>();
  const tableAt = (i: number) => cards.map((c) => {
    const place = after[i]?.get(c.id);
    if (!laid.has(c.id) || laid.get(c.id)!.place !== place) laid.set(c.id, { place, card: { ...c, ...place } });
    return laid.get(c.id)!.card;
  });
  const seen = all.filter(({ card }) => after.some((places) => ['territory', 'land-of-bondage', 'battle'].includes(places.get(card.id)!.zone)));
  const last = before.length > 0 ? tableAt(before.length - 1) : cards;
  if (seen.length === 0) return [{ cards: last, phase: 0 }];
  const moments: Moment[] = [];
  let phase = 0;
  before.forEach((action, i) => {
    if (['SET_PHASE', 'END_TURN', 'BATTLE_END'].includes(action.actionType)) phase++;
    else if (loggedMoves(action).length === 0 && !turnedBefore(action)) return;
    moments.push({ cards: tableAt(i), phase });
  });
  return moments.length > 0 ? moments : [{ cards: last, phase }];
}
