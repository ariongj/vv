"use client";

import { useState, useSyncExternalStore } from "react";
import { inNativeShell, shareFile, ShareCancelled } from "@/lib/native-shell";

const noSubscription = () => () => {};

/**
 * Printing needs the browser; the download works without script as a plain link. Inside the iOS app, whose web
 * view can neither print nor download, one button hands the document to the share sheet, which offers Print and
 * Save to Files.
 */
export function ReceiptActions({ downloadHref }: { downloadHref: string }) {
  const native = useSyncExternalStore(noSubscription, inNativeShell, () => false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function share() {
    setBusy(true);
    setProblem("");
    try {
      const response = await fetch(downloadHref, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || "Dokumenti nuk u përgatit. Provo përsëri.");
      }
      const name =
        /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ??
        "deshmi-kontributi.txt";
      await shareFile(name, await response.text());
    } catch (error) {
      if (!(error instanceof ShareCancelled))
        setProblem(error instanceof Error ? error.message : "Dokumenti nuk u nda. Provo përsëri.");
    } finally {
      setBusy(false);
    }
  }

  if (native)
    return (
      <div className="receipt-actions">
        <button className="button" type="button" onClick={share} disabled={busy}>
          {busy ? "Duke përgatitur…" : "Ruaje, printoje ose ndaje"}
        </button>
        {problem ? (
          <p className="receipt-note" role="alert">
            {problem}
          </p>
        ) : null}
      </div>
    );

  return (
    <div className="receipt-actions">
      <button className="button" type="button" onClick={() => window.print()}>
        Printo ose ruaje si PDF
      </button>
      <a className="pt-btn" href={downloadHref} download>
        Shkarko si tekst (.txt)
      </a>
    </div>
  );
}
