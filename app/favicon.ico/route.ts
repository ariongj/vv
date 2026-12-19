// Browsers ask for /favicon.ico on their own. It answers with the small mark the
// header already shows (128x128, a few kilobytes), not the full-size original.
export function GET() {
  return new Response(null, {
    status: 308,
    headers: {
      location: "/vv-logo-mark.png",
      "cache-control": "public, max-age=86400",
    },
  });
}
