import { apiNotFound } from "@/lib/api-errors";

// The address /api itself names no route: the same JSON 404 as any unknown
// address below it, whatever the method, never the HTML not-found page.
export const dynamic = "force-dynamic";

export const GET = apiNotFound;
export const HEAD = apiNotFound;
export const POST = apiNotFound;
export const PUT = apiNotFound;
export const PATCH = apiNotFound;
export const DELETE = apiNotFound;
export const OPTIONS = apiNotFound;
