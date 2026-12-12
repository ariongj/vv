import type { Metadata } from "next";
import { ActivationDemo, type ActivationBlock } from "./ActivationDemo";
import { accountRoad } from "../apliko/account-state";
import { requireChatGPTUser } from "../chatgpt-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Aktivizo llogarinë — Platforma e Anëtarësimit",
  description: "Lidh një anëtarësi ekzistuese me llogarinë e portalit.",
  robots: { index: false, follow: false },
};

export default async function ActivatePage() {
  const user = await requireChatGPTUser("/aktivizo");
  const road = await accountRoad(user.userId);

  // Activation is for members who have no account yet. An account that is
  // already a member or already applied is told so instead of being offered a
  // form the server refuses.
  let block: ActivationBlock | null = null;
  if (road.linkedMember) block = { kind: "member", reference: road.linkedMember };
  else if (road.application?.status === "approved") block = { kind: "member" };
  else if (road.application?.status === "suspended") block = { kind: "suspended" };
  else if (road.application && !["declined", "withdrawn", "archived"].includes(road.application.status))
    block = { kind: "application", reference: road.application.reference };

  return <ActivationDemo account={{ displayName: user.displayName, email: user.email }} block={block} />;
}
