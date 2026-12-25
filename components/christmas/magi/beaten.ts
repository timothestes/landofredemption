const BEATEN = "magi-beaten";

/** How many times the wise men have come to the house on this device. */
export function wins(): number {
  try {
    return Number(localStorage.getItem(BEATEN)) || 0;
  } catch {
    return 0;
  }
}
export function addWin() {
  try {
    localStorage.setItem(BEATEN, String(wins() + 1));
  } catch {
    // Storage is off or full: they get the first road again.
  }
}
