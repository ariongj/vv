import { ensureDemoTables } from "./demo-db";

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
export function receiptText(item: ContributionReceipt) {
  return `REGJISTËR KONTRIBUTI QA\n\nReferenca: ${item.transaction_reference}\nData: ${new Date(item.created_at).toISOString()}\nShuma: EUR ${(item.amount_cents / 100).toFixed(2)}\nStatusi: ${item.status}\n\nAsnjë pagesë reale nuk u krye. Ky dokument nuk është faturë fiskale.\nKontributi është vullnetar dhe nuk ndryshon të drejtat e anëtarësimit.\n`;
}
