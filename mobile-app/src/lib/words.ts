// Sentences the app's screens share, in the website's words.

import type { MemberEvent } from "@/app/portal/portal-data";
import { formatDate, formatDateTime, formatTime, relativeDay } from "@/lib/format";

/** "e shtunë, 19 dhjetor 2026, ora 18:30". */
export const eventWhen = (event: Pick<MemberEvent, "event_date">) =>
  `${formatDate(event.event_date, "weekday")}, ora ${formatTime(event.event_date)}`;

/** When a consultation closes, or closed, as the voting page says it. */
export function closingText(closesAt: number, now: number, closed = closesAt <= now) {
  if (closed) return `U mbyll më ${formatDateTime(closesAt)}`;
  const day = relativeDay(closesAt, now);
  if (day === "sot" || day === "nesër") return `Mbyllet ${day} në orën ${formatTime(closesAt)}`;
  return day ? `Mbyllet ${day}, më ${formatDateTime(closesAt)}` : `Mbyllet më ${formatDateTime(closesAt)}`;
}

/** The greeting of the summary, by the hour in Kosovo. */
export function greeting(now: number) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Belgrade",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  if (hour < 4) return "Mirëmbrëma";
  if (hour < 11) return "Mirëmëngjes";
  if (hour < 18) return "Mirëdita";
  return "Mirëmbrëma";
}
