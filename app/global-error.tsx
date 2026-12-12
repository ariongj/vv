"use client";

/**
 * The last fallback, used when the root layout itself fails. It replaces the
 * whole document, so it cannot rely on the application stylesheet: the few
 * styles it needs are set on the elements themselves.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const action = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    padding: "0 24px",
    border: "1px solid #d92831",
    font: "inherit",
    fontWeight: 700,
    cursor: "pointer",
    textDecoration: "none",
  } as const;
  return (
    <html lang="sq">
      <head>
        <title>Faqja nuk u hap — Platforma e Anëtarësimit</title>
        <meta name="robots" content="noindex" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: 24,
          background: "#f3f5f9",
          color: "#141b2d",
          fontFamily: '"IBM Plex Sans", Arial, sans-serif',
        }}
      >
        <main role="alert" style={{ maxWidth: 560 }}>
          <p style={{ margin: 0, fontSize: 12, fontWeight: 800, letterSpacing: "0.13em", color: "#c81e27" }}>
            PLATFORMA E ANËTARËSIMIT · MJEDIS QA
          </p>
          <h1 style={{ margin: "16px 0 12px", fontSize: 34, lineHeight: 1.15, letterSpacing: "-0.03em" }}>
            Platforma nuk u hap.
          </h1>
          <p style={{ margin: "0 0 24px", fontSize: 16, lineHeight: 1.6, color: "#5c6476" }}>
            Ndodhi një gabim nga ana jonë. Ajo që ke ruajtur më parë nuk preket. Provo përsëri pas pak.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{ ...action, background: "#d92831", color: "#ffffff" }}
            >
              Provo përsëri
            </button>
            <a
              href="/"
              style={{ ...action, background: "#ffffff", color: "#141b2d", borderColor: "#c5ccd9" }}
            >
              Kthehu në faqen kryesore
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
