import { noteStampWord } from '@/app/shared/utils/negatedStamp';
import { massEffectsOf, massHits, type MassEffect } from './massNegate';
import { asPlayed, every, holds, inGroup, readConditions, readGroup, usedBy, type Condition, type Group, type HandSize, type Table } from './conditions';
import { humbleFor } from './humble';
import { battleEffectOf, negatesLostSouls, negatesLostSoulsFromOutside } from './lostSouls';
import { colorOf, isCharacter, isEnhancement, isLostSoul, isNeutral, sentencesOf, type Answer, type TableCard } from './tableCard';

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
    const lead = sentences[i].slice(0, found.index).trim();
    // A dual card's label ("EE:"): the table cannot tell which half was played.
    const labelled = sentences.slice(0, i + 1).some((s) => /\b[A-Z]{2,}:/.test(s));
    const ifBlocking = /^if blocking,$/i.test(lead);
    const conditions = lead && !ifBlocking ? readConditions(lead) : [];
    const except = readGroup(/\(except an? (.*?)\)/i.exec(rest)?.[1] ?? '') ?? undefined;
    const exceptUsedBy = readGroup(/,? unless it is used by an? (.*)$/i.exec(rest)?.[1] ?? '') ?? undefined;
    const opposite = /\bof opposite alignment\b/i.test(rest);
    const unread = rest.replace(except ? /\(except .*?\)/i : '', '').replace(exceptUsedBy ? /,? unless .*$/i : '', '');
    return {
      ...(conditions?.length && { conditions }),
      ...(except && { except }),
      ...(exceptUsedBy && { exceptUsedBy }),
      color: opposite ? 'opposite' : color ? (color.trim().toLowerCase() as 'good' | 'evil') : null,
      enhancement: kind.toLowerCase() === 'enhancement',
      byOpponent: /\bopponent\b/i.test(rest),
      ifBlocking,
      sure: conditions !== null && !labelled && !/\b(or|unless|except|used by|if)\b/i.test(unread),
    };
  }
  return null;
}

const MODIFIER = /\b(?:cannot|can't|may not) be ((?:(?:negated|interrupted|prevented|redirected|discarded)(?:, (?:or )?| or |(?= )|$))+)(.*)$/i;

/** What saves a card from an effect that was there first, and from one that comes after it (REG 11.1). */
const SHIELD = { fromEarlier: /negated|prevented/i, fromLater: /negated|interrupted/i };

const NO_TABLE: Table = { others: [], battle: [] };
const PLAIN = /^((this )?(card|(special )?ability) )?$/i;

/** Does `card` shrug off a prevent coming from `source`? */
export function resistsPrevent(card: TableCard, source: TableCard, shield = SHIELD.fromEarlier, table?: Table): Answer {
  const text = card.specialAbility.replace(/\s*\/?\s*BOTTOM: Meek\.?\s*$/, '');
  const split = (text.match(/\b[A-Z]{2,}:/g) ?? []).filter((label) => label !== 'STAR:').length > 1;
  const sentences = sentencesOf(text);
  let answer: Answer = 'no';
  sentences.forEach((sentence, i) => {
    const found = MODIFIER.exec(sentence);
    if (!found || !shield.test(found[1])) return;
    // About the Enhancements this card uses, not about this card.
    if (/^((good|evil|your|OT|NT) )*enhancements/i.test(sentence)) return;
    // "If used by a Herod, this cannot be …"
    const [, when, subject] = /^(?:((?:if|while|unless) [^,]*), )?(.*)$/i.exec(sentence.slice(0, found.index).replace(/^[A-Z]{2,}: ?/, ''))!;
    const applies = !PLAIN.test(subject) && subject.trim() !== 'this' ? 'maybe'
      : every([when ? conditionHolds(when, card, table) : 'yes', appliesTo(found[2].trim(), card, source, table)]);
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
    !when || when === 'in battle' ? (by && when && isLostSoul(source) ? 'no' : 'yes') : conditionHolds(when, card, table),
  ]);
}

function byWhom(by: string, card: TableCard, source: TableCard): Answer {
  if (/^(?:an )?opponents?$/i.test(by)) return source.ownerId !== card.ownerId ? 'yes' : 'no';
  // What stops cards here is always in the battle.
  if (/^a card in battle$/i.test(by)) return 'yes';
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
  /** On cards in the battle, and on the Lost Souls that work on it. */
  hits: Map<string, PreventHit>;
}

/** Where a card works on the battle from outside. */
const OUTSIDE = ['territory', 'land-of-bondage'];

/** A card that leaves the battle this soon, for where it came from, was a change of mind. */
const TAKE_BACK_MICROS = 5_000_000n;

const parse = (payload: string): any => {
  try {
    return JSON.parse(payload) ?? {};
  } catch {
    return {};
  }
};

/** This battle's part of the log, without what Undo took back. */
function thisBattle(actions: readonly LoggedAction[]): LoggedAction[] {
  const live: LoggedAction[] = [];
  for (const action of actions) {
    if (action.actionType !== 'UNDO') {
      live.push(action);
      continue;
    }
    for (const undone of parse(action.payload).undone ?? []) {
      const at = live.findLastIndex((a) => a.actionType === undone?.actionType && a.payload === undone?.payload);
      if (at !== -1) live.splice(at, 1);
    }
  }
  const start = live.findLastIndex((a) => ['BATTLE_END', 'END_TURN', 'GAME_STARTED'].includes(a.actionType));
  // First a step in which nothing moves: the table as the battle's part of the log begins.
  const opening = { id: live[start]?.id ?? 0n, playerId: 0n, actionType: 'BATTLE_OPENS', payload: '', timestamp: { microsSinceUnixEpoch: 0n } };
  return [opening, ...live.slice(start + 1)];
}

interface Move { card: TableCard; from: string; to: string }

interface LoggedMove { id?: string; name: unknown; img: unknown; from?: string; to: string }

/** The cards an action moved, as the log has them: a dragged or exchanged group by name and image only. */
function loggedMoves(action: LoggedAction): LoggedMove[] {
  const data = parse(action.payload);
  const one = { id: typeof data.cardInstanceId === 'string' ? data.cardInstanceId : undefined, name: data.cardName, img: data.cardImgFile };
  switch (action.actionType) {
    case 'MOVE_CARDS_BATCH':
      return (data.cards ?? []).map((c: any) => ({ name: c?.name, img: c?.img, from: c?.from, to: data.toZone }));
    case 'MOVE_CARD':
    case 'ENTER_BATTLE':
      return [{ ...one, from: data.from, to: data.to ?? 'battle' }];
    // These do not say where the card was.
    case 'MOVE_TO_TOP_OF_DECK':
    case 'MOVE_TO_BOTTOM_OF_DECK':
    case 'SHUFFLE_INTO_DECK':
      return [{ ...one, to: 'deck' }];
    case 'SURRENDER_SOUL':
    case 'SURRENDER_LOST_SOUL':
    case 'RESCUE_LOST_SOUL':
      return [{ ...one, from: 'land-of-bondage', to: 'land-of-redemption' }];
    // The card from deck takes the place of the one that goes back.
    case 'EXCHANGE':
      return [
        ...(data.cards ?? []).map((c: any) => ({ name: c?.name, img: c?.img, from: c?.fromZone, to: 'deck' })),
        ...(data.received ?? []).map((c: any, i: number) => ({ name: c?.name, img: c?.img, from: 'deck', to: data.cards?.[i]?.fromZone })),
      ];
    default:
      return [];
  }
}

interface Place { zone: string; ownerId: string }

/**
 * Where every card was after each action: "if a martyr is in discard pile" is
 * about the moment a card was played. Worked out backwards from where they are now.
 */
function placesAfter(log: readonly LoggedAction[], cards: readonly TableCard[]): Map<string, Place>[] {
  const places = new Map<string, Place>(cards.map((c) => [c.id, c]));
  const after: Map<string, Place>[] = [];
  const moves = log.map(loggedMoves);
  for (let i = log.length - 1; i >= 0; i--) {
    after.unshift(new Map(places));
    for (const m of [...moves[i]].reverse()) {
      const card = cards.find((c) => (m.id ? c.id === m.id : c.name === m.name && c.img === m.img) && places.get(c.id)!.zone === m.to);
      const from = m.from ?? moves.slice(0, i).flat().findLast((x) => x.id && x.id === m.id)?.to;
      if (!card || !from) continue;
      let { ownerId } = places.get(card.id)!;
      // A rescued Lost Soul now belongs to the player who rescued it.
      if (from === 'land-of-bondage' && m.to === 'land-of-redemption') ownerId = cards.find((c) => c.ownerId !== ownerId)?.ownerId ?? ownerId;
      places.set(card.id, { zone: from, ownerId });
    }
  }
  return after;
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
 * how many cards each player holds now, by owner id.
 */
export function preventsInBattle(
  actions: readonly LoggedAction[],
  cards: readonly TableCard[],
  attackerOwnerId: string,
  handSizes: ReadonlyMap<string, number> = new Map(),
): BattlePrevents {
  const log = thisBattle(actions);
  const byId = new Map(cards.map((c) => [c.id, c]));

  // A dragged group is logged by name and image only, so copies of one card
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
      if (!firstNote.has(id)) firstNote.set(id, String(data.previousNote ?? ''));
      step.note = { id, text: action.actionType === 'NEGATE' ? 'Negated' : String(data.note ?? '') };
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

  // "Pigs" and the like, and what could negate them. Without one of those, no Lost Soul matters here.
  const souls = cards.flatMap((card) => {
    const effect = battleEffectOf(card);
    return effect ? [{ card, effect }] : [];
  });
  const outsiders = souls.length === 0 ? [] : [...souls, ...cards.flatMap((card) => {
    const effect = negatesLostSoulsFromOutside(card);
    return effect ? [{ card, effect }] : [];
  })];

  const notes = new Map<string, string>();
  const noteOn = (c: TableCard) => notes.get(c.id) ?? firstNote.get(c.id) ?? c.notes;
  /** `ifs`: whether its "if" held when its card was played, which is when that counts. */
  type Waiting = { card: TableCard; prevent: PreventNext; ifs: Answer };
  let waiting: Waiting[] = [];
  /**
   * `struck`: the cards it has already dealt with, or the players have ruled on.
   * `step`: when it started working; `met`: whether its conditions held last time.
   * `outside`: it works from outside the battle, for as long as its card stays there.
   */
  type Mass = { card: TableCard; effect: MassEffect; ifs: Answer; step: number; met: boolean; struck: Set<string>; outside?: boolean };
  let mass: Mass[] = [];
  type Landing = Omit<PreventHit, 'by'> & { on: string; by?: Mass; wasThere: boolean };
  let landings: Landing[] = [];
  const inBattle = new Map<string, { card: TableCard; step: number; played: boolean }>();

  // The firmest thing that has landed on a card counts. What a mass effect did
  // is undone when that effect is itself negated: a card that was already in
  // the battle gets its ability back, but one played later may not (REG 11.1:
  // an instant ability that was prevented stays lost, an ongoing one returns).
  const negatesSouls = (m: Mass) => ['lost soul', 'neutral'].includes(m.effect.targets[0].kind);
  const RANK = { resisted: 0, maybe: 1, stopped: 2 };
  const hitOn = (id: string, asking: readonly string[] = []): PreventHit | null => {
    let best: PreventHit | null = null;
    for (const { on, by, wasThere, result: landed, word, actionId, savedBy } of landings) {
      if (on !== id) continue;
      // Two Lost Souls that negate each other leave what they do in doubt.
      const inDoubt = landed === 'stopped' && by?.outside && !asking.includes(by.card.id) && hitOn(by.card.id, [...asking, id])?.result === 'maybe';
      const result = inDoubt ? 'maybe' : landed;
      const over = by && !asking.includes(by.card.id) && !isOn(by, [...asking, id]);
      if (over && (wasThere || result === 'resisted')) continue;
      const now = over ? 'maybe' : result;
      const source = by && (by.outside || negatesSouls(by)) ? by.card.id : undefined;
      if (!best || RANK[now] > RANK[best.result]) best = { result: now, word, actionId, ...(savedBy && now === 'resisted' && { savedBy }), ...(source && { by: source }) };
    }
    return best;
  };
  // A card that is itself stamped, or that something landed on, does nothing.
  const works = (c: TableCard, asking?: readonly string[]) => noteStampWord(noteOn(c)) === null && hitOn(c.id, asking)?.result !== 'stopped';
  const places = placesAfter(log, cards);
  const hands = handsAfter(log, cards, handSizes);
  let table: Table = { others: [], battle: [] };
  let current = 0;
  const zoneOf = (c: TableCard) => (places[current].get(c.id) ?? c).zone;
  /** The table as each card came into the battle, which is when "Humble" counts for it. */
  const tableAtPlay = new Map<string, Table>();
  const seeTable = (step: number) => {
    current = step;
    table = {
      battle: [...inBattle.values()].map((c) => c.card),
      others: cards.filter((c) => !inBattle.has(c.id)).map((c) => ({ ...c, zone: (places[step].get(c.id) ?? c).zone, ownerId: (places[step].get(c.id) ?? c).ownerId })),
      hands: hands[step],
    };
  };
  const allHold = (conditions: readonly Condition[], c: TableCard) => every(conditions.map((one) => holds(one, c, table)));
  const ifsOf = (conditions: readonly Condition[] = []) => conditions.filter((c) => !c.lasting);
  const meets = (c: TableCard, conditions: readonly Condition[] = [], ifs: Answer): Answer => every([ifs, allHold(conditions.filter((one) => one.lasting), c)]);
  const isMet = (m: Mass) => meets(m.card, m.effect.conditions, m.ifs);
  // A rescued Lost Soul has its say until the battle is over.
  const staysOut = (m: Mass) => {
    const zone = zoneOf(m.card);
    return OUTSIDE.includes(zone) || (isLostSoul(m.card) ? zone === 'land-of-redemption' : inBattle.has(m.card.id));
  };
  const isOn = (m: Mass, asking?: readonly string[]) => isMet(m) !== 'no' && (m.outside ? staysOut(m) : !m.effect.whileThere || inBattle.has(m.card.id)) && works(m.card, asking);

  const resultOn = (card: TableCard, source: TableCard, sure: boolean, shield: RegExp): Pick<PreventHit, 'result' | 'savedBy'> => {
    const resists = resistsPrevent(card, source, shield, table);
    if (resists === 'yes') return { result: 'resisted' };
    // "Cannot be prevented" does nothing against a negate that comes after the card.
    const humble = shield === SHIELD.fromEarlier ? humbleFor(card, source, tableAtPlay.get(card.id) ?? table) : null;
    if (humble?.sure) return { result: 'resisted', savedBy: humble.card.id };
    const helped = [...inBattle.values()].some((c) => c.card.ownerId === card.ownerId && c.card.id !== card.id && protects(c.card, card, shield, table));
    return { result: resists === 'maybe' || humble || helped || !sure || hitOn(source.id)?.result === 'maybe' ? 'maybe' : 'stopped' };
  };

  steps.forEach(({ action, plays, left, note }, step) => {
    const actionId = String(action.id);
    if (note) {
      notes.set(note.id, note.text);
      // The players have ruled on this card.
      landings = landings.filter((l) => l.on !== note.id);
      for (const m of mass) m.struck.add(note.id);
    }
    for (const id of left) inBattle.delete(id);
    const came = plays.filter((p) => !isDominant(p.card.type)).map((p) => ({
      card: p.card,
      // An Enhancement that comes in from a Territory was already in play.
      played: isCharacter(p.card.type) || !['territory', 'land-of-bondage'].includes(p.from),
    }));
    for (const { card, played } of came) {
      landings = landings.filter((l) => l.on !== card.id);
      mass = mass.filter((m) => m.outside || m.card.id !== card.id);
      for (const m of mass) m.struck.delete(card.id);
      inBattle.set(card.id, { card, step, played });
    }
    // Which half of a two-part card this is, the characters first: an Enhancement goes by them.
    for (const c of [...came].sort((a, b) => Number(isCharacter(b.card.type)) - Number(isCharacter(a.card.type)))) {
      const own = [...inBattle.values()].map((x) => x.card).filter((x) => x.ownerId === c.card.ownerId && x.id !== c.card.id);
      c.card = asPlayed(c.card, c.card.ownerId === attackerOwnerId, own);
      inBattle.set(c.card.id, { card: c.card, step, played: c.played });
    }
    seeTable(step);
    // What works from outside, the cards that negate Lost Souls first.
    for (const { card, effect } of outsiders) {
      if (!OUTSIDE.includes(zoneOf(card)) || mass.some((m) => m.outside && m.effect === effect)) continue;
      const m: Mass = { card, effect, ifs: allHold(ifsOf(effect.conditions), card), step, met: true, struck: new Set([card.id]), outside: true };
      const at = negatesSouls(m) ? mass.findIndex((one) => !negatesSouls(one)) : -1;
      mass.splice(at === -1 ? mass.length : at, 0, m);
    }
    for (const { card } of came) tableAtPlay.set(card.id, table);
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
    for (const { card, played } of came) {
      const attacking = card.ownerId === attackerOwnerId;
      const prevent = played ? preventNextOf(card.specialAbility) : null;
      if (prevent?.color === 'opposite') {
        const own = colorOf(card);
        if (own) prevent.color = own === 'good' ? 'evil' : 'good';
      }
      if (prevent && !(prevent.ifBlocking && attacking)) waiting.push({ card, prevent, ifs: allHold(ifsOf(prevent.conditions), card) });
      const onSouls = souls.length > 0 && !card.isMeek ? negatesLostSouls(card.specialAbility) : null;
      for (const effect of [...massEffectsOf(card.specialAbility, card.isMeek), ...(onSouls ? [onSouls] : [])]) {
        if (effect.ifBlocking && attacking) continue;
        mass.push({ card, effect, ifs: allHold(ifsOf(effect.conditions), card), step, met: true, struck: new Set([card.id]) });
      }
    }
    // One whose "while" has just come true starts working now.
    for (const m of mass) {
      const met = isMet(m) !== 'no';
      if (met && !m.met) m.step = step;
      m.met = met;
    }
    // Again after each hit: a card whose ability comes back can hit others.
    for (let again = true; again;) {
      again = false;
      for (const m of mass) {
        // Step 0: a Lost Soul has its ability back as soon as nothing negates it.
        const reach = negatesSouls(m)
          ? outsiders.filter((o) => isNeutral(o.card) !== 'no' && OUTSIDE.includes(zoneOf(o.card))).map((o) => ({ card: o.card, step: 0, played: true }))
          : inBattle.values();
        for (const { card, step: since, played } of reach) {
          if (m.struck.has(card.id) || !isOn(m) || !works(card)) continue;
          const wasThere = since <= m.step;
          m.struck.add(card.id);
          if (m.effect.verb === 'prevent' && (wasThere || !played)) continue;
          const answer = massHits(card, m.effect, m.card, table);
          if (answer === 'no') continue;
          // Which of two that negate each other came first is not looked up.
          const eachOther = m.outside && mass.some((other) => other.outside && other.card.id === card.id && other.step === m.step
            && negatesSouls(other) && massHits(m.card, other.effect, card, table) !== 'no');
          const result = resultOn(card, m.card, answer === 'yes' && !eachOther && isMet(m) === 'yes', wasThere ? SHIELD.fromLater : SHIELD.fromEarlier);
          landings.push({ on: card.id, by: m, ...result, word: m.effect.verb === 'negate' ? 'NEGATED' : 'PREVENTED', actionId, wasThere });
          again = true;
        }
      }
    }
  });

  const doubtful = (c: TableCard) => hitOn(c.id)?.result === 'maybe';
  const hits = new Map<string, PreventHit>();
  for (const { on } of landings) {
    // Of the Lost Souls, only those that would be at work in the battle.
    if (!inBattle.has(on) && outsiders.some((o) => o.card.id === on)
      && !mass.some((m) => m.card.id === on && !negatesSouls(m) && isMet(m) !== 'no')) continue;
    const hit = hitOn(on);
    if (hit) hits.set(on, hit);
  }
  // A badge says "may" when anything about it is in doubt.
  const unsureIf = <T extends { sure: boolean }>(effect: T, c: TableCard, met: Answer): T =>
    (met === 'maybe' || doubtful(c) ? { ...effect, sure: false } : effect);
  return {
    waiting: waiting.map((w) => ({ ...w, met: meets(w.card, w.prevent.conditions, w.ifs) })).filter((w) => works(w.card) && w.met !== 'no')
      .map(({ card, prevent, met }) => ({ card, prevent: unsureIf(prevent, card, met) })),
    mass: mass.filter((m) => !negatesSouls(m) && isOn(m)).map((m) => ({ card: m.card, effect: unsureIf(m.effect, m.card, isMet(m)) })),
    hits,
  };
}

/** "Enhancements used by this card cannot be negated", "Good judges cannot be prevented": does `helper` save `card`? */
function protects(helper: TableCard, card: TableCard, shield: RegExp, table: Table): boolean {
  return sentencesOf(helper.specialAbility).some((s) => {
    const found = MODIFIER.exec(s);
    const subject = found && s.slice(0, found.index).replace(/^[A-Z]{2,}: ?/, '').replace(/^(if|while|unless) [^,]*, /i, '').trim();
    if (!found || !shield.test(found[1]) || PLAIN.test(`${subject} `.trimStart()) || subject === 'this') return false;
    const [, what, user] = /^(.*?)(?: used by (.*))?$/.exec(subject!)!;
    const group = readGroup(what.replace(/^your /i, ''));
    if (group && inGroup(card, group) === 'no') return false;
    // "used by this card", or by name: not when someone else is using it.
    return !(group && user && /^this (card|hero|character)$/i.test(user) && usedBy(card, table, (c) => (c.id === helper.id ? 'yes' : 'no')) === 'no');
  });
}
