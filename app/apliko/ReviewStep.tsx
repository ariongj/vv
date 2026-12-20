"use client";

import type { ReactNode } from "react";
import { formatMoney } from "@/lib/format";
import { ShellIcon } from "../components/ShellIcon";
import { STEP_ICONS } from "./step-icons";
import {
  CONSENTS,
  CONTRIBUTION_CEILING,
  STEPS,
  birthDateText,
  centerName,
  channelsText,
  contributionAmount,
  contributionText,
  maskedIdentifier,
  normalizedPhone,
  pointName,
  yearlyContribution,
  type FormState,
  type StepId,
} from "./wizard-model";

function ReviewGroup({
  step,
  onEdit,
  disabled,
  children,
}: {
  step: StepId;
  onEdit: (step: StepId) => void;
  disabled: boolean;
  children: ReactNode;
}) {
  const details = STEPS.find((item) => item.id === step)!;
  return (
    <section className="apply-review-group" aria-labelledby={`apliko-review-${step}`}>
      <header>
        <h2 id={`apliko-review-${step}`}>
          <ShellIcon name={STEP_ICONS[step]} size={18} />
          {details.label}
        </h2>
        <button type="button" onClick={() => onEdit(step)} disabled={disabled} aria-label={details.edit}>
          Ndrysho
        </button>
      </header>
      {children}
    </section>
  );
}

/**
 * Everything that will be sent, read back in the words of the form. Each
 * group opens its step and that step returns here.
 */
export function ReviewStep({
  form,
  session,
  onEdit,
  disabled,
}: {
  form: FormState;
  session: { displayName: string; email: string };
  onEdit: (step: StepId) => void;
  disabled: boolean;
}) {
  const amount = contributionAmount(form) ?? 0;
  const phone = normalizedPhone(form.phone);

  return (
    <div className="apply-review">
      <section className="apply-review-group" aria-labelledby="apliko-review-account">
        <header>
          <h2 id="apliko-review-account">
            <ShellIcon name="key" size={18} />
            Llogaria
          </h2>
        </header>
        <dl className="apply-facts">
          <div>
            <dt>Aplikimi lidhet me</dt>
            <dd>
              {session.displayName}
              <small>{session.email}</small>
            </dd>
          </div>
        </dl>
      </section>

      <ReviewGroup step="personal" onEdit={onEdit} disabled={disabled}>
        <dl className="apply-facts">
          <div>
            <dt>Emri dhe mbiemri</dt>
            <dd>
              {form.firstName.trim()} {form.lastName.trim()}
            </dd>
          </div>
          <div>
            <dt>Datëlindja</dt>
            <dd>{birthDateText(form)}</dd>
          </div>
          <div>
            <dt>Identifikues testues</dt>
            <dd>
              {maskedIdentifier(form.personalNumber)}
              {form.personalNumber.trim() ? <small>Ruhen vetëm katër shenjat e fundit.</small> : null}
            </dd>
          </div>
        </dl>
      </ReviewGroup>

      <ReviewGroup step="center" onEdit={onEdit} disabled={disabled}>
        <dl className="apply-facts">
          <div>
            <dt>Komuna</dt>
            <dd>{form.municipality}</dd>
          </div>
          <div>
            <dt>Qendra</dt>
            <dd>{centerName(form)}</dd>
          </div>
          <div>
            <dt>Pika ose lagjja</dt>
            <dd>{pointName(form)}</dd>
          </div>
          <div>
            <dt>Adresa e testimit</dt>
            <dd>{form.address.trim() || "Nuk u shkrua"}</dd>
          </div>
          <div>
            <dt>Shteti i banimit</dt>
            <dd>{form.country}</dd>
          </div>
        </dl>
      </ReviewGroup>

      <ReviewGroup step="channels" onEdit={onEdit} disabled={disabled}>
        <dl className="apply-facts">
          <div>
            <dt>Kanalet</dt>
            <dd>{channelsText(form)}</dd>
          </div>
          <div>
            <dt>Numri i telefonit</dt>
            <dd>{phone || "Nuk u shkrua"}</dd>
          </div>
          <div>
            <dt>Gjuha e preferuar</dt>
            <dd>{form.language}</dd>
          </div>
        </dl>
      </ReviewGroup>

      <ReviewGroup step="contribution" onEdit={onEdit} disabled={disabled}>
        <dl className="apply-facts">
          <div>
            <dt>Zgjedhja</dt>
            <dd>
              {contributionText(form)}
              <small>
                {amount
                  ? "Premtim vullnetar; në këtë mjedis nuk merret pagesë."
                  : "Asnjë ndikim në aplikim ose në të drejtat e anëtarit."}
              </small>
            </dd>
          </div>
          {amount ? (
            <div>
              <dt>Në një vit</dt>
              <dd>
                {formatMoney(yearlyContribution(form))} nga kufiri {formatMoney(CONTRIBUTION_CEILING)}
              </dd>
            </div>
          ) : null}
        </dl>
      </ReviewGroup>

      <ReviewGroup step="declarations" onEdit={onEdit} disabled={disabled}>
        <ul className="apply-review-consents">
          {CONSENTS.map((consent) => (
            <li key={consent.key} data-missing={form[consent.key] ? undefined : ""}>
              <span aria-hidden="true">{form[consent.key] ? "✓" : "!"}</span>
              <span>
                <span className="sr-only">{form[consent.key] ? "E konfirmuar: " : "E pakonfirmuar: "}</span>
                {consent.statement}
              </span>
            </li>
          ))}
        </ul>
      </ReviewGroup>

      <p className="apply-note">
        Ruhen të dhënat e mësipërme, deklaratat me kohën e tyre dhe një referencë e aplikimit. Vendimin e merr
        një person i autorizuar i Qendrës së zgjedhur.
      </p>
    </div>
  );
}
