import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Runs in front of every page, route handler and public file in both runtimes
// (Cloudflare worker and the Node server). It owns three things:
//   - refusing cross-site state-changing requests before any handler runs,
//   - a per-request nonce so the Content-Security-Policy can forbid every
//     script and style element the server did not emit itself,
//   - the response security headers.
// Build assets under /_next/static are served before this code is reached;
// hostinger-entry.mjs adds the transport headers for those.

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const PERMISSIONS_POLICY = [
  "accelerometer=()",
  "autoplay=()",
  "bluetooth=()",
  "browsing-topics=()",
  "camera=()",
  "display-capture=()",
  "geolocation=()",
  "gyroscope=()",
  "hid=()",
  "magnetometer=()",
  "microphone=()",
  "midi=()",
  "payment=()",
  "serial=()",
  "usb=()",
  "xr-spatial-tracking=()",
].join(", ");

// The framework's built-in "not found" page carries one fixed inline style
// element without a nonce. Its hash is allowed so that page stays styled.
const FRAMEWORK_NOT_FOUND_STYLE = "'sha256-Z5XTK23DFuEMs0PwnyZDO9SWxemQ5HxcpVaBNuUJyWY='";

// A JSON or download response never needs to load anything.
const API_CONTENT_SECURITY_POLICY =
  "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export function proxy(request: NextRequest) {
  const isApi = isApiPath(request.nextUrl.pathname);
  const secureTransport = servedOverHttps(request);

  if (!SAFE_METHODS.has(request.method) && !sameOriginStateChange(request)) {
    const refusal = NextResponse.json(
      { error: "Kërkesa u refuzua sepse nuk erdhi nga kjo faqe." },
      { status: 403 },
    );
    applySecurityHeaders(refusal.headers, API_CONTENT_SECURITY_POLICY, secureTransport, true);
    return refusal;
  }

  if (isApi) {
    const response = NextResponse.next();
    applySecurityHeaders(response.headers, API_CONTENT_SECURITY_POLICY, secureTransport, true);
    return response;
  }

  const nonce = createNonce();
  const policy = documentContentSecurityPolicy(nonce, secureTransport);
  // The renderer reads the nonce from the request's policy header and stamps
  // it on every inline script and style element it streams.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("content-security-policy", policy);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  applySecurityHeaders(response.headers, policy, secureTransport, false);
  // Rendered pages already say no-store, but the not-found page does not, and
  // it carries the signed-in person's name and email like every page.
  if (isDocumentPath(request.nextUrl.pathname))
    response.headers.set("cache-control", "no-store, must-revalidate");
  return response;
}

function documentContentSecurityPolicy(nonce: string, secureTransport: boolean) {
  const development = process.env.NODE_ENV !== "production";
  const directives = [
    "default-src 'self'",
    // Only scripts carrying this response's nonce run, plus the modules they
    // import. 'self' is the fallback for browsers without 'strict-dynamic'.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    // Style elements need the nonce. Style attributes stay allowed because
    // progress bars are rendered with an inline width.
    "style-src 'self' 'unsafe-inline'",
    development
      ? "style-src-elem 'self' 'unsafe-inline'"
      : `style-src-elem 'self' 'nonce-${nonce}' ${FRAMEWORK_NOT_FOUND_STYLE}`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    development ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ];
  // Embedded tool previews load the development server inside a frame.
  if (!development) directives.push("frame-ancestors 'none'");
  if (secureTransport) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

function applySecurityHeaders(headers: Headers, policy: string, secureTransport: boolean, isApi: boolean) {
  headers.set("content-security-policy", policy);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("permissions-policy", PERMISSIONS_POLICY);
  headers.set("cross-origin-opener-policy", "same-origin");
  if (isApi || process.env.NODE_ENV === "production") headers.set("x-frame-options", "DENY");
  if (secureTransport) headers.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  if (isApi) {
    // Account data and session cookies must never be stored or embedded elsewhere.
    headers.set("cache-control", "no-store");
    headers.set("cross-origin-resource-policy", "same-origin");
  }
}

// The API answers at /api and everything below it, /api itself included.
function isApiPath(pathname: string) {
  return pathname === "/api" || pathname.startsWith("/api/");
}

// Page paths have no file extension; public files (icons, robots.txt, the
// manifest) do and keep the caching their handler gives them.
function isDocumentPath(pathname: string) {
  return !/\.[a-z0-9]+$/i.test(pathname);
}

// Browsers attach Sec-Fetch-Site (and Origin on every cross-origin write), and
// page script cannot forge either. A request carrying neither header does not
// come from a browser, so it cannot ride on a visitor's session.
function sameOriginStateChange(request: NextRequest) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) return fetchSite === "same-origin" || fetchSite === "none";
  const origin = request.headers.get("origin");
  if (!origin) return true;
  return allowedOrigin(request, origin);
}

function allowedOrigin(request: NextRequest, origin: string) {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  // TLS ends at the hosting proxy, so the scheme seen here may differ from the
  // browser's; the host is what identifies the site.
  if (parsed.host === request.headers.get("host")) return true;
  if (parsed.origin === request.nextUrl.origin) return true;
  const publicUrl = process.env.PUBLIC_APP_URL;
  if (!publicUrl) return false;
  try {
    return parsed.origin === new URL(publicUrl).origin;
  } catch {
    return false;
  }
}

function servedOverHttps(request: NextRequest) {
  if (request.nextUrl.protocol === "https:") return true;
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwarded === "https") return true;
  return (process.env.PUBLIC_APP_URL || "").startsWith("https://");
}

function createNonce() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
