// The upcoming public events as a calendar file, for the "Shto në kalendar" links of /ngjarjet. It
// serves exactly what the page shows (publicEvents), and ?ngjarja=<id> narrows it to one of them.
import { siteOrigin } from "@/app/site-url";
import { publicEvents } from "@/lib/public-site";
import { eventsCalendar } from "../calendar";

export const dynamic = "force-dynamic";

const EVENT_ID = /^[\w.:-]{1,120}$/;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

function plain(status: number, message: string) {
  return new Response(message, {
    status,
    headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET(request: Request) {
  const requested = new URL(request.url).searchParams.get("ngjarja");
  const missing = "Kjo ngjarje nuk është në kalendarin publik: ka kaluar, është anuluar ose nuk ekziston.";
  if (requested !== null && !EVENT_ID.test(requested)) return plain(404, missing);
  try {
    const upcoming = await publicEvents();
    const events = requested === null ? upcoming : upcoming.filter((event) => event.id === requested);
    if (requested !== null && !events.length) return plain(404, missing);
    const filename = requested === null ? "ngjarjet-publike" : `ngjarja-${requested.replace(/[^\w-]/g, "_")}`;
    return new Response(eventsCalendar(events, { origin: siteOrigin(), now: Date.now() }), {
      headers: {
        ...headers,
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.ics"`,
      },
    });
  } catch {
    return plain(503, "Kalendari nuk u përgatit. Provo përsëri pas pak.");
  }
}
