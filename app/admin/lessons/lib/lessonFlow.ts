// A lesson script as /admin/lessons shows it: every step in play order, what
// BaboonyTim says on it, what the learner has to do, what the opponent does,
// and each route of a branch indented under it. Plain, serialisable data, so
// the page can build it on the server and the editor needs none of the
// scripts. Only the lines can be edited; the rest is read off the script to
// show where each line falls.

import { lessonLineCounts } from '@/app/learn/lessons/lineEdits';
import type {
  AllowedMenuItem,
  Bubble,
  CardPart,
  CardRef,
  Expectation,
  Lesson,
  LessonControl,
  LessonTarget,
  LessonZone,
  Mood,
  OpponentAction,
  Phase,
  Seat,
  Step,
} from '@/app/learn/lessons/types';

/** One line, where it is said. */
export interface FlowLine {
  /** The line as the script has it: what an edit is saved under. */
  text: string;
  /** What kind of line it is, in a few words. */
  label: string;
  mood?: Mood;
  /** The card shown beside the table while the line is up. */
  shows?: string;
  /** What BaboonyTim points at. */
  pointsAt?: string;
  /** The small line the bubble shows under the words (Bubble.hint). */
  hint?: Bubble['hint'];
  /** Shown as text on the end screen, not in BaboonyTim's bubble. */
  endScreen?: boolean;
  /** Something worth knowing before rewording it, shown while it is edited. */
  note?: string;
}

/** stuckHint.ts says a do step's first "not that one" line as its hint, opener stripped. */
const HINT_NOTE =
  'BaboonyTim also says this as a hint when the learner sits still on this step for a while, without an opening "Not quite.", "Not that one." or "Not that."';

export type FlowRow =
  | {
      kind: 'step';
      stepId: string;
      /** The script's own kind of step. */
      stepKind: Step['kind'];
      depth: number;
      title: string;
      /** The phase the step is in, when it changed from the step before. */
      phase?: string;
      /** What happens, other than the lines. */
      facts: string[];
      lines: FlowLine[];
    }
  /**
   * Before the steps of a route: what had to be on the table when its branch
   * chose it. Repeated (`continued`) wherever the route's steps carry on
   * after another route's, so no step is left without its "If…".
   */
  | { kind: 'route'; depth: number; branch: string; route: string; when: string; continued: boolean }
  /**
   * A player's turn starts: before the first step, and after a step that
   * hands the turn over. `number` counts the lesson's turns, both players'.
   */
  | { kind: 'turn'; depth: number; to: 'learner' | 'opponent'; number: number };

export interface LessonFlow {
  lessonId: string;
  rows: FlowRow[];
  /** Lines that belong to no step: the stopped line, the phase bar refusals. */
  lessonWide: FlowLine[];
  /** How many places say each line. */
  uses: Record<string, number>;
}

const PHASES: Record<Phase, string> = {
  draw: 'Draw',
  upkeep: 'Upkeep',
  preparation: 'Preparation',
  battle: 'Battle',
  discard: 'Discard',
};

const ZONES: Record<LessonZone, string> = {
  deck: 'deck',
  hand: 'hand',
  territory: 'territory',
  battle: 'side of the battle',
  discard: 'discard pile',
  reserve: 'Reserve',
  'land-of-bondage': 'Land of Bondage',
  'land-of-redemption': 'Land of Redemption',
};

const CONTROLS: Record<LessonControl, string> = {
  'end-turn': 'End Turn',
  'phase-bar': 'the phase bar',
  'win-battle': 'Win Battle',
  'battle-lost': 'Battle Lost',
  'end-battle': 'End Battle',
  'soul-chooser': 'the soul chooser',
  draw: 'Draw',
  priority: 'Priority',
  'pass-initiative': 'Your init',
  'grant-priority': 'Grant',
  'priority-request': 'the priority request',
  'toolbar-expand': "the toolbar's open button",
};

/** What a close-up of a card lights, said of "your Tola". */
const CARD_PARTS: Record<CardPart, string> = {
  whole: 'all',
  icon: 'the icon',
  numbers: 'the numbers',
  brigade: 'the corner box',
  ability: 'the special ability',
  verse: 'the Bible verse',
};

const MENU_ITEMS: Record<AllowedMenuItem['item'], string> = {
  'bottom-of-deck': 'Bottom of Deck',
  negated: 'Negated',
  ability: 'its ability',
  rescue: 'Rescue',
  flip: 'Turn Face-Up / Face-Down',
};

const list = (items: string[], joiner = 'and') =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} ${joiner} ${items[items.length - 1]}`;

/** Builds the flow of one lesson. */
export function lessonFlow(lesson: Lesson): LessonFlow {
  const learner = lesson.learnerSeat;
  const whose = (seat: Seat) => (seat === learner ? 'your' : 'their');
  // "their The Twelve-Fingered Giant" reads badly: a name with its own "The" goes without.
  const card = (ref: CardRef) => (/^The /.test(ref.name) ? ref.name : `${whose(ref.seat)} ${ref.name}`);
  const zone = (z: LessonZone, seat: Seat) => `${whose(seat)} ${ZONES[z]}`;

  const target = (t: LessonTarget): string => {
    switch (t.kind) {
      case 'card':
        return card(t.card);
      case 'cards':
        return list(t.cards.map(card));
      case 'zone':
        return zone(t.zone, t.seat);
      case 'control':
        return CONTROLS[t.control];
      case 'battleTotals':
        return 'the battle totals';
      case 'battleBanner':
        return 'the initiative banner';
      case 'windowCard':
        return `${card(t.card)}, in the window`;
      case 'cardPart':
        return `${CARD_PARTS[t.part]} of ${card(t.card)}, close up`;
    }
  };

  const expectation = (e: Expectation): string => {
    switch (e.type) {
      case 'cardInZone':
        return `${card(e.card)} is in ${zone(e.zone, e.seat)}`;
      case 'cardInBattle':
        return `${card(e.card)} is in battle`;
      case 'phase':
        return `the ${PHASES[e.phase]} phase`;
      case 'turn':
        return e.seat === learner ? "it's your turn" : "it's their turn";
      case 'battle':
        return e.state === 'none' ? 'no battle is open' : e.state === 'active' ? 'a battle is open' : 'a soul has to be chosen';
      case 'souls':
        return `${e.seat === learner ? 'you have' : 'they have'} ${e.count} rescued`;
      case 'note':
        return `${card(e.card)} is marked "${e.text}"`;
      case 'faceDown':
        return `${card(e.card)} is face ${e.down ? 'down' : 'up'}`;
      case 'anyOf':
        // Nothing to wait for: only Next carries the step on.
        return e.of.length === 0 ? 'Next' : list(e.of.map(expectation), 'or');
      case 'allOf': {
        const cards = inBattleCards(e.of);
        return cards ? `${list(cards)} are in battle` : list(e.of.map(expectation));
      }
      case 'not':
        return negated(e.of);
      case 'battleWinning':
        return e.seat === learner ? "you're winning the battle" : "they're winning the battle";
      case 'request': {
        const who = e.from === learner ? 'you' : 'they';
        const what = e.zone === 'action-priority' ? 'priority' : 'a look through the deck';
        return e.state === 'none' ? `no ask for ${what} from ${who}` : `${who} asked for ${what} (${e.state})`;
      }
      case 'initiativePassed':
        return e.by === learner ? 'you passed the initiative' : 'they passed the initiative';
      case 'tookBack':
        return `the learner has already tried a route of ${e.branch} and been taken back`;
    }
  };

  /** Two or more "is in battle" together, as their cards: "your Joab and your Asahel are in battle". */
  const inBattleCards = (of: Expectation[]): string[] | null =>
    of.length > 1 && of.every((x) => x.type === 'cardInBattle')
      ? of.map((x) => card((x as Extract<Expectation, { type: 'cardInBattle' }>).card))
      : null;

  /** The expectation's opposite, said as a plain sentence. */
  const negated = (e: Expectation): string => {
    switch (e.type) {
      case 'cardInZone':
        return `${card(e.card)} isn't in ${zone(e.zone, e.seat)}`;
      case 'cardInBattle':
        return `${card(e.card)} isn't in battle`;
      case 'phase':
        return `it isn't the ${PHASES[e.phase]} phase`;
      case 'turn':
        return e.seat === learner ? "it isn't your turn" : "it isn't their turn";
      case 'battle':
        return e.state === 'none' ? 'a battle is open' : e.state === 'active' ? 'no battle is open' : 'no soul has to be chosen';
      case 'souls':
        return `${e.seat === learner ? "you don't" : "they don't"} have ${e.count} rescued`;
      case 'note':
        return `${card(e.card)} isn't marked "${e.text}"`;
      case 'faceDown':
        return `${card(e.card)} isn't face ${e.down ? 'down' : 'up'}`;
      case 'anyOf':
        return e.of.length === 1 ? negated(e.of[0]) : `none of these: ${list(e.of.map(expectation), 'or')}`;
      case 'allOf': {
        const cards = inBattleCards(e.of);
        if (cards) return `${list(cards)} aren't ${cards.length === 2 ? 'both' : 'all'} in battle`;
        return e.of.length === 1 ? negated(e.of[0]) : `not all of these: ${list(e.of.map(expectation))}`;
      }
      case 'not':
        return expectation(e.of);
      case 'battleWinning':
        return e.seat === learner ? "you aren't winning the battle" : "they aren't winning the battle";
      case 'initiativePassed':
        return e.by === learner ? "you haven't passed the initiative" : "they haven't passed the initiative";
      case 'tookBack':
        return `the learner hasn't yet tried a route of ${e.branch} and been taken back`;
      case 'request': {
        const who = e.from === learner ? 'you' : 'they';
        const what = e.zone === 'action-priority' ? 'priority' : 'a look through the deck';
        return e.state === 'none' ? `${who} asked for ${what}` : `${who} haven't asked for ${what} (${e.state})`;
      }
    }
  };

  const action = (a: OpponentAction): string | null => {
    switch (a.type) {
      case 'playToTerritory':
        return `plays ${card(a.card)} to ${zone('territory', a.card.seat)}`;
      case 'attack':
        return `attacks with ${card(a.hero)}`;
      case 'block':
        return `blocks with ${card(a.character)}`;
      case 'playEnhancement':
        return `plays ${card(a.card)} on ${card(a.on)}`;
      case 'discard':
        return `discards ${card(a.card)}`;
      case 'arrange':
        return null; // Tidying the table: nothing a reader needs.
      case 'moveCard':
        return `moves ${card(a.card)} to ${zone(a.to.zone, a.to.seat)}`;
      case 'setNote':
        return a.text ? `marks ${card(a.card)} "${a.text}"` : `clears the note on ${card(a.card)}`;
      case 'flip':
        return `turns ${card(a.card)} face ${a.faceDown ? 'down' : 'up'}`;
      case 'equip':
        return `equips ${card(a.weapon)} to ${card(a.on)}`;
      case 'fromDeck':
        return `${a.to === 'hand' ? 'draws' : 'discards from the deck'} ${list(a.cards.map(card))}`;
      case 'underdeck':
        return `puts ${card(a.card)} on the bottom of its deck`;
      case 'soulFromDeck':
        return `${card(a.card)} comes out of the deck to the Land of Bondage`;
      case 'soulTokens':
        return `makes ${a.count} Lost Soul tokens in ${zone('land-of-bondage', a.seat)}`;
      case 'requestPriority':
        return 'asks you for priority';
      case 'grantPriority':
        return 'grants you priority';
      case 'closePriority':
        return 'closes its ask for priority';
      case 'takePassedInitiative':
        return 'takes the initiative you passed';
      case 'claimBattle':
        return 'wins the battle: you give up a soul';
      case 'concedeBattle':
        return a.as === 'attacker' ? 'loses the attack and goes home' : 'loses the block: a soul is owed';
      case 'chooseSoul':
        // surrender_soul: the soul goes to the attacker's Land of Redemption.
        return a.soul.seat === learner
          ? `takes ${card(a.soul)} to their Land of Redemption`
          : `gives up ${card(a.soul)}, which goes to your Land of Redemption`;
      case 'setPhase':
        return `moves to ${PHASES[a.phase]}`;
      case 'endTurn':
        return 'ends the turn';
    }
  };

  const said = (b: Bubble, label: string): FlowLine => {
    // The preview shows `preview`, or else the card the line points at.
    const shown = b.preview ?? (b.pointAt?.kind === 'card' || b.pointAt?.kind === 'cardPart' ? b.pointAt.card : undefined);
    return {
      text: b.text,
      label,
      mood: b.mood,
      ...(shown ? { shows: card(shown) } : {}),
      ...(b.pointAt ? { pointsAt: target(b.pointAt) } : {}),
      ...(b.hint ? { hint: b.hint } : {}),
    };
  };

  /** The runner says a step's wrong-move lines in turn, then from the first again (lessonRunner's refusal). */
  const wrongMove = (i: number, n: number) => {
    const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
    const which = n > 1 ? `, ${ORDINAL[i] ?? `${i + 1}th`} time` : '';
    const then = n > 1 && i === n - 1 ? ', then from the 1st again' : '';
    return `Wrong move${which}${then}${i === 0 ? ' (also his hint if they sit still)' : ''}`;
  };

  const lines = (s: Step): FlowLine[] => {
    switch (s.kind) {
      case 'say':
        return s.bubbles.map((b, i) => said(b, s.bubbles.length > 1 ? `Says (${i + 1} of ${s.bubbles.length})` : 'Says'));
      case 'do': {
        // A refusal is said in the step's own bubble, with its hint (lessonRunner's doBubble).
        const refusalHint = s.bubble.hint ? { hint: s.bubble.hint } : {};
        return [
          said(s.bubble, 'Asks'),
          ...s.notThatOne.map((text, i) => ({
            text,
            label: wrongMove(i, s.notThatOne.length),
            ...refusalHint,
            ...(i === 0 ? { note: HINT_NOTE } : {}),
          })),
          ...(s.notThisCard ?? []).map((n) => ({ text: n.line, label: `If they try ${card(n.card)}`, ...refusalHint })),
          ...(s.phaseRefusal ? [{ text: s.phaseRefusal, label: 'If they move the phase bar wrongly', ...refusalHint }] : []),
        ];
      }
      case 'opponent':
        return s.bubble ? [said(s.bubble, 'Says')] : [];
      case 'complete':
        return [
          said(s.bubble, 'Says'),
          ...s.learned.map((text, i) => ({ text, label: `What they learned (${i + 1})`, endScreen: true })),
          ...(s.note ? [{ text: s.note, label: 'How a real game differs', endScreen: true }] : []),
        ];
      case 'branch':
      case 'rewind':
        return [];
    }
  };

  const facts = (s: Step): string[] => {
    const out: string[] = [];
    switch (s.kind) {
      case 'do': {
        const waits = list(s.expect.map(expectation));
        out.push(`Waits for: ${waits}`);
        const allowed = [
          ...(s.allow.moves ?? []).map((m) => `${card(m.card)} from ${zone(m.from.zone, m.from.seat)} to ${zone(m.to.zone, m.to.seat)}`),
          ...(s.allow.controls ?? []).map((c) => CONTROLS[c]),
          ...(s.allow.menu ?? []).map((m) => `${MENU_ITEMS[m.item]} on ${card(m.card)}`),
        ];
        if (allowed.length > 0) out.push(`Allowed: ${allowed.join('; ')}`);
        if (s.optional && waits !== 'Next') out.push('Optional: Next carries on without it');
        if (s.draws) out.push(`Draws ${s.draws}`);
        break;
      }
      case 'opponent': {
        const did = s.actions.map(action).filter((a): a is string => a !== null);
        if (did.length > 0) out.push(`${s.abilityEffect ? 'A card does this' : 'Opponent'}: ${did.join('; ')}`);
        if (s.waitForNext === 'before') out.push('Waits for Next before it acts');
        if (s.waitForNext === 'after') out.push('Waits for Next after it acts');
        break;
      }
      case 'branch':
        // Its routes' steps can start well after it, so it says what it picks between.
        out.push('Picks the first route that holds, here and now:');
        for (const r of s.routes) out.push(`→ ${r.id}: if ${expectation(r.when)}`);
        out.push('→ if none holds, carries straight on');
        break;
      case 'rewind':
        out.push(`Puts the table back to step ${s.to}, and the learner chooses again`);
        break;
      default:
        break;
    }
    if (s.banner) out.push(`Banner: ${s.banner}`);
    return out;
  };

  const TITLES: Record<Step['kind'], string> = {
    say: 'BaboonyTim says',
    do: 'The learner',
    opponent: 'The opponent',
    complete: 'End screen',
    branch: 'Choice',
    rewind: 'Take it back',
  };

  // A step's routes, outermost first: a route's steps sit one in from the
  // branch that picks them, and a branch inside a route one further.
  type RouteRef = { branch: string; route: string };
  const branches = new Map(lesson.steps.filter((s) => s.kind === 'branch').map((s) => [s.id, s]));
  const chainOf = (s: Step, seen = new Set<string>()): RouteRef[] => {
    if (!s.route) return [];
    const own = { branch: s.route.branch, route: s.route.id };
    const branch = branches.get(s.route.branch);
    if (!branch || seen.has(branch.id)) return [own];
    return [...chainOf(branch, new Set([...seen, branch.id])), own];
  };
  const keyOf = (r: RouteRef) => `${r.branch}/${r.route}`;

  // The turns, both players' together, counted along the way a learner can
  // go: turn 3 is the third of the lesson, as step names like "t3-pick" count
  // them. The routes of a branch are alternatives: each starts from the turn
  // they part on, and the line after them goes on from the furthest any got.
  // A branch's routes can start again turns later (lesson 7's t3-pick routes
  // carry on in turn 5): coming to them from outside starts a fresh run.
  type TurnAt = { number: number; to: 'learner' | 'opponent' };
  let turn: TurnAt = { number: 0, to: lesson.firstSeat === learner ? 'learner' : 'opponent' };
  const later = (a: TurnAt, b: TurnAt) => (b.number > a.number ? b : a);
  const routeTurns = new Map<string, TurnAt>();
  const partTurns = new Map<string, TurnAt>();
  const endTurns = new Map<string, TurnAt>();

  const rows: FlowRow[] = [];
  // The divider comes again wherever the turn under a step isn't the one last
  // shown (a route that starts from an earlier turn than its sibling ended on).
  let shown: TurnAt | null = null;
  const showTurn = (depth: number) => {
    if (shown && shown.number === turn.number && shown.to === turn.to) return;
    rows.push({ kind: 'turn', depth, to: turn.to, number: turn.number });
    shown = turn;
  };
  const startTurn = (to: 'learner' | 'opponent', depth: number) => {
    turn = { number: turn.number + 1, to };
    showTurn(depth);
  };
  startTurn(turn.to, 0);

  const routesShown = new Set<string>();
  let lastChain: RouteRef[] = [];
  let lastPhase: Phase | undefined;
  for (const s of lesson.steps) {
    const chain = chainOf(s);
    let same = 0;
    while (same < chain.length && same < lastChain.length && keyOf(chain[same]) === keyOf(lastChain[same])) same++;

    // Out of the last step's routes, deepest first.
    for (let k = lastChain.length - 1; k >= same; k--) {
      const left = lastChain[k];
      routeTurns.set(keyOf(left), turn);
      const end = later(endTurns.get(left.branch) ?? turn, turn);
      endTurns.set(left.branch, end);
      turn = end;
    }
    // Into this step's routes. Every time a route's steps start again after
    // another route's, its heading comes again: no step is left without its "If…".
    for (let k = same; k < chain.length; k++) {
      const into = chain[k];
      const key = keyOf(into);
      const sibling = k === same && lastChain[k]?.branch === into.branch;
      if (sibling) {
        turn = routeTurns.get(key) ?? partTurns.get(into.branch) ?? turn;
      } else {
        partTurns.set(into.branch, turn);
        endTurns.delete(into.branch);
        for (const r of [...routeTurns.keys()]) if (r.startsWith(`${into.branch}/`)) routeTurns.delete(r);
      }
      // A route back on an earlier turn says so above its heading.
      showTurn(k);
      const when = branches.get(into.branch)?.routes.find((r) => r.id === into.route)?.when;
      rows.push({ kind: 'route', depth: k, branch: into.branch, route: into.route, when: when ? expectation(when) : '', continued: routesShown.has(key) });
      routesShown.add(key);
    }
    lastChain = chain;

    const depth = chain.length;
    showTurn(depth);
    const phase = s.phase && s.phase !== lastPhase ? PHASES[s.phase] : undefined;
    if (s.phase) lastPhase = s.phase;
    rows.push({ kind: 'step', stepId: s.id, stepKind: s.kind, depth, title: TITLES[s.kind], ...(phase ? { phase } : {}), facts: facts(s), lines: lines(s) });

    const handsTurnTo =
      s.kind === 'do' ? s.expect.find((e): e is Extract<Expectation, { type: 'turn' }> => e.type === 'turn')?.seat
      : s.kind === 'opponent' && s.actions.some((a) => a.type === 'endTurn') ? learner
      : undefined;
    if (handsTurnTo !== undefined) startTurn(handsTurnTo === learner ? 'learner' : 'opponent', depth);
  }

  const lessonWide: FlowLine[] = [said(lesson.stopped, 'If a scripted move fails and the lesson has to stop')];
  if (lesson.phaseRefusals) {
    lessonWide.push(
      { text: lesson.phaseRefusals.back, label: 'If they move the phase bar back' },
      { text: lesson.phaseRefusals.skip, label: 'If they skip a phase ({next} is the phase that comes next)' },
      { text: lesson.phaseRefusals.notNow, label: "If they move the phase bar when they can't" },
    );
  }

  return {
    lessonId: lesson.id,
    rows,
    lessonWide,
    uses: Object.fromEntries(lessonLineCounts(lesson)),
  };
}
