window.VV_SEED={
  "_note": "Fictional QA dataset shared by the mobile prototype, the web admin portal and the leadership deck. No real persons, references or amounts. Kosovo place names are used for organisational units only.",
  "organisation": {
    "national": { "id": "U-000", "name": "Kombëtare" },
    "centres": [
      { "id": "U-010", "name": "Qendra Prishtinë", "points": [
        { "id": "U-011", "name": "Pika Dardani", "members": 412, "pending": 9 },
        { "id": "U-012", "name": "Pika Ulpianë", "members": 358, "pending": 6 },
        { "id": "U-013", "name": "Pika Bregu i Diellit", "members": 291, "pending": 4 },
        { "id": "U-014", "name": "Pika Lakrishtë", "members": 187, "pending": 2 }
      ] },
      { "id": "U-020", "name": "Qendra Prizren", "points": [
        { "id": "U-021", "name": "Pika Qendër", "members": 276, "pending": 5 },
        { "id": "U-022", "name": "Pika Ortakoll", "members": 164, "pending": 3 }
      ] },
      { "id": "U-030", "name": "Qendra Pejë", "points": [
        { "id": "U-031", "name": "Pika Kapeshnicë", "members": 143, "pending": 2 },
        { "id": "U-032", "name": "Pika Fidanishte", "members": 98, "pending": 1 }
      ] },
      { "id": "U-040", "name": "Qendra Gjilan", "points": [
        { "id": "U-041", "name": "Pika Dardania", "members": 201, "pending": 3 },
        { "id": "U-042", "name": "Pika Zabeli", "members": 122, "pending": 2 }
      ] },
      { "id": "U-050", "name": "Qendra Mitrovicë", "points": [
        { "id": "U-051", "name": "Pika Qendër", "members": 156, "pending": 4 }
      ] }
    ]
  },
  "staff": [
    { "id": "S-01", "name": "Blerta Krasniqi", "role": "Sekretare organizative", "scope": "U-010", "roles": ["review", "events", "comms"] },
    { "id": "S-02", "name": "Driton Berisha", "role": "Shqyrtues", "scope": "U-011", "roles": ["review"] },
    { "id": "S-03", "name": "Vjosa Hoxha", "role": "Auditore e rezultateve", "scope": "U-000", "roles": ["audit"] },
    { "id": "S-04", "name": "Fatos Gashi", "role": "Redaktor CMS", "scope": "U-010", "roles": ["cms"] },
    { "id": "S-05", "name": "Liridona Shala", "role": "Sekretare organizative", "scope": "U-020", "roles": ["review", "events", "comms", "polls"] },
    { "id": "S-06", "name": "Arben Morina", "role": "Administrator i organizimit", "scope": "U-000", "roles": ["org"] },
    { "id": "S-07", "name": "Njomza Rexhepi", "role": "Përgjegjëse e privatësisë", "scope": "U-000", "roles": ["privacy"] },
    { "id": "S-08", "name": "Valon Kastrati", "role": "Financa", "scope": "U-000", "roles": ["finance"] }
  ],
  "privacyRequests": [
    { "id": "VV-PRV-208", "type": "Qasje", "member": "VV-M-11207", "unit": "U-012", "status": "recorded", "opened": "2026-09-15T08:31:00Z", "deadline": "2026-10-15", "description": "Kopje e të gjitha të dhënave personale që ruhen për llogarinë time." },
    { "id": "VV-PRV-207", "type": "Korrigjim", "member": "VV-M-10442", "unit": "U-011", "status": "assigned", "opened": "2026-09-11T14:02:00Z", "deadline": "2026-10-11", "assignee": "S-07", "description": "Data e lindjes është regjistruar gabim: 1991 në vend të 1990." },
    { "id": "VV-PRV-206", "type": "Kundërshtim", "member": "VV-M-09318", "unit": "U-021", "status": "assigned", "opened": "2026-09-08T10:45:00Z", "deadline": "2026-10-08", "assignee": "S-07", "description": "Nuk dua të kontaktohem me SMS për ngjarje." },
    { "id": "VV-PRV-204", "type": "Fshirje", "member": "VV-M-08871", "unit": "U-013", "status": "restricted", "opened": "2026-09-02T09:10:00Z", "deadline": "2026-10-02", "closed": "2026-09-10T11:00:00Z", "assignee": "S-07", "description": "Fshirje e plotë e llogarisë dhe e të dhënave.", "outcome": "Llogaria u mbyll dhe të dhënat e profilit u fshinë. Regjistrimet e pjesëmarrjes në votime ruhen anonimisht sipas rregullores së brendshme; anëtari u njoftua për afatin e ruajtjes." },
    { "id": "VV-PRV-201", "type": "Kundërshtim", "member": "VV-M-07555", "unit": "U-011", "status": "completed", "opened": "2026-08-20T16:20:00Z", "deadline": "2026-09-19", "closed": "2026-09-01T09:42:00Z", "assignee": "S-07", "description": "Kundërshtim ndaj kanaleve të jashtme.", "outcome": "Email, SMS dhe telefoni u çaktivizuan; njoftimet mbeten vetëm brenda aplikacionit." }
  ],
  "finance": {
    "ytdSimulated": 18420,
    "contributors": 950,
    "zeroShare": 61,
    "byCadence": [["Pa kontribut", 1458], ["Mujor", 640], ["Vjetor", 214], ["Njëherësh", 96]],
    "byCentre": [["Prishtinë", 9120], ["Prizren", 3610], ["Gjilan", 2380], ["Pejë", 1990], ["Mitrovicë", 1320]],
    "recent": [
      { "id": "T-9931", "when": "2026-09-16T07:12:00Z", "member": "VV-M-11002", "unit": "U-011", "amount": 12, "cadence": "Mujor" },
      { "id": "T-9930", "when": "2026-09-15T18:40:00Z", "member": "VV-M-10871", "unit": "U-021", "amount": 5, "cadence": "Mujor" },
      { "id": "T-9929", "when": "2026-09-15T12:05:00Z", "member": "VV-M-09644", "unit": "U-012", "amount": 50, "cadence": "Njëherësh" },
      { "id": "T-9928", "when": "2026-09-14T09:22:00Z", "member": "VV-M-10120", "unit": "U-041", "amount": 20, "cadence": "Mujor" },
      { "id": "T-9927", "when": "2026-09-13T20:15:00Z", "member": "VV-M-08402", "unit": "U-031", "amount": 60, "cadence": "Vjetor" }
    ],
    "exports": [
      { "id": "X-14", "when": "2026-09-10T10:05:00Z", "by": "S-08", "dataset": "Kontributet sipas qendrës · T3 2026", "reason": "Raport tremujor për bordin financiar", "recipient": "Bordi financiar" }
    ]
  },
  "applications": [
    { "ref": "VV-APL-24815", "name": "Arta Kelmendi", "unit": "U-011", "status": "pending", "submitted": "2026-09-14T10:12:00Z", "days": 3 },
    { "ref": "VV-APL-24811", "name": "Besnik Rama", "unit": "U-012", "status": "pending", "submitted": "2026-09-13T16:40:00Z", "days": 4 },
    { "ref": "VV-APL-24808", "name": "Dafina Zeqiri", "unit": "U-011", "status": "info", "submitted": "2026-09-12T09:05:00Z", "days": 5, "reason": "Pika e zgjedhur nuk përputhet me adresën e deklaruar." },
    { "ref": "VV-APL-24802", "name": "Egzon Bytyqi", "unit": "U-013", "status": "pending", "submitted": "2026-09-11T14:22:00Z", "days": 6 },
    { "ref": "VV-APL-24797", "name": "Fjolla Musliu", "unit": "U-014", "status": "approved", "submitted": "2026-09-10T11:30:00Z", "decided": "2026-09-15T08:44:00Z", "by": "S-02" },
    { "ref": "VV-APL-24790", "name": "Granit Sylejmani", "unit": "U-012", "status": "declined", "submitted": "2026-09-09T13:15:00Z", "decided": "2026-09-14T15:02:00Z", "by": "S-01", "reason": "Anëtarësim aktiv ekzistues në një qendër tjetër; kërkohet transferim, jo aplikim i ri." },
    { "ref": "VV-APL-24786", "name": "Hana Berisha", "unit": "U-011", "status": "pending", "submitted": "2026-09-08T17:50:00Z", "days": 9 },
    { "ref": "VV-APL-24780", "name": "Ilir Krasniqi", "unit": "U-013", "status": "approved", "submitted": "2026-09-07T10:00:00Z", "decided": "2026-09-12T09:31:00Z", "by": "S-02" }
  ],
  "events": [
    { "id": "E-301", "title": "Takim i Pikës Dardani", "date": "2026-09-18T18:00:00+02:00", "place": "Salla e Pikës, Dardania", "unit": "U-011", "capacity": 60, "going": 47, "waitlist": 3, "status": "published" },
    { "id": "E-302", "title": "Kuvendi i Qendrës Prishtinë", "date": "2026-09-26T11:00:00+02:00", "place": "Qendra Prishtinë", "unit": "U-010", "capacity": 250, "going": 183, "waitlist": 0, "status": "published" },
    { "id": "E-303", "title": "Fushatë informuese, lagjja Dardania", "date": "2026-10-03T10:00:00+02:00", "place": "Sheshi Dardania", "unit": "U-011", "capacity": 40, "going": 22, "waitlist": 0, "status": "published" },
    { "id": "E-304", "title": "Trajnim për shqyrtuesit", "date": "2026-10-09T17:00:00+02:00", "place": "Online", "unit": "U-000", "capacity": 80, "going": 0, "waitlist": 0, "status": "draft" }
  ],
  "polls": [
    { "id": "P-118", "title": "Prioritetet e lagjes për 2027", "unit": "U-011", "phase": "released", "opened": "2026-09-01", "closed": "2026-09-08", "eligible": 412, "cast": 268, "creator": "S-01", "auditor": "S-03", "released": "2026-09-09" },
    { "id": "P-121", "title": "Kalendari i kuvendeve 2027", "unit": "U-010", "phase": "open", "opened": "2026-09-12", "closes": "2026-09-22T20:00:00+02:00", "eligible": 1248, "cast": 611, "creator": "S-01" },
    { "id": "P-122", "title": "Emri i fushatës vjeshtore", "unit": "U-020", "phase": "closed", "opened": "2026-09-05", "closed": "2026-09-15", "eligible": 440, "cast": 302, "creator": "S-05", "auditPending": true },
    { "id": "P-123", "title": "Orari i takimeve të pikës", "unit": "U-012", "phase": "scheduled", "opens": "2026-09-20T09:00:00+02:00", "eligible": 358, "cast": 0, "creator": "S-01" }
  ],
  "articles": [
    { "id": "C-88", "title": "Takimet e hapura të shtatorit në Qendrën Prishtinë", "kind": "Njoftim", "scope": "U-010", "version": 3, "published": "2026-09-12T10:24:00+02:00", "state": "published", "author": "S-04", "draft": true },
    { "id": "C-87", "title": "Rezultati i konsultimit për prioritetet e lagjes", "kind": "Vendim", "scope": "U-011", "version": 1, "published": "2026-09-09T16:05:00+02:00", "state": "published", "author": "S-01" },
    { "id": "C-86", "title": "Si funksionon aktivizimi i anëtarësimit ekzistues", "kind": "Njoftim", "scope": "U-000", "version": 2, "published": "2026-09-04T09:12:00+02:00", "state": "published", "author": "S-04" },
    { "id": "C-89", "title": "Udhëzues për kuvendin e 26 shtatorit", "kind": "Udhëzues", "scope": "U-010", "version": 0, "state": "draft", "author": "S-04" }
  ],
  "broadcasts": [
    { "id": "B-51", "title": "Kujtesë: konsultimi mbyllet më 22 shtator", "scope": "U-010", "recipients": 1248, "state": "scheduled", "when": "2026-09-21T18:00:00+02:00" },
    { "id": "B-50", "title": "Rendi i ditës · Takimi i Pikës Dardani", "scope": "U-011", "recipients": 412, "state": "sent", "when": "2026-09-16T09:00:00+02:00", "delivered": 398, "read": 241 },
    { "id": "B-49", "title": "Rezultati i konsultimit u lëshua", "scope": "U-011", "recipients": 412, "state": "sent", "when": "2026-09-09T16:10:00+02:00", "delivered": 405, "read": 322 }
  ],
  "audit": [
    { "t": "2026-09-16T09:00:04Z", "actor": "S-01", "action": "broadcast.publish", "object": "B-50", "scope": "U-011", "detail": "Publikuar për 412 marrës; numri llogaritur nga serveri 08:59:58" },
    { "t": "2026-09-15T08:44:12Z", "actor": "S-02", "action": "application.approve", "object": "VV-APL-24797", "scope": "U-014", "detail": "pending → approved; arsye publike: —" },
    { "t": "2026-09-14T15:02:41Z", "actor": "S-01", "action": "application.decline", "object": "VV-APL-24790", "scope": "U-012", "detail": "pending → declined; arsye publike e regjistruar" },
    { "t": "2026-09-11T14:30:19Z", "actor": "S-07", "action": "privacy.assign", "object": "VV-PRV-207", "scope": "U-011", "detail": "recorded → assigned; afati 2026-10-11" },
    { "t": "2026-09-10T11:00:52Z", "actor": "S-07", "action": "privacy.restrict", "object": "VV-PRV-204", "scope": "U-013", "detail": "assigned → restricted; arsyeja e ruajtjes u regjistrua dhe iu komunikua anëtarit" },
    { "t": "2026-09-10T10:05:33Z", "actor": "S-08", "action": "finance.export", "object": "X-14", "scope": "U-000", "detail": "Eksport i kontrolluar: Kontributet sipas qendrës · T3 2026; marrësi Bordi financiar; arsyeja e regjistruar" },
    { "t": "2026-09-09T08:12:40Z", "actor": "S-01", "action": "finance.export", "object": "kontributet", "scope": "U-010", "detail": "REFUZUAR nga serveri: roli nuk ka aftësinë 'finance'" },
    { "t": "2026-09-12T10:24:00Z", "actor": "S-04", "action": "cms.publish", "object": "C-88", "scope": "U-010", "detail": "Versioni 3 u botua; versioni 2 mbetet i pandryshueshëm" },
    { "t": "2026-09-12T09:31:07Z", "actor": "S-02", "action": "application.approve", "object": "VV-APL-24780", "scope": "U-013", "detail": "pending → approved" },
    { "t": "2026-09-12T08:15:22Z", "actor": "S-01", "action": "poll.open", "object": "P-121", "scope": "U-010", "detail": "Audienca u ngri: 1248 të drejtë" },
    { "t": "2026-09-09T16:05:30Z", "actor": "S-03", "action": "poll.release", "object": "P-118", "scope": "U-011", "detail": "Lëshim i pavarur; krijuesi S-01 ≠ lëshuesi S-03" },
    { "t": "2026-09-09T14:50:11Z", "actor": "S-01", "action": "poll.release", "object": "P-118", "scope": "U-011", "detail": "REFUZUAR nga serveri: krijuesi nuk mund të lëshojë rezultatin e vet" },
    { "t": "2026-09-08T20:00:00Z", "actor": "system", "action": "poll.close", "object": "P-118", "scope": "U-011", "detail": "Mbyllur sipas kohës së serverit" },
    { "t": "2026-09-05T11:20:45Z", "actor": "S-06", "action": "org.assign", "object": "S-02", "scope": "U-011", "detail": "Roli 'review' u caktua për njësinë U-011" }
  ],
  "reports": {
    "membersByCentre": [["Prishtinë", 1248], ["Prizren", 440], ["Gjilan", 323], ["Mitrovicë", 156], ["Pejë", 241]],
    "applicationsLast8Weeks": [14, 19, 11, 23, 17, 26, 21, 24],
    "decisionsLast8Weeks": { "approved": [11, 15, 9, 18, 14, 20, 17, 19], "declined": [2, 1, 1, 3, 2, 2, 1, 2], "info": [1, 3, 1, 2, 1, 4, 3, 3] },
    "medianReviewDays": 4.2,
    "pollTurnout": [["P-118", 65], ["P-122", 69], ["P-121", 49]]
  }
}
;
