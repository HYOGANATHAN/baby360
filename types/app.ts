import type { Database } from "./database";

/** Raccourcis vers les types générés (types/database.ts, à régénérer avec npm run types:gen). */
type PublicSchema = Database["public"];
export type Row<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type Insert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type ViewRow<T extends keyof PublicSchema["Views"]> = PublicSchema["Views"][T]["Row"];

export type Profile = Row<"profiles">;
export type Household = Row<"households">;
export type Baby = Row<"babies">;
export type BabyEvent = Row<"baby_events">;
export type GrowthRecord = Row<"growth_records">;
