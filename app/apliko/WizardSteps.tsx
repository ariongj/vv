"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { FormField } from "../components/FormField";
import {
  ADDRESS_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PREFERRED_LANGUAGES,
  RESIDENCE_COUNTRIES,
} from "@/app/api/demo/rules";
import { BIRTH_DATE_RULE } from "@/lib/birth-date";
import { formatMoney } from "@/lib/format";
import { pointsForMunicipality } from "@/lib/organization";
import {
  AMOUNT_CHOICES,
  CHANNELS,
  CONSENTS,
  CONTRIBUTION_CEILING,
  CUSTOM_AMOUNT_MAX_LENGTH,
  MUNICIPALITIES,
  amountText,
  centerName,
  fieldId,
  yearlyContribution,
  type AmountChoice,
  type FieldKey,
  type FormState,
} from "./wizard-model";

export type StepProps = {
  form: FormState;
  errors: Partial<Record<FieldKey, string>>;
  update: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
};

const digits = (value: string, length: number) => value.replace(/\D/g, "").slice(0, length);

export function PersonalStep({ form, errors, update }: StepProps) {
  // The day, the month and the year can each be wrong at once; every message shows under the date.
  const birthError = [errors.birthDay, errors.birthMonth, errors.birthYear].filter(Boolean).join(" ");
  const birthHintId = "apliko-birthDate-hint";
  const birthErrorId = "apliko-birthDate-error";
  const birthDescription = birthError ? `${birthErrorId} ${birthHintId}` : birthHintId;
  const part = (field: "birthDay" | "birthMonth" | "birthYear") =>
    ({
      "aria-describedby": birthDescription,
      "aria-invalid": errors[field] ? true : undefined,
      "aria-required": true,
      inputMode: "numeric",
      pattern: "[0-9]*",
      enterKeyHint: "next",
    }) as const;

  return (
    <div className="apply-card">
      <div className="apply-grid">
        <FormField label="Emri" required id={fieldId("firstName")} error={errors.firstName}>
          {(control) => (
            <input
              {...control}
              name="firstName"
              autoComplete="given-name"
              autoCapitalize="words"
              enterKeyHint="next"
              maxLength={NAME_MAX_LENGTH}
              value={form.firstName}
              onChange={(event) => update("firstName", event.target.value)}
            />
          )}
        </FormField>
        <FormField label="Mbiemri" required id={fieldId("lastName")} error={errors.lastName}>
          {(control) => (
            <input
              {...control}
              name="lastName"
              autoComplete="family-name"
              autoCapitalize="words"
              enterKeyHint="next"
              maxLength={NAME_MAX_LENGTH}
              value={form.lastName}
              onChange={(event) => update("lastName", event.target.value)}
            />
          )}
        </FormField>
      </div>

      <fieldset className="apply-date" data-invalid={birthError ? "" : undefined}>
        <legend>
          Datëlindja
          <span className="form-field-required" aria-hidden="true">
            *
          </span>
        </legend>
        <div className="apply-date-parts">
          <FormField label="Dita" id={fieldId("birthDay")}>
            {(control) => (
              <input
                {...control}
                {...part("birthDay")}
                name="birthDay"
                autoComplete="bday-day"
                maxLength={2}
                value={form.birthDay}
                onChange={(event) => update("birthDay", digits(event.target.value, 2))}
              />
            )}
          </FormField>
          <FormField label="Muaji" id={fieldId("birthMonth")}>
            {(control) => (
              <input
                {...control}
                {...part("birthMonth")}
                name="birthMonth"
                autoComplete="bday-month"
                maxLength={2}
                value={form.birthMonth}
                onChange={(event) => update("birthMonth", digits(event.target.value, 2))}
              />
            )}
          </FormField>
          <FormField label="Viti" id={fieldId("birthYear")}>
            {(control) => (
              <input
                {...control}
                {...part("birthYear")}
                name="birthYear"
                autoComplete="bday-year"
                maxLength={4}
                value={form.birthYear}
                onChange={(event) => update("birthYear", digits(event.target.value, 4))}
              />
            )}
          </FormField>
        </div>
        <p className="form-field-hint" id={birthHintId}>
          Me shifra, për shembull 17 5 1990. {BIRTH_DATE_RULE}
        </p>
        {birthError ? (
          <p className="form-field-error" id={birthErrorId}>
            {birthError}
          </p>
        ) : null}
      </fieldset>

      <FormField
        label="Identifikues testues"
        optional
        id={fieldId("personalNumber")}
        error={errors.personalNumber}
        hint="Fillon me TEST- ose VV-QA-, për shembull TEST-QA2026. Mos shkruaj numër personal real; ruhen vetëm katër shenjat e fundit."
      >
        {(control) => (
          <input
            {...control}
            name="personalNumber"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            maxLength={28}
            value={form.personalNumber}
            onChange={(event) => update("personalNumber", event.target.value.toUpperCase())}
          />
        )}
      </FormField>
    </div>
  );
}

export function CenterStep({ form, errors, update }: StepProps) {
  // Changing the municipality replaces the point; say so instead of doing it silently.
  const [pointReplaced, setPointReplaced] = useState(false);
  const points = pointsForMunicipality(form.municipality);

  return (
    <div className="apply-card">
      <div className="apply-grid">
        <FormField
          label="Komuna"
          required
          id={fieldId("municipality")}
          error={errors.municipality}
          hint={
            form.municipality ? (
              <>
                Aplikimi shkon te <strong>{centerName(form)}</strong>.
              </>
            ) : (
              "Komuna ku jeton përcakton Qendrën që e shqyrton aplikimin."
            )
          }
        >
          {(control) => (
            <select
              {...control}
              name="municipality"
              value={form.municipality}
              onChange={(event) => {
                // Only a change from one chosen municipality to another can replace a chosen Pika.
                setPointReplaced(Boolean(form.pointId) && event.target.value !== form.municipality);
                update("municipality", event.target.value);
              }}
            >
              <option value="" disabled={Boolean(form.municipality)}>
                Zgjidh komunën
              </option>
              {MUNICIPALITIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          )}
        </FormField>
        <FormField
          label="Pika ose lagjja"
          required
          id={fieldId("pointId")}
          error={errors.pointId}
          hint={
            <span role="status">
              {pointReplaced
                ? "Lista ndryshoi me komunën e re; zgjidh pikën përsëri."
                : form.municipality
                  ? "Pikat janë emërtime testimi, jo zyra të verifikuara."
                  : "Pikat shfaqen pasi të zgjedhësh komunën."}
            </span>
          }
        >
          {(control) => (
            <select
              {...control}
              name="pointId"
              disabled={!form.municipality}
              value={form.pointId}
              onChange={(event) => {
                update("pointId", event.target.value);
                setPointReplaced(false);
              }}
            >
              <option value="" disabled={Boolean(form.pointId)}>
                {form.municipality ? "Zgjidh pikën" : "Zgjidh fillimisht komunën"}
              </option>
              {points.map((point) => (
                <option value={point.id} key={point.id}>
                  {point.name}
                </option>
              ))}
            </select>
          )}
        </FormField>
      </div>
      <FormField label="Adresa e testimit" optional id={fieldId("address")} error={errors.address}>
        {(control) => (
          <input
            {...control}
            name="address"
            autoComplete="street-address"
            enterKeyHint="next"
            maxLength={ADDRESS_MAX_LENGTH}
            value={form.address}
            onChange={(event) => update("address", event.target.value)}
          />
        )}
      </FormField>
      <FormField label="Shteti i banimit" id={fieldId("country")} error={errors.country}>
        {(control) => (
          <select
            {...control}
            name="country"
            autoComplete="country-name"
            value={form.country}
            onChange={(event) => update("country", event.target.value)}
          >
            {RESIDENCE_COUNTRIES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        )}
      </FormField>
    </div>
  );
}

export function ChannelsStep({ form, errors, update }: StepProps) {
  const needsPhone = form.channels.sms || form.channels.phone;

  return (
    <div className="apply-card">
      <div className="apply-channel apply-channel-fixed">
        <span>
          <strong>Njoftimet në portal</strong>
          <small>Statusi i aplikimit, siguria dhe përgjigjet për kërkesat e tua.</small>
        </span>
        <b>Gjithmonë aktive</b>
      </div>
      <fieldset className="apply-channels">
        <legend>Kanale të tjera, vetëm nëse i dëshiron</legend>
        {CHANNELS.map((channel) => (
          <label className="apply-channel" key={channel.key}>
            <span>
              <strong>{channel.label}</strong>
              <small>{channel.description}</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              name={`channel-${channel.key}`}
              checked={form.channels[channel.key]}
              onChange={(event) =>
                update("channels", { ...form.channels, [channel.key]: event.target.checked })
              }
            />
          </label>
        ))}
      </fieldset>
      <p className="apply-note">
        Asnjë kanal nuk është i ndezur paraprakisht dhe secilin mund ta fikësh në portal. Në këtë mjedis QA
        nuk dërgohet asgjë jashtë portalit; zgjedhjet ruhen vetëm si preferenca.
      </p>
      <div className="apply-grid">
        <FormField
          label="Numri i telefonit"
          required={needsPhone}
          optional={!needsPhone}
          id={fieldId("phone")}
          error={errors.phone}
          hint={
            needsPhone
              ? "Nevojitet për SMS ose telefonata. Për shembull +383 44 123 456."
              : "Vetëm numër testimi, për shembull +383 44 123 456."
          }
        >
          {(control) => (
            <input
              {...control}
              type="tel"
              name="phone"
              inputMode="tel"
              autoComplete="tel"
              enterKeyHint="done"
              maxLength={24}
              value={form.phone}
              onChange={(event) => update("phone", event.target.value)}
            />
          )}
        </FormField>
        <FormField
          label="Gjuha e preferuar"
          id={fieldId("language")}
          error={errors.language}
          hint="Ruhet si preferencë për komunikimet; ndërfaqja mbetet në shqip."
        >
          {(control) => (
            <select
              {...control}
              name="language"
              value={form.language}
              onChange={(event) => update("language", event.target.value)}
            >
              {PREFERRED_LANGUAGES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          )}
        </FormField>
      </div>
    </div>
  );
}

const amountLabel = (choice: AmountChoice) =>
  choice === "none" ? "Pa kontribut" : choice === "custom" ? "Shumë tjetër" : formatMoney(Number(choice));

export function ContributionStep({ form, errors, update }: StepProps) {
  const customRef = useRef<HTMLInputElement>(null);
  const focusCustom = useRef(false);
  const yearly = yearlyContribution(form);
  const share = Math.min(100, Math.round((yearly / CONTRIBUTION_CEILING) * 100));
  const over = yearly > CONTRIBUTION_CEILING;

  useEffect(() => {
    if (form.amount === "custom" && focusCustom.current) customRef.current?.focus();
    focusCustom.current = false;
  }, [form.amount]);

  // A pointer choice of "another amount" continues in its field; arrow keys stay on the options.
  const chosenByPointer = (event: MouseEvent<HTMLInputElement>) => {
    if (event.detail > 0) focusCustom.current = true;
  };

  return (
    <div className="apply-card">
      <p className="apply-callout">
        <strong>Të drejtat nuk varen nga pagesa.</strong> Çdo anëtar ka të njëjtat të drejta statutore, me ose
        pa kontribut.
      </p>
      <fieldset className="apply-amounts" data-invalid={errors.amount ? "" : undefined}>
        <legend>Shuma</legend>
        <div>
          {AMOUNT_CHOICES.map((choice) => (
            <label className="apply-amount" key={choice}>
              <input
                type="radio"
                name="amount"
                id={form.amount === choice ? fieldId("amount") : undefined}
                value={choice}
                checked={form.amount === choice}
                onChange={() => update("amount", choice)}
                onClick={choice === "custom" ? chosenByPointer : undefined}
              />
              <span>
                <strong>{amountLabel(choice)}</strong>
                <small>
                  {choice === "none"
                    ? "Vazhdo pa pagesë"
                    : choice === "custom"
                      ? "Euro të plota"
                      : "Kontribut vullnetar"}
                </small>
              </span>
            </label>
          ))}
        </div>
        {errors.amount ? <p className="form-field-error">{errors.amount}</p> : null}
      </fieldset>

      {form.amount === "custom" ? (
        <FormField
          label="Shuma në euro"
          required
          id={fieldId("custom")}
          error={errors.custom}
          hint="Vetëm euro të plota, për shembull 15. Shumat me cent pranohen te Donacionet, jo këtu."
          className="apply-custom-amount"
        >
          {(control) => (
            <input
              {...control}
              ref={customRef}
              name="custom"
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="done"
              maxLength={CUSTOM_AMOUNT_MAX_LENGTH}
              value={form.custom}
              onChange={(event) => update("custom", amountText(event.target.value))}
            />
          )}
        </FormField>
      ) : null}

      {form.amount !== "none" ? (
        <fieldset className="apply-cadence">
          <legend>Sa shpesh</legend>
          <div>
            <label>
              <input
                type="radio"
                name="cadence"
                checked={form.cadence === "monthly"}
                onChange={() => update("cadence", "monthly")}
              />
              <span>Çdo muaj</span>
            </label>
            <label>
              <input
                type="radio"
                name="cadence"
                checked={form.cadence === "one_time"}
                onChange={() => update("cadence", "one_time")}
              />
              <span>Një herë</span>
            </label>
          </div>
        </fieldset>
      ) : null}

      <div className="apply-meter" data-over={over ? "" : undefined}>
        <div>
          <span>Në një vit</span>
          <strong>
            {formatMoney(yearly)} nga {formatMoney(CONTRIBUTION_CEILING)}
          </strong>
        </div>
        <div className="apply-meter-bar" aria-hidden="true">
          <i style={{ width: `${share}%` }} />
        </div>
        <p>
          Kufiri vjetor prej {formatMoney(CONTRIBUTION_CEILING)} është vlerë testimi. Kjo faqe nuk merr
          pagesë: zgjedhja ruhet vetëm si premtim në aplikim.
        </p>
      </div>
    </div>
  );
}

export function DeclarationsStep({ form, errors, update }: StepProps) {
  return (
    <div className="apply-card">
      <p className="apply-callout">
        <strong>Njoftim për mjedisin QA.</strong> Anëtarësimi në një parti zbulon bindje politike, që është
        kategori e veçantë e të dhënave. Teksti përfundimtar i deklaratave miratohet nga juristët dhe zyrtari
        i privatësisë para lansimit.
      </p>
      <div className="apply-consents">
        {CONSENTS.map((consent) => {
          const id = fieldId(consent.key);
          const error = errors[consent.key];
          return (
            <div className="apply-consent" key={consent.key} data-invalid={error ? "" : undefined}>
              <label htmlFor={id}>
                <input
                  type="checkbox"
                  id={id}
                  name={consent.key}
                  aria-required="true"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${id}-error ${id}-detail` : `${id}-detail`}
                  checked={form[consent.key]}
                  onChange={(event) => update(consent.key, event.target.checked)}
                />
                <strong>{consent.statement}</strong>
              </label>
              <p id={`${id}-detail`}>
                {consent.detail}
                {consent.document ? (
                  <>
                    {" "}
                    <a href={consent.document.href} target="_blank" rel="noreferrer">
                      {consent.document.label}
                      <span className="sr-only"> (hapet në skedë të re)</span>
                      <span aria-hidden="true"> ↗</span>
                    </a>
                  </>
                ) : null}
              </p>
              {error ? (
                <p className="form-field-error" id={`${id}-error`}>
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      <p className="apply-note">
        Me aplikimin ruhen versioni i tekstit, koha dhe mënyra e konfirmimit. Deklaratat nuk mbahen mend në
        këtë pajisje: po e rihape faqen, i konfirmon përsëri.
      </p>
    </div>
  );
}
