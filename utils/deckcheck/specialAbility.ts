/**
 * Whether a card's text box holds a special ability. Empty text doesn't, and
 * neither does text that only says the card has none: End of Times' Lost Soul
 * "Meek" is printed "Meek (has no special ability)".
 */
export function hasSpecialAbilityText(text: string | undefined): boolean {
  const t = (text ?? "").trim();
  return t !== "" && !/^(\S+\s+)?\(has no special ability\)$/i.test(t);
}
