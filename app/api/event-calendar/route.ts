import { getChatGPTUser } from "@/app/chatgpt-auth";
import { isRecordId } from "@/app/api/demo/rules";
import { siteOrigin } from "@/app/site-url";
import { allowedMethods, methodNotAllowed } from "@/lib/api-errors";
import { ensureDemoTables } from "@/lib/demo-db";
import { eventCalendar } from "@/lib/event-calendar";
import { memberEventAccess, ownCancelledEvent } from "@/lib/member-event-access";
export const dynamic = "force-dynamic";
const refuseMethod = methodNotAllowed(["GET"], "për të shtuar ngjarjen në kalendar");
export const POST = refuseMethod;
export const PUT = refuseMethod;
export const PATCH = refuseMethod;
export const DELETE = refuseMethod;
export const OPTIONS = allowedMethods(["GET"]);
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
/** An event under way is still listed in the portal for this long after its start, so its file is still given. */
const UNDER_WAY_MS = 4 * 3_600_000;
// The same answer for a draft, another unit, a members-only event or an unknown id: the address never tells
// whether an event the account may not see exists.
const NOT_FOUND = "Ngjarja nuk u gjet ose nuk është e hapur për ty.";

/**
 * The calendar file of one event the account may see, by the rule of the registration. A cancelled event is given
 * as cancelled only to an account that was registered or waiting for it, so its calendar can mark it.
 */
export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user)
    return Response.json({ error: "Kyçu për të shtuar ngjarjen në kalendar." }, { status: 401, headers });
  try {
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!isRecordId(id)) return Response.json({ error: NOT_FOUND }, { status: 404, headers });
    const db = await ensureDemoTables();
    const now = Date.now();
    const access = await memberEventAccess(db, user.userId, id, now - UNDER_WAY_MS);
    const open = "event" in access ? access.event : null;
    const event = open ?? (await ownCancelledEvent(db, user.userId, id));
    if (!event) return Response.json({ error: NOT_FOUND }, { status: 404, headers });
    const filename = event.id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
    return new Response(eventCalendar(event, { origin: siteOrigin(), now, cancelled: !open }), {
      headers: {
        ...headers,
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="ngjarja-${filename}.ics"`,
      },
    });
  } catch {
    return Response.json(
      { error: "Skedari i kalendarit nuk u përgatit. Provo përsëri." },
      { status: 503, headers },
    );
  }
}
