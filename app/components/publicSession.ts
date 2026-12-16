import { chatGPTSignOutPath, getAdminAccess, getChatGPTUser, isAdminUser } from "../chatgpt-auth";
import { accountRoad } from "../apliko/account-state";
import type { AccountNextStep, PublicSession } from "./SiteChrome";
import { staffModules } from "./staffModules";

/**
 * The signed-in person as the public pages show them, or null for a visitor.
 * Server only: it reads the session, so it must not be imported by a client component.
 */
export async function getPublicSession(signOutReturnTo = "/"): Promise<PublicSession | null> {
  const user = await getChatGPTUser();
  if (!user) return null;
  // A staff account may hold only some roles (on the Cloudflare runtime, from its assignment).
  const { roles } = getAdminAccess(user);
  return {
    displayName: user.displayName,
    email: user.email,
    admin: roles.length > 0,
    adminModules: staffModules(roles),
    signOutHref: chatGPTSignOutPath(signOutReturnTo),
  };
}

const REVIEW_STATUSES = new Set([
  "submitted",
  "local_review",
  "under_local_review",
  "additional_information_requested",
]);

/**
 * Where the signed-in person goes next from the home page, worded for where
 * their account stands: a member opens the portal, an applicant follows the
 * answer, and only an account without an application is asked to apply.
 */
export async function getAccountNextStep(): Promise<AccountNextStep | null> {
  const user = await getChatGPTUser();
  if (!user) return null;
  if (isAdminUser(user))
    return {
      href: "/admin",
      label: "Hap administratën",
      title: "Radhët të presin në administratë.",
      body: "Je kyçur me llogari administrative. Radhët dhe regjistrat të presin në administratë.",
    };
  const road = await accountRoad(user.userId);
  const status = road.application?.status;
  if (road.linkedMember || status === "approved")
    return {
      href: "/portal",
      label: "Hap portalin",
      title: "Portali yt të pret.",
      body: "Je anëtar. Qendrën, ngjarjet, njoftimet dhe votimet e tua i gjen në portal.",
    };
  if (road.pendingActivation)
    return {
      href: "/aktivizo",
      label: "Shiko kërkesën",
      title: "Kërkesa jote është në verifikim.",
      body: "Kërkesa për të lidhur anëtarësinë pret vendimin e një personi të autorizuar.",
      secondary: { href: "/portal", label: "Hap portalin" },
    };
  if (status && REVIEW_STATUSES.has(status))
    return {
      href: "/apliko",
      label: "Shiko statusin",
      title: "Aplikimi yt është në shqyrtim.",
      body:
        status === "additional_information_requested"
          ? "Qendra ka kërkuar informata shtesë. Statusin dhe kërkesën e saj i gjen te aplikimi dhe në portal."
          : "Aplikimi u dorëzua. Statusin dhe përgjigjen e Qendrës i gjen te aplikimi dhe në portal.",
      secondary: { href: "/portal", label: "Hap portalin" },
    };
  if (status === "suspended")
    return {
      href: "/portal#requests",
      label: "Hap Kërkesat e mia në portal",
      title: "Anëtarësia jote është e pezulluar.",
      body: "Për rishqyrtim, dërgo një kërkesë te «Kërkesat e mia» në portal.",
      secondary: { href: "/apliko", label: "Shiko statusin" },
    };
  if (status)
    return {
      href: "/apliko",
      label: "Shiko statusin",
      title: "Vendimi për aplikimin tënd është marrë.",
      body: "Vendimin, arsyen e tij dhe hapat që të mbeten i gjen te aplikimi dhe në portal.",
      secondary: { href: "/portal", label: "Hap portalin" },
    };
  return {
    href: "/apliko",
    label: "Vazhdo te aplikimi",
    title: "Aplikimi yt të pret.",
    body: "Llogaria është gati. Plotëso aplikimin; asgjë nuk dorëzohet pa e rishikuar ti.",
    secondary: { href: "/portal", label: "Hap portalin" },
  };
}
