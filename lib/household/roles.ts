/**
 * Membres du foyer : rôle dans la famille (papa, maman, autre) et domaines
 * autorisés (interrupteurs on/off). La base applique les mêmes règles (RLS,
 * migration 0018) : l'interface ne fait que les refléter.
 */

export const MAX_HOUSEHOLD_MEMBERS = 8;

export const AREAS = {
  suivi: { label: "Suivi du bébé", detail: "Repas, sommeil, couches, croissance, profil du bébé" },
  sante: { label: "Santé et documents", detail: "Dossier de santé, ordonnances, analyses, radios, carte mutuelle" },
  calendrier: { label: "Calendrier et rappels", detail: "Rendez-vous et rappels" },
  stocks: { label: "Stocks et courses", detail: "Couches, lait, liste de courses" },
  budget: { label: "Budget et dépenses", detail: "Budget mensuel et dépenses" },
  taches: { label: "Tâches partagées", detail: "Liste des tâches du foyer" },
  gestion: { label: "Gérer le foyer", detail: "Inviter, retirer un membre, régler les droits des autres" },
} as const;
export type Area = keyof typeof AREAS;
export const AREA_KEYS = Object.keys(AREAS) as Area[];
export const isArea = (v: unknown): v is Area => typeof v === "string" && Object.hasOwn(AREAS, v);

/** Rôles dans la famille (mêmes valeurs que household_relations() en base, migration 0019). */
export const RELATIONS = {
  papa: "Papa",
  maman: "Maman",
  beau_parent: "Beau-parent",
  grand_mere: "Grand-mère",
  grand_pere: "Grand-père",
  tante: "Tante",
  oncle: "Oncle",
  frere_soeur: "Frère / sœur",
  marraine: "Marraine",
  parrain: "Parrain",
  nounou: "Nounou / assistante maternelle",
  baby_sitter: "Baby-sitter",
  ami: "Ami(e) de la famille",
  autre: "Autre",
} as const;
export type Relation = keyof typeof RELATIONS;
export const RELATION_KEYS = Object.keys(RELATIONS) as [Relation, ...Relation[]];
export const isRelation = (v: unknown): v is Relation => typeof v === "string" && Object.hasOwn(RELATIONS, v);

/** Groupes de la liste déroulante. */
export const RELATION_GROUPS: { label: string; relations: Relation[] }[] = [
  { label: "Parents", relations: ["papa", "maman", "beau_parent"] },
  { label: "Famille", relations: ["grand_mere", "grand_pere", "tante", "oncle", "frere_soeur", "marraine", "parrain"] },
  { label: "Garde de l'enfant", relations: ["nounou", "baby_sitter"] },
  { label: "Autres", relations: ["ami", "autre"] },
];

const PARENT_RELATIONS: readonly Relation[] = ["papa", "maman", "beau_parent"];

/** Droits proposés à l'invitation (mêmes valeurs que household_default_permissions en base). */
export function defaultAreas(relation: Relation | null): Area[] {
  return relation === null || PARENT_RELATIONS.includes(relation)
    ? ["suivi", "sante", "calendrier", "stocks", "budget", "taches"]
    : ["suivi", "calendrier", "stocks", "taches"];
}

type MemberLike = { role: string; relation?: string | null; relation_label?: string | null; permissions?: string[] | null };

/** Domaines ouverts à un membre : le créateur du foyer a toujours tout. */
export function memberAreas(m: MemberLike): Set<Area> {
  if (m.role === "owner") return new Set(AREA_KEYS);
  return new Set((m.permissions ?? []).filter(isArea));
}

/** « Papa », « Grand-mère », « Nounou / assistante maternelle », « Voisine » (autre précisé), ou « Rôle à préciser ». */
export function relationLabel(m: MemberLike): string {
  if (m.relation === "autre") return m.relation_label?.trim() || RELATIONS.autre;
  if (isRelation(m.relation)) return RELATIONS[m.relation];
  return "Rôle à préciser";
}

/** Rubrique de l'application → domaine nécessaire (les rubriques absentes sont ouvertes à tous). */
export const ROUTE_AREAS: { prefix: string; area: Area }[] = [
  { prefix: "/suivi", area: "suivi" },
  { prefix: "/statistiques", area: "suivi" },
  { prefix: "/bebe", area: "suivi" },
  { prefix: "/sante", area: "sante" },
  { prefix: "/calendrier", area: "calendrier" },
  { prefix: "/stocks", area: "stocks" },
  { prefix: "/budget", area: "budget" },
];

export function areaForPath(pathname: string): Area | null {
  return ROUTE_AREAS.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`))?.area ?? null;
}
