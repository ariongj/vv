import { createServer, request as createProxyRequest } from "node:http";
import path from "node:path";

const port = Number.parseInt(process.env.PORT || "3000", 10);
let vinextPort = null;
let startupError = null;

const publicServer = createServer((incomingRequest, outgoingResponse) => {
  if (startupError) {
    outgoingResponse.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    outgoingResponse.end("Application startup failed. Check the runtime logs.");
    return;
  }

  if (vinextPort === null) {
    outgoingResponse.writeHead(503, {
      "content-type": "text/plain; charset=utf-8",
      "retry-after": "1",
    });
    outgoingResponse.end("Application is starting.");
    return;
  }

  const proxyRequest = createProxyRequest(
    {
      headers: incomingRequest.headers,
      hostname: "127.0.0.1",
      method: incomingRequest.method,
      path: incomingRequest.url,
      port: vinextPort,
    },
    (proxyResponse) => {
      outgoingResponse.writeHead(
        proxyResponse.statusCode || 502,
        proxyResponse.statusMessage,
        proxyResponse.headers,
      );
      proxyResponse.pipe(outgoingResponse);
    },
  );

  proxyRequest.on("error", (error) => {
    console.error("[hostinger-proxy] request failed", error);
    if (!outgoingResponse.headersSent) {
      outgoingResponse.writeHead(502, {
        "content-type": "text/plain; charset=utf-8",
      });
    }
    outgoingResponse.end("Application proxy unavailable.");
  });
  incomingRequest.pipe(proxyRequest);
});

publicServer.listen(port, "0.0.0.0", async () => {
  try {
    const { startProdServer } = await import("vinext/server/prod-server");
    const vinextServer = await startProdServer({
      host: "127.0.0.1",
      port: 0,
      outDir: path.resolve(process.cwd(), "dist"),
      silent: true,
    });
    vinextPort = vinextServer.port;
    console.log(`[hostinger-proxy] ready on public port ${port}`);
  } catch (error) {
    startupError = error;
    console.error("[hostinger-proxy] startup failed", error);
  }
});
