import { ANNUAL_CONTRIBUTION_CEILING_EUR, contributionCents } from "@/app/api/demo/rules";
import { formatMoney, parseAmount } from "@/lib/format";

/** Bounds of the guest preview. QA values only: not a payment authorization or a statutory limit. */
export const PREVIEW_MINIMUM_EUR = 1;
export const PREVIEW_MAXIMUM_EUR = ANNUAL_CONTRIBUTION_CEILING_EUR;

/**
 * The amount a guest typed, in whole cents, or null when it is not an amount
 * within the preview bounds. Text is read the way people write it ("2.000",
 * "12,50", "25 €"); the cents and the ceiling follow the data API's own rules.
 */
export function previewAmountCents(value: string): number | null {
  const euros = parseAmount(value);
  const cents = euros === null ? null : contributionCents(euros);
  if (cents === null) return null;
  return cents >= PREVIEW_MINIMUM_EUR * 100 && cents <= PREVIEW_MAXIMUM_EUR * 100 ? cents : null;
}

/** What is wrong with the typed amount, as a sentence for the field, or null when it is fine. */
export function previewAmountProblem(value: string): string | null {
  if (!value.trim()) return "Zgjidh një nga shumat ose shkruaj një shumë.";
  const euros = parseAmount(value);
  if (euros === null || contributionCents(euros) === null)
    return "Shkruaj shumën vetëm me shifra, për shembull 10 ose 12,50.";
  if (previewAmountCents(value) === null)
    return `Për këtë provë zgjidh një shumë nga ${formatMoney(PREVIEW_MINIMUM_EUR)} deri në ${formatMoney(PREVIEW_MAXIMUM_EUR)}.`;
  return null;
}
