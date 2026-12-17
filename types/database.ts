export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      appointments: {
        Row: {
          baby_id: string | null
          created_at: string
          created_by: string | null
          ends_at: string | null
          household_id: string
          id: string
          kind: string
          location: string | null
          notes: string | null
          starts_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          baby_id?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          household_id: string
          id?: string
          kind: string
          location?: string | null
          notes?: string | null
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          baby_id?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          household_id?: string
          id?: string
          kind?: string
          location?: string | null
          notes?: string | null
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_baby_fk"
            columns: ["baby_id", "household_id"]
            referencedRelation: "babies"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "appointments_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          entity: string
          entity_id: string | null
          household_id: string | null
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity: string
          entity_id?: string | null
          household_id?: string | null
          id?: never
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity?: string
          entity_id?: string | null
          household_id?: string | null
          id?: never
        }
        Relationships: []
      }
      babies: {
        Row: {
          birth_date: string
          birth_length_cm: number | null
          birth_weight_kg: number | null
          created_at: string
          created_by: string | null
          diaper_interval_min: number | null
          due_date: string | null
          feed_interval_min: number | null
          first_name: string
          household_id: string
          id: string
          photo_path: string | null
          sex: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birth_date: string
          birth_length_cm?: number | null
          birth_weight_kg?: number | null
          created_at?: string
          created_by?: string | null
          diaper_interval_min?: number | null
          due_date?: string | null
          feed_interval_min?: number | null
          first_name: string
          household_id: string
          id?: string
          photo_path?: string | null
          sex?: string | null
          updated_at?: string
        }
        Update: {
          birth_date?: string
          birth_length_cm?: number | null
          birth_weight_kg?: number | null
          created_at?: string
          created_by?: string | null
          diaper_interval_min?: number | null
          due_date?: string | null
          feed_interval_min?: number | null
          first_name?: string
          household_id?: string
          id?: string
          photo_path?: string | null
          sex?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "babies_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "babies_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      baby_events: {
        Row: {
          baby_id: string
          client_id: string | null
          created_at: string
          created_by: string | null
          data: NonNullable<Json>
          ended_at: string | null
          household_id: string
          id: string
          photo_path: string | null
          started_at: string
          type: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          baby_id: string
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          ended_at?: string | null
          household_id: string
          id?: string
          photo_path?: string | null
          started_at: string
          type: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          baby_id?: string
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          data?: NonNullable<Json>
          ended_at?: string | null
          household_id?: string
          id?: string
          photo_path?: string | null
          started_at?: string
          type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "baby_events_baby_fk"
            columns: ["baby_id", "household_id"]
            referencedRelation: "babies"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "baby_events_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "baby_events_updated_by_fkey"
            columns: ["updated_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_preferences: {
        Row: {
          brands: string[]
          household_id: string
          item: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          brands: string[]
          household_id: string
          item: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          brands?: string[]
          household_id?: string
          item?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brand_preferences_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brand_preferences_updated_by_fkey"
            columns: ["updated_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      breast_milk_movements: {
        Row: {
          bottle_event_id: string | null
          created_at: string
          created_by: string | null
          delta_ml: number
          household_id: string
          id: string
          kind: string
          occurred_at: string
          stock_id: string
        }
        ComputedFields: never
        Insert: {
          bottle_event_id?: string | null
          created_at?: string
          created_by?: string | null
          delta_ml: number
          household_id: string
          id?: string
          kind: string
          occurred_at?: string
          stock_id: string
        }
        Update: {
          bottle_event_id?: string | null
          created_at?: string
          created_by?: string | null
          delta_ml?: number
          household_id?: string
          id?: string
          kind?: string
          occurred_at?: string
          stock_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "breast_milk_movements_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breast_milk_movements_event_fk"
            columns: ["bottle_event_id", "household_id"]
            referencedRelation: "baby_events"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "breast_milk_movements_stock_fk"
            columns: ["stock_id", "household_id"]
            referencedRelation: "breast_milk_stock_levels"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "breast_milk_movements_stock_fk"
            columns: ["stock_id", "household_id"]
            referencedRelation: "breast_milk_stocks"
            referencedColumns: ["id", "household_id"]
          },
        ]
      }
      breast_milk_stocks: {
        Row: {
          comment: string | null
          created_at: string
          created_by: string | null
          household_id: string
          id: string
          pumped_at: string
          pumping_event_id: string | null
          storage: string
          updated_at: string
          volume_ml: number
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          household_id: string
          id?: string
          pumped_at: string
          pumping_event_id?: string | null
          storage: string
          updated_at?: string
          volume_ml: number
        }
        Update: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          household_id?: string
          id?: string
          pumped_at?: string
          pumping_event_id?: string | null
          storage?: string
          updated_at?: string
          volume_ml?: number
        }
        Relationships: [
          {
            foreignKeyName: "breast_milk_stocks_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breast_milk_stocks_event_fk"
            columns: ["pumping_event_id", "household_id"]
            referencedRelation: "baby_events"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "breast_milk_stocks_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      budgets: {
        Row: {
          amount_eur: number
          created_at: string
          created_by: string | null
          household_id: string
          month: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_eur: number
          created_at?: string
          created_by?: string | null
          household_id: string
          month: string
          updated_at?: string
        }
        Update: {
          amount_eur?: number
          created_at?: string
          created_by?: string | null
          household_id?: string
          month?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "budgets_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budgets_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      care_contacts: {
        Row: {
          address: string | null
          created_at: string
          created_by: string | null
          email: string | null
          household_id: string
          id: string
          kind: string
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          household_id: string
          id?: string
          kind: string
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          household_id?: string
          id?: string
          kind?: string
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "care_contacts_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "care_contacts_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      care_places: {
        Row: {
          address: string | null
          city: string | null
          geo_precision: string
          id: string
          kind: string
          lat: number
          lon: number
          name: string
          phone: string | null
          postal_code: string | null
          source: string
          source_id: string
          structure: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          geo_precision: string
          id: string
          kind: string
          lat: number
          lon: number
          name: string
          phone?: string | null
          postal_code?: string | null
          source: string
          source_id: string
          structure?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          geo_precision?: string
          id?: string
          kind?: string
          lat?: number
          lon?: number
          name?: string
          phone?: string | null
          postal_code?: string | null
          source?: string
          source_id?: string
          structure?: string | null
        }
        Relationships: []
      }
      care_sources: {
        Row: {
          file_date: string | null
          imported_at: string
          label: string
          row_count: number
          source: string
        }
        ComputedFields: never
        Insert: {
          file_date?: string | null
          imported_at?: string
          label: string
          row_count?: number
          source: string
        }
        Update: {
          file_date?: string | null
          imported_at?: string
          label?: string
          row_count?: number
          source?: string
        }
        Relationships: []
      }
      communes: {
        Row: {
          code: string
          department: string
          lat: number
          lon: number
          name: string
          population: number | null
          postal_codes: string[]
          search_name: string
        }
        ComputedFields: never
        Insert: {
          code: string
          department: string
          lat: number
          lon: number
          name: string
          population?: number | null
          postal_codes?: string[]
          search_name: string
        }
        Update: {
          code?: string
          department?: string
          lat?: number
          lon?: number
          name?: string
          population?: number | null
          postal_codes?: string[]
          search_name?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount_eur: number
          category: string
          comment: string | null
          created_at: string
          created_by: string | null
          description: string
          household_id: string
          id: string
          quantity: number
          retailer_name: string | null
          saving_eur: number
          spent_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_eur: number
          category: string
          comment?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          household_id: string
          id?: string
          quantity?: number
          retailer_name?: string | null
          saving_eur?: number
          spent_on: string
          updated_at?: string
        }
        Update: {
          amount_eur?: number
          category?: string
          comment?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          household_id?: string
          id?: string
          quantity?: number
          retailer_name?: string | null
          saving_eur?: number
          spent_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      family_tasks: {
        Row: {
          assigned_to: string | null
          created_at: string
          created_by: string | null
          done_at: string | null
          due_on: string | null
          household_id: string
          id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_on?: string | null
          household_id: string
          id?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          due_on?: string | null
          household_id?: string
          id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_tasks_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_tasks_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          id: string
          product_id: string | null
          promotion_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id?: string | null
          promotion_id?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string | null
          promotion_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_product_id_fkey"
            columns: ["product_id"]
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_promotion_id_fkey"
            columns: ["promotion_id"]
            referencedRelation: "promotions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "favorites_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      growth_records: {
        Row: {
          baby_id: string
          comment: string | null
          created_at: string
          created_by: string | null
          head_cm: number | null
          household_id: string
          id: string
          length_cm: number | null
          measured_at: string
          updated_at: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          baby_id: string
          comment?: string | null
          created_at?: string
          created_by?: string | null
          head_cm?: number | null
          household_id: string
          id?: string
          length_cm?: number | null
          measured_at: string
          updated_at?: string
          weight_kg?: number | null
        }
        Update: {
          baby_id?: string
          comment?: string | null
          created_at?: string
          created_by?: string | null
          head_cm?: number | null
          household_id?: string
          id?: string
          length_cm?: number | null
          measured_at?: string
          updated_at?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "growth_records_baby_fk"
            columns: ["baby_id", "household_id"]
            referencedRelation: "babies"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "growth_records_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      household_care_favorites: {
        Row: {
          care_place_id: string
          care_place_label: string
          created_at: string
          created_by: string | null
          household_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          care_place_id: string
          care_place_label: string
          created_at?: string
          created_by?: string | null
          household_id: string
          id?: string
        }
        Update: {
          care_place_id?: string
          care_place_label?: string
          created_at?: string
          created_by?: string | null
          household_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_care_favorites_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_care_favorites_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      household_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          first_name: string | null
          household_id: string
          id: string
          invited_by: string | null
          permissions: string[]
          relation: string | null
          relation_label: string | null
          revoked_at: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at?: string
          first_name?: string | null
          household_id: string
          id?: string
          invited_by?: string | null
          permissions?: string[]
          relation?: string | null
          relation_label?: string | null
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          first_name?: string | null
          household_id?: string
          id?: string
          invited_by?: string | null
          permissions?: string[]
          relation?: string | null
          relation_label?: string | null
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_invitations_accepted_by_fkey"
            columns: ["accepted_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_invitations_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_invitations_invited_by_fkey"
            columns: ["invited_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      household_members: {
        Row: {
          household_id: string
          joined_at: string
          permissions: string[]
          relation: string | null
          relation_label: string | null
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          household_id: string
          joined_at?: string
          permissions?: string[]
          relation?: string | null
          relation_label?: string | null
          role?: string
          user_id: string
        }
        Update: {
          household_id?: string
          joined_at?: string
          permissions?: string[]
          relation?: string | null
          relation_label?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_members_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_members_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      households: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "households_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inventories: {
        Row: {
          alert_threshold: number | null
          category: string
          created_at: string
          created_by: string | null
          deduct_on_bottle: boolean
          deduct_on_diaper_change: boolean
          expires_on: string | null
          household_id: string
          id: string
          is_active: boolean
          ml_per_unit: number | null
          name: string
          opened_on: string | null
          per_diaper_change: number | null
          product_id: string | null
          size_label: string | null
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_threshold?: number | null
          category: string
          created_at?: string
          created_by?: string | null
          deduct_on_bottle?: boolean
          deduct_on_diaper_change?: boolean
          expires_on?: string | null
          household_id: string
          id?: string
          is_active?: boolean
          ml_per_unit?: number | null
          name: string
          opened_on?: string | null
          per_diaper_change?: number | null
          product_id?: string | null
          size_label?: string | null
          unit: string
          updated_at?: string
        }
        Update: {
          alert_threshold?: number | null
          category?: string
          created_at?: string
          created_by?: string | null
          deduct_on_bottle?: boolean
          deduct_on_diaper_change?: boolean
          expires_on?: string | null
          household_id?: string
          id?: string
          is_active?: boolean
          ml_per_unit?: number | null
          name?: string
          opened_on?: string | null
          per_diaper_change?: number | null
          product_id?: string | null
          size_label?: string | null
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventories_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventories_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventories_product_id_fkey"
            columns: ["product_id"]
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_barcodes: {
        Row: {
          barcode: string
          brand: string | null
          created_at: string
          created_by: string | null
          household_id: string
          inventory_id: string
          pack_quantity: number | null
          product_name: string | null
        }
        ComputedFields: never
        Insert: {
          barcode: string
          brand?: string | null
          created_at?: string
          created_by?: string | null
          household_id: string
          inventory_id: string
          pack_quantity?: number | null
          product_name?: string | null
        }
        Update: {
          barcode?: string
          brand?: string | null
          created_at?: string
          created_by?: string | null
          household_id?: string
          inventory_id?: string
          pack_quantity?: number | null
          product_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_barcodes_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_barcodes_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_barcodes_inventory_fk"
            columns: ["inventory_id", "household_id"]
            referencedRelation: "inventories"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "inventory_barcodes_inventory_fk"
            columns: ["inventory_id", "household_id"]
            referencedRelation: "inventory_levels"
            referencedColumns: ["inventory_id", "household_id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          baby_event_id: string | null
          created_at: string
          created_by: string | null
          expense_id: string | null
          household_id: string
          id: string
          inventory_id: string
          kind: string
          note: string | null
          occurred_at: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          baby_event_id?: string | null
          created_at?: string
          created_by?: string | null
          expense_id?: string | null
          household_id: string
          id?: string
          inventory_id: string
          kind: string
          note?: string | null
          occurred_at?: string
          quantity: number
        }
        Update: {
          baby_event_id?: string | null
          created_at?: string
          created_by?: string | null
          expense_id?: string | null
          household_id?: string
          id?: string
          inventory_id?: string
          kind?: string
          note?: string | null
          occurred_at?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_event_fk"
            columns: ["baby_event_id", "household_id"]
            referencedRelation: "baby_events"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "inventory_movements_expense_fk"
            columns: ["expense_id"]
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_inventory_fk"
            columns: ["inventory_id", "household_id"]
            referencedRelation: "inventories"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "inventory_movements_inventory_fk"
            columns: ["inventory_id", "household_id"]
            referencedRelation: "inventory_levels"
            referencedColumns: ["inventory_id", "household_id"]
          },
        ]
      }
      medical_documents: {
        Row: {
          baby_id: string | null
          comment: string | null
          created_at: string
          created_by: string | null
          doc_type: string
          document_date: string | null
          expires_on: string | null
          household_id: string
          id: string
          is_demo: boolean
          mime_type: string
          size_bytes: number
          storage_path: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          baby_id?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          doc_type: string
          document_date?: string | null
          expires_on?: string | null
          household_id: string
          id?: string
          is_demo?: boolean
          mime_type: string
          size_bytes: number
          storage_path: string
          title: string
          updated_at?: string
        }
        Update: {
          baby_id?: string | null
          comment?: string | null
          created_at?: string
          created_by?: string | null
          doc_type?: string
          document_date?: string | null
          expires_on?: string | null
          household_id?: string
          id?: string
          is_demo?: boolean
          mime_type?: string
          size_bytes?: number
          storage_path?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_documents_baby_fk"
            columns: ["baby_id", "household_id"]
            referencedRelation: "babies"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "medical_documents_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_documents_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_records: {
        Row: {
          baby_id: string
          created_at: string
          created_by: string | null
          details: string | null
          household_id: string
          id: string
          kind: string
          occurred_on: string | null
          status: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          baby_id: string
          created_at?: string
          created_by?: string | null
          details?: string | null
          household_id: string
          id?: string
          kind: string
          occurred_on?: string | null
          status?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          baby_id?: string
          created_at?: string
          created_by?: string | null
          details?: string | null
          household_id?: string
          id?: string
          kind?: string
          occurred_on?: string | null
          status?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_records_baby_fk"
            columns: ["baby_id", "household_id"]
            referencedRelation: "babies"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "medical_records_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      product_attributes: {
        Row: {
          key: string
          product_id: string
          sort_order: number
          unit: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          product_id: string
          sort_order?: number
          unit?: string | null
          value: string
        }
        Update: {
          key?: string
          product_id?: string
          sort_order?: number
          unit?: string | null
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_attributes_product_id_fkey"
            columns: ["product_id"]
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_categories: {
        Row: {
          created_at: string
          id: string
          is_safety_critical: boolean
          kind: string
          name: string
          slug: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_safety_critical?: boolean
          kind: string
          name: string
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_safety_critical?: boolean
          kind?: string
          name?: string
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      product_offers: {
        Row: {
          availability: string
          checked_at: string
          created_at: string
          id: string
          is_active: boolean
          is_demo: boolean
          merchant_url: string | null
          price_eur: number
          product_id: string
          promo_price_eur: number | null
          retailer_id: string
          shipping_eur: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          availability?: string
          checked_at?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_demo?: boolean
          merchant_url?: string | null
          price_eur: number
          product_id: string
          promo_price_eur?: number | null
          retailer_id: string
          shipping_eur?: number | null
          updated_at?: string
        }
        Update: {
          availability?: string
          checked_at?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_demo?: boolean
          merchant_url?: string | null
          price_eur?: number
          product_id?: string
          promo_price_eur?: number | null
          retailer_id?: string
          shipping_eur?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_offers_product_id_fkey"
            columns: ["product_id"]
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_offers_retailer_id_fkey"
            columns: ["retailer_id"]
            referencedRelation: "retailers"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          brand_id: string
          category_id: string
          created_at: string
          description: string | null
          ean: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_demo: boolean
          last_verified_at: string | null
          name: string
          range_name: string | null
          size_label: string | null
          source: string | null
          units_per_pack: number | null
          updated_at: string
          weight_max_kg: number | null
          weight_min_kg: number | null
        }
        ComputedFields: never
        Insert: {
          brand_id: string
          category_id: string
          created_at?: string
          description?: string | null
          ean?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_demo?: boolean
          last_verified_at?: string | null
          name: string
          range_name?: string | null
          size_label?: string | null
          source?: string | null
          units_per_pack?: number | null
          updated_at?: string
          weight_max_kg?: number | null
          weight_min_kg?: number | null
        }
        Update: {
          brand_id?: string
          category_id?: string
          created_at?: string
          description?: string | null
          ean?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_demo?: boolean
          last_verified_at?: string | null
          name?: string
          range_name?: string | null
          size_label?: string | null
          source?: string | null
          units_per_pack?: number | null
          updated_at?: string
          weight_max_kg?: number | null
          weight_min_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_color: string
          created_at: string
          display_name: string
          id: string
          is_admin: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_color?: string
          created_at?: string
          display_name?: string
          id: string
          is_admin?: boolean
          updated_at?: string
        }
        Update: {
          avatar_color?: string
          created_at?: string
          display_name?: string
          id?: string
          is_admin?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      promotions: {
        Row: {
          category: string
          conditions: string | null
          created_at: string
          discount_pct: number | null
          ends_on: string
          id: string
          image_url: string | null
          is_active: boolean
          is_demo: boolean
          merchant_url: string | null
          original_price_eur: number
          product_id: string | null
          promo_price_eur: number
          retailer_id: string
          starts_on: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          conditions?: string | null
          created_at?: string
          discount_pct?: never
          ends_on: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_demo?: boolean
          merchant_url?: string | null
          original_price_eur: number
          product_id?: string | null
          promo_price_eur: number
          retailer_id: string
          starts_on: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          conditions?: string | null
          created_at?: string
          discount_pct?: never
          ends_on?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_demo?: boolean
          merchant_url?: string | null
          original_price_eur?: number
          product_id?: string | null
          promo_price_eur?: number
          retailer_id?: string
          starts_on?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "promotions_product_id_fkey"
            columns: ["product_id"]
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotions_retailer_id_fkey"
            columns: ["retailer_id"]
            referencedRelation: "retailers"
            referencedColumns: ["id"]
          },
        ]
      }
      push_sent: {
        Row: {
          key: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          key: string
          sent_at?: string
          user_id: string
        }
        Update: {
          key?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          diaper: boolean
          endpoint: string
          feed: boolean
          id: string
          last_sent_at: string | null
          medication: boolean
          p256dh: string
          stock: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          diaper?: boolean
          endpoint: string
          feed?: boolean
          id?: string
          last_sent_at?: string | null
          medication?: boolean
          p256dh: string
          stock?: boolean
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          diaper?: boolean
          endpoint?: string
          feed?: boolean
          id?: string
          last_sent_at?: string | null
          medication?: boolean
          p256dh?: string
          stock?: boolean
          user_id?: string
        }
        Relationships: []
      }
      rate_limit_hits: {
        Row: {
          action: string
          hit_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          hit_at?: string
          user_id: string
        }
        Update: {
          action?: string
          hit_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reminders: {
        Row: {
          appointment_id: string | null
          created_at: string
          created_by: string | null
          done_at: string | null
          household_id: string
          id: string
          remind_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          household_id: string
          id?: string
          remind_at: string
          title: string
          updated_at?: string
        }
        Update: {
          appointment_id?: string | null
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          household_id?: string
          id?: string
          remind_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_appointment_fk"
            columns: ["appointment_id", "household_id"]
            referencedRelation: "appointments"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "reminders_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      retailers: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      shopping_list_items: {
        Row: {
          created_at: string
          created_by: string | null
          done_at: string | null
          household_id: string
          id: string
          label: string
          quantity: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          household_id: string
          id?: string
          label: string
          quantity?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          household_id?: string
          id?: string
          label?: string
          quantity?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_list_items_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_list_items_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      treatments: {
        Row: {
          baby_id: string
          created_at: string
          created_by: string | null
          dose: string | null
          ends_on: string | null
          evening: number
          evening_at: string
          household_id: string
          id: string
          morning: number
          morning_at: string
          name: string
          noon: number
          noon_at: string
          photo_path: string | null
          starts_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          baby_id: string
          created_at?: string
          created_by?: string | null
          dose?: string | null
          ends_on?: string | null
          evening?: number
          evening_at?: string
          household_id: string
          id?: string
          morning?: number
          morning_at?: string
          name: string
          noon?: number
          noon_at?: string
          photo_path?: string | null
          starts_on: string
          updated_at?: string
        }
        Update: {
          baby_id?: string
          created_at?: string
          created_by?: string | null
          dose?: string | null
          ends_on?: string | null
          evening?: number
          evening_at?: string
          household_id?: string
          id?: string
          morning?: number
          morning_at?: string
          name?: string
          noon?: number
          noon_at?: string
          photo_path?: string | null
          starts_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "treatments_baby_fk"
            columns: ["baby_id", "household_id"]
            referencedRelation: "babies"
            referencedColumns: ["id", "household_id"]
          },
          {
            foreignKeyName: "treatments_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      breast_milk_stock_levels: {
        Row: {
          household_id: string | null
          id: string | null
          pumped_at: string | null
          remaining_ml: number | null
          storage: string | null
          volume_ml: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "breast_milk_stocks_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_levels: {
        Row: {
          alert_threshold: number | null
          category: string | null
          consumed_14d: number | null
          deduct_on_bottle: boolean | null
          deduct_on_diaper_change: boolean | null
          expires_on: string | null
          first_movement_at: string | null
          household_id: string | null
          inventory_id: string | null
          ml_per_unit: number | null
          name: string | null
          opened_on: string | null
          per_diaper_change: number | null
          product_id: string | null
          remaining: number | null
          restock_id: string | null
          restock_level: number | null
          size_label: string | null
          unit: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "inventories_household_id_fkey"
            columns: ["household_id"]
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventories_product_id_fkey"
            columns: ["product_id"]
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_prices: {
        Row: {
          applicable_price_eur: number | null
          availability: string | null
          brand_id: string | null
          category_id: string | null
          checked_at: string | null
          delivered_price_eur: number | null
          delivered_unit_price_eur: number | null
          is_demo: boolean | null
          offer_id: string | null
          price_eur: number | null
          product_id: string | null
          promo_price_eur: number | null
          retailer_id: string | null
          shipping_eur: number | null
          size_label: string | null
          unit_price_eur: number | null
          units_per_pack: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_offers_product_id_fkey"
            columns: ["product_id"]
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_offers_retailer_id_fkey"
            columns: ["retailer_id"]
            referencedRelation: "retailers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_household_invitation: {
        Args: { p_token: string }
        Returns: string
      }
      admin_delete_row: {
        Args: { p_key: Json; p_table: string }
        Returns: undefined
      }
      admin_delete_user: { Args: { p_user: string }; Returns: string }
      admin_pk_condition: { Args: { p_meta: Json }; Returns: string }
      admin_set_admin: {
        Args: { p_is_admin: boolean; p_user: string }
        Returns: undefined
      }
      admin_set_blocked: {
        Args: { p_blocked: boolean; p_user: string }
        Returns: undefined
      }
      admin_set_password: {
        Args: { p_password: string; p_user: string }
        Returns: undefined
      }
      admin_table_meta: { Args: { p_table: string }; Returns: Json }
      admin_table_rows: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_table: string
        }
        Returns: Json
      }
      admin_tables: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_update_row: {
        Args: { p_changes: Json; p_key: Json; p_table: string }
        Returns: undefined
      }
      admin_users: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string }
        Returns: Json
      }
      app_context: { Args: Record<PropertyKey, never>; Returns: Json }
      assert_admin: { Args: Record<PropertyKey, never>; Returns: string }
      baby_event_data_is_valid: {
        Args: { p_data: Json; p_ended_at: string; p_type: string }
        Returns: boolean
      }
      can_manage_household: {
        Args: { p_household_id: string }
        Returns: boolean
      }
      close_user_sessions: { Args: { p_user: string }; Returns: undefined }
      consume_rate_limit: {
        Args: { p_action: string; p_limit: number; p_window_seconds: number }
        Returns: boolean
      }
      create_household_invitation: {
        Args: {
          p_email: string
          p_first_name?: string
          p_permissions?: string[]
          p_relation?: string
          p_relation_label?: string
        }
        Returns: string
      }
      current_household_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      delete_account_internal: { Args: { p_uid: string }; Returns: string }
      delete_my_account: { Args: Record<PropertyKey, never>; Returns: string }
      ensure_household: { Args: { p_name?: string }; Returns: string }
      household_default_permissions: {
        Args: { p_relation: string }
        Returns: string[]
      }
      household_relations: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_anonymous_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_household_member: {
        Args: { p_household_id: string }
        Returns: boolean
      }
      is_household_owner: { Args: { p_household_id: string }; Returns: boolean }
      is_user_blocked: { Args: { p_user: string }; Returns: boolean }
      jsonb_num_between: {
        Args: { hi: number; j: Json; k: string; lo: number }
        Returns: boolean
      }
      jsonb_text_ok: {
        Args: { j: Json; k: string; max_len: number }
        Returns: boolean
      }
      log_audit: {
        Args: {
          p_action: string
          p_details?: Json
          p_entity: string
          p_entity_id: string
          p_household_id: string
        }
        Returns: undefined
      }
      my_account_blocked: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_household_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      my_household_ids_for: { Args: { p_area: string }; Returns: string[] }
      purge_anonymous_users: { Args: { p_days?: number }; Returns: number }
      purge_audit_logs: { Args: { p_keep?: string }; Returns: number }
      push_claim: {
        Args: { p_gone?: string[]; p_items: Json; p_secret: string }
        Returns: Json
      }
      push_mark_sent: {
        Args: { p_ids: string[]; p_secret: string }
        Returns: undefined
      }
      push_stock_alerts: { Args: { p_secret: string }; Returns: Json }
      push_tick_data: { Args: { p_secret: string }; Returns: Json }
      remove_household_member: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      revoke_household_invitation: {
        Args: { p_invitation_id: string }
        Returns: undefined
      }
      save_push_subscription: {
        Args: {
          p_auth: string
          p_diaper: boolean
          p_endpoint: string
          p_feed: boolean
          p_medication: boolean
          p_p256dh: string
        }
        Returns: string
      }
      search_care_places: {
        Args: {
          p_kinds: string[]
          p_lat: number
          p_limit?: number
          p_lon: number
          p_radius_km: number
        }
        Returns: {
          address: string
          city: string
          distance_km: number
          geo_precision: string
          id: string
          kind: string
          lat: number
          lon: number
          name: string
          phone: string
          postal_code: string
          source: string
          structure: string
        }[]
      }
      search_communes: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          code: string
          department: string
          lat: number
          lon: number
          name: string
          population: number | null
          postal_codes: string[]
          search_name: string
        }[]
        SetofOptions: {
          from: "*"
          to: "communes"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      storage_path_household: { Args: { p_name: string }; Returns: string }
      update_household_member: {
        Args: {
          p_permissions?: string[]
          p_relation: string
          p_relation_label: string
          p_user_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
