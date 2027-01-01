/** A game of the rules engine, as the rows the online table draws. */

import { Identity, Timestamp } from 'spacetimedb';
import { CARDS } from '@/lib/cards/lookup';
import type { CardInstance, Game, GameAction, Player as PlayerRow } from '@/lib/spacetimedb/module_bindings/types';
import { STARTER_CARDS } from '@/lib/battleRules/cards';
import { defOf, isCharacter, type Card, type Player } from '@/lib/battleRules/engine';
import type { GameState } from '@/lib/battleRules/game';
import { acrossTheTable, enhancementPlace, freeBattleSlot, type BattleRowCard } from '@/app/learn/runner/battleSlots';

export const GAME_ID = 1n;
export const playerId = (seat: Player) => BigInt(seat + 1);
/** Row ids start at 1: 0 means "no card" to the table. */
export const rowId = (card: number) => BigInt(card + 1);
export const cardOfRow = (id: bigint | string) => Number(id) - 1;

export interface Spot { posX: string; posY: string }

/** A card the person has dropped somewhere while a second pick is still to come. */
export interface Pending extends Spot { card: number; zone: 'battle' | 'territory' }

const ZONES: Partial<Record<Card['zone'], string>> = {
  hand: 'hand', territory: 'territory', pile: 'territory', battle: 'battle', deck: 'deck', reserve: 'reserve',
  // Dominants are played in a territory.
  played: 'territory',
  discard: 'discard', bondage: 'land-of-bondage', redeemed: 'land-of-redemption',
};

/** Where a Dominant lies while its ability goes on: past the characters, which start at the left. */
const PLAYED_SPOT: Spot = { posX: '0.62', posY: '0.08' };

const PHASES = { draw: 'draw', preparation: 'preparation', attack: 'battle', battle: 'battle', discard: 'discard', over: 'discard' } as const;

const catalog = new Map(CARDS.filter((c) => c.set === 'K' || c.set === 'L').map((c) => [`${c.set}|${c.imgFile}`, c]));

/** Where each card in battle goes: characters in a row from the middle out, Enhancements on the first of them, each a little to the right. */
function battleSpots(s: GameState, card: { w: number; h: number }, apart: boolean): Map<number, Spot> {
  const cardRelW = card.w;
  const spots = new Map<number, Spot>();
  /** A card is placed by its owner's coordinates: a borrowed Hero, fighting for the other side, is across from there. */
  const place = (c: Card, at: { x: number; y: number }) => {
    const { x, y } = c.owner === c.side ? at : acrossTheTable(at, card.w, card.h);
    spots.set(c.id, { posX: String(x), posY: String(y) });
  };
  for (const side of [0, 1] as const) {
    if (apart) {
      const all = s.cards.filter((c) => c.zone === 'battle' && c.side === side).sort((a, b) => a.movedAt - b.movedAt || a.id - b.id);
      const [first, ...rest] = all.filter(isCharacter);
      const loose = all.filter((c) => !isCharacter(c) && c.equippedTo === undefined);
      const withWeapon = (c: Card) => [c, ...all.filter((w) => w.equippedTo === c.id)];
      const row = [...(first ? withWeapon(first) : []), ...loose, ...rest.flatMap(withWeapon)];
      const width = cardRelW || 0.08;
      // Closer together, and nearer the middle, only when they would not fit.
      const start = Math.max(0.51, Math.min(0.6, 0.99 - width - width * 1.1 * (row.length - 1)));
      const step = row.length > 1 ? Math.min(width * 1.1, (0.99 - width - start) / (row.length - 1)) : 0;
      row.forEach((c, i) => {
        const n = side === 1 ? row.length - 1 - i : i;
        place(c, { x: Number((start + n * step).toFixed(4)), y: freeBattleSlot([], cardRelW).y });
      });
      continue;
    }
    const cards = s.cards.filter((c) => c.zone === 'battle' && c.side === side && c.equippedTo === undefined)
      .sort((a, b) => a.movedAt - b.movedAt || a.id - b.id);
    const row: BattleRowCard[] = [];
    for (const c of [...cards.filter(isCharacter), ...cards.filter((x) => !isCharacter(x))]) {
      const character = isCharacter(c);
      const at = character || row.length === 0
        ? freeBattleSlot(row.map((r) => r.x), cardRelW)
        : enhancementPlace(row[0], row, cardRelW);
      row.push({ id: String(c.id), ...at, character });
    }
    // The computer's side of the table is mirrored, but its cards are read from left to right too:
    // the first character and the Enhancements on it change places end for end.
    const pile = side === 1 ? row.filter((r, i) => i === 0 || !r.character) : [];
    const ends = pile.length > 0 ? Math.min(...pile.map((r) => r.x)) + Math.max(...pile.map((r) => r.x)) : 0;
    for (const r of row) {
      const at = { x: pile.includes(r) ? Number((ends - r.x).toFixed(4)) : r.x, y: r.y };
      const c = s.cards[Number(r.id)];
      place(c, at);
      // A weapon is drawn on its bearer, but the table counts it on the side where it lies.
      for (const w of s.cards) if (w.equippedTo === c.id && w.zone === 'battle') place(w, at);
    }
  }
  return spots;
}

/** The cards that negate this one now: a negate that is itself negated does not count. */
export const negaters = (s: GameState, id: number) => (s.cards[id].negated ? [...new Set(s.cards[id].negatedBy)].filter((n) => !s.cards[n].negated) : []);

/** The note to read on a negated card. The table's own stamp has room for one word only. */
export function negatedNote(s: GameState, id: number): string {
  const names = negaters(s, id).map((n) => s.cards[n].name);
  return names.length > 0 ? `Negated by ${names.join(' and ')}` : 'Negated';
}

/** When a card was seen going into the computer's hand, and which move that was. */
export interface Reveal { at: number; movedAt: number }
/** As long as in an online game (AUTO_REVEAL_HAND_MICROS). */
export const REVEAL_MS = 10_000;
const isRevealed = (c: Card, reveal?: Reveal): reveal is Reveal => c.zone === 'hand' && reveal?.movedAt === c.movedAt;

/**
 * `apart`: the cards in battle lie side by side, weapons too, so that one can be picked.
 * `stamped`: the cards that show as negated, while what changes that is still on its way.
 */
export function cardRows(s: GameState, territory: ReadonlyMap<number, Spot>, card = { w: 0, h: 0 }, pending?: Pending | null, apart = false, reveals?: ReadonlyMap<number, Reveal>, stamped?: ReadonlySet<number>): CardInstance[] {
  const battle = battleSpots(s, card, apart);
  const deckOrder = new Map(s.decks.flatMap((ids) => ids.map((id, i): [number, number] => [id, i])));
  const last = [...s.cards].sort((a, b) => a.movedAt - b.movedAt || a.id - b.id);
  const order = new Map(last.map((c, i) => [c.id, i]));
  return s.cards.flatMap((c): CardInstance[] => {
    const held = pending?.card === c.id ? pending : null;
    const zone = held?.zone ?? ZONES[c.zone];
    if (!zone) return [];
    const def = defOf(c);
    const reveal = reveals?.get(c.id);
    const data = catalog.get(`${c.deck}|${def.imgFile}`)!;
    const spot = held ?? (c.zone === 'played' ? PLAYED_SPOT : c.zone === 'battle' ? battle.get(c.id) : zone === 'territory' ? territory.get(c.id) : undefined);
    // An Enhancement good and evil may use has two sets of numbers: the table adds up the ones in use.
    const inUse = c.zone === 'battle' ? (c.side === s.active ? def.good : def.evil).map(String) : [data.strength, data.toughness];
    return [{
      cardName: data.name, cardSet: data.set, cardImgFile: data.imgFile, cardType: data.type, brigade: data.brigade,
      strength: inUse[0], toughness: inUse[1], alignment: data.alignment, identifier: data.identifier,
      specialAbility: data.specialAbility, reference: data.reference,
      id: rowId(c.id),
      gameId: GAME_ID,
      ownerId: playerId(c.zone === 'redeemed' ? c.side : c.owner),
      originalOwnerId: playerId(c.owner),
      zone,
      // One just put down lies on top, though the rules have not moved it yet.
      zoneIndex: BigInt(held ? s.cards.length : c.zone === 'deck' ? deckOrder.get(c.id) ?? 0 : order.get(c.id)!),
      posX: spot?.posX ?? '',
      posY: spot?.posY ?? '',
      isMeek: false,
      isFlipped: c.zone === 'pile',
      notes: (stamped ? stamped.has(c.id) : c.negated) && (c.zone === 'battle' || c.zone === 'territory' || c.zone === 'bondage') ? 'Negated' : '',
      equippedToInstanceId: c.equippedTo !== undefined && ((c.zone === 'battle' && !apart) || c.zone === 'territory') ? rowId(c.equippedTo) : 0n,
      isSoulDeckOrigin: false,
      isToken: false,
      revealExpiresAt: isRevealed(c, reveal) ? Timestamp.fromDate(new Date(reveal.at + REVEAL_MS)) : undefined,
      revealStartedAt: isRevealed(c, reveal) ? Timestamp.fromDate(new Date(reveal.at)) : undefined,
      originZone: '', originPosX: '', originPosY: '',
      outlineColor: '', imitatingName: '', isRotated: false,
    }];
  });
}

const STARTED = Timestamp.fromDate(new Date(0));

/** `giveUp`: the end of a lost battle has been seen, so the window to choose a Lost Soul may open. `opened`: the person opened the battle to drop a Hero in it, before there is one. */
export function gameRow(s: GameState, opened = false, giveUp = true): Partial<Game> {
  const fighting = opened || s.game.stage === 'battle';
  // The choice of who goes first comes before the game, as online.
  const rolling = s.decision?.kind === 'first';
  return {
    id: GAME_ID, code: 'AI', status: rolling ? 'pregame' : 'playing', format: 'Type 1',
    currentTurn: BigInt(s.active), currentPhase: opened ? 'battle' : PHASES[s.game.stage], turnNumber: BigInt(s.game.turn),
    battleState: !fighting ? '' : giveUp && s.decision?.kind === 'surrender' ? 'awaiting-soul' : 'active',
    battleAttackerSeat: fighting ? String(s.active) : '',
    lastBattlePlayBySeat: '',
    rngCounter: 0n, lastDiceRoll: '', createdAt: STARTED, createdBy: new Identity(1n), isPublic: false,
    pregamePhase: rolling ? 'rolling' : '', rollWinner: rolling ? String(s.decision!.player) : '',
    rollResult0: BigInt(s.game.roll?.[0] ?? 0), rollResult1: BigInt(s.game.roll?.[1] ?? 0), choosingDeadlineMicros: 0n, pregameReady0: false, pregameReady1: false,
    rematchRequestedBy: '', disconnectTimeoutFired: false,
    playingStartedAtMicros: 0n, pauseRequestedBy: '', pauseRequestType: '', pauseStartedAtMicros: 0n, totalPausedMicros: 0n,
  };
}

export function playerRows(me: Player): Partial<PlayerRow>[] {
  return ([0, 1] as const).map((seat) => ({
    id: playerId(seat), gameId: GAME_ID, identity: new Identity(BigInt(seat === me ? 1 : 2)), seat: BigInt(seat),
    deckId: '', displayName: seat === me ? 'You' : 'Computer', paragon: '', supabaseUserId: '', isConnected: true,
    autoRouteLostSouls: true, handRevealed: false, pendingDeckData: '', revealedCards: '', reserveRevealed: false,
    handRevealSnapshot: '', shareHandWithSpectators: false, topDeckRevealed: false, keepOneUndo: '', blockOpponentOrganize: true,
  }));
}

/** Rows that say: one person sits here, and the far seat is played for them (as in a lesson). */
export const seatRows = (me: Player) => ({
  soloGame: [{ gameId: GAME_ID, activeSeat: BigInt(me) }],
  lessonGame: [{ gameId: GAME_ID, learnerSeat: BigInt(me), lessonId: '' }],
});

// ─── The log ────────────────────────────────────────────────────────

const NOT_REGULAR: Record<string, string> = { goes: 'go', does: 'do', has: 'have', passes: 'pass', is: 'are' };

/** The engine's line in the words of the person playing: "You draw 3", "The computer attacks with …". */
export function retell(line: string, names: readonly [string, string], me: Player): string {
  const mine = names[me];
  const theirs = names[me === 0 ? 1 : 0];
  let out = line.replaceAll(theirs, 'The computer').replaceAll(theirs.replace(/^The/, 'the'), 'the computer');
  out = out.replace(new RegExp(`${mine} (\\w+)`), (_, verb: string) => `You ${NOT_REGULAR[verb] ?? verb.replace(/s$/, '')}`);
  out = out
    .replace(/^(You draw .*), puts it in play and draws again\.$/, '$1, put it in play and draw again.')
    .replace(/^Turn (\d+): (.*)\.$/, (_, n: string, who: string) => `Turn ${n}: ${who === mine ? 'your' : 'the computer’s'} turn.`)
    .replace(/look at a hand/, 'look at opponent’s hand')
    .replace(/look at opponent’s/, out.includes('lets the computer') ? 'look at your' : 'look at the computer’s');
  return out.replaceAll(mine, 'You').replaceAll(mine.replace(/^The/, 'the'), 'you').replace(/\b([Yy])ou’s\b/g, '$1our')
    // Make Bricks!
    .replace(/!\.$/, '!');
}

/** The computer has just scored with a card alone: told whatever else is going on. */
export const SCORED = 'The computer plays Son of God and rescues a Lost Soul.';

/** What happened since line `from` of the log, for the panel. `borrowed`: the person's own characters, fighting for the computer. */
export function newsOf(log: string[], from: number, names: readonly [string, string], me: Player, borrowed: string[] = []): string[] {
  const fresh = log.slice(from);
  // Which Lost Soul it rescues can be a move of its own: who played it was told a move earlier.
  const played = fresh[0]?.startsWith('Son of God negates ') ? log.slice(0, from).findLast((l) => l.endsWith(' plays Son of God.')) : undefined;
  return condense([...(played ? [played] : []), ...fresh].map((l) => retell(l.trim(), names, me))).map((l) => {
    const [who, whom] = l.split(' brings in ');
    return whom ? `${who} brings in ${borrowed.reduce((text, name) => text.replace(name, `${name} from your territory`), whom)}` : l;
  });
}

/** How long what the computer did stays up before it does the next thing: a card put down is seen at a glance, a play is read. `lines` as the panel shows them. */
export const holdFor = (lines: string[]) =>
  lines.every((l) => / (puts|equips|passes|draws) /.test(l) || / (pass|passes|turn)\.$/.test(l)) ? 1000 : Math.min(1500 + 600 * lines.length, 3800);

/** Told lines for the panel: Lost Souls drawn one after another are one piece of news, and so are the cards one card removes. */
export function condense(lines: string[]): string[] {
  const out: string[] = [];
  let run: { who: string; count: number } | null = null;
  for (const line of lines) {
    const who: string | undefined = line.match(/^(You|The computer) draws? Lost Soul .* in play and draws? again\.$/)?.[1];
    if (who && run?.who === who) {
      run.count++;
      out[out.length - 1] = `${who} ${who === 'You' ? 'draw' : 'draws'} ${run.count} Lost Souls and ${who === 'You' ? 'put' : 'puts'} them in play.`;
      continue;
    }
    run = who ? { who, count: 1 } : null;
    const played = (out.at(-1) ?? '').match(/^(?:You play|The computer plays) (.+)\.$/)?.[1];
    if (played && line.startsWith(`${played} negates `)) {
      out[out.length - 1] = `${out.at(-1)!.slice(0, -1)}, which negates ${line.slice(`${played} negates `.length)}`;
      continue;
    }
    const saved = (out.at(-1) ?? '').match(/^(You play|The computer plays) Son of God, which negates (.+)\.$/);
    if (saved && line === `${saved[2]} is rescued.`) {
      out[out.length - 1] = `${saved[1]} Son of God and ${saved[1] === 'You play' ? 'rescue' : 'rescues'} a Lost Soul.`;
      continue;
    }
    const [here, there] = [line, out.at(-1) ?? ''].map((l) => l.match(/^(.+) (?:goes|go) back to (.+)\.$/));
    if (here && there && here[2] === there[2] && ![here, there].some((m) => m[1].includes(' drawn with '))) {
      out[out.length - 1] = `${there[1].replace(' and ', ', ')} and ${here[1]} go back to ${here[2]}.`;
      continue;
    }
    const [now, was] = [line, out.at(-1) ?? ''].map((l) => l.match(/^(.+? (?:discards|underdecks|bounces|shuffles|withdraws)) (.+?)((?: into deck| to hand| to territory)?)\.$/));
    if (now && was && now[1] === was[1] && now[3] === was[3]) {
      out[out.length - 1] = `${was[1]} ${was[2].replace(' and ', ', ')} and ${now[2]}${now[3]}.`;
      continue;
    }
    out.push(line);
  }
  return out;
}

/** The cards named in a line, in that order. Looked for longest name first, so no name is found inside another. */
const cardNames = STARTER_CARDS.map((c) => ({ name: c.name, img: c.imgFile })).sort((a, b) => b.name.length - a.name.length);
export const cardsIn = (line: string) => {
  let rest = line;
  return cardNames.filter(({ name }) => {
    if (!rest.includes(name)) return false;
    rest = rest.replaceAll(name, '');
    return true;
  }).sort((a, b) => line.indexOf(a.name) - line.indexOf(b.name));
};

/** When a log line was first seen, and in which phase. */
export interface Seen { at: Timestamp; phase: string }

/** The log as rows of the table's own Log panel. */
export function logRows(s: GameState, me: Player, seen: Seen[]): GameAction[] {
  while (seen.length < s.log.length) seen.push({ at: Timestamp.now(), phase: PHASES[s.game.stage] });
  let turn = 1;
  return s.log.map((line, i) => {
    turn = Number(line.match(/^Turn (\d+):/)?.[1] ?? turn);
    return {
      id: BigInt(i + 1), gameId: GAME_ID, playerId: playerId(me), actionType: 'STORY',
      payload: JSON.stringify({ text: retell(line, s.names, me), cards: cardsIn(line) }),
      turnNumber: BigInt(turn), phase: seen[i].phase, timestamp: seen[i].at,
    };
  });
}
