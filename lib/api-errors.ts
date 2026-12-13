// Every answer under /api is JSON with an Albanian sentence, refusals included:
// an unknown address, or a method the address does not take, must not fall
// back to the HTML not-found page or to an empty body.

const NO_STORE = { "cache-control": "no-store" };

function methodList(methods: readonly string[]) {
  return methods.length === 1 ? methods[0] : `${methods.slice(0, -1).join(", ")} dhe ${methods.at(-1)}`;
}

/**
 * The handler for every method an address does not take: 405 with an Allow
 * header that names only what works. `purpose` finishes the sentence when the
 * address has one job, e.g. "për hyrjen, regjistrimin dhe daljen".
 */
export function methodNotAllowed(allowed: readonly string[], purpose?: string) {
  const sentence = `Kjo adresë pranon vetëm kërkesa ${methodList(allowed)}${purpose ? ` ${purpose}` : ""}.`;
  return () =>
    Response.json(
      { error: sentence, code: "method_not_allowed" },
      { status: 405, headers: { ...NO_STORE, allow: allowed.join(", ") } },
    );
}

/** OPTIONS names the methods the address really answers, and nothing else. */
export function allowedMethods(allowed: readonly string[]) {
  return () => new Response(null, { status: 204, headers: { ...NO_STORE, allow: allowed.join(", ") } });
}

export function apiNotFound() {
  return Response.json(
    { error: "Kjo adresë nuk ekziston në API-në e platformës.", code: "not_found" },
    { status: 404, headers: NO_STORE },
  );
}
