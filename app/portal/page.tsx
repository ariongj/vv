import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { MemberPortal } from "./PortalClient";
import { chatGPTSignOutPath, isAdminUser, requireChatGPTUser } from "../chatgpt-auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Portali i Anëtarit",
  description: "Portal mobil për statusin, ngjarjet, idetë, votimet, kontributet dhe privatësinë.",
  robots: { index: false, follow: false },
};
export default async function PortalPage() {
  const user = await requireChatGPTUser("/portal");
  // An administrative account is staff, never a member: the data API refuses it every member action. It gets
  // 403 and the page in forbidden.tsx, which says so in words and leads to the console, before any portal renders.
  if (isAdminUser(user)) forbidden();
  return (
    <MemberPortal
      session={{ displayName: user.displayName, email: user.email }}
      logoutHref={chatGPTSignOutPath("/login")}
    />
  );
}
