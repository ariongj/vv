/**
 * The real wait before another attempt, in words: "pas rreth 20 minutash" or,
 * for a daily budget, "pas rreth 23 orësh". It always matches the Retry-After
 * header sent beside it, so whoever waits as told is not refused again.
 */
export function waitPhrase(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes <= 90) return minutes === 1 ? "pas rreth një minute" : `pas rreth ${minutes} minutash`;
  const hours = Math.ceil(minutes / 60);
  return `pas rreth ${hours} orësh`;
}
