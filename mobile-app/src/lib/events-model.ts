// The meetings as the portal's events module words them: who organises a meeting,
// what a registration came to, what the cancel confirmation asks, and the search of
// the list. Copied from app/portal/EventRow.tsx and app/portal/MemberEvents.tsx,
// which the app may not import; keep the sentences the same as there.

import { type CancelledEvent, type MemberEvent, PortalError, type Tone } from "@/app/portal/portal-data";
import { organizationUnit } from "@/lib/organization";

/** With this many places left or fewer, a meeting says so before the member registers. */
export const FEW_PLACES = 5;
/** What happens on the waiting list, said next to the button that leads there. */
export const WAITLIST_HINT = "Nëse lirohet një vend, regjistrimi konfirmohet vetë dhe merr njoftim.";
/** Said when a place freed while the screen was open went to the member. */
export const PROMOTED_MESSAGE = "U lirua një vend: regjistrimi yt u konfirmua.";
/** What the organiser of a meeting sees of a registration, as the web's note says it. */
export const PRIVACY_NOTE =
  "Ekipi që e organizon takimin sheh vetëm sa veta janë regjistruar dhe sa presin; regjistrimi shënohet në regjistrin e auditimit. Kur vendet plotësohen, kërkesat e reja kalojnë në listën e pritjes dhe një anulim ia liron vendin personit të radhës.";
/** Under the way to mark a cancelled meeting in the member's calendar. */
export const CANCELLED_CALENDAR_HINT =
  "Nëse e ke shtuar në kalendar, disa kalendarë e shënojnë si të anuluar; në të tjerët fshije me dorë.";
/** The calendar file builder says the same when a meeting has no description. */
export const NO_DESCRIPTION = "Organizatori nuk ka shtuar ende përshkrim.";

/** Who organises a meeting, as the console names the unit. */
export const organizerOf = (event: Pick<MemberEvent, "target_unit_id">) =>
  organizationUnit(event.target_unit_id || "national")?.name ?? "";

const fold = (text: string) => text.toLocaleLowerCase("sq");

/** Whether a meeting matches what the member typed: its title, place or organiser. */
export function matchesQuery(
  event: Pick<MemberEvent, "title" | "location" | "target_unit_id">,
  query: string,
) {
  const needle = fold(query.trim());
  return !needle || fold(`${event.title} ${event.location ?? ""} ${organizerOf(event)}`).includes(needle);
}

/** What came of a change to a registration, as a notice says it. */
export type Outcome = { tone: Tone; title: string; body?: string; calendar?: boolean };

/** The outcome of a stored registration, by the state the server answered with. */
export function savedOutcome(saved: string, before: string): Outcome {
  if (saved === "waitlist")
    return {
      tone: "warning",
      title: "Je në listën e pritjes",
      body: "Vendet janë plotësuar, prandaj je në listën e pritjes. Nëse lirohet një vend, regjistrimi konfirmohet vetë dhe merr njoftim në portal.",
    };
  if (saved === "cancelled")
    return {
      tone: "success",
      title:
        before === "waitlist" ? "U hoqe nga lista e pritjes." : "Regjistrimi u anulua dhe vendi yt u lirua.",
    };
  return {
    tone: "success",
    title: "Pjesëmarrja jote u konfirmua.",
    body: "Shtoje në kalendarin tënd që të mos e harrosh.",
    calendar: true,
  };
}

/** The outcome of a registration the server refused, with its own sentence when it wrote one. */
export function refusedOutcome(error: unknown, status: "going" | "cancelled"): Outcome {
  const fallback =
    status === "going"
      ? "Regjistrimi nuk u ruajt. Provo përsëri."
      : "Anulimi nuk u ruajt. Regjistrimi yt mbetet siç ishte; provo përsëri.";
  return {
    tone: "accent",
    title: status === "going" ? "Regjistrimi nuk u ruajt" : "Anulimi nuk u ruajt",
    body: error instanceof PortalError ? error.message : fallback,
  };
}

/** The question before a registration or a place on the waiting list is given up, and its two answers. */
export function cancelQuestion(waiting: boolean) {
  return waiting
    ? {
        title: "Të të heqim nga lista e pritjes?",
        body: "Nëse regjistrohesh sërish, hyn në fund të listës.",
        keep: "Qëndro në listë",
        confirm: "Po, më hiq",
      }
    : {
        title: "Ta anulojmë regjistrimin tënd?",
        body: "Vendi i kalon personit të radhës në listën e pritjes.",
        keep: "Mbaje regjistrimin",
        confirm: "Po, anuloje",
      };
}

/** What the register button says: the waiting list when full, again after a cancellation. */
export function registerLabel(full: boolean, status: string) {
  if (full) return "Hyr në listën e pritjes";
  return status === "cancelled" ? "Regjistrohu sërish" : "Regjistrohu";
}

/** Where a meeting of the member's data is: coming, cancelled by its organiser, or held already. */
export type Found =
  | { kind: "open"; event: MemberEvent }
  | { kind: "cancelled"; event: CancelledEvent }
  | { kind: "past"; event: MemberEvent }
  | null;

export function findEvent(
  data: { events: MemberEvent[]; cancelledEvents: CancelledEvent[]; pastEvents: MemberEvent[] },
  id: string,
): Found {
  const open = data.events.find((item) => item.id === id);
  if (open) return { kind: "open", event: open };
  const cancelled = data.cancelledEvents.find((item) => item.id === id);
  if (cancelled) return { kind: "cancelled", event: cancelled };
  const past = data.pastEvents.find((item) => item.id === id);
  return past ? { kind: "past", event: past } : null;
}

/**
 * Several calendar files of the server as one: the head of the first file, then the
 * events of every file. Each file is written by the same builder, so the events keep
 * their UID and reminder and a calendar that already holds one updates it.
 */
export function mergeCalendars(files: readonly string[]) {
  const CRLF = "\r\n";
  const linesOf = (file: string) => file.split(/\r?\n/);
  const head: string[] = [];
  for (const line of linesOf(files[0] ?? "")) {
    if (line === "BEGIN:VEVENT" || line === "END:VCALENDAR") break;
    head.push(line);
  }
  const events: string[] = [];
  for (const file of files) {
    let inside = false;
    for (const line of linesOf(file)) {
      if (line === "BEGIN:VEVENT") inside = true;
      if (inside) events.push(line);
      if (line === "END:VEVENT") inside = false;
    }
  }
  return `${[...head, ...events, "END:VCALENDAR"].join(CRLF)}${CRLF}`;
}
