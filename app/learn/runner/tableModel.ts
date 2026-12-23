// A small in-memory model of the play table, for playing a whole lesson in a
// test with no game server. It deals, draws and resolves battles the way the
// server's reducers do (spacetimedb/src/index.ts), but only as far as a lesson
// needs: zones, owners, positions, the turn, the phase and the battle state.
//
// It implements `LessonReducers`, so the opponent driver runs against it
// unchanged. Like the server, a call it refuses rejects.
//
// Not used by the app. Keep it in step with the reducers it mirrors:
// drawCardsForPlayer, move_card, enter_battle, resolve_battle, surrender_soul,
// end_battle, runBattleAutoReturn, set_phase, end_turn / performTurnFlip,
// spawn_lost_soul (a Lost Soul token in a Land of Bondage),
// move_card_to_top_of_deck, set_note (with leavePlayFieldOverrides, which
// drops a note when its card leaves play) and attach_card (a weapon on a
// warrior, with the three places a weapon follows him: into battle, out of
// it, and home when the battle ends), and flip_card with the isFlipped rule
// of the moves (face down in a deck or the Reserve, face up out of them).

// A pure helper of the game server's, with no server imports of its own.
import { makeFreeSpotAllocator } from '../../../spacetimedb/src/battlePlacement';
import type { Lesson, LessonCard, Seat, TableSnapshot } from '../lessons/types';
import { TURN_DRAW } from './lessonRunner';
import type { LessonReducers } from './opponentDriver';
import { SOUL_TOKEN_NAME, numberRepeatedNames } from './repeatedNames';

export interface ModelCard {
  id: string;
  def: LessonCard;
  /** `originalOwnerId` on the server. */
  homeSeat: Seat;
  ownerSeat: Seat;
  zone: string;
  zoneIndex: number;
  posX: string;
  posY: string;
  /** Where the card was before it entered battle. */
  originZone: string;
  originPosX: string;
  originPosY: string;
  /** The note written on the card, '' for none. */
  notes: string;
  /** `equippedToInstanceId` on the server: the id of the warrior this weapon is attached to, '' for none. */
  attachedTo: string;
  /** `isFlipped` on the server: the card lies face down. Cards in a deck or the Reserve do. */
  isFlipped: boolean;
}

export interface TableModel extends LessonReducers {
  snapshot(): TableSnapshot;
  /** Live rows, for assertions. */
  cards(): readonly ModelCard[];
  /** Null when no battle is open. */
  battleAttackerSeat(): Seat | null;
  /** An off-script draw from a seat's deck, as a stray `draw_card` would do. */
  draw(seat: Seat, count: number): void;
  /** move_card_to_bottom_of_deck, which the card menu's "Bottom of Deck" calls. */
  moveCardToBottomOfDeck(cardId: string): Promise<void>;
  /** What Organize sends (move_cards_batch within a territory, or organize_opponent_territory): new places, painted in this order. */
  layOutTerritory(orderedIds: string[], positions: Record<string, { posX: string; posY: string }>): Promise<void>;
  /** deny_zone_search, as the seat the request was made to: the row is deleted. */
  denyRequest(requestId: string): Promise<void>;
  /** complete_zone_search, as the seat that made it. `shuffled` shuffles nothing here. */
  completeRequest(requestId: string, shuffled?: boolean): Promise<void>;
}

const PHASES = ['draw', 'upkeep', 'preparation', 'battle', 'discard'];
const PILES_THAT_GO_HOME = ['discard', 'reserve', 'banish'];
const HOME_ZONES = ['deck', 'discard', 'reserve', 'banish', 'hand', 'land-of-bondage'];
const HIDDEN_HOME_ZONES = ['deck', 'discard', 'reserve', 'banish', 'hand'];
/** Where a card is in play (spacetimedb/src/playField.ts). A note lasts only there. */
const ON_FIELD_ZONES = ['territory', 'land-of-bondage', 'battle'];
const NOTE_MAX_CHARS = 40;
/** Where a card may be when something is attached to it. */
const ATTACH_HOST_ZONES = ['territory', 'land-of-bondage', 'land-of-redemption', 'hand', 'reserve', 'battle'];
/** A card's width as a fraction of the battle zone's, at the reference layout. */
const CARD_REL_W = 0.065;
/** A card's height as a fraction of the battle zone's, at the reference layout. */
const CARD_REL_H = 0.65;

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

// The server tells a Lost Soul by its name (its `cardType === 'LS'` test never
// matches a catalog card, whose type is "Lost Soul"). Mirrored exactly, so a
// teaching soul with the wrong name fails here as it would on the table.
const isLostSoul = (c: ModelCard) => c.def.name.toLowerCase().includes('lost soul');
const isCharacter = (c: ModelCard) => {
  const t = c.def.type.toLowerCase();
  return t.includes('hero') || t.includes('evil character');
};
const isEnhancementOrDominant = (c: ModelCard) => c.def.type === 'GE' || c.def.type === 'EE' || c.def.type === 'Dominant';
const staysInPlay = (ability: string) =>
  /\bplace\b/i.test(ability) && !/\bin (the )?place of\b/i.test(ability) && !/take the place of/i.test(ability);

export function createTableModel(lesson: Lesson): TableModel {
  const all: ModelCard[] = [];
  let turnSeat: Seat = lesson.firstSeat;
  let phase = 'draw';
  let battleState: TableSnapshot['battleState'] = '';
  let attackerSeat: Seat | null = null;
  // In a lesson the "seat in hand" never leaves the learner, so reducers with
  // no seat hint (move_card, draws) act as the learner.
  const actor = lesson.learnerSeat;
  // Tokens are made after the deal, so their ids count up from past every dealt card's.
  let nextTokenId = 900000;
  // ZoneSearchRequest rows: asks for priority (and looks through a deck).
  type ModelRequest = { id: string; zone: string; action: string; status: 'pending' | 'approved'; fromSeat: Seat };
  let requests: ModelRequest[] = [];
  let nextRequestId = 1;
  const findRequest = (id: string): ModelRequest => {
    const r = requests.find((x) => x.id === id);
    if (!r) throw new Error('Request not found');
    return r;
  };

  const inZone = (seat: Seat, zone: string) =>
    all.filter((c) => c.ownerSeat === seat && c.zone === zone).sort((a, b) => a.zoneIndex - b.zoneIndex);
  const nextIndex = (seat: Seat, zone: string) =>
    inZone(seat, zone).reduce((max, c) => Math.max(max, c.zoneIndex), -1) + 1;
  const compact = (seat: Seat, zone: string) => inZone(seat, zone).forEach((c, i) => { c.zoneIndex = i; });
  const find = (cardId: string): ModelCard => {
    const c = all.find((x) => x.id === cardId);
    if (!c) throw new Error('Card not found');
    return c;
  };

  // drawCardsForPlayer: Lost Souls go to the Land of Bondage and do not count.
  function drawCards(seat: Seat, count: number) {
    const deck = inZone(seat, 'deck');
    let drawn = 0;
    for (const top of deck) {
      if (drawn >= count) break;
      top.isFlipped = false;
      if (isLostSoul(top)) {
        top.zoneIndex = inZone(seat, 'land-of-bondage').length;
        top.zone = 'land-of-bondage';
      } else {
        top.zoneIndex = inZone(seat, 'hand').length;
        top.zone = 'hand';
        drawn++;
      }
    }
  }

  // The deal: the array order is the deck order, with no shuffle. Row ids are
  // deliberately not in deal order, as auto-increment ids are not on the server.
  lesson.seats.forEach((s, seatIndex) => {
    const seat = seatIndex as Seat;
    s.deck.forEach((def, i) => {
      all.push({
        id: String((seat + 1) * 1000 - i * 7),
        def,
        homeSeat: seat,
        ownerSeat: seat,
        zone: 'deck',
        zoneIndex: i,
        posX: '',
        posY: '',
        originZone: '',
        originPosX: '',
        originPosY: '',
        notes: '',
        attachedTo: '',
        isFlipped: true,
      });
    });
    // The Reserve is dealt the way `isReserve: true` entries are: into zone
    // 'reserve', owned by the seat, and never drawn. Ids sit between the two
    // seats' deck ids.
    (s.reserve ?? []).forEach((def, i) => {
      all.push({
        id: String((seat + 1) * 1000 + 100 + i * 7),
        def,
        homeSeat: seat,
        ownerSeat: seat,
        zone: 'reserve',
        zoneIndex: i,
        posX: '',
        posY: '',
        originZone: '',
        originPosX: '',
        originPosY: '',
        notes: '',
        attachedTo: '',
        isFlipped: true,
      });
    });
    drawCards(seat, s.handSize);
  });

  // resolveDestinationOwnerId (spacetimedb/src/cardOwnership.ts).
  function destinationOwner(card: ModelCard, toZone: string, toSeat: Seat | null): Seat {
    if ((toZone === 'land-of-bondage' || toZone === 'hand') && toSeat !== null) return toSeat;
    if (PILES_THAT_GO_HOME.includes(toZone)) return card.homeSeat;
    if (HOME_ZONES.includes(toZone)) {
      if (toSeat !== null && toSeat !== actor) return toSeat;
      const taking = HIDDEN_HOME_ZONES.includes(card.zone) && card.ownerSeat !== actor;
      return taking ? actor : card.homeSeat;
    }
    return toSeat !== null ? toSeat : card.ownerSeat;
  }

  function stampBattleEntry(card: ModelCard) {
    if (card.zone === 'battle') return;
    card.originZone = card.zone;
    card.originPosX = card.posX;
    card.originPosY = card.posY;
  }

  // move_card's isFlipped rule (spacetimedb/src/index.ts): a card entering a
  // deck is face down, one leaving a deck or the Reserve is face up, and
  // otherwise the flag is kept. Besides that, in a lesson game an Artifact
  // played from a hand to a territory lands face down.
  function faceDownAfter(card: ModelCard, toZone: string): boolean {
    if (toZone === 'deck') return true;
    if (card.zone === 'deck' || card.zone === 'reserve') return false;
    if (card.def.type === 'Artifact' && card.zone === 'hand' && toZone === 'territory') return true;
    return card.isFlipped;
  }

  function place(card: ModelCard, zone: string, owner: Seat, posX = '', posY = '') {
    const from = { zone: card.zone, owner: card.ownerSeat };
    if (zone !== 'battle') {
      card.originZone = '';
      card.originPosX = '';
      card.originPosY = '';
    }
    // A note lasts while its card is in play, the trip into battle and back included.
    if (ON_FIELD_ZONES.includes(card.zone) && !ON_FIELD_ZONES.includes(zone)) card.notes = '';
    card.isFlipped = faceDownAfter(card, zone);
    // Leave the old pile first so the new index is not counted against itself.
    card.zone = '';
    card.zoneIndex = zone === 'hand' ? inZone(owner, 'hand').length : nextIndex(owner, zone);
    card.zone = zone;
    card.ownerSeat = owner;
    card.posX = posX;
    card.posY = posY;
    if (from.zone === 'hand' || from.zone === 'land-of-bondage') compact(from.owner, from.zone);
  }

  const attachedTo = (hostId: string) => all.filter((c) => c.attachedTo === hostId);

  // The accessory cascade of move_card and enter_battle: what happens to the
  // weapon on a card that has just left `fromZone` for the zone it is in now.
  function carryAccessories(host: ModelCard, fromZone: string) {
    for (const accessory of attachedTo(host.id)) {
      if (fromZone === 'territory' && host.zone === 'land-of-bondage') {
        // A warrior taken to a Land of Bondage: its weapon is discarded.
        accessory.attachedTo = '';
        place(accessory, 'discard', accessory.ownerSeat);
      } else if (host.zone === 'battle') {
        // Into battle with its warrior, still attached.
        stampBattleEntry(accessory);
        place(accessory, 'battle', accessory.ownerSeat, host.posX, host.posY);
      } else if (fromZone === 'battle' && host.zone === 'territory') {
        // Out of the battle with its warrior, still attached.
        place(accessory, 'territory', accessory.ownerSeat, host.posX, host.posY);
      } else {
        // Anywhere else the weapon is left where it lies, loose.
        accessory.attachedTo = '';
      }
    }
  }

  // runBattleAutoReturn. A weapon attached to a warrior is not discarded with
  // the other enhancements: it goes home with him, still attached.
  function autoReturn() {
    if (battleState === '') return;
    const inBattle = all.filter((x) => x.zone === 'battle');
    // A card with no spot of its own to go back to (it entered from a hand)
    // joins the top-most row already in its owner's territory, to the right
    // of the last card in it. The server's own helper picks the spot, seeded
    // as the server seeds it: the cards that stayed in the territory, and the
    // spots the cards that entered from it are about to take back.
    const allocators = new Map<Seat, () => { x: number; y: number }>();
    const freeSpot = (seat: Seat): [string, string] => {
      let next = allocators.get(seat);
      if (!next) {
        const taken = [
          ...all.filter((c) => c.zone === 'territory' && c.ownerSeat === seat).map((c) => [c.posX, c.posY]),
          ...inBattle
            .filter((c) => c.ownerSeat === seat && c.attachedTo === '' && !isLostSoul(c) && c.originZone === 'territory')
            .filter((c) => isCharacter(c) || !isEnhancementOrDominant(c))
            .map((c) => [c.originPosX, c.originPosY]),
        ]
          .map(([x, y]) => ({ x: parseFloat(x), y: parseFloat(y) }))
          .filter((p) => !Number.isNaN(p.x) && !Number.isNaN(p.y));
        next = makeFreeSpotAllocator(taken);
        allocators.set(seat, next);
      }
      const spot = next();
      return [String(spot.x), String(spot.y)];
    };
    const route = (c: ModelCard) => {
      c.attachedTo = '';
      if (isLostSoul(c)) {
        place(c, 'land-of-bondage', c.homeSeat);
      } else if (isCharacter(c)) {
        if (c.originZone === 'territory') place(c, 'territory', c.ownerSeat, c.originPosX, c.originPosY);
        else place(c, 'territory', c.ownerSeat, ...freeSpot(c.ownerSeat));
      } else if (isEnhancementOrDominant(c) && !staysInPlay(c.def.ability)) {
        place(c, 'discard', c.ownerSeat);
      } else {
        place(c, 'territory', c.ownerSeat, ...freeSpot(c.ownerSeat));
      }
    };
    const hosts = inBattle.filter((c) => c.attachedTo === '');
    hosts.forEach(route);
    for (const c of inBattle) {
      if (c.attachedTo === '') continue;
      const host = hosts.find((x) => x.id === c.attachedTo);
      // No host in the battle: the card is routed as if it were loose.
      if (!host) route(c);
      else place(c, host.zone, host.ownerSeat, host.zone === 'territory' ? host.posX : '', host.zone === 'territory' ? host.posY : '');
    }
    battleState = '';
    attackerSeat = null;
  }

  const stakes = () =>
    attackerSeat === null ? [] : inZone(other(attackerSeat), 'land-of-bondage').filter(isLostSoul);

  return {
    snapshot: () => ({
      // Tokens share one name; the lesson tells them apart by number.
      cards: numberRepeatedNames(all.map((c) => ({
        id: c.id,
        name: c.def.name,
        homeSeat: c.homeSeat,
        ownerSeat: c.ownerSeat,
        zone: c.zone,
        zoneIndex: c.zoneIndex,
        posX: c.posX === '' ? null : parseFloat(c.posX),
        posY: c.posY === '' ? null : parseFloat(c.posY),
        note: c.notes,
        originZone: c.originZone,
        originPosX: c.originPosX === '' ? null : parseFloat(c.originPosX),
        originPosY: c.originPosY === '' ? null : parseFloat(c.originPosY),
        attachedTo: c.attachedTo,
        isFlipped: c.isFlipped,
      }))),
      requests: requests.map((r) => ({ ...r })),
      turnSeat,
      phase,
      battleState,
      battleCardRelW: CARD_REL_W,
      battleCardRelH: CARD_REL_H,
    }),
    cards: () => all,
    battleAttackerSeat: () => attackerSeat,
    draw: (seat, count) => drawCards(seat, count),

    // move_card
    async moveCard(cardId, toZone, posX, posY, toSeat) {
      const card = find(cardId);
      // The server writes a deck move at index 0 without shifting the rest.
      // Nothing in a lesson moves a card to a deck this way (repairs use
      // moveCardToTopOfDeck), so it is refused rather than half-modelled.
      if (toZone === 'deck') throw new Error('tableModel: move_card to a deck is not modelled');
      // A closed battle zone takes no cards; the move lands in territory.
      if (toZone === 'battle' && battleState !== 'active') toZone = 'territory';
      // A Lost Soul never goes to a pile; it goes home to its Land of Bondage.
      if (isLostSoul(card) && PILES_THAT_GO_HOME.includes(toZone)) {
        place(card, 'land-of-bondage', card.homeSeat);
        return;
      }
      const owner = destinationOwner(card, toZone, toSeat);
      if (toZone === 'battle') stampBattleEntry(card);
      if (toZone === card.zone && owner === card.ownerSeat) {
        // A move within a zone is a new position. On the table (a territory,
        // the battle) the card moved last is also drawn on top from then on:
        // the server gives it the highest index of its zone.
        card.posX = posX;
        card.posY = posY;
        if (toZone === 'territory' || toZone === 'battle') card.zoneIndex = nextIndex(owner, toZone);
        return;
      }
      // A card that leaves its zone is no longer attached to anything, and
      // what is attached to it follows it or is let go.
      const fromZone = card.zone;
      card.attachedTo = '';
      place(card, toZone, owner, posX, posY);
      carryAccessories(card, fromZone);
    },

    async layOutTerritory(orderedIds, positions) {
      for (const id of orderedIds) {
        const card = find(id);
        if (card.zone !== 'territory') throw new Error('Card not in a territory');
        card.posX = positions[id].posX;
        card.posY = positions[id].posY;
        card.zoneIndex = nextIndex(card.ownerSeat, 'territory');
      }
    },

    // enter_battle: acts as the card's owner; opens the battle zone if closed.
    async enterBattle(cardId, posX, posY) {
      const card = find(cardId);
      if (battleState === 'awaiting-soul') throw new Error('Battle is resolving a soul surrender');
      if (battleState === '') {
        battleState = 'active';
        attackerSeat = turnSeat;
      }
      const fromZone = card.zone;
      stampBattleEntry(card);
      place(card, 'battle', card.ownerSeat, posX, posY);
      // writeBattleEntryMove: a real entry lets go of what the card was
      // attached to, and takes along what is attached to it.
      if (fromZone !== 'battle') {
        card.attachedTo = '';
        carryAccessories(card, fromZone);
      }
    },

    // resolve_battle: Win Battle and Battle Lost both land here.
    async resolveBattle() {
      if (battleState !== 'active') throw new Error('No battle in progress');
      if (stakes().length > 0) battleState = 'awaiting-soul';
      else autoReturn();
    },

    // surrender_soul: Type 1, so the defender gives up one of its own souls.
    async surrenderSoul(cardId) {
      if (battleState !== 'awaiting-soul' || attackerSeat === null) throw new Error('No soul surrender is pending');
      const card = find(cardId);
      if (!stakes().includes(card)) throw new Error('Card is not an eligible soul for this battle');
      place(card, 'land-of-redemption', attackerSeat);
      autoReturn();
      if (phase === 'battle') phase = 'discard';
    },

    // end_battle: acts as the turn player, who also moves on to discard.
    async endBattle() {
      if (battleState === '') throw new Error('No battle in progress');
      const wasBattlePhase = phase === 'battle';
      autoReturn();
      if (wasBattlePhase) phase = 'discard';
    },

    // set_phase: acts as whoever's turn it is.
    async setPhase(next) {
      if (!PHASES.includes(next)) throw new Error('Invalid phase: ' + next);
      if (phase === 'battle' && next !== 'battle' && battleState !== '') autoReturn();
      if (next === 'battle' && phase !== 'battle' && battleState === '') {
        battleState = 'active';
        attackerSeat = turnSeat;
      }
      phase = next;
    },

    // end_turn + performTurnFlip. In a lesson the seat in hand does not follow.
    async endTurn() {
      autoReturn();
      turnSeat = other(turnSeat);
      phase = 'draw';
      drawCards(turnSeat, TURN_DRAW);
    },

    // move_card_to_top_of_deck: always the card's home deck.
    async moveCardToTopOfDeck(cardId) {
      const card = find(cardId);
      const from = { zone: card.zone, owner: card.ownerSeat };
      card.zone = '';
      for (const c of inZone(card.homeSeat, 'deck')) c.zoneIndex += 1;
      card.zone = 'deck';
      card.isFlipped = true;
      card.zoneIndex = 0;
      card.ownerSeat = card.homeSeat;
      card.posX = '';
      card.posY = '';
      if (ON_FIELD_ZONES.includes(from.zone)) card.notes = '';
      // Nothing stays attached to a card in a deck, either way round.
      card.attachedTo = '';
      for (const accessory of attachedTo(card.id)) accessory.attachedTo = '';
      if (from.zone === 'hand' || from.zone === 'land-of-bondage') compact(from.owner, from.zone);
    },

    // move_card_to_bottom_of_deck: always the card's home deck, under the last card.
    async moveCardToBottomOfDeck(cardId) {
      const card = find(cardId);
      const from = { zone: card.zone, owner: card.ownerSeat };
      card.zone = '';
      card.zoneIndex = nextIndex(card.homeSeat, 'deck');
      card.zone = 'deck';
      card.isFlipped = true;
      card.ownerSeat = card.homeSeat;
      card.posX = '';
      card.posY = '';
      if (ON_FIELD_ZONES.includes(from.zone)) card.notes = '';
      // Nothing stays attached to a card in a deck, either way round.
      card.attachedTo = '';
      for (const accessory of attachedTo(card.id)) accessory.attachedTo = '';
      if (from.zone === 'hand' || from.zone === 'land-of-bondage') compact(from.owner, from.zone);
    },

    // spawn_lost_soul: a token Lost Soul at the end of the seat's Land of Bondage.
    async spawnLostSoul(seat) {
      const def: LessonCard = {
        key: 'soul-token', name: SOUL_TOKEN_NAME, type: 'Lost Soul', brigade: '', strength: '', toughness: '',
        alignment: 'Neutral', reference: '', ability: '', identifier: '', cardSet: '', cardImgFile: '',
      };
      all.push({
        id: String(nextTokenId++), def, homeSeat: seat, ownerSeat: seat,
        zone: 'land-of-bondage', zoneIndex: inZone(seat, 'land-of-bondage').length,
        posX: '', posY: '', originZone: '', originPosX: '', originPosY: '', notes: '', attachedTo: '', isFlipped: false,
      });
    },

    // request_lesson_priority: the seat asks the other; pending until answered.
    async requestPriority(seat) {
      if (requests.some((r) => r.fromSeat === seat && r.status === 'pending')) {
        throw new Error('You already have a pending search request');
      }
      requests.push({ id: String(nextRequestId++), zone: 'action-priority', action: '', status: 'pending', fromSeat: seat });
    },

    // pass_initiative: the seat gives the initiative to the other, no handshake.
    // The server records it as the other seat's approved ask, marked 'pass'.
    async passInitiative(seat) {
      requests.push({ id: String(nextRequestId++), zone: 'initiative', action: 'pass', status: 'approved', fromSeat: seat === 0 ? 1 : 0 });
    },

    // approve_zone_search, as the seat the request was made to.
    async approveRequest(id) {
      const r = findRequest(id);
      if (r.status !== 'pending') throw new Error('Request is not pending');
      r.status = 'approved';
    },

    // deny_zone_search: the row is deleted.
    async denyRequest(id) {
      const r = findRequest(id);
      if (r.status !== 'pending') throw new Error('Request is not pending');
      requests = requests.filter((x) => x !== r);
    },

    // complete_zone_search, as the seat that made it: an approved request is closed.
    async completeRequest(id) {
      const r = findRequest(id);
      if (r.status !== 'approved') throw new Error('Request is not approved');
      requests = requests.filter((x) => x !== r);
    },

    // set_note: any card in the game, by either seat.
    async setNote(cardId, text) {
      const card = find(cardId);
      const trimmed = text.trim();
      if (trimmed.length > NOTE_MAX_CHARS) throw new Error('Note too long (max 40 chars)');
      card.notes = trimmed;
    },

    // flip_card: a toggle, for any card it is given.
    async flipCard(cardId) {
      const card = find(cardId);
      card.isFlipped = !card.isFlipped;
    },

    // attach_card, for a weapon on a warrior: the weapon joins the warrior in
    // the zone he is in (the battle, or else the territory), at his position.
    async attachCard(weaponId, warriorId) {
      const weapon = find(weaponId);
      const warrior = find(warriorId);
      if (weapon.ownerSeat !== warrior.ownerSeat) throw new Error('Cannot attach opponent cards');
      if (weaponId === warriorId) throw new Error('Cannot attach a card to itself');
      if (!ATTACH_HOST_ZONES.includes(warrior.zone)) throw new Error('Host not in a valid zone to attach');
      if (attachedTo(warriorId).some((c) => c.id !== weaponId)) throw new Error('Host already has an accessory attached');
      const attachZone = warrior.zone === 'battle' ? 'battle' : 'territory';
      if (warrior.zone !== attachZone) place(warrior, attachZone, warrior.ownerSeat, warrior.posX, warrior.posY);
      if (attachZone === 'battle') stampBattleEntry(weapon);
      if (weapon.zone !== attachZone) place(weapon, attachZone, warrior.ownerSeat);
      weapon.posX = warrior.posX;
      weapon.posY = warrior.posY;
      weapon.attachedTo = warriorId;
    },
  };
}
