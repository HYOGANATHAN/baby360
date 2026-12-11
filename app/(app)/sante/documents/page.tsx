import type { Metadata } from "next";
import { DownloadIcon, ExternalLinkIcon, FileTextIcon, ImageIcon } from "lucide-react";
import { ChipLinks } from "@/components/catalog/chip-links";
import { DeleteDocumentButton, UploadDocumentButton } from "@/components/health/health-forms";
import { HealthNotice } from "@/components/health/health-notice";
import { HEALTH_TABS, SectionTabs } from "@/components/layout/section-tabs";
import { getAppContext, getBabies } from "@/lib/auth/dal";
import { DOC_TYPES, type DocType, expiryInfo, formatBytes, isDocType } from "@/lib/health";
import { getDocuments } from "@/lib/household/family-queries";
import { formatDate, parisDayKey } from "@/lib/time";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Documents" };

export default async function DocumentsPage({ searchParams }: PageProps<"/sante/documents">) {
  const [{ household }, babies, params] = await Promise.all([getAppContext(), getBabies(), searchParams]);
  const type = isDocType(params.type) ? params.type : null;
  const today = parisDayKey(new Date());
  const all = await getDocuments(household.id);
  const docs = type ? all.filter((d) => d.doc_type === type) : all;
  const babyName = new Map(babies.map((b) => [b.id, b.first_name]));
  const present = new Set(all.map((d) => d.doc_type));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Santé et documents</h1>
          <p className="text-sm text-muted-foreground">Ordonnances, carte de mutuelle, comptes rendus : rangés dans l&apos;espace privé du foyer.</p>
        </div>
        <UploadDocumentButton babies={babies.map((b) => ({ id: b.id, first_name: b.first_name }))} />
      </div>
      <SectionTabs label="Santé" current="/sante/documents" tabs={HEALTH_TABS} />
      <HealthNotice />

      {all.length > 0 && (
        <div className="mb-4">
          <ChipLinks
            label="Type"
            items={[
              { href: "/sante/documents", label: "Tous", active: !type },
              ...(Object.keys(DOC_TYPES) as DocType[])
                .filter((t) => present.has(t))
                .map((t) => ({ href: `/sante/documents?type=${t}`, label: DOC_TYPES[t], active: t === type })),
            ]}
          />
        </div>
      )}

      {docs.length === 0 ? (
        <p className="rounded-[28px] glass ring-1 ring-white/70 p-6 text-sm text-muted-foreground">
          {all.length === 0 ? "Aucun document pour l'instant." : "Aucun document de ce type."}
        </p>
      ) : (
        <ul aria-label="Documents" className="grid gap-3 md:grid-cols-2">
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
                    {expiry && (
                      <span className={cn("mt-1 inline-block rounded-md px-2 py-0.5 text-xs font-semibold", expiry.tone === "low" ? "bg-low-soft text-low" : "bg-warn-soft text-warn")}>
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
