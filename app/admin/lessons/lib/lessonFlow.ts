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
  /** The first step of a route: what has to be on the table for it. */
  | { kind: 'route'; depth: number; branch: string; route: string; when: string }
  /** The turn goes to the other player after the step above. */
  | { kind: 'turn'; depth: number; to: 'learner' | 'opponent' };

export interface LessonFlow {
  lessonId: string;
  /** Who plays first. */
  firstTurn: 'learner' | 'opponent';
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
  const card = (ref: CardRef) => `${whose(ref.seat)} ${ref.name}`;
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
        return e.state === 'none' ? 'no battle is open' : e.state === 'active' ? 'a battle is open' : 'a soul is to be chosen';
      case 'souls':
        return `${e.seat === learner ? 'you have' : 'they have'} ${e.count} rescued`;
      case 'note':
        return `${card(e.card)} is marked "${e.text}"`;
      case 'faceDown':
        return `${card(e.card)} is face ${e.down ? 'down' : 'up'}`;
      case 'anyOf':
        return list(e.of.map(expectation), 'or');
      case 'allOf':
        return list(e.of.map(expectation));
      case 'not':
        return `not: ${expectation(e.of)}`;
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
        return `the learner already went back on "${e.branch}"`;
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
        return `takes ${card(a.soul)}`;
      case 'setPhase':
        return `moves to ${PHASES[a.phase]}`;
      case 'endTurn':
        return 'ends the turn';
    }
  };

  const said = (b: Bubble, label: string): FlowLine => {
    // The preview shows `preview`, or else the card the line points at.
    const shown = b.preview ?? (b.pointAt?.kind === 'card' ? b.pointAt.card : undefined);
    return {
      text: b.text,
      label,
      mood: b.mood,
      ...(shown ? { shows: card(shown) } : {}),
      ...(b.pointAt ? { pointsAt: target(b.pointAt) } : {}),
    };
  };

  const lines = (s: Step): FlowLine[] => {
    switch (s.kind) {
      case 'say':
        return s.bubbles.map((b, i) => said(b, s.bubbles.length > 1 ? `Says (${i + 1} of ${s.bubbles.length})` : 'Says'));
      case 'do':
        return [
          said(s.bubble, 'Asks'),
          ...s.notThatOne.map((text, i) => ({
            text,
            label: `If they try something else${s.notThatOne.length > 1 ? ` (${i + 1})` : ''}${i === 0 ? ', and the hint if they sit still' : ''}`,
            ...(i === 0 ? { note: HINT_NOTE } : {}),
          })),
          ...(s.notThisCard ?? []).map((n) => ({ text: n.line, label: `If they try ${card(n.card)}` })),
          ...(s.phaseRefusal ? [{ text: s.phaseRefusal, label: 'If they move the phase bar wrongly' }] : []),
        ];
      case 'opponent':
        return s.bubble ? [said(s.bubble, 'Says')] : [];
      case 'complete':
        return [
          said(s.bubble, 'Says'),
          ...s.learned.map((text, i) => ({ text, label: `What they learned (${i + 1})` })),
          ...(s.note ? [{ text: s.note, label: 'Note' }] : []),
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
        out.push(`Waits for: ${list(s.expect.map(expectation))}`);
        const allowed = [
          ...(s.allow.moves ?? []).map((m) => `${card(m.card)} from ${zone(m.from.zone, m.from.seat)} to ${zone(m.to.zone, m.to.seat)}`),
          ...(s.allow.controls ?? []).map((c) => CONTROLS[c]),
          ...(s.allow.menu ?? []).map((m) => `${MENU_ITEMS[m.item]} on ${card(m.card)}`),
        ];
        if (allowed.length > 0) out.push(`Allowed: ${allowed.join('; ')}`);
        if (s.optional) out.push('Optional: Next carries on without it');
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
        out.push('Takes the first route below that holds; if none does, carries straight on');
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

  // Depth: a route's steps sit one in from the branch that picks them.
  const branches = new Map(lesson.steps.filter((s) => s.kind === 'branch').map((s) => [s.id, s]));
  const depthOf = (s: Step, seen = new Set<string>()): number => {
    if (!s.route) return 0;
    const branch = branches.get(s.route.branch);
    if (!branch || seen.has(branch.id)) return 1;
    return depthOf(branch, new Set([...seen, branch.id])) + 1;
  };

  const rows: FlowRow[] = [];
  const routesShown = new Set<string>();
  let lastPhase: Phase | undefined;
  for (const s of lesson.steps) {
    const depth = depthOf(s);
    if (s.route) {
      const key = `${s.route.branch}/${s.route.id}`;
      if (!routesShown.has(key)) {
        routesShown.add(key);
        const when = branches.get(s.route.branch)?.routes.find((r) => r.id === s.route!.id)?.when;
        rows.push({ kind: 'route', depth: depth - 1, branch: s.route.branch, route: s.route.id, when: when ? expectation(when) : '' });
      }
    }
    const phase = s.phase && s.phase !== lastPhase ? PHASES[s.phase] : undefined;
    if (s.phase) lastPhase = s.phase;
    rows.push({ kind: 'step', stepId: s.id, stepKind: s.kind, depth, title: TITLES[s.kind], ...(phase ? { phase } : {}), facts: facts(s), lines: lines(s) });

    const handsTurnTo =
      s.kind === 'do' ? s.expect.find((e): e is Extract<Expectation, { type: 'turn' }> => e.type === 'turn')?.seat
      : s.kind === 'opponent' && s.actions.some((a) => a.type === 'endTurn') ? learner
      : undefined;
    if (handsTurnTo !== undefined) rows.push({ kind: 'turn', depth, to: handsTurnTo === learner ? 'learner' : 'opponent' });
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
    firstTurn: lesson.firstSeat === learner ? 'learner' : 'opponent',
    rows,
    lessonWide,
    uses: Object.fromEntries(lessonLineCounts(lesson)),
  };
}
