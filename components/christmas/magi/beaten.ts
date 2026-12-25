const BEATEN = "magi-beaten";

/** The highest level that the wise men have come to the house on, on this device. */
export function beaten(): number {
  try {
    return Number(localStorage.getItem(BEATEN)) || 0;
  } catch {
    return 0;
  }
}
export function beat(level: number) {
  try {
    localStorage.setItem(BEATEN, String(Math.max(level, beaten())));
  } catch {
    // Storage is off or full: the next level opens for this game only.
  }
}
