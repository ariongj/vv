// How the administration console searches people by name and orders its
// lists. Kept free of imports so the tests can load the file on its own.

/**
 * The words of a name search, lower case and without diacritics, so "endrra",
 * "Ëndrra" and "ËNDRRA" are the same word and "cela" finds "Çela". Only
 * letters, digits and dashes are kept; at most four words are used.
 */
export function nameSearchWords(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/[\s-]+/)
    .filter((word) => word.length > 0)
    .slice(0, 4)
    .map((word) => word.slice(0, 40));
}

/**
 * A stored name in the same form as the search words, in SQL. SQLite lowers
 * only ASCII letters, so the Albanian letters with diacritics are replaced
 * first; dashes become spaces so every part of a compound surname matches.
 */
export function foldedNameSql(expression: string) {
  return `(' ' || replace(lower(replace(replace(replace(replace(${expression}, 'Ë', 'e'), 'ë', 'e'), 'Ç', 'c'), 'ç', 'c')), '-', ' '))`;
}

/**
 * A text that can be the beginning of a reference: only the letters A–Z,
 * digits and dashes. "Çela" is never cut down to a reference search for "ELA".
 */
export function looksLikeReference(text: string) {
  return /^[A-Za-z0-9-]+$/.test(text.trim());
}

/** The order of a list as the console asks for it; anything else falls back to the default. */
export function listOrder(value: string | null, allowed: readonly string[], fallback: string) {
  return value && allowed.includes(value) ? value : fallback;
}
