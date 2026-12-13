import { getChatGPTUser } from "@/app/chatgpt-auth";
import { allowedMethods, methodNotAllowed } from "@/lib/api-errors";
import { ownedReceipt, receiptText } from "@/lib/contribution-receipt";
export const dynamic = "force-dynamic";
const refuseMethod = methodNotAllowed(["GET"], "për të shkarkuar dëftesën");
export const POST = refuseMethod;
export const PUT = refuseMethod;
export const PATCH = refuseMethod;
export const DELETE = refuseMethod;
export const OPTIONS = allowedMethods(["GET"]);
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Kyçu për të hapur dokumentin." }, { status: 401, headers });
  try {
    const item = await ownedReceipt(user.userId, new URL(request.url).searchParams.get("id") || "");
    if (!item)
      return Response.json({ error: "Dokumenti nuk u gjet në llogarinë tënde." }, { status: 404, headers });
    const filename = item.transaction_reference.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
    return new Response(receiptText(item), {
      headers: {
        ...headers,
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.txt"`,
      },
    });
  } catch {
    return Response.json(
      { error: "Dokumenti nuk u përgatit. Kthehu te kontributet dhe provo përsëri." },
      { status: 503, headers },
    );
  }
}
