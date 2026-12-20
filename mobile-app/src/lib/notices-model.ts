// Where a notice leads and how it is drawn, as the website's notifications decide it
// (app/portal/Notifications.tsx and openTarget in app/portal/PortalClient.tsx). The
// rules live in .tsx files of the website, so they are copied here for the app's
// routes. Nothing here renders anything.

import { router } from "expo-router";

import type { PortalData, PortalNotification } from "@/app/portal/portal-data";
import { formatDateTime, formatTime, relativeDay } from "@/lib/format";
import { organizationUnit } from "@/lib/organization";

import type { IconName } from "~/ui/Icon";

/** Where a notice leads: a label for the way on, and the way itself. */
export type FollowUp = { label: string; go: () => void; target: boolean };

/** The drawing for each kind of notice; a kind without one of its own is a bell. */
const NOTICE_ICONS: Record<string, IconName> = {
  Anëtarësim: "idcard",
  Ngjarje: "calendar",
  Ide: "lightbulb",
  Votim: "ballot",
  Privatësi: "shield",
  Qendra: "megaphone",
};

export const noticeIcon = (item: PortalNotification): IconName =>
  NOTICE_ICONS[item.notification_type] ?? "bell";

/** The notice that an application was received predates any decision, so it never promises the member card. */
const SUBMITTED_TITLE = "Aplikimi u dorëzua";
/** The start of the notice sent when an event the member registered for is cancelled. */
const CANCELLED_TITLE = "Ngjarja u anulua";

/**
 * The follow-up of a notice that names its item. Polls and ideas belong to active
 * members, so without membership those notices lead nowhere, as on the website.
 */
function targetFollowUp(item: PortalNotification, data: PortalData, member: boolean): FollowUp | undefined {
  const type = item.target_type;
  const id = item.target_id;
  if (!type || !id) return undefined;
  if (type === "event")
    return {
      label: item.title.startsWith(CANCELLED_TITLE) ? "Shiko anulimin" : "Shiko ngjarjen",
      go: () => router.push({ pathname: "/event/[id]", params: { id } }),
      target: true,
    };
  if (type === "poll" && member)
    return {
      label: "Hap votimin",
      go: () => router.push({ pathname: "/poll/[id]", params: { id } }),
      target: true,
    };
  if (type === "idea" && member)
    return {
      label: "Lexo përgjigjen",
      go: () => router.push({ pathname: "/ideas", params: { focus: id } }),
      target: true,
    };
  if (type === "privacy_request")
    return {
      label: "Shiko kërkesën",
      // A request no longer in the member's list opens the list instead.
      go: () =>
        data.privacyRequests.some((request) => request.id === id)
          ? router.push({ pathname: "/request/[id]", params: { id } })
          : router.navigate("/requests"),
      target: true,
    };
  return undefined;
}

/**
 * Where a notice of this kind leads when it names no item it can open. A decision on
 * the application leads to its status, or to the member card once it is approved; a
 * reply to an idea leads to the ideas.
 */
function kindFollowUp(item: PortalNotification, member: boolean): FollowUp | undefined {
  switch (item.notification_type) {
    case "Anëtarësim":
      if (member && item.title !== SUBMITTED_TITLE)
        return { label: "Shiko kartelën e anëtarit", go: () => router.push("/card"), target: false };
      return {
        label: member ? "Shiko statusin e anëtarësimit" : "Shiko statusin e aplikimit",
        go: () => router.push("/application"),
        target: false,
      };
    case "Ngjarje":
      return { label: "Hap ngjarjet", go: () => router.navigate("/events"), target: false };
    case "Ide":
      return member
        ? { label: "Shiko idetë e tua", go: () => router.push("/ideas"), target: false }
        : undefined;
    case "Votim":
      return member
        ? { label: "Hap votimin", go: () => router.navigate("/voting"), target: false }
        : undefined;
    case "Privatësi":
      return { label: "Shiko kërkesat e tua", go: () => router.navigate("/requests"), target: false };
    default:
      return undefined;
  }
}

export function followUpFor(item: PortalNotification, data: PortalData): FollowUp | undefined {
  const member = data.hasActiveMembership;
  return targetFollowUp(item, data, member) ?? kindFollowUp(item, member);
}

/** The unit a notice was sent for, when it is not the whole organisation. */
export function noticeUnit(item: PortalNotification) {
  if (!item.target_unit_id || item.target_unit_id === "national") return null;
  return organizationUnit(item.target_unit_id)?.name ?? null;
}

/** "Sot, 14:05", "Dje, 09:12" or "12 dhj 2026, 18:30". */
export function noticeTime(at: number, now: number) {
  const day = relativeDay(at, now);
  if (day === "sot") return `Sot, ${formatTime(at)}`;
  if (day === "dje") return `Dje, ${formatTime(at)}`;
  return formatDateTime(at, "short");
}
