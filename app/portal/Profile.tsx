"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { SafeLink as Link } from "../components/SafeLink";
import { SignInAgain } from "../components/SessionExpired";
import { channelPhoneError } from "@/app/api/demo/rules";
import { formatDate, formatDateTime } from "@/lib/format";
import { organizationUnit } from "@/lib/organization";
import {
  CHANNEL_LABELS,
  ChannelPreferences,
  errorText,
  MemberAccount,
  noChannels,
  PortalError,
} from "./portal-data";
import type { PrivacyRequestType } from "./PrivacyRequestComposer";
import { Note } from "./ui";

const CHANNELS = ["email", "sms", "phone", "push"] as const;
const PHONE_CORRECTION = "Numri i telefonit në profil mungon ose është i pasaktë. Numri i saktë është: ";

export function Profile({
  account,
  session,
  preferences,
  onSavePreferences,
  onRequest,
  onOpenRequests,
}: {
  account: MemberAccount | null;
  session: { displayName: string; email: string };
  preferences: { channels: ChannelPreferences; updatedAt?: number } | null;
  /** Stores the channels; rejects with a PortalError. */
  onSavePreferences: (channels: ChannelPreferences) => Promise<void>;
  /** Opens the request form, optionally with text to start from. */
  onRequest: (type: PrivacyRequestType, initialDetails?: string) => void;
  /** Opens «Kërkesat e mia», where every request is made and followed. */
  onOpenRequests: () => void;
}) {
  return (
    <div className="pt-profile">
      <div className="pt-profile-main">
        <ProfileFacts account={account} session={session} onRequest={onRequest} />
        <Preferences
          account={account}
          preferences={preferences}
          onSave={onSavePreferences}
          onRequest={onRequest}
        />
        {/* The requests moved to their own module; this card says where, for anyone who looks for them here. */}
        <section className="pt-card pt-requests-pointer" aria-labelledby="pt-requests-pointer-title">
          <div className="pt-head">
            <div>
              <h2 id="pt-requests-pointer-title">Kërkesat e mia</h2>
              <p>
                Kërkesat për të dhënat e tua (kopje, korrigjim, pyetje, tërheqje) janë te «Kërkesat e mia».
              </p>
            </div>
          </div>
          <div className="pt-actions">
            <button className="pt-btn" type="button" onClick={onOpenRequests}>
              Hap kërkesat e mia
            </button>
          </div>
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
  session,
  onRequest,
}: {
  account: MemberAccount | null;
  session: { displayName: string; email: string };
  onRequest: (type: PrivacyRequestType, initialDetails?: string) => void;
}) {
  if (!account)
    return (
      <section className="pt-card" aria-labelledby="pt-facts-title">
        <div className="pt-head">
          <div>
            <h2 id="pt-facts-title">Të dhënat e tua</h2>
            <p>Të dhënat e profilit plotësohen kur dorëzon aplikimin për anëtarësim.</p>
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
          <Link className="button" href="/apliko">
            Fillo aplikimin
          </Link>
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
  preferences,
  onSave,
  onRequest,
}: {
  account: MemberAccount | null;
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
        // Without an application there is no profile to correct: the number is given in the application.
        message: account
          ? "Për SMS ose telefonata nevojitet një numër telefoni i vlefshëm në profil. Kërko korrigjimin e numrit dhe pastaj aktivizo këtë kanal."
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
                    href="/apliko"
                    ref={(node: HTMLAnchorElement | null) => {
                      phoneAction.current = node;
                    }}
                  >
                    Fillo aplikimin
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
