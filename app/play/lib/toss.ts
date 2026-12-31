import { matchesDeckCard } from '@/lib/cards/cardAbilities';
import { every, holds, inGroup, readConditions, readGroup, usedBy, type Condition, type Group, type Table } from './conditions';
import { liveLog, loggedMoves, resistsPrevent, startOf, type BattlePrevents, type LoggedAction } from './preventNext';
import { atWork } from './standingNegate';
import { BRIGADES, colorOf, isCharacter, isEnhancement, sentencesOf, type Answer, type TableCard } from './tableCard';
import { readTossNote } from './tossNote';
import { valueOfX } from './xValue';

/**
 * Tossing (REG 11.1, Toss). An Enhancement is not used but discarded, and one
 * character of the opponent of the card that tosses is decreased by its printed
 * strength, on both numbers. "Next" and "all" go on through the battle; "you may
 * toss an Enhancement" is one Enhancement you play for it.
 *
 * This reads every toss text in the catalog, and says which Enhancements in the
 * battle can be tossed now. The table only offers it: the player who has the
 * toss picks the character, or waves the offer away.
 */
export interface Toss {
  /** 'next' is the first that fits; 'one' is one of your own, when you like. */
  which: 'next' | 'all' | 'one';
  color?: 'good' | 'evil';
  /** Who plays it: only you, or only your opponent. */
  by?: 'you' | 'opponent';
  /** "N.T. Enhancements", "a Curse". */
  group?: Group;
  /** Words its special ability has; `orBlank`: or it has no special ability. */
  says?: { word: 'negated' | 'interrupt' | 'cannot be negated'; orBlank: boolean };
  multiBrigade?: boolean;
  /** "with strength X or less": the X of the card that tosses. */
  atMostX?: 'strength' | 'toughness';
  /** 'user': another brigade than the character using it. 'battle': one that is not in the battle yet. */
  otherBrigade?: 'user' | 'battle';
  /** What must hold as the Enhancement is played, about the card that tosses. */
  conditions: Condition[];
  ifBlocking?: boolean;
  /** "While your N.T. human is alone": your only character in battle, and one of these. 'holder' is the character the card is placed on. */
  aloneIs?: Group | 'holder';
  /** What is done first: reserving the top card of your deck, or topdecking the card itself. */
  price?: 'reserve' | 'topdeck';
  /** False for a "may", a choice, or a condition the table cannot read. */
  sure: boolean;
}

const TOSS = /\btoss (the next|all|an?) (.+)$/i;

export function tossOf(ability: string): Toss | null {
  for (const sentence of sentencesOf(ability.replace(/[“”]/g, '"').replace(/’/g, "'"))) {
    const found = TOSS.exec(sentence);
    if (!found) continue;
    const [, count, what] = found;
    const kind = /^(?:(good|evil|multi-brigade(?: evil| good)?|NT|OT) )?(enhancements?|curse)\b(.*)$/i.exec(what);
    if (!kind) continue;
    const said = (kind[1] ?? '').toLowerCase();
    const rest = kind[3];
    const color = /\bgood\b/.test(said) ? 'good' : /\bevil\b/.test(said) ? 'evil' : undefined;
    const which = /next/i.test(count) ? 'next' : /all/i.test(count) ? 'all' : 'one';
    const word = /\bwith '?"?(cannot be negated|negated|interrupt)'?"? in the special ability|that have '?"?(cannot be negated)/i.exec(rest);

    let lead = sentence.slice(0, found.index).replace(/^\W*(?:[A-Z]{2,}|\(\w+\)): ?/, '').trim();
    const price = /\breserve the top card of deck to$/i.test(lead) ? 'reserve' : /\btopdeck this Hero to$/i.test(lead) ? 'topdeck' : undefined;
    const may = /\bmay\b|\bor$/i.test(lead);
    lead = lead.replace(/,? ?\byou may\b.*$/i, '').replace(/\bmay band\b.*$/i, '').trim();
    const ifBlocking = /^if blocking\b/i.test(lead) || /^while blocking\b/i.test(lead);
    if (ifBlocking) lead = lead.replace(/^(?:if blocking,?|while blocking)/i, lead.toLowerCase().startsWith('while') ? 'While' : '').trim();
    const alone = /^(?:Place on .*?: ?)?while (?:(Hero)|an? (.+?)) is alone,?$/i.exec(lead) ?? null;
    const during = /\bwhile your (.+?) is alone\b/i.exec(rest);
    const aloneGroup = during ? readGroup(during[1]) : alone?.[2] ? readGroup(alone[2]) : null;
    if (alone || /^during battle,?$/i.test(lead)) lead = '';
    // "(or a patriarch)": read as "or a patriarch".
    const conditions = lead ? readConditions(lead) : [];

    return {
      which,
      ...(color && { color }),
      ...(which === 'one' || /\bthat you play|\byou play\b/i.test(rest) ? { by: 'you' as const } : /\bby opponent\b/i.test(rest) ? { by: 'opponent' as const } : {}),
      ...(/^(nt|ot)$/.test(said) && { group: readGroup(`${kind[1]} Enhancement`)! }),
      ...(/^curse/i.test(kind[2]) && { group: readGroup('Curse')! }),
      ...(word && { says: { word: (word[1] ?? word[2]).toLowerCase() as 'negated', orBlank: /have no special ability/i.test(rest) } }),
      ...(/^multi/.test(said) && { multiBrigade: true }),
      ...(/\b(strength|toughness) X or less/i.test(rest) && { atMostX: /strength X/i.test(rest) ? 'strength' as const : 'toughness' as const }),
      ...(/different brigade than the character using it/i.test(rest) && { otherBrigade: 'user' as const }),
      ...(/brigade not already in battle/i.test(rest) && { otherBrigade: 'battle' as const }),
      conditions: conditions ?? [],
      ...(ifBlocking && { ifBlocking }),
      ...(alone?.[1] ? { aloneIs: 'holder' as const } : aloneGroup && { aloneIs: aloneGroup }),
      ...(price && { price }),
      sure: conditions !== null && (!may || price !== undefined) && which !== 'one',
    };
  }
  return null;
}

/** "Negate toss abilities", with what must hold for it; null for any other card. */
export function negatesTosses(ability: string): Condition[] | null {
  for (const sentence of sentencesOf(ability)) {
    const found = /^(.*?)\bnegate (?:[\w, ]*\b)?toss abilities$/i.exec(sentence);
    if (found) return found[1].trim() ? readConditions(found[1].trim()) : [];
  }
  return null;
}

// ─── In a battle ────────────────────────────────────────────────────

/** The numbers printed for the half in use: "4(2)" on an Enhancement that is good or evil is 4 as good, 2 as evil. */
function printed(stat: string, card: TableCard): string {
  const evil = colorOf(card) === 'evil';
  const [first, second] = stat.split('/');
  if (second !== undefined) return (evil ? second : first).trim();
  const both = /^(-?\w+) ?\((-?\w+)\)$/.exec(stat.trim());
  return both ? both[evil && card.dual ? 2 : 1] : stat.trim();
}

/** What tossing `card` takes off a character. Null when its strength is an X. */
export function tossStrength(card: TableCard): number | null {
  const strength = printed(card.strength, card);
  return strength === '' ? 0 : /^-?\d+$/.test(strength) ? Number(strength) : null;
}

const brigadesOf = (card: TableCard) => {
  const said = card.brigade.toLowerCase();
  if (/\bmulti\b/.test(said)) return ['multi'];
  const found = BRIGADES.filter((b) => (b === 'green' ? /(?<!pale )\bgreen\b/ : new RegExp(`\\b${b}\\b`)).test(said));
  return found;
};

const yes = (is: boolean): Answer => (is ? 'yes' : 'no');

/** Does `toss`, on `source`, take this Enhancement, going by the table as it was played? */
export function tossTakes(card: TableCard, toss: Toss, source: TableCard, table: Table, attackerId?: string, atSource = table): Answer {
  if (!isEnhancement(card.type) || card.id === source.id) return 'no';
  const answers: Answer[] = [];
  if (toss.by) answers.push(yes((card.ownerId === source.ownerId) === (toss.by === 'you')));
  if (toss.color) answers.push(colorOf(card) === null ? 'maybe' : yes(colorOf(card) === toss.color));
  if (toss.group) answers.push(inGroup(card, toss.group));
  if (toss.says) {
    const text = card.specialAbility.trim();
    answers.push(yes(new RegExp(`\\b${toss.says.word}`, 'i').test(text) || (toss.says.orBlank && text === '')));
  }
  if (toss.multiBrigade) answers.push(yes(brigadesOf(card).length > 1 || brigadesOf(card)[0] === 'multi'));
  if (toss.atMostX) {
    const x = valueOfX(source, table);
    const stat = printed(card[toss.atMostX], card);
    answers.push(x === null || /X|\*/i.test(stat) ? 'maybe' : yes((parseInt(stat, 10) || 0) <= x));
  }
  if (toss.otherBrigade) {
    const own = brigadesOf(card);
    const shares = (other: TableCard) => brigadesOf(other).some((b) => b === 'multi' || own.includes('multi') || own.includes(b));
    answers.push(toss.otherBrigade === 'user'
      ? usedBy(card, table, (user) => yes(!shares(user)))
      : yes(!table.battle.some((c) => c.id !== card.id && shares(c))));
  }
  if (toss.ifBlocking) answers.push(yes(source.ownerId !== attackerId));
  // An "if" counts when the card that tosses is played, a "while" all along.
  answers.push(...toss.conditions.map((c) => holds(c, source, c.lasting ? table : atSource)));
  if (toss.aloneIs) {
    const mine = table.battle.filter((c) => c.ownerId === source.ownerId && isCharacter(c.type));
    answers.push(mine.length !== 1 ? 'no' : toss.aloneIs === 'holder' ? yes(source.equippedTo === mine[0].id) : inGroup(mine[0], toss.aloneIs));
  }
  return every(answers);
}

export interface TossOffer {
  /** The Enhancement to toss. */
  card: TableCard;
  /** The card that tosses it. */
  source: TableCard;
  /** Its player picks one of these. */
  targets: TableCard[];
  /** It has to be tossed; otherwise its player may, or the table is not certain. */
  sure: boolean;
}

/** Every toss that could be made now, one for each Enhancement. */
export function tossOffers(actions: readonly LoggedAction[], attackerId: string | undefined, now: BattlePrevents): TossOffer[] {
  if (attackerId === undefined) return [];
  const { table, arrivals } = now;
  const live = liveLog(actions);
  const log = live.slice(startOf(live) + 1);
  const entered = [...arrivals].map(([id, a]) => ({ id, ...a })).sort((a, b) => (a.actionId < b.actionId ? -1 : 1));
  // "During battle, you may reserve the top card of deck to …"
  const reserved = (source: TableCard) => log.find((a) => a.id > (entered[0]?.actionId ?? a.id) && a.actionType === 'RESERVE_TOP_OF_DECK' && String(a.playerId) === source.ownerId
    && a.payload.includes(JSON.stringify(source.name).slice(1, -1)))?.id;

  const inPlay = [...table.battle, ...table.others.filter(atWork)];
  const stoppers = inPlay.filter((c) => now.stands(c) && negatesTosses(c.specialAbility)?.every((one) => holds(one, c, table) === 'yes'));
  // "Cannot be interrupted" helps only against one that comes later.
  const stops = (stopper: TableCard, source: TableCard) => ((arrivals.get(stopper.id)?.actionId ?? 0n) <= (arrivals.get(source.id)?.actionId ?? 0n)
    ? resistsPrevent(source, stopper, undefined, table) !== 'yes' : now.stands(source, stopper));
  const played = now.plays.map((p) => p.card).filter((c) => !table.battle.some((b) => b.id === c.id));
  const tossers = [...new Map([...played, ...table.battle, ...table.others].map((c) => [c.id, c])).values()].flatMap((source) => {
    const arrived = arrivals.get(source.id)?.actionId;
    // In the battle, or at work beside it: a character in a Territory does not toss.
    if (arrived === undefined && !(atWork(source) && !isCharacter(source.type) && !isEnhancement(source.type)
      || (atWork(source) && /\b(covenant|curse)\b/i.test(source.type)))) return [];
    const toss = source.isMeek ? null : tossOf(source.specialAbility);
    if (!toss) return [];
    const since = toss.price === 'reserve' ? reserved(source)
      : toss.price === 'topdeck' && !table.others.some((c) => c.id === source.id && c.zone === 'deck') ? undefined
      : arrived ?? 0n;
    if (since === undefined || !now.stands(source) || stoppers.some((s) => s.id !== source.id && stops(s, source))) return [];
    return [{ source, toss, since }];
  // Of two that would toss the same card, the one that was active first does (REG 11.1).
  }).sort((a, b) => Number(a.since - b.since));
  if (tossers.length === 0) return [];

  const cardOf = new Map([...table.others, ...table.battle, ...now.plays.map((p) => p.card)].map((c) => [c.id, c]));
  const wasPlayed = new Set(now.plays.map((p) => p.card.id));
  const offers = new Map<string, TossOffer>();
  for (const { source, toss, since } of tossers) {
    const targets = table.battle.filter((c) => isCharacter(c.type) && c.ownerId !== source.ownerId);
    for (const { id, actionId, table: then } of entered) {
      const card = cardOf.get(id);
      if (!card || actionId <= since) continue;
      // An Enhancement that was already in play comes along untouched, but not a weapon (REG 11.1, Toss).
      if (!wasPlayed.has(id) && !matchesDeckCard({ ...card, cardName: card.name }, [{ cardClass: 'Weapon' }])) continue;
      const takes = tossTakes(card, toss, source, then, attackerId, arrivals.get(source.id)?.table);
      if (takes === 'no') continue;
      const here = table.battle.some((c) => c.id === id);
      const old = offers.get(id);
      const offer = { card, source, targets, sure: toss.sure && takes === 'yes' };
      if (here && targets.length > 0 && (!old || (offer.sure && !old.sure))) offers.set(id, offer);
      // The first that fits uses it up, and so does the one that was tossed.
      if (toss.which === 'next' || (toss.which === 'one' && !here)) break;
    }
  }
  return [...offers.values()];
}

// ─── What has been tossed ───────────────────────────────────────────

/** The Enhancements tossed in the current battle, and the character each was tossed at. */
export function tossesIn(actions: readonly LoggedAction[]): Map<string, string> {
  const tossed = new Map<string, string>();
  if (!actions.some((a) => a.actionType === 'SET_NOTE' && a.payload.includes('Tossed at '))) return tossed;
  const live = liveLog(actions);
  for (const action of live.slice(startOf(live) + 1)) {
    if (action.actionType === 'SET_NOTE') {
      const { cardInstanceId, note } = JSON.parse(action.payload);
      const at = readTossNote(String(note ?? ''));
      if (at) tossed.set(String(cardInstanceId), at.targetId);
      else tossed.delete(String(cardInstanceId));
    }
    // Played again: that is another play.
    for (const move of loggedMoves(action)) if (move.id && move.to === 'battle') tossed.delete(move.id);
  }
  return tossed;
}

/** What tosses have taken off each character. `unsure`: one of them had an X for its strength. */
export function decreasesFrom(tosses: ReadonlyMap<string, string>, cardOf: (id: string) => TableCard | undefined): Map<string, { by: number; unsure: boolean }> {
  const decreases = new Map<string, { by: number; unsure: boolean }>();
  for (const [id, target] of tosses) {
    const card = cardOf(id);
    // Back in a hand or in the battle: the toss was negated, and the decrease goes with it.
    if (!card || card.zone === 'battle' || card.zone === 'hand') continue;
    const strength = tossStrength(card);
    const was = decreases.get(target) ?? { by: 0, unsure: false };
    decreases.set(target, { by: was.by + (strength ?? 0), unsure: was.unsure || strength === null });
  }
  return decreases;
}

/** "−5/−5", as it is shown on the character. */
export const decreaseLabel = ({ by, unsure }: { by: number; unsure: boolean }) => {
  const one = `${by < 0 ? '+' : '−'}${Math.abs(by)}${unsure ? '?' : ''}`;
  return `${one}/${one}`;
};
