// Who is reading a public page, and where each way of taking part leads them. A visitor goes through
// sign-in and comes back to the part of the portal, or the very event, they asked for; a member opens it
// directly; an account without an active membership is told what opens later; a staff account never
// enters the member portal and is led to the console modules its roles open.

import type { ShellIconName } from "../components/ShellIcon";
import type { AccountNextStep, PublicSession } from "../components/SiteChrome";
import type { StaffModule } from "../components/staffModules";
import { signInPath } from "../login/destination";
import { portalEventPath } from "@/lib/event-address";

/**
 * - visitor: nobody is signed in.
 * - account: signed in without an active membership (no application yet, in review, awaiting
 *   activation, suspended or declined).
 * - member: an active member.
 * - staff: an administrative account.
 */
export type Reader = "visitor" | "account" | "member" | "staff";

/** The parts of the member portal a public page may link to (its hash modules). */
export type PortalSection =
  "events" | "notifications" | "ideas" | "voting" | "volunteer" | "contributions" | "requests" | "privacy";

/**
 * getAccountNextStep() leads an active member, and only a member, to the portal's front page; every
 * other account is led to what stands in its way (the application, the activation or a privacy request).
 */
export function readerOf(session: PublicSession | null, next: AccountNextStep | null): Reader {
  if (!session) return "visitor";
  if (session.admin) return "staff";
  return next?.href === "/portal" ? "member" : "account";
}

/** An address in the portal: opened directly when signed in, through sign-in and back to it for a visitor. */
function throughSignIn(reader: Reader, path: string) {
  return reader === "visitor" ? signInPath(path) : path;
}

/** A part of the portal: opened directly when signed in, through sign-in and back to it for a visitor. */
export function portalHref(reader: Reader, section: PortalSection) {
  return throughSignIn(reader, `/portal#${section}`);
}

/** The portal's events on their month view, for a signed-in person who is not staff. */
export const PORTAL_CALENDAR = "/portal#kalendari";

/**
 * The registration link of one public event: that event's row in the portal's Ngjarjet, where its
 * "Regjistrohu" is. Opened directly when signed in; a visitor signs in and lands on the same row. A staff
 * account never registers and never gets a portal link, so it gets none.
 */
export function portalEventHref(reader: Reader, eventId: string): string | null {
  return reader === "staff" ? null : throughSignIn(reader, portalEventPath(eventId));
}

/** A console module when one of the roles opens it; the console's front page otherwise. */
export function consoleHref(session: PublicSession, module: StaffModule) {
  return session.adminModules.includes(module) ? `/admin#${module}` : "/admin";
}

/** How a way of taking part stands for the reader: open to them, or what it still needs. */
export type Standing = { label: string; open: boolean };

/** The standing of a part of the portal that only active members use: votes, ideas, volunteering. */
export function memberStanding(reader: Reader): Standing {
  if (reader === "member") return { label: "E hapur për ty", open: true };
  if (reader === "visitor") return { label: "Për anëtarët · me hyrje", open: false };
  return { label: "Për anëtarët aktivë", open: false };
}

/** The standing of a part of the portal that every account uses: events, answers, privacy. */
export function accountStanding(reader: Reader): Standing {
  if (reader === "visitor") return { label: "Me llogari", open: false };
  if (reader === "staff") return { label: "Për llogaritë e anëtarëve", open: false };
  return { label: "E hapur për ty", open: true };
}

/** A tile of the shortcuts at the top of the page, with the line icon that opens it. */
export type Shortcut = { href: string; title: string; text: string; standing: Standing; icon: ShellIconName };

const IN_ROLE: Standing = { label: "Sipas rolit tënd", open: true };

/**
 * What people come for most often, each leading straight to its place: the votes, the calendar, event
 * registration and the answers to what they sent. A staff account gets the console's modules instead.
 */
export function shortcuts(reader: Reader, session: PublicSession | null): Shortcut[] {
  // The public calendar is read without signing in. A signed-in person opens their own in the portal, on its
  // month view, where the meetings of their Qendra are too; a staff account never enters the portal.
  const calendar: Shortcut =
    reader === "visitor"
      ? {
          href: "/ngjarjet",
          title: "Kalendari i ngjarjeve",
          icon: "calendar",
          text: "Takimet publike sipas datës, me orë dhe vend. Pa hyrë në llogari.",
          standing: { label: "Pa hyrje", open: true },
        }
      : reader === "staff"
        ? {
            href: "/ngjarjet",
            title: "Kalendari publik",
            icon: "calendar",
            text: "Ngjarjet kombëtare ashtu siç i sheh publiku.",
            standing: { label: "Publik", open: true },
          }
        : {
            href: PORTAL_CALENDAR,
            title: "Kalendari i ngjarjeve",
            icon: "calendar",
            text: "Takimet për ty, sipas muajit, te pamja Kalendari e portalit.",
            standing: accountStanding(reader),
          };
  if (reader === "staff" && session) {
    const staff: Shortcut[] = [];
    if (session.adminModules.includes("events"))
      staff.push({
        href: "/admin#events",
        title: "Ngjarjet në administratë",
        icon: "clipboard",
        text: "Draftet, publikimi dhe regjistrimet, sipas rolit tënd.",
        standing: IN_ROLE,
      });
    staff.push(calendar);
    if (session.adminModules.includes("finance"))
      staff.push({
        href: "/admin#finance",
        title: "Financat",
        icon: "banknote",
        text: "Regjistri i kontributeve dhe eksportet financiare.",
        standing: IN_ROLE,
      });
    staff.push({
      href: "/admin",
      title: "Administrata",
      icon: "grid",
      text: "Paneli kryesor, me modulet që hapin rolet e tua.",
      standing: IN_ROLE,
    });
    return staff;
  }
  return [
    {
      href: portalHref(reader, "voting"),
      title: "Voto në konsultime",
      icon: "ballot",
      text: "Votimet ku ke të drejtë, me rregullat dhe rezultatet e tyre.",
      standing: memberStanding(reader),
    },
    calendar,
    {
      href: portalHref(reader, "events"),
      title: "Regjistrohu në një ngjarje",
      icon: "enter",
      text: "Konfirmo pjesëmarrjen, hyr në listën e pritjes ose anuloje.",
      standing: accountStanding(reader),
    },
    {
      href: portalHref(reader, "notifications"),
      title: "Ndiq përgjigjet",
      icon: "bell",
      text: "Përgjigjet mbërrijnë te Njoftimet, dhe secili njoftim të çon te ajo për të cilën flet.",
      standing: accountStanding(reader),
    },
  ];
}
