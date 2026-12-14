import { DownloadIcon, ExternalLinkIcon, FileTextIcon, ImageIcon } from "lucide-react";
import { ChipLinks } from "@/components/catalog/chip-links";
import { SendByEmailButton } from "@/components/email/send-by-email";
import { getEmailContacts } from "@/lib/care/queries";
import { DeleteDocumentButton, UploadDocumentButton } from "@/components/health/health-forms";
import { HealthNotice } from "@/components/health/health-notice";
import { HEALTH_TABS, SectionTabs } from "@/components/layout/section-tabs";
import { getAppContext, getBabies, requireArea } from "@/lib/auth/dal";
import { TRIAL_LOCKED } from "@/lib/auth/trial";
import { DOC_SECTIONS, DOC_TYPES, type DocSection, type DocType, expiryInfo, formatBytes, isDocType } from "@/lib/health";
import { getDocuments } from "@/lib/household/family-queries";
import { formatDate, parisDayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

/** Liste des documents d'un onglet (ordonnances, carte mutuelle, autres documents). */
export async function DocumentsView({ section, typeParam }: { section: DocSection; typeParam?: unknown }) {
  await requireArea("sante");
  const config = DOC_SECTIONS[section];
  const types: readonly DocType[] = config.types;
  const [{ household, user }, babies] = await Promise.all([getAppContext(), getBabies()]);
  const today = parisDayKey(new Date());
  const all = (await getDocuments(household.id)).filter((d) => (types as readonly string[]).includes(d.doc_type));
  const type = isDocType(typeParam) && types.includes(typeParam) ? typeParam : null;
  const docs = type ? all.filter((d) => d.doc_type === type) : all;
  const babyName = new Map(babies.map((b) => [b.id, b.first_name]));
  const present = new Set(all.map((d) => d.doc_type));
  const contacts = user.isAnonymous ? [] : await getEmailContacts();
  // Carte mutuelle et ordonnances : d'abord la pharmacie ; le reste : d'abord le pédiatre
  const suggested = section === "mutuelle" || section === "ordonnances" ? "pharmacy" : "pediatrician";

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Santé et documents</h1>
          <p className="text-sm text-muted-foreground">{config.intro} Rangés dans l&apos;espace privé du foyer.</p>
        </div>
        {user.isAnonymous ? (
          <p className="max-w-sm text-sm text-muted-foreground">{TRIAL_LOCKED.upload}</p>
        ) : (
          <UploadDocumentButton babies={babies.map((b) => ({ id: b.id, first_name: b.first_name }))} section={section} />
        )}
      </div>
      <SectionTabs label="Santé" current={config.href} tabs={HEALTH_TABS} />
      <HealthNotice />

      {types.length > 1 && present.size > 1 && (
        <div className="mb-4">
          <ChipLinks
            label="Type"
            items={[
              { href: config.href, label: "Tous", active: !type },
              ...types.filter((t) => present.has(t)).map((t) => ({ href: `${config.href}?type=${t}`, label: DOC_TYPES[t], active: t === type })),
            ]}
          />
        </div>
      )}

      {docs.length === 0 ? (
        <p className="rounded-[28px] glass ring-1 ring-white/70 p-6 text-sm text-muted-foreground">
          {all.length === 0 ? config.empty : "Aucun document de ce type."}
        </p>
      ) : (
        <ul aria-label={config.tab} className="grid gap-3 md:grid-cols-2">
          {docs.map((d) => {
            const expiry = expiryInfo(d.expires_on, today);
            const Icon = d.mime_type === "application/pdf" ? FileTextIcon : ImageIcon;
            return (
              <li key={d.id}>
                <article aria-label={d.title} className="flex h-full items-start gap-3 rounded-[28px] glass ring-1 ring-white/70 p-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-lavender text-[#5b4791]" aria-hidden>
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold break-words">{d.title}</h2>
                    <p className="text-xs text-muted-foreground">
                      {[
                        DOC_TYPES[d.doc_type as DocType] ?? d.doc_type,
                        d.document_date && formatDate(d.document_date),
                        d.baby_id && babyName.get(d.baby_id),
                        formatBytes(d.size_bytes),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {d.expires_on && !expiry && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {config.expiryLabel} {formatDate(d.expires_on)}
                      </p>
                    )}
                    {expiry && (
                      <span
                        className={cn(
                          "mt-1 inline-block rounded-md px-2 py-0.5 text-xs font-semibold",
                          expiry.tone === "low" ? "bg-low-soft text-low" : "bg-warn-soft text-warn",
                        )}
                      >
                        {expiry.label}
                      </span>
                    )}
                    {d.comment && <p className="mt-1 text-sm text-muted-foreground">{d.comment}</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <a
                        href={`/sante/documents/${d.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold hover:bg-muted"
                        aria-label={`Ouvrir : ${d.title} (nouvel onglet)`}
                      >
                        <ExternalLinkIcon className="size-4" aria-hidden /> Ouvrir
                      </a>
                      <a
                        href={`/sante/documents/${d.id}?telecharger=1`}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold hover:bg-muted"
                        aria-label={`Télécharger : ${d.title}`}
                      >
                        <DownloadIcon className="size-4" aria-hidden /> Télécharger
                      </a>
                      {!user.isAnonymous && (
                        <SendByEmailButton
                          target={{ type: "document", id: d.id, title: d.title, mutuelle: section === "mutuelle" }}
                          contacts={contacts}
                          suggested={suggested}
                          label="Envoyer"
                        />
                      )}
                    </div>
                  </div>
                  <DeleteDocumentButton id={d.id} title={d.title} />
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
