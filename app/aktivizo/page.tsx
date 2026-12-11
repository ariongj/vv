import type { Metadata } from "next";
import { ActivationDemo } from "./ActivationDemo";
import { requireChatGPTUser } from "../chatgpt-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Aktivizo llogarinë — Platforma e Anëtarësimit",
  description: "Lidh një anëtarësi ekzistuese me llogarinë e portalit.",
  robots: { index: false, follow: false },
};
export default async function ActivatePage() {
  await requireChatGPTUser("/aktivizo");
  return <ActivationDemo />;
}
