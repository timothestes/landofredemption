// Carries out one opponent action on the play table by calling the ordinary
// game reducers. It knows nothing about lessons, steps or the tutor: something
// else decides the action, and this turns it into reducer calls. It has no
// SpacetimeDB import either; the caller passes in an object of functions that
// call the reducers, so it runs against fakes in tests.
//
// Which seat each reducer acts as in a one-person game is fixed by the server
// (see the lesson design spec, "How the existing pieces work today"):
// `enterBattle` acts as the card's owner, `setPhase` / `endTurn` /
// `resolveBattle` / `endBattle` as whoever's turn it is, `surrenderSoul` as
// the defender, and `moveCard` leaves the card with its owner.

type Seat = 0 | 1;

/** Owner-local table coordinates, 0 to 1. */
export interface TablePos {
  x: number;
  y: number;
}

/**
 * The reducer calls the driver needs. Each returns a promise that resolves
 * once the server has accepted the call and the client cache has applied it,
 * and rejects when the server refuses it. Card ids are row ids as strings.
 */
export interface LessonReducers {
  /**
   * `toSeat` is the seat whose zone the card lands in (`targetOwnerId` on the
   * server); null leaves the card with its current owner.
   */
  moveCard(cardId: string, toZone: string, posX: string, posY: string, toSeat: Seat | null): Promise<unknown>;
  enterBattle(cardId: string, posX: string, posY: string): Promise<unknown>;
  resolveBattle(): Promise<unknown>;
  endBattle(): Promise<unknown>;
  surrenderSoul(cardId: string): Promise<unknown>;
  setPhase(phase: string): Promise<unknown>;
  endTurn(): Promise<unknown>;
  moveCardToTopOfDeck(cardId: string): Promise<unknown>;
  /**
   * The card menu's "Bottom of Deck": the card goes under the deck of the
   * seat it was dealt to. The script's `underdeck` calls it, and so does the
   * development fast-forward, as the learner.
   */
  moveCardToBottomOfDeck(cardId: string): Promise<unknown>;
  /** Writes the note on a card; '' clears it. */
  setNote(cardId: string, text: string): Promise<unknown>;
  /** Turns a card over (flip_card): a toggle, for whichever card it is given. */
  flipCard(cardId: string): Promise<unknown>;
  /** Attaches a weapon to a warrior of the same seat, in the zone the warrior is in. */
  attachCard(weaponId: string, warriorId: string): Promise<unknown>;
  /** Makes one Lost Soul token in that seat's Land of Bondage (spawn_lost_soul, testament NT). */
  spawnLostSoul(seat: Seat): Promise<unknown>;
  /** That seat asks the other for Action Priority (request_lesson_priority): pending until answered. */
  requestPriority(seat: Seat): Promise<unknown>;
  /** That seat gives the initiative to the other (pass_initiative, the toolbar's "Your init"). */
  passInitiative(seat: Seat): Promise<unknown>;
  /** Grants a pending request (approve_zone_search), as the seat it was made to. */
  approveRequest(requestId: string): Promise<unknown>;
  /** Closes an approved request (complete_zone_search, no shuffle), as the seat that made it. */
  completeRequest(requestId: string): Promise<unknown>;
}

/** One opponent action, with its cards already looked up. */
export type DriverAction =
  | { type: 'playToTerritory'; cardId: string; seat: Seat; at?: TablePos }
  | { type: 'attack'; cardId: string; at?: TablePos }
  | { type: 'block'; cardId: string; at?: TablePos }
  | { type: 'playEnhancement'; cardId: string; seat: Seat; at?: TablePos }
  | { type: 'discard'; cardId: string; seat: Seat }
  /** A card already in `seat`'s territory slides to another spot in it. */
  | { type: 'arrange'; cardId: string; seat: Seat; at: TablePos }
  /** Acting out an ability: the card goes to `toZone` on `toSeat`'s side (null: it stays its owner's). */
  | { type: 'moveCard'; cardId: string; toZone: string; toSeat: Seat | null; at?: TablePos }
  | { type: 'setNote'; cardId: string; text: string }
  /** A card that is not yet in the wanted state is turned over, once. */
  | { type: 'flip'; cardId: string; faceDown: boolean }
  /** A weapon goes on a warrior of the same seat and stays with him. */
  | { type: 'equip'; weaponId: string; warriorId: string }
  /** Cards leave `seat`'s deck for its hand or its discard pile (a draw, or a discard from the deck). */
  | { type: 'fromDeck'; cardIds: string[]; toZone: 'hand' | 'discard'; seat: Seat }
  /** A card in play goes to the bottom of its owner's deck. */
  | { type: 'underdeck'; cardId: string }
  /** Lost Soul tokens made in a seat's Land of Bondage, one call each. */
  | { type: 'soulTokens'; seat: Seat; count: number }
  /** A seat asks the other for Action Priority. */
  | { type: 'requestPriority'; seat: Seat }
  /** A pending request is granted, by the seat it was made to. */
  | { type: 'grantPriority'; requestId: string }
  /** A granted request is closed, by the seat that made it. */
  | { type: 'closePriority'; requestId: string }
  /** The opponent attacked and won. */
  | { type: 'claimBattle' }
  /** The opponent lost: as the attacker it ends the battle, as the defender it owes a soul. */
  | { type: 'concedeBattle'; as: 'attacker' | 'defender' }
  | { type: 'chooseSoul'; cardId: string }
  | { type: 'setPhase'; phase: string }
  | { type: 'endTurn' };

/** Puts a card back where the lesson expects it. */
export type RepairAction =
  | { type: 'returnCard'; cardId: string; toZone: string; toSeat: Seat; at: TablePos | null }
  | { type: 'toTopOfDeck'; cardId: string };

export interface DriverFailure {
  /** The action that was being carried out. */
  action: DriverAction['type'] | RepairAction['type'];
  /** The reducer call the server refused. */
  reducer: keyof LessonReducers;
  message: string;
}

export type DriverResult = { status: 'done' } | { status: 'rejected'; failure: DriverFailure };

// Default spots, in the card owner's own coordinates. An empty position
// renders at the zone's left edge, so every free-form move gets one. The
// lesson runner works out a card's place in battle itself (battleSlots.ts);
// these are what that rule gives a lone character and its first enhancement.
export const TERRITORY_SPOT: TablePos = { x: 0.45, y: 0.3 };
export const BATTLE_CHARACTER_SPOT: TablePos = { x: 0.6, y: 0.2 };
export const BATTLE_ENHANCEMENT_SPOT: TablePos = { x: 0.627, y: 0.2 };

// Each seat plays into its own right half of the battle zone, and a card
// fights for the side its centre sits on (`battleSideOf`). A left edge at or
// past the middle keeps the centre on the owner's half whatever the card's
// width; the upper bound keeps the card inside the zone.
const OWN_HALF_MIN_X = 0.5;
const OWN_HALF_MAX_X = 0.93;

/** Moves a battle position onto the card owner's half if it is not already there. */
export function onOwnHalf(pos: TablePos): TablePos {
  return { x: Math.min(Math.max(pos.x, OWN_HALF_MIN_X), OWN_HALF_MAX_X), y: pos.y };
}

type ReducerCall = { [K in keyof LessonReducers]: { reducer: K; args: Parameters<LessonReducers[K]> } }[keyof LessonReducers];

function call<K extends keyof LessonReducers>(reducer: K, ...args: Parameters<LessonReducers[K]>): ReducerCall {
  return { reducer, args } as ReducerCall;
}

/** The reducer calls one opponent action turns into, in order. */
export function planAction(action: DriverAction): ReducerCall[] {
  switch (action.type) {
    case 'playToTerritory': {
      const at = action.at ?? TERRITORY_SPOT;
      return [call('moveCard', action.cardId, 'territory', String(at.x), String(at.y), action.seat)];
    }
    case 'attack':
    case 'block': {
      // enterBattle opens the battle zone if it is closed and moves the card
      // in one step. It acts as the card's owner.
      const at = onOwnHalf(action.at ?? BATTLE_CHARACTER_SPOT);
      return [call('enterBattle', action.cardId, String(at.x), String(at.y))];
    }
    case 'playEnhancement': {
      const at = onOwnHalf(action.at ?? BATTLE_ENHANCEMENT_SPOT);
      return [call('moveCard', action.cardId, 'battle', String(at.x), String(at.y), action.seat)];
    }
    case 'discard':
      // A pile has no positions.
      return [call('moveCard', action.cardId, 'discard', '', '', action.seat)];
    case 'arrange':
      return [call('moveCard', action.cardId, 'territory', String(action.at.x), String(action.at.y), action.seat)];
    case 'moveCard': {
      // Free-form zones always get a position; piles and hands have none.
      const at =
        action.toZone === 'battle'
          ? onOwnHalf(action.at ?? BATTLE_CHARACTER_SPOT)
          : action.toZone === 'territory'
            ? (action.at ?? TERRITORY_SPOT)
            : null;
      return [
        call('moveCard', action.cardId, action.toZone, at ? String(at.x) : '', at ? String(at.y) : '', action.toSeat),
      ];
    }
    case 'setNote':
      return [call('setNote', action.cardId, action.text)];
    case 'flip':
      // The reducer toggles; the runner only sends this for a card not yet in the wanted state.
      return [call('flipCard', action.cardId)];
    case 'equip':
      return [call('attachCard', action.weaponId, action.warriorId)];
    case 'fromDeck':
      // One card at a time, top first. A hand and a pile have no positions.
      return action.cardIds.map((id) => call('moveCard', id, action.toZone, '', '', action.seat));
    case 'underdeck':
      return [call('moveCardToBottomOfDeck', action.cardId)];
    case 'soulTokens':
      return Array.from({ length: action.count }, () => call('spawnLostSoul', action.seat));
    case 'requestPriority':
      return [call('requestPriority', action.seat)];
    case 'grantPriority':
      return [call('approveRequest', action.requestId)];
    case 'closePriority':
      return [call('completeRequest', action.requestId)];
    case 'claimBattle':
      return [call('resolveBattle')];
    case 'concedeBattle':
      return [action.as === 'attacker' ? call('endBattle') : call('resolveBattle')];
    case 'chooseSoul':
      return [call('surrenderSoul', action.cardId)];
    case 'setPhase':
      return [call('setPhase', action.phase)];
    case 'endTurn':
      return [call('endTurn')];
  }
}

/** The reducer calls one repair turns into. */
export function planRepair(repair: RepairAction): ReducerCall[] {
  if (repair.type === 'toTopOfDeck') return [call('moveCardToTopOfDeck', repair.cardId)];
  // Free-form zones always get a position; piles have none.
  const at =
    repair.toZone === 'battle'
      ? onOwnHalf(repair.at ?? BATTLE_CHARACTER_SPOT)
      : repair.toZone === 'territory'
        ? (repair.at ?? TERRITORY_SPOT)
        : null;
  return [
    call('moveCard', repair.cardId, repair.toZone, at ? String(at.x) : '', at ? String(at.y) : '', repair.toSeat),
  ];
}

async function runCalls(
  action: DriverFailure['action'],
  calls: ReducerCall[],
  reducers: LessonReducers,
): Promise<DriverResult> {
  for (const c of calls) {
    try {
      // Each call is awaited before the next is sent.
      await (reducers[c.reducer] as (...args: unknown[]) => Promise<unknown>)(...c.args);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return { status: 'rejected', failure: { action, reducer: c.reducer, message } };
    }
  }
  return { status: 'done' };
}

/**
 * Carries out one opponent action. A refused reducer call comes back as
 * `{ status: 'rejected' }`; it is never thrown.
 */
export function runOpponentAction(action: DriverAction, reducers: LessonReducers): Promise<DriverResult> {
  return runCalls(action.type, planAction(action), reducers);
}

/** Carries out repairs one after another, stopping at the first refused call. */
export async function runRepairs(repairs: RepairAction[], reducers: LessonReducers): Promise<DriverResult> {
  for (const repair of repairs) {
    const result = await runCalls(repair.type, planRepair(repair), reducers);
    if (result.status === 'rejected') return result;
  }
  return { status: 'done' };
}
