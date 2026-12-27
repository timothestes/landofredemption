/**
 * The rules engine lists every legal move, one for each combination of cards.
 * A person decides one thing at a time: which card, then what to do with it.
 * This turns the one into the other.
 */

import { isCharacter, type Decision, type Player } from '@/lib/battleRules/engine';
import { soulsRescuedBy, type GameState } from '@/lib/battleRules/game';
import { advanceTable, type Table } from './offers';

export interface Choice {
  label: string;
  /** The cards it is about, in the order they are picked. */
  cards: number[];
  /** Where dropping the first card means this choice. */
  to: ('battle' | 'territory' | 'discard')[];
  /** The table after making it. */
  play: () => Table;
}

export interface Question {
  /** It is the computer's move: only a Dominant can be played, and nothing is asked. */
  waiting?: true;
  /** The card asking, when an ability asks. */
  source?: string;
  /** Its ability, or who is asking for what. */
  about?: string;
  ask: string;
  choices: Choice[];
  /** Not worth a ring round every card: only offered when the card is dragged. */
  quiet: Choice[];
}

const HAND_LIMIT = 8;

/** Everything the person can do now, or null when that is nothing. */
export function questionFor(table: Table, me: Player): Question | null {
  const { state: s, held, autoPass } = table;
  const d = s.decision;
  if (!d) return null;
  const from = (t: Table, decision: Decision, kind = decision.kind): Choice[] =>
    decision.options.map((o, i) => ({ label: o.label, cards: o.cards, to: dropsFor(kind, o.label), play: () => advanceTable(t, i, me) }));
  // A Dominant may be played before anything else happens, also while the computer thinks.
  const dominants = held?.decision ? from({ state: held, autoPass }, held.decision).slice(0, -1) : [];
  if (d.player !== me) return dominants.length > 0 ? { waiting: true, ask: '', choices: dominants, quiet: [] } : null;
  let choices = from(table, d);
  const quiet: Choice[] = [];
  let ask = '';
  let about: string | undefined;
  let source: string | undefined;

  switch (d.kind) {
    case 'turn': {
      if (s.game.stage === 'preparation') {
        // "Go to battle" and then "Attack with …" are one thing to a person.
        const ahead = choices.at(-1)!.play();
        const attack = ahead.state.decision;
        choices = choices.slice(0, -1);
        if (attack?.kind === 'attack' && attack.player === me) {
          const attacks = from(ahead, attack);
          ask = choices.length > 0 ? 'Put a Hero into battle to attack, or put cards down first.' : 'Put a Hero into battle to attack.';
          choices.push(...attacks.slice(0, -1), { ...attacks.at(-1)!, label: 'Skip the battle' });
        } else {
          ask = 'You have no Hero to attack with. You can still put cards down.';
          choices.push({ label: 'Skip the battle', cards: [], to: [], play: () => ahead });
        }
        about = 'Your turn';
      } else {
        const over = s.cards.filter((c) => c.owner === me && c.zone === 'hand').length - HAND_LIMIT;
        const isDiscard = (c: Choice) => c.label.startsWith('Discard ');
        if (over <= 0) {
          quiet.push(...choices.filter(isDiscard));
          choices = choices.filter((c) => !isDiscard(c));
        }
        about = 'Before your turn ends';
        ask = over > 0
          ? `Your hand is over ${HAND_LIMIT} cards. Put down or discard ${over} more.`
          : choices.length > 1 ? 'Put more cards down, or end your turn.' : 'Nothing left to put down.';
      }
      break;
    }
    case 'attack':
      about = 'Your turn';
      ask = 'Put a Hero into battle to attack.';
      break;
    case 'block':
      about = 'The computer is attacking';
      ask = choices.length > 1 ? 'Put an Evil Character into battle to block.' : 'You have no Evil Character to block with.';
      break;
    case 'initiative': {
      const losing = d.prompt.startsWith('You are losing');
      about = losing ? 'You’re losing, so you have initiative' : 'You have initiative';
      ask = choices.length > 1 ? 'Play an Enhancement, or pass.' : 'You have no Enhancement to play.';
      if (losing) {
        const cost = costOfPassing(s, choices.at(-1)!.play().state, me);
        ask = choices.length > 1 ? `Play an Enhancement, or ${cost}.` : `You have no Enhancement to play${cost.startsWith('lose') ? `, so you ${cost}` : ''}.`;
      }
      choices = choices.map((c) => (c.label === 'Pass' && losing ? { ...c, label: 'Let the battle end' } : c));
      break;
    }
    case 'dominant':
      about = 'Before the battle goes on';
      ask = 'You may play a Dominant.';
      break;
    case 'surrender':
      ask = d.prompt;
      break;
    default: {
      // "Card name: what its ability says", or a sentence of its own.
      const split = d.prompt.match(/^((?:Lost Soul(?: "[^"]*")? \[[^\]]*\])|[^:]+): (.*)$/);
      source = split?.[1];
      about = split?.[2] ?? d.prompt;
      ask = '';
    }
  }
  return { source, about, ask, choices: [...dominants, ...choices], quiet };
}

/** What letting a lost battle end costs: "lose Egyptian Archer and a Lost Soul". */
function costOfPassing(before: GameState, after: GameState, me: Player): string {
  const them = me === 0 ? 1 : 0;
  const lost = before.cards.filter((c) => c.owner === me && c.zone === 'battle' && isCharacter(c) && after.cards[c.id].zone === 'discard');
  const soul = (after.decision?.kind === 'surrender' && after.decision.player === me) || soulsRescuedBy(after, them) > soulsRescuedBy(before, them);
  const cost = [
    ...(lost.length > 0 ? [lost.length === 1 ? lost[0].name : `your ${lost.length} characters`] : []),
    ...(soul ? ['a Lost Soul'] : []),
  ];
  return cost.length > 0 ? `lose ${cost.join(' and ')}` : 'let the battle end';
}

function dropsFor(kind: Decision['kind'], label: string): Choice['to'] {
  if (kind === 'attack' || kind === 'block' || kind === 'initiative' || kind === 'specialInitiative') return ['battle'];
  if (kind === 'dominant') return ['territory', 'battle'];
  if (kind === 'turn') return label.startsWith('Discard ') ? ['discard'] : ['territory'];
  if (kind === 'choice' && label.startsWith('Band to ')) return ['battle'];
  return [];
}

const startsWith = (cards: number[], picked: number[]) => picked.every((id, i) => cards[i] === id);

export interface Step {
  /** Cards that can be picked next. */
  cards: number[];
  /** What can be done with the cards picked so far. */
  ready: Choice[];
}

/** After picking these cards, what is left to pick and what can be done already. */
export function stepAfter(choices: Choice[], picked: number[]): Step {
  const live = choices.filter((c) => startsWith(c.cards, picked));
  return {
    cards: [...new Set(live.filter((c) => c.cards.length > picked.length).map((c) => c.cards[picked.length]))],
    ready: live.filter((c) => c.cards.length === picked.length),
  };
}

/** A move as an item of the card's own menu, which already has its name on top. */
export function menuLabel(s: GameState, label: string, card: number): string {
  const { name } = s.cards[card];
  const said = label.replaceAll('opponent’s', 'computer’s');
  if (said.startsWith('Exchange ') && said.includes(` with ${name}`)) return `${said.slice(0, said.indexOf(` with ${name}`))} for this`;
  if (/^Exchange .* with…$/.test(said)) return 'Exchange it for…';
  if (/^(Attack|Block) with /.test(said)) return said.split(' ')[0];
  if (said.startsWith('Band to ')) return 'Band into battle';
  if (/^Discard .* to add .* to battle$/.test(said)) return 'Add to battle';
  // What another card gives up or does to this one.
  if (/^(Equip|Discard|Underdeck) /.test(said) && / to (\w+ )?$/.test(said.slice(0, said.lastIndexOf(name)))) return `${said.slice(0, said.lastIndexOf(name))}this`;
  const at = said.lastIndexOf(name);
  if (at < 0) return said;
  const short = `${said.slice(0, at).trim()}${said.slice(at + name.length)}`.replace(' …', '…');
  // Where it is can be seen on the table.
  return /^(Put|Play) /.test(short) ? short : short.replace(/ (in|from)( a)? territory/, '');
}

/** What a card can do that needs another card picked: "Equip Goliath's Spear to…". */
export function furtherLabel(s: GameState, choices: Choice[], picked: number[]): string {
  const next = choices.find((c) => startsWith(c.cards, picked) && c.cards.length > picked.length)!;
  return `${next.label.slice(0, next.label.lastIndexOf(s.cards[next.cards[picked.length]].name)).trim()}…`;
}

/** "Choose a card to negate or bounce": the words of the moves themselves. */
export function askFor(s: GameState, choices: Choice[], picked: number[]): string {
  const live = choices.filter((c) => startsWith(c.cards, picked) && c.cards.length > picked.length);
  if (live.length === 0) return '';
  const first = live[0].label;
  const zone = (id: number) => s.cards[id].zone;
  const next = live.map((c) => c.cards[picked.length]);
  if (/^Exchange .* with .* from deck$/.test(first)) {
    return picked.length === 0 ? 'Choose a card from your hand to give up.' : 'Choose the card to take from your deck.';
  }
  if (/^Discard .* to add .* to battle$/.test(first)) {
    return picked.length === 0 ? 'Choose a Hero to discard.' : 'Choose the Evil Character to add to battle.';
  }
  if (/^Equip /.test(first) && picked.length > 0) return 'Choose who carries it.';
  if (/ from hand instead$/.test(live.at(-1)!.label)) return 'Choose which card to underdeck.';
  const verbs = [...new Set(live.map((c) => {
    const name = s.cards[c.cards[picked.length]].name;
    const before = c.label.slice(0, c.label.lastIndexOf(name) < 0 ? c.label.length : c.label.lastIndexOf(name)).trim();
    const last = before.match(/^(?:Discard|Underdeck) .+ to (\w+)$/)?.[1] ?? (/^(\w+) .+ to draw/.exec(c.label)?.[1] ?? before);
    return last.charAt(0).toLowerCase() + last.slice(1);
  }))];
  const where = new Set(next.map(zone));
  const only = where.size === 1 ? { deck: ' from the deck', reserve: ' from your Reserve', discard: ' from your discard pile' }[[...where][0] as 'deck'] ?? '' : '';
  return `Choose a card to ${verbs.join(' or ')}${only}.`;
}

export function result(s: GameState, me: Player): { title: string; detail: string } {
  const them = me === 0 ? 1 : 0;
  const detail = `${soulsRescuedBy(s, me)} Lost Souls to ${soulsRescuedBy(s, them)}${s.game.timeout ? '. The game reached its last turn' : ''}.`;
  return { title: s.game.winner === 'tie' ? 'It is a tie' : s.game.winner === me ? 'You win' : 'The computer wins', detail };
}
