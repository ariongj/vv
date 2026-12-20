"use client";

import { useEffect, useRef, useState } from "react";

/** What the copied value is called, as the label above it names it: in the button's name and in the result. */
const NOUNS = {
  reference: { the: "Referenca", it: "referencën" },
  code: { the: "Kodi", it: "kodin" },
  number: { the: "Numri", it: "numrin" },
} as const;

/**
 * A reference with a control that copies it. The result is said in words next
 * to the button and announced, and when the clipboard is not available the
 * reference is selected so it can be copied by hand. The hint stays outside
 * the announced region, so only a result is read out, and only once.
 */
export function CopyReference({
  reference,
  label,
  hint,
  noun = "reference",
}: {
  reference: string;
  label: string;
  hint?: string;
  /** The word the label uses for the value: a reference, a code or a number. */
  noun?: keyof typeof NOUNS;
}) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const valueRef = useRef<HTMLElement>(null);
  const word = NOUNS[noun];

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
          <span className="sr-only">{` ${word.it} ${reference}`}</span>
        </button>
      </div>
      <p>
        <span role="status" aria-live="polite">
          {state === "copied"
            ? `${word.the} u kopjua.`
            : state === "manual"
              ? `Kopjimi automatik nuk u lejua. ${word.the} është përzgjedhur: kopjoje me dorë.`
              : ""}
        </span>
        {state === "idle" && hint}
      </p>
    </div>
  );
}
