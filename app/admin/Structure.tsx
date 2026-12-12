"use client";

import { STATUTORY_STRUCTURE } from "@/lib/organization";
import { formatNumber } from "@/lib/format";
import type { OrganizationUnitRow } from "./adminTypes";
import { Figure, Notice, SectionHead } from "./AdminUi";

/** "Niveli II · Qendra" names its level by position; the console shows only the name. */
function levelName(level: string) {
  return level.split("·").pop()?.trim() || level;
}

function counts(unit: Pick<OrganizationUnitRow, "member_count" | "pending_count">) {
  const members = Number(unit.member_count) || 0;
  const pending = Number(unit.pending_count) || 0;
  return `${formatNumber(members)} anëtarë aktivë · ${formatNumber(pending)} aplikime në pritje`;
}

/*
 * The organization as the server sees it for this role: the national level,
 * the Centers and their Points, with the members and waiting applications of
 * each. Below it, the bodies the public statute names for every level.
 */
export function OrganizationStructure({
  units,
  scopeLabel,
}: {
  units: OrganizationUnitRow[];
  scopeLabel: string;
}) {
  const national = units.find((unit) => unit.unit_type === "national");
  const centers = units.filter((unit) => unit.unit_type === "center");
  const points = units.filter((unit) => unit.unit_type === "point");
  const activeMembers =
    national?.member_count ?? centers.reduce((sum, row) => sum + (Number(row.member_count) || 0), 0);
  const pending =
    national?.pending_count ?? centers.reduce((sum, row) => sum + (Number(row.pending_count) || 0), 0);

  return (
    <div className="structure-view">
      <section className="figure-row" aria-label="Përmbledhja e strukturës">
        <Figure label="Anëtarë aktivë" value={formatNumber(Number(activeMembers))} note={scopeLabel} />
        <Figure label="Aplikime në pritje" value={formatNumber(Number(pending))} note="Brenda kësaj fushe" />
        <Figure label="Qendra" value={formatNumber(centers.length)} note="Shtresa komunale" />
        <Figure label="Pika" value={formatNumber(points.length)} note="Emra provizorë në regjistrin QA" />
      </section>

      <Notice title="Emrat e Pikave janë provizorë.">
        Para përdorimit real ata zëvendësohen nga regjistri i autorizuar i organizatës. Çdo audiencë, ngjarje
        dhe njoftim ruan njësinë që synon.
      </Notice>

      <section className="admin-section">
        <SectionHead
          title="Pema organizative"
          note="Niveli kombëtar, Qendrat komunale dhe Pikat lokale brenda fushës së rolit."
        />
        {national && (
          <div className="structure-national">
            <div>
              <strong>{national.name || "Niveli kombëtar"}</strong>
              <small>Këshilli i Përgjithshëm, Kryesia dhe Sekretariati i Përgjithshëm</small>
            </div>
            <span>{counts(national)}</span>
          </div>
        )}
        {centers.length ? (
          <ul className="structure-centers">
            {centers.map((center) => {
              const own = points.filter((point) => point.parent_id === center.id);
              return (
                <li key={center.id} className="admin-panel">
                  <header>
                    <h3>{center.name}</h3>
                    <span>{counts(center)}</span>
                  </header>
                  {own.length ? (
                    <ul className="structure-points" aria-label={`Pikat e ${center.name}`}>
                      {own.map((point) => (
                        <li key={point.id}>
                          <strong>{point.name}</strong>
                          <small>{counts(point)}</small>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="structure-none">Kjo Qendër ende nuk ka Pika të regjistruara.</p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="empty-state">
            <strong>Asnjë Qendër brenda fushës së këtij roli.</strong>
            <p>Caktimi i Qendrave bëhet në server, nga administratori i sistemit.</p>
          </div>
        )}
      </section>

      <section className="admin-section">
        <SectionHead
          title="Organet sipas statutit publik"
          note="Rolet e konsolës (koordinim, financa, privatësi, auditim) janë leje teknike, jo tituj statutorë."
        />
        <div className="structure-statute">
          {STATUTORY_STRUCTURE.map((level) => (
            <article key={level.level} className="admin-panel">
              <h3>{levelName(level.level)}</h3>
              <h4>Organet</h4>
              <ul>
                {level.bodies.map((body) => (
                  <li key={body}>{body}</li>
                ))}
              </ul>
              <h4>Udhëheqja dhe përgjegjësitë</h4>
              <ul>
                {level.leadership.map((role) => (
                  <li key={role}>{role}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
