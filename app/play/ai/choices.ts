/**
 * The rules engine lists every legal move, one for each combination of cards.
 * A person decides one thing at a time: which card, then what to do with it.
 * This turns the one into the other.
 */

import { charactersOf, defOf, isCharacter, isProtectedFromHeroes, reserveClosed, standing, type Decision, type Player } from '@/lib/battleRules/engine';
import { abilityOf } from '@/lib/battleRules/abilities';
import { playInSteps, soulsRescuedBy, type GameState } from '@/lib/battleRules/game';
import { advanceTable, isLosing, SAVES_BATTLE, type Table } from './offers';

export interface Choice {
  label: string;
  /** The cards it is about, in the order they are picked. */
  cards: number[];
  /** Where dropping the first card means this choice. */
  to: ('battle' | 'territory' | 'discard')[];
  /** What the person should know first: it would do nothing. */
  warn?: string;
  /** The table after making it. */
  play: () => Table;
}

export interface Question {
  /** It is the computer's move: only a Dominant can be played, and nothing is asked. */
  waiting?: true;
  /** The card asking, when an ability asks. */
  source?: number;
  /** Its ability, or what is going on. */
  about?: string;
  /** The card it is about when no ability asks: who attacks, or a Dominant in hand. */
  shown?: number;
  /** Cards whose abilities still wait for this one. */
  next?: number[];
  ask: string;
  choices: Choice[];
  /** Not worth a ring round every card: only offered when the card is dragged. */
  quiet: Choice[];
}

const HAND_LIMIT = 8;
const STOP_NAMES: Record<string, string> = { upkeep: 'Upkeep', preparation: 'Preparation', battle: 'Battle', discard: 'Discard', end: 'the end of its turn' };

/** Everything the person can do now, or null when that is nothing. */
export function questionFor(table: Table, me: Player): Question | null {
  const { state: s, held, autoPass, stops, stopped } = table;
  const d = s.decision;
  if (!d) return null;
  const from = (t: Table, decision: Decision, kind = decision.kind): Choice[] =>
    decision.options.map((o, i) => ({ label: o.label, cards: o.cards, to: dropsFor(kind, o.label), play: () => advanceTable(t, i, me) }));
  // A Dominant may be played before anything else happens, also while the computer thinks.
  const dominants = held?.decision ? from({ state: held, autoPass, stops }, held.decision).slice(0, -1) : [];
  const atStop = stopped && {
    about: `Your stop before ${STOP_NAMES[stopped]}`,
    ask: dominants.length > 0 || d.player === me ? 'Play a Dominant now, or let the computer go on.' : 'You have no Dominant to play now.',
    quiet: [],
  };
  if (atStop && d.player !== me) {
    return { ...atStop, choices: [...dominants, { label: 'Go on', cards: [], to: [], play: () => ({ ...table, stopped: undefined }) }] };
  }
  // Asked on a screen of its own, after the roll.
  if (d.kind === 'first') return null;
  if (d.player !== me) return dominants.length > 0 ? { waiting: true, ask: '', choices: dominants, quiet: [] } : null;
  let choices = from(table, d);
  const quiet: Choice[] = [];
  let ask = '';
  let about: string | undefined;
  let shown: number | undefined;

  switch (d.kind) {
    case 'turn': {
      if (s.game.stage === 'preparation') {
        // "Go to battle" and then "Attack with …" are one thing to a person.
        const ahead = choices.at(-1)!.play();
        const attack = ahead.state.decision;
        choices = choices.slice(0, -1);
        if (attack?.kind === 'attack' && attack.player === me) {
          const attacks = from(ahead, attack);
          ask = choices.length > 0 ? 'Attack with a Hero, or put cards down first.' : 'Put a Hero into battle to attack.';
          choices.push(...attacks.slice(0, -1), { ...attacks.at(-1)!, label: 'Skip the battle' });
        } else {
          ask = 'You have no Hero to attack with. You can still put cards down.';
          choices.push({ label: 'Skip the battle', cards: [], to: [], play: () => ahead });
        }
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
    case 'block': {
      const attackers = charactersOf(s, s.active);
      shown = attackers[0]?.id;
      about = attackers.length === 1 ? `The computer is attacking with ${attackers[0].name}` : `The computer is attacking with ${attackers.length} Heroes`;
      ask = choices.length > 1 ? 'Put an Evil Character into battle to block.' : 'You have no Evil Character to block with.';
      // Easy attacks then too, and not blocking is often the better answer.
      if (!s.cards.some((c) => c.zone === 'bondage' && c.owner === me)) ask = choices.length > 1 ? 'You have no Lost Soul to lose now, so you don’t have to block.' : `You have no Lost Soul to lose now. ${ask}`;
      break;
    }
    case 'initiative': {
      const losing = isLosing(s);
      about = losing
        ? shieldNote(s, me) ?? 'You’re losing, so you play next: you have initiative'
        : rescueAnyway(s, me) ?? `${standing(s).attackerBeaten ? 'Both sides would lose' : 'Nobody is losing'}, and the computer ${s.passes > 0 ? 'passed' : 'played last'}, so you play next`;
      ask = choices.length > 1 ? 'Play an Enhancement, or pass.' : `${nothingToPlay(s, me)}.`;
      if (losing) {
        const cost = costOfPassing(s, choices.at(-1)!.play().state, me);
        ask = choices.length > 1 ? `Play an Enhancement, or ${cost}.` : `${nothingToPlay(s, me)}${cost.startsWith('lose') ? `, so you ${cost}` : ''}.`;
      }
      choices = choices.map((c) => (c.cards.length > 0 ? { ...c, warn: protectedFrom(s, me, c) } : losing ? { ...c, label: 'Let the battle end' } : c));
      break;
    }
    case 'dominant': {
      if (atStop) return { ...atStop, choices: choices.map((c) => (c.cards.length > 0 ? c : { ...c, label: 'Go on' })) };
      const offered = [...new Set(choices.flatMap((c) => c.cards.slice(0, 1)))];
      // Son of God can be played too, but would not save the battle. A game saved earlier may ask about others.
      const saving = offered.filter((id) => SAVES_BATTLE.includes(s.cards[id].name));
      const named = saving.length > 0 ? saving : offered;
      shown = named[0];
      about = shieldNote(s, me)
        ?? rescueAnyway(s, me)
        ?? (standing(s).attackerBeaten !== standing(s).defenderBeaten ? 'You’re losing this battle' : standing(s).attackerBeaten ? 'Both sides would lose' : 'Nobody is losing');
      const after = withoutDominants(s);
      const ends = after.game.stage !== 'battle' || after.decision?.kind === 'surrender';
      ask = `Play ${named.map((id) => s.cards[id].name).join(' or ')} now, or ${ends ? costOfPassing(s, after, me) : 'let the battle go on'}?`;
      if (ends) choices = choices.map((c) => (c.cards.length > 0 ? c : { ...c, label: 'Let the battle end' }));
      break;
    }
    case 'keepWeapon':
      about = 'The battle is over. A warrior may keep a weapon you played.';
      break;
    case 'surrender':
      ask = d.prompt;
      break;
    default: {
      // "Card name: its ability", or a sentence of its own about what to do.
      const card = d.source === undefined ? undefined : s.cards[d.source];
      about = card ? defOf(card).text : d.prompt;
      // A card with two of them asks about the one that happened: "If put in play, … If your lone Exodus Hero attacks, …".
      const events = about.split(/(?<=\.) (?=If )/);
      if (events.length > 1) about = events[s.game.stage === 'battle' ? 1 : 0];
      const own = card && d.prompt.startsWith(`${card.name}: `) ? d.prompt.slice(card.name.length + 2) : d.prompt;
      ask = !card || own === defOf(card).text ? '' : own.charAt(0).toUpperCase() + own.slice(1);
      // Half of what the card offers is missing then, and nothing on the table says why.
      if (reserveClosed(s) && /(take|topdeck|underdeck|exchange) .*Reserve/i.test(about)) ask = `Nobody can use their Reserve in the first two turns. ${ask || askFor(s, choices, [])}`.trim();
      if (d.kind === 'specialInitiative') {
        const mine = charactersOf(s, me);
        const again = s.log.at(-2)?.trim().startsWith(`${s.cards[d.source!].name} works again`) ? 'It works again. ' : '';
        ask = `${again}Negate it, or lose ${mine.length === 1 ? mine[0].name : `all ${mine.length} characters`}.`;
        // The card that set this off is not finished: it also discards what is played now.
        const rest = s.tasks.find((t) => t.t === 'effects' && t.effects.some((e) => e.do === 'removeAll'));
        if (rest?.t === 'effects') ask += ` After that, ${s.cards[rest.card].name} goes on: “${defOf(s.cards[rest.card]).text.split(/(?<=\.) /).at(-1)}”`;
      }
    }
  }
  const waits = s.tasks.flatMap((t) => ((t.t === 'activate' || t.t === 'triggered') && t.card !== d.source && abilityOf(defOf(s.cards[t.card]).text)?.effects ? [t.card] : []));
  return { source: d.source, shown, next: [...new Set(waits.reverse())], about, ask, choices: [...dominants, ...choices], quiet };
}

/** "You have no good Green Enhancement to play": what it would take, as the hand may hold others. */
function nothingToPlay(s: GameState, me: Player): string {
  const brigades = [...new Set(charactersOf(s, me).flatMap((c) => defOf(c).brigades))];
  return `You have no ${s.active === me ? 'good' : 'evil'} ${brigades.join(' or ')} Enhancement to play`;
}

/** Both sides would fall, and that still rescues a Lost Soul: a tie is not a tie. */
function rescueAnyway(s: GameState, me: Player): string | undefined {
  const { attackerBeaten, defenderBeaten } = standing(s);
  if (!attackerBeaten || !defenderBeaten || !s.cards.some((c) => c.zone === 'bondage' && c.owner !== s.active)) return undefined;
  return `Both sides would lose, but ${s.active === me ? 'you still rescue' : 'the computer still rescues'} a Lost Soul`;
}

/** The numbers alone say the person's lone Hero wins, but the blocker is protected from it. */
function shieldNote(s: GameState, me: Player): string | undefined {
  const shield = s.active === me && standing(s).protectedOnly && charactersOf(s, me === 0 ? 1 : 0).find((c) => isProtectedFromHeroes(s, c));
  return shield ? `${shield.name} is protected: a Hero alone can’t beat it${standing(s).attackerBeaten ? ', and it beats you' : ''}` : undefined;
}

/** What an Enhancement would run into: "Goliath, Fear Bringer is protected from it". */
function protectedFrom(s: GameState, me: Player, c: Choice): string | undefined {
  const blockers = s.active === me ? charactersOf(s, me === 0 ? 1 : 0) : [];
  if (blockers.length > 0 && blockers.every((b) => isProtectedFromHeroes(s, b)) && /\b(bounce|discard|underdeck) an evil (card|character)\b(?! from)/i.test(defOf(s.cards[c.cards[0]]).text)) {
    return `${blockers.map((b) => b.name).join(' and ')} is protected from it`;
  }
  const line = c.play().state.log.slice(s.log.length).find((l) => l.includes(' is protected from '));
  return line && `${line.trim().split(' is protected from ')[0]} is protected from it`;
}

/** Who can be put into battle to attack. A Dominant can be dropped there too, but does not attack. */
export const attackers = (s: GameState, choices: Choice[]) =>
  [...new Set(choices.filter((c) => c.cards.length > 0 && c.to.includes('battle') && isCharacter(s.cards[c.cards[0]])).map((c) => c.cards[0]))];

/** Whether one of these moves negates this card or takes it away. */
export const hits = (choices: Choice[], id: number) =>
  choices.some((c) => c.cards.includes(id) && /^(Negate|Discard|Underdeck|Topdeck|Bounce|Shuffle) /.test(c.label));

/** Words on the cards that a new player has not met, in plain ones. */
const WORDS: [RegExp, string][] = [
  [/underdeck/i, 'Underdeck: put on the bottom of its owner’s deck.'],
  [/topdeck/i, 'Topdeck: put on top of its owner’s deck.'],
  [/\bband/i, 'Band: bring another character into the battle.'],
  [/negate/i, 'Negate: switch off what a card does.'],
  [/bounce/i, 'Bounce: put back in its owner’s hand.'],
  [/withdraw/i, 'Withdraw: leave the battle and go back to territory.'],
];
/** The first of those words in this text, explained. */
export const explain = (text: string) => WORDS.find(([word]) => word.test(text))?.[1];

/**
 * Why this card cannot be used now, for a person who tried. Nothing for a card
 * they would only click to read: one in battle, in the Land of Bondage, or the computer's.
 */
export function whyNot(s: GameState, me: Player, id: number): string | undefined {
  const c = s.cards[id];
  const def = defOf(c);
  const d = s.decision;
  if (d?.player === me && d.source !== undefined && s.cards[d.source].side === me && isProtectedFromHeroes(s, c)) return `${c.name} is protected from a Hero alone`;
  if (!d || c.owner !== me || (c.zone !== 'hand' && !(c.zone === 'territory' && isCharacter(c)))) return undefined;
  const inHand = c.zone === 'hand';
  const attacking = s.active === me;
  if (d.kind === 'keepWeapon') return 'First choose who keeps the weapon';
  if (d.kind === 'surrender') return 'First choose the Lost Soul to give up';
  if (d.kind === 'choice' || d.kind === 'specialInitiative') {
    if (d.player !== me) return 'Wait for the computer to choose';
    if (/^Use .* first$/.test(d.options[0].label)) return 'First choose whose ability happens first';
    const source = d.source === undefined ? 'this' : s.cards[d.source].name;
    if (d.kind === 'specialInitiative') return `Only a card that can negate ${source} works now`;
    return d.options.some((o) => o.cards.length > 0) ? `${source} can’t choose this card` : `First answer ${source}`;
  }
  if (def.kind === 'dominant') {
    if (abilityOf(def.text)!.effects![0].do === 'rescue') return 'The computer has no Lost Soul to rescue';
    return def.align === 'good' ? 'This needs your O.T. human attacking' : 'Wait until the computer has moved';
  }
  if (d.player !== me) return attacking ? 'Wait for the computer' : inHand && s.game.stage !== 'battle' ? 'It’s the computer’s turn' : 'Wait for the computer';
  if (d.kind === 'dominant') return 'Only a Dominant can be played now';
  if (d.kind === 'block') {
    if (def.kind === 'hero') return 'Heroes can’t block, only Evil Characters';
    if (def.kind === 'evilCharacter') return 'It has already been in battle this turn';
    return 'Choose a blocker first';
  }
  if (d.kind === 'initiative') {
    if (isCharacter(c)) return 'Only an ability can add a character now';
    if (def.kind !== 'enhancement') return 'This is put down outside battle';
    if (attacking ? !def.goodUse : !def.evilUse) return attacking ? 'You’re attacking, so you need a good Enhancement' : 'You’re blocking, so you need an evil Enhancement';
    return `You have no ${def.brigades.join(' or ')} character in battle`;
  }
  if (d.kind === 'attack') return 'Attack first, or skip the battle';
  // Their own turn, before or after the battle.
  if (def.kind === 'hero') return 'Your battle this turn is over';
  if (def.kind === 'evilCharacter') return 'Evil Characters block when the computer attacks';
  if (def.weapon) return `You have no free ${def.brigades.join(' or ')} warrior to carry this`;
  if (def.territoryClass) return s.game.playedTerritoryClass ? 'You already played a card like this in territory this turn' : `You have no ${def.brigades.join(' or ')} character in territory`;
  return s.game.stage === 'discard' ? 'Enhancements are played in battle, and yours is over' : 'Enhancements are played in battle: attack first';
}

/** Where the game goes if nobody plays a Dominant. */
function withoutDominants(s: GameState): GameState {
  while (s.decision?.kind === 'dominant') s = playInSteps(s, s.decision.options.length - 1).state;
  return s;
}

/** What letting a lost battle end costs, if nobody plays a Dominant: "lose Egyptian Archer and a Lost Soul". */
function costOfPassing(before: GameState, after: GameState, me: Player): string {
  after = withoutDominants(after);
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

const BUTTONS: Record<string, string> = { 'Do nothing': 'No thanks', 'That is all': 'No one else', 'Look at a hand': 'Look at the computer’s hand' };

/** A move with no card to click, as a button. */
export const buttonLabel = (label: string) => BUTTONS[label] ?? label.replace('opponent’s', 'computer’s').replace('Look at computer’s', 'Look at the computer’s');

/** A move as an item of the card's own menu, which already has its name on top. */
export function menuLabel(s: GameState, label: string, card: number): string {
  const { name } = s.cards[card];
  const said = label.replaceAll('opponent’s', 'computer’s');
  if (said.startsWith('Exchange ') && said.includes(` with ${name}`)) return `${said.slice(0, said.indexOf(` with ${name}`))} for this`;
  if (/^Exchange .* with…$/.test(said)) return 'Exchange it for…';
  if (/^(Attack|Block) with /.test(said)) return said.split(' ')[0];
  if (said.startsWith('Band to ')) return 'Band into battle';
  if (/^Use .* first$/.test(said)) return 'Use this ability first';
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
  // A Dominant can be played meanwhile, but it is not what is being asked.
  const live = choices.filter((c) => startsWith(c.cards, picked) && c.cards.length > picked.length && defOf(s.cards[c.cards[0]]).kind !== 'dominant');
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
  if (/^Use .* first$/.test(first)) return 'Choose whose ability happens first.';
  if (/^Equip /.test(first) && picked.length === live[0].cards.length - 1) return 'Choose who carries it.';
  if (/ from hand instead$/.test(live.at(-1)!.label)) return 'Choose which card to underdeck.';
  const verbs = [...new Set(live.map((c) => {
    const name = s.cards[c.cards[picked.length]].name;
    const before = c.label.slice(0, c.label.lastIndexOf(name) < 0 ? c.label.length : c.label.lastIndexOf(name)).trim();
    const last = before.match(/^(?:Discard|Underdeck) .+ to (\w+)$/)?.[1] ?? (/^(\w+) .+ to draw/.exec(c.label)?.[1] ?? before);
    return last.charAt(0).toLowerCase() + last.slice(1);
  }))];
  const where = new Set(next.map(zone));
  const only = where.size === 1 ? { deck: ' from the deck', reserve: ' from your Reserve', discard: ' from your discard pile' }[[...where][0] as 'deck'] ?? '' : '';
  const aligns = new Set(next.map((id) => defOf(s.cards[id]).align));
  const kinds = new Set(next.map((id) => defOf(s.cards[id]).kind));
  const character = kinds.size === 1 ? { hero: 'a Hero', evilCharacter: 'an Evil Character' }[[...kinds][0] as 'hero'] : undefined;
  const what = character && verbs.every((v) => /^(negate|discard|bounce)$/.test(v)) ? character : aligns.size > 1 || aligns.has('neutral') || !verbs.includes('negate') ? 'a card' : aligns.has('evil') ? 'an evil card' : 'a good card';
  return `Choose ${what} to ${verbs.join(' or ')}${only}.`;
}

export function result(s: GameState, me: Player): { title: string; detail: string } {
  const them = me === 0 ? 1 : 0;
  const mine = soulsRescuedBy(s, me);
  const detail = `${mine} Lost Soul${mine === 1 ? '' : 's'} to ${soulsRescuedBy(s, them)}${s.game.timeout ? '. The game reached its last turn' : ''}.`;
  return { title: s.game.winner === 'tie' ? 'It is a tie' : s.game.winner === me ? 'You win' : 'The computer wins', detail };
}
