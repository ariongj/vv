import { apiNotFound } from "@/lib/api-errors";

// Any address under /api that no route answers: JSON 404, whatever the method.
export const dynamic = "force-dynamic";

export const GET = apiNotFound;
export const HEAD = apiNotFound;
export const POST = apiNotFound;
export const PUT = apiNotFound;
export const PATCH = apiNotFound;
export const DELETE = apiNotFound;
export const OPTIONS = apiNotFound;
