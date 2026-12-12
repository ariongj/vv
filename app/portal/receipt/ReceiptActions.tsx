"use client";

/** Printing needs the browser; the download works without script as a plain link. */
export function ReceiptActions({ downloadHref }: { downloadHref: string }) {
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
