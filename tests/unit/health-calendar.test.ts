import { describe, expect, it } from "vitest";
import { dueLabel, monthGrid, reminderAt, sortTasks } from "@/lib/calendar";
import { DOC_SECTIONS, DOC_TYPES, type DocType, detectMime, docSectionOf, expiryInfo, formatBytes, isDocType } from "@/lib/health";
import { AREA_KEYS, RELATION_GROUPS, RELATION_KEYS, areaForPath, defaultAreas, memberAreas, relationLabel } from "@/lib/household/roles";
import { appointmentSchema, documentSchema, invitationSchema, medicalRecordSchema, taskSchema } from "@/lib/validation/family";

const bytes = (...v: number[]) => new Uint8Array(v);

describe("documents : type réel et échéance", () => {
  it("reconnaît PDF, JPEG, PNG, WebP par leurs premiers octets", () => {
    expect(detectMime(new TextEncoder().encode("%PDF-1.7\n"))).toBe("application/pdf");
    expect(detectMime(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(detectMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(detectMime(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
  });

  it("refuse un fichier déguisé (texte nommé .pdf, exécutable, vide)", () => {
    expect(detectMime(new TextEncoder().encode("bonjour.pdf"))).toBeNull();
    expect(detectMime(bytes(0x4d, 0x5a, 0x90, 0x00))).toBeNull();
    expect(detectMime(bytes())).toBeNull();
  });

  it("tailles et échéances", () => {
    expect([formatBytes(850), formatBytes(12_400), formatBytes(2_516_582)]).toEqual(["850 o", "12 Ko", "2,4 Mo"]);
    expect(expiryInfo(null, "2026-12-11")).toBeNull();
    expect(expiryInfo("2026-12-01", "2026-12-11")).toEqual({ label: "Expiré", tone: "low" });
    expect(expiryInfo("2026-12-12", "2026-12-11")?.label).toBe("Expire demain");
    expect(expiryInfo("2026-12-31", "2026-12-11")?.label).toBe("Expire dans 20 jours");
    expect(expiryInfo("2027-06-01", "2026-12-11")).toBeNull();
  });
});

describe("calendrier et tâches", () => {
  it("grille du mois du lundi au dimanche", () => {
    const grid = monthGrid("2026-12"); // 1er décembre 2026 : un mardi
    expect(grid[0][0]).toBe("2026-11-30");
    expect(grid[0][1]).toBe("2026-12-01");
    expect(grid.at(-1)!.at(-1)).toBe("2027-01-03");
    expect(grid.every((w) => w.length === 7)).toBe(true);
    expect(monthGrid("2027-02")).toHaveLength(4); // février 2027 commence un lundi
  });

  it("rappels", () => {
    const start = new Date("2026-12-20T09:00:00Z");
    expect(reminderAt(start, "1440")?.toISOString()).toBe("2026-12-19T09:00:00.000Z");
    expect(reminderAt(start, "")).toBeNull();
  });

  it("tâches : en retard et échéances d'abord, faites à la fin", () => {
    const t = (id: string, due_on: string | null, done_at: string | null = null) => ({ id, due_on, done_at, created_at: `2026-12-0${id.length}` });
    const sorted = sortTasks([t("fait", "2026-12-01", "2026-12-02T10:00:00Z"), t("sans", null), t("demain", "2026-12-12"), t("retard", "2026-12-05")]);
    expect(sorted.map((x) => x.id)).toEqual(["retard", "demain", "sans", "fait"]);
    expect(dueLabel("2026-12-05", "2026-12-11")).toEqual({ label: "En retard", late: true });
    expect(dueLabel("2026-12-12", "2026-12-11")?.label).toBe("Demain");
    expect(dueLabel("2026-12-30", "2026-12-11")).toBeNull();
  });
});

describe("formulaires santé, calendrier et famille", () => {
  const baby = crypto.randomUUID();
  it("dossier de santé : état par défaut et état cohérent avec la rubrique", () => {
    const v = medicalRecordSchema.safeParse({ baby_id: baby, kind: "vaccination", title: "Vaccin (exemple)" });
    expect(v.success && v.data.status).toBe("done");
    const n = medicalRecordSchema.safeParse({ baby_id: baby, kind: "note", title: "Note" });
    expect(n.success && n.data.status).toBeNull();
    expect(medicalRecordSchema.safeParse({ baby_id: baby, kind: "allergy", title: "X", status: "planned" }).success).toBe(false);
  });

  it("document : expiration après la date du document", () => {
    expect(documentSchema.safeParse({ title: "Ordonnance", doc_type: "prescription", document_date: "2026-12-10", expires_on: "2026-12-01" }).success).toBe(false);
    expect(documentSchema.safeParse({ title: "Ordonnance", doc_type: "prescription", document_date: "", expires_on: "" }).success).toBe(true);
  });

  it("rendez-vous : heure de Paris, fin après le début, rappel prédéfini", () => {
    const ok = appointmentSchema.safeParse({ title: "Pédiatre", kind: "medical", starts_at: "2026-12-20T10:00", ends_at: "", reminder: "1440" });
    expect(ok.success && ok.data.starts_at.toISOString()).toBe("2026-12-20T09:00:00.000Z");
    expect(appointmentSchema.safeParse({ title: "X", kind: "medical", starts_at: "2026-12-20T10:00", ends_at: "2026-12-20T09:00" }).success).toBe(false);
    expect(appointmentSchema.safeParse({ title: "X", kind: "medical", starts_at: "2026-12-20T10:00", reminder: "5" }).success).toBe(false);
  });

  it("tâche et invitation", () => {
    expect(taskSchema.safeParse({ title: "Préparer le sac de crèche", assigned_to: "", due_on: "" }).success).toBe(true);
    const inv = invitationSchema.safeParse({ first_name: " Sophie ", email: "  Parent2@Exemple.TEST ", relation: "papa", areas: ["suivi"] });
    expect(inv.success && inv.data.email).toBe("parent2@exemple.test");
    expect(inv.success && inv.data.first_name).toBe("Sophie");
    expect(invitationSchema.safeParse({ first_name: "  ", email: "a@exemple.test", relation: "papa" }).success).toBe(false); // prénom exigé
    expect(invitationSchema.safeParse({ email: "pas-une-adresse", relation: "papa" }).success).toBe(false);
    expect(invitationSchema.safeParse({ email: "a@exemple.test" }).success).toBe(false); // rôle exigé
    expect(invitationSchema.safeParse({ email: "a@exemple.test", relation: "cousin" }).success).toBe(false);
    expect(invitationSchema.safeParse({ first_name: "Jo", email: "a@exemple.test", relation: "grand_mere" }).success).toBe(true);
    expect(invitationSchema.safeParse({ email: "a@exemple.test", relation: "autre", areas: ["admin"] }).success).toBe(false);
    const autre = invitationSchema.safeParse({ first_name: "Jo", email: "a@exemple.test", relation: "autre", relation_label: "  ", areas: [] });
    expect(autre.success && autre.data.relation_label).toBe(null);
  });
});

describe("documents : onglets Ordonnances, Carte mutuelle, Documents", () => {
  it("range chaque type dans un seul onglet", () => {
    expect(docSectionOf("prescription")).toBe("ordonnances");
    expect(docSectionOf("insurance_card")).toBe("mutuelle");
    expect(docSectionOf("lab_result")).toBe("analyses");
    expect(docSectionOf("imaging")).toBe("imagerie");
    expect(docSectionOf("certificate")).toBe("documents");
    expect(docSectionOf("inconnu")).toBe("documents");
    const all = Object.values(DOC_SECTIONS).flatMap((s) => [...s.types]);
    expect([...all].sort()).toEqual((Object.keys(DOC_TYPES) as DocType[]).sort());
  });

  it("refuse les noms hérités du prototype", () => {
    expect(isDocType("toString")).toBe(false);
    expect(isDocType("prescription")).toBe(true);
  });
});

describe("foyer : rôles et droits on/off", () => {
  it("le créateur a tous les droits ; les autres, ceux cochés", () => {
    expect(memberAreas({ role: "owner", permissions: [] }).size).toBe(AREA_KEYS.length);
    expect([...memberAreas({ role: "parent", permissions: ["sante", "inconnu"] })]).toEqual(["sante"]);
  });
  it("droits par défaut : proches et garde sans santé ni budget ni gestion", () => {
    expect(defaultAreas("autre")).toEqual(["suivi", "calendrier", "stocks", "taches"]);
    expect(defaultAreas("nounou")).toEqual(["suivi", "calendrier", "stocks", "taches"]);
    expect(defaultAreas("grand_mere")).not.toContain("sante");
    expect(defaultAreas("beau_parent")).toContain("sante");
    expect(defaultAreas("maman")).toContain("sante");
    expect(defaultAreas("papa")).not.toContain("gestion");
  });
  it("libellé du rôle et domaine de chaque rubrique", () => {
    expect(relationLabel({ role: "parent", relation: "autre", relation_label: "Grand-mère" })).toBe("Grand-mère");
    expect(relationLabel({ role: "parent", relation: "papa" })).toBe("Papa");
    expect(relationLabel({ role: "parent", relation: "nounou" })).toBe("Nounou / assistante maternelle");
    expect(relationLabel({ role: "parent", relation: "grand_pere", relation_label: "ignoré" })).toBe("Grand-père");
    expect(RELATION_GROUPS.flatMap((g) => g.relations).sort()).toEqual([...RELATION_KEYS].sort());
    expect(relationLabel({ role: "owner", relation: null })).toBe("Rôle à préciser");
    expect(areaForPath("/sante/ordonnances")).toBe("sante");
    expect(areaForPath("/statistiques")).toBe("suivi");
    expect(areaForPath("/famille")).toBe(null);
  });
});
