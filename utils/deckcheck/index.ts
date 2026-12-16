import {
  DeckCheckCard,
  DeckCheckResult,
  ResolvedCard,
  DeckCheckIssue,
} from "./types";
import { findCard } from "./cardDatabase";
import { resolveCardIdentity } from "./sameCard";
import { buildCardGroups } from "./cardGroups";
import { matchOfficialDeck } from "./officialDecks";
import { getFormatDef } from "@/lib/formats";
import {
  validateT1Rules,
  validateT2Rules,
  validateParagonRules,
  isLostSoul,
  isDominant,
  isSiteOrCity,
  isHopperLostSoul,
  getRequiredLostSouls,
  getT2RequiredLostSouls,
} from "./rules";

// Re-export types for convenience
export type {
  DeckCheckCard,
  DeckCheckResult,
  ResolvedCard,
  CardGroup,
  DeckCheckIssue,
} from "./types";
export type { DeckCheckRequest } from "./types";

/**
 * Resolve a single DeckCheckCard into a ResolvedCard by looking up
 * its data in the card database and its same-card identity.
 */
async function resolveCard(
  card: DeckCheckCard,
  isReserve: boolean
): Promise<{ resolved: ResolvedCard; warning?: DeckCheckIssue }> {
  let warning: DeckCheckIssue | undefined;

  // Step 1: Look up card data from the TSV database
  const cardData = await findCard(card.name, card.set);

  let resolved: ResolvedCard;

  if (cardData) {
    resolved = {
      name: cardData.name,
      set: cardData.set,
      quantity: card.quantity,
      isReserve,
      type: cardData.type,
      brigade: cardData.brigade,
      strength: cardData.strength,
      toughness: cardData.toughness,
      class: cardData.class,
      identifier: cardData.identifier,
      specialAbility: cardData.specialAbility,
      alignment: cardData.alignment,
      reference: cardData.reference,
      imgFile: card.imgFile ?? cardData.imgFile,
      legality: cardData.legality,
      officialSet: cardData.officialSet,
    };
  } else {
    // Card not found — create a stub with empty fields and emit a warning
    resolved = {
      name: card.name,
      set: card.set,
      quantity: card.quantity,
      isReserve,
      type: "",
      brigade: "",
      strength: "",
      toughness: "",
      class: "",
      identifier: "",
      specialAbility: "",
      alignment: "",
      reference: "",
      imgFile: card.imgFile ?? "",
      legality: "",
      officialSet: "",
    };

    warning = {
      type: "warning",
      rule: "card-not-found",
      message: `"${card.name}" (${card.set}) was not found in the card database — some rules may not apply correctly.`,
      cards: [card.name],
    };
  }

  // Step 2: Resolve same-card identity
  const identities = await resolveCardIdentity(resolved.name);
  if (identities.length > 0) {
    resolved.duplicateGroupId = identities[0].groupId;
    resolved.canonicalName = identities[0].canonicalName;
    resolved.duplicateGroups = identities;
  }

  return { resolved, warning };
}

/**
 * Main deck check orchestrator.
 *
 * Resolves cards against the card database, groups them by same-card
 * identity, runs Type 1 validation rules, and returns a complete result
 * with issues and stats.
 *
 * `paragon` matters to the Paragon format only: the deck's chosen Paragon, null when
 * it has none, or undefined when the caller was given only cards (see
 * checkParagonRequirements).
 */
export async function checkDeck(
  cards: DeckCheckCard[],
  reserve: DeckCheckCard[],
  format?: string,
  paragon?: string | null
): Promise<DeckCheckResult> {
  const def = getFormatDef(format);
  const issues: DeckCheckIssue[] = [];

  // Step 1 & 2: Resolve all cards (database lookup + same-card identity)
  const mainDeckCards: ResolvedCard[] = [];
  const reserveCards: ResolvedCard[] = [];

  const resolvePromises = [
    ...cards.map(async (c) => {
      const { resolved, warning } = await resolveCard(c, false);
      mainDeckCards.push(resolved);
      if (warning) issues.push(warning);
    }),
    ...reserve.map(async (c) => {
      const { resolved, warning } = await resolveCard(c, true);
      reserveCards.push(resolved);
      if (warning) issues.push(warning);
    }),
  ];

  await Promise.all(resolvePromises);

  // Step 3: Build card groups across main deck + reserve
  const allResolvedCards = [...mainDeckCards, ...reserveCards];
  const cardGroups = buildCardGroups(allResolvedCards);

  // Step 4: Run rules based on format — unless this is one of the official
  // preconstructed decks, which are legal as printed and exempt by content
  // (see officialDecks.ts). Any edit changes the fingerprint and drops the
  // deck back onto the format's rules. None of them is a Paragon deck.
  const officialDeck = def.family === "Paragon" ? null : matchOfficialDeck(allResolvedCards);

  if (officialDeck) {
    issues.push({
      type: "info",
      rule: "official-deck",
      message: `${officialDeck.name} is an official preconstructed deck — exempt from constructed deck-building rules. Changing any card makes it a regular deck, checked normally.`,
    });
  } else {
    const ruleIssues =
      def.family === "Paragon"
        ? validateParagonRules(def, mainDeckCards, reserveCards, cardGroups, paragon)
        : def.family === "T2"
          ? validateT2Rules(def, mainDeckCards, reserveCards, cardGroups)
          : validateT1Rules(def, mainDeckCards, reserveCards, cardGroups);
    issues.push(...ruleIssues);
  }

  // Step 5: Build stats
  const mainDeckSize = mainDeckCards.reduce((sum, c) => sum + c.quantity, 0);
  const reserveSize = reserveCards.reduce((sum, c) => sum + c.quantity, 0);

  const lostSoulCount = mainDeckCards
    .filter((c) => isLostSoul(c))
    .reduce((sum, c) => sum + c.quantity, 0);

  const requiredLostSouls =
    def.family === "T2"
      ? getT2RequiredLostSouls(mainDeckSize)
      : getRequiredLostSouls(mainDeckSize);

  const dominantCount = allResolvedCards
    .filter((c) => isDominant(c))
    .reduce((sum, c) => sum + c.quantity, 0);

  const siteCityCount = allResolvedCards
    .filter((c) => isSiteOrCity(c))
    .reduce((sum, c) => sum + c.quantity, 0);

  const hasErrors = issues.some((i) => i.type === "error");

  return {
    valid: !hasErrors,
    format: def.id,
    issues,
    stats: {
      mainDeckSize,
      reserveSize,
      totalCards: mainDeckSize + reserveSize,
      lostSoulCount,
      requiredLostSouls,
      dominantCount,
      siteCityCount,
    },
  };
}
