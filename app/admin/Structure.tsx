"use client";

import { STATUTORY_STRUCTURE } from "@/lib/organization";
import { formatNumber } from "@/lib/format";
import type { OrganizationUnitRow } from "./adminTypes";
import { EmptyState, Figure, Notice, SectionHead, ShellIcon } from "./AdminUi";

/** A unit's active members and waiting applications, as two chips whose words say what each total is. */
function UnitCounts({ unit }: { unit: Pick<OrganizationUnitRow, "member_count" | "pending_count"> }) {
  const members = Number(unit.member_count) || 0;
  const pending = Number(unit.pending_count) || 0;
  return (
    <ul className="unit-counts">
      <li>
        <ShellIcon name="users" size={12} />
        {formatNumber(members)} anëtarë aktivë
      </li>
      <li>
        <ShellIcon name="clipboard" size={12} />
        {formatNumber(pending)} aplikime në pritje
      </li>
    </ul>
  );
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
        <Figure
          label="Anëtarë aktivë"
          icon="users"
          value={formatNumber(Number(activeMembers))}
          note={scopeLabel}
        />
        <Figure
          label="Aplikime në pritje"
          icon="clipboard"
          value={formatNumber(Number(pending))}
          note="Brenda kësaj fushe"
        />
        <Figure
          label="Qendra"
          icon="structure"
          value={formatNumber(centers.length)}
          note="Shtresa komunale"
        />
        <Figure
          label="Pika"
          icon="pin"
          value={formatNumber(points.length)}
          note="Emra provizorë në regjistrin QA"
        />
      </section>

      <Notice title="Emrat e Pikave janë provizorë.">
        Para përdorimit real ata zëvendësohen nga regjistri i autorizuar i organizatës. Çdo audiencë, ngjarje
        dhe njoftim ruan njësinë që synon.
      </Notice>

      <section className="admin-section">
        <SectionHead
          title="Pema organizative"
          icon="structure"
          note="Niveli kombëtar, Qendrat komunale dhe Pikat lokale brenda fushës së rolit."
        />
        {national && (
          <div className="structure-national">
            <div>
              <strong>{national.name || "Niveli kombëtar"}</strong>
              <small>Këshilli i Përgjithshëm, Kryesia dhe Sekretariati i Përgjithshëm</small>
            </div>
            <UnitCounts unit={national} />
          </div>
        )}
        {centers.length ? (
          <ul className="structure-centers">
            {centers.map((center) => {
              const own = points.filter((point) => point.parent_id === center.id);
              return (
                <li key={center.id} className="admin-panel">
                  <header className="center-head">
                    <span className="section-icon">
                      <ShellIcon name="pin" size={18} />
                    </span>
                    <div>
                      <h3>{center.name}</h3>
                      <UnitCounts unit={center} />
                    </div>
                  </header>
                  {own.length ? (
                    <ul className="structure-points" aria-label={`Pikat e ${center.name}`}>
                      {own.map((point) => (
                        <li key={point.id}>
                          <strong>{point.name}</strong>
                          <UnitCounts unit={point} />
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
          <EmptyState art="qendra" title="Asnjë Qendër brenda fushës së këtij roli.">
            <p>Caktimi i Qendrave bëhet në server, nga administratori i sistemit.</p>
          </EmptyState>
        )}
      </section>

      <section className="admin-section">
        <SectionHead
          title="Organet sipas statutit publik"
          icon="document"
          note="Rolet e konsolës (koordinim, financa, privatësi, auditim) janë leje teknike, jo tituj statutorë."
        />
        <div className="structure-statute">
          {STATUTORY_STRUCTURE.map((level) => (
            <article key={level.level} className="admin-panel">
              <h3>{level.level}</h3>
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
