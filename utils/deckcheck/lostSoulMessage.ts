/**
 * The Lost Soul count error, written for a player who doesn't know the rule:
 * what the deck needs and why (its size), what it has, and what to change.
 *
 * `requiredFor` is the format's Lost Soul chart. Adding or removing a Lost Soul
 * changes the deck size, which can change the requirement, so the fix is only
 * "add" or "remove" when the chart still agrees afterwards; otherwise it is a
 * swap, which keeps the size.
 */
export function lostSoulCountMessage(
  mainDeckSize: number,
  counting: number,
  hoppers: number,
  requiredFor: (mainDeckSize: number) => number
): string {
  const required = requiredFor(mainDeckSize);
  const tooMany = counting > required;
  const n = Math.abs(counting - required);
  const one = n === 1;
  const notHopper = hoppers > 0 ? (one ? " (not a Hopper)" : " (not Hoppers)") : "";
  const lostSouls = `${n} Lost Soul${one ? "" : "s"}${notHopper}`;

  let fix: string;
  if (tooMany) {
    fix =
      requiredFor(mainDeckSize - n) === required
        ? `Remove ${lostSouls}.`
        : `Swap ${lostSouls} for ${one ? "another card" : "other cards"}.`;
  } else {
    fix =
      requiredFor(mainDeckSize + n) === required
        ? `Add ${lostSouls}.`
        : `Swap ${n} card${one ? "" : "s"} for ${one ? "a Lost Soul" : "Lost Souls"}${notHopper}.`;
  }

  const hopperNote = hoppers > 0 ? " (Hopper Lost Souls don't count)" : "";
  return `Too ${tooMany ? "many" : "few"} Lost Souls: a ${mainDeckSize}-card main deck needs exactly ${required}, and yours has ${counting}${hopperNote}. ${fix}`;
}
