import { OFFICIAL_LINKS } from "@/lib/official-links";
import { SafeLink as Link } from "../SafeLink";
import { OfficialLink } from "./OfficialLink";

/** Where the photograph comes from and the licence that lets it be shown, with its author named. */
const PHOTO_SOURCE = "https://commons.wikimedia.org/wiki/File:Albin_Kurti_2024.jpg";
const PHOTO_LICENCE = "https://creativecommons.org/licenses/by/4.0/";

/**
 * How the movement began: the only documentary photograph of the site and the words written on the wall
 * in Prishtina. The home page shows the short form, which leads to the whole one on /levizja. The
 * photograph is shown as it is, uncut and uncoloured, and its credit always stands under it.
 */
export function MovementStory({ whole = false }: { whole?: boolean }) {
  return (
    <section id="rreth-levizjes" className="vs-section vs-story" aria-labelledby="rreth-levizjes-title">
      <div className="vs-inner vs-story-grid">
        <figure className="vs-story-photo">
          <img
            src="/photos/albin-kurti-2024.jpg"
            width={960}
            height={640}
            alt="Albin Kurti gjatë një takimi në Komisionin Evropian, më 4 dhjetor 2024."
            loading="lazy"
            decoding="async"
          />
          <figcaption>
            <strong>Albin Kurti</strong>
            <OfficialLink className="vs-link" href={OFFICIAL_LINKS.internalOrganisation}>
              Kryetar i Lëvizjes VETËVENDOSJE!
            </OfficialLink>
            <small>
              <a href={PHOTO_SOURCE} target="_blank" rel="noreferrer">
                © European Union, 2024 / EC, Photo: Xavier Lejeune
                <span className="sr-only"> (burimi i fotografisë, hapet në skedë të re)</span>
              </a>{" "}
              ·{" "}
              <a href={PHOTO_LICENCE} target="_blank" rel="noreferrer">
                CC BY 4.0
                <span className="sr-only"> (licenca, hapet në skedë të re)</span>
              </a>
            </small>
          </figcaption>
        </figure>
        <div className="vs-story-copy">
          <h2 id="rreth-levizjes-title">Nga aktivizmi qytetar te organizimi politik.</h2>
          <figure className="vs-story-wall">
            <blockquote>“Jo negociata{"\u00a0"}– Vetëvendosje!”</blockquote>
            <figcaption>
              <time dateTime="2005-06-12">12 qershor 2005</time>, në muret pranë selisë së UNMIK-ut në
              Prishtinë. Lëvizja e shënon këtë ditë si fillimin e saj.
            </figcaption>
          </figure>
          {whole ? (
            <>
              <p>
                Lëvizja VETËVENDOSJE! e ka zanafillën te Rrjeti i Aksionit për Kosovën (KAN). Vetëvendosja,
                barazia dhe drejtësia sociale janë ndër parimet që ajo paraqet në historikun dhe programin e
                saj.
              </p>
              <OfficialLink className="text-link" href={OFFICIAL_LINKS.internalOrganisation}>
                Organizimi i brendshëm
              </OfficialLink>
            </>
          ) : (
            <Link className="text-link" href="/levizja#rreth-levizjes">
              Historiku dhe organizimi <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
