"use client";

import { useId, useState } from "react";
import { AREAS, AREA_KEYS, type Area, RELATIONS, type Relation, defaultAreas } from "@/lib/household/roles";
import { cn } from "@/lib/utils";

/**
 * Rôle dans la famille : papa, maman ou autre (avec une précision libre,
 * ex. « Grand-mère », « Nounou »). Boutons radio natifs, utilisables au clavier.
 */
export function RelationFields({
  idPrefix,
  relation,
  label,
  onRelationChange,
  errors,
}: {
  idPrefix: string;
  relation: Relation | null;
  label: string;
  onRelationChange?: (r: Relation) => void;
  errors?: { relation?: string[]; relation_label?: string[] };
}) {
  const [current, setCurrent] = useState<Relation | null>(relation);
  return (
    <div className="grid gap-3">
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Rôle dans la famille</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(RELATIONS) as Relation[]).map((r) => (
            <label
              key={r}
              className={cn(
                "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border bg-white/80 px-4 text-sm font-semibold has-[:checked]:border-primary has-[:checked]:bg-sage-soft has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              )}
            >
              <input
                type="radio"
                name="relation"
                value={r}
                checked={current === r}
                onChange={() => {
                  setCurrent(r);
                  onRelationChange?.(r);
                }}
                className="size-4 accent-[var(--primary)]"
              />
              {RELATIONS[r]}
            </label>
          ))}
        </div>
        {errors?.relation?.[0] && <p className="text-xs text-low">{errors.relation[0]}</p>}
      </fieldset>
      {current === "autre" && (
        <div className="grid gap-1.5">
          <label htmlFor={`${idPrefix}-precision`} className="text-sm font-medium">
            Précision (facultatif)
          </label>
          <input
            id={`${idPrefix}-precision`}
            name="relation_label"
            defaultValue={label}
            maxLength={40}
            placeholder="Ex. : Grand-mère, Nounou, Oncle"
            aria-describedby={errors?.relation_label?.length ? `${idPrefix}-precision-erreur` : undefined}
            className="h-11 rounded-2xl border border-input bg-white/85 px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
          />
          {errors?.relation_label?.[0] && (
            <p id={`${idPrefix}-precision-erreur`} className="text-xs text-low">
              {errors.relation_label[0]}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Interrupteurs on/off des domaines (cases à cocher natives au rôle « switch » :
 * Espace pour basculer, état lu par les lecteurs d'écran). Une case désactivée
 * garde sa valeur grâce à un champ caché.
 */
export function AreaSwitches({
  value,
  onChange,
  locked = [],
  lockedReason,
}: {
  value: Area[];
  onChange: (next: Area[]) => void;
  locked?: Area[];
  lockedReason?: string;
}) {
  const id = useId();
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 text-sm font-medium">Ce que cette personne peut voir et faire</legend>
      <ul className="grid gap-1">
        {AREA_KEYS.map((area) => {
          const on = value.includes(area);
          const disabled = locked.includes(area);
          return (
            <li key={area}>
              <label
                htmlFor={`${id}-${area}`}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 hover:bg-white/70",
                  disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{AREAS[area].label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {AREAS[area].detail}
                    {disabled && lockedReason ? ` · ${lockedReason}` : ""}
                  </span>
                </span>
                <span className="text-xs font-semibold text-muted-foreground" aria-hidden>
                  {on ? "Oui" : "Non"}
                </span>
                <input
                  id={`${id}-${area}`}
                  type="checkbox"
                  role="switch"
                  name={disabled ? undefined : "areas"}
                  value={area}
                  checked={on}
                  disabled={disabled}
                  onChange={(e) => onChange(e.target.checked ? [...value, area] : value.filter((a) => a !== area))}
                  className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground/30 transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-6 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-primary checked:before:translate-x-5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed"
                />
                {disabled && on && <input type="hidden" name="areas" value={area} />}
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

/** Rôle + interrupteurs liés : changer de rôle propose les droits par défaut de ce rôle. */
export function RoleAndAreas({
  idPrefix,
  initialRelation,
  initialLabel,
  initialAreas,
  canGrantManage,
  errors,
}: {
  idPrefix: string;
  initialRelation: Relation | null;
  initialLabel: string;
  initialAreas: Area[];
  canGrantManage: boolean;
  errors?: { relation?: string[]; relation_label?: string[] };
}) {
  const [areas, setAreas] = useState<Area[]>(initialAreas);
  return (
    <>
      <RelationFields
        idPrefix={idPrefix}
        relation={initialRelation}
        label={initialLabel}
        errors={errors}
        onRelationChange={(r) => setAreas((prev) => [...defaultAreas(r), ...(prev.includes("gestion") ? (["gestion"] as Area[]) : [])])}
      />
      <AreaSwitches
        value={areas}
        onChange={setAreas}
        locked={canGrantManage ? [] : ["gestion"]}
        lockedReason="réglé par le créateur du foyer"
      />
    </>
  );
}
