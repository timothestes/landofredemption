// Generates lib/cards/drawAbilities.ts and its spacetimedb copy from carddata
// text: a right-click "Draw N" / "Draw X…" for every card that draws a number
// of cards, for its player, the opponent or both. What has to be true first
// ("if used by a martyr") or done first ("reserve a card from hand to draw 2")
// stays with the player.
//
//   node scripts/generate-draw-abilities.mjs [review.json]
//
// review.json (optional) gets every card's text with what was read from it, and
// every mention of drawing that was left out.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cards = JSON.parse(readFileSync(`${repoRoot}/lib/cards/generated/cardData.json`, 'utf8'));
const registry = readFileSync(`${repoRoot}/lib/cards/cardAbilities.ts`, 'utf8');

// Cards whose hand-written entry already does the draw. By name of the entry's
// line: one entry per line, as the registry is laid out.
const DRAWS = /draw_and_topdeck_self|discard_self_and_draw|draw_brigades|shuffle_and_draw|keep_one_shuffle_draw|three_nails_reset|STAR_OF_BETHLEHEM/;
const handWritten = new Set();
/** Hand-written for the bottom of the deck only: a draw from the top is still added (Choked Seed). */
const bottomWritten = new Set();
for (const m of registry.matchAll(/^\s{2}(['"])(.+?)\1:\s+(.*)$/gm)) {
  if (DRAWS.test(m[3])) handWritten.add(m[2]);
  if (/draw_bottom_of_deck/.test(m[3])) bottomWritten.add(m[2]);
}

// A teaching card with a real card's name (Tola): the registry goes by name,
// so the real card's draw would show in a lesson.
const teaching = new Set(JSON.parse(readFileSync(`${repoRoot}/app/learn/lessons/beginnings.generated.json`, 'utf8')).map((c) => c.name));

const WORDS = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
const NUMBER = String.raw`\d+|one|two|three|four|five|six|seven|eight`;
const COUNT = String.raw`(?:up to )?(${NUMBER}|X)\b|(?:a|the top) card\b|(?:top|bottom) card\b|an equal number`;
const DRAW = new RegExp(String.raw`\bdraws? (?:and\/or \w+ )?(?:${COUNT})`, 'gi');
// As in generate-deck-search-abilities.mjs: an icon starts a new ability.
const ABILITY_START = /(?=\((?:Star|Hero|Artifact|[A-Z]{1,6})\)|\b[A-Z]{1,6}:|\s\/\s)/;
const isStar = (seg) => /^\s*(?:\(Star\)|STAR:)/.test(seg);

const YOU = [undefined];
const OPPONENT = ['opponent'];
const EITHER = [undefined, 'opponent'];
const EACH = ['each'];
/** Who draws, from the words of the sentence before "draw". */
function drawers(before) {
  // "All players who control a King": the players see who that is.
  if (/\b(?:each|all) players? (?:who|that) [^,]*$/i.test(before)) return EITHER;
  if (/\b(?:each|every|both|all) players? (?:(?:may|must) )?(?:[^,]* (?:and|to) )?$/i.test(before)) return EACH;
  if (/\b(?:owner|controller|selected player|a player)\b[^,]*$/i.test(before)) return EITHER;
  if (/\byou may (?:make that player )?$/i.test(before)) return /that player $/i.test(before) ? OPPONENT : YOU;
  if (/\bopponents? (?:(?:may|must) )?(?:[^,]* and )?$/i.test(before) && !/\byou may $/i.test(before)) return OPPONENT;
  return YOU;
}

/** Mentions of a draw that are not one this card makes. */
const NOT_A_DRAW = [
  [/\b(?:after|when|if|time) (?:you|an opponent|opponent|opponents)(?: has| have)? $/i, /^/],
  [/^/, /^ or more\b/i], // "has draw 5 or more cards"
  [/\bthey $/i, /^ less\b/i], // "they draw 1 less instead"
];

const identifierLimit = (c) => Number(/X\s*=.*?\((?:limit|max|maximum) (\d+)/i.exec(c.identifier)?.[1]) || undefined;

/** The draws a card's text makes, and the mentions that were left out. */
function read(c) {
  const draws = [];
  const left = [];
  const text = c.specialAbility.replace(/[’‘]/g, "'").replace(/\b([ON])\.T\./g, '$1T');
  for (const seg of text.split(ABILITY_START)) {
    for (const sentence of seg.split(/[.;:]/)) {
      const mentions = [...sentence.matchAll(DRAW)];
      if (!mentions.length && /\bdraws?\b(?! pile| abilit| phase)/i.test(sentence)) left.push(sentence.trim());
      for (const m of mentions) {
        const before = sentence.slice(0, m.index);
        const after = sentence.slice(m.index + m[0].length);
        if (NOT_A_DRAW.some(([b, a]) => b.test(before) && a.test(after))) { left.push(sentence.trim()); continue; }
        const word = m[1]?.toLowerCase();
        const perCard = /^ (?:cards )?for each\b/i.test(after) || /\bfor each\b/i.test(before);
        const count = word === 'x' || /equal number/i.test(m[0]) || perCard ? 'X' : word ? WORDS[word] ?? Number(word) : 1;
        // "(limit 3 unless played in battle)" may be more than 3.
        const limit = /^ ?(?:cards )?\((?:limit|max|maximum) (\d+)\)/i.exec(after);
        const from = [];
        if (/^.{0,14}? from (?:the )?top or bottom\b/i.test(after)) from.push(undefined, 'bottom');
        else if (/bottom card/i.test(m[0]) || /^.{0,14}? from (?:the )?bottom\b/i.test(after)) from.push('bottom');
        else from.push(undefined);
        const discardSelf = /\bdiscard this card to $/i.test(before) && count !== 'X';
        const counts = [count];
        // "Draw 1 (or 3 if used by a patriarch)", "draw 1 (or if alone, draw 3 …)"
        const or = new RegExp(String.raw`^ (?:cards? )?\(or (${NUMBER})\b`, 'i').exec(after);
        if (or) counts.push(WORDS[or[1].toLowerCase()] ?? Number(or[1]));
        for (const n of counts) for (const who of drawers(before)) for (const f of from) {
          draws.push({
            count: n,
            ...(n === 'X' && !perCard ? { maxCount: limit ? Number(limit[1]) : /^ ?(?:cards )?\(limit/i.test(after) ? undefined : identifierLimit(c) } : {}),
            who, from: f, discardSelf, star: isStar(seg),
          });
        }
      }
    }
  }
  return { draws, left };
}

const STAR_ZONES = "['hand', 'territory', 'land-of-bondage', 'land-of-redemption']";
function entry(d) {
  const zones = d.star ? `, sourceZones: ${STAR_ZONES}` : '';
  if (d.discardSelf) return `{ type: 'discard_self_and_draw', count: ${d.count}${zones} }`;
  // "Each player may draw 1 from bottom of deck": each uses the card's menu.
  if (d.from === 'bottom') return d.count === 'X' ? `{ type: 'draw_bottom_of_deck_choose'${zones} }` : `{ type: 'draw_bottom_of_deck', count: ${d.count}${zones} }`;
  return `{ type: 'draw_cards', count: ${d.count === 'X' ? "'X'" : d.count}${d.maxCount ? `, maxCount: ${d.maxCount}` : ''}${d.who ? `, who: '${d.who}'` : ''}${zones} }`;
}

const final = new Map();
const review = [];
for (const c of cards) {
  if (!/\bdraws?\b/i.test(c.specialAbility)) continue;
  const { draws, left } = read(c);
  const entries = handWritten.has(c.name) || teaching.has(c.name) ? [] : [...new Set(draws.filter((d) => d.from !== 'bottom' || !bottomWritten.has(c.name)).map(entry))];
  if (entries.length) final.set(c.name, entries);
  if (draws.length || left.length) review.push({ card: c.name, text: c.specialAbility, entries, handWritten: handWritten.has(c.name), left });
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(review, null, 1));

const q = (s) => (s.includes("'") ? JSON.stringify(s) : `'${s}'`);
const body = [...final.keys()].sort((a, b) => a.localeCompare(b)).map((n) => `  ${q(n)}: [${final.get(n).join(', ')}],`).join('\n');
const file = (note) => `// GENERATED by scripts/generate-draw-abilities.mjs — do not edit by hand.
// ${note}
//
// Cards that draw, read from card text. Merged after the hand-written registry
// and the deck searches (cardAbilities.ts), so existing ability indexes hold.
import type { CardAbility } from './cardAbilities';

export const DRAW_ABILITIES: Record<string, CardAbility[]> = {
${body}
};
`;
writeFileSync(`${repoRoot}/lib/cards/drawAbilities.ts`, file('Duplicated at spacetimedb/src/drawAbilities.ts; the CARD_ABILITIES parity test keeps them equal.'));
writeFileSync(`${repoRoot}/spacetimedb/src/drawAbilities.ts`, file('Copy of lib/cards/drawAbilities.ts (the module cannot import lib/); the parity test keeps them equal.'));
console.log(`cards: ${final.size}, entries: ${[...final.values()].flat().length}`);
