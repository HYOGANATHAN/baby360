"use client";

import { Button } from "@/components/ui/button";

/** Liste déroulante envoyée dès le changement ; le bouton reste disponible sans JavaScript. */
export function BabySelect({ babies, currentId }: { babies: { id: string; name: string }[]; currentId: string }) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="baby-switch" className="sr-only">
        Bébé affiché
      </label>
      <select
        id="baby-switch"
        name="baby_id"
        defaultValue={currentId}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="h-11 rounded-full border bg-white/80 px-3 text-sm font-semibold"
      >
        {babies.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <noscript>
        <Button type="submit" variant="outline">
          Afficher
        </Button>
      </noscript>
    </div>
  );
}
