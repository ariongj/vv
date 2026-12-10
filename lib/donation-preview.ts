/** QA amount validation only. Not a payment authorization or statutory limit. */
export function previewAmountCents(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d{1,4}(?:\.\d{1,2})?$/u.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return cents >= 100 && cents <= 200000 ? cents : null;
}
