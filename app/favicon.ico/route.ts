export function GET() {
  return new Response(null, {
    status: 308,
    headers: {
      location: "/vv-logo.png",
      "cache-control": "public, max-age=86400",
    },
  });
}
