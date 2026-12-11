"use client";

import { FormEvent, useState } from "react";

type CapacityConfiguration = {
  target_population: number;
  import_batch_size: number;
  peak_ballot_sessions: number;
  design_status: string;
  assumptions_json: string;
  updated_at: number;
};

type PopulationCounters = {
  application_total: number;
  application_pending: number;
  demo_member_total: number;
  last_event_at: number;
  updated_at: number;
};

type DataOperation = {
  id: string;
  operation_type: string;
  status: string;
  source_label: string;
  target_rows: number;
  batch_size: number;
  processed_rows: number;
  failed_rows: number;
  dry_run: number;
  requested_by_role: string;
  created_at: number;
  updated_at: number;
  completed_at?: number | null;
};

type Props = {
  capacity: CapacityConfiguration;
  population: PopulationCounters;
  operations: DataOperation[];
  canPlan: boolean;
  busy: boolean;
  onCreatePlan: (targetRows: number, batchSize: number, sourceLabel: string) => void;
};

function number(value: number) {
  return value.toLocaleString("sq-AL");
}

export function PopulationOperations({
  capacity,
  population,
  operations,
  canPlan,
  busy,
  onCreatePlan,
}: Props) {
  const [targetRows, setTargetRows] = useState(capacity.target_population);
  const [batchSize, setBatchSize] = useState(capacity.import_batch_size);
  const [sourceLabel, setSourceLabel] = useState("Plan sintetik i kapacitetit 400K");

  function submit(event: FormEvent) {
    event.preventDefault();
    onCreatePlan(targetRows, batchSize, sourceLabel);
  }

  return (
    <div className="population-operations">
      <section className="population-hero">
        <div>
          <span>OBJEKTIVI I DIMENSIONIMIT</span>
          <h2>{number(capacity.target_population)}</h2>
          <p>
            Kapacitet teknik për rekorde. Nuk paraqet numër të verifikuar votuesish, anëtarësh ose
            mbështetësish.
          </p>
        </div>
        <div className="population-ring" aria-label="Kapaciteti i modeluar 400 mijë">
          <strong>400K</strong>
          <span>MODEL</span>
        </div>
        <dl>
          <div>
            <dt>Leximi i listës</dt>
            <dd>Keyset · 25/faqe</dd>
          </div>
          <div>
            <dt>Pako maksimale</dt>
            <dd>{number(capacity.import_batch_size)}</dd>
          </div>
          <div>
            <dt>Target i seancave</dt>
            <dd>{number(capacity.peak_ballot_sessions)}</dd>
          </div>
        </dl>
      </section>

      <section className="population-metrics">
        <article>
          <span>APLIKIME QA</span>
          <strong>{number(population.application_total)}</strong>
          <small>Agregat, jo skanim i tabelës</small>
        </article>
        <article>
          <span>NË RADHË</span>
          <strong>{number(population.application_pending)}</strong>
          <small>Për shqyrtim njerëzor</small>
        </article>
        <article>
          <span>REKORDE ANËTARËSH</span>
          <strong>{number(population.demo_member_total)}</strong>
          <small>Të dhëna testimi QA</small>
        </article>
        <article>
          <span>FRESKIA</span>
          <strong>
            {population.updated_at
              ? new Date(population.updated_at).toLocaleTimeString("sq-AL", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "—"}
          </strong>
          <small>Watermark i agregatit</small>
        </article>
      </section>

      <div className="population-grid">
        <section className="scale-controls">
          <div className="panel-heading">
            <div>
              <span>KONTROLLET E SHKALLËZIMIT</span>
              <h2>Rrugë të projektuara për 400K</h2>
            </div>
          </div>
          <div className="scale-control-list">
            <article>
              <i className="ready" />
              <div>
                <strong>Indekse sipas pyetjeve reale</strong>
                <small>Status + kohë + identifikues për aplikime, audit, votime dhe njoftime.</small>
              </div>
              <b>AKTIVE</b>
            </article>
            <article>
              <i className="ready" />
              <div>
                <strong>Faqëzim me cursor</strong>
                <small>Paneli nuk lexon ose filtron 400K rekorde në shfletues.</small>
              </div>
              <b>AKTIVE</b>
            </article>
            <article>
              <i className="ready" />
              <div>
                <strong>Agregate operative</strong>
                <small>Numëruesit e panelit përditësohen me shkrimet, pa COUNT(*) në rrugën e nxehtë.</small>
              </div>
              <b>AKTIVE</b>
            </article>
            <article>
              <i className="gate" />
              <div>
                <strong>Worker dhe radhë prodhimi</strong>
                <small>
                  Importi real kërkon objekt storage, worker me checkpoint, retry dhe dead-letter queue.
                </small>
              </div>
              <b>GATE</b>
            </article>
          </div>
        </section>

        <form className="population-plan" onSubmit={submit}>
          <span>PLAN I THATË · PA IMPORT</span>
          <h2>Modelo një operacion të madh.</h2>
          <p>Ruhet konfigurimi dhe auditi; nuk krijohen persona ose rekorde testimi në masë.</p>
          <label>
            Etiketa e burimit
            <input
              value={sourceLabel}
              maxLength={100}
              onChange={(event) => setSourceLabel(event.target.value)}
              required
            />
          </label>
          <label>
            Rreshta të synuar
            <input
              type="number"
              min="1000"
              max={capacity.target_population}
              step="1000"
              value={targetRows}
              onChange={(event) => setTargetRows(Number(event.target.value))}
              required
            />
          </label>
          <label>
            Madhësia e pakos
            <select value={batchSize} onChange={(event) => setBatchSize(Number(event.target.value))}>
              {[500, 1000, 2500, 5000].map((value) => (
                <option value={value} key={value}>
                  {number(value)}
                </option>
              ))}
            </select>
          </label>
          <button className="button" type="submit" disabled={!canPlan || busy}>
            {canPlan ? (busy ? "Duke ruajtur…" : "Ruaj planin e thatë →") : "Vetëm lexim"}
          </button>
          <small>Asnjë e dhënë nuk importohet nga ky veprim.</small>
        </form>
      </div>

      <section className="operation-history">
        <div className="panel-heading">
          <div>
            <span>OPERACIONET E TË DHËNAVE</span>
            <h2>Plane të qëndrueshme dhe të auditueshme</h2>
          </div>
        </div>
        {operations.length === 0 ? (
          <div className="empty-state">
            <strong>Ende nuk ka plane.</strong>
            <p>Krijo një plan të thatë për të provuar workflow-n pa importuar të dhëna.</p>
          </div>
        ) : (
          <div className="admin-table operation-table">
            <div className="admin-table-head">
              <span>OPERACIONI</span>
              <span>OBJEKTIVI</span>
              <span>PAKO</span>
              <span>STATUSI</span>
              <span>KRIJUAR</span>
            </div>
            {operations.map((operation) => (
              <article key={operation.id}>
                <div>
                  <strong>{operation.source_label}</strong>
                  <small>{operation.dry_run ? "Dry-run · pa të dhëna" : operation.operation_type}</small>
                </div>
                <span>{number(operation.target_rows)}</span>
                <span>{number(operation.batch_size)}</span>
                <i className="status-chip amber">{operation.status}</i>
                <span>{new Date(operation.created_at).toLocaleString("sq-AL")}</span>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="production-topology">
        <div>
          <span>TOPOLOGJIA E PRODHIMIT</span>
          <h2>Shtresa e të dhënave është e lidhur; lansimi kombëtar kërkon provë ngarkese.</h2>
          <p>
            Para përdorimit real: PostgreSQL i menaxhuar ose validim i plotë i D1, cache/rate limits, queue
            workers, storage për skedarë, backup/restore të provuar dhe monitorim me alarme.
          </p>
        </div>
        <ol>
          <li>Staging me 400K rekorde sintetike</li>
          <li>Ngarkesë ballotash pa të dhëna reale</li>
          <li>Recovery dhe rollback të provuar</li>
        </ol>
      </section>
    </div>
  );
}
