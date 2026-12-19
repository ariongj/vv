"use client";

import type { AdminRole } from "./adminTypes";
import { AuditLog } from "./AuditLog";
import { SectionHead, ShellIcon, type ShellIconName } from "./AdminUi";

const CONTROLS: Array<{ title: string; icon: ShellIconName; detail: string }> = [
  {
    title: "Seancat",
    icon: "lock",
    detail:
      "Seanca ruhet në një cookie që skriptet e faqes nuk e lexojnë. Serveri e kontrollon rolin dhe fushën e tij në çdo kërkesë, jo vetëm në hyrje.",
  },
  {
    title: "Rolet dhe fusha",
    icon: "key",
    detail:
      "Çdo rol sheh vetëm modulet e tij dhe vetëm Qendrat e caktuara. Një vendim për të dhënat e veta duhet ta marrë një person tjetër.",
  },
  {
    title: "Eksportet",
    icon: "download",
    detail:
      "Vetëm roli Financa gjeneron eksporte. Çdo eksport merr një gjurmë SHA-256 dhe regjistrohet në audit.",
  },
  {
    title: "Votimet e fshehta",
    icon: "ballot",
    detail:
      "Konsola sheh vetëm numrat për çdo alternativë, kurrë kush për çfarë votoi. Rezultatet që kërkojnë audit i liron një person tjetër.",
  },
  {
    title: "Kufijtë e kërkesave",
    icon: "clock",
    detail:
      "Listat lexohen me faqe dhe me kufi. Veprimet e shpeshta kanë kufi për orë, që një llogari e rrezikuar të mos e mbushë sistemin.",
  },
  {
    title: "Të dhënat në gjurmë",
    icon: "shield",
    detail:
      "Gjurma ruan çfarë ndodhi dhe me cilin rol, pa fjalëkalime, tokena, numra personalë ose të dhëna karte.",
  },
];

const INCIDENTS: Array<{ title: string; steps: string[] }> = [
  {
    title: "Qasje e paautorizuar",
    steps: [
      "Mbyll seancat e llogarisë së prekur dhe ndrysho fjalëkalimin.",
      "Ruaj gjurmën e auditit të periudhës para se të bësh ndryshime të tjera.",
      "Njofto përgjegjësin e sigurisë dhe dokumento çfarë u pa ose u ndryshua.",
    ],
  },
  {
    title: "Marrje e llogarisë",
    steps: [
      "Pezullo rolin administrativ të llogarisë në server.",
      "Kontrollo në audit vendimet, eksportet dhe njoftimet e kësaj llogarie.",
      "Rikthe vendimet e gabuara me arsye të shkruar dhe njofto personat e prekur.",
    ],
  },
  {
    title: "Abuzim me eksportet",
    steps: [
      "Gjej eksportin në audit sipas gjurmës SHA-256 dhe emrit të skedarit.",
      "Njofto përgjegjësin e privatësisë për të vlerësuar detyrimin e njoftimit.",
      "Kufizo rolin Financa derisa të sqarohet rasti.",
    ],
  },
  {
    title: "Mashtrim me pagesa",
    steps: [
      "Në këtë mjedis asnjë pagesë nuk është reale; shëno rastin si provë.",
      "Në përdorim real ndalo marrjen e kontributeve dhe njofto ofruesin e pagesave.",
    ],
  },
];

/*
 * How the console protects itself, the audit trail of the role and what to do
 * when something goes wrong. The controls are descriptions of how the system
 * works; nothing here is a switch that pretends to change it.
 */
export function Security({ role, auditQuery = "" }: { role: AdminRole; auditQuery?: string }) {
  return (
    <div className="security-view">
      <AuditLog role={role} key={auditQuery} initialQuery={auditQuery} />

      <section className="admin-section">
        <SectionHead
          title="Kontrollet e konsolës"
          icon="shield"
          note="Zbatohen në server dhe nuk ndryshohen nga këtu."
        />
        <dl className="security-controls">
          {CONTROLS.map((item) => (
            <div key={item.title} className="admin-panel">
              <dt>
                <span className="section-icon">
                  <ShellIcon name={item.icon} size={18} />
                </span>
                {item.title}
              </dt>
              <dd>{item.detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="admin-section">
        <SectionHead
          title="Procedurat e incidentit"
          icon="flag"
          note="Hapat e parë kur dyshon për një problem sigurie."
        />
        <div className="incident-procedures">
          {INCIDENTS.map((item) => (
            <details key={item.title} className="admin-panel">
              <summary>
                <ShellIcon name="alert" size={16} />
                {item.title}
              </summary>
              <ul>
                {item.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
