// AVOID UPDATING THIS FILE DIRECTLY. It is automatically generated.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      erp_appointments: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          duration_minutes: number
          end_at: string
          id: string
          lane_no: number
          notes: string
          pet_id: string
          price_cents: number
          resource_id: string | null
          service_id: string
          staff_id: string
          start_at: string
          status: string
          tutor_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          created_by: string
          duration_minutes: number
          end_at: string
          id?: string
          lane_no: number
          notes?: string
          pet_id: string
          price_cents: number
          resource_id?: string | null
          service_id: string
          staff_id: string
          start_at: string
          status?: string
          tutor_id: string
          unit_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          duration_minutes?: number
          end_at?: string
          id?: string
          lane_no?: number
          notes?: string
          pet_id?: string
          price_cents?: number
          resource_id?: string | null
          service_id?: string
          staff_id?: string
          start_at?: string
          status?: string
          tutor_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_appointments_company_id_unit_id_service_id_lane_no_fkey"
            columns: ["company_id", "unit_id", "service_id", "lane_no"]
            isOneToOne: false
            referencedRelation: "erp_service_lanes"
            referencedColumns: [
              "company_id",
              "unit_id",
              "service_id",
              "lane_no",
            ]
          },
          {
            foreignKeyName: "erp_appointments_company_id_unit_id_service_id_resource_id_fkey"
            columns: ["company_id", "unit_id", "service_id", "resource_id"]
            isOneToOne: false
            referencedRelation: "erp_service_resources"
            referencedColumns: [
              "company_id",
              "unit_id",
              "service_id",
              "resource_id",
            ]
          },
          {
            foreignKeyName: "erp_appointments_company_id_unit_id_service_id_staff_id_fkey"
            columns: ["company_id", "unit_id", "service_id", "staff_id"]
            isOneToOne: false
            referencedRelation: "erp_staff_services"
            referencedColumns: [
              "company_id",
              "unit_id",
              "service_id",
              "staff_id",
            ]
          },
          {
            foreignKeyName: "erp_appointments_company_id_unit_id_tutor_id_pet_id_fkey"
            columns: ["company_id", "unit_id", "tutor_id", "pet_id"]
            isOneToOne: false
            referencedRelation: "erp_pets"
            referencedColumns: ["company_id", "unit_id", "tutor_id", "id"]
          },
        ]
      }
      erp_companies: {
        Row: {
          active: boolean
          created_at: string
          id: string
          kind: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          kind: string
          name: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          kind?: string
          name?: string
        }
        Relationships: []
      }
      erp_memberships: {
        Row: {
          active: boolean
          company_id: string
          created_at: string
          id: string
          role: string
          unit_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          created_at?: string
          id?: string
          role: string
          unit_id?: string | null
          user_id: string
        }
        Update: {
          active?: boolean
          company_id?: string
          created_at?: string
          id?: string
          role?: string
          unit_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_memberships_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "erp_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_unit_tenant"
            columns: ["company_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "erp_units"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      erp_pets: {
        Row: {
          active: boolean
          company_id: string
          id: string
          name: string
          species: string
          tutor_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          id?: string
          name: string
          species: string
          tutor_id: string
          unit_id: string
        }
        Update: {
          active?: boolean
          company_id?: string
          id?: string
          name?: string
          species?: string
          tutor_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_pets_company_id_unit_id_tutor_id_fkey"
            columns: ["company_id", "unit_id", "tutor_id"]
            isOneToOne: false
            referencedRelation: "erp_tutors"
            referencedColumns: ["company_id", "unit_id", "id"]
          },
        ]
      }
      erp_resources: {
        Row: {
          active: boolean
          company_id: string
          id: string
          name: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          id?: string
          name: string
          unit_id: string
        }
        Update: {
          active?: boolean
          company_id?: string
          id?: string
          name?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_resources_company_id_unit_id_fkey"
            columns: ["company_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "erp_units"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      erp_service_lanes: {
        Row: {
          active: boolean
          company_id: string
          lane_no: number
          service_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          lane_no: number
          service_id: string
          unit_id: string
        }
        Update: {
          active?: boolean
          company_id?: string
          lane_no?: number
          service_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_service_lanes_company_id_unit_id_service_id_fkey"
            columns: ["company_id", "unit_id", "service_id"]
            isOneToOne: false
            referencedRelation: "erp_services"
            referencedColumns: ["company_id", "unit_id", "id"]
          },
        ]
      }
      erp_service_resources: {
        Row: {
          company_id: string
          resource_id: string
          service_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          resource_id: string
          service_id: string
          unit_id: string
        }
        Update: {
          company_id?: string
          resource_id?: string
          service_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_service_resources_company_id_unit_id_resource_id_fkey"
            columns: ["company_id", "unit_id", "resource_id"]
            isOneToOne: false
            referencedRelation: "erp_resources"
            referencedColumns: ["company_id", "unit_id", "id"]
          },
          {
            foreignKeyName: "erp_service_resources_company_id_unit_id_service_id_fkey"
            columns: ["company_id", "unit_id", "service_id"]
            isOneToOne: false
            referencedRelation: "erp_services"
            referencedColumns: ["company_id", "unit_id", "id"]
          },
        ]
      }
      erp_services: {
        Row: {
          active: boolean
          company_id: string
          duration_minutes: number
          id: string
          max_duration_minutes: number
          name: string
          price_cents: number
          requires_resource: boolean
          service_type: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          duration_minutes: number
          id?: string
          max_duration_minutes: number
          name: string
          price_cents: number
          requires_resource?: boolean
          service_type: string
          unit_id: string
        }
        Update: {
          active?: boolean
          company_id?: string
          duration_minutes?: number
          id?: string
          max_duration_minutes?: number
          name?: string
          price_cents?: number
          requires_resource?: boolean
          service_type?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_services_company_id_unit_id_fkey"
            columns: ["company_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "erp_units"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      erp_staff: {
        Row: {
          active: boolean
          company_id: string
          id: string
          name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          id?: string
          name: string
          user_id?: string | null
        }
        Update: {
          active?: boolean
          company_id?: string
          id?: string
          name?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "erp_staff_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "erp_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      erp_staff_services: {
        Row: {
          company_id: string
          service_id: string
          staff_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          service_id: string
          staff_id: string
          unit_id: string
        }
        Update: {
          company_id?: string
          service_id?: string
          staff_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_staff_services_company_id_unit_id_service_id_fkey"
            columns: ["company_id", "unit_id", "service_id"]
            isOneToOne: false
            referencedRelation: "erp_services"
            referencedColumns: ["company_id", "unit_id", "id"]
          },
          {
            foreignKeyName: "erp_staff_services_company_id_unit_id_staff_id_fkey"
            columns: ["company_id", "unit_id", "staff_id"]
            isOneToOne: false
            referencedRelation: "erp_staff_units"
            referencedColumns: ["company_id", "unit_id", "staff_id"]
          },
        ]
      }
      erp_staff_units: {
        Row: {
          active: boolean
          company_id: string
          staff_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          staff_id: string
          unit_id: string
        }
        Update: {
          active?: boolean
          company_id?: string
          staff_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_staff_units_company_id_staff_id_fkey"
            columns: ["company_id", "staff_id"]
            isOneToOne: false
            referencedRelation: "erp_staff"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "erp_staff_units_company_id_unit_id_fkey"
            columns: ["company_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "erp_units"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      erp_tutors: {
        Row: {
          active: boolean
          company_id: string
          id: string
          name: string
          phone: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company_id: string
          id?: string
          name: string
          phone?: string
          unit_id: string
        }
        Update: {
          active?: boolean
          company_id?: string
          id?: string
          name?: string
          phone?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_tutors_company_id_unit_id_fkey"
            columns: ["company_id", "unit_id"]
            isOneToOne: false
            referencedRelation: "erp_units"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      erp_units: {
        Row: {
          active: boolean
          address: string
          company_id: string
          created_at: string
          id: string
          name: string
          timezone_name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          address?: string
          company_id: string
          created_at?: string
          id?: string
          name: string
          timezone_name?: string
        }
        Update: {
          active?: boolean
          address?: string
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          timezone_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "erp_units_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "erp_companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      erp_agenda_availability_v1: {
        Args: {
          p_closes: string
          p_date: string
          p_duration: number
          p_opens: string
          p_staff: string
          p_unit: string
        }
        Returns: Json
      }
      erp_agenda_conflicts_v1: {
        Args: {
          p_company: string
          p_date: string
          p_duration: number
          p_staff: string
          p_time: string
          p_unit: string
        }
        Returns: Json
      }
      erp_agenda_create_v1: {
        Args: {
          p_date: string
          p_duration: number
          p_key?: string
          p_notes?: string
          p_pet: string
          p_service_type: string
          p_staff: string
          p_time: string
          p_tutor: string
          p_unit: string
        }
        Returns: Json
      }
      erp_agenda_list_v1: {
        Args: {
          p_company?: string
          p_date?: string
          p_staff?: string
          p_unit?: string
        }
        Returns: Json
      }
      erp_agenda_update_status_v1: {
        Args: {
          p_action: string
          p_appointment: string
          p_date?: string
          p_reason?: string
          p_time?: string
        }
        Returns: Json
      }
      erp_reschedule_v1: {
        Args: {
          p_appointment: string
          p_command: string
          p_company: string
          p_start: string
          p_unit: string
        }
        Returns: {
          company_id: string
          created_at: string
          created_by: string
          duration_minutes: number
          end_at: string
          id: string
          lane_no: number
          notes: string
          pet_id: string
          price_cents: number
          resource_id: string | null
          service_id: string
          staff_id: string
          start_at: string
          status: string
          tutor_id: string
          unit_id: string
        }
        SetofOptions: {
          from: "*"
          to: "erp_appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      erp_reserve_v1: {
        Args: {
          p_command: string
          p_company: string
          p_duration: number
          p_notes?: string
          p_pet: string
          p_resource: string
          p_service: string
          p_staff: string
          p_start: string
          p_tutor: string
          p_unit: string
        }
        Returns: {
          company_id: string
          created_at: string
          created_by: string
          duration_minutes: number
          end_at: string
          id: string
          lane_no: number
          notes: string
          pet_id: string
          price_cents: number
          resource_id: string | null
          service_id: string
          staff_id: string
          start_at: string
          status: string
          tutor_id: string
          unit_id: string
        }
        SetofOptions: {
          from: "*"
          to: "erp_appointments"
          isOneToOne: true
          isSetofReturn: false
        }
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

