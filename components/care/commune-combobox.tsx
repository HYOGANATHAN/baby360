"use client";

import { MapPinIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { type CareFilter, type Radius, careHref, communePostalLabel, communeShortName } from "@/lib/care/search";
import { cn } from "@/lib/utils";

type Suggestion = { code: string; name: string; postal_codes: string[]; department: string };

/**
 * Champ « Ville ou code postal » avec liste de communes (motif ARIA combobox) :
 * flèches pour parcourir, Entrée pour choisir, Échap pour fermer.
 * Sans JavaScript ou sans choix dans la liste, le formulaire part tel quel (?q=…).
 */
export function CommuneCombobox({
  id,
  defaultValue,
  filtre,
  rayon,
}: {
  id: string;
  defaultValue: string;
  filtre: CareFilter;
  rayon: Radius;
}) {
  const router = useRouter();
  const listId = useId();
  const [value, setValue] = useState(defaultValue);
  const [options, setOptions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const timer = useRef<number | undefined>(undefined);
  const request = useRef<AbortController | null>(null);

  const visible = open && value.trim().length >= 2 && options.length > 0;

  function update(next: string) {
    setValue(next);
    setOpen(true);
    window.clearTimeout(timer.current);
    request.current?.abort();
    const query = next.trim();
    if (query.length < 2) {
      setOptions([]);
      setActive(-1);
      return;
    }
    timer.current = window.setTimeout(async () => {
      const controller = new AbortController();
      request.current = controller;
      try {
        const res = await fetch(`/sante/trouver/communes?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (!res.ok) return;
        const json = (await res.json()) as { communes?: Suggestion[] };
        setOptions(json.communes ?? []);
        setActive(-1);
      } catch {
        // Requête remplacée par une frappe plus récente, ou réseau coupé : la liste reste inchangée.
      }
    }, 180);
  }

  function choose(c: Suggestion) {
    setValue(communeShortName(c.name));
    setOpen(false);
    router.push(careHref({ filtre, rayon, commune: c.code }));
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (options.length === 0) return;
      e.preventDefault();
      setOpen(true);
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + options.length) % options.length);
    } else if (e.key === "Enter" && visible && active >= 0) {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === "Escape" && visible) {
      e.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div className="relative">
      <input
        id={id}
        name="q"
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls={listId}
        aria-activedescendant={visible && active >= 0 ? `${listId}-${active}` : undefined}
        value={value}
        onChange={(e) => update(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        placeholder="Ex. : Nantes, 69003"
        autoComplete="off"
        spellCheck={false}
        required
        maxLength={80}
        className="h-11 w-full min-w-0 rounded-2xl border border-input bg-white/85 px-4 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Communes proposées"
        hidden={!visible}
        className="absolute inset-x-0 top-full z-40 mt-1 max-h-72 overflow-auto rounded-2xl bg-white p-1 shadow-[0_12px_32px_rgb(30_42_46/0.16)] ring-1 ring-black/5"
      >
        {options.map((c, i) => (
          <li
            key={c.code}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            // mousedown : choisir avant que le champ ne perde le focus et ferme la liste
            onMouseDown={(e) => {
              e.preventDefault();
              choose(c);
            }}
            onMouseMove={() => setActive(i)}
            className={cn(
              "flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm",
              i === active && "bg-sage-soft",
            )}
          >
            <MapPinIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate font-medium">{communeShortName(c.name)}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {communePostalLabel(c, value)} · dép. {c.department}
            </span>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="sr-only">
        {visible ? `${options.length} commune${options.length > 1 ? "s" : ""} proposée${options.length > 1 ? "s" : ""}, flèches pour parcourir` : ""}
      </p>
    </div>
  );
}
