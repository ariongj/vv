import { ensureDemoTables } from "./demo-db";
import { formatCents } from "./format";

export type ContributionReceipt = {
  id: string;
  transaction_reference: string;
  amount_cents: number;
  payment_type: string;
  status: string;
  created_at: number;
};
export async function ownedReceipt(userId: string, id: string) {
  if (!id || id.length > 160) return null;
  const db = await ensureDemoTables();
  return db
    .prepare(
      "SELECT id, transaction_reference, amount_cents, payment_type, status, created_at FROM demo_contributions WHERE id = ? AND user_id = ? LIMIT 1",
    )
    .bind(id, userId)
    .first<ContributionReceipt>();
}
// The same words and money format as the receipt page and the portal history.
const RECEIPT_STATUS_LABELS: Record<string, string> = {
  simulated: "Simulim, pa pagesë",
};
const RECEIPT_TYPE_LABELS: Record<string, string> = {
  one_time: "Kontribut i vetëm",
  recurring: "Kontribut mujor",
};

/** Calendar date and time as people in Kosovo read it, e.g. 2026-09-13 02:00. */
function receiptMoment(timestamp: number) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Belgrade",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

export function receiptText(item: ContributionReceipt) {
  const type = RECEIPT_TYPE_LABELS[item.payment_type];
  return [
    "REGJISTËR KONTRIBUTI QA",
    "",
    `Referenca: ${item.transaction_reference}`,
    `Data: ${receiptMoment(item.created_at)} (ora e Prishtinës)`,
    `Shuma: ${formatCents(item.amount_cents, { cents: "always" })}`,
    ...(type ? [`Lloji: ${type}`] : []),
    `Statusi: ${RECEIPT_STATUS_LABELS[item.status] ?? item.status}`,
    "",
    "Asnjë pagesë reale nuk u krye. Ky dokument nuk është faturë fiskale.",
    "Kontributi është vullnetar dhe nuk ndryshon të drejtat e anëtarësimit.",
    "",
  ].join("\n");
}
