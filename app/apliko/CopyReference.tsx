"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A reference with a control that copies it. The result is said in words next
 * to the button and announced, and when the clipboard is not available the
 * reference is selected so it can be copied by hand.
 */
export function CopyReference({
  reference,
  label,
  hint,
}: {
  reference: string;
  label: string;
  hint?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const valueRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (state === "idle") return;
    const timer = window.setTimeout(() => setState("idle"), 4000);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(reference);
      setState("copied");
    } catch {
      const selection = window.getSelection();
      if (selection && valueRef.current) {
        selection.removeAllRanges();
        const range = document.createRange();
        range.selectNodeContents(valueRef.current);
        selection.addRange(range);
      }
      setState("manual");
    }
  }

  return (
    <div className="apply-reference">
      <span className="apply-reference-label">{label}</span>
      <div className="apply-reference-row">
        <strong ref={valueRef}>{reference}</strong>
        <button type="button" onClick={() => void copy()}>
          {state === "copied" ? "U kopjua" : "Kopjo"}
          <span className="sr-only"> referencën {reference}</span>
        </button>
      </div>
      <p role="status" aria-live="polite">
        {state === "copied"
          ? "Referenca u kopjua."
          : state === "manual"
            ? "Kopjimi automatik nuk u lejua. Referenca është përzgjedhur: kopjoje me dorë."
            : hint}
      </p>
    </div>
  );
}
