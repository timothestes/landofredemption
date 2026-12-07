/**
 * A URL with everything from the first `#` cut off. Vercel Analytics and Speed Insights report location.href,
 * and the judge invite link carries its secret in the fragment (design 2026-12-06 §6.1).
 */
export function withoutFragment(url: string): string {
  const hash = url.indexOf("#");
  return hash === -1 ? url : url.slice(0, hash);
}
