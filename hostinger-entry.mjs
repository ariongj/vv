import { randomBytes } from "node:crypto";
import { createServer, request as createProxyRequest } from "node:http";
import { isIP } from "node:net";
import path from "node:path";

// This entry is the only door into the Node runtime. It answers while the
// application is still loading, decides which visitor address the application
// may believe, removes identity headers a visitor could forge, and adds the
// transport headers to responses the application does not produce itself
// (build assets are served before any application code runs).

// The Node runtime authenticates with its own accounts and session cookie.
// Trusting the identity headers of the Sites edge is only possible when a
// local test harness asks for it explicitly; a missing or mistyped setting must
// never open that mode on a public server.
if (process.env.VV_HOSTINGER_RUNTIME !== "0") process.env.VV_HOSTINGER_RUNTIME = "1";
const identityHeadersTrusted = process.env.VV_HOSTINGER_RUNTIME === "0";

const port = Number.parseInt(process.env.PORT || "3000", 10);
// Hosting needs every interface; a local preview narrows this to loopback.
const listenAddress = process.env.HOST || "0.0.0.0";
const trustedProxyHops = readTrustedProxyHops(process.env.VV_TRUSTED_PROXY_HOPS);
const publicUrlIsHttps = (process.env.PUBLIC_APP_URL || "").startsWith("https://");
// Opt-in aid for confirming VV_TRUSTED_PROXY_HOPS on a new host. It writes
// addresses to the log, so it is limited to requests for the health probe.
const forwardingCheck = process.env.VV_LOG_FORWARDING === "1";

// The application believes a visitor address only when it carries this token,
// so a header typed by a visitor (or sent straight to the inner port) is void.
const clientAddressToken = randomBytes(24).toString("base64url");
process.env.VV_CLIENT_ADDRESS_TOKEN = clientAddressToken;

const CLIENT_ADDRESS_HEADER = "x-vv-client-address";
const IDENTITY_HEADER_PREFIX = "oai-authenticated-user-";
const HEALTH_PATH = "/api/health";
// Nothing this application accepts is larger than a CMS version (64 KB), so a
// bigger upload is refused here, before any application code buffers it,
// whether it announces its length or arrives in chunks without one.
const MAX_REQUEST_BODY_BYTES = 128 * 1024;
const STRICT_TRANSPORT_SECURITY = "max-age=31536000; includeSubDomains";

let vinextPort = null;
let startupError = null;

const publicServer = createServer((incomingRequest, outgoingResponse) => {
  const secureTransport = publicUrlIsHttps || forwardedProtocol(incomingRequest) === "https";

  if (startupError) {
    sendPlainText(
      outgoingResponse,
      500,
      "Application startup failed. Check the runtime logs.",
      secureTransport,
    );
    return;
  }

  if (vinextPort === null) {
    sendPlainText(outgoingResponse, 503, "Application is starting.", secureTransport, { "retry-after": "1" });
    return;
  }

  if (Number(incomingRequest.headers["content-length"] || 0) > MAX_REQUEST_BODY_BYTES) {
    sendTooLarge(incomingRequest, outgoingResponse, secureTransport);
    return;
  }

  let refused = false;
  const proxyRequest = createProxyRequest(
    {
      headers: forwardedRequestHeaders(incomingRequest),
      hostname: "127.0.0.1",
      method: incomingRequest.method,
      path: incomingRequest.url,
      port: vinextPort,
    },
    (proxyResponse) => {
      outgoingResponse.writeHead(
        proxyResponse.statusCode || 502,
        proxyResponse.statusMessage,
        withTransportHeaders(proxyResponse.headers, secureTransport),
      );
      proxyResponse.on("error", () => outgoingResponse.destroy());
      proxyResponse.pipe(outgoingResponse);
    },
  );

  proxyRequest.on("error", (error) => {
    if (refused || outgoingResponse.destroyed) return;
    console.error("[hostinger-proxy] request failed", error);
    if (outgoingResponse.headersSent) {
      outgoingResponse.destroy();
      return;
    }
    sendPlainText(outgoingResponse, 502, "Application proxy unavailable.", secureTransport);
  });
  // A visitor who leaves must not keep the inner request running.
  outgoingResponse.on("close", () => {
    if (!outgoingResponse.writableFinished) proxyRequest.destroy();
  });
  let received = 0;
  incomingRequest.on("data", (chunk) => {
    received += chunk.length;
    if (refused || received <= MAX_REQUEST_BODY_BYTES) return;
    refused = true;
    incomingRequest.unpipe(proxyRequest);
    proxyRequest.destroy();
    if (outgoingResponse.headersSent) outgoingResponse.destroy();
    else sendTooLarge(incomingRequest, outgoingResponse, secureTransport);
  });
  incomingRequest.pipe(proxyRequest);
});

publicServer.listen(port, listenAddress, async () => {
  try {
    for (const problem of configurationProblems())
      console.warn(`[hostinger-proxy] configuration: ${problem}`);
    const { startProdServer } = await import("vinext/server/prod-server");
    const vinextServer = await startProdServer({
      host: "127.0.0.1",
      port: 0,
      outDir: path.resolve(process.cwd(), "dist"),
      silent: true,
    });
    vinextPort = vinextServer.port;
    console.log(`[hostinger-proxy] ready on public port ${port}`);
    // Opens the database now rather than on the first visit: migrations run,
    // and administrator sessions opened under another administrator password
    // are ended before anyone presents one.
    fetch(`http://127.0.0.1:${vinextPort}${HEALTH_PATH}`)
      .then((response) => {
        if (!response.ok) console.warn(`[hostinger-proxy] startup check answered ${response.status}`);
        return response.body?.cancel();
      })
      .catch((error) => console.warn("[hostinger-proxy] startup check failed", error));
  } catch (error) {
    startupError = error;
    console.error("[hostinger-proxy] startup failed", error);
  }
});

function forwardedRequestHeaders(incomingRequest) {
  const headers = {};
  for (const [name, value] of Object.entries(incomingRequest.headers)) {
    if (name === CLIENT_ADDRESS_HEADER) continue;
    if (!identityHeadersTrusted && name.startsWith(IDENTITY_HEADER_PREFIX)) continue;
    headers[name] = value;
  }
  const address = clientAddress(incomingRequest);
  headers[CLIENT_ADDRESS_HEADER] = `${clientAddressToken}:${address}`;
  if (forwardingCheck && String(incomingRequest.url).startsWith(HEALTH_PATH)) {
    console.log(
      `[hostinger-proxy] forwarding check: connection from ${incomingRequest.socket.remoteAddress}; ` +
        `X-Forwarded-For ${JSON.stringify(incomingRequest.headers["x-forwarded-for"] ?? null)}; ` +
        `trusted hops ${trustedProxyHops}; visitor address ${address}`,
    );
  }
  return headers;
}

// Every proxy appends the address it received the request from, so only the
// entries written by proxies we run behind are facts; everything further left
// is whatever the visitor chose to send.
function clientAddress(incomingRequest) {
  const direct = normalizeAddress(incomingRequest.socket.remoteAddress) || "unknown-client";
  if (trustedProxyHops === 0) return direct;
  const chain = String(incomingRequest.headers["x-forwarded-for"] ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const vouched = chain.at(-trustedProxyHops);
  return (vouched && normalizeAddress(vouched)) || direct;
}

function normalizeAddress(value) {
  let address = String(value ?? "")
    .trim()
    .toLowerCase();
  const bracketed = address.match(/^\[([^\]]+)\](?::\d+)?$/u);
  if (bracketed) address = bracketed[1];
  const withPort = address.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/u);
  if (withPort) address = withPort[1];
  address = address.split("%")[0];
  if (address.startsWith("::ffff:") && isIP(address.slice(7)) === 4) address = address.slice(7);
  const family = isIP(address);
  if (family === 4) return address;
  if (family === 6) return ipv6Network(address);
  return "";
}

// One subscriber controls a whole /64, so the network is the client.
function ipv6Network(address) {
  if (address.includes(".")) return address;
  const [head, tail] = address.split("::");
  const leading = head ? head.split(":") : [];
  const trailing = tail ? tail.split(":") : [];
  const missing = address.includes("::") ? Math.max(0, 8 - leading.length - trailing.length) : 0;
  const groups = [...leading, ...new Array(missing).fill("0"), ...trailing];
  return `${groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":")}::/64`;
}

function forwardedProtocol(incomingRequest) {
  return String(incomingRequest.headers["x-forwarded-proto"] ?? "")
    .split(",")[0]
    .trim()
    .toLowerCase();
}

function withTransportHeaders(responseHeaders, secureTransport) {
  const headers = { ...responseHeaders };
  headers["x-content-type-options"] ??= "nosniff";
  if (secureTransport) headers["strict-transport-security"] ??= STRICT_TRANSPORT_SECURITY;
  return headers;
}

function sendPlainText(outgoingResponse, status, message, secureTransport, extraHeaders = {}) {
  outgoingResponse.writeHead(
    status,
    withTransportHeaders(
      { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...extraHeaders },
      secureTransport,
    ),
  );
  outgoingResponse.end(message);
}

// The application's own refusals are JSON with an Albanian sentence; this one
// keeps that shape for API callers. The connection is closed so the rest of
// the upload is not read.
function sendTooLarge(incomingRequest, outgoingResponse, secureTransport) {
  const apiRequest = String(incomingRequest.url).startsWith("/api/");
  const message = "Kërkesa është shumë e madhe. Shkurto tekstin dhe provo përsëri.";
  outgoingResponse.writeHead(
    413,
    withTransportHeaders(
      {
        "content-type": apiRequest ? "application/json; charset=utf-8" : "text/plain; charset=utf-8",
        "cache-control": "no-store",
        connection: "close",
      },
      secureTransport,
    ),
  );
  outgoingResponse.end(apiRequest ? JSON.stringify({ error: message, code: "payload_too_large" }) : message);
}

function readTrustedProxyHops(value) {
  // Hostinger places one reverse proxy in front of the application.
  if (value === undefined || value.trim() === "") return 1;
  const hops = Number.parseInt(value, 10);
  if (!Number.isInteger(hops) || hops < 0 || hops > 8 || String(hops) !== value.trim()) {
    console.warn("[hostinger-proxy] configuration: VV_TRUSTED_PROXY_HOPS must be a whole number; using 1");
    return 1;
  }
  return hops;
}

function configurationProblems() {
  if (identityHeadersTrusted) {
    return [
      "VV_HOSTINGER_RUNTIME=0 trusts identity headers from any visitor; use it for local test harnesses only",
    ];
  }
  const problems = [];
  if ((process.env.VV_SESSION_SECRET || "").length < 32)
    problems.push("VV_SESSION_SECRET is missing or shorter than 32 characters; nobody can sign in");
  if (!process.env.VV_QA_ADMIN_EMAIL || !process.env.VV_QA_ADMIN_PASSWORD)
    problems.push(
      "VV_QA_ADMIN_EMAIL or VV_QA_ADMIN_PASSWORD is missing; the administration sign-in is closed",
    );
  const publicUrl = process.env.PUBLIC_APP_URL;
  if (!publicUrl)
    problems.push(
      "PUBLIC_APP_URL is missing; links in metadata, robots and the sitemap use the default address",
    );
  else if (!URL.canParse(publicUrl)) problems.push("PUBLIC_APP_URL is not a valid URL");
  if (forwardingCheck)
    problems.push(
      "VV_LOG_FORWARDING=1 writes the address of health-probe requests to this log; remove it once the proxy hop count is confirmed",
    );
  return problems;
}
