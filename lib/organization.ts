export type OrganizationUnitType = "national" | "center" | "point";

export type OrganizationUnit = {
  id: string;
  parentId: string | null;
  type: OrganizationUnitType;
  name: string;
  municipality: string | null;
  demoOnly: boolean;
  order: number;
};

type CenterDefinition = {
  id: string;
  municipality: string;
  points: Array<{ id: string; name: string }>;
};

// The municipal center names mirror the public center layer. The neighborhood
// points are deliberately marked as illustrative until an authorized internal
// registry is imported; they must not be presented as verified party offices.
export const DEMO_CENTERS: CenterDefinition[] = [
  {
    id: "center-prishtina",
    municipality: "Prishtinë",
    points: [
      { id: "point-prishtina-dardani", name: "Pika Dardani" },
      { id: "point-prishtina-kodra-e-trimave", name: "Pika Kodra e Trimave" },
      { id: "point-prishtina-hajvali", name: "Pika Hajvali" },
    ],
  },
  {
    id: "center-prizren",
    municipality: "Prizren",
    points: [
      { id: "point-prizren-qender", name: "Pika Qendër" },
      { id: "point-prizren-bazhdarhane", name: "Pika Bazhdarhane" },
      { id: "point-prizren-ortakoll", name: "Pika Ortakoll" },
    ],
  },
  {
    id: "center-gjilan",
    municipality: "Gjilan",
    points: [
      { id: "point-gjilan-qender", name: "Pika Qendër" },
      { id: "point-gjilan-dardani", name: "Pika Dardani" },
      { id: "point-gjilan-arberi", name: "Pika Arbëri" },
    ],
  },
  {
    id: "center-ferizaj",
    municipality: "Ferizaj",
    points: [
      { id: "point-ferizaj-qender", name: "Pika Qendër" },
      { id: "point-ferizaj-talinoc", name: "Pika Talinoc" },
      { id: "point-ferizaj-varosh", name: "Pika Varosh" },
    ],
  },
  {
    id: "center-peje",
    municipality: "Pejë",
    points: [
      { id: "point-peje-qender", name: "Pika Qendër" },
      { id: "point-peje-dardania", name: "Pika Dardania" },
      { id: "point-peje-kapeshnice", name: "Pika Kapeshnicë" },
    ],
  },
  {
    id: "center-gjakove",
    municipality: "Gjakovë",
    points: [
      { id: "point-gjakove-qender", name: "Pika Qendër" },
      { id: "point-gjakove-cabrat", name: "Pika Çabrat" },
      { id: "point-gjakove-orize", name: "Pika Orize" },
    ],
  },
  {
    id: "center-mitrovice",
    municipality: "Mitrovicë",
    points: [
      { id: "point-mitrovice-qender", name: "Pika Qendër" },
      { id: "point-mitrovice-shipol", name: "Pika Shipol" },
      { id: "point-mitrovice-tavnik", name: "Pika Tavnik" },
    ],
  },
  {
    id: "center-fushe-kosove",
    municipality: "Fushë Kosovë",
    points: [
      { id: "point-fushe-kosove-qender", name: "Pika Qendër" },
      { id: "point-fushe-kosove-bresje", name: "Pika Bresje" },
      { id: "point-fushe-kosove-miradi", name: "Pika Miradi" },
    ],
  },
];

export const DEMO_ORGANIZATION_UNITS: OrganizationUnit[] = [
  {
    id: "national",
    parentId: null,
    type: "national",
    name: "Niveli kombëtar",
    municipality: null,
    demoOnly: false,
    order: 0,
  },
  ...DEMO_CENTERS.flatMap((center, centerIndex) => [
    {
      id: center.id,
      parentId: "national",
      type: "center" as const,
      name: `Qendra ${center.municipality}`,
      municipality: center.municipality,
      demoOnly: false,
      order: (centerIndex + 1) * 100,
    },
    ...center.points.map((point, pointIndex) => ({
      id: point.id,
      parentId: center.id,
      type: "point" as const,
      name: point.name,
      municipality: center.municipality,
      demoOnly: true,
      order: (centerIndex + 1) * 100 + pointIndex + 1,
    })),
  ]),
];

export function centerForMunicipality(municipality: string) {
  return DEMO_CENTERS.find((center) => center.municipality === municipality) ?? null;
}

export function organizationUnit(unitId: string) {
  return DEMO_ORGANIZATION_UNITS.find((unit) => unit.id === unitId) ?? null;
}

export function pointsForMunicipality(municipality: string) {
  return centerForMunicipality(municipality)?.points ?? [];
}

export const STATUTORY_STRUCTURE = [
  {
    level: "Niveli I · Pika",
    bodies: ["Këshilli i Pikës", "Kryesia e Pikës"],
    leadership: ["Kryetari i Pikës", "Nënkryetari i Pikës", "Delegatët në Këshillin e Qendrës"],
  },
  {
    level: "Niveli II · Qendra",
    bodies: ["Këshilli i Qendrës", "Kryesia e Qendrës · 9–15 anëtarë", "Sekretariati i Qendrës"],
    leadership: [
      "Kryetari i Qendrës",
      "Dy nënkryetarë",
      "Sekretari Organizativ",
      "Financa",
      "Organizimi i aktiviteteve",
      "Media dhe komunikimi",
      "Emancipimi politik",
    ],
  },
  {
    level: "Niveli III · Kombëtar",
    bodies: [
      "Këshilli i Përgjithshëm",
      "Kryesia · 23 anëtarë",
      "Sekretariati i Përgjithshëm",
      "Komitetet dhe komisionet",
    ],
    leadership: [
      "Kryetari",
      "Dy nënkryetarë",
      "Sekretari Organizativ",
      "Marrëdhëniet ndërkombëtare",
      "Komitetet profesionale",
      "Media dhe komunikimi",
      "GVV",
      "RVV",
    ],
  },
] as const;
