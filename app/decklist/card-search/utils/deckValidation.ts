import { Deck } from "../types/deck";
import { Card } from "../utils";
import { getFormatDef, normalizeFormat } from "@/lib/formats";
import { countParagonRequirements, getParagonByName, paragonChoiceProblem, paragonShortfalls, type Paragon } from "@/lib/paragons";
import { lostSoulCountMessage } from "@/utils/deckcheck/lostSoulMessage";
import { hasSpecialAbilityText } from "@/utils/deckcheck/specialAbility";

export interface ValidationIssue {
  type: "error" | "warning" | "info";
  message: string;
  category: "size" | "souls" | "quantity" | "reserve" | "dominants" | "format" | "paragon";
  /** Rule id of a Paragon check, so the Stats tab files it under the right heading before the server answers. */
  rule?: "paragon-choice" | "paragon-brigades" | "paragon-dominant-limit" | "paragon-no-lost-souls";
}

export interface ParagonBrigadeStats {
  /** Cards that count toward each of the Paragon's requirements, in the Paragon's order. */
  counts: number[];
  dominants: number;
}

export interface DeckValidation {
  isValid: boolean;
  issues: ValidationIssue[];
  stats: {
    totalCards: number;
    mainDeckSize: number;
    reserveSize: number;
    lostSoulCount: number;
    requiredLostSouls: number;
    dominantCount: number;
  };
  paragonStats?: ParagonBrigadeStats;
}

/**
 * LEGACY client-side fallback validator.
 *
 * The authoritative deck legality checker is `utils/deckcheck` (run on save and
 * surfaced via `useDeckCheck`). This module only provides the fast, synchronous
 * structural checks used before the server result arrives, plus the Paragon
 * brigade breakdown. When in doubt, trust `utils/deckcheck`.
 *
 * Redemption CCG Deck Building Rules Summary (as checked HERE):
 *
 * 1. Deck Size:
 *    - Type 1: 50-70 cards
 *    - Type 2: 100-140 cards
 *    - Paragon: 40 cards (exact)
 *
 * 2. Lost Soul Requirements: Based on Main Deck size ONLY (not including Reserve)
 *    - Every 7 cards in Main Deck requires 1 more Lost Soul
 *    - 50-56 cards = 7 Lost Souls, 57-63 = 8, etc.
 *    - EXCEPTION: "Hopper" Lost Souls (II Chronicles 28:13 variants) do NOT count
 *    - Paragon: NO Lost Souls allowed
 *
 * 3. Reserve Limits:
 *    - Type 1: Maximum 10 cards
 *    - Type 2: Maximum 20 cards
 *    - Paragon: 10 cards (exact)
 *    - Dominants and Lost Souls CANNOT be in Reserve
 *
 * 4. Dominant Limits:
 *    - Maximum 1 copy of each unique Dominant
 *    - Total Dominants cannot exceed required Lost Souls (based on deck size)
 *    - Example: 50-56 card deck = max 7 Dominants, 57-63 = max 8, etc.
 *
 * 5. Per-card copy limits (brigade-based max copies, same-card grouping, etc.):
 *    NOT checked here — enforced authoritatively by `utils/deckcheck`.
 */

/**
 * Calculate required Lost Souls based on Main Deck size ONLY (not including Reserve)
 * Pattern: Every 7 cards adds 1 Lost Soul, starting at 7 for 50-56 cards
 */
export function getRequiredLostSouls(mainDeckSize: number): number {
  if (mainDeckSize < 50) return 0; // Invalid deck size
  if (mainDeckSize >= 50 && mainDeckSize <= 56) return 7;
  if (mainDeckSize >= 57 && mainDeckSize <= 63) return 8;
  if (mainDeckSize >= 64 && mainDeckSize <= 70) return 9;
  if (mainDeckSize >= 71 && mainDeckSize <= 77) return 10;
  if (mainDeckSize >= 78 && mainDeckSize <= 84) return 11;
  if (mainDeckSize >= 85 && mainDeckSize <= 91) return 12;
  if (mainDeckSize >= 92 && mainDeckSize <= 98) return 13;
  if (mainDeckSize >= 99 && mainDeckSize <= 105) return 14;
  if (mainDeckSize >= 106 && mainDeckSize <= 112) return 15;
  if (mainDeckSize >= 113 && mainDeckSize <= 119) return 16;
  if (mainDeckSize >= 120 && mainDeckSize <= 126) return 17;
  if (mainDeckSize >= 127 && mainDeckSize <= 133) return 18;
  if (mainDeckSize >= 134 && mainDeckSize <= 140) return 19;
  if (mainDeckSize >= 141 && mainDeckSize <= 147) return 20;
  if (mainDeckSize >= 148 && mainDeckSize <= 154) return 21;
  if (mainDeckSize >= 155 && mainDeckSize <= 161) return 22;
  if (mainDeckSize >= 162 && mainDeckSize <= 168) return 23;
  if (mainDeckSize >= 169 && mainDeckSize <= 175) return 24;
  if (mainDeckSize >= 176 && mainDeckSize <= 182) return 25;
  if (mainDeckSize >= 183 && mainDeckSize <= 189) return 26;
  if (mainDeckSize >= 190 && mainDeckSize <= 196) return 27;
  if (mainDeckSize >= 197 && mainDeckSize <= 203) return 28;
  if (mainDeckSize >= 204 && mainDeckSize <= 210) return 29;
  if (mainDeckSize >= 211 && mainDeckSize <= 217) return 30;
  if (mainDeckSize >= 218 && mainDeckSize <= 224) return 31;
  if (mainDeckSize >= 225 && mainDeckSize <= 231) return 32;
  if (mainDeckSize >= 232 && mainDeckSize <= 238) return 33;
  if (mainDeckSize >= 239 && mainDeckSize <= 245) return 34;
  if (mainDeckSize >= 246 && mainDeckSize <= 252) return 35;
  
  // Extrapolate for larger decks (unlikely but possible)
  return Math.ceil((mainDeckSize - 50) / 7) + 7;
}

/**
 * Check if a card is a Lost Soul
 */
function isLostSoul(card: Card): boolean {
  return card.type?.toLowerCase() === "lost soul" || 
         card.type?.toLowerCase() === "lost souls" ||
         card.type?.toLowerCase().includes("lost soul");
}

/**
 * Check if a Lost Soul is a "Hopper" variant that shouldn't count toward the requirement
 * Hopper Lost Souls are special promo/variant cards that don't count
 */
function isHopperLostSoul(card: Card): boolean {
  if (!isLostSoul(card)) return false;
  
  const name = card.name?.toLowerCase() || "";
  
  // Check for "hopper" in the name or if it's a hopper variant
  return name.includes("hopper") || 
         name.includes("ii chronicles 28:13");
}

/**
 * Check if a card is a Dominant
 */
function isDominant(card: Card): boolean {
  return card.type?.toLowerCase() === "dominant" ||
         card.type?.toLowerCase() === "dominants" ||
         card.type?.toLowerCase().includes("dominant");
}

/**
 * Get minimum deck size based on format
 */
function getMinimumDeckSize(format?: string): number {
  return getFormatDef(format).main.min;
}

/**
 * Get maximum deck size based on format
 */
function getMaximumDeckSize(format?: string): number {
  return getFormatDef(format).main.max;
}

/**
 * Get maximum reserve size based on format
 */
function getMaximumReserveSize(format?: string): number {
  return getFormatDef(format).reserveMax;
}

/**
 * Validate Paragon deck requirements
 */
function validateParagonDeck(deck: Deck, paragon: Paragon, issues: ValidationIssue[]): ParagonBrigadeStats {
  // Main deck + Reserve only: the maybeboard is a scratchpad.
  const inDeck = deck.cards.filter((dc) => dc.zone !== 'maybeboard');
  const cards = inDeck.map((dc) => ({
    brigade: dc.card.brigade ?? "",
    alignment: dc.card.alignment ?? "",
    quantity: dc.quantity,
  }));

  for (const message of paragonShortfalls(paragon, cards)) {
    issues.push({ type: "error", category: "paragon", rule: "paragon-brigades", message });
  }

  const dominants = inDeck.filter((dc) => isDominant(dc.card)).reduce((sum, dc) => sum + dc.quantity, 0);
  if (dominants > 7) {
    issues.push({
      type: "error",
      category: "paragon",
      rule: "paragon-dominant-limit",
      message: `Paragon format allows maximum 7 Dominants (currently: ${dominants})`,
    });
  }

  return { counts: countParagonRequirements(paragon, cards), dominants };
}

/**
 * Validate a deck according to Redemption CCG rules
 */
export function validateDeck(deck: Deck): DeckValidation {
  const issues: ValidationIssue[] = [];
  
  // Calculate basic stats
  const mainDeckCards = deck.cards.filter((dc) => dc.zone === 'main');
  const reserveCards = deck.cards.filter((dc) => dc.zone === 'reserve');
  
  const mainDeckSize = mainDeckCards.reduce((sum, dc) => sum + dc.quantity, 0);
  const reserveSize = reserveCards.reduce((sum, dc) => sum + dc.quantity, 0);
  const totalCards = mainDeckSize + reserveSize;
  
  // Count Lost Souls (only in Main Deck for requirement calculation)
  // Exclude "Hopper" Lost Souls from the count as they don't count toward the requirement
  const mainDeckLostSouls = mainDeckCards
    .filter((dc) => isLostSoul(dc.card) && !isHopperLostSoul(dc.card))
    .reduce((sum, dc) => sum + dc.quantity, 0);
  
  const totalLostSoulCount = deck.cards
    .filter((dc) => dc.zone !== 'maybeboard' && isLostSoul(dc.card) && !isHopperLostSoul(dc.card))
    .reduce((sum, dc) => sum + dc.quantity, 0);

  // Count Dominants (maybeboard excluded — scratchpad)
  const dominantCount = deck.cards
    .filter((dc) => dc.zone !== 'maybeboard' && isDominant(dc.card))
    .reduce((sum, dc) => sum + dc.quantity, 0);
  
  // Lost Soul requirement based on Main Deck size ONLY
  const requiredLostSouls = getRequiredLostSouls(mainDeckSize);
  
  // Validation: Minimum deck size
  const minDeckSize = getMinimumDeckSize(deck.format);
  if (mainDeckSize < minDeckSize) {
    issues.push({
      type: "error",
      category: "size",
      message: `Main deck is too small: ${mainDeckSize} cards (minimum ${minDeckSize} for ${deck.format || "Type 1"})`,
    });
  }
  
  // Validation: Maximum deck size
  const maxDeckSize = getMaximumDeckSize(deck.format);
  if (mainDeckSize > maxDeckSize) {
    issues.push({
      type: "error",
      category: "size",
      message: `Main deck is too large: ${mainDeckSize} cards (maximum ${maxDeckSize} for ${deck.format || "Type 1"})`,
    });
  }
  
  // Validation: Lost Soul requirement (based on Main Deck size only)
  const isParagon = normalizeFormat(deck.format) === 'Paragon';
  
  if (isParagon) {
    // Paragon format: No Lost Souls allowed, not even a Hopper
    const lostSouls = [...mainDeckCards, ...reserveCards]
      .filter((dc) => isLostSoul(dc.card))
      .reduce((sum, dc) => sum + dc.quantity, 0);
    if (lostSouls > 0) {
      issues.push({
        type: "error",
        category: "souls",
        rule: "paragon-no-lost-souls",
        message: `Paragon format does not allow Lost Souls: found ${lostSouls} Lost Soul(s)`,
      });
    }
  } else if (mainDeckSize >= minDeckSize) {
    // Standard formats: Lost Soul requirements
    if (mainDeckLostSouls !== requiredLostSouls) {
      const mainDeckHoppers = mainDeckCards
        .filter((dc) => isHopperLostSoul(dc.card))
        .reduce((sum, dc) => sum + dc.quantity, 0);
      issues.push({
        type: "error",
        category: "souls",
        message: lostSoulCountMessage(mainDeckSize, mainDeckLostSouls, mainDeckHoppers, getRequiredLostSouls),
      });
    }
  }
  
  // Validation: Reserve size limit
  const maxReserveSize = getMaximumReserveSize(deck.format);
  if (reserveSize > maxReserveSize) {
    issues.push({
      type: "error",
      category: "reserve",
      message: `Reserve is too large: ${reserveSize} cards (maximum ${maxReserveSize} for ${deck.format || "Type 1"})`,
    });
  }
  
  if (isParagon && reserveSize < maxReserveSize) {
    issues.push({
      type: "error",
      category: "reserve",
      message: `Reserve has ${reserveSize} cards. Paragon requires exactly ${maxReserveSize}.`,
    });
  }

  // Validation: Dominants and Lost Souls cannot be in Reserve
  const reserveDominants = reserveCards.filter((dc) => isDominant(dc.card));
  const reserveLostSouls = reserveCards.filter((dc) => isLostSoul(dc.card));
  
  if (reserveDominants.length > 0) {
    reserveDominants.forEach((dc) => {
      issues.push({
        type: "error",
        category: "reserve",
        message: `Dominants cannot be in Reserve: "${dc.card.name}" must be in Main Deck`,
      });
    });
  }
  
  if (reserveLostSouls.length > 0) {
    reserveLostSouls.forEach((dc) => {
      issues.push({
        type: "error",
        category: "reserve",
        message: `Lost Souls cannot be in Reserve: "${dc.card.name}" must be in Main Deck`,
      });
    });
  }
  
  // Per-card copy limits (brigade-based max copies, same-card grouping) are not
  // checked in this legacy fallback — `utils/deckcheck` enforces them on save.
  
  // Validation: Dominant limits (max 1 per unique Dominant)
  const dominantQuantities = new Map<string, number>();
  
  deck.cards.forEach((dc) => {
    if (dc.zone === 'maybeboard') return;
    if (isDominant(dc.card)) {
      const key = dc.card.name.toLowerCase();
      dominantQuantities.set(key, (dominantQuantities.get(key) || 0) + dc.quantity);
    }
  });
  
  dominantQuantities.forEach((quantity, dominantName) => {
    if (quantity > 1) {
      issues.push({
        type: "error",
        category: "dominants",
        message: `Too many copies of Dominant "${dominantName}": ${quantity}/1 maximum`,
      });
    }
  });
  
  // Validation: Total Dominants cannot exceed required Lost Souls (based on deck size)
  // This means: 50-56 cards = max 7 Dominants, 57-63 = max 8 Dominants, etc.
  // Only enforce this rule when deck has reached minimum size threshold
  // SKIP for Paragon format (has separate max 7 dominants rule)
  const minDeckSizeForValidation = getMinimumDeckSize(deck.format);
  if (!isParagon && mainDeckSize >= minDeckSizeForValidation && dominantCount > requiredLostSouls) {
    issues.push({
      type: "error",
      category: "dominants",
      message: `Too many Dominants: ${dominantCount}/${requiredLostSouls} maximum for ${mainDeckSize}-card deck`,
    });
  }
  
  // Validation: Type 2 requires equal Good and Evil cards (in both main deck and reserve)
  const isType2 = normalizeFormat(deck.format) === 'T2';
  if (isType2) {
    // Check Main Deck - INCLUDE Lost Souls and Dominants in alignment check
    const mainGoodCards = deck.cards
      .filter((dc) => dc.zone === 'main' && dc.card.alignment?.toLowerCase() === "good")
      .reduce((sum, dc) => sum + dc.quantity, 0);

    const mainEvilCards = deck.cards
      .filter((dc) => dc.zone === 'main' && dc.card.alignment?.toLowerCase() === "evil")
      .reduce((sum, dc) => sum + dc.quantity, 0);
    
    if (mainGoodCards !== mainEvilCards && (mainGoodCards > 0 || mainEvilCards > 0)) {
      const difference = Math.abs(mainGoodCards - mainEvilCards);
      const needMore = mainGoodCards < mainEvilCards ? "Good" : "Evil";
      
      issues.push({
        type: "error",
        category: "format",
        message: `Main Deck: Need ${difference} more ${needMore} (${mainGoodCards} Good, ${mainEvilCards} Evil)`,
      });
    }
    
    // Check Reserve - INCLUDE Lost Souls and Dominants in alignment check
    const reserveGoodCards = deck.cards
      .filter((dc) => dc.zone === 'reserve' && dc.card.alignment?.toLowerCase() === "good")
      .reduce((sum, dc) => sum + dc.quantity, 0);

    const reserveEvilCards = deck.cards
      .filter((dc) => dc.zone === 'reserve' && dc.card.alignment?.toLowerCase() === "evil")
      .reduce((sum, dc) => sum + dc.quantity, 0);
    
    if (reserveGoodCards !== reserveEvilCards && (reserveGoodCards > 0 || reserveEvilCards > 0)) {
      const difference = Math.abs(reserveGoodCards - reserveEvilCards);
      const needMore = reserveGoodCards < reserveEvilCards ? "Good" : "Evil";
      
      issues.push({
        type: "error",
        category: "format",
        message: `Reserve: Need ${difference} more ${needMore} (${reserveGoodCards} Good, ${reserveEvilCards} Evil)`,
      });
    }
  }
  
  // Validation: Type 1 requires unique Lost Souls (no duplicates)
  // Exception: Lost Souls with no special ability can have multiples
  const isType1 = !isType2; // Type 1 if not Type 2
  if (isType1) {
    // Find Lost Soul duplicates (excluding those with no special ability).
    // Maybeboard is a scratchpad — never counts toward legality.
    const lostSoulCounts = deck.cards
      .filter((dc) => {
        if (dc.zone === 'maybeboard') return false;
        if (!isLostSoul(dc.card)) return false;
        // Allow multiples of Lost Souls with no special ability
        return hasSpecialAbilityText(dc.card.specialAbility);
      })
      .reduce((acc, dc) => {
        const key = `${dc.card.name}-${dc.card.set}`;
        if (!acc[key]) {
          acc[key] = { name: dc.card.name, count: 0 };
        }
        acc[key].count += dc.quantity;
        return acc;
      }, {} as Record<string, { name: string; count: number }>);
    
    const duplicateLostSouls = Object.values(lostSoulCounts).filter(ls => ls.count > 1);
    
    if (duplicateLostSouls.length > 0) {
      duplicateLostSouls.forEach(ls => {
        issues.push({
          type: "error",
          category: "souls",
          message: `Type 1 requires unique Lost Souls with special abilities: "${ls.name}" appears ${ls.count} times (must be 1)`,
        });
      });
    }
  }
  
  // Validation: Type 2 allows maximum 1 copy of each Lost Soul with a special ability
  // Exception: Lost Souls with no special ability can have unlimited copies
  if (isType2) {
    // Find Lost Souls with more than 1 copy (excluding those with no special ability).
    // Maybeboard is a scratchpad — never counts toward legality.
    const lostSoulCounts = deck.cards
      .filter((dc) => {
        if (dc.zone === 'maybeboard') return false;
        if (!isLostSoul(dc.card)) return false;
        // Allow unlimited copies of Lost Souls with no special ability
        return hasSpecialAbilityText(dc.card.specialAbility);
      })
      .reduce((acc, dc) => {
        const key = `${dc.card.name}-${dc.card.set}`;
        if (!acc[key]) {
          acc[key] = { name: dc.card.name, count: 0 };
        }
        acc[key].count += dc.quantity;
        return acc;
      }, {} as Record<string, { name: string; count: number }>);

    const excessLostSouls = Object.values(lostSoulCounts).filter(ls => ls.count > 1);

    if (excessLostSouls.length > 0) {
      excessLostSouls.forEach(ls => {
        issues.push({
          type: "error",
          category: "souls",
          message: `Type 2 allows maximum 1 copy of each Lost Soul with special abilities: "${ls.name}" appears ${ls.count} times (max 1)`,
        });
      });
    }
  }
  
  // Validation: Empty deck warning
  if (totalCards === 0) {
    issues.push({
      type: "info",
      category: "size",
      message: "Deck is empty",
    });
  }
  
  // Paragon format validation
  let paragonStats: ParagonBrigadeStats | undefined;
  const isParagonFormat = normalizeFormat(deck.format) === 'Paragon';
  
  if (isParagonFormat) {
    const paragon = deck.paragon ? getParagonByName(deck.paragon) : undefined;
    if (paragon) paragonStats = validateParagonDeck(deck, paragon, issues);
    // An error, not a warning: a Paragon deck can't be played without its Paragon,
    // and its brigade requirements can't be checked.
    const problem = paragonChoiceProblem(deck.paragon);
    if (problem) issues.push({ type: "error", category: "paragon", rule: "paragon-choice", message: problem });
  }
  
  // Determine if deck is valid (no errors, only warnings/info allowed)
  const isValid = !issues.some((issue) => issue.type === "error");
  
  return {
    isValid,
    issues,
    stats: {
      totalCards,
      mainDeckSize,
      reserveSize,
      lostSoulCount: mainDeckLostSouls,
      requiredLostSouls,
      dominantCount,
    },
    paragonStats,
  };
}

/**
 * Get a summary string of validation status
 */
export function getValidationSummary(validation: DeckValidation): string {
  if (validation.stats.totalCards === 0) {
    return "Empty deck";
  }
  
  if (validation.isValid) {
    return "✓ Passed Basic Checks";
  }
  
  const errorCount = validation.issues.filter((i) => i.type === "error").length;
  return `✗ ${errorCount} error${errorCount !== 1 ? "s" : ""}`;
}
