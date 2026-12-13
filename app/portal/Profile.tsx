"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { SafeLink as Link } from "../components/SafeLink";
import { SignInAgain } from "../components/SessionExpired";
import { channelPhoneError } from "@/app/api/demo/rules";
import { formatDate, formatDateTime } from "@/lib/format";
import { organizationUnit } from "@/lib/organization";
import {
  ActivationRequest,
  CHANNEL_LABELS,
  ChannelPreferences,
  errorText,
  isOpenPrivacyRequest,
  MemberAccount,
  noChannels,
  PortalError,
  PrivacyRequest,
  privacyState,
  privacyTypeLabel,
} from "./portal-data";
import { PRIVACY_ANSWER_DAYS, PrivacyRequestType } from "./PrivacyRequestComposer";
import { Chip, Note } from "./ui";

const CHANNELS = ["email", "sms", "phone", "push"] as const;
/** The data API keeps at most this many open privacy requests per account. */
const OPEN_REQUEST_LIMIT = 5;
const PHONE_CORRECTION = "Numri i telefonit në profil mungon ose është i pasaktë. Numri i saktë është: ";

/** Where focus goes when the module opens again after the request form. */
export type ProfileFocus =
  { kind: "action"; type: PrivacyRequestType } | { kind: "requests"; reference: string } | null;

const REQUEST_ACTIONS: { type: PrivacyRequestType; title: string; hint: string }[] = [
  {
    type: "export",
    title: "Kërko një kopje të të dhënave",
    hint: "Ekipi përgatit kopjen dhe të njofton kur është gati.",
  },
  {
    type: "correction",
    title: "Kërko korrigjim",
    hint: "Për një të dhënë të pasaktë ose që mungon.",
  },
  {
    type: "contact",
    title: "Bëj një pyetje për privatësinë",
    hint: "E lexon vetëm ekipi i autorizuar i privatësisë.",
  },
  {
    type: "withdrawal",
    title: "Tërhiqu nga anëtarësimi",
    hint: "Kërkesë që e shqyrton një person; asgjë nuk fshihet menjëherë.",
  },
];

export function Profile({
  account,
  activation = null,
  session,
  preferences,
  requests,
  focus,
  onSavePreferences,
  onRequest,
}: {
  account: MemberAccount | null;
  /** The activation request the home shows in place of an application; while it waits, applying is refused. */
  activation?: ActivationRequest | null;
  session: { displayName: string; email: string };
  preferences: { channels: ChannelPreferences; updatedAt?: number } | null;
  requests: PrivacyRequest[];
  focus: ProfileFocus;
  /** Stores the channels; rejects with a PortalError. */
  onSavePreferences: (channels: ChannelPreferences) => Promise<void>;
  /** Opens the request form, optionally with text to start from. */
  onRequest: (type: PrivacyRequestType, initialDetails?: string) => void;
}) {
  const actions = useRef(new Map<PrivacyRequestType, HTMLButtonElement>());
  const requestsHeading = useRef<HTMLHeadingElement>(null);
  const highlighted = focus?.kind === "requests" ? focus.reference : "";
  const openCount = requests.filter((item) => isOpenPrivacyRequest(item.status)).length;
  const atLimit = openCount >= OPEN_REQUEST_LIMIT;

  // Coming back from the request form, focus returns to where the person was:
  // the button that opened it, or the list that now holds the new request.
  useEffect(() => {
    if (focus?.kind === "action") actions.current.get(focus.type)?.focus();
    else if (focus?.kind === "requests") requestsHeading.current?.focus();
  }, [focus]);

  return (
    <div className="pt-profile">
      <div className="pt-profile-main">
        <ProfileFacts
          account={account}
          activationWaiting={activation?.status === "human_review"}
          session={session}
          onRequest={onRequest}
        />
        <Preferences
          account={account}
          activationWaiting={activation?.status === "human_review"}
          preferences={preferences}
          onSave={onSavePreferences}
          onRequest={onRequest}
        />
        <section className="pt-card" aria-labelledby="pt-requests-title">
          <div className="pt-head">
            <div>
              <h2 id="pt-requests-title">Kërkesat për të dhënat e tua</h2>
              <p>
                Çdo kërkesë e shqyrton një person i ekipit të privatësisë dhe përgjigjet brenda{" "}
                {PRIVACY_ANSWER_DAYS} ditësh.
              </p>
            </div>
          </div>
          {atLimit && (
            <Note tone="warning" quiet>
              Ke {OPEN_REQUEST_LIMIT} kërkesa në shqyrtim, sa lejohen njëkohësisht. Një kërkesë e re hapet
              sapo ekipi t’i përgjigjet njërës prej tyre.
            </Note>
          )}
          <ul className="pt-request-actions">
            {/* Correcting or withdrawing needs an application to act on. */}
            {REQUEST_ACTIONS.filter(
              (action) => account || (action.type !== "correction" && action.type !== "withdrawal"),
            ).map((action) => (
              <li key={action.type}>
                <button
                  type="button"
                  disabled={atLimit}
                  ref={(node) => {
                    if (node) actions.current.set(action.type, node);
                    else actions.current.delete(action.type);
                  }}
                  onClick={() => onRequest(action.type)}
                >
                  <strong>{action.title}</strong>
                  <span>{action.hint}</span>
                </button>
              </li>
            ))}
          </ul>
          <h3 className="pt-requests-title" ref={requestsHeading} tabIndex={-1}>
            Kërkesat e dërguara
          </h3>
          {requests.length ? (
            <ul className="pt-rows pt-requests">
              {requests.map((request) => {
                const state = privacyState(request.status);
                const open = isOpenPrivacyRequest(request.status);
                const details = request.details?.trim();
                return (
                  <li
                    key={request.id}
                    className={request.reference_number === highlighted ? "is-new" : undefined}
                  >
                    <div className="pt-chip-row">
                      <strong>{privacyTypeLabel(request.request_type)}</strong>
                      <Chip tone={state.tone}>{state.label}</Chip>
                      {request.reference_number === highlighted && <Chip tone="success">E re</Chip>}
                    </div>
                    <dl>
                      <div>
                        <dt>Referenca</dt>
                        <dd className="pt-reference">{request.reference_number}</dd>
                      </div>
                      <div>
                        <dt>Dërguar më</dt>
                        <dd>{formatDate(request.created_at)}</dd>
                      </div>
                      {open && request.due_at ? (
                        <div>
                          <dt>Përgjigjja pritet deri më</dt>
                          <dd>{formatDate(request.due_at)}</dd>
                        </div>
                      ) : request.updated_at && request.updated_at !== request.created_at ? (
                        <div>
                          <dt>Ndryshimi i fundit</dt>
                          <dd>{formatDate(request.updated_at)}</dd>
                        </div>
                      ) : null}
                    </dl>
                    {details && (
                      <details>
                        <summary>Shiko përshkrimin</summary>
                        <p>{details}</p>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="empty-state">
              <strong>Nuk ke dërguar ende asnjë kërkesë.</strong>
              <p>
                Kur dërgon një kërkesë, këtu shfaqen referenca, statusi dhe afati deri kur pritet përgjigjja.
              </p>
            </div>
          )}
        </section>
      </div>
      <div className="pt-profile-side">
        <section className="pt-aside" aria-labelledby="pt-signin-title">
          <span className="pt-eyebrow">Hyrja</span>
          <h3 id="pt-signin-title">Llogaria jote</h3>
          <dl className="pt-facts pt-facts-stacked">
            <div>
              <dt>Je kyçur si</dt>
              <dd>{session.email}</dd>
            </div>
            <div>
              <dt>Verifikimi me dy hapa</dt>
              <dd>Nuk ofrohet ende në këtë mjedis testimi</dd>
            </div>
          </dl>
          <p>Kur mbaron punën në një pajisje që e përdorin edhe të tjerë, dil nga llogaria.</p>
        </section>
        <section className="pt-aside" aria-labelledby="pt-retention-title">
          <span className="pt-eyebrow">Ruajtja e të dhënave</span>
          <h3 id="pt-retention-title">Jo çdo të dhënë fshihet menjëherë.</h3>
          <p>
            Disa të dhëna ruhen aq kohë sa e kërkon ligji, edhe pas një kërkese për tërheqje. Në përgjigje,
            ekipi të shpjegon çfarë ruhet dhe pse.
          </p>
          <p>Mjedis testimi: përdor vetëm të dhëna fiktive.</p>
        </section>
      </div>
    </div>
  );
}

/** What the administration keeps about the person, and how to change it. */
function ProfileFacts({
  account,
  activationWaiting,
  session,
  onRequest,
}: {
  account: MemberAccount | null;
  activationWaiting: boolean;
  session: { displayName: string; email: string };
  onRequest: (type: PrivacyRequestType, initialDetails?: string) => void;
}) {
  if (!account)
    return (
      <section className="pt-card" aria-labelledby="pt-facts-title">
        <div className="pt-head">
          <div>
            <h2 id="pt-facts-title">Të dhënat e tua</h2>
            <p>
              {activationWaiting
                ? "Të dhënat e profilit vijnë nga regjistri pasi një person të miratojë lidhjen e anëtarësisë."
                : "Të dhënat e profilit plotësohen kur dorëzon aplikimin për anëtarësim."}
            </p>
          </div>
        </div>
        <dl className="pt-facts">
          <div>
            <dt>Emri në llogari</dt>
            <dd>{session.displayName || "—"}</dd>
          </div>
          <div>
            <dt>Email-i i llogarisë</dt>
            <dd>{session.email}</dd>
          </div>
        </dl>
        <div className="pt-actions pt-facts-actions">
          {activationWaiting ? (
            <Link className="pt-btn" href="/aktivizo">
              Hap kërkesën e aktivizimit
            </Link>
          ) : (
            <Link className="button" href="/apliko">
              Fillo aplikimin
            </Link>
          )}
        </div>
      </section>
    );
  const center = account.assigned_center_id ? organizationUnit(account.assigned_center_id)?.name : null;
  const point = account.assigned_point_id ? organizationUnit(account.assigned_point_id)?.name : null;
  const phone = account.phone?.trim();
  return (
    <section className="pt-card" aria-labelledby="pt-facts-title">
      <div className="pt-head">
        <div>
          <h2 id="pt-facts-title">Të dhënat e tua</h2>
          <p>
            Këto të dhëna i ruan administrata nga aplikimi yt. Për të ndryshuar diçka, dërgo një kërkesë
            korrigjimi: ndryshimin e bën një person pasi ta verifikojë.
          </p>
        </div>
      </div>
      <dl className="pt-facts">
        <div>
          <dt>Emri dhe mbiemri</dt>
          <dd>
            {account.first_name} {account.last_name}
          </dd>
        </div>
        <div>
          <dt>Email-i i llogarisë</dt>
          <dd>{session.email}</dd>
        </div>
        <div>
          <dt>Datëlindja</dt>
          <dd>{account.birth_date ? formatDate(account.birth_date) : "—"}</dd>
        </div>
        <div>
          <dt>Telefoni</dt>
          <dd className={phone ? undefined : "pt-missing"}>{phone || "Nuk ka numër në profil"}</dd>
        </div>
        <div>
          <dt>Komuna</dt>
          <dd>{account.municipality || "—"}</dd>
        </div>
        <div>
          <dt>Qendra dhe Pika</dt>
          <dd>
            {center ?? "Caktohet pas shqyrtimit"}
            {point ? `, ${point}` : ""}
          </dd>
        </div>
        <div>
          <dt>Gjuha e komunikimit</dt>
          <dd>{account.preferred_language || "Shqip"}</dd>
        </div>
        <div>
          <dt>Referenca</dt>
          <dd className="pt-reference">{account.reference_number}</dd>
        </div>
      </dl>
      <div className="pt-actions pt-facts-actions">
        <button className="pt-btn" type="button" onClick={() => onRequest("correction")}>
          Kërko korrigjim të të dhënave
        </button>
      </div>
    </section>
  );
}

/** The channels the person agrees to be contacted on. */
function Preferences({
  account,
  activationWaiting,
  preferences,
  onSave,
  onRequest,
}: {
  account: MemberAccount | null;
  activationWaiting: boolean;
  preferences: { channels: ChannelPreferences; updatedAt?: number } | null;
  onSave: (channels: ChannelPreferences) => Promise<void>;
  onRequest: (type: PrivacyRequestType, initialDetails?: string) => void;
}) {
  const saved = preferences?.channels ?? noChannels;
  const [channels, setChannels] = useState<ChannelPreferences>(saved);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    tone: "success" | "error";
    message: string;
    phone?: boolean;
    signedOut?: boolean;
  } | null>(null);
  const sending = useRef(false);
  const phoneAction = useRef<HTMLElement>(null);
  const changed = CHANNELS.some((key) => channels[key] !== saved[key]);
  // Without a reachable number the way forward is the correction request.
  useEffect(() => {
    if (result?.phone) phoneAction.current?.focus();
  }, [result]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current || !changed) return;
    // The same rule the server applies: switching SMS or calls on needs a
    // phone number that can be reached.
    const newlyOn = (["sms", "phone"] as const).filter((key) => channels[key] && !saved[key]);
    if (newlyOn.length && channelPhoneError(newlyOn, account?.phone ?? "")) {
      setResult({
        tone: "error",
        phone: true,
        // Without an application there is no profile to correct: the number is given in the application, or
        // added once a person has linked the membership the account asked for.
        message: account
          ? "Për SMS ose telefonata nevojitet një numër telefoni i vlefshëm në profil. Kërko korrigjimin e numrit dhe pastaj aktivizo këtë kanal."
          : activationWaiting
            ? "Për SMS ose telefonata nevojitet një numër telefoni në profil. Pasi të lidhet anëtarësia, kërko shtimin e numrit dhe pastaj aktivizo këtë kanal."
            : "Për SMS ose telefonata nevojitet një numër telefoni. Numrin e jep te aplikimi për anëtarësim; pas aplikimit mund ta aktivizosh këtë kanal.",
      });
      return;
    }
    sending.current = true;
    setBusy(true);
    setResult(null);
    try {
      await onSave(channels);
      setResult({ tone: "success", message: "Preferencat u ruajtën." });
    } catch (caught) {
      setResult({
        tone: "error",
        phone: caught instanceof PortalError && caught.code === "phone_required",
        signedOut: caught instanceof PortalError && caught.signedOut,
        message: errorText(caught, "Preferencat nuk u ruajtën. Zgjedhjet e tua mbeten këtu; provo përsëri."),
      });
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="pt-card" aria-labelledby="pt-channels-title">
      <div className="pt-head">
        <div>
          <h2 id="pt-channels-title">Si të kontaktojmë</h2>
          <p>Zgjidh kanalet ku pranon njoftime dhe ftesa. Mund ta ndryshosh këtë zgjedhje kurdo.</p>
        </div>
      </div>
      <form className="pt-form" onSubmit={submit} noValidate>
        <fieldset className="pt-switches">
          <legend className="sr-only">Kanalet e komunikimit</legend>
          {CHANNELS.map((key) => (
            <label className="pt-switch-row" key={key}>
              <span>
                <strong>{CHANNEL_LABELS[key].name}</strong>
                <small>{CHANNEL_LABELS[key].hint}</small>
              </span>
              <input
                className="pt-switch"
                type="checkbox"
                role="switch"
                checked={channels[key]}
                disabled={busy}
                onChange={(event) => {
                  setChannels({ ...channels, [key]: event.target.checked });
                  setResult(null);
                }}
              />
            </label>
          ))}
        </fieldset>
        {result && (
          <Note tone={result.tone}>
            {result.message}
            {result.phone && (
              <div className="pt-actions pt-note-actions">
                {account ? (
                  <button
                    className="pt-btn"
                    type="button"
                    ref={(node) => {
                      phoneAction.current = node;
                    }}
                    onClick={() => onRequest("correction", PHONE_CORRECTION)}
                  >
                    Kërko korrigjimin e numrit
                  </button>
                ) : (
                  <Link
                    className="pt-btn"
                    href={activationWaiting ? "/aktivizo" : "/apliko"}
                    ref={(node: HTMLAnchorElement | null) => {
                      phoneAction.current = node;
                    }}
                  >
                    {activationWaiting ? "Hap kërkesën e aktivizimit" : "Fillo aplikimin"}
                  </Link>
                )}
              </div>
            )}
            {result.signedOut && (
              <div className="pt-actions pt-note-actions">
                <SignInAgain returnTo="/portal#privacy" />
              </div>
            )}
          </Note>
        )}
        <div className="pt-form-actions pt-channels-actions">
          <p className="pt-form-foot" aria-live="polite">
            {changed
              ? "Ke ndryshime që nuk janë ruajtur ende."
              : preferences?.updatedAt
                ? `Ruajtur më ${formatDateTime(preferences.updatedAt, "short")}.`
                : "Nuk ke ruajtur ende preferenca."}
          </p>
          {changed && (
            <button
              className="pt-btn"
              type="button"
              disabled={busy}
              onClick={() => {
                setChannels(saved);
                setResult(null);
              }}
            >
              Rikthe
            </button>
          )}
          <button className="button" type="submit" disabled={!changed} aria-disabled={busy || undefined}>
            {busy ? "Duke ruajtur…" : "Ruaj preferencat"}
          </button>
        </div>
      </form>
    </section>
  );
}
