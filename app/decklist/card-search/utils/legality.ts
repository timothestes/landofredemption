import type { DeckCheckIssue, DeckCheckResult } from "@/utils/deckcheck/types";
import { normalizeFormat } from "@/lib/formats";
import type { DeckValidation } from "./deckValidation";

export interface RuleCategory {
  id: string;
  label: string;
  ruleIds: string[];
}

export const T1_RULE_CATEGORIES: RuleCategory[] = [
  { id: "structure", label: "Deck Structure", ruleIds: ["t1-deck-size", "t1-reserve-size", "t1-reserve-contents"] },
  { id: "lost-souls", label: "Lost Souls", ruleIds: ["t1-lost-soul-count"] },
  { id: "dominants", label: "Dominants", ruleIds: ["t1-dominant-limit", "t1-dominant-unique", "t1-mutual-exclusion"] },
  {
    id: "quantities",
    label: "Copies per Card",
    ruleIds: [
      "t1-quantity-multi-brigade",
      "t1-quantity-ls-ability",
      "t1-quantity-special-ability",
      "t1-quantity-vanilla",
      "t1-special-card",
      "t1-character-alias",
    ],
  },
  { id: "pool", label: "Allowed Sets", ruleIds: ["pool-legality"] },
  { id: "banned", label: "Banned Cards", ruleIds: ["banned-card"] },
  { id: "sites-cities", label: "Sites & Cities", ruleIds: ["t1-sites-cities"] },
];

export const T2_RULE_CATEGORIES: RuleCategory[] = [
  { id: "structure", label: "Deck Structure", ruleIds: ["t2-deck-size", "t2-reserve-size", "t1-reserve-contents"] },
  { id: "lost-souls", label: "Lost Souls", ruleIds: ["t2-lost-soul-count"] },
  { id: "dominants", label: "Dominants", ruleIds: ["t1-dominant-limit", "t1-dominant-unique", "t1-mutual-exclusion"] },
  { id: "quantities", label: "Copies per Card", ruleIds: ["t2-copy-limit", "t2-ls-ability", "t1-special-card", "t1-character-alias"] },
  { id: "balance", label: "Good/Evil Balance", ruleIds: ["t2-good-evil-balance"] },
  { id: "pool", label: "Allowed Sets", ruleIds: ["pool-legality"] },
  { id: "banned", label: "Banned Cards", ruleIds: ["banned-card"] },
  { id: "sites-cities", label: "Sites & Cities", ruleIds: ["t1-sites-cities"] },
];

/**
 * Paragon: the server's rules plus the builder's Paragon-only checks
 * (`paragon-*` rule ids on the client issues). The t1-* size / soul / dominant
 * ids are what the builder's own check reports before the server answers.
 */
export const PARAGON_RULE_CATEGORIES: RuleCategory[] = [
  { id: "structure", label: "Deck Structure", ruleIds: ["paragon-deck-size", "t1-deck-size", "t1-reserve-size", "t1-reserve-contents"] },
  { id: "paragon", label: "Paragon", ruleIds: ["paragon-choice", "paragon-brigades"] },
  { id: "lost-souls", label: "Lost Souls", ruleIds: ["paragon-no-lost-souls", "t1-lost-soul-count"] },
  { id: "dominants", label: "Dominants", ruleIds: ["paragon-dominant-limit", "t1-dominant-limit", "t1-dominant-unique", "t1-mutual-exclusion"] },
  {
    id: "quantities",
    label: "Copies per Card",
    ruleIds: [
      "t1-quantity-multi-brigade",
      "t1-quantity-ls-ability",
      "t1-quantity-special-ability",
      "t1-quantity-vanilla",
      "t1-special-card",
      "t1-character-alias",
    ],
  },
  { id: "pool", label: "Allowed Sets", ruleIds: ["pool-legality"] },
  { id: "sites-cities", label: "Sites & Cities", ruleIds: ["t1-sites-cities"] },
];

export function ruleCategoriesFor(format?: string): RuleCategory[] {
  const f = normalizeFormat(format);
  if (f === "T2") return T2_RULE_CATEGORIES;
  if (f === "Paragon") return PARAGON_RULE_CATEGORIES;
  return T1_RULE_CATEGORIES;
}

/**
 * The server deck check has no Paragon brigade, Lost Soul, Dominant-limit or
 * Paragon-choice rules, so for a Paragon deck its answer alone can call an
 * illegal deck legal. Add the builder's Paragon-only issues to it, and count the
 * deck legal only when those pass too. Other formats are returned unchanged.
 */
export function withClientParagonIssues(
  server: DeckCheckResult | null,
  client: DeckValidation,
  format?: string,
): DeckCheckResult | null {
  if (!server || normalizeFormat(format) !== "Paragon") return server;

  const serverRules = new Set(server.issues.map((i) => i.rule));
  const extra: DeckCheckIssue[] = client.issues
    .filter((i) => i.rule && !serverRules.has(i.rule))
    .map((i) => ({ type: i.type, rule: i.rule as string, message: i.message }));
  if (extra.length === 0) return server;

  return {
    ...server,
    valid: server.valid && !extra.some((i) => i.type === "error"),
    issues: [...server.issues, ...extra],
  };
}

export interface IssueGroup extends RuleCategory {
  errors: DeckCheckIssue[];
}

/**
 * Error issues grouped by category, in category order. An error whose rule is in
 * no category goes under "Other", so the groups always list every error that the
 * "Not Tournament Legal: N Issues" header counts.
 */
export function groupErrors(issues: DeckCheckIssue[], categories: RuleCategory[]): IssueGroup[] {
  const errors = issues.filter((i) => i.type === "error");
  const known = new Set(categories.flatMap((c) => c.ruleIds));
  const groups: IssueGroup[] = categories
    .map((c) => ({ ...c, errors: errors.filter((i) => c.ruleIds.includes(i.rule)) }))
    .filter((g) => g.errors.length > 0);
  const other = errors.filter((i) => !known.has(i.rule));
  if (other.length > 0) groups.push({ id: "other", label: "Other", ruleIds: [], errors: other });
  return groups;
}
