import { inGroup, readGroup, type Group, type Table } from './conditions';
import { BRIGADES, colorOf, EVIL_BRIGADES, isCharacter, isEnhancement, isLostSoul, type Answer, type TableCard } from './tableCard';
import { redeemedSoulValue } from '@/lib/cards/cardAbilities';

/**
 * What a card's X is right now, from its identifier: "X = # of cards in
 * opponent's hand". It changes with the table (REG 11.1: "X defined in an
 * identifier is an ongoing check of the game state").
 *
 * Null when the text cannot be read, or when what it counts is in doubt: a card
 * that could be good or evil, or one the viewer may not see. Then the players count.
 */
export function valueOfX(card: TableCard, table: Table): number | null {
  const plain = card.identifier.replace(/’/g, "'").replace(/\b([ON])\.T\./g, '$1T').replace(/\bLS\b/g, 'Lost Souls').replace(/\s+/g, ' ');
  const found = /\bX\s*=\s*(?:the )?(?:#\s*of|number of) ([^,\])(]*)(.*)/i.exec(plain);
  // "your Musicians, or N.T. Angels": more to count than was read.
  if (!found || /^,\s*(or|and)\b/i.test(found[2])) return null;
  const count = countOf(found[1].trim().replace(/\.$/, ''), card, table);
  const limit = /^\(limit (\d+)/i.exec(found[2]);
  return count !== null && limit ? Math.min(count, Number(limit[1])) : count;
}

/** 'your': owned and controlled; 'mine': only controlled ("you control"). */
type Whose = 'any' | 'your' | 'mine' | 'theirs';

const OPPONENTS = "(?:your |an |each )?opponent's";
const PLACE = new RegExp(`^(.*?) in (?:(your|${OPPONENTS}|all) )?(battle|play|territory|hand|discard piles?|banish piles?)$`, 'i');

function countOf(text: string, card: TableCard, table: Table): number | null {
  const place = PLACE.exec(text);
  let what = place ? place[1] : text;
  const zone = place ? place[3].toLowerCase().replace(/ pile.*/, '') : 'play';
  const owner = place?.[2]?.toLowerCase();
  let whose = (owner === 'your' ? 'mine' : owner === 'all' ? 'any' : owner ? 'theirs'
    // "cards in hand", "martyrs in discard pile": your own.
    : zone === 'battle' || zone === 'play' ? 'any' : 'mine') as Whose;
  const take = (pattern: RegExp, says: Whose) => {
    if (!pattern.test(what)) return;
    what = what.replace(pattern, '');
    whose = says;
  };
  take(/^your (?!opponent)/i, 'your');
  take(/ you control$/i, 'mine');
  take(new RegExp(`^${OPPONENTS} `, 'i'), 'theirs');
  take(/ (?:your )?opponents? (?:has|controls?)$/i, 'theirs');

  const souls = /^(all players' )?redeemed souls$/i.exec(what);
  if (souls) {
    if (!souls[1] && whose !== 'your') return null;
    return cardsIn('land-of-redemption', souls[1] ? 'any' : 'mine', card, table).reduce((sum, c) => sum + redeemedSoulValue({ cardName: c.name }), 0);
  }

  // "evil brigades revealed": those in the hand that has just been shown.
  const shown = /^(?:(good|evil) )?brigades revealed$/i.exec(what);
  if (shown) {
    const hand = table.revealed?.filter((c) => c.ownerId !== card.ownerId) ?? [];
    return hand.length > 0 ? countBrigades(shown[1]?.toLowerCase(), hand) : null;
  }

  // "brigades on opponent's good cards", "evil brigades on opponent's cards"
  take(/ on opponent's cards$/i, 'theirs');
  const onColor = / on opponent's (good|evil) cards$/i.exec(what)?.[1];
  if (onColor) {
    what = `${onColor} brigades`;
    whose = 'theirs';
  }
  const brigades = /^(?:(good|evil|good and evil) )?brigades$/i.exec(what);
  if (brigades) return zone === 'battle' || zone === 'play' ? countBrigades(brigades[1]?.toLowerCase(), cardsIn(zone, whose, card, table)) : null;

  const groups = what.split(/ (?:and\/)?or /i).map(readGroup);
  // A name here is an identifier that is not known ("Media", "Zechariah").
  if (groups.some((g) => !g || g.match?.some((m) => m.names))) return null;
  const answers = cardsIn(zone, whose, card, table).map((c): Answer => {
    const each = groups.map((g) => fits(c, g!, zone));
    return each.includes('yes') ? 'yes' : each.includes('maybe') ? 'maybe' : 'no';
  });
  return answers.includes('maybe') ? null : answers.filter((a) => a === 'yes').length;
}

function cardsIn(zone: string, whose: Whose, card: TableCard, table: Table): TableCard[] {
  const inTerritory = () => table.others.filter((c) => (c.zone === 'territory' || c.zone === 'land-of-bondage') && !c.faceDown);
  const where = zone === 'battle' ? table.battle
    : zone === 'play' ? [...table.battle, ...inTerritory()]
    : zone === 'territory' ? inTerritory()
    : table.others.filter((c) => c.zone === zone);
  return where.filter((c) => {
    if (whose === 'any') return true;
    const mine = c.ownerId === card.ownerId;
    return whose === 'theirs' ? !mine : mine && !(whose === 'your' && c.borrowed);
  });
}

/** A character in a Land of Bondage: neutral and meek, no Hero or Evil Character, and a Lost Soul if human (REG, Captured Character). */
const isCaptured = (card: TableCard) => card.zone === 'land-of-bondage' && isCharacter(card.type);

function fits(card: TableCard, group: Group, zone: string): Answer {
  // What a card in hand is stays hidden; it is only counted.
  if (!group.match && !group.color && !group.site && !group.meek) return 'yes';
  if (zone === 'hand' || card.hidden) return 'maybe';
  if (isCaptured(card)) {
    const types = group.match?.flatMap((m) => m.types ?? []) ?? [];
    if (group.color || types.some((t) => t !== 'Lost Soul' && t !== 'character')) return 'no';
    const match = types.includes('Lost Soul') ? group.match!.map((m) => ({ ...m, types: undefined, human: true })) : group.match;
    return inGroup({ ...card, isMeek: true }, { ...group, match });
  }
  const active = { ...card, brigade: colorOf(card) ? sideOf(card, colorOf(card)!) : card.brigade };
  // A card with two types is only one of them at a time.
  const answers = card.type.split('/').map((type) => inGroup({ ...active, type: type.trim() }, group));
  return answers.every((a) => a === answers[0]) ? answers[0] : 'maybe';
}

const ofColor = (color: 'good' | 'evil') => (color === 'evil' ? EVIL_BRIGADES : BRIGADES.filter((b) => b === 'gold' || !EVIL_BRIGADES.includes(b)));

function namesIn(text: string, among: readonly string[]): string[] {
  const words = text.toLowerCase().replace(/pale green/g, 'palegreen').split(/[^a-z]+/);
  return words.includes('multi') ? [...among] : among.filter((b) => words.includes(b.replace(' ', '')));
}

/**
 * The brigades printed for the side in use. "Purple (Clay)": the second is the
 * meek side's; "Green (Crimson)": it is the evil half's.
 */
function sideOf(card: TableCard, color: 'good' | 'evil'): string {
  const sides = /^([^()]+)\(([^()]+)\)\s*$/.exec(card.brigade)?.slice(1);
  if (!sides) return card.brigade;
  const fitting = sides.filter((s) => namesIn(s, ofColor(color)).length > 0);
  return fitting.length === 1 ? fitting[0] : sides[card.isMeek ? 1 : 0];
}

/** Good brigades are those on good cards, evil ones those on evil cards (REG, Brigade); without either word, any card's count. */
function countBrigades(which: string | undefined, cards: readonly TableCard[]): number | null {
  const count = (color: 'good' | 'evil' | null): Set<string> | null => {
    const sure = new Set<string>();
    const all = new Set<string>();
    for (const card of cards) {
      if (card.hidden) return null;
      // A Covenant or Curse that is an Artifact has no brigade.
      if (/\b(covenant|curse)\b/i.test(card.type) && card.zone !== 'battle') continue;
      const site = /\b(site|city)\b/i.test(card.type);
      if (!isCharacter(card.type) && !isEnhancement(card.type) && !site) continue;
      if (isLostSoul(card)) continue;
      const own = colorOf(card);
      // In a hand, a card with two icons is both.
      const both = own === null && card.zone === 'hand';
      const neutral = site || isCaptured(card);
      let found: string[];
      let certain = true;
      if (color) {
        if (neutral || (own && own !== color)) continue;
        found = namesIn(sideOf(card, color), ofColor(color));
        certain = own !== null || both;
        // Of "Gold/Crimson" on a card with two icons, gold is the good one's.
        if ((card.dual || both) && found.includes('gold') && !/\(/.test(card.brigade)) {
          const only = (side: 'good' | 'evil') => namesIn(card.brigade, ofColor(side)).some((b) => b !== 'gold');
          if (only('good') && only('evil')) certain = false;
          else if (only(color)) found = found.filter((b) => b !== 'gold');
        }
      } else {
        found = namesIn(own ? sideOf(card, own) : card.brigade, own && !neutral ? ofColor(own) : BRIGADES);
        certain = neutral ? !/multi|\(/i.test(card.brigade) : (own !== null && !card.dual) || (both && !/multi/i.test(card.brigade));
      }
      for (const b of found) {
        all.add(b);
        if (certain) sure.add(b);
      }
    }
    return sure.size === all.size ? sure : null;
  };
  if (which !== 'good and evil') return count((which as 'good' | 'evil' | undefined) ?? null)?.size ?? null;
  const good = count('good');
  const evil = count('evil');
  // "There are two gold brigades, one good and one evil" (REG, Gold Brigade).
  return good && evil ? good.size + evil.size : null;
}
