export const publicContent = {
  sq: {
    // The pages of the public site, in the header, the phone menu and the footer.
    nav: [
      { label: "Lëvizja", href: "/levizja" },
      { label: "Qendrat", href: "/qendrat" },
      { label: "Ngjarjet", href: "/ngjarjet" },
      { label: "Njoftime", href: "/njoftime" },
      { label: "Përfshihu", href: "/perfshihu" },
    ] as const,
    steps: [
      [
        "Hap llogarinë",
        "Emri, një adresë testimi, një fjalëkalim dhe komuna. Krijimi i llogarisë nuk e dorëzon aplikimin.",
      ],
      [
        "Plotëso aplikimin",
        "Zgjidh Qendrën dhe Pikën, plotëso të dhënat dhe kontrollo deklaratat. Asgjë nuk dorëzohet pa e rishikuar ti.",
      ],
      [
        "Shqyrtimi nga Qendra",
        "Ekipi i Qendrës e shqyrton kërkesën. Përgjigjen dhe kërkesat për sqarim i gjen në portal.",
      ],
      [
        "Përdor portalin",
        "Ndiq ecurinë, njoftimet dhe takimet. Pjesëmarrja varet nga statusi dhe nga e drejta për secilin aktivitet.",
      ],
    ],
    capabilities: [
      [
        "Njoftime",
        "Lexo njoftimet e ekipit; një njoftim për një takim, një votim ose një kërkesë të çon drejt te ajo.",
      ],
      [
        "Ngjarje",
        "Gjej takimet lokale e kombëtare në listë ose në pamjen Kalendari, shiko sa vende kanë mbetur dhe regjistrohu ose hyr në listën e pritjes.",
      ],
      ["Ide dhe propozime", "Me anëtarësi aktive, paraqit një propozim dhe ndiq statusin e shqyrtimit."],
      [
        "Vullnetarizëm",
        "Shiko mundësitë shembull dhe shëno interesin si anëtar aktiv; ruhet vetëm interesi yt.",
      ],
      [
        "Privatësi",
        "Shiko të dhënat që ruhen për ty dhe zgjidh kanalet ku pranon njoftime. Kërkesat për të dhënat i bën dhe i ndjek te Kërkesat e mia.",
      ],
      ["Kontribute", "Shiko regjistrimet provuese të kontributeve vullnetare. Ky version nuk kryen pagesa."],
    ],
    faqs: [
      [
        "A është ky anëtarësim zyrtar?",
        "Ky version shërben për testim me të dhëna fiktive. Për anëtarësim zyrtar vlejnë statuti dhe procedurat e miratuara nga Lëvizja. Hapja e një llogarie këtu nuk të bën automatikisht anëtar.",
      ],
      [
        "Sa zgjat shqyrtimi?",
        "Pas dorëzimit merr një referencë. Në portal shfaqen statusi dhe përgjigjja e ekipit. Platforma nuk premton një afat të caktuar miratimi.",
      ],
      [
        "A duhet të jap kontribut për të vazhduar?",
        "Në testim mund të vazhdosh pa kontribut. 5 €, 12 € dhe 20 € janë zgjedhje vullnetare, jo klasa anëtarësimi. Statuti i publikuar, me ndryshimet e 26 dhjetorit 2021, parashikon veçmas kuotën e anëtarësimit; Lëvizja duhet ta konfirmojë tekstin para çdo përdorimi zyrtar. Këtu nuk vendoset shuma e saj dhe nuk kryhet pagesë reale.",
      ],
      [
        "Çfarë të dhënash mund të përdor në testim?",
        "Llogaritë, rolet dhe qasja në kërkesa kontrollohen nga sistemi. Megjithatë, ky është version testimi dhe nuk lejohet futja e të dhënave reale politike apo personale. Kontrollet e prodhimit kërkojnë verifikim të veçantë.",
      ],
      [
        "Si tërhiqet pëlqimi?",
        "Te Profili dhe privatësia ndryshon secilën preferencë veçmas. Një kërkesë për të dhënat e tua e paraqet te Kërkesat e mia, ku sheh edhe afatin dhe përgjigjen e ekipit. Kanalet jashtë portalit nuk dërgojnë mesazhe reale në këtë version.",
      ],
      [
        "Si anulohet një kontribut?",
        "Te Kontributet mund të ndalësh marrëveshjen provuese mujore. Ky veprim nuk ndryshon statusin e anëtarësisë. Në mjedisin QA nuk tërhiqen para.",
      ],
    ],
  },
};

export const portalData = {
  member: {
    name: "Arta Berisha",
    initials: "AB",
    number: "VV-QA-02481",
    center: "Qendra Prishtinë",
    status: "Aktive",
    joined: "14 mars 2022",
  },
  civicWeek: [
    {
      day: "Sot",
      time: "4 min",
      title: "Lexo njoftimin e qendrës",
      meta: "Njoftim · Qendra Prishtinë",
      state: "now",
    },
    {
      day: "Enj",
      time: "18:00",
      title: "Forum i hapur me qytetarë",
      meta: "Ngjarje · Prishtinë",
      state: "next",
    },
    {
      day: "Sht",
      time: "10:00",
      title: "Mirëpritje në aktivitet",
      meta: "Vullnetarizëm · 2 orë",
      state: "later",
    },
    {
      day: "Hën",
      time: "2 min",
      title: "Rishiko pëlqimet e komunikimit",
      meta: "Privatësi · Kontroll mujor",
      state: "later",
    },
  ],
  events: [
    {
      id: "event-assembly",
      date: "12 shtator",
      time: "18:00",
      title: "Forum i hapur me qytetarë",
      location: "Prishtinë · Sallë e qasshme",
      capacity: "18 vende të lira",
      format: "Fizik",
    },
    {
      id: "event-digital",
      date: "18 shtator",
      time: "17:30",
      title: "Konsultim për shërbimet digjitale",
      location: "Online · Lidhja pas regjistrimit",
      capacity: "Hapur",
      format: "Online",
    },
    {
      id: "event-center",
      date: "24 shtator",
      time: "10:00",
      title: "Takim i qendrës lokale",
      location: "Qendra Prishtinë",
      capacity: "Listë pritjeje",
      format: "Fizik",
    },
  ],
  notifications: [
    {
      type: "Qendra",
      title: "Takimi mujor i anëtarëve",
      body: "Rendi i ditës është publikuar në hapësirën e ngjarjes.",
      time: "Sot, 09:20",
      unread: true,
    },
    {
      type: "Privatësi",
      title: "Pëlqimi yt për SMS mbetet i çaktivizuar",
      body: "Asnjë mesazh SMS politik nuk do të dërgohet pa aktivizimin tënd.",
      time: "Dje, 15:42",
      unread: false,
    },
    {
      type: "Ide",
      title: "Propozimi yt kaloi në shqyrtim",
      body: "Ekipi lokal do të të njoftojë brenda portalit për hapin e radhës.",
      time: "18 gusht",
      unread: false,
    },
  ],
  contributions: [
    {
      reference: "QA-2026-0081",
      date: "05 gusht 2026",
      amount: "€12.00",
      type: "Kontribut vullnetar",
      status: "Test",
    },
    {
      reference: "QA-2026-0069",
      date: "05 korrik 2026",
      amount: "€12.00",
      type: "Kontribut vullnetar",
      status: "Test",
    },
  ],
};

export const adminData = {
  applications: [
    {
      id: "seed-app-1",
      reference: "VV-QA-2026-A81F",
      applicant: "Elira K. · QA",
      center: "Prishtinë",
      submitted: "Sot, 09:42",
      status: "Dorëzuar",
      risk: "Pa sinjale",
    },
    {
      id: "seed-app-2",
      reference: "VV-QA-2026-B17C",
      applicant: "Arben M. · QA",
      center: "Prishtinë",
      submitted: "Dje, 16:12",
      status: "Shqyrtim lokal",
      risk: "Dublikatë e mundshme",
    },
    {
      id: "seed-app-3",
      reference: "VV-QA-2026-C02D",
      applicant: "Drita H. · QA",
      center: "Fushë Kosovë",
      submitted: "18 gusht",
      status: "Informata shtesë",
      risk: "Pa sinjale",
    },
  ],
  ledger: [
    {
      ref: "QA-TX-83A1",
      person: "Anëtar QA #2481",
      date: "20.08.2026",
      amount: "€12.00",
      type: "Kontribut",
      status: "Regjistruar",
    },
    {
      ref: "QA-TX-71B9",
      person: "Anëtar QA #1730",
      date: "20.08.2026",
      amount: "€5.00",
      type: "Kontribut",
      status: "Regjistruar",
    },
    {
      ref: "QA-TX-65C2",
      person: "Anëtar QA #0914",
      date: "19.08.2026",
      amount: "€20.00",
      type: "Kontribut",
      status: "Shqyrtim",
    },
  ],
};

/** The address of a page of the public site, as the navigation names it. */
export type PublicPagePath = (typeof publicContent.sq.nav)[number]["href"];
