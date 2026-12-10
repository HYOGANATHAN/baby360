/**
 * Types de la base Supabase (schÃ©ma public).
 * RÃ©digÃ©s Ã  la main pour les tables utilisÃ©es en phase 1 ; Ã  rÃ©gÃ©nÃ©rer avec
 * `npx supabase gen types typescript --local > types/database.ts` une fois le
 * CLI Supabase installÃ© (voir docs/DATABASE.md).
 */

type Timestamp = string;

type Table<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Profile = {
  id: string;
  display_name: string;
  avatar_color: string;
  is_admin: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
};

export type Household = {
  id: string;
  name: string;
  created_by: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
};

export type HouseholdMember = {
  household_id: string;
  user_id: string;
  role: "owner" | "parent";
  joined_at: Timestamp;
};

export type HouseholdInvitation = {
  id: string;
  household_id: string;
  email: string;
  invited_by: string | null;
  expires_at: Timestamp;
  accepted_at: Timestamp | null;
  revoked_at: Timestamp | null;
  created_at: Timestamp;
};

export type AuditLog = {
  id: number;
  household_id: string | null;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: Timestamp;
};

export type Baby = {
  id: string;
  household_id: string;
  first_name: string;
  birth_date: string;
  sex: "female" | "male" | null;
  photo_path: string | null;
  birth_weight_kg: number | null;
  birth_length_cm: number | null;
  due_date: string | null;
  created_by: string | null;
  created_at: Timestamp;
  updated_at: Timestamp;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile, never, Partial<Pick<Profile, "display_name" | "avatar_color">>>;
      households: Table<Household, never, Partial<Pick<Household, "name">>>;
      household_members: Table<HouseholdMember, never, never>;
      household_invitations: Table<HouseholdInvitation, never, never>;
      audit_logs: Table<AuditLog, never, never>;
      babies: Table<
        Baby,
        Pick<Baby, "household_id" | "first_name" | "birth_date"> &
          Partial<Pick<Baby, "id" | "sex" | "photo_path" | "birth_weight_kg" | "birth_length_cm" | "due_date">>
      >;
      brands: Table<{ id: string; name: string; created_at: Timestamp; updated_at: Timestamp }>;
      products: Table<{ id: string; name: string; is_active: boolean; is_demo: boolean }>;
      promotions: Table<{ id: string; title: string; is_active: boolean; ends_on: string }>;
      retailers: Table<{ id: string; name: string; is_active: boolean }>;
    };
    Views: { [_ in never]: never };
    Functions: {
      ensure_household: { Args: { p_name?: string }; Returns: string };
      current_household_id: { Args: Record<string, never>; Returns: string | null };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      create_household_invitation: { Args: { p_email: string }; Returns: string };
      accept_household_invitation: { Args: { p_token: string }; Returns: string };
      revoke_household_invitation: { Args: { p_invitation_id: string }; Returns: undefined };
      remove_household_member: { Args: { p_user_id: string }; Returns: undefined };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
