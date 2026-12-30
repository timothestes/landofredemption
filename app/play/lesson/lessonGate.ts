// The lesson gate: what the learner may do on the play table right now.
//
// A "Learn to play" lesson runs on the real table, and one stray action breaks
// the script (a draw changes the written card order). So when a gate is
// present the table is default-deny: nothing can be picked up, dropped,
// opened or pressed unless the gate names it. Reading a card and "Leave
// lesson" are never gated.
//
// Pure: no React, no SpacetimeDB. MultiplayerCanvas and the play page both
// read a gate through the helpers here, and every reducer the table can call
// is judged by judgeGatedCall as a last line of defence.
//
// Spec: docs/superpowers/specs/2026-11-25-learn-to-play-lesson-design.md §4.

export type LessonSeat = 0 | 1;

/** A place a card may be put: a zone on one seat's side of the table. Zones
 *  are the table's own names ('hand', 'territory', 'battle', 'discard',
 *  'deck', 'reserve', 'banish', 'land-of-bondage', 'land-of-redemption').
 *  The Field of Battle is one shared band, so `seat` is ignored for 'battle'. */
export interface LessonDestination {
  zone: string;
  seat: LessonSeat;
}

/** One card the learner may pick up, and where it may be put down. `cardId`
 *  is the card instance id as a string (String(row.id)). The card may belong
 *  to either seat. */
export interface LessonMove {
  cardId: string;
  to: readonly LessonDestination[];
}

/** Controls a gate can switch on. Each is also the control's
 *  `data-lesson-target` value in the DOM. */
export type LessonControl =
  | 'end-turn'      // End Turn (turn bar and toolbar), and Enter on the last phase
  | 'phase-bar'     // phase chips, the previous/next arrows, Enter for next phase
  | 'win-battle'    // "Win Battle" (the learner is the attacker)
  | 'battle-lost'   // "Battle Lost" (the learner is the defender)
  | 'end-battle'    // "End Battle", and "Decline" in the soul chooser
  | 'soul-chooser'  // picking a soul in the chooser
  | 'draw'          // Draw button and the D hotkey
  | 'shuffle'       // the S hotkey
  | 'roll'          // Roll button and the R hotkey
  | 'priority'      // the toolbar's Priority button (asks for Action Priority)
  | 'pass-initiative' // the toolbar's "Your init" (passes the initiative to the far seat)
  | 'grant-priority'; // Grant, on the centre prompt where the far seat asks

/** What the learner tried that the gate refused. */
export interface LessonDenied {
  kind:
    | 'card'      // picked up, tapped or clicked a card that is not in `moves`
    | 'drop'      // put an allowed card somewhere it may not go
    | 'zone'      // clicked a pile
    | 'menu'      // opened a card, deck or zone menu
    | 'control'   // pressed a control that is not live
    | 'hotkey'    // pressed a game hotkey that is not live
    | 'action';   // any other table action
  cardId?: string;
  zone?: string;
  seat?: LessonSeat;
  /** The control a 'control' or 'hotkey' refusal maps to. */
  control?: string;
  /** A short machine-readable note: the hotkey, the menu, the reducer name. */
  detail?: string;
}

export interface LessonGate {
  moves: readonly LessonMove[];
  /** LessonControl values. Typed as strings so a lesson's own data can be
   *  passed straight through; an unknown name simply enables nothing. */
  controls: readonly string[];
  /** Cards whose menu (right-click, or press and hold on touch) may be
   *  opened, and the items that work in it ('bottom-of-deck', 'top-of-deck', 'negated', 'paralyzed',
   *  'ability', 'rescue', 'flip'); every other item is shown dimmed and does nothing. A menu on
   *  any other card is closed again. An item's effect still has to pass the
   *  gate: a 'bottom-of-deck' item comes with a move to the deck in `moves`, a
   *  'negated' or 'paralyzed' one with its note in `notes`, and an 'ability' one with the
   *  moves the ability makes. A 'rescue' one needs no move: the step's own
   *  move to the Land of Redemption is what tells the stray-card repair the
   *  soul belongs there. A 'flip' one needs nothing else: its `flipCard` call
   *  passes for that card alone. Absent: no menus. */
  menus?: readonly { cardId: string; items: readonly string[] }[];
  /** Notes the learner may write on a card (compared trimmed, ignoring
   *  case). Absent: none. */
  notes?: readonly { cardId: string; text: string }[];
  /** With the 'soul-chooser' control: the souls (card ids) that may be
   *  given up. A pick of any other is refused as a 'card' with that card's
   *  id. Absent: any soul. */
  souls?: readonly string[];
  /** A card's ability searches the far seat's deck (Samuel's): the card it
   *  takes (its move is in `moves`), while that card is still in the deck.
   *  Only then may a look through that deck be asked for, and the look is
   *  not closed until the card is out. Absent: no search. */
  search?: string;
  /** The line for the banner along the top of the battle zone, in place of
   *  the table's own ("Initiative: …"), which goes by the numbers alone.
   *  Absent or empty: the table's line. */
  battleBanner?: string;
  /** The phase `setPhase` may go to now, when the learner runs their own
   *  phases (the step expects one). Present: a move to any other phase is
   *  refused as 'phase-back' (behind the current one), 'phase-skip' (ahead of
   *  the allowed one) or 'phase-not-now', and the 'phase-bar' control is not
   *  read. Absent: `setPhase` follows the 'phase-bar' control, and a refusal
   *  is 'phase-back' (behind the current one) or 'phase-not-now'. */
  phases?: readonly string[];
  /** The lesson deals the learner a Reserve: their own Reserve window may be
   *  opened on any step. Absent: it is a refused surface like every other pile
   *  window. Read from the lesson's data, never from the live table. */
  reserveOpen?: true;
  /** Called for a click, right-click or tap on any face-up card, in place of what the table
   *  does with one. The game against the computer plays by it. */
  onCardPress?: (cardId: string) => void;
  /** Called as the pointer comes over a card, and with null as it leaves. */
  onCardHover?: (cardId: string | null) => void;
  /** The rules decide when a battle is over: no Win, Lost or End Battle buttons. */
  rulesEndBattles?: true;
  /** The Win, Lost and End Battle buttons show only while `controls` has one
   *  of them. Read from the lesson's data. Absent: they show all through a battle. */
  battleButtonsWhenAsked?: true;
  /** The Land of Bondage labels take two short lines, to leave room for a panel beside them, and a Territory's label shows only while it is empty. */
  narrowLabels?: true;
  /** The far seat's cards are drawn the right way up, to be read from this side. */
  uprightCards?: true;
  /** The part of the learner's Land of Bondage their Lost Souls may use, from the left: 0 to 1. The rest lies under a panel. */
  soulsRoom?: number;
  /** Called once per refused attempt, so the tutor can say "not that one". */
  onDenied?: (what: LessonDenied) => void;
}

/** Allows nothing. The table uses this for a lesson until a gate is set. */
export const LESSON_GATE_CLOSED: LessonGate = { moves: [], controls: [] };

const BATTLE_BUTTONS: readonly string[] = ['win-battle', 'battle-lost', 'end-battle'] satisfies LessonControl[];

/** Whether the row of battle buttons (Win, Lost, End) is left off the table now. */
export function gateHidesBattleButtons(gate: LessonGate | null | undefined): boolean {
  if (!gate) return false;
  return !!gate.rulesEndBattles || (!!gate.battleButtonsWhenAsked && !gate.controls.some((c) => BATTLE_BUTTONS.includes(c)));
}

export function gateAllowsPickup(gate: LessonGate, cardId: string): boolean {
  return gate.moves.some((m) => m.cardId === cardId);
}

export function gateDestinations(gate: LessonGate, cardId: string): LessonDestination[] {
  return gate.moves.filter((m) => m.cardId === cardId).flatMap((m) => m.to);
}

export function gateAllowsMove(
  gate: LessonGate,
  cardId: string,
  zone: string,
  seat: LessonSeat | undefined,
): boolean {
  return gateDestinations(gate, cardId).some(
    (d) => d.zone === zone && (zone === 'battle' || d.seat === seat),
  );
}

export function gateAllowsControl(gate: LessonGate, control: LessonControl): boolean {
  return gate.controls.includes(control);
}

/** Whether the soul chooser may give up this soul now. */
export function gateAllowsSoul(gate: LessonGate, cardId: string): boolean {
  return gateAllowsControl(gate, 'soul-chooser') && (!gate.souls || gate.souls.includes(cardId));
}

/** The items that work in this card's menu; empty when its menu may not be opened. */
export function gateMenuItems(gate: LessonGate, cardId: string): readonly string[] {
  return (gate.menus ?? []).filter((m) => m.cardId === cardId).flatMap((m) => m.items);
}

/**
 * The cards the learner is asked for now, to move or to open the menu of: the
 * table draws them over the rest of their Territory (lessonPaintOrder).
 * "Search Reserve" is open at every step, so it asks for nothing.
 */
export function gateAskedCards(gate: LessonGate): Set<string> {
  const byMenu = (gate.menus ?? []).filter((m) => m.items.some((i) => i !== 'search-reserve'));
  return new Set([...gate.moves, ...byMenu].map((m) => m.cardId));
}

const sameNote = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// ---------------------------------------------------------------------------
// The reducer-level judgement
// ---------------------------------------------------------------------------

/** The little the judgement needs to know about the table. */
export interface GateTableView {
  /** Where a card is now, and which seat owns it. */
  findCard: (cardId: string) => { zone: string; ownerSeat: LessonSeat } | undefined;
  /** The seat of a player row id, or undefined for anything else ('0' is the
   *  Paragon shared owner). */
  seatOfPlayer: (playerId: string) => LessonSeat | undefined;
  /** The learner's seat. */
  mySeat: LessonSeat;
  /** '' | '0' | '1' */
  battleAttackerSeat: string;
  /** The table's current phase ('draw' to 'discard'), when it is known. */
  currentPhase?: string;
  /** A request row by id (an ask for priority, a look through a deck), with
   *  the seats that made it and that it was made to. */
  findRequest?: (requestId: string) =>
    | { zone: string; action: string; status: string; requesterSeat?: LessonSeat; targetSeat?: LessonSeat }
    | undefined;
}

export type GateVerdict =
  | { allowed: true }
  /** `denied` is null when the refusal is not worth a word from the tutor
   *  (an allowed card put back down where it was). */
  | { allowed: false; denied: LessonDenied | null };

const ALLOW: GateVerdict = { allowed: true };

function judgeMove(
  gate: LessonGate,
  view: GateTableView,
  cardId: string,
  zone: string,
  targetOwnerId: string,
): GateVerdict {
  if (!gateAllowsPickup(gate, cardId)) {
    return { allowed: false, denied: { kind: 'card', cardId } };
  }
  // An empty targetOwnerId leaves the card with its owner.
  const seat = targetOwnerId ? view.seatOfPlayer(targetOwnerId) : view.findCard(cardId)?.ownerSeat;
  if (gateAllowsMove(gate, cardId, zone, seat)) return ALLOW;
  return { allowed: false, denied: { kind: 'drop', cardId, zone, seat } };
}

function judgeControl(gate: LessonGate, control: LessonControl): GateVerdict {
  if (gateAllowsControl(gate, control)) return ALLOW;
  return { allowed: false, denied: { kind: 'control', control } };
}

const PHASE_ORDER = ['draw', 'upkeep', 'preparation', 'battle', 'discard'];

function refusePhase(detail: 'phase-back' | 'phase-skip' | 'phase-not-now'): GateVerdict {
  return { allowed: false, denied: { kind: 'control', control: 'phase-bar', detail } };
}

/**
 * The phase bar's reducer. With `gate.phases` (the learner runs their own
 * phases) only those phases are open, and a wrong one is refused with the
 * reason: behind the current phase, or ahead of the allowed one. Without it,
 * the 'phase-bar' control decides, as it always has, and a refusal is a move
 * back when the target is behind the current phase, else "not now".
 */
function judgePhase(gate: LessonGate, target: string, current: string | undefined): GateVerdict {
  const to = PHASE_ORDER.indexOf(target);
  const now = current === undefined ? -1 : PHASE_ORDER.indexOf(current);
  if (!gate.phases) {
    const verdict = judgeControl(gate, 'phase-bar');
    if (verdict.allowed) return verdict;
    return refusePhase(to >= 0 && now >= 0 && to < now ? 'phase-back' : 'phase-not-now');
  }
  if (gate.phases.includes(target)) return ALLOW;
  if (to < 0 || now < 0) return refusePhase('phase-not-now');
  if (to < now) return refusePhase('phase-back');
  const allowed = Math.max(...gate.phases.map((p) => PHASE_ORDER.indexOf(p)));
  return refusePhase(to > allowed ? 'phase-skip' : 'phase-not-now');
}

/**
 * A card's ability that acts on the far seat's deck asks that seat first, and
 * the request is tidied away once its moves are sent. A lesson is a solo
 * game, so the server approves at once. The moves themselves are judged as
 * moves. A lesson's 'ability' item only ever discards from the top of their
 * deck: no other request, and the request is closed without shuffling their
 * deck.
 */
/** The card the step's search takes is still in the far seat's deck. */
function searchCardInFarDeck(gate: LessonGate, view: GateTableView): boolean {
  const c = gate.search ? view.findCard(gate.search) : undefined;
  return !!c && c.zone === 'deck' && c.ownerSeat !== view.mySeat;
}

function judgeAbilityRequest(gate: LessonGate, name: string, args: readonly unknown[]): GateVerdict {
  const abilityOpen = (gate.menus ?? []).some((m) => m.items.includes('ability'));
  const fits = name === 'requestOpponentAction' ? args[0] === 'discard_deck_top' : args[1] !== true;
  if (abilityOpen && fits) return ALLOW;
  return { allowed: false, denied: { kind: 'action', detail: name } };
}

function parseIds(json: unknown): string[] | null {
  try {
    const ids = JSON.parse(String(json));
    return Array.isArray(ids) ? ids.map(String) : null;
  } catch {
    return null;
  }
}

/**
 * Whether the gate lets the table call a game-state action (a reducer
 * wrapper from useGameState, by its name there) with these arguments.
 * Anything not listed is refused: a new table action is off in lessons until
 * someone decides otherwise here.
 */
export function judgeGatedCall(
  gate: LessonGate,
  name: string,
  args: readonly unknown[],
  view: GateTableView,
): GateVerdict {
  switch (name) {
    case 'moveCard':
      // (cardInstanceId, toZone, zoneIndex, posX, posY, targetOwnerId)
      return judgeMove(gate, view, String(args[0]), String(args[1]), String(args[5] ?? ''));

    case 'moveCardsBatch': {
      // (cardInstanceIds JSON, toZone, positions, targetOwnerId, fromSource)
      const ids = parseIds(args[0]);
      if (!ids || ids.length === 0) return { allowed: false, denied: { kind: 'action', detail: name } };
      for (const id of ids) {
        const verdict = judgeMove(gate, view, id, String(args[1]), String(args[3] ?? ''));
        if (!verdict.allowed) return verdict;
      }
      // One card leaves the Reserve at a time: a search takes one card, even
      // where the step allows either of two. Refused as the second, so that
      // card's own refusal answers.
      const fromReserve = ids.filter((id) => view.findCard(id)?.zone === 'reserve');
      if (fromReserve.length > 1) return { allowed: false, denied: { kind: 'card', cardId: fromReserve[1] } };
      return ALLOW;
    }

    case 'enterBattle':
      return judgeMove(gate, view, String(args[0]), 'battle', '');

    case 'updateCardPosition': {
      // A nudge inside the zone the card is already in.
      const cardId = String(args[0]);
      const card = view.findCard(cardId);
      if (card && gateAllowsMove(gate, cardId, card.zone, card.ownerSeat)) return ALLOW;
      return { allowed: false, denied: null };
    }

    case 'moveCardToTopOfDeck':
    case 'moveCardToBottomOfDeck':
    case 'shuffleCardIntoDeck': {
      const cardId = String(args[0]);
      // The card menu's "Bottom of Deck" or "Top of Deck", when the step names
      // it. The card is not in `moves`, so it cannot be dragged to the deck
      // (where the drop would offer the other end as well): the menu is the
      // only way.
      const item = name === 'moveCardToBottomOfDeck' ? 'bottom-of-deck' : name === 'moveCardToTopOfDeck' ? 'top-of-deck' : null;
      if (item && gateMenuItems(gate, cardId).includes(item)) return ALLOW;
      if (!gateAllowsPickup(gate, cardId)) return { allowed: false, denied: { kind: 'card', cardId } };
      const seat = view.findCard(cardId)?.ownerSeat;
      if (gateAllowsMove(gate, cardId, 'deck', seat)) return ALLOW;
      return { allowed: false, denied: { kind: 'drop', cardId, zone: 'deck', seat } };
    }

    case 'setNote': {
      // (cardInstanceId, text): only a note the gate lists for that card.
      const cardId = String(args[0]);
      const text = String(args[1] ?? '');
      if ((gate.notes ?? []).some((n) => n.cardId === cardId && sameNote(n.text, text))) return ALLOW;
      return { allowed: false, denied: { kind: 'menu', cardId, detail: 'note' } };
    }

    case 'flipCard': {
      // (cardInstanceId): the card menu's Turn Face-Up / Turn Face-Down, on a
      // card whose menu the step opened for it; any other card is refused as
      // that card, so a step's "not this card" line can answer.
      const cardId = String(args[0]);
      return gateMenuItems(gate, cardId).includes('flip') ? ALLOW : { allowed: false, denied: { kind: 'card', cardId } };
    }

    case 'requestLessonPriority': {
      // (requesterId): the toolbar's Priority button, as the learner's own seat.
      if (view.seatOfPlayer(String(args[0])) !== view.mySeat) return { allowed: false, denied: { kind: 'action', detail: name } };
      return judgeControl(gate, 'priority');
    }

    case 'passInitiative':
      // The toolbar's "Your init": the learner, with nothing to play, gives the initiative back.
      return judgeControl(gate, 'pass-initiative');

    case 'approveZoneSearch': {
      // (requestId): Grant on the centre prompt, for the far seat's pending ask.
      const r = view.findRequest?.(String(args[0]));
      const theirAsk = r?.zone === 'action-priority' && r.status === 'pending' && r.targetSeat === view.mySeat;
      return theirAsk ? judgeControl(gate, 'grant-priority') : { allowed: false, denied: { kind: 'action', detail: name } };
    }

    case 'denyZoneSearch':
      // Deny (or Escape on the prompt) is never the lesson's move: the step's
      // "not that one" line answers it, and the ask stays up.
      return { allowed: false, denied: { kind: 'action', detail: 'deny-priority' } };

    case 'completeZoneSearch': {
      // The learner's own ask for priority, granted: the table closes it as
      // housekeeping. The far seat's is the script's to close, not the learner's.
      const r = view.findRequest?.(String(args[0]));
      if (r?.zone === 'action-priority' && r.status === 'approved') {
        return r.requesterSeat === view.mySeat ? ALLOW : { allowed: false, denied: null };
      }
      // The learner's own look through the far seat's deck (Samuel's
      // search): it stays open, without a word, while the card the step
      // wants is still in that deck; the table closes it once the card is out.
      if (r?.zone === 'deck' && r.action === '' && r.requesterSeat === view.mySeat) {
        return searchCardInFarDeck(gate, view) ? { allowed: false, denied: null } : ALLOW;
      }
      return judgeAbilityRequest(gate, name, args);
    }

    case 'requestZoneSearch': {
      // (zone): a look through the far seat's deck, only for an ability whose
      // search the step opens (its move takes a card out of that deck).
      const search = (gate.menus ?? []).some((m) => m.items.includes('ability')) && searchCardInFarDeck(gate, view);
      return args[0] === 'deck' && search ? ALLOW : { allowed: false, denied: { kind: 'action', detail: name } };
    }

    case 'moveOpponentCard':
      // (requestId, cardInstanceId, toZone, posX, posY, newOwnerId): a card
      // taken from the far seat's deck in the search window, judged as a move.
      return judgeMove(gate, view, String(args[1]), String(args[2]), String(args[5] ?? ''));

    case 'requestOpponentAction':
      return judgeAbilityRequest(gate, name, args);

    case 'reorderHand':
    case 'reorderLob': {
      // Reordering follows a drop back onto the card's own zone.
      const zone = name === 'reorderHand' ? 'hand' : 'land-of-bondage';
      const open = gate.moves.some((m) => m.to.some((d) => d.zone === zone && d.seat === view.mySeat));
      return open ? ALLOW : { allowed: false, denied: null };
    }

    case 'endTurn':
      return judgeControl(gate, 'end-turn');
    case 'setPhase':
      return judgePhase(gate, String(args[0]), view.currentPhase);
    case 'resolveBattle':
      // One reducer behind two buttons: the attacker sees "Win Battle", the
      // defender "Battle Lost".
      return judgeControl(gate, view.battleAttackerSeat === String(view.mySeat) ? 'win-battle' : 'battle-lost');
    case 'endBattle':
      return judgeControl(gate, 'end-battle');
    case 'surrenderSoul':
    case 'surrenderLostSoul':
    case 'rescueLostSoul': {
      // The card menu's Rescue, on a soul whose menu the step opened for it.
      if (name === 'rescueLostSoul' && gateMenuItems(gate, String(args[0])).includes('rescue')) return ALLOW;
      const control = judgeControl(gate, 'soul-chooser');
      if (!control.allowed || !gate.souls) return control;
      // (cardInstanceId): only a soul the gate names.
      const cardId = String(args[0]);
      return gateAllowsSoul(gate, cardId) ? ALLOW : { allowed: false, denied: { kind: 'card', cardId, detail: 'soul' } };
    }
    case 'drawCard':
    case 'drawMultiple':
      return judgeControl(gate, 'draw');
    case 'shuffleDeck':
      return judgeControl(gate, 'shuffle');
    case 'rollDice':
      return judgeControl(gate, 'roll');

    default:
      return { allowed: false, denied: { kind: 'action', detail: name } };
  }
}

/** How long after an End Turn another one is ignored. Two real ones are never
 *  this close: the far seat's whole turn sits between them. */
const END_TURN_REPEAT_MS = 5000;

/**
 * A stand-in for `actions` whose functions ask the gate first. A refused call
 * does nothing but tell `onDenied`. `current` is read on every call, so one
 * wrapper serves the life of the table: build it once and keep it.
 *
 * Only function-valued keys present when it is built are wrapped; everything
 * else on the object is read through untouched by the caller.
 */
export function gateActions<T extends object>(
  names: readonly (keyof T & string)[],
  current: () => { actions: T; gate: LessonGate; view: GateTableView },
): Partial<Record<keyof T & string, (...args: unknown[]) => unknown>> {
  const wrapped: Partial<Record<keyof T & string, (...args: unknown[]) => unknown>> = {};
  let endTurnSentAt = -Infinity;
  for (const name of names) {
    wrapped[name] = (...args: unknown[]) => {
      const { actions, gate, view } = current();
      const verdict = judgeGatedCall(gate, name, args, view);
      if (verdict.allowed === false) {
        if (verdict.denied) gate.onDenied?.(verdict.denied);
        return undefined;
      }
      if (name === 'endTurn') {
        // End Turn acts for whichever seat's turn it is. A double click sends
        // the second call before the table has heard about the first, and it
        // would end the far seat's turn as well. The second one is dropped.
        const now = Date.now();
        if (now - endTurnSentAt < END_TURN_REPEAT_MS) return undefined;
        endTurnSentAt = now;
      }
      return (actions[name] as unknown as (...a: unknown[]) => unknown)(...args);
    };
  }
  return wrapped;
}
