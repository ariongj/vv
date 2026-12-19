// Loaded with --import by scripts/audit-worker.mjs, for the local worker only.
//
// wrangler's local dev proxy answers the request that follows a large body the
// worker did not read (an oversized upload refused with 413, a POST to a
// GET-only route) with a 503 page saying the worker restarted, although the
// worker did not. Cloudflare itself does not do this. That one answer is sent
// again once; every other answer, including real 503s, is passed through as is.
//
// Sometimes the same proxy does not answer that following request at all: it
// never reaches the worker (wrangler logs nothing for it) and the client waits
// for headers until undici gives up minutes later. Such a request is abandoned
// after a bound far above any answer the local worker gives and sent again
// once. A caller's own signal is left alone, and a second silence still fails.
const RESTART_PAGE = "Your worker restarted mid-request";
const SILENCE_MS = 30_000;
const send = globalThis.fetch;
async function sendOnce(input, init) {
  if (init?.signal) return send(input, init);
  try {
    return await send(input, { ...init, signal: AbortSignal.timeout(SILENCE_MS) });
  } catch (error) {
    if (error?.name !== "TimeoutError") throw error;
    return send(input, init);
  }
}
globalThis.fetch = async (input, init) => {
  const response = await sendOnce(input, init);
  if (response.status !== 503) return response;
  const text = await response.clone().text();
  return text.startsWith(RESTART_PAGE) ? sendOnce(input, init) : response;
};
