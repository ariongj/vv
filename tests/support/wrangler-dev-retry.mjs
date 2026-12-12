// Loaded with --import by scripts/audit-worker.mjs, for the local worker only.
//
// wrangler's local dev proxy answers the request that follows a large body the
// worker did not read (an oversized upload refused with 413, a POST to a
// GET-only route) with a 503 page saying the worker restarted, although the
// worker did not. Cloudflare itself does not do this. That one answer is sent
// again once; every other answer, including real 503s, is passed through as is.
const RESTART_PAGE = "Your worker restarted mid-request";
const send = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const response = await send(input, init);
  if (response.status !== 503) return response;
  const text = await response.clone().text();
  return text.startsWith(RESTART_PAGE) ? send(input, init) : response;
};
