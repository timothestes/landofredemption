import { noteStampWord } from '@/app/shared/utils/negatedStamp';

/**
 * "Prevent the next good card played in battle", followed through a battle.
 *
 * Reads the move log and the cards' own text, and says which prevents are
 * still waiting and which cards one has landed on. The table enforces nothing:
 * where the text leaves a choice or a condition the table cannot see, the
 * answer is "maybe" and the players decide.
 *
 * REG 11.1: "next" is the first qualifying card played after the prevent
 * activates. A card that cannot be prevented or negated is still that card (it
 * is targeted, just not affected), so it uses the prevent up.
 */

export interface PreventNext {
  color: 'good' | 'evil' | null;
  /** Only an Enhancement; otherwise any card. */
  enhancement: boolean;
  /** Only a card the preventing card's opponent plays. */
  byOpponent: boolean;
  /** Works only for a blocker ("If blocking, prevent …"). */
  ifBlocking: boolean;
  /** False when the text has a choice or condition the table cannot check. */
  sure: boolean;
}

/** The card's sentences, without abbreviation dots or its STAR ability (used before the game). */
function sentencesOf(ability: string): string[] {
  return ability
    .replace(/\b([ON])\.T\./g, '$1T')
    .replace(/STAR:.*?(?= \/ |\b[A-Z]{2,}:|$)/g, '')
    .split('.')
    .map((s) => s.trim())
    .filter(Boolean);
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
    return {
      color: color ? (color.trim().toLowerCase() as 'good' | 'evil') : null,
      enhancement: kind.toLowerCase() === 'enhancement',
      byOpponent: /\bopponent\b/i.test(rest),
      ifBlocking: /^if blocking,$/i.test(lead),
      sure: (lead === '' || /^if blocking,$/i.test(lead)) && !labelled
        && !/\b(or|unless|except|used by|if|opposite alignment)\b/i.test(rest),
    };
  }
  return null;
}

type Answer = 'yes' | 'maybe' | 'no';

export interface TableCard {
  id: string;
  name: string;
  img: string;
  ownerId: string;
  zone: string;
  type: string;
  alignment: string;
  specialAbility: string;
  notes: string;
}

const MODIFIER = /\b(?:cannot|can't|may not) be ((?:(?:negated|interrupted|prevented|redirected|discarded)(?:, (?:or )?| or |(?= )|$))+)(.*)$/i;

/** Does `card` shrug off a prevent coming from `source`? */
export function resistsPrevent(card: TableCard, source: Pick<TableCard, 'ownerId' | 'type' | 'alignment'>): Answer {
  const text = card.specialAbility.replace(/\s*\/?\s*BOTTOM: Meek\.?\s*$/, '');
  const split = (text.match(/\b[A-Z]{2,}:/g) ?? []).filter((label) => label !== 'STAR:').length > 1;
  const sentences = sentencesOf(text);
  let answer: Answer = 'no';
  sentences.forEach((sentence, i) => {
    const found = MODIFIER.exec(sentence);
    if (!found || !/negated|prevented/i.test(found[1])) return;
    // About the Enhancements this card uses, not about this card.
    if (/^((good|evil|your|OT|NT) )*enhancements/i.test(sentence)) return;
    const plain = /^((this )?(card|(special )?ability) )?$/i.test(sentence.slice(0, found.index).replace(/^[A-Z]{2,}: ?/, ''));
    const applies = !plain ? 'maybe' : appliesTo(found[2].trim(), card, source);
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

/** Null for a card that is, or could have been played as, either. */
function colorOf(card: Pick<TableCard, 'type' | 'alignment'>): 'good' | 'evil' | null {
  const said = card.alignment.trim().toLowerCase();
  if (said === 'good' || said === 'evil') return said;
  const good = /\b(ge|hero|good enhancement)\b/i.test(card.type);
  const evil = /\b(ee|evil character|evil enhancement)\b/i.test(card.type);
  return good === evil ? null : good ? 'good' : 'evil';
}

/**
 * A Dominant is not played in battle, and nothing on it can be prevented (REG
 * 11.1: "All abilities on Dominants cannot be negated"). One put down in the
 * battle area gets no stamp and does not use a prevent up.
 */
const isDominant = (type: string) => type.trim().toLowerCase() === 'dominant';
const isCharacter = (type: string) => /\b(hero|evil character)\b/i.test(type);
const isEnhancement = (type: string) => /\b(ge|ee|covenant|curse)\b|enhancement/i.test(type);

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
  /** 'prevented', 'maybe' (the players decide), or 'resisted' (it cannot be prevented). */
  result: 'prevented' | 'maybe' | 'resisted';
  /** The play the prevent landed on: a card played twice is hit twice. */
  actionId: string;
}

export interface BattlePrevents {
  waiting: { card: TableCard; prevent: PreventNext }[];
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
  type Step = { action: LoggedAction; plays: Move[]; note?: { id: string; text: string } };
  const steps: Step[] = [];
  const firstNote = new Map<string, string>();
  for (const action of log) {
    const step: Step = { action, plays: [] };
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
      const at = steps.findLastIndex((s) => s.plays.some((p) => p.card.id === move.card.id));
      if (at === -1) continue;
      const play = steps[at].plays.find((p) => p.card.id === move.card.id)!;
      const soon = action.timestamp.microsSinceUnixEpoch - steps[at].action.timestamp.microsSinceUnixEpoch <= TAKE_BACK_MICROS;
      if (soon && play.from === move.to) steps[at].plays = steps[at].plays.filter((p) => p !== play);
    }
    steps.push(step);
  }

  const hits = new Map<string, PreventHit>();
  const notes = new Map<string, string>();
  const noteOn = (c: TableCard) => notes.get(c.id) ?? firstNote.get(c.id) ?? c.notes;
  let waiting: { card: TableCard; prevent: PreventNext }[] = [];
  // A card that is itself stamped, or that a prevent landed on, prevents nothing.
  const works = (c: TableCard) => noteStampWord(noteOn(c)) === null && hits.get(c.id)?.result !== 'prevented';
  const inBattle = new Map<string, TableCard>();

  for (const { action, plays, note } of steps) {
    if (note) {
      notes.set(note.id, note.text);
      // The players have ruled on this card.
      hits.delete(note.id);
    }
    // An Enhancement that comes in from a Territory was already in play.
    const played = plays.filter((p) => !isDominant(p.card.type)
      && (isCharacter(p.card.type) || !['territory', 'land-of-bondage'].includes(p.from))).map((p) => p.card);
    for (const card of played) {
      let result: PreventHit['result'] | null = null;
      waiting = waiting.filter((w) => {
        if (!works(w.card)) return true;
        const qualified = qualifies(card, w.prevent, w.card);
        if (qualified === 'no') return true;
        const resists = resistsPrevent(card, w.card);
        const helped = resists === 'no' && [...inBattle.values()].some((c) => c.ownerId === card.ownerId && protectsOthers(c.specialAbility));
        const one: PreventHit['result'] =
          resists === 'yes' ? 'resisted'
          : resists === 'maybe' || helped || qualified === 'maybe' || !w.prevent.sure ? 'maybe'
          : 'prevented';
        // Two prevents can wait for the same card; the firmest one counts.
        const rank = { resisted: 0, maybe: 1, prevented: 2 };
        if (result === null || rank[one] > rank[result]) result = one;
        return false;
      });
      if (result) hits.set(card.id, { result, actionId: String(action.id) });
      else hits.delete(card.id);
    }
    // Cards that came in together do not prevent each other.
    for (const card of played) {
      inBattle.set(card.id, card);
      const prevent = preventNextOf(card.specialAbility);
      if (!prevent || (prevent.ifBlocking && card.ownerId === attackerOwnerId)) continue;
      waiting.push({ card, prevent: hits.get(card.id)?.result === 'maybe' ? { ...prevent, sure: false } : prevent });
    }
  }
  return { waiting: waiting.filter((w) => works(w.card)), hits };
}

/** "Enhancements used by this card cannot be negated", "Good judges cannot be prevented". */
function protectsOthers(ability: string): boolean {
  return sentencesOf(ability).some((s) => {
    const found = MODIFIER.exec(s);
    return !!found && /negated|prevented/i.test(found[1])
      && !/^((this )?(card|(special )?ability) )?$/i.test(s.slice(0, found.index).replace(/^[A-Z]{2,}: ?/, ''));
  });
}
