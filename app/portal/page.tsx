import type { Metadata } from "next";
import { MemberPortal } from "./PortalClient";
import { chatGPTSignOutPath, requireChatGPTUser } from "../chatgpt-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Portali i Anëtarit",
  description: "Portal mobil për statusin, ngjarjet, idetë, votimet, kontributet dhe privatësinë.",
  robots: { index: false, follow: false },
};
export default async function PortalPage() {
  const user = await requireChatGPTUser("/portal");
  return (
    <MemberPortal
      session={{ displayName: user.displayName, email: user.email }}
      logoutHref={chatGPTSignOutPath("/login")}
    />
  );
}
