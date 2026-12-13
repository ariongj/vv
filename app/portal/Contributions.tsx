"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { FormField } from "../components/FormField";
import {
  ANNUAL_CONTRIBUTION_CEILING_EUR,
  annualCeilingMessage,
  CONTRIBUTION_MINIMUM_CENTS,
  MONTHLY_LIMIT_MESSAGE,
  MONTHLY_PLEDGE_MAXIMUM_EUR,
  monthlyRoomCents,
} from "@/app/api/demo/rules";
import { downloadText } from "@/lib/download-text";
import { formatCents, formatDateTime, formatMoney, parseAmount } from "@/lib/format";
import {
  Contribution,
  contributionStateLabel,
  contributionTypeLabel,
  errorText,
  PortalError,
  Problem,
  problemOf,
} from "./portal-data";
import { Note, ProblemNote } from "./ui";

const QUICK_AMOUNTS = [5, 12, 20];
const MINIMUM_EUR = CONTRIBUTION_MINIMUM_CENTS / 100;
/** Said wherever a monthly amount is chosen, so the yearly total is never a surprise. */
const COUNTS_TWELVE_TIMES = "Një shumë mujore llogaritet dymbëdhjetë herë në kufirin vjetor.";
type Cadence = "one_time" | "monthly";
export type ContributionReceiptLink = { id: string; reference: string };

/** One row per record; text values are quoted so a comma never splits a cell. */
function recordsCsv(records: Contribution[]) {
  const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
  return [
    ["Referenca", "Shuma (EUR)", "Lloji", "Statusi", "Data"].map(cell).join(","),
    ...records.map((item) =>
      [
        item.transaction_reference,
        (item.amount_cents / 100).toFixed(2).replace(".", ","),
        contributionTypeLabel(item.payment_type),
        contributionStateLabel(item.status),
        formatDateTime(item.created_at, "numeric"),
      ]
        .map(cell)
        .join(","),
    ),
  ].join("\n");
}

export function Contributions({
  records,
  annualTotalCents,
  annualPledgeCents,
  onSimulate,
}: {
  records: Contribution[];
  /** What counts against the yearly ceiling: contributions, a monthly one twelve times, and the pledge. */
  annualTotalCents: number;
  /** The part of that total that is the pledge made with the application. */
  annualPledgeCents: number;
  /** Stores the record and refreshes the history; rejects with a PortalError. */
  onSimulate: (amount: number, cadence: Cadence) => Promise<ContributionReceiptLink>;
}) {
  const [amountText, setAmountText] = useState("12");
  const [cadence, setCadence] = useState<Cadence>("one_time");
  const [amountError, setAmountError] = useState("");
  const [formProblem, setFormProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<(ContributionReceiptLink & { amount: number }) | null>(null);
  const [download, setDownload] = useState<{ message: string; failed: boolean } | null>(null);
  const saving = useRef(false);
  const amountInput = useRef<HTMLInputElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (saved) confirmation.current?.focus();
  }, [saved]);

  const ceilingCents = ANNUAL_CONTRIBUTION_CEILING_EUR * 100;
  const remainingCents = Math.max(0, ceilingCents - annualTotalCents);
  const share = Math.min(100, (annualTotalCents / ceilingCents) * 100);
  const year = new Date().getUTCFullYear();
  const ceilingReached = remainingCents < CONTRIBUTION_MINIMUM_CENTS;
  // A monthly amount is paid twelve times, so it may take a twelfth of what is
  // left at most, and never more than the monthly maximum the server applies.
  const monthlyCents = monthlyRoomCents(remainingCents);
  const roomCents = cadence === "monthly" ? monthlyCents : remainingCents;
  const typedAmount = parseAmount(amountText);
  const amountHint =
    cadence === "one_time"
      ? `Nga ${formatMoney(MINIMUM_EUR)} deri në ${formatCents(remainingCents)}.`
      : monthlyCents >= CONTRIBUTION_MINIMUM_CENTS
        ? `Nga ${formatMoney(MINIMUM_EUR)} deri në ${formatCents(monthlyCents)} në muaj. ${COUNTS_TWELVE_TIMES}`
        : `${COUNTS_TWELVE_TIMES} Këtë vit mbeten ${formatCents(remainingCents)}, që mund të shtohen vetëm si kontribut i njëhershëm.`;

  function checkAmount(): number | null {
    // In Albanian the comma separates the cents, so "12,345" has no clear
    // reading: twelve thousand, or twelve euros with three decimals.
    if (/^\s*\d{1,3},\d{3}\s*(€|eur(o)?)?\s*$/i.test(amountText)) {
      setAmountError(
        "Kjo shumë mund të lexohet në dy mënyra. Për centët shkruaj dy shifra pas presjes (12,35); për mijëshet përdor pikën (12.345).",
      );
      return null;
    }
    const amount = parseAmount(amountText);
    if (amount === null) {
      setAmountError("Shkruaj shumën me numra, për shembull 12 ose 12,50.");
      return null;
    }
    if (amount < MINIMUM_EUR) {
      setAmountError(`Shuma më e vogël është ${formatMoney(MINIMUM_EUR)}.`);
      return null;
    }
    // The server's own checks in the server's order, with its sentences, so the
    // form and the data API never answer the same amount differently. The hint
    // already names the smaller monthly cap when the yearly ceiling is closer.
    const cents = Math.round(amount * 100);
    if (cadence === "monthly" && cents > MONTHLY_PLEDGE_MAXIMUM_EUR * 100) {
      setAmountError(MONTHLY_LIMIT_MESSAGE);
      return null;
    }
    if (cents > roomCents) {
      setAmountError(annualCeilingMessage(cadence, remainingCents, annualPledgeCents));
      return null;
    }
    return Math.round(amount * 100) / 100;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving.current) return;
    setFormProblem(null);
    setAmountError("");
    setSaved(null);
    const amount = checkAmount();
    if (amount === null) {
      amountInput.current?.focus();
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      const receipt = await onSimulate(amount, cadence);
      setSaved({ ...receipt, amount });
    } catch (caught) {
      const fallback = "Kontributi nuk u regjistrua. Provo përsëri.";
      if (caught instanceof PortalError && caught.field === "amount") {
        setAmountError(errorText(caught, fallback));
        amountInput.current?.focus();
      } else setFormProblem(problemOf(caught, fallback));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function downloadRecords() {
    try {
      const outcome = await downloadText(`kontributet-${year}.csv`, recordsCsv(records));
      setDownload(
        outcome === "cancelled"
          ? null
          : {
              message:
                outcome === "shared"
                  ? "Skedari u përgatit. Zgjidh te paneli ku ta ruash ose kujt t'ia dërgosh."
                  : "Shkarkimi u nis. Skedarin e gjen te dosja e shkarkimeve.",
              failed: false,
            },
      );
    } catch {
      setDownload({
        message: "Shkarkimi nuk u nis. Provo përsëri ose kontrollo lejet e shfletuesit.",
        failed: true,
      });
    }
  }

  return (
    <div className="pt-contributions">
      <section className="pt-card pt-ceiling" aria-labelledby="pt-ceiling-title">
        <span className="pt-eyebrow">Viti {year}</span>
        <h2 id="pt-ceiling-title">
          {formatCents(annualTotalCents)}{" "}
          <small>
            {annualPledgeCents
              ? `të llogaritura në kufirin vjetor, përfshirë ${formatCents(annualPledgeCents)} të premtuara në aplikim`
              : "të llogaritura në kufirin vjetor"}
          </small>
        </h2>
        <div
          className="pt-meter"
          role="img"
          aria-label={`${formatCents(annualTotalCents)} nga kufiri vjetor ${formatMoney(ANNUAL_CONTRIBUTION_CEILING_EUR)}`}
        >
          <span style={{ width: `${share}%` }} />
        </div>
        <p>
          {ceilingReached
            ? `Kufiri vjetor prej ${formatMoney(ANNUAL_CONTRIBUTION_CEILING_EUR)} është arritur.`
            : `Mbeten ${formatCents(remainingCents)} nga kufiri vjetor prej ${formatMoney(ANNUAL_CONTRIBUTION_CEILING_EUR)}.`}
          {records.some((item) => item.payment_type === "recurring") && ` ${COUNTS_TWELVE_TIMES}`}
        </p>
        <p className="pt-ceiling-note">
          Kontributi është vullnetar. Nuk është kusht për anëtarësim dhe nuk ndryshon asnjë të drejtë.
        </p>
      </section>

      <section className="pt-card pt-contribute" aria-labelledby="pt-contribute-title">
        <span className="pt-eyebrow">Mjedis testimi · asnjë pagesë</span>
        <h2 id="pt-contribute-title">Regjistro një kontribut prove</h2>
        {ceilingReached ? (
          <Note tone="warning" quiet>
            <strong>Kufiri vjetor është arritur.</strong>
            <p>Regjistrime të reja pranohen sërish nga 1 janari.</p>
          </Note>
        ) : (
          <form className="pt-form" onSubmit={submit} noValidate>
            <div className="pt-amounts" role="group" aria-label="Shuma të zakonshme">
              {QUICK_AMOUNTS.map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={typedAmount === value}
                  disabled={value * 100 > roomCents}
                  onClick={() => {
                    setAmountText(String(value));
                    setAmountError("");
                  }}
                >
                  {formatMoney(value)}
                </button>
              ))}
            </div>
            <FormField
              label="Shuma në euro"
              required
              id="contribution-amount"
              error={amountError}
              hint={amountHint}
            >
              {(control) => (
                <input
                  {...control}
                  ref={amountInput}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  maxLength={12}
                  value={amountText}
                  onChange={(event) => {
                    setAmountText(event.target.value);
                    if (amountError) setAmountError("");
                  }}
                />
              )}
            </FormField>
            <fieldset className="pt-choices">
              <legend>Sa shpesh</legend>
              <label className="pt-option">
                <input
                  type="radio"
                  name="contribution-cadence"
                  checked={cadence === "one_time"}
                  onChange={() => {
                    setCadence("one_time");
                    setAmountError("");
                  }}
                />
                <span>Një herë</span>
              </label>
              <label className="pt-option">
                <input
                  type="radio"
                  name="contribution-cadence"
                  checked={cadence === "monthly"}
                  onChange={() => {
                    setCadence("monthly");
                    setAmountError("");
                  }}
                />
                <span>
                  Çdo muaj
                  <small>
                    Në mjedisin e testimit regjistrohet vetëm kontributi i sotëm, i shënuar si mujor.
                  </small>
                </span>
              </label>
            </fieldset>
            {formProblem && <ProblemNote problem={formProblem} module="contributions" />}
            <button className="button" type="submit" disabled={busy}>
              {busy ? "Duke regjistruar…" : "Regjistro kontributin"}
            </button>
            <p className="pt-form-foot">Nuk kërkohet kartë dhe nuk lëviz asnjë shumë parash.</p>
          </form>
        )}
        {saved && (
          <div ref={confirmation} tabIndex={-1} className="pt-focus-target">
            <Note tone="success">
              <strong>Kontributi prej {formatMoney(saved.amount)} u regjistrua.</strong> Asnjë pagesë nuk u
              krye. Referenca: {saved.reference}.{" "}
              <a href={`/portal/receipt?id=${encodeURIComponent(saved.id)}`}>Hap dokumentin</a>
            </Note>
          </div>
        )}
      </section>

      <section className="pt-card pt-history" aria-labelledby="pt-history-title">
        <div className="pt-head">
          <div>
            <h2 id="pt-history-title">Historia</h2>
            <p>Regjistrat e tu, nga më i riu.</p>
          </div>
          {records.length > 0 && (
            <button className="pt-btn" type="button" onClick={downloadRecords}>
              Shkarko listën (.csv)
            </button>
          )}
        </div>
        {download && <Note tone={download.failed ? "error" : "success"}>{download.message}</Note>}
        {records.length ? (
          <ul className="pt-rows pt-ledger">
            {records.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{formatCents(item.amount_cents, { cents: "always" })}</strong>
                  <span>
                    {contributionTypeLabel(item.payment_type)} · {contributionStateLabel(item.status)}
                  </span>
                </div>
                <div>
                  <span className="pt-reference">{item.transaction_reference}</span>
                  <time dateTime={new Date(item.created_at).toISOString()}>
                    {formatDateTime(item.created_at, "short")}
                  </time>
                </div>
                <a
                  className="pt-btn"
                  href={`/portal/receipt?id=${encodeURIComponent(item.id)}`}
                  aria-label={`Dokumenti i kontributit ${item.transaction_reference}`}
                >
                  Dokumenti
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty-state">
            <strong>Nuk ke asnjë kontribut të regjistruar.</strong>
            <p>
              Pasi të regjistrosh një kontribut prove, këtu gjen referencën, shumën dhe dokumentin e tij për
              ta hapur ose printuar.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
