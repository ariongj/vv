"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { downloadText } from "@/lib/download-text";
import { type CalendarEvent, eventCalendar } from "@/lib/event-calendar";
import { inNativeShell } from "@/lib/native-shell";
import { Note } from "./ui";

// Whether the page runs inside the iOS app does not change while it is open; the server never does.
const unchanging = () => () => {};
const onServer = () => false;

/**
 * Puts one event into the member's own calendar, with a reminder the day before. A cancelled event gives a file
 * that marks it as cancelled. In a browser this is a plain link to the calendar file, so a phone hands it to its
 * calendar app; the iOS app cannot download, so there the file is built here and goes through the share sheet.
 */
export function CalendarLink({ event, cancelled = false }: { event: CalendarEvent; cancelled?: boolean }) {
  const native = useSyncExternalStore(unchanging, inNativeShell, onServer);
  const [outcome, setOutcome] = useState<"shared" | "failed" | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  // The file of a cancelled event marks it as cancelled; whether a calendar then removes it is up to that calendar.
  const label = cancelled ? "Shëno anulimin në kalendar" : "Shto në kalendar";

  if (!native)
    return (
      <a
        className="pt-link"
        href={`/api/event-calendar?id=${encodeURIComponent(event.id)}`}
        aria-label={`${label}: ${event.title}`}
      >
        {label}
      </a>
    );

  async function share() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setOutcome(null);
    try {
      const file = eventCalendar(event, { origin: window.location.origin, now: Date.now(), cancelled });
      const result = await downloadText(`ngjarja-${event.id}.ics`, file);
      // Closing the share sheet is a choice, not a failure: nothing is said.
      setOutcome(result === "cancelled" ? null : "shared");
    } catch {
      setOutcome("failed");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="pt-calendar-share">
      <button
        className="pt-link"
        type="button"
        aria-label={`${label}: ${event.title}`}
        aria-disabled={busy}
        onClick={() => void share()}
      >
        {label}
      </button>
      {outcome === "shared" && <Note tone="success">Skedari i kalendarit u përgatit.</Note>}
      {outcome === "failed" && <Note tone="error">Skedari i kalendarit nuk u përgatit. Provo përsëri.</Note>}
    </div>
  );
}
