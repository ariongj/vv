/**
 * Reads a request body as text and stops as soon as it grows past `maxBytes`.
 *
 * The Content-Length header is only a promise: a chunked upload carries none,
 * and a client can send more than it announced. Counting the bytes as they
 * arrive is the only limit that holds, and an oversized upload is dropped
 * instead of being buffered.
 */
export async function readLimitedText(
  request: Request,
  maxBytes: number,
): Promise<{ text: string } | { tooLarge: true }> {
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) {
    await request.body?.cancel().catch(() => undefined);
    return { tooLarge: true };
  }
  if (!request.body) return { text: "" };
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = "";
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    received += chunk.value.byteLength;
    if (received > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return { tooLarge: true };
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  return { text: text + decoder.decode() };
}
