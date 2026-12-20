import { OFFICIAL_LINKS } from "@/lib/official-links";
import { SafeLink } from "../SafeLink";
import { OfficialLink } from "./OfficialLink";

export function MovementProfile({ detailed = false }: { detailed?: boolean }) {
  return (
    <section id="rreth-levizjes" aria-labelledby="profile-title" className="vs-section movement-profile">
      <div className="vs-inner movement-story">
        <figure>
          <img src="/photos/kurti.jpg" width={960} height={640} loading="lazy" decoding="async"
            alt="Albin Kurti gjatë një takimi në Komisionin Evropian, më 4 dhjetor 2024." />
          <figcaption>
            <strong>Albin Kurti</strong>
            <OfficialLink href={OFFICIAL_LINKS.leadership}>Kryetar i Lëvizjes VETËVENDOSJE!</OfficialLink>
            <small>
              <a href="https://commons.wikimedia.org/wiki/File:Albin_Kurti_2024.jpg" rel="noreferrer">
                © European Union, 2024 / EC, Photo: Xavier Lejeune
              </a>{" · "}
              <a href="https://creativecommons.org/licenses/by/4.0/" rel="noreferrer">CC BY 4.0</a>
            </small>
          </figcaption>
        </figure>
        <div className="movement-copy">
          <span className="section-kicker">RRETH LËVIZJES</span>
          <h2 id="profile-title">Nga aktivizmi qytetar te organizimi politik</h2>
          <p>
            Lëvizja VETËVENDOSJE! e ka zanafillën te Rrjeti i Aksionit për Kosovën (KAN).
            Më 12 qershor 2005, në muret pranë selisë së UNMIK-ut në Prishtinë u shkrua
            parulla “Jo negociata – Vetëvendosje!”. Lëvizja e shënon këtë ditë si fillimin e saj.
          </p>
          <p>
            Vetëvendosja, barazia dhe drejtësia sociale janë ndër parimet që Lëvizja paraqet
            në historikun dhe programin e saj.
          </p>
          {detailed ? (
            <>
              <h3>Si lidhet lagjja me nivelin kombëtar?</h3>
              <p>
                Pika mbledh anëtarët e një lagjeje ose fshati. Qendra bashkon Pikat e komunës,
                ndërsa në nivel kombëtar veprojnë Këshilli i Përgjithshëm dhe Kryesia.
                Lëvizja ka Qendra edhe në mërgatë.
              </p>
              <div className="movement-sources">
                <OfficialLink href={OFFICIAL_LINKS.leadership}>Organizimi i brendshëm</OfficialLink>
                <OfficialLink href={OFFICIAL_LINKS.programme}>Programi</OfficialLink>
                <OfficialLink href={OFFICIAL_LINKS.statute}>Statuti</OfficialLink>
              </div>
            </>
          ) : (
            <SafeLink href="/levizja#rreth-levizjes" className="text-link">
              Historiku, programi dhe organizimi <span aria-hidden="true">→</span>
            </SafeLink>
          )}
        </div>
      </div>
    </section>
  );
}
