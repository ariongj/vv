import { requireChatGPTUser } from "@/app/chatgpt-auth";
import { ownedReceipt, receiptText } from "@/lib/contribution-receipt";
import { ProvisionalMark } from "@/app/components/SiteChrome";
export const dynamic = "force-dynamic";
export const metadata = { title: "Dokumenti i kontributit QA", robots: { index: false, follow: false } };
export default async function ReceiptPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id = "" } = await searchParams;
  const user = await requireChatGPTUser(`/portal/receipt?id=${encodeURIComponent(id)}`);
  let item = null;
  let failed = false;
  try {
    item = await ownedReceipt(user.userId, id);
  } catch {
    failed = true;
  }
  return (
    <main className="receipt-page">
      <header>
        <ProvisionalMark />
        <a href="/portal#contributions">Kthehu te kontributet</a>
      </header>
      <section className="receipt-document">
        <span className="section-kicker">DOKUMENT QA · PA PAGESË REALE</span>
        <h1>
          {item ? "Regjistri i kontributit" : failed ? "Dokumenti nuk u ngarkua." : "Dokumenti nuk u gjet."}
        </h1>
        {item ? (
          <>
            <pre>{receiptText(item)}</pre>
            <a
              className="button"
              href={`/api/contribution-receipt?id=${encodeURIComponent(item.id)}`}
              download
            >
              Shkarko dokumentin (.txt)
            </a>
            <p>
              Dokumenti është i hapur këtu edhe nëse shfletuesi nuk lejon shkarkimin. Pas shkarkimit,
              kontrollo dosjen Shkarkime; platforma nuk mund të konfirmojë ruajtjen në pajisje.
            </p>
          </>
        ) : (
          <p role="alert">
            {failed
              ? "Provo përsëri ose kthehu te kontributet."
              : "Kontrollo llogarinë dhe hap dokumentin nga historia jote."}
          </p>
        )}
        <a className="text-link" href="/portal#contributions">
          Kthehu në portal →
        </a>
      </section>
    </main>
  );
}
