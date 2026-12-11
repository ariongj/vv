// Source-text assertions must not depend on how the code is formatted.
// `compact` removes all whitespace so patterns describe tokens, not layout.
export const compact = (text) => text.replace(/\s+/g, "");
