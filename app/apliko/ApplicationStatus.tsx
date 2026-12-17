import type { Ref } from "react";
import { formatDate } from "@/lib/format";
import { Art, type ArtName } from "../components/Art";
import { LogoutControl } from "../components/LogoutControl";
import { CopyReference } from "./CopyReference";

/** Where an account stands on its road into membership, as one screen. */
export type ApplicationStatusKind =
  | "submitted"
  | "duplicate"
  | "in_review"
  | "needs_information"
  | "approved"
  | "suspended"
  | "declined"
  | "closed"
  | "linked"
  | "activation_pending"
  | "staff";

const STATUS_NAMES: Record<string, string> = {
  submitted: "e dorëzuar",
  local_review: "në shqyrtim",
  under_local_review: "në shqyrtim",
  additional_information_requested: "pret informata shtesë",
  approved: "e miratuar",
  suspended: "e pezulluar",
  declined: "e refuzuar",
  withdrawn: "e tërhequr",
  archived: "e arkivuar",
};

/** The status of an application in Albanian; never the stored code. */
export function applicationStatusName(status: string | undefined) {
  return (status && STATUS_NAMES[status]) || "në shqyrtim";
}

export function kindForApplicationStatus(status: string): ApplicationStatusKind {
  if (status === "approved") return "approved";
  if (status === "suspended") return "suspended";
  if (status === "declined") return "declined";
  if (status === "withdrawn" || status === "archived") return "closed";
  if (status === "additional_information_requested") return "needs_information";
  return "in_review";
}

type Action = { href: string; label: string };

const VIEWS: Record<
  ApplicationStatusKind,
  {
    kicker: string;
    title: string;
    body: string;
    primary: Action;
    tone: "success" | "info" | "warning";
    /** The picture across the top of the card. */
    art: ArtName;
  }
> = {
  submitted: {
    kicker: "Aplikimi u dorëzua",
    title: "Aplikimi yt u dorëzua.",
    body: "Statusin dhe çdo kërkesë për informata shtesë i gjen në portal. Vendimin e merr një person i autorizuar i Qendrës sate.",
    primary: { href: "/portal", label: "Vazhdo në portal" },
    tone: "success",
    art: "aplikimi",
  },
  duplicate: {
    kicker: "Aplikim ekzistues",
    title: "Ke tashmë një aplikim.",
    body: "Nuk u krijua aplikim i dytë: kjo llogari e kishte dorëzuar aplikimin më parë.",
    primary: { href: "/portal", label: "Hap portalin" },
    tone: "info",
    art: "aplikimi",
  },
  in_review: {
    kicker: "Llogaria jote",
    title: "Aplikimi yt është në shqyrtim.",
    body: "Nuk nevojitet aplikim tjetër. Vendimi dhe çdo kërkesë për informata shtesë shfaqen në portal.",
    primary: { href: "/portal", label: "Hap portalin" },
    tone: "info",
    art: "aplikimi",
  },
  needs_information: {
    kicker: "Llogaria jote",
    title: "Aplikimi yt pret informata shtesë.",
    body: "Qendra ka kërkuar informata shtesë para vendimit. Përgjigju nga portali.",
    primary: { href: "/portal", label: "Hap portalin" },
    tone: "warning",
    art: "njoftimet",
  },
  approved: {
    kicker: "Llogaria jote",
    title: "Je anëtar aktiv.",
    body: "Aplikimi yt u miratua, ndaj nuk nevojitet aplikim tjetër. Në portal gjen Qendrën, ngjarjet dhe votimet e tua.",
    primary: { href: "/portal", label: "Hap portalin" },
    tone: "success",
    art: "mbremja",
  },
  suspended: {
    kicker: "Llogaria jote",
    title: "Anëtarësia jote është e pezulluar.",
    body: "Nga kjo llogari nuk mund të dërgohet aplikim i ri. Për rishqyrtim, dërgo një kërkesë te «Kërkesat e mia» në portal.",
    primary: { href: "/portal#requests", label: "Hap Kërkesat e mia në portal" },
    tone: "warning",
    art: "njoftimet",
  },
  declined: {
    kicker: "Llogaria jote",
    title: "Aplikimi yt nuk u miratua.",
    body: "Nga kjo llogari nuk mund të dërgohet aplikim i dytë. Për rishqyrtim nga një person tjetër, dërgo një kërkesë te «Kërkesat e mia» në portal.",
    primary: { href: "/portal#requests", label: "Hap Kërkesat e mia në portal" },
    tone: "warning",
    art: "njoftimet",
  },
  closed: {
    kicker: "Llogaria jote",
    title: "Aplikimi yt është mbyllur.",
    body: "Nga kjo llogari nuk mund të dërgohet aplikim i dytë. Për pyetje, dërgo një kërkesë te «Kërkesat e mia» në portal.",
    primary: { href: "/portal#requests", label: "Hap Kërkesat e mia në portal" },
    tone: "info",
    art: "njoftimet",
  },
  linked: {
    kicker: "Llogaria jote",
    title: "Je anëtar: anëtarësia është e lidhur.",
    body: "Kjo llogari është lidhur me një anëtarësi ekzistuese, ndaj nuk nevojitet aplikim.",
    primary: { href: "/portal", label: "Hap portalin" },
    tone: "success",
    art: "mbremja",
  },
  activation_pending: {
    kicker: "Llogaria jote",
    title: "Ke një kërkesë aktivizimi në verifikim.",
    body: "Derisa të merret vendimi për të, nga kjo llogari nuk mund të dërgohet aplikim i ri.",
    primary: { href: "/aktivizo", label: "Shiko kërkesën" },
    tone: "info",
    art: "qendra",
  },
  staff: {
    kicker: "Llogari administrative",
    title: "Kjo faqe hapet me llogari anëtari.",
    body: "Je kyçur me llogari administrative. Aplikimi, aktivizimi dhe portali janë për anëtarët: për t’i provuar, dil dhe hyr me një llogari anëtari.",
    primary: { href: "/admin", label: "Hap administratën" },
    tone: "info",
    art: "punetoria",
  },
};

/**
 * One screen for every account that does not get the wizard: just submitted,
 * already applied, already a member or waiting for an activation decision.
 */
export function ApplicationStatus({
  kind,
  reference,
  referenceLabel = "Referenca e aplikimit",
  status,
  reason = null,
  decidedAt = null,
  headingRef,
  signOutHref,
}: {
  kind: ApplicationStatusKind;
  reference?: string;
  referenceLabel?: string;
  /** Stored status of an existing application, named in Albanian next to the title. */
  status?: string;
  /** What the reviewer wrote with the decision; shown where the person has to act on it. */
  reason?: string | null;
  decidedAt?: number | null;
  headingRef?: Ref<HTMLHeadingElement>;
  /** Offered when the page is meant for another kind of account. */
  signOutHref?: string;
}) {
  const view = VIEWS[kind];
  const waiting = kind === "submitted" || kind === "duplicate" || kind === "in_review";
  return (
    <section className="apply-status" data-tone={view.tone}>
      <div className="apply-status-card">
        <Art
          name={view.art}
          className="apply-status-art"
          eager
          sizes="(max-width: 700px) calc(100vw - 32px), 640px"
        />
        <span className="apply-status-mark" aria-hidden="true">
          {view.tone === "success" ? "✓" : view.tone === "warning" ? "!" : "i"}
        </span>
        <p className="apply-status-kicker">{view.kicker}</p>
        <h1 ref={headingRef} tabIndex={-1}>
          {view.title}
        </h1>
        <p>
          {view.body}
          {kind === "duplicate" ? ` Statusi i tij: ${applicationStatusName(status)}.` : null}
        </p>
        {reason &&
        (kind === "declined" ||
          kind === "needs_information" ||
          kind === "suspended" ||
          kind === "approved") ? (
          <div className="apply-status-reason">
            <p className="apply-status-reason-label">
              {kind === "needs_information"
                ? "Çfarë kërkon Qendra"
                : kind === "approved"
                  ? "Shënimi i Qendrës me vendimin"
                  : "Arsyeja e vendimit"}
              {decidedAt ? (
                <>
                  {" · "}
                  <time dateTime={new Date(decidedAt).toISOString()}>{formatDate(decidedAt)}</time>
                </>
              ) : null}
            </p>
            <p>{reason}</p>
          </div>
        ) : null}
        {reference ? (
          <CopyReference
            reference={reference}
            label={referenceLabel}
            noun={kind === "linked" ? "number" : "reference"}
            hint="E gjen gjithmonë edhe në portal. Përmende kur i shkruan ekipit të anëtarësimit."
          />
        ) : null}
        <div className="apply-status-actions">
          <a className="button" href={view.primary.href}>
            {view.primary.label} <span aria-hidden="true">→</span>
          </a>
          {signOutHref ? (
            <LogoutControl className="apply-quiet-link" href={signOutHref}>
              Dil dhe hyr si anëtar
            </LogoutControl>
          ) : (
            <a className="apply-quiet-link" href="/">
              Kthehu në faqen kryesore
            </a>
          )}
        </div>
      </div>
      {waiting ? (
        <aside className="apply-status-next" aria-labelledby="apliko-next-title">
          <h2 id="apliko-next-title">Çfarë ndodh tani</h2>
          <ul>
            <li>
              <strong>Radha e Qendrës</strong>
              <p>Aplikimi hyn në radhën e Qendrës që zgjodhe.</p>
            </li>
            <li>
              <strong>Shqyrtim nga një person</strong>
              <p>Vendimin dhe arsyen e tij i shënon një person i autorizuar.</p>
            </li>
            <li>
              <strong>Njoftim në portal</strong>
              <p>Statusi i ri shfaqet në llogarinë tënde.</p>
            </li>
          </ul>
          <p>Mjedis QA: të dhënat e testimit nuk përbëjnë kërkesë zyrtare anëtarësimi.</p>
        </aside>
      ) : null}
    </section>
  );
}
