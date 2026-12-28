// Test helper: watches a lesson being played and checks each battle against the
// AI opponent's rules engine (lib/battleRules).
//
// A lesson writes down what every card does, and the script or the learner
// moves the cards. The engine works out the same thing from the cards alone.
// So when a battle opens, the same battle is set up in the engine from the
// table as it was, and from there it looks for legal moves that lead to what
// the table shows. A battle whose end the engine cannot reach has a move in it
// that the rules do not allow, or leaves out one that they require: the wrong
// character discarded, a card nobody could play, a Hero who should have gone
// home.
//
// The table may pass through arrangements the engine never stops at (a card's
// cost paid, its effect still to be acted out). Those are passed over: only the
// end of a battle has to match, and every arrangement that does match on the
// way narrows what can come after it.
//
// The engine knows a lesson card once its ability is in abilities.ts. A battle
// where a card it does not know could matter is reported as `unknown`, with the
// cards, and not as checked.

import { knowsAbility } from '@/lib/battleRules/abilities';
import { addLessonCards } from '@/lib/battleRules/cards';
import { createBattle, play, type BattleState, type SideSetup, type Zone } from '@/lib/battleRules/engine';
import generated from '../../lessons/beginnings.generated.json';
import type { Seat } from '../../lessons/types';
import type { RunnerOutput } from '../lessonRunner';
import type { ModelCard, TableModel } from '../tableModel';
import { battleRow } from './playLesson';

// Lessons 1 to 4 play another printing of Son of God. The rules tell cards
// apart by name, so they have the one every later lesson plays.
addLessonCards(generated.filter((row) => row.key !== 'son-of-god'));

export interface CheckedBattle {
  /** The step on when the first card entered the battle. */
  step: string;
  attacker: Seat;
  result: 'legal' | 'illegal' | 'unknown';
  /** For `illegal`, where the table ended up; for `unknown`, the cards the engine does not know. */
  why: string[];
}

/** More than any lesson battle needs; past it the search is lost, not the script. */
const MOST_STATES = 4000;

const ZONES: Record<string, Zone> = {
  hand: 'hand', territory: 'territory', battle: 'battle', deck: 'deck', reserve: 'reserve', discard: 'discard',
  'land-of-bondage': 'bondage', 'land-of-redemption': 'redeemed',
};

type Row = Pick<ModelCard, 'def' | 'homeSeat' | 'ownerSeat' | 'zone' | 'zoneIndex' | 'attachedTo' | 'id'> & { side: Seat };

/** Names are unique among the cards dealt to a seat. */
const keyOf = (c: Row) => `${c.homeSeat}:${c.def.name}`;
const known = (c: Row) => c.def.cardSet === 'Lesson' && c.def.key !== 'son-of-god' && knowsAbility(c.def.ability);

function rowsOf(model: TableModel): Row[] {
  const mine = new Set(battleRow(model, 0).map((c) => c.id));
  return model.cards().map((c) => ({
    def: c.def, homeSeat: c.homeSeat, ownerSeat: c.ownerSeat, zone: c.zone, zoneIndex: c.zoneIndex, attachedTo: c.attachedTo, id: c.id,
    // A weapon tucked behind its warrior is not in a row of its own.
    side: c.zone !== 'battle' || c.attachedTo !== '' ? c.ownerSeat : mine.has(c.id) ? 0 : 1,
  }));
}

/** Where every card is, in words both the table and the engine can say. */
type Places = Map<string, string>;
const place = (zone: Zone, side: Seat) => (zone === 'battle' || zone === 'redeemed' ? `${zone} ${side}` : zone);
const placesOf = (rows: Row[]): Places => new Map(rows.map((c) => [keyOf(c), place(ZONES[c.zone], c.side)]));

function enginePlaces(s: BattleState, attacker: Seat): Places {
  // The engine's player 0 is the attacker, whichever seat that is.
  const seat = (p: 0 | 1): Seat => (attacker === 0 ? p : p === 0 ? 1 : 0);
  return new Map(s.cards.filter((c) => c.zone !== 'past').map((c) => [`${seat(c.owner)}:${c.name}`, place(c.zone, seat(c.side))]));
}

const same = (a: Places, b: Places) => [...a].every(([k, v]) => b.get(k) === v);
const textOf = (p: Places) => [...p].map(([k, v]) => `${k}=${v}`).sort().join('|');

function setup(rows: Row[], seat: Seat): SideSetup {
  const mine = rows.filter((c) => c.homeSeat === seat && known(c)).sort((a, b) => a.zoneIndex - b.zoneIndex);
  const tag = (c: Row) => `${c.def.name}|B`;
  const zone = (z: string) => mine.filter((c) => c.zone === z).map(tag);
  return {
    hand: zone('hand'), deck: zone('deck'), reserve: zone('reserve'), discard: zone('discard'), bondage: zone('land-of-bondage'),
    territory: mine.filter((c) => c.zone === 'territory' && c.attachedTo === '').map((c) => {
      const weapon = mine.find((w) => w.attachedTo === c.id);
      return weapon ? `${tag(c)} + ${tag(weapon)}` : tag(c);
    }),
  };
}

/** Every state legal moves lead to from `from` where the cards lie as in `target`. */
function reach(from: BattleState[], target: Places, attacker: Seat): BattleState[] {
  const found: BattleState[] = [];
  const seen = new Set<string>();
  let queue = from.map((s) => ({ s, start: enginePlaces(s, attacker) }));
  while (queue.length > 0) {
    const next: typeof queue = [];
    for (const { s, start } of queue) {
      const now = enginePlaces(s, attacker);
      const id = [textOf(now), s.phase, s.decision?.kind, s.decision?.player, s.decision?.source, s.dominantOffers, s.passes, s.lastPlay, JSON.stringify(s.tasks)].join('#');
      if (seen.has(id)) continue;
      seen.add(id);
      if (seen.size > MOST_STATES) throw new Error(`More than ${MOST_STATES} ways to play this battle: ${s.log.join(' / ')}`);
      if (same(target, now)) found.push(s);
      // A card that is neither where it was, nor where it ends up, nor being played, is on another road.
      const astray = [...target].some(([k, end]) => {
        const at = now.get(k)!;
        return at !== end && at !== start.get(k) && !at.startsWith('battle') && at !== 'played';
      });
      if (astray) continue;
      s.decision?.options.forEach((_, i) => next.push({ s: play(s, i), start }));
    }
    queue = next;
  }
  return found;
}

export function withRulesCheck(model: TableModel) {
  const battles: CheckedBattle[] = [];
  let before: Row[] = [];
  let open: null | {
    battle: CheckedBattle;
    unknown: Set<string>;
    states: BattleState[];
    /** Every arrangement matched so far: a rewind puts the table back to one of them. */
    matched: Map<string, BattleState[]>;
    start: Places;
    /** The cards the engine was given: not the souls already rescued, nor any it does not know. */
    inEngine: ReadonlyMap<string, string>;
  } = null;

  /** Pass every answer of the runner's here (playLesson's `onOutput`). */
  function see(out: RunnerOutput) {
    const rows = rowsOf(model);
    const inBattle = rows.some((c) => c.zone === 'battle');
    if (!open) {
      if (!inBattle) {
        before = rows;
        return;
      }
      const attacker = model.battleAttackerSeat()!;
      const battle: CheckedBattle = { step: out.stepId ?? '', attacker, result: 'unknown', why: [] };
      battles.push(battle);
      // A character the engine does not know matters only once it moves; anything else in play is already working.
      const unknown = new Set(before
        .filter((c) => !known(c) && ['territory', 'land-of-bondage'].includes(c.zone) && c.def.type !== 'Hero' && c.def.type !== 'Evil Character')
        .map((c) => c.def.name));
      open = { battle, unknown, states: [], matched: new Map(), start: placesOf(before), inEngine: new Map() };
    }

    const now = placesOf(rows);
    for (const c of rows) if (!known(c) && now.get(keyOf(c)) !== open.start.get(keyOf(c))) open.unknown.add(c.def.name);
    if (open.unknown.size === 0) {
      const { attacker } = open.battle;
      if (open.states.length === 0) {
        const first = createBattle(setup(before, attacker), setup(before, attacker === 0 ? 1 : 0));
        open.states = [first];
        open.inEngine = enginePlaces(first, attacker);
      }
      const target: Places = new Map([...now].filter(([k]) => open!.inEngine.has(k)));
      const key = textOf(target);
      const states = open.matched.get(key) ?? reach(open.states, target, attacker);
      if (states.length > 0) {
        open.matched.set(key, states);
        open.states = states;
      }
      if (!inBattle && model.snapshot().battleState === '') {
        const ended = states.some((s) => s.phase === 'done');
        open.battle.result = ended ? 'legal' : 'illegal';
        if (!ended) {
          const moved = [...target].filter(([k, v]) => open!.start.get(k) !== v).map(([k, v]) => `${k.slice(2)}: ${v}`);
          open.battle.why = [`at ${out.stepId}: ${moved.join(', ') || 'nothing moved'}`];
        }
      }
    } else {
      open.battle.why = [...open.unknown].sort();
    }
    if (!inBattle && model.snapshot().battleState === '') {
      open = null;
      before = rows;
    }
  }

  return { see, battles };
}
