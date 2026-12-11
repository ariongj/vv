export function contentLanguage(value: unknown): "sq" | "sr" | "en" {
  const name = String(value ?? "").toLowerCase();
  if (["sr", "srpski"].includes(name)) return "sr";
  if (["en", "english"].includes(name)) return "en";
  return "sq";
}

// Never synthesize translations or blend languages without a visible notice.
export function localizedContent<T extends { language?: unknown }>(rows: T[], requested: unknown) {
  const language = contentLanguage(requested);
  const exact = rows.filter((row) => row.language === language);
  const fallback = language !== "sq" && exact.length === 0;
  return {
    items: (fallback ? rows.filter((row) => row.language === "sq") : exact).slice(0, 20),
    language: { requested: language, resolved: fallback ? "sq" : language, fallback },
  };
}
