// Puts meetings into the member's own calendar. The server writes the calendar file
// (GET /api/event-calendar, with the app's bearer token), the app keeps it in its
// cache and hands it to the share sheet, from where the phone's calendar opens it.
// A cancelled meeting comes as a file that marks it cancelled. In a browser the app
// cannot hand a file over, so the screens say this works on the phone.

import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

import { PortalError } from "@/app/portal/portal-data";

import { requestText } from "./api";
import { mergeCalendars } from "./events-model";

/** Said when the file could not be made or handed over; the server's own sentence wins when it wrote one. */
export const CALENDAR_FAILED = "Skedari i kalendarit nuk u përgatit. Provo përsëri.";

/** The share sheet exists only in the app on a phone. */
export const canShareCalendar = () => Platform.OS !== "web";

const fileName = (name: string) => name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);

async function readCalendar(eventId: string) {
  const text = await requestText(`/api/event-calendar?id=${encodeURIComponent(eventId)}`);
  if (!text.startsWith("BEGIN:VCALENDAR")) throw new PortalError(CALENDAR_FAILED);
  return text;
}

async function share(name: string, text: string, title: string) {
  if (!(await Sharing.isAvailableAsync()))
    throw new PortalError("Ky telefon nuk e lejon ndarjen e skedarëve.");
  const file = new File(Paths.cache, `${fileName(name)}.ics`);
  file.create({ intermediates: true, overwrite: true });
  await file.write(text);
  await Sharing.shareAsync(file.uri, {
    mimeType: "text/calendar",
    UTI: "public.calendar-event",
    dialogTitle: title,
  });
}

/** One meeting, with a reminder the day before; a cancelled one marked as cancelled. */
export async function shareEventCalendar(eventId: string, cancelled = false) {
  const text = await readCalendar(eventId);
  await share(`ngjarja-${eventId}`, text, cancelled ? "Shëno anulimin në kalendar" : "Shto në kalendar");
}

/** Every meeting ahead the member holds a place at, in one file. */
export async function shareEventsCalendar(eventIds: readonly string[]) {
  const files = await Promise.all(eventIds.map(readCalendar));
  await share("takimet-e-mia", mergeCalendars(files), "Shto të gjitha në kalendar");
}

/** The sentence for a calendar file that did not reach the share sheet. */
export const calendarProblem = (error: unknown) =>
  error instanceof PortalError ? error.message : CALENDAR_FAILED;
