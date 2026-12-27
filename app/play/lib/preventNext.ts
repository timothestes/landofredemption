import { matchesDeckCard } from '@/lib/cards/cardAbilities';
import { noteStampWord } from '@/app/shared/utils/negatedStamp';
import { massEffectsOf, massHits, type MassEffect } from './massNegate';
import { colorOf, isCharacter, isEnhancement, needsOf, sentencesOf, type Answer, type Needs, type TableCard } from './tableCard';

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
  color: 'good' | 'evil' | null;
  /** Only an Enhancement; otherwise any card. */
  enhancement: boolean;
  /** Only a card the preventing card's opponent plays. */
  byOpponent: boolean;
  /** Works only for a blocker ("If blocking, prevent …"). */
  ifBlocking: boolean;
  needs?: Needs;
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
    const needs = needsOf(lead);
    return {
      ...(needs && { needs }),
      color: color ? (color.trim().toLowerCase() as 'good' | 'evil') : null,
      enhancement: kind.toLowerCase() === 'enhancement',
      byOpponent: /\bopponent\b/i.test(rest),
      ifBlocking: /^if blocking,$/i.test(lead),
      sure: (lead === '' || !!needs || /^if blocking,$/i.test(lead)) && !labelled
        && !/\b(or|unless|except|used by|if|opposite alignment)\b/i.test(rest),
    };
  }
  return null;
}

const MODIFIER = /\b(?:cannot|can't|may not) be ((?:(?:negated|interrupted|prevented|redirected|discarded)(?:, (?:or )?| or |(?= )|$))+)(.*)$/i;

/** What saves a card from an effect that was there first, and from one that comes after it (REG 11.1). */
const SHIELD = { fromEarlier: /negated|prevented/i, fromLater: /negated|interrupted/i };

/** Does `card` shrug off a prevent coming from `source`? */
export function resistsPrevent(card: TableCard, source: Pick<TableCard, 'ownerId' | 'type' | 'alignment'>, shield = SHIELD.fromEarlier, equipped?: boolean): Answer {
  const text = card.specialAbility.replace(/\s*\/?\s*BOTTOM: Meek\.?\s*$/, '');
  const split = (text.match(/\b[A-Z]{2,}:/g) ?? []).filter((label) => label !== 'STAR:').length > 1;
  const sentences = sentencesOf(text);
  let answer: Answer = 'no';
  sentences.forEach((sentence, i) => {
    const found = MODIFIER.exec(sentence);
    if (!found || !shield.test(found[1])) return;
    // About the Enhancements this card uses, not about this card.
    if (/^((good|evil|your|OT|NT) )*enhancements/i.test(sentence)) return;
    const plain = /^((this )?(card|(special )?ability) )?$/i.test(sentence.slice(0, found.index).replace(/^[A-Z]{2,}: ?/, ''));
    const applies = !plain ? 'maybe'
      : equipped !== undefined && /^if equipped$/i.test(found[2].trim()) ? (equipped ? 'yes' : 'no')
      : appliesTo(found[2].trim(), card, source);
    if (applies === 'no') return;
    // The sentence covers the abilities before it, so one with more after it covers only part of the card.
    const all = applies === 'yes' && !split && i === sentences.length - 1;
    answer = all ? 'yes' : answer === 'yes' ? 'yes' : 'maybe';
  });
  return answer;
}

/** "Cannot be prevented by …": is `source` one of those? */
function appliesTo(by: string, card: TableCard, source: Pick<TableCard, 'ownerId' | 'type' | 'alignment'>): Answer {
  if (by === '') return 'yes';
  const color = /^by (?:an? )?(good|evil) cards?$/i.exec(by);
  if (color) {
    const its = colorOf(source);
    return its === null ? 'maybe' : its === color[1].toLowerCase() ? 'yes' : 'no';
  }
  if (/^by (?:an )?opponents?$/i.test(by)) return source.ownerId !== card.ownerId ? 'yes' : 'no';
  return 'maybe';
}

/**
 * A Dominant is not played in battle, and nothing on it can be prevented (REG
 * 11.1: "All abilities on Dominants cannot be negated"). One put down in the
 * battle area gets no stamp and does not use a prevent up.
 */
const isDominant = (type: string) => type.trim().toLowerCase() === 'dominant';
/** Is `card` the kind of card `prevent` waits for? */
function qualifies(card: TableCard, prevent: PreventNext, source: TableCard): Answer {
  if (prevent.byOpponent && card.ownerId === source.ownerId) return 'no';
  let answer: Answer = 'yes';
  if (prevent.enhancement) {
    if (!isEnhancement(card.type)) return 'no';
    if (isCharacter(card.type)) answer = 'maybe';
  }
  if (prevent.color) {
    const color = colorOf(card);
    if (color === null) answer = 'maybe';
    else if (color !== prevent.color) return 'no';
  }
  return answer;
}

export interface LoggedAction {
  id: bigint;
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
}

export interface BattlePrevents {
  waiting: { card: TableCard; prevent: PreventNext }[];
  mass: { card: TableCard; effect: MassEffect }[];
  hits: Map<string, PreventHit>;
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
  return live.slice(start + 1);
}

interface Move { card: TableCard; from: string; to: string }

/**
 * `actions` is the whole log, oldest first; `cards` every card on the table,
 * wherever it is now (a used Enhancement may already be in Discard).
 */
export function preventsInBattle(
  actions: readonly LoggedAction[],
  cards: readonly TableCard[],
  attackerOwnerId: string,
): BattlePrevents {
  const log = thisBattle(actions);
  const byId = new Map(cards.map((c) => [c.id, c]));

  // A dragged group is logged by name and image only, so copies of one card
  // are told apart by which is in battle.
  const find = (id: unknown, name: unknown, img: unknown, taken: Set<string>): TableCard | undefined => {
    if (typeof id === 'string') return byId.get(id);
    const same = cards.filter((c) => c.name === name && c.img === img && !taken.has(c.id));
    return same.find((c) => c.zone === 'battle') ?? same[0];
  };
  const entered = new Set<string>();
  const movesIn = (action: LoggedAction): Move[] => {
    const data = parse(action.payload);
    const raw: { id?: unknown; name: unknown; img: unknown; from: string; to: string }[] =
      action.actionType === 'MOVE_CARDS_BATCH'
        ? (data.cards ?? []).map((c: any) => ({ name: c?.name, img: c?.img, from: c?.from, to: data.toZone }))
        : action.actionType === 'MOVE_CARD' || action.actionType === 'ENTER_BATTLE'
          ? [{ id: data.cardInstanceId, name: data.cardName, img: data.cardImgFile, from: data.from, to: data.to ?? 'battle' }]
          : [];
    return raw.flatMap((m) => {
      if (m.from === m.to || (m.from !== 'battle' && m.to !== 'battle')) return [];
      const card = find(m.id, m.name, m.img, m.to === 'battle' ? entered : new Set());
      if (!card) return [];
      if (m.to === 'battle') entered.add(card.id);
      else entered.delete(card.id);
      return [{ card, from: m.from, to: m.to }];
    });
  };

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

  const notes = new Map<string, string>();
  const noteOn = (c: TableCard) => notes.get(c.id) ?? firstNote.get(c.id) ?? c.notes;
  let waiting: { card: TableCard; prevent: PreventNext }[] = [];
  /** `struck`: the cards it has already dealt with, or the players have ruled on. */
  type Mass = { card: TableCard; effect: MassEffect; step: number; struck: Set<string> };
  let mass: Mass[] = [];
  type Landing = PreventHit & { on: string; by?: Mass; wasThere: boolean };
  let landings: Landing[] = [];
  const inBattle = new Map<string, { card: TableCard; step: number; played: boolean }>();

  // The firmest thing that has landed on a card counts. What a mass effect did
  // is undone when that effect is itself negated: a card that was already in
  // the battle gets its ability back, but one played later may not (REG 11.1:
  // an instant ability that was prevented stays lost, an ongoing one returns).
  const RANK = { resisted: 0, maybe: 1, stopped: 2 };
  const hitOn = (id: string, asking: readonly string[] = []): PreventHit | null => {
    let best: PreventHit | null = null;
    for (const { on, by, wasThere, result, word, actionId } of landings) {
      if (on !== id) continue;
      const over = by && !asking.includes(by.card.id) && !isOn(by, [...asking, id]);
      if (over && (wasThere || result === 'resisted')) continue;
      const now = over ? 'maybe' : result;
      if (!best || RANK[now] > RANK[best.result]) best = { result: now, word, actionId };
    }
    return best;
  };
  // A card that is itself stamped, or that something landed on, does nothing.
  const works = (c: TableCard, asking?: readonly string[]) => noteStampWord(noteOn(c)) === null && hitOn(c.id, asking)?.result !== 'stopped';
  const isEquipped = (c: TableCard) => [...inBattle.values()].some(({ card }) =>
    card.equippedTo === c.id && matchesDeckCard({ ...card, cardName: card.name }, [{ cardClass: 'Weapon' }]));
  const meets = (c: TableCard, needs?: Needs) => !needs
    || (needs === 'equipped' ? isEquipped(c)
      : ![...inBattle.values()].some(({ card }) => card.id !== c.id && card.ownerId === c.ownerId && isCharacter(card.type)));
  const isOn = (m: Mass, asking?: readonly string[]) => meets(m.card, m.effect.needs) && (!m.effect.whileThere || inBattle.has(m.card.id)) && works(m.card, asking);

  const resultOn = (card: TableCard, source: TableCard, sure: boolean, shield: RegExp): PreventHit['result'] => {
    const resists = resistsPrevent(card, source, shield, isEquipped(card));
    if (resists === 'yes') return 'resisted';
    const helped = [...inBattle.values()].some((c) => c.card.ownerId === card.ownerId && c.card.id !== card.id && protectsOthers(c.card.specialAbility, shield));
    return resists === 'maybe' || helped || !sure || hitOn(source.id)?.result === 'maybe' ? 'maybe' : 'stopped';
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
    for (const { card } of came) {
      landings = landings.filter((l) => l.on !== card.id);
      mass = mass.filter((m) => m.card.id !== card.id);
      for (const m of mass) m.struck.delete(card.id);
    }
    for (const { card, played } of came) {
      if (!played) continue;
      waiting = waiting.filter((w) => {
        if (!works(w.card) || !meets(w.card, w.prevent.needs)) return true;
        const qualified = qualifies(card, w.prevent, w.card);
        if (qualified === 'no') return true;
        const result = resultOn(card, w.card, qualified === 'yes' && w.prevent.sure, SHIELD.fromEarlier);
        landings.push({ on: card.id, result, word: 'PREVENTED', actionId, wasThere: false });
        return false;
      });
    }
    // Cards that came in together do not prevent each other.
    for (const { card, played } of came) {
      inBattle.set(card.id, { card, step, played });
      const attacking = card.ownerId === attackerOwnerId;
      const prevent = played ? preventNextOf(card.specialAbility) : null;
      if (prevent && !(prevent.ifBlocking && attacking)) waiting.push({ card, prevent });
      for (const effect of massEffectsOf(card.specialAbility, card.isMeek)) {
        if (!(effect.ifBlocking && attacking)) mass.push({ card, effect, step, struck: new Set([card.id]) });
      }
    }
    // Again after each hit: a card whose ability comes back can hit others.
    for (let again = true; again;) {
      again = false;
      for (const m of mass) {
        for (const { card, step: since, played } of inBattle.values()) {
          if (m.struck.has(card.id) || !isOn(m) || !works(card)) continue;
          const wasThere = since <= m.step;
          m.struck.add(card.id);
          if (m.effect.verb === 'prevent' && (wasThere || !played)) continue;
          const answer = massHits(card, m.effect, m.card);
          if (answer === 'no') continue;
          const result = resultOn(card, m.card, answer === 'yes', wasThere ? SHIELD.fromLater : SHIELD.fromEarlier);
          landings.push({ on: card.id, by: m, result, word: m.effect.verb === 'negate' ? 'NEGATED' : 'PREVENTED', actionId, wasThere });
          again = true;
        }
      }
    }
  });

  const doubtful = (c: TableCard) => hitOn(c.id)?.result === 'maybe';
  const hits = new Map<string, PreventHit>();
  for (const { on } of landings) {
    const hit = hitOn(on);
    if (hit) hits.set(on, hit);
  }
  return {
    waiting: waiting.filter((w) => works(w.card) && meets(w.card, w.prevent.needs))
      .map((w) => (doubtful(w.card) ? { ...w, prevent: { ...w.prevent, sure: false } } : w)),
    mass: mass.filter((m) => isOn(m))
      .map(({ card, effect }) => ({ card, effect: doubtful(card) ? { ...effect, sure: false } : effect })),
    hits,
  };
}

/** "Enhancements used by this card cannot be negated", "Good judges cannot be prevented". */
function protectsOthers(ability: string, shield: RegExp): boolean {
  return sentencesOf(ability).some((s) => {
    const found = MODIFIER.exec(s);
    return !!found && shield.test(found[1])
      && !/^((this )?(card|(special )?ability) )?$/i.test(s.slice(0, found.index).replace(/^[A-Z]{2,}: ?/, ''));
  });
}
