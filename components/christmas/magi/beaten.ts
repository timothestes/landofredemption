const BEATEN = "magi-beaten";

/** Whether the wise men have been brought all the way home on this device. */
export function hasBeaten(): boolean {
  try {
    return localStorage.getItem(BEATEN) === "1";
  } catch {
    return false;
  }
}
export function setBeaten() {
  try {
    localStorage.setItem(BEATEN, "1");
  } catch {
    // Storage is off or full: they get the first road again.
  }
}
