// Types for a "Learn to play" lesson (design spec sections 5 and 8). A lesson
// is plain data: the teaching cards, each seat's deck in dealt order, each
// seat's opening hand size, and an ordered list of steps. Nothing here imports
// React, the play table or SpacetimeDB.

export type Seat = 0 | 1;

/** Zone names as the game server stores them on a card row. */
export type LessonZone =
  | 'deck'
  | 'hand'
  | 'territory'
  | 'battle'
  | 'discard'
  | 'reserve'
  | 'land-of-bondage'
  | 'land-of-redemption';

export type Phase = 'draw' | 'upkeep' | 'preparation' | 'battle' | 'discard';

/** Baboony Tim's frame sets. `happy` is the idle face. */
export type Mood = 'happy' | 'question' | 'surprised' | 'sad';

/**
 * Controls outside the canvas that a step can point at or switch on. Each is
 * the value of the control's `data-lesson-target` attribute.
 */
export type LessonControl =
  | 'end-turn'
  | 'phase-bar'
  | 'win-battle'
  | 'battle-lost'
  /** "End Battle": the battle closes with no winner and nobody is rescued (a stalemate). */
  | 'end-battle'
  | 'soul-chooser'
  /** Taking the top card of the learner's own deck: the deck itself, or the Draw button. */
  | 'draw'
  /** The toolbar's Priority button: asks the active player for Action Priority. */
  | 'priority'
  /** The toolbar's "Your init": gives the initiative to the other seat (a stalemate where nobody has anything to play). */
  | 'pass-initiative'
  /** Grant, on the centre prompt where the other seat asks for priority. */
  | 'grant-priority'
  /** For pointing only: the whole centre prompt ("… requests action priority"). */
  | 'priority-request'
  /** For pointing only: the folded toolbar's open button on a phone. */
  | 'toolbar-expand';

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

export type LessonCardType = 'Hero' | 'Evil Character' | 'GE' | 'EE' | 'Dominant' | 'Lost Soul' | 'Artifact' | 'Fortress';

export interface LessonCard {
  /** File key: the image is `/learn/cards/<key>.jpg`. */
  key: string;
  /** Shown on the table and used by steps to name the card. Unique within a seat's deck. */
  name: string;
  /** Same strings the card catalog uses ('GE' / 'EE' for enhancements). */
  type: LessonCardType;
  brigade: string;
  strength: string;
  toughness: string;
  alignment: 'Good' | 'Evil' | 'Neutral';
  reference: string;
  /** No ability text, or one short line. */
  ability: string;
  /** The catalog's identifier, for example a Lost Soul's nickname. Usually blank. */
  identifier: string;
  /** Always 'Lesson', so nothing mistakes the card for a real printing. */
  cardSet: string;
  cardImgFile: string;
}

/**
 * One entry of the deck JSON the game server deals from. Field names match
 * what `insertCardsShuffleDraw` reads (the same shape as `GameCardData` in
 * app/play/actions.ts).
 */
export interface LessonDeckCard {
  cardName: string;
  cardSet: string;
  cardImgFile: string;
  cardType: string;
  brigade: string;
  strength: string;
  toughness: string;
  alignment: string;
  identifier: string;
  reference: string;
  specialAbility: string;
  isReserve: boolean;
}

// ---------------------------------------------------------------------------
// What a step can refer to
// ---------------------------------------------------------------------------

/** A card, named by the seat it was dealt to and its name. */
export interface CardRef {
  seat: Seat;
  name: string;
}

/**
 * A zone on one seat's side of the table. For `battle`, `seat` is the half of
 * the battle zone (each seat plays into its own half).
 */
export interface ZoneRef {
  zone: LessonZone;
  seat: Seat;
}

/**
 * What a card close up lights: `whole` is all of it, `brigade` the corner box
 * whose colour it is, and `icon` and `numbers` are inside that box.
 */
export type CardPart = 'whole' | 'icon' | 'numbers' | 'brigade' | 'ability' | 'verse';

export type LessonTarget =
  | { kind: 'card'; card: CardRef }
  /** Several cards lying together (the three cards just drawn): one ring around them all. */
  | { kind: 'cards'; cards: CardRef[] }
  | { kind: 'zone'; zone: LessonZone; seat: Seat }
  | { kind: 'control'; control: LessonControl }
  /** The two numbers at the foot of an open battle: each side's strength and
   *  toughness added up, the opponent's left of the middle and the learner's right. */
  | { kind: 'battleTotals' }
  /** The line along the top of an open battle that says who has the
   *  initiative ("Initiative: You (losing)"). */
  | { kind: 'battleBanner' }
  /** A card where a window over the table shows it (the soul chooser, a
   *  search of a deck), ringed there rather than on the table. */
  | { kind: 'windowCard'; card: CardRef }
  /** A card close up: it fills the table with this part of it lit, and Tim
   *  sits beside it. It keeps its place and size from one such line to the
   *  next, so only the light moves. Nothing on the table can be moved
   *  while it is up, and it does not count as ringing the card. */
  | { kind: 'cardPart'; card: CardRef; part: CardPart };

/**
 * Small pictures a line can carry in its text: the icon printed in the corner
 * box of a Hero (a cross) or an Evil Character (a dragon). Each is one
 * character of the text, so it types out with the words around it; the speech
 * balloon draws the picture in its place (see TutorBubble).
 */
export const LINE_ICONS = {
  hero: { char: '', src: '/filter-icons/Hero.png', alt: 'cross icon' },
  evilCharacter: { char: '', src: '/filter-icons/Evil Character.png', alt: 'dragon icon' },
  goodEnhancement: { char: '\uE002', src: '/filter-icons/GE.png', alt: 'good enhancement icon' },
  evilEnhancement: { char: '\uE003', src: '/filter-icons/EE.png', alt: 'evil enhancement icon' },
  /** The shield under the corner box of a weapon, and of a warrior. */
  weapon: { char: '\uE004', src: '/filter-icons/Weapon-Class.png', alt: 'weapon icon' },
  warrior: { char: '\uE005', src: '/filter-icons/Warrior-Class.png', alt: 'warrior icon' },
  /** The corner box of a good Dominant (a lamb) and of an evil one (a grim reaper). */
  goodDominant: { char: '\uE006', src: '/filter-icons/Good Dominant.png', alt: 'lamb icon' },
  evilDominant: { char: '\uE007', src: '/filter-icons/Evil Dominant.png', alt: 'grim reaper icon' },
  /** The corner box of a Fortress: a walled building, on a different backdrop for a good one and an evil one. */
  goodFortress: { char: '\uE008', src: '/filter-icons/Good Fortress.png', alt: 'fortress icon' },
  evilFortress: { char: '\uE009', src: '/filter-icons/Evil Fortress.png', alt: 'evil fortress icon' },
  /** The corner box of an Artifact: a golden cup. */
  artifact: { char: '\uE00A', src: '/filter-icons/Artifact.png', alt: 'cup icon' },
} as const;

/** One speech bubble: one or two short sentences. */
export interface Bubble {
  text: string;
  mood: Mood;
  /**
   * A small line under the text that says how to do something whose gesture
   * differs between a mouse and a touch screen, which a line itself never
   * names. `card-menu`: how to open a card's menu.
   */
  hint?: 'card-menu' | 'game-actions';
  /** The thing Tim points at. It is ringed and the rest of the table dims. */
  pointAt?: LessonTarget;
  /**
   * `false`: the ring goes round `pointAt` but the table stays bright, for a
   * line that only shows the learner their own cards (the three they drew:
   * Tim, 12/03, "I don't think we need to grey out the screen").
   */
  dim?: false;
  /**
   * The card shown in the card preview beside the table while this line is
   * up. Defaults to the card `pointAt` names. Give it whenever a line names a
   * card it does not point at, so the learner can read the card Tim means.
   */
  preview?: CardRef;
}

/** Owner-local table coordinates, 0 to 1, as the server stores them. */
export interface TablePos {
  x: number;
  y: number;
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

/** What a `do` step waits for. Read from the table's state, never from a log. */
export type Expectation =
  /** The card is in `zone`, owned by `seat`. */
  | { type: 'cardInZone'; card: CardRef; zone: LessonZone; seat: Seat }
  /**
   * The card is in battle, fighting on `side`'s half: its owner's, or the
   * other one for a Hero borrowed by a band. `on`, for an enhancement: the
   * character it is for, when several stand there. Dropped nearer another, it
   * is slid onto that one.
   */
  | { type: 'cardInBattle'; card: CardRef; side: Seat; on?: CardRef }
  /** The table is at `phase` or after it. With `only`, a lesson where the
   *  learner runs their phases opens `phase` alone on the bar, not the ones
   *  after it; the step is met just the same once the table is past it. */
  | { type: 'phase'; phase: Phase; only?: true }
  | { type: 'turn'; seat: Seat }
  | { type: 'battle'; state: 'none' | 'active' | 'awaiting-soul' }
  /** `seat` has exactly `count` souls in its Land of Redemption. */
  | { type: 'souls'; seat: Seat; count: number }
  /** The card carries this note (compared trimmed, ignoring case). */
  | { type: 'note'; card: CardRef; text: string }
  /** The card lies face down (`down: true`) or face up (`down: false`). A card the table gives no flag reads as face up. */
  | { type: 'faceDown'; card: CardRef; down: boolean }
  /** Any one of these is enough: a step where the learner chooses between cards. */
  | { type: 'anyOf'; of: Expectation[] }
  /** Every one of these holds. */
  | { type: 'allOf'; of: Expectation[] }
  /** The part does not hold. */
  | { type: 'not'; of: Expectation }
  /**
   * In an active battle, `seat`'s side has a character in battle and either
   * the other side has none, or `seat`'s strength reaches the other side's
   * toughness while the other side's strength falls short of `seat`'s
   * toughness. Totals add up characters and enhancements on each side.
   */
  | { type: 'battleWinning'; seat: Seat }
  /**
   * A request `from` a seat: an ask for Action Priority, or a look through
   * the other seat's deck. 'none' is no such request at all (never made, or
   * already closed). Requests that carry out an action (lesson 3's discard)
   * are not counted.
   */
  | { type: 'request'; zone: 'action-priority' | 'deck'; from: Seat; state: 'none' | 'pending' | 'approved' }
  /** The seat has given the initiative to the other with "Your init" (a stalemate where it has nothing to play). */
  | { type: 'initiativePassed'; by: Seat }
  /**
   * A rewind took back a route of this branch earlier in the lesson (the
   * learner sprang the trap and saw what it did). Only a branch reads it.
   */
  | { type: 'tookBack'; branch: string };

/** One card the learner may pick up, where it must be, and where it may go. */
export interface AllowedMove {
  card: CardRef;
  from: ZoneRef;
  to: ZoneRef;
}

/**
 * An item of a card's menu (right-click, or press and hold on touch) that a
 * step lets the learner choose. `bottom-of-deck`: "Bottom of Deck", the card
 * goes under its owner's deck. `top-of-deck`: "Top of Deck", it goes on top. `negated`: the "Negated" note.
 * `paralyzed`: the "Paralyzed" note, a padlock on the card. `ability`: the
 * card's own ability, the item its entry in lib/cards/cardAbilities.ts puts in
 * the menu; so far only one that discards from the top of a deck (`discards`).
 * `rescue`: the Rescue item of a Lost Soul in the other seat's Land of
 * Bondage; the soul goes to the learner's Land of Redemption. `flip`: "Turn
 * Face-Up" or "Turn Face-Down", which turns the card over (the table's flip
 * toggles, so a step expects the state it wants with `faceDown`).
 */
export type LessonMenuItem = 'bottom-of-deck' | 'top-of-deck' | 'negated' | 'paralyzed' | 'ability' | 'rescue' | 'flip';

/** One card whose menu the learner may open, where it is, and the item they may choose there. */
export interface AllowedMenuItem {
  card: CardRef;
  from: ZoneRef;
  item: LessonMenuItem;
  /**
   * `ability`: the cards it sends from the top of their deck to their owner's
   * discard pile, top card first. They must be the top of that deck at this
   * step (a lesson test checks), and the script's idea of the deck drops them.
   */
  discards?: CardRef[];
  /**
   * `ability`, for a card whose ability searches the far seat's deck
   * (Samuel's): the card it takes and where it goes. It must be in that
   * seat's deck at this step and fit the ability's filter (a lesson test
   * checks), and the script's idea of that deck drops it. The search shuffles
   * their deck; the next step, which must be a `say` step, puts it back in
   * written order without a word.
   */
  search?: { card: CardRef; to: ZoneRef };
}

/** Everything a `do` step switches on. Anything not listed stays off. */
export interface Allowance {
  moves?: AllowedMove[];
  controls?: LessonControl[];
  /** Card menus the learner may open, each for its one item. */
  menu?: AllowedMenuItem[];
  /**
   * With the `soul-chooser` control: the souls the learner may give up. Any
   * other soul in the chooser is refused, and `notThisCard` can answer it (a
   * soul protected from the rescuer). Absent: any soul.
   */
  souls?: CardRef[];
}

/**
 * The scripted opponent's vocabulary.
 *
 * A card put into battle without `at` takes its place on its owner's half
 * (see battleSlots.ts): a character the next place in the row, counting out
 * from the middle, and an enhancement on its character, a little further
 * out. `at` overrides that.
 *
 * A card put into a territory needs no `at`: once it has landed, the whole
 * territory is laid out the way the Organize button does it (territoryTidy.ts).
 * A Dominant is left where it is put, so it is the one card to give a spot.
 */
export type OpponentAction =
  | { type: 'playToTerritory'; card: CardRef; at?: TablePos }
  | { type: 'attack'; hero: CardRef; at?: TablePos }
  | { type: 'block'; character: CardRef; at?: TablePos }
  /** `on` is the character the enhancement is played on: the card is laid on it, a little further out. */
  | { type: 'playEnhancement'; card: CardRef; on: CardRef; at?: TablePos }
  | { type: 'discard'; card: CardRef }
  /**
   * Moves a card to a zone on one seat's side, to act out what an ability
   * does (a hero sent home, a card returned to a hand). Either seat's card.
   * A card already in that zone is left where it is. Not for decks.
   *
   * Without `at`: into battle the card takes its place on its owner's half,
   * as above (`to.seat` is ignored there); into a territory it goes back
   * to the spot it entered the battle from, if it came from that territory.
   * A discard pile is always the card's own, whatever `to.seat` says.
   */
  | { type: 'moveCard'; card: CardRef; to: { zone: Exclude<LessonZone, 'deck'>; seat: Seat }; at?: TablePos }
  /**
   * Writes a short note on a card in play, or clears it with `text: ''`. The
   * note "Negated", and only that one, is also stamped across the card in
   * large letters: the card draws the stamp itself, on every table and not
   * only in a lesson. At most 40 characters. The table drops a note by
   * itself only when the card leaves play (hand, deck, discard): a card that
   * goes home to a territory keeps it until the script clears it.
   */
  | { type: 'setNote'; card: CardRef; text: string }
  /**
   * Turns a card face down (`faceDown: true`) or face up. It names the state
   * wanted, not a toggle: a card already in that state is left alone, so the
   * flip is never sent twice. Either seat's card.
   */
  | { type: 'flip'; card: CardRef; faceDown: boolean }
  /**
   * Puts a weapon on a warrior of the same seat, the way the table attaches
   * one: the weapon tucks in behind the warrior and goes where he goes (into
   * battle with him, and home again when the battle ends, where an
   * enhancement left loose would be discarded). One weapon a warrior.
   *
   * After a battle the script does this to act out the rule, and it is not
   * the opponent's choice: to keep a weapon that was played in a battle,
   * attach it while both cards are still in that battle, before the battle
   * is closed. In a Preparation Phase it may also equip a weapon from the
   * opponent's hand to a warrior in their territory (Weapon, REG p. 128),
   * and then it is the opponent's own move: the weapon goes into the
   * territory, tucked in behind him.
   */
  | { type: 'equip'; weapon: CardRef; on: CardRef }
  /**
   * Cards leave a deck for a hand or a discard pile, to act out "Draw 2
   * cards" or "Discard the top 2 cards of opponent's deck". The cards must be
   * the top of their deck at this step, in order, and none a Lost Soul (a
   * lesson test checks): the script's idea of each deck drops them.
   */
  | { type: 'fromDeck'; cards: CardRef[]; to: 'hand' | 'discard' }
  /**
   * Puts a card in play on the bottom of its owner's deck, to act out an
   * underdeck the opponent carries out (Pillar of Fire on the learner's
   * enhancement). Either seat's card. The script's idea of that deck takes
   * the card at its bottom from the next step on, as it does for a card the
   * learner sends there with the card menu.
   */
  | { type: 'underdeck'; card: CardRef }
  /**
   * A Lost Soul goes from wherever it lies in its seat's deck to that seat's
   * Land of Bondage, to act out a search ("Play a lost soul from opponent's
   * deck"). The script's idea of that deck drops it. A lesson test checks it
   * is a Lost Soul in that deck at that step.
   */
  | { type: 'soulFromDeck'; card: CardRef }
  /**
   * Makes `count` Lost Soul tokens in `seat`'s Land of Bondage, to act out a
   * card that creates them (Harvest Time). The tokens all share one name (see
   * runner/repeatedNames.ts): a step names them `SOUL_TOKEN_NAME`, then
   * `<name> #2`, `<name> #3`, in the order they were made. Tokens the seat
   * already has count towards `count`, so it is never done twice.
   */
  | { type: 'soulTokens'; seat: Seat; count: number }
  /** The opponent asks the learner for Action Priority (the centre prompt). Not done twice. */
  | { type: 'requestPriority' }
  /** The opponent grants the learner's pending ask for priority. Skipped when there is none. */
  | { type: 'grantPriority' }
  /** The opponent, granted, closes its ask before it plays. Skipped when it is gone. */
  | { type: 'closePriority' }
  /**
   * The opponent takes the initiative the learner passed with "Your init":
   * the pass is closed, so a later pass counts anew. Skipped when there is none.
   */
  | { type: 'takePassedInitiative' }
  /** The opponent attacked and won: the learner now chooses a soul to give up. */
  | { type: 'claimBattle' }
  /**
   * The opponent lost. As the attacker it walks away and the battle ends with
   * no soul. As the defender it accepts the loss and a soul is owed.
   */
  | { type: 'concedeBattle'; as: 'attacker' | 'defender' }
  | { type: 'chooseSoul'; soul: CardRef }
  | { type: 'setPhase'; phase: Phase }
  | { type: 'endTurn' };

interface StepBase {
  /** Stable name for the step, for tests and for a dev "skip to step". */
  id: string;
  /**
   * The phase the turn bar should show during this step. The lesson sets it
   * (on either seat's turn); the learner is never asked to.
   */
  phase?: Phase;
  /**
   * What the banner along the top of the battle zone says during this step,
   * in place of the table's own line. The table works its line out from the
   * numbers alone ("Initiative: Opponent (losing)"), which is wrong when a
   * rule other than the numbers decides who may play. Set it on every step
   * the table's line would be wrong for; a step without it shows the table's.
   * Keep it as short as the table's own lines: on a phone about 30
   * characters show between the two sides' cards, and more runs under them.
   */
  banner?: string;
  /**
   * Characters that leave the battle during this step because a card's
   * ability says so, not because the numbers have them losing. The lesson
   * does nothing with this; the whole-script test's battle check reads it
   * (battleChecks.ts), and fails for any character that leaves an open battle
   * without either losing by the numbers or being named here.
   */
  leavesBattleByAbility?: CardRef[];
  /**
   * The route of a branch this step belongs to (see BranchStep). It runs only
   * when that branch took that route; otherwise it is skipped everywhere: by
   * the runner, by the script's idea of the decks, and in the lines the
   * learner can look back over.
   */
  route?: { branch: string; id: string };
}

/**
 * Picks a route from the table, as soon as it is reached and the table is at
 * rest: the first route whose `when` holds, or none ('main'). It has no line
 * and asks the learner nothing; while it waits for the table to come to rest,
 * the line and the banner of the step before it stay up. A route's steps
 * follow the branch directly, each tagged with `route`, and the script
 * carries on after the last of them. Its own `phase` and `banner` are not read.
 */
export interface BranchStep extends StepBase {
  kind: 'branch';
  routes: Array<{ id: string; when: Expectation }>;
}

/**
 * Puts the table back to how it was when step `to` began, and carries on from
 * there: the end of a trap, so the learner chooses again. Every card that was
 * out of a deck then goes back where it lay, out of a deck too if the trap put
 * it in one; a card that stayed in its zone keeps its spot. The routes of the
 * branches after `to` are forgotten, so they are picked again.
 *
 * `to` is a `do` step before this one. The rewind ends no battle and
 * draws nothing: the steps before it keep the battle open, and a route that
 * ends in a rewind may not draw. It belongs to a route (one in the main script
 * would come round every time). It has no line: the line and the banner of
 * the step before it stay up while the cards go back. Its own `phase` and
 * `banner` are not read, and the cards it moves are not battle moves.
 */
export interface RewindStep extends StepBase {
  kind: 'rewind';
  /** The id of the step to go back to. */
  to: string;
}

/** Tim speaks. Moves on when the learner taps Next on the last bubble. */
export interface SayStep extends StepBase {
  kind: 'say';
  bubbles: Bubble[];
}

/** Tim gives an instruction. Moves on when the table matches `expect`. */
export interface DoStep extends StepBase {
  kind: 'do';
  /**
   * The learner may do this, or not: the line has a Next button, and Next
   * moves on with nothing done. Its `expect` (usually an `anyOf`) moves on
   * as well, when the learner does make one of its moves.
   */
  optional?: true;
  bubble: Bubble;
  allow: Allowance;
  expect: Expectation[];
  /** Two or three short lines for when the learner tries something else. */
  notThatOne: string[];
  /**
   * A line of its own for a refused phase move, in place of the lesson's
   * `phaseRefusals` line, for any refusal but "not now". In a lesson where the
   * learner runs their phases, a step that expects no phase and has this line
   * opens none, so a move ahead is refused as a skip.
   */
  phaseRefusal?: string;
  /**
   * The card the `notThatOne` and `phaseRefusal` lines show in the preview, in
   * place of the step's own (for refusals that name a card its line doesn't).
   */
  refusalPreview?: CardRef;
  /**
   * A line of its own for one wrong card: said, in place of the next "not
   * that one" line, when the card the learner tried to pick up is this one.
   * For a card that is a fair thing to try, and wants its own answer.
   * `preview` is the card the line shows in the preview, in place of the
   * step's own (for a line that names a card the step's line doesn't).
   */
  notThisCard?: Array<{ card: CardRef; line: string; preview?: CardRef }>;
  /**
   * Cards the learner draws from their own deck during this step, because a
   * card's ability says so. The step allows the `draw` control and expects the
   * drawn cards in hand; this number is how the script knows what the deck
   * holds afterwards.
   */
  draws?: number;
}

/** The script plays the opponent. Moves on when the last action has been applied. */
export interface OpponentStep extends StepBase {
  kind: 'opponent';
  bubble?: Bubble;
  actions: OpponentAction[];
  /**
   * The actions act out what a card's ability does (the script moves the
   * cards, whoever's they are) instead of being the opponent's own choice.
   * The "Opponent is thinking" sign stays off, and the first action follows
   * the short pause between moves, not the long one before a decision.
   */
  abilityEffect?: boolean;
  /**
   * The step stops for the learner, with a Next button on its line, instead
   * of moving on by itself after a reading pause.
   * `after`: the actions run as usual, and once the last has landed the line
   * shows Next and the lesson waits for it.
   * `before`: the line and Next come first, with nothing on the table yet;
   * the actions run when Next is tapped, and the lesson moves on as soon as
   * they have landed (the opponent ends its turn, and Next makes it yours).
   * A `before` step needs a `bubble`.
   */
  waitForNext?: 'before' | 'after';
}

/** The completion screen. */
export interface CompleteStep extends StepBase {
  kind: 'complete';
  bubble: Bubble;
  /** What the lesson covered, in a few words each: three to five, shown on one line. */
  learned: string[];
  /** One line on how a real game differs. */
  note?: string;
}

export type Step = SayStep | DoStep | OpponentStep | CompleteStep | BranchStep | RewindStep;

// ---------------------------------------------------------------------------
// The lesson
// ---------------------------------------------------------------------------

export interface LessonSeat {
  displayName: string;
  /** Dealt order: the first card is the top of the deck. */
  deck: LessonCard[];
  /** Cards drawn into the opening hand. Lost Souls on the way do not count. */
  handSize: number;
  /**
   * Cards dealt into the seat's Reserve. Never drawn; a step moves them out.
   * Names are unique across the deck and the Reserve together.
   */
  reserve?: LessonCard[];
}

/**
 * A game already under way when the lesson begins (a drill). The cards named
 * here are moved from where the deal left them before Tim's first line, with
 * a cover over the table. They must be among the dealt cards (the opening hand
 * and the souls drawn on the way to it), so the decks are what is left after
 * the deal, as in any lesson. A lesson test checks (startingBoardProblems).
 */
export interface StartingBoard {
  /** `to` is a territory, or a Land of Redemption (a soul already rescued by that seat). */
  cards: Array<{ card: CardRef; to: { zone: 'territory' | 'land-of-redemption'; seat: Seat } }>;
  /** The phase the first turn has reached. */
  phase: Phase;
}

export interface Lesson {
  /** At most 40 characters (a server cap). */
  id: string;
  learnerSeat: Seat;
  firstSeat: Seat;
  /** Indexed by seat. */
  seats: [LessonSeat, LessonSeat];
  /** The board to begin from, for a lesson that starts mid-game. Absent: the deal, at the Draw Phase. */
  start?: StartingBoard;
  steps: Step[];
  /** What Tim says when a scripted move is rejected and the lesson has to stop. */
  stopped: Bubble;
  /**
   * Table buttons this lesson teaches, shown throughout it. A lesson leaves
   * out the ones it never teaches ('priority' is the toolbar's Priority,
   * 'pass-initiative' its "Your init").
   */
  tableButtons?: Array<'priority' | 'pass-initiative'>;
  /**
   * Win Battle, Battle Lost and End Battle show only on a step that asks for
   * one. For a lesson with three or more characters on the opponent's side of
   * a battle: the outermost one stands where those buttons are, and they
   * covered its numbers (lesson 10).
   */
  battleButtonsWhenAsked?: true;
  /**
   * `false`: BaboonyTim's rings never dim the rest of the table in this
   * lesson, on any line (lesson 6: Tim, 12/03, "Please stop dimming the
   * screen as often as you do on this lesson").
   */
  dim?: false;
  /**
   * The learner moves the phase bar themselves on their own turns: the runner
   * no longer sets their phase (the opponent's is still set), and a `do` step
   * that expects `{ type: 'phase' }` opens that phase on the bar and no other.
   */
  learnerRunsPhases?: true;
  /**
   * What Tim says when the learner moves the phase bar wrongly, in place of
   * the step's "not that one" lines. `skip` may hold `{next}`, which becomes
   * the label of the phase that comes next (Draw, Upkeep, Preparation, Battle
   * or Discard). `notNow` is for a phase move the step does not allow at all,
   * such as leaving Battle with a battle open: it is said only while a card is
   * in the battle zone, and otherwise the step's own "not that one" lines are.
   */
  phaseRefusals?: { back: string; skip: string; notNow: string };
  /**
   * The name of a card of the learner's whose menu, while it is in their
   * territory, has "Search Reserve": it opens their Reserve window, as a press
   * on the pile does, on every step (lesson 7's Storehouse: Tim, 12/09). Only
   * in a lesson that deals the learner a Reserve. Not a card ability: real
   * cards share the name, so nothing goes in the CARD_ABILITIES registry.
   */
  reserveSearchCard?: string;
}

// ---------------------------------------------------------------------------
// The table, as the runner sees it
// ---------------------------------------------------------------------------

export interface TableCard {
  /** The card row's id, as a string. */
  id: string;
  name: string;
  /** The seat the card was dealt to (the row's `originalOwnerId`). Never changes. */
  homeSeat: Seat;
  /** The seat that owns the card now. A rescued soul belongs to its rescuer. */
  ownerSeat: Seat;
  zone: string;
  /** Order within a pile. In a deck, the lowest index is the top card. */
  zoneIndex: number;
  /** Owner-local position, 0 to 1. Null when the row's position is blank. */
  posX: number | null;
  posY: number | null;
  /** The note written on the card ("Negated"), or '' for none. */
  note: string;
  /**
   * While the card is in battle: the zone it entered from, and its position
   * there if it had one. '' and nulls anywhere else.
   */
  originZone: string;
  originPosX: number | null;
  originPosY: number | null;
  /**
   * The id of the card this one is attached to (a weapon on its warrior), or
   * '' for none. Left out by a table that has no attachments.
   */
  attachedTo?: string;
  /** The card lies face down. Absent means face up. */
  isFlipped?: boolean;
}

/**
 * A plain snapshot of one game. Build it from a single consistent read of the
 * client cache: a snapshot that mixes rows from before and after one server
 * transaction can make the runner undo a legitimate move.
 */
/** A request row: an ask for Action Priority, or to look through a deck. */
export interface TableRequest {
  id: string;
  /** 'action-priority', or 'deck' for a look through the other seat's deck. */
  zone: string;
  /** '' for a look or an ask; the action's name for one that acts (lesson 3's discard). */
  action: string;
  status: 'pending' | 'approved';
  /** The seat that asked. */
  fromSeat: Seat;
}

export interface TableSnapshot {
  cards: TableCard[];
  /** The game's request rows. Left out by a table that has none. */
  requests?: TableRequest[];
  turnSeat: Seat;
  phase: string;
  battleState: '' | 'active' | 'awaiting-soul';
  /**
   * A card's width as a fraction of the battle zone's width, the same value
   * the table gives `battleSideOf`. 0 is fine when the layout is not known.
   */
  battleCardRelW: number;
  /** A card's height as a fraction of the battle zone's height. 0 is fine when the layout is not known. */
  battleCardRelH: number;
}
