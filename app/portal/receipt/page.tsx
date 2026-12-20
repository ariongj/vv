import { requireChatGPTUser } from "@/app/chatgpt-auth";
import { ownedReceipt } from "@/lib/contribution-receipt";
import { formatCents, formatDateTime } from "@/lib/format";
import { ProvisionalMark } from "@/app/components/SiteChrome";
import { contributionStateLabel } from "../portal-data";
import { ReceiptActions } from "./ReceiptActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dokumenti i kontributit QA", robots: { index: false, follow: false } };

const TYPES: Record<string, string> = { one_time: "Kontribut i vetëm", recurring: "Kontribut mujor" };

export default async function ReceiptPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id = "" } = await searchParams;
  const self = `/portal/receipt?id=${encodeURIComponent(id)}`;
  const user = await requireChatGPTUser(self);
  let item = null;
  let failed = false;
  try {
    item = await ownedReceipt(user.userId, id);
  } catch {
    failed = true;
  }
  return (
    <main className="receipt-page">
      <header className="receipt-bar">
        <ProvisionalMark />
        <a href="/portal#contributions">
          <span aria-hidden="true">←</span> Kthehu te kontributet
        </a>
      </header>
      {item ? (
        <article className="receipt-document" aria-labelledby="receipt-title">
          <div className="receipt-head">
            <div>
              <span className="pt-eyebrow">Dokument testimi · pa pagesë reale</span>
              <h1 id="receipt-title">Regjistri i kontributit</h1>
              <p>Platforma e Anëtarësimit, mjedis testimi me të dhëna fiktive.</p>
            </div>
            <strong className="receipt-amount">{formatCents(item.amount_cents, { cents: "always" })}</strong>
          </div>
          <dl className="receipt-facts">
            <div>
              <dt>Referenca</dt>
              <dd className="pt-reference">{item.transaction_reference}</dd>
            </div>
            <div>
              <dt>Data dhe ora</dt>
              <dd>{formatDateTime(item.created_at)} (ora e Prishtinës)</dd>
            </div>
            <div>
              <dt>Shuma</dt>
              <dd>{formatCents(item.amount_cents, { cents: "always" })}</dd>
            </div>
            <div>
              <dt>Lloji</dt>
              <dd>{TYPES[item.payment_type] ?? "Kontribut"}</dd>
            </div>
            <div>
              <dt>Statusi</dt>
              <dd>{contributionStateLabel(item.status)}</dd>
            </div>
          </dl>
          <div className="receipt-statement">
            <strong>Asnjë pagesë reale nuk u krye. Ky dokument nuk është faturë fiskale.</strong>
            <p>Kontributi është vullnetar dhe nuk ndryshon të drejtat e anëtarësimit.</p>
          </div>
          <ReceiptActions downloadHref={`/api/contribution-receipt?id=${encodeURIComponent(item.id)}`} />
          <p className="receipt-note">
            Dokumenti mbetet i hapur këtu edhe nëse shfletuesi nuk e lejon shkarkimin. Pas shkarkimit,
            kontrollo dosjen e shkarkimeve; platforma nuk mund ta konfirmojë ruajtjen në pajisje.
          </p>
        </article>
      ) : (
        <section className="receipt-document receipt-missing" aria-labelledby="receipt-title" role="alert">
          <span className="pt-eyebrow">Dokument testimi</span>
          <h1 id="receipt-title">{failed ? "Dokumenti nuk u ngarkua." : "Dokumenti nuk u gjet."}</h1>
          <p>
            {failed
              ? "Lidhja me të dhënat nuk funksionoi këtë herë. Provo përsëri pas pak; kontributi yt nuk ndryshon."
              : "Ky dokument nuk ekziston ose nuk i përket llogarisë me të cilën je kyçur. Hape nga historia e kontributeve të tua."}
          </p>
          <div className="receipt-actions">
            {failed && (
              <a className="button" href={self}>
                Provo përsëri
              </a>
            )}
            <a className={failed ? "pt-btn" : "button"} href="/portal#contributions">
              Hap historinë e kontributeve
            </a>
          </div>
        </section>
      )}
    </main>
  );
}
