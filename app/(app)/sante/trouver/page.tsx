import type { Metadata } from "next";
import { ExternalLinkIcon, MapPinIcon, PhoneIcon, SearchIcon, SirenIcon } from "lucide-react";
import Link from "next/link";
import { ChipLinks } from "@/components/catalog/chip-links";
import { FavoriteButton } from "@/components/catalog/favorite-button";
import { CareContactsSection } from "@/components/care/care-contacts";
import { CommuneCombobox } from "@/components/care/commune-combobox";
import { LocateButton } from "@/components/care/locate-button";
import { PageHeader } from "@/components/layout/page-header";
import { HEALTH_TABS, SectionTabs } from "@/components/layout/section-tabs";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { requireArea } from "@/lib/auth/dal";
import {
  CARE_RESULT_LIMIT,
  type CareFavorite,
  getCareFavoriteIds,
  getCareContacts,
  getCareFavorites,
  getCareSources,
  getCommune,
  searchCarePlaces,
  searchCommunes,
} from "@/lib/care/queries";
import {
  CARE_FILTERS,
  CARE_KIND_LABEL,
  type CareFilter,
  type CareKind,
  type CarePlace,
  type Commune,
  RADII,
  type Radius,
  careHref,
  communeQuery,
  formatDistance,
  mapUrl,
  parseCoordinate,
  parseFilter,
  parseRadius,
  telHref,
} from "@/lib/care/search";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Trouver un soin" };

const KIND_CLASS: Record<CareKind, string> = {
  pediatrician: "bg-sky text-[#2f5d86]",
  pmi: "bg-sage-soft text-sage-strong",
  pediatric_emergency: "bg-destructive/10 text-destructive",
  emergency: "bg-warn-soft text-warn",
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

type Origin = { label: string; lat: number; lon: number; commune?: string };

function communeLabel(c: Commune) {
  return c.postal_codes.length === 1 ? `${c.name} (${c.postal_codes[0]})` : c.name;
}

export default async function FindCarePage({ searchParams }: PageProps<"/sante/trouver">) {
  await requireArea("sante");
  const params = await searchParams;
  const filtre = parseFilter(first(params.filtre));
  const rayon = parseRadius(first(params.rayon));
  const q = (first(params.q) ?? "").trim().slice(0, 80);
  const communeCode = first(params.commune) ?? "";
  const lat = parseCoordinate(first(params.lat), 90);
  const lon = parseCoordinate(first(params.lon), 180);
  const favOnly = first(params.favoris) === "1";

  let origin: Origin | null = null;
  let alternatives: Commune[] = [];
  let unknownPlace = false;
  if (communeCode) {
    const c = await getCommune(communeCode);
    if (c) origin = { label: communeLabel(c), lat: c.lat, lon: c.lon, commune: c.code };
    else unknownPlace = true;
  } else if (lat !== null && lon !== null) {
    origin = { label: "votre position (à 1 km près)", lat, lon };
  } else if (q) {
    const query = communeQuery(q);
    const found = query.length >= 2 ? await searchCommunes(query) : [];
    if (found[0]) {
      origin = { label: communeLabel(found[0]), lat: found[0].lat, lon: found[0].lon, commune: found[0].code };
      alternatives = found.slice(1);
    } else unknownPlace = true;
  }

  const [contacts, sources, favoriteIds, places, favorites] = await Promise.all([
    getCareContacts(),
    getCareSources(),
    getCareFavoriteIds(),
    origin && !favOnly ? searchCarePlaces(origin.lat, origin.lon, rayon, CARE_FILTERS[filtre].kinds) : Promise.resolve(null),
    favOnly ? getCareFavorites(origin) : Promise.resolve([]),
  ]);

  const at = { commune: origin?.commune, lat: origin?.commune ? undefined : origin?.lat, lon: origin?.commune ? undefined : origin?.lon, q };
  const href = (change: { filtre?: CareFilter; rayon?: Radius; favoris?: boolean }) => careHref({ filtre, rayon, ...at, ...change });
  const largerRadius = RADII.find((r) => r > rayon);
  const shown = places?.slice(0, CARE_RESULT_LIMIT) ?? [];
  const truncated = (places?.length ?? 0) > CARE_RESULT_LIMIT;

  return (
    <>
      <PageHeader
        title="Santé et documents"
        description="Pédiatres, centres de PMI et urgences autour de chez vous, d'après les annuaires publics de l'État."
      />
      <SectionTabs label="Santé" current="/sante/trouver" tabs={HEALTH_TABS} />

      <EmergencyNotice />

      <CareContactsSection contacts={contacts} />

      <section aria-labelledby="care-search-title" className="relative z-20 mb-5 rounded-[28px] glass ring-1 ring-white/70 p-4 sm:p-5">
        <h2 id="care-search-title" className="mb-3 text-lg font-bold">
          Trouver un soin
        </h2>
        <div className="flex flex-wrap items-end gap-3">
          <form key={`${q}|${communeCode}|${rayon}|${filtre}`} action="/sante/trouver" className="flex flex-1 flex-wrap items-end gap-3">
            {filtre !== "tout" && <input type="hidden" name="filtre" value={filtre} />}
            <div className="grid min-w-[14rem] flex-1 gap-1.5">
              <Label htmlFor="care-q">Ville ou code postal</Label>
              <CommuneCombobox
                id="care-q"
                defaultValue={q || (origin?.commune ? origin.label.replace(/\s\(\d{5}\)$/, "") : "")}
                filtre={filtre}
                rayon={rayon}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="care-rayon">Rayon</Label>
              <select
                id="care-rayon"
                name="rayon"
                defaultValue={String(rayon)}
                className="h-11 rounded-2xl border border-input bg-white/85 px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
              >
                {RADII.map((r) => (
                  <option key={r} value={r}>
                    {r} km
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit">
              <SearchIcon aria-hidden />
              Rechercher
            </Button>
          </form>
          <LocateButton filtre={filtre} rayon={rayon} />
        </div>

        <div className="mt-4 grid gap-3">
          <ChipLinks
            label="Afficher"
            items={[
              { href: href({}), label: "Résultats de la recherche", active: !favOnly },
              { href: href({ favoris: true }), label: "Favoris du foyer", active: favOnly, hint: String(favoriteIds.size) },
            ]}
          />
          <ChipLinks
            label="Type"
            items={(Object.keys(CARE_FILTERS) as CareFilter[]).map((key) => ({
              href: href({ filtre: key }),
              label: CARE_FILTERS[key].label,
              active: key === filtre,
            }))}
          />
          <ChipLinks
            label="Rayon"
            items={RADII.map((r) => ({ href: href({ rayon: r }), label: `${r} km`, active: r === rayon }))}
          />
        </div>
      </section>

      {favOnly ? (
        <FavoritesSection favorites={favorites} origin={origin} />
      ) : sources.length === 0 ? (
        <p className="rounded-[28px] glass ring-1 ring-white/70 p-5 text-sm">
          L&apos;annuaire n&apos;est pas encore chargé dans la base. Un administrateur doit lancer l&apos;import des données
          publiques (<code>npm run data:soins</code>).
        </p>
      ) : unknownPlace ? (
        <p role="status" className="rounded-[28px] glass ring-1 ring-white/70 p-5 text-sm">
          Aucune commune française ne correspond à « {q || communeCode} ». Vérifiez l&apos;orthographe ou essayez le code postal.
        </p>
      ) : !origin || !places ? (
        <p className="rounded-[28px] glass ring-1 ring-white/70 p-5 text-sm text-muted-foreground">
          Saisissez une ville ou un code postal, ou utilisez « Autour de moi », puis choisissez un rayon de 5 à 30 km.
        </p>
      ) : (
        <section aria-labelledby="care-results-title">
          <div className="mb-3">
            <h2 id="care-results-title" role="status" className="text-lg font-bold">
              {places.length === 0
                ? `Aucun résultat à moins de ${rayon} km`
                : `${truncated ? `Plus de ${CARE_RESULT_LIMIT}` : shown.length} résultat${shown.length > 1 ? "s" : ""} à moins de ${rayon} km`}
            </h2>
            <p className="text-sm text-muted-foreground">
              Autour de {origin.label} · {CARE_FILTERS[filtre].label.toLowerCase()} · du plus proche au plus éloigné
              {truncated && ` · les ${CARE_RESULT_LIMIT} plus proches sont affichés`}
            </p>
            {alternatives.length > 0 && (
              <p className="mt-2 text-sm">
                Vous cherchiez plutôt :{" "}
                {alternatives.map((c, i) => (
                  <span key={c.code}>
                    {i > 0 && ", "}
                    <Link className="font-medium text-primary underline underline-offset-4" href={careHref({ filtre, rayon, commune: c.code })}>
                      {communeLabel(c)}
                    </Link>
                  </span>
                ))}
              </p>
            )}
          </div>

          {places.length === 0 ? (
            <p className="rounded-[28px] glass ring-1 ring-white/70 p-5 text-sm">
              Rien trouvé dans ce rayon.{" "}
              {largerRadius && (
                <Link className="font-semibold text-primary underline underline-offset-4" href={href({ rayon: largerRadius })}>
                  Élargir à {largerRadius} km
                </Link>
              )}
              {!largerRadius && filtre === "urgences-pediatriques" && (
                <Link className="font-semibold text-primary underline underline-offset-4" href={href({ filtre: "urgences" })}>
                  Voir toutes les urgences (adultes et enfants)
                </Link>
              )}
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2" aria-label="Lieux de soins">
              {shown.map((place) => (
                <PlaceCard key={place.id} place={place} favorite={favoriteIds.has(place.id)} />
              ))}
            </ul>
          )}
        </section>
      )}

      <SourcesNote sources={sources} />
    </>
  );
}

function EmergencyNotice() {
  return (
    <aside
      aria-label="Numéros d'urgence"
      className="mb-5 flex flex-wrap items-start gap-3 rounded-[24px] bg-destructive/10 p-4 text-sm text-ink ring-1 ring-destructive/20"
    >
      <SirenIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
      <p className="flex-1">
        <strong>Urgence vitale : appelez le </strong>
        <a className="font-bold underline underline-offset-4" href="tel:15">
          15
        </a>{" "}
        (SAMU) ou le{" "}
        <a className="font-bold underline underline-offset-4" href="tel:112">
          112
        </a>
        . Personnes sourdes ou malentendantes : 114 (SMS). Soirs, nuits et week-ends, pour un médecin de garde :{" "}
        <a className="font-bold underline underline-offset-4" href="tel:116117">
          116 117
        </a>
        .
      </p>
    </aside>
  );
}

function FavoritesSection({ favorites, origin }: { favorites: CareFavorite[]; origin: Origin | null }) {
  return (
    <section aria-labelledby="care-favorites-title">
      <div className="mb-3">
        <h2 id="care-favorites-title" className="text-lg font-bold">
          Favoris du foyer
        </h2>
        <p className="text-sm text-muted-foreground">
          {origin ? `Distances depuis ${origin.label}.` : "Faites une recherche pour voir les distances."} Partagés avec
          votre foyer : l&apos;autre parent les voit et peut les retirer.
        </p>
      </div>
      {favorites.length === 0 ? (
        <p role="status" className="rounded-[28px] glass ring-1 ring-white/70 p-5 text-sm">
          Aucun favori pour le moment. Touchez le cœur d&apos;un pédiatre, d&apos;une PMI ou d&apos;un service d&apos;urgences pour le
          retrouver ici.
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Lieux favoris">
          {favorites.map((f) =>
            f.place ? (
              <PlaceCard key={f.id} place={f.place} favorite addedBy={f.addedBy} />
            ) : (
              <li key={f.id} className="flex items-start justify-between gap-2 rounded-[24px] glass ring-1 ring-white/70 p-4">
                <div>
                  <h3 className="font-bold break-words">{f.label}</h3>
                  <p className="text-sm text-muted-foreground">
                    N&apos;est plus dans l&apos;annuaire public (fermeture, déménagement ou cessation d&apos;activité).
                  </p>
                  {f.addedBy && <p className="mt-1 text-xs text-muted-foreground">Ajouté par {f.addedBy}</p>}
                </div>
                <FavoriteButton target="care_place" id={f.id} label={f.label} initial />
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  );
}

function PlaceCard({ place, favorite, addedBy }: { place: CarePlace; favorite: boolean; addedBy?: string | null }) {
  const where = [place.address, [place.postal_code, place.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return (
    <li className="flex flex-col gap-2 rounded-[24px] glass ring-1 ring-white/70 p-4">
      <div className="flex items-start justify-between gap-2">
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", KIND_CLASS[place.kind])}>
          {CARE_KIND_LABEL[place.kind]}
        </span>
        <div className="-mt-2 -mr-2 flex items-center gap-1">
          {Number.isFinite(place.distance_km) && (
            <span className="text-sm font-semibold whitespace-nowrap">{formatDistance(place.distance_km)}</span>
          )}
          <FavoriteButton target="care_place" id={place.id} label={place.name} initial={favorite} />
        </div>
      </div>
      <h3 className="font-bold leading-snug break-words">{place.name}</h3>
      {place.structure && place.structure.toLowerCase() !== place.name.toLowerCase() && (
        <p className="-mt-1 text-sm text-muted-foreground break-words">{place.structure}</p>
      )}
      {where && (
        <p className="flex gap-1.5 text-sm break-words">
          <MapPinIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span>
            {where}
            {place.geo_precision === "commune" && (
              <span className="block text-xs text-muted-foreground">Distance calculée depuis le centre de la commune.</span>
            )}
          </span>
        </p>
      )}
      {addedBy && <p className="text-xs text-muted-foreground">Ajouté aux favoris par {addedBy}</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        {place.phone && (
          <a
            href={telHref(place.phone)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
            aria-label={`Appeler ${place.name} au ${place.phone}`}
          >
            <PhoneIcon aria-hidden className="size-4" />
            {place.phone}
          </a>
        )}
        <a
          href={mapUrl(place.lat, place.lon)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border bg-white/80 px-4 text-sm font-medium"
          aria-label={`Voir sur la carte : ${place.name} (OpenStreetMap, nouvel onglet)`}
        >
          <ExternalLinkIcon aria-hidden className="size-4" />
          Voir sur la carte
        </a>
      </div>
    </li>
  );
}

const dateFr = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`)) : "date inconnue";

function SourcesNote({ sources }: { sources: { source: string; label: string; file_date: string | null }[] }) {
  if (sources.length === 0) return null;
  return (
    <footer className="mt-6 rounded-[24px] bg-white/50 p-4 text-xs text-muted-foreground ring-1 ring-white/70">
      <p className="mb-1 font-semibold text-foreground">Sources publiques (Licence Ouverte 2.0)</p>
      <ul className="mb-2 list-disc pl-5">
        {sources.map((s) => (
          <li key={s.source}>
            {s.label}, données du {dateFr(s.file_date)}
          </li>
        ))}
      </ul>
      <p>
        Pédiatres : exercice libéral déclaré au répertoire RPPS. Urgences : structures autorisées dans FINESS ; l&apos;accueil
        des enfants et les horaires peuvent varier. Distances à vol d&apos;oiseau. Ces informations peuvent être incomplètes ou
        dépassées : appelez avant de vous déplacer. Votre recherche n&apos;est pas enregistrée dans votre dossier.
      </p>
    </footer>
  );
}
