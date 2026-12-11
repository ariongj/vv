"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { previewAmountCents } from "@/lib/donation-preview";

export function GuestDonationPreview({ accountHref }: { accountHref: string }) {
  const [amount, setAmount] = useState("");
  const [review, setReview] = useState<number | null>(null);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (review !== null) heading.current?.focus();
  }, [review]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cents = previewAmountCents(amount);
    if (cents === null) {
      setError(
        "Për këtë provë, zgjidh një shumë nga €1 deri në €2,000, me jo më shumë se dy shifra pas presjes.",
      );
      return;
    }
    setError("");
    setReview(cents);
  }
  return (
    <div className="guest-donation">
      <ol className="donation-steps" aria-label="Hapat e provës">
        <li aria-current={review === null ? "step" : undefined}>Shuma</li>
        <li aria-current={review !== null ? "step" : undefined}>Përmbledhja</li>
      </ol>
      {review === null ? (
        <form onSubmit={submit} noValidate>
          <h2>Vazhdo si mysafir.</h2>
          <p>Nuk të duhet llogari për të parë përmbledhjen. Kjo provë nuk ruan apo dërgon të dhëna.</p>
          <fieldset className="donation-amounts">
            <legend>Zgjidh shumën për provë</legend>
            {[5, 12, 20].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={amount === String(value)}
                onClick={() => {
                  setAmount(String(value));
                  setError("");
                }}
              >
                €{value}
              </button>
            ))}
          </fieldset>
          <label htmlFor="guest-amount">Ose vendos një shumë tjetër në euro</label>
          <div className="donation-amount-input">
            <span aria-hidden="true">€</span>
            <input
              id="guest-amount"
              inputMode="decimal"
              autoComplete="off"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError("");
              }}
              placeholder="P.sh. 10,00"
              aria-invalid={!!error}
              aria-describedby={error ? "donation-error donation-amount-help" : "donation-amount-help"}
            />
          </div>
          <small id="donation-amount-help">
            €1–€2,000 është interval provues, jo deklarim i kufirit ligjor.
          </small>
          {error && (
            <p id="donation-error" className="donation-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="button donation-next">
            Shiko përmbledhjen <span aria-hidden="true">→</span>
          </button>
        </form>
      ) : (
        <section className="donation-review">
          <span className="section-kicker">PËRMBLEDHJE · JO KONFIRMIM PAGESE</span>
          <h2 ref={heading} tabIndex={-1}>
            Zgjedhja jote.
          </h2>
          <dl>
            <div>
              <dt>Mënyra</dt>
              <dd>Si mysafir · pa llogari</dd>
            </div>
            <div>
              <dt>Shuma e zgjedhur</dt>
              <dd>
                {new Intl.NumberFormat("sq-AL", { style: "currency", currency: "EUR" }).format(review / 100)}
              </dd>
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
              lidhet shërbimi i pagesave dhe të miratohet procesi përkatës.
            </p>
          </div>
          <button type="button" className="button donation-next" onClick={() => setReview(null)}>
            Ndrysho shumën
          </button>
        </section>
      )}
      <a className="donation-account-switch" href={accountHref}>
        Dëshiron ta përdorësh llogarinë? Vazhdo këtu →
      </a>
    </div>
  );
}
