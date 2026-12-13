"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { FormField } from "../components/FormField";
import {
  PREVIEW_MAXIMUM_EUR,
  PREVIEW_MINIMUM_EUR,
  previewAmountCents,
  previewAmountProblem,
} from "@/lib/donation-preview";
import { formatCents, formatMoney } from "@/lib/format";

const SUGGESTED_AMOUNTS = [5, 12, 20];

/** The review step lives in the browser history, so "back" returns to the amount instead of leaving the page. */
type ReviewState = { donationReview?: unknown; donationAmount?: unknown } | null;

function reviewFromHistory(): { cents: number; text: string } | null {
  const state = window.history.state as ReviewState;
  const text = typeof state?.donationAmount === "string" ? state.donationAmount : "";
  const cents = previewAmountCents(text);
  return cents !== null && state?.donationReview === cents ? { cents, text } : null;
}

/** `accountHref` is null for an administrative account, which has no member account to switch to. */
export function GuestDonationPreview({ accountHref }: { accountHref: string | null }) {
  const [amount, setAmount] = useState("");
  const [review, setReview] = useState<number | null>(null);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    function onHistory() {
      const saved = reviewFromHistory();
      moved.current = true;
      if (saved) setAmount(saved.text);
      setReview(saved ? saved.cents : null);
    }
    // A reload on the review keeps the review.
    const timer = window.setTimeout(() => {
      if (reviewFromHistory()) onHistory();
    }, 0);
    window.addEventListener("popstate", onHistory);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("popstate", onHistory);
    };
  }, []);

  // Focus follows the step the person has just reached.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    if (review !== null) heading.current?.focus();
    else input.current?.focus();
  }, [review]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = previewAmountProblem(amount);
    const cents = previewAmountCents(amount);
    if (problem || cents === null) {
      setError(problem ?? "Shkruaj shumën vetëm me shifra, për shembull 10 ose 12,50.");
      input.current?.focus();
      return;
    }
    setError("");
    moved.current = true;
    window.history.pushState({ donationReview: cents, donationAmount: amount }, "");
    setReview(cents);
  }

  function changeAmount() {
    // Leaving the review is the same as pressing "back", so the two never disagree.
    if (reviewFromHistory()) window.history.back();
    else {
      moved.current = true;
      setReview(null);
    }
  }

  const chosen = previewAmountCents(amount);

  return (
    <div className="guest-donation">
      <ol className="donation-steps" aria-label="Hapat e provës">
        <li aria-current={review === null ? "step" : undefined}>Shuma</li>
        <li aria-current={review !== null ? "step" : undefined}>Përmbledhja</li>
      </ol>
      {review === null ? (
        <form onSubmit={submit} noValidate method="post" action="/donacione?menyra=mysafir">
          <h2>Vazhdo si mysafir.</h2>
          <p>Nuk të duhet llogari për të parë përmbledhjen. Kjo provë nuk ruan dhe nuk dërgon të dhëna.</p>
          <fieldset className="donation-amounts">
            <legend>Zgjidh shumën për provë</legend>
            {SUGGESTED_AMOUNTS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={chosen === value * 100}
                onClick={() => {
                  setAmount(String(value));
                  setError("");
                }}
              >
                {formatMoney(value)}
              </button>
            ))}
          </fieldset>
          <FormField
            id="guest-amount"
            label="Ose shkruaj një shumë tjetër, në euro"
            hint={`Nga ${formatMoney(PREVIEW_MINIMUM_EUR)} deri në ${formatMoney(PREVIEW_MAXIMUM_EUR)}, edhe me cent, për shembull 12,50. Ky është interval prove, jo deklarim i kufirit ligjor.`}
            error={error}
          >
            {(control) => (
              <div className="donation-amount-input">
                <input
                  {...control}
                  ref={input}
                  name="amount"
                  inputMode="decimal"
                  autoComplete="off"
                  value={amount}
                  onChange={(event) => {
                    setAmount(event.target.value);
                    setError("");
                  }}
                  placeholder="P.sh. 10 ose 12,50"
                />
                <span aria-hidden="true">€</span>
              </div>
            )}
          </FormField>
          <button type="submit" className="button donation-next">
            Shiko përmbledhjen <span aria-hidden="true">→</span>
          </button>
        </form>
      ) : (
        <section className="donation-review" aria-labelledby="donation-review-title">
          <span className="section-kicker">PËRMBLEDHJE · JO KONFIRMIM PAGESE</span>
          <h2 id="donation-review-title" ref={heading} tabIndex={-1}>
            Zgjedhja jote.
          </h2>
          <dl>
            <div>
              <dt>Mënyra</dt>
              <dd>Si mysafir · pa llogari</dd>
            </div>
            <div>
              <dt>Shuma e zgjedhur</dt>
              <dd>{formatCents(review)}</dd>
            </div>
            <div>
              <dt>Statusi</dt>
              <dd>Pa pagesë · e paruajtur</dd>
            </div>
          </dl>
          <div className="donation-payment-status">
            <strong>Pagesat reale nuk janë aktivizuar.</strong>
            <p>
              Nuk është tërhequr asnjë shumë dhe nuk është regjistruar donacion. Për pagesë reale duhet të
              lidhet një shërbim pagesash dhe të miratohet procesi përkatës.
            </p>
          </div>
          <button type="button" className="button button-outline donation-next" onClick={changeAmount}>
            <span aria-hidden="true">←</span> Ndrysho shumën
          </button>
        </section>
      )}
      {accountHref && (
        <a className="donation-account-switch" href={accountHref}>
          Dëshiron ta përdorësh llogarinë? Vazhdo këtu <span aria-hidden="true">→</span>
        </a>
      )}
    </div>
  );
}
