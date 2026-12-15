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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      _backfill_iv_link_20260817: {
        Row: {
          captured_at: string
          customer_name_before: string | null
          new_customer_id: string | null
          prior_customer_id: string | null
          review_result: string | null
          tenant_id: string | null
          verdict: string | null
          verification_id: string
        }
        Insert: {
          captured_at?: string
          customer_name_before?: string | null
          new_customer_id?: string | null
          prior_customer_id?: string | null
          review_result?: string | null
          tenant_id?: string | null
          verdict?: string | null
          verification_id: string
        }
        Update: {
          captured_at?: string
          customer_name_before?: string | null
          new_customer_id?: string | null
          prior_customer_id?: string | null
          review_result?: string | null
          tenant_id?: string | null
          verdict?: string | null
          verification_id?: string
        }
        Relationships: []
      }
      _bk_inquiry_spelling_20260905: {
        Row: {
          captured_at: string | null
          col: string | null
          old_value: Json | null
          row_id: string | null
          src: string | null
        }
        Insert: {
          captured_at?: string | null
          col?: string | null
          old_value?: Json | null
          row_id?: string | null
          src?: string | null
        }
        Update: {
          captured_at?: string | null
          col?: string | null
          old_value?: Json | null
          row_id?: string | null
          src?: string | null
        }
        Relationships: []
      }
      _orphaned_data_audit: {
        Row: {
          cleaned_at: string | null
          id: number
          orphan_type: string
          record_id: string
          table_name: string
        }
        Insert: {
          cleaned_at?: string | null
          id?: number
          orphan_type: string
          record_id: string
          table_name: string
        }
        Update: {
          cleaned_at?: string | null
          id?: number
          orphan_type?: string
          record_id?: string
          table_name?: string
        }
        Relationships: []
      }
      _recover_orphan_customers_20260817: {
        Row: {
          action: string
          created_customer_id: string | null
          licence_omitted: boolean
          linked_customer_id: string | null
          name_used: string | null
          recorded_at: string
          tenant_id: string | null
          verification_id: string
        }
        Insert: {
          action: string
          created_customer_id?: string | null
          licence_omitted?: boolean
          linked_customer_id?: string | null
          name_used?: string | null
          recorded_at?: string
          tenant_id?: string | null
          verification_id: string
        }
        Update: {
          action?: string
          created_customer_id?: string | null
          licence_omitted?: boolean
          linked_customer_id?: string | null
          name_used?: string | null
          recorded_at?: string
          tenant_id?: string | null
          verification_id?: string
        }
        Relationships: []
      }
      _rollback_sabrina_20260818: {
        Row: {
          captured: string | null
          d1: string | null
          d2: string | null
          d3: string | null
          kind: string | null
          row_id: string | null
          status: string | null
        }
        Insert: {
          captured?: string | null
          d1?: string | null
          d2?: string | null
          d3?: string | null
          kind?: string | null
          row_id?: string | null
          status?: string | null
        }
        Update: {
          captured?: string | null
          d1?: string | null
          d2?: string | null
          d3?: string | null
          kind?: string | null
          row_id?: string | null
          status?: string | null
        }
        Relationships: []
      }
      _unlinked_for_review_20260817: {
        Row: {
          cust: string | null
          dob_corroborates: boolean | null
          doc: string | null
          new_customer_id: string | null
          recorded_at: string | null
          tenant: string | null
          verification_id: string | null
        }
        Insert: {
          cust?: string | null
          dob_corroborates?: boolean | null
          doc?: string | null
          new_customer_id?: string | null
          recorded_at?: string | null
          tenant?: string | null
          verification_id?: string | null
        }
        Update: {
          cust?: string | null
          dob_corroborates?: boolean | null
          doc?: string | null
          new_customer_id?: string | null
          recorded_at?: string | null
          tenant?: string | null
          verification_id?: string | null
        }
        Relationships: []
      }
      accounting_account_mappings: {
        Row: {
          created_at: string
          event_type: Database["public"]["Enums"]["financial_event_type"] | null
          external_account_code: string
          external_account_name: string | null
          external_tax_code: string | null
          external_tax_rate: number | null
          id: string
          is_default: boolean
          is_payment_account_sentinel: boolean
          provider: Database["public"]["Enums"]["accounting_provider"]
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          event_type?:
            | Database["public"]["Enums"]["financial_event_type"]
            | null
          external_account_code: string
          external_account_name?: string | null
          external_tax_code?: string | null
          external_tax_rate?: number | null
          id?: string
          is_default?: boolean
          is_payment_account_sentinel?: boolean
          provider: Database["public"]["Enums"]["accounting_provider"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          event_type?:
            | Database["public"]["Enums"]["financial_event_type"]
            | null
          external_account_code?: string
          external_account_name?: string | null
          external_tax_code?: string | null
          external_tax_rate?: number | null
          id?: string
          is_default?: boolean
          is_payment_account_sentinel?: boolean
          provider?: Database["public"]["Enums"]["accounting_provider"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounting_account_mappings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_account_mappings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "accounting_account_mappings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      accounting_connections: {
        Row: {
          access_token_secret_id: string | null
          connected_at: string
          connected_by: string | null
          created_at: string
          disconnected_at: string | null
          external_org_id: string
          external_org_name: string | null
          external_region: string | null
          id: string
          last_error: string | null
          last_synced_at: string | null
          provider: Database["public"]["Enums"]["accounting_provider"]
          refresh_failure_count: number
          refresh_token_secret_id: string | null
          status: Database["public"]["Enums"]["accounting_connection_status"]
          tenant_id: string
          token_expires_at: string | null
          updated_at: string
        }
        Insert: {
          access_token_secret_id?: string | null
          connected_at?: string
          connected_by?: string | null
          created_at?: string
          disconnected_at?: string | null
          external_org_id: string
          external_org_name?: string | null
          external_region?: string | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          provider: Database["public"]["Enums"]["accounting_provider"]
          refresh_failure_count?: number
          refresh_token_secret_id?: string | null
          status?: Database["public"]["Enums"]["accounting_connection_status"]
          tenant_id: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          access_token_secret_id?: string | null
          connected_at?: string
          connected_by?: string | null
          created_at?: string
          disconnected_at?: string | null
          external_org_id?: string
          external_org_name?: string | null
          external_region?: string | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          provider?: Database["public"]["Enums"]["accounting_provider"]
          refresh_failure_count?: number
          refresh_token_secret_id?: string | null
          status?: Database["public"]["Enums"]["accounting_connection_status"]
          tenant_id?: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounting_connections_connected_by_fkey"
            columns: ["connected_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_connections_connected_by_fkey"
            columns: ["connected_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "accounting_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "accounting_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      accounting_contact_links: {
        Row: {
          created_at: string
          customer_id: string
          external_contact_id: string
          external_contact_name: string | null
          id: string
          provider: Database["public"]["Enums"]["accounting_provider"]
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_id: string
          external_contact_id: string
          external_contact_name?: string | null
          id?: string
          provider: Database["public"]["Enums"]["accounting_provider"]
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          external_contact_id?: string
          external_contact_name?: string | null
          id?: string
          provider?: Database["public"]["Enums"]["accounting_provider"]
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounting_contact_links_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_contact_links_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "accounting_contact_links_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "accounting_contact_links_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "accounting_contact_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_contact_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "accounting_contact_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      accounting_oauth_state: {
        Row: {
          created_at: string
          expires_at: string
          initiated_by: string | null
          metadata: Json
          nonce: string
          provider: Database["public"]["Enums"]["accounting_provider"]
          redirect_back: string | null
          tenant_id: string
        }
        Insert: {
          created_at?: string
          expires_at?: string
          initiated_by?: string | null
          metadata?: Json
          nonce?: string
          provider: Database["public"]["Enums"]["accounting_provider"]
          redirect_back?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          initiated_by?: string | null
          metadata?: Json
          nonce?: string
          provider?: Database["public"]["Enums"]["accounting_provider"]
          redirect_back?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounting_oauth_state_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_oauth_state_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "accounting_oauth_state_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_oauth_state_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "accounting_oauth_state_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      admin_settings: {
        Row: {
          bonzah_brandon_email: string | null
          contact_form_enabled: boolean | null
          created_at: string | null
          id: string
          maintenance_banner_enabled: boolean
          maintenance_banner_message: string
          maintenance_banner_type: string
          notification_emails: string[] | null
          onboarding_digest_emails: string[]
          subscription_gate_disabled: boolean
          subscription_grace_days: number
          updated_at: string | null
        }
        Insert: {
          bonzah_brandon_email?: string | null
          contact_form_enabled?: boolean | null
          created_at?: string | null
          id?: string
          maintenance_banner_enabled?: boolean
          maintenance_banner_message?: string
          maintenance_banner_type?: string
          notification_emails?: string[] | null
          onboarding_digest_emails?: string[]
          subscription_gate_disabled?: boolean
          subscription_grace_days?: number
          updated_at?: string | null
        }
        Update: {
          bonzah_brandon_email?: string | null
          contact_form_enabled?: boolean | null
          created_at?: string | null
          id?: string
          maintenance_banner_enabled?: boolean
          maintenance_banner_message?: string
          maintenance_banner_type?: string
          notification_emails?: string[] | null
          onboarding_digest_emails?: string[]
          subscription_gate_disabled?: boolean
          subscription_grace_days?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      admin_todo_comments: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          todo_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          todo_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          todo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_todo_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_todo_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "admin_todo_comments_todo_id_fkey"
            columns: ["todo_id"]
            isOneToOne: false
            referencedRelation: "admin_todos"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_todos: {
        Row: {
          assignee_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          image_path: string | null
          image_url: string | null
          position: number
          priority: string
          status: string
          tenant_id: string
          title: string
          updated_at: string
        }
        Insert: {
          assignee_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          image_path?: string | null
          image_url?: string | null
          position?: number
          priority?: string
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          image_path?: string | null
          image_url?: string | null
          position?: number
          priority?: string
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_todos_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_todos_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "admin_todos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_todos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "admin_todos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_todos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "admin_todos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      agreement_templates: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean | null
          template_category: string
          template_content: string
          template_name: string
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          template_category?: string
          template_content: string
          template_name: string
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          template_category?: string
          template_content?: string
          template_name?: string
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agreement_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreement_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "agreement_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      ai_call_logs: {
        Row: {
          cache_hit: boolean
          created_at: string
          error: string | null
          function_name: string
          id: string
          input_tokens: number | null
          latency_ms: number | null
          lead_id: string | null
          model: string | null
          output_tokens: number | null
          payload_hash: string | null
          response_summary: Json | null
          status: string
          tenant_id: string
        }
        Insert: {
          cache_hit?: boolean
          created_at?: string
          error?: string | null
          function_name: string
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          lead_id?: string | null
          model?: string | null
          output_tokens?: number | null
          payload_hash?: string | null
          response_summary?: Json | null
          status?: string
          tenant_id: string
        }
        Update: {
          cache_hit?: boolean
          created_at?: string
          error?: string | null
          function_name?: string
          id?: string
          input_tokens?: number | null
          latency_ms?: number | null
          lead_id?: string | null
          model?: string | null
          output_tokens?: number | null
          payload_hash?: string | null
          response_summary?: Json | null
          status?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_call_logs_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_call_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_call_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "ai_call_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      app_users: {
        Row: {
          auth_user_id: string | null
          avatar_url: string | null
          created_at: string
          email: string
          feedback_last_prompted_at: string | null
          forwarding_number: string | null
          id: string
          is_active: boolean
          is_bonzah_partner: boolean
          is_primary_super_admin: boolean | null
          is_sales_agent: boolean
          is_super_admin: boolean | null
          must_change_password: boolean
          name: string | null
          role: string
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          auth_user_id?: string | null
          avatar_url?: string | null
          created_at?: string
          email: string
          feedback_last_prompted_at?: string | null
          forwarding_number?: string | null
          id?: string
          is_active?: boolean
          is_bonzah_partner?: boolean
          is_primary_super_admin?: boolean | null
          is_sales_agent?: boolean
          is_super_admin?: boolean | null
          must_change_password?: boolean
          name?: string | null
          role: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          auth_user_id?: string | null
          avatar_url?: string | null
          created_at?: string
          email?: string
          feedback_last_prompted_at?: string | null
          forwarding_number?: string | null
          id?: string
          is_active?: boolean
          is_bonzah_partner?: boolean
          is_primary_super_admin?: boolean | null
          is_sales_agent?: boolean
          is_super_admin?: boolean | null
          must_change_password?: boolean
          name?: string | null
          role?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "app_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      apply_form_config: {
        Row: {
          created_at: string
          hidden_steps: string[]
          required_overrides: Json
          tenant_id: string
          updated_at: string
          welcome_message: string | null
        }
        Insert: {
          created_at?: string
          hidden_steps?: string[]
          required_overrides?: Json
          tenant_id: string
          updated_at?: string
          welcome_message?: string | null
        }
        Update: {
          created_at?: string
          hidden_steps?: string[]
          required_overrides?: Json
          tenant_id?: string
          updated_at?: string
          welcome_message?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "apply_form_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apply_form_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "apply_form_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          activity_source: string
          actor_id: string | null
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string | null
          id: string
          is_super_admin_action: boolean | null
          target_user_id: string | null
          tenant_id: string | null
        }
        Insert: {
          action: string
          activity_source?: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          is_super_admin_action?: boolean | null
          target_user_id?: string | null
          tenant_id?: string | null
        }
        Update: {
          action?: string
          activity_source?: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          is_super_admin_action?: boolean | null
          target_user_id?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "audit_logs_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "audit_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "audit_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      authority_payments: {
        Row: {
          amount: number
          created_at: string | null
          fine_id: string
          id: string
          notes: string | null
          payment_date: string
          payment_method: string | null
          tenant_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string | null
          fine_id: string
          id?: string
          notes?: string | null
          payment_date: string
          payment_method?: string | null
          tenant_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          fine_id?: string
          id?: string
          notes?: string | null
          payment_date?: string
          payment_method?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "authority_payments_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: false
            referencedRelation: "fines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "authority_payments_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["fine_id"]
          },
          {
            foreignKeyName: "authority_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "authority_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "authority_payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      auto_extension_reminders: {
        Row: {
          amount: number | null
          channel: string
          created_at: string
          error_message: string | null
          extension_id: string | null
          id: string
          paid_at: string | null
          recipient: string | null
          reminder_type: string
          rental_id: string
          sent_at: string
          sent_by: string | null
          status: string
          stripe_checkout_session_id: string | null
          subject: string | null
          tenant_id: string
        }
        Insert: {
          amount?: number | null
          channel?: string
          created_at?: string
          error_message?: string | null
          extension_id?: string | null
          id?: string
          paid_at?: string | null
          recipient?: string | null
          reminder_type?: string
          rental_id: string
          sent_at?: string
          sent_by?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          subject?: string | null
          tenant_id: string
        }
        Update: {
          amount?: number | null
          channel?: string
          created_at?: string
          error_message?: string | null
          extension_id?: string | null
          id?: string
          paid_at?: string | null
          recipient?: string | null
          reminder_type?: string
          rental_id?: string
          sent_at?: string
          sent_by?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          subject?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "auto_extension_reminders_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extension_totals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auto_extension_reminders_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extensions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auto_extension_reminders_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auto_extension_reminders_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "auto_extension_reminders_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "auto_extension_reminders_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auto_extension_reminders_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "auto_extension_reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auto_extension_reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "auto_extension_reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      automation_event_queue: {
        Row: {
          attempts: number
          created_at: string
          entity_id: string
          entity_type: string
          event_type: string
          id: string
          last_error: string | null
          payload: Json
          processed: boolean
          processed_at: string | null
          tenant_id: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          entity_id: string
          entity_type: string
          event_type: string
          id?: string
          last_error?: string | null
          payload?: Json
          processed?: boolean
          processed_at?: string | null
          tenant_id: string
        }
        Update: {
          attempts?: number
          created_at?: string
          entity_id?: string
          entity_type?: string
          event_type?: string
          id?: string
          last_error?: string | null
          payload?: Json
          processed?: boolean
          processed_at?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_event_queue_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_event_queue_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "automation_event_queue_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      automation_run_logs: {
        Row: {
          error: string | null
          executed_at: string
          id: string
          output: Json | null
          run_id: string
          status: string
          step_id: string | null
        }
        Insert: {
          error?: string | null
          executed_at?: string
          id?: string
          output?: Json | null
          run_id: string
          status: string
          step_id?: string | null
        }
        Update: {
          error?: string | null
          executed_at?: string
          id?: string
          output?: Json | null
          run_id?: string
          status?: string
          step_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "automation_run_logs_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "automation_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_run_logs_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "automation_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_runs: {
        Row: {
          automation_id: string
          automation_version: number
          context: Json
          current_step_id: string | null
          ended_at: string | null
          entity_id: string
          entity_type: string
          error_message: string | null
          id: string
          resume_at: string | null
          started_at: string
          status: string
          tenant_id: string
          triggered_by: string
          triggered_by_event: string | null
          triggered_by_user: string | null
        }
        Insert: {
          automation_id: string
          automation_version: number
          context?: Json
          current_step_id?: string | null
          ended_at?: string | null
          entity_id: string
          entity_type: string
          error_message?: string | null
          id?: string
          resume_at?: string | null
          started_at?: string
          status?: string
          tenant_id: string
          triggered_by: string
          triggered_by_event?: string | null
          triggered_by_user?: string | null
        }
        Update: {
          automation_id?: string
          automation_version?: number
          context?: Json
          current_step_id?: string | null
          ended_at?: string | null
          entity_id?: string
          entity_type?: string
          error_message?: string | null
          id?: string
          resume_at?: string | null
          started_at?: string
          status?: string
          tenant_id?: string
          triggered_by?: string
          triggered_by_event?: string | null
          triggered_by_user?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "automation_runs_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "automation_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "automation_runs_triggered_by_user_fkey"
            columns: ["triggered_by_user"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_runs_triggered_by_user_fkey"
            columns: ["triggered_by_user"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      automation_steps: {
        Row: {
          automation_id: string
          branch: string | null
          config: Json
          created_at: string
          id: string
          order_index: number
          parent_step_id: string | null
          step_type: string
          updated_at: string
        }
        Insert: {
          automation_id: string
          branch?: string | null
          config: Json
          created_at?: string
          id?: string
          order_index: number
          parent_step_id?: string | null
          step_type: string
          updated_at?: string
        }
        Update: {
          automation_id?: string
          branch?: string | null
          config?: Json
          created_at?: string
          id?: string
          order_index?: number
          parent_step_id?: string | null
          step_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "automation_steps_automation_id_fkey"
            columns: ["automation_id"]
            isOneToOne: false
            referencedRelation: "automations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automation_steps_parent_step_id_fkey"
            columns: ["parent_step_id"]
            isOneToOne: false
            referencedRelation: "automation_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      automations: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          published_at: string | null
          published_snapshot: Json | null
          status: string
          tenant_id: string
          trigger_config: Json
          trigger_type: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          published_at?: string | null
          published_snapshot?: Json | null
          status?: string
          tenant_id: string
          trigger_config?: Json
          trigger_type: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          published_at?: string | null
          published_snapshot?: Json | null
          status?: string
          tenant_id?: string
          trigger_config?: Json
          trigger_type?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "automations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "automations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "automations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "automations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "automations_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      backfill_jobs: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          date_from: string | null
          date_to: string
          failed_events: number
          id: string
          last_error: string | null
          processed_events: number
          provider: Database["public"]["Enums"]["accounting_provider"]
          started_at: string | null
          status: Database["public"]["Enums"]["backfill_job_status"]
          tenant_id: string
          total_events: number
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          date_from?: string | null
          date_to: string
          failed_events?: number
          id?: string
          last_error?: string | null
          processed_events?: number
          provider: Database["public"]["Enums"]["accounting_provider"]
          started_at?: string | null
          status?: Database["public"]["Enums"]["backfill_job_status"]
          tenant_id: string
          total_events?: number
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          date_from?: string | null
          date_to?: string
          failed_events?: number
          id?: string
          last_error?: string | null
          processed_events?: number
          provider?: Database["public"]["Enums"]["accounting_provider"]
          started_at?: string | null
          status?: Database["public"]["Enums"]["backfill_job_status"]
          tenant_id?: string
          total_events?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "backfill_jobs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "backfill_jobs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "backfill_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "backfill_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "backfill_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      blacklist_entries: {
        Row: {
          added_by: string | null
          created_at: string
          email_lower: string | null
          full_name: string | null
          id: string
          licence_number: string | null
          notes: string | null
          phone_normalised: string | null
          reason: string
          source_customer_id: string | null
          source_lead_id: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          added_by?: string | null
          created_at?: string
          email_lower?: string | null
          full_name?: string | null
          id?: string
          licence_number?: string | null
          notes?: string | null
          phone_normalised?: string | null
          reason: string
          source_customer_id?: string | null
          source_lead_id?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          email_lower?: string | null
          full_name?: string | null
          id?: string
          licence_number?: string | null
          notes?: string | null
          phone_normalised?: string | null
          reason?: string
          source_customer_id?: string | null
          source_lead_id?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blacklist_entries_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blacklist_entries_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "blacklist_entries_source_customer_id_fkey"
            columns: ["source_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blacklist_entries_source_customer_id_fkey"
            columns: ["source_customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "blacklist_entries_source_customer_id_fkey"
            columns: ["source_customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "blacklist_entries_source_customer_id_fkey"
            columns: ["source_customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "blacklist_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blacklist_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "blacklist_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      blocked_dates: {
        Row: {
          created_at: string | null
          created_by: string | null
          end_date: string
          id: string
          reason: string | null
          reason_code: string | null
          source_type: string
          start_date: string
          tenant_id: string | null
          turo_job_id: string | null
          turo_reservation_uid: string | null
          vehicle_id: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          end_date: string
          id?: string
          reason?: string | null
          reason_code?: string | null
          source_type?: string
          start_date: string
          tenant_id?: string | null
          turo_job_id?: string | null
          turo_reservation_uid?: string | null
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          end_date?: string
          id?: string
          reason?: string | null
          reason_code?: string | null
          source_type?: string
          start_date?: string
          tenant_id?: string | null
          turo_job_id?: string | null
          turo_reservation_uid?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blocked_dates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocked_dates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "blocked_dates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "blocked_dates_turo_job_fkey"
            columns: ["turo_job_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocked_dates_turo_job_fkey"
            columns: ["turo_job_id"]
            isOneToOne: false
            referencedRelation: "turo_sync_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocked_dates_turo_reservation_fkey"
            columns: ["turo_reservation_uid"]
            isOneToOne: false
            referencedRelation: "turo_bridge_reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocked_dates_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "blocked_dates_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocked_dates_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "blocked_dates_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "blocked_dates_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      blocked_identities: {
        Row: {
          blocked_by: string | null
          created_at: string | null
          customer_name: string | null
          id: string
          identity_number: string
          identity_type: string
          is_active: boolean | null
          notes: string | null
          reason: string
          tenant_id: string | null
          updated_at: string | null
        }
        Insert: {
          blocked_by?: string | null
          created_at?: string | null
          customer_name?: string | null
          id?: string
          identity_number: string
          identity_type: string
          is_active?: boolean | null
          notes?: string | null
          reason: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          blocked_by?: string | null
          created_at?: string | null
          customer_name?: string | null
          id?: string
          identity_number?: string
          identity_type?: string
          is_active?: boolean | null
          notes?: string | null
          reason?: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blocked_identities_blocked_by_fkey"
            columns: ["blocked_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocked_identities_blocked_by_fkey"
            columns: ["blocked_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "blocked_identities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocked_identities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "blocked_identities_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      blog_categories: {
        Row: {
          created_at: string | null
          description: string | null
          display_order: number | null
          id: string
          name: string
          slug: string
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          display_order?: number | null
          id?: string
          name: string
          slug: string
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          display_order?: number | null
          id?: string
          name?: string
          slug?: string
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blog_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "blog_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      blog_post_versions: {
        Row: {
          content: string
          created_at: string | null
          created_by: string | null
          excerpt: string | null
          id: string
          metadata: Json | null
          post_id: string
          tenant_id: string
          title: string
          version_number: number
        }
        Insert: {
          content: string
          created_at?: string | null
          created_by?: string | null
          excerpt?: string | null
          id?: string
          metadata?: Json | null
          post_id: string
          tenant_id: string
          title: string
          version_number: number
        }
        Update: {
          content?: string
          created_at?: string | null
          created_by?: string | null
          excerpt?: string | null
          id?: string
          metadata?: Json | null
          post_id?: string
          tenant_id?: string
          title?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "blog_post_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_post_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "blog_post_versions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_post_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_post_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "blog_post_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          author_id: string | null
          author_name: string | null
          canonical_url: string | null
          category_id: string | null
          content: string | null
          created_at: string | null
          excerpt: string | null
          featured_image_url: string | null
          id: string
          is_featured: boolean | null
          meta_description: string | null
          meta_keywords: string | null
          meta_title: string | null
          noindex: boolean | null
          published_at: string | null
          published_by: string | null
          reading_time_minutes: number | null
          slug: string
          status: string
          tenant_id: string
          title: string
          updated_at: string | null
        }
        Insert: {
          author_id?: string | null
          author_name?: string | null
          canonical_url?: string | null
          category_id?: string | null
          content?: string | null
          created_at?: string | null
          excerpt?: string | null
          featured_image_url?: string | null
          id?: string
          is_featured?: boolean | null
          meta_description?: string | null
          meta_keywords?: string | null
          meta_title?: string | null
          noindex?: boolean | null
          published_at?: string | null
          published_by?: string | null
          reading_time_minutes?: number | null
          slug: string
          status?: string
          tenant_id: string
          title: string
          updated_at?: string | null
        }
        Update: {
          author_id?: string | null
          author_name?: string | null
          canonical_url?: string | null
          category_id?: string | null
          content?: string | null
          created_at?: string | null
          excerpt?: string | null
          featured_image_url?: string | null
          id?: string
          is_featured?: boolean | null
          meta_description?: string | null
          meta_keywords?: string | null
          meta_title?: string | null
          noindex?: boolean | null
          published_at?: string | null
          published_by?: string | null
          reading_time_minutes?: number | null
          slug?: string
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blog_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "blog_posts_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "blog_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "blog_posts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_posts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "blog_posts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      bonzah_api_pushes: {
        Row: {
          error_code: string | null
          error_message: string | null
          finished_at: string | null
          http_status: number | null
          id: string
          mode: string
          partner_id: string | null
          payload_field_count: number | null
          payload_sha256: string | null
          requested_by: string | null
          started_at: string
          status: string
          submission_id: string
          tenant_id: string
          validation_errors: Json
        }
        Insert: {
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          mode: string
          partner_id?: string | null
          payload_field_count?: number | null
          payload_sha256?: string | null
          requested_by?: string | null
          started_at?: string
          status: string
          submission_id: string
          tenant_id: string
          validation_errors?: Json
        }
        Update: {
          error_code?: string | null
          error_message?: string | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          mode?: string
          partner_id?: string | null
          payload_field_count?: number | null
          payload_sha256?: string | null
          requested_by?: string | null
          started_at?: string
          status?: string
          submission_id?: string
          tenant_id?: string
          validation_errors?: Json
        }
        Relationships: [
          {
            foreignKeyName: "bonzah_api_pushes_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_api_pushes_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "bonzah_api_pushes_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "bonzah_onboarding_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_api_pushes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_api_pushes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "bonzah_api_pushes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      bonzah_insurance_policies: {
        Row: {
          chain_id: string | null
          coverage_types: Json
          created_at: string | null
          customer_id: string
          extension_id: string | null
          id: string
          payment_id: string | null
          pickup_state: string
          policy_id: string | null
          policy_issued_at: string | null
          policy_no: string | null
          policy_type: string
          premium_amount: number
          quote_id: string
          quote_no: string | null
          rental_id: string | null
          renter_details: Json
          status: string
          tenant_id: string | null
          trip_end_date: string
          trip_start_date: string
          updated_at: string | null
        }
        Insert: {
          chain_id?: string | null
          coverage_types: Json
          created_at?: string | null
          customer_id: string
          extension_id?: string | null
          id?: string
          payment_id?: string | null
          pickup_state: string
          policy_id?: string | null
          policy_issued_at?: string | null
          policy_no?: string | null
          policy_type?: string
          premium_amount: number
          quote_id: string
          quote_no?: string | null
          rental_id?: string | null
          renter_details: Json
          status?: string
          tenant_id?: string | null
          trip_end_date: string
          trip_start_date: string
          updated_at?: string | null
        }
        Update: {
          chain_id?: string | null
          coverage_types?: Json
          created_at?: string | null
          customer_id?: string
          extension_id?: string | null
          id?: string
          payment_id?: string | null
          pickup_state?: string
          policy_id?: string | null
          policy_issued_at?: string | null
          policy_no?: string | null
          policy_type?: string
          premium_amount?: number
          quote_id?: string
          quote_no?: string | null
          rental_id?: string | null
          renter_details?: Json
          status?: string
          tenant_id?: string | null
          trip_end_date?: string
          trip_start_date?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bonzah_insurance_policies_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_insurance_policies_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "bonzah_insurance_policies_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "bonzah_insurance_policies_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "bonzah_insurance_policies_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extension_totals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_insurance_policies_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extensions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_insurance_policies_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_insurance_policies_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "bonzah_insurance_policies_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "bonzah_insurance_policies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_insurance_policies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "bonzah_insurance_policies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      bonzah_onboarding_drafts: {
        Row: {
          created_at: string
          draft: Json
          tenant_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          draft?: Json
          tenant_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          draft?: Json
          tenant_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bonzah_onboarding_drafts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_onboarding_drafts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "bonzah_onboarding_drafts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "bonzah_onboarding_drafts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_onboarding_drafts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      bonzah_onboarding_submissions: {
        Row: {
          activated_at: string | null
          admin_note: string | null
          ai_confidence: number | null
          ai_generated_at: string | null
          ai_reasons: Json | null
          ai_recommendation: string | null
          ai_red_flags: Json | null
          ai_summary: string | null
          business_legal_name: string
          business_trade_name: string
          created_at: string
          data: Json
          ein: string | null
          file_urls: Json
          id: string
          partner_message: string | null
          primary_contact_email: string
          primary_contact_first_name: string | null
          primary_contact_last_name: string | null
          primary_contact_phone: string | null
          quiz_passed: boolean | null
          quiz_score: number | null
          quiz_total: number | null
          reject_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string
          submitted_by: string | null
          tenant_id: string
          training_completed_at: string | null
          updated_at: string
        }
        Insert: {
          activated_at?: string | null
          admin_note?: string | null
          ai_confidence?: number | null
          ai_generated_at?: string | null
          ai_reasons?: Json | null
          ai_recommendation?: string | null
          ai_red_flags?: Json | null
          ai_summary?: string | null
          business_legal_name: string
          business_trade_name: string
          created_at?: string
          data?: Json
          ein?: string | null
          file_urls?: Json
          id?: string
          partner_message?: string | null
          primary_contact_email: string
          primary_contact_first_name?: string | null
          primary_contact_last_name?: string | null
          primary_contact_phone?: string | null
          quiz_passed?: boolean | null
          quiz_score?: number | null
          quiz_total?: number | null
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
          submitted_by?: string | null
          tenant_id: string
          training_completed_at?: string | null
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          admin_note?: string | null
          ai_confidence?: number | null
          ai_generated_at?: string | null
          ai_reasons?: Json | null
          ai_recommendation?: string | null
          ai_red_flags?: Json | null
          ai_summary?: string | null
          business_legal_name?: string
          business_trade_name?: string
          created_at?: string
          data?: Json
          ein?: string | null
          file_urls?: Json
          id?: string
          partner_message?: string | null
          primary_contact_email?: string
          primary_contact_first_name?: string | null
          primary_contact_last_name?: string | null
          primary_contact_phone?: string | null
          quiz_passed?: boolean | null
          quiz_score?: number | null
          quiz_total?: number | null
          reject_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
          submitted_by?: string | null
          tenant_id?: string
          training_completed_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bonzah_onboarding_submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_onboarding_submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "bonzah_onboarding_submissions_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_onboarding_submissions_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "bonzah_onboarding_submissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_onboarding_submissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "bonzah_onboarding_submissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      bonzah_partner_assignments: {
        Row: {
          app_user_id: string
          assigned_at: string
          assigned_by: string | null
          id: string
          tenant_id: string
        }
        Insert: {
          app_user_id: string
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          tenant_id: string
        }
        Update: {
          app_user_id?: string
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bonzah_partner_assignments_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_partner_assignments_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "bonzah_partner_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_partner_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "bonzah_partner_assignments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_partner_assignments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "bonzah_partner_assignments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      bonzah_quiz_questions: {
        Row: {
          correct_option_index: number
          created_at: string
          id: string
          is_active: boolean
          options: Json
          question: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          correct_option_index: number
          created_at?: string
          id?: string
          is_active?: boolean
          options?: Json
          question: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          correct_option_index?: number
          created_at?: string
          id?: string
          is_active?: boolean
          options?: Json
          question?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      bonzah_submission_events: {
        Row: {
          actor_id: string | null
          actor_type: string
          created_at: string
          event_type: string
          id: string
          metadata: Json
          note: string | null
          submission_id: string
          tenant_id: string
        }
        Insert: {
          actor_id?: string | null
          actor_type: string
          created_at?: string
          event_type: string
          id?: string
          metadata?: Json
          note?: string | null
          submission_id: string
          tenant_id: string
        }
        Update: {
          actor_id?: string | null
          actor_type?: string
          created_at?: string
          event_type?: string
          id?: string
          metadata?: Json
          note?: string | null
          submission_id?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bonzah_submission_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_submission_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "bonzah_submission_events_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "bonzah_onboarding_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_submission_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bonzah_submission_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "bonzah_submission_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      bonzah_training_videos: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          loom_url: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          loom_url: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          loom_url?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      call_logs: {
        Row: {
          ai_action_items: Json | null
          ai_summary: string | null
          caller_id: string | null
          caller_type: string
          channel_id: string | null
          created_at: string | null
          customer_id: string | null
          direction: string
          duration_seconds: number | null
          ended_at: string | null
          from_number: string | null
          id: string
          recording_sid: string | null
          recording_url: string | null
          started_at: string | null
          status: string
          tenant_id: string
          to_number: string | null
          transcript: string | null
          twilio_call_sid: string | null
          updated_at: string | null
        }
        Insert: {
          ai_action_items?: Json | null
          ai_summary?: string | null
          caller_id?: string | null
          caller_type: string
          channel_id?: string | null
          created_at?: string | null
          customer_id?: string | null
          direction: string
          duration_seconds?: number | null
          ended_at?: string | null
          from_number?: string | null
          id?: string
          recording_sid?: string | null
          recording_url?: string | null
          started_at?: string | null
          status?: string
          tenant_id: string
          to_number?: string | null
          transcript?: string | null
          twilio_call_sid?: string | null
          updated_at?: string | null
        }
        Update: {
          ai_action_items?: Json | null
          ai_summary?: string | null
          caller_id?: string | null
          caller_type?: string
          channel_id?: string | null
          created_at?: string | null
          customer_id?: string | null
          direction?: string
          duration_seconds?: number | null
          ended_at?: string | null
          from_number?: string | null
          id?: string
          recording_sid?: string | null
          recording_url?: string | null
          started_at?: string | null
          status?: string
          tenant_id?: string
          to_number?: string | null
          transcript?: string | null
          twilio_call_sid?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "call_logs_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_logs_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_logs_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "call_logs_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "call_logs_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "call_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "call_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "call_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      chat_channel_messages: {
        Row: {
          channel: string
          channel_id: string
          content: string
          created_at: string | null
          external_id: string | null
          external_status: string | null
          from_number: string | null
          id: number
          is_read: boolean
          metadata: Json | null
          read_at: string | null
          sender_id: string
          sender_type: string
        }
        Insert: {
          channel?: string
          channel_id: string
          content: string
          created_at?: string | null
          external_id?: string | null
          external_status?: string | null
          from_number?: string | null
          id?: number
          is_read?: boolean
          metadata?: Json | null
          read_at?: string | null
          sender_id: string
          sender_type: string
        }
        Update: {
          channel?: string
          channel_id?: string
          content?: string
          created_at?: string | null
          external_id?: string | null
          external_status?: string | null
          from_number?: string | null
          id?: number
          is_read?: boolean
          metadata?: Json | null
          read_at?: string | null
          sender_id?: string
          sender_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_channel_messages_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_channel_participants: {
        Row: {
          channel_id: string
          created_at: string | null
          id: string
          is_muted: boolean
          is_online: boolean
          last_read_at: string | null
          last_seen_at: string | null
          participant_id: string
          participant_type: string
          unread_count: number
        }
        Insert: {
          channel_id: string
          created_at?: string | null
          id?: string
          is_muted?: boolean
          is_online?: boolean
          last_read_at?: string | null
          last_seen_at?: string | null
          participant_id: string
          participant_type: string
          unread_count?: number
        }
        Update: {
          channel_id?: string
          created_at?: string | null
          id?: string
          is_muted?: boolean
          is_online?: boolean
          last_read_at?: string | null
          last_seen_at?: string | null
          participant_id?: string
          participant_type?: string
          unread_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "chat_channel_participants_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_channels: {
        Row: {
          created_at: string | null
          customer_id: string
          id: string
          last_channel: string | null
          last_message_at: string | null
          status: string
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          customer_id: string
          id?: string
          last_channel?: string | null
          last_message_at?: string | null
          status?: string
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          customer_id?: string
          id?: string
          last_channel?: string | null
          last_message_at?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_channels_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_channels_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "chat_channels_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "chat_channels_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "chat_channels_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_channels_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "chat_channels_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          chart_data: Json | null
          content: string
          conversation_id: string
          created_at: string | null
          id: number
          role: string
          sources: Json | null
          tenant_id: string
          user_id: string | null
        }
        Insert: {
          chart_data?: Json | null
          content: string
          conversation_id?: string
          created_at?: string | null
          id?: number
          role: string
          sources?: Json | null
          tenant_id: string
          user_id?: string | null
        }
        Update: {
          chart_data?: Json | null
          content?: string
          conversation_id?: string
          created_at?: string | null
          id?: number
          role?: string
          sources?: Json | null
          tenant_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "chat_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      cmd_verifications: {
        Row: {
          active_status: string | null
          applicant_verification_id: string | null
          applicant_verification_req_guid_id: string | null
          carrier: string | null
          cmd_verification_id: string | null
          consumer_email: string | null
          consumer_first_name: string | null
          consumer_last_name: string | null
          consumer_phone: string | null
          created_at: string | null
          customer_id: string | null
          error_message: string | null
          id: string
          initiated_by: string | null
          is_monitoring: boolean | null
          license_status: string | null
          magic_link_generated_at: string | null
          magic_link_url: string | null
          policy_status: string | null
          rental_id: string
          status: string
          tenant_id: string
          updated_at: string | null
          verification_results: Json | null
          verification_type: string
          webhook_payload: Json | null
          webhook_received_at: string | null
        }
        Insert: {
          active_status?: string | null
          applicant_verification_id?: string | null
          applicant_verification_req_guid_id?: string | null
          carrier?: string | null
          cmd_verification_id?: string | null
          consumer_email?: string | null
          consumer_first_name?: string | null
          consumer_last_name?: string | null
          consumer_phone?: string | null
          created_at?: string | null
          customer_id?: string | null
          error_message?: string | null
          id?: string
          initiated_by?: string | null
          is_monitoring?: boolean | null
          license_status?: string | null
          magic_link_generated_at?: string | null
          magic_link_url?: string | null
          policy_status?: string | null
          rental_id: string
          status?: string
          tenant_id: string
          updated_at?: string | null
          verification_results?: Json | null
          verification_type: string
          webhook_payload?: Json | null
          webhook_received_at?: string | null
        }
        Update: {
          active_status?: string | null
          applicant_verification_id?: string | null
          applicant_verification_req_guid_id?: string | null
          carrier?: string | null
          cmd_verification_id?: string | null
          consumer_email?: string | null
          consumer_first_name?: string | null
          consumer_last_name?: string | null
          consumer_phone?: string | null
          created_at?: string | null
          customer_id?: string | null
          error_message?: string | null
          id?: string
          initiated_by?: string | null
          is_monitoring?: boolean | null
          license_status?: string | null
          magic_link_generated_at?: string | null
          magic_link_url?: string | null
          policy_status?: string | null
          rental_id?: string
          status?: string
          tenant_id?: string
          updated_at?: string | null
          verification_results?: Json | null
          verification_type?: string
          webhook_payload?: Json | null
          webhook_received_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cmd_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cmd_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "cmd_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "cmd_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "cmd_verifications_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cmd_verifications_initiated_by_fkey"
            columns: ["initiated_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "cmd_verifications_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cmd_verifications_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "cmd_verifications_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "cmd_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cmd_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "cmd_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      cmd_webhook_events: {
        Row: {
          error: string | null
          event_name: string | null
          external_uuid: string | null
          id: string
          identity_verification_id: string | null
          object_type: string | null
          payload: Json
          processed: boolean
          received_at: string
          signature_header: string | null
          signature_valid: boolean
        }
        Insert: {
          error?: string | null
          event_name?: string | null
          external_uuid?: string | null
          id?: string
          identity_verification_id?: string | null
          object_type?: string | null
          payload: Json
          processed?: boolean
          received_at?: string
          signature_header?: string | null
          signature_valid?: boolean
        }
        Update: {
          error?: string | null
          event_name?: string | null
          external_uuid?: string | null
          id?: string
          identity_verification_id?: string | null
          object_type?: string | null
          payload?: Json
          processed?: boolean
          received_at?: string
          signature_header?: string | null
          signature_valid?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "cmd_webhook_events_identity_verification_id_fkey"
            columns: ["identity_verification_id"]
            isOneToOne: false
            referencedRelation: "identity_verifications"
            referencedColumns: ["id"]
          },
        ]
      }
      cms_media: {
        Row: {
          alt_text: string | null
          created_at: string | null
          file_name: string
          file_size: number | null
          file_url: string
          folder: string | null
          id: string
          mime_type: string | null
          tenant_id: string | null
          uploaded_by: string | null
        }
        Insert: {
          alt_text?: string | null
          created_at?: string | null
          file_name: string
          file_size?: number | null
          file_url: string
          folder?: string | null
          id?: string
          mime_type?: string | null
          tenant_id?: string | null
          uploaded_by?: string | null
        }
        Update: {
          alt_text?: string | null
          created_at?: string | null
          file_name?: string
          file_size?: number | null
          file_url?: string
          folder?: string | null
          id?: string
          mime_type?: string | null
          tenant_id?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cms_media_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cms_media_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "cms_media_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "cms_media_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cms_media_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      cms_page_sections: {
        Row: {
          content: Json
          created_at: string | null
          display_order: number | null
          draft_content: Json | null
          id: string
          is_visible: boolean | null
          page_id: string | null
          section_key: string
          tenant_id: string | null
          updated_at: string | null
        }
        Insert: {
          content?: Json
          created_at?: string | null
          display_order?: number | null
          draft_content?: Json | null
          id?: string
          is_visible?: boolean | null
          page_id?: string | null
          section_key: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          content?: Json
          created_at?: string | null
          display_order?: number | null
          draft_content?: Json | null
          id?: string
          is_visible?: boolean | null
          page_id?: string | null
          section_key?: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cms_page_sections_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "cms_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cms_page_sections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cms_page_sections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "cms_page_sections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      cms_page_versions: {
        Row: {
          content: Json
          created_at: string | null
          created_by: string | null
          id: string
          notes: string | null
          page_id: string | null
          tenant_id: string | null
          version_number: number
        }
        Insert: {
          content: Json
          created_at?: string | null
          created_by?: string | null
          id?: string
          notes?: string | null
          page_id?: string | null
          tenant_id?: string | null
          version_number: number
        }
        Update: {
          content?: Json
          created_at?: string | null
          created_by?: string | null
          id?: string
          notes?: string | null
          page_id?: string | null
          tenant_id?: string | null
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "cms_page_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cms_page_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "cms_page_versions_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "cms_pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cms_page_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cms_page_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "cms_page_versions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      cms_pages: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          name: string
          published_at: string | null
          published_by: string | null
          slug: string
          status: string | null
          tenant_id: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          published_at?: string | null
          published_by?: string | null
          slug: string
          status?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          published_at?: string | null
          published_by?: string | null
          slug?: string
          status?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cms_pages_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cms_pages_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "cms_pages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cms_pages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "cms_pages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      contact_requests: {
        Row: {
          budget: string | null
          challenge: string | null
          company_name: string
          contact_name: string
          created_at: string | null
          current_platform: string | null
          email: string
          fleet_size: string | null
          id: string
          main_booking_source: string | null
          message: string | null
          notes: string | null
          phone: string | null
          readiness: string | null
          source: string | null
          status: string | null
          tenant_id: string | null
        }
        Insert: {
          budget?: string | null
          challenge?: string | null
          company_name: string
          contact_name: string
          created_at?: string | null
          current_platform?: string | null
          email: string
          fleet_size?: string | null
          id?: string
          main_booking_source?: string | null
          message?: string | null
          notes?: string | null
          phone?: string | null
          readiness?: string | null
          source?: string | null
          status?: string | null
          tenant_id?: string | null
        }
        Update: {
          budget?: string | null
          challenge?: string | null
          company_name?: string
          contact_name?: string
          created_at?: string | null
          current_platform?: string | null
          email?: string
          fleet_size?: string | null
          id?: string
          main_booking_source?: string | null
          message?: string | null
          notes?: string | null
          phone?: string | null
          readiness?: string | null
          source?: string | null
          status?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contact_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "contact_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      conversation_messages: {
        Row: {
          attachments: Json
          body: string | null
          channel: string
          channel_message_id: string | null
          conversation_id: string
          created_at: string
          direction: string
          error: string | null
          id: string
          read_at: string | null
          sender_id: string | null
          sender_type: string
          status: string
          subject: string | null
          tenant_id: string
        }
        Insert: {
          attachments?: Json
          body?: string | null
          channel: string
          channel_message_id?: string | null
          conversation_id: string
          created_at?: string
          direction: string
          error?: string | null
          id?: string
          read_at?: string | null
          sender_id?: string | null
          sender_type: string
          status?: string
          subject?: string | null
          tenant_id: string
        }
        Update: {
          attachments?: Json
          body?: string | null
          channel?: string
          channel_message_id?: string | null
          conversation_id?: string
          created_at?: string
          direction?: string
          error?: string | null
          id?: string
          read_at?: string | null
          sender_id?: string | null
          sender_type?: string
          status?: string
          subject?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "conversation_messages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          customer_id: string | null
          id: string
          last_message_at: string | null
          lead_id: string | null
          tenant_id: string
          unread_count: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_id?: string | null
          id?: string
          last_message_at?: string | null
          lead_id?: string | null
          tenant_id: string
          unread_count?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string | null
          id?: string
          last_message_at?: string | null
          lead_id?: string | null
          tenant_id?: string
          unread_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "conversations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "conversations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "conversations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "conversations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      credit_costs: {
        Row: {
          category: string
          cost_credits: number
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          label: string
          updated_at: string
        }
        Insert: {
          category: string
          cost_credits?: number
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          label: string
          updated_at?: string
        }
        Update: {
          category?: string
          cost_credits?: number
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          label?: string
          updated_at?: string
        }
        Relationships: []
      }
      credit_packages: {
        Row: {
          bonus_credits: number
          created_at: string
          credits: number
          currency: string
          id: string
          is_active: boolean
          is_popular: boolean
          name: string
          price_cents: number
          sort_order: number
          stripe_price_id: string | null
          updated_at: string
        }
        Insert: {
          bonus_credits?: number
          created_at?: string
          credits: number
          currency?: string
          id?: string
          is_active?: boolean
          is_popular?: boolean
          name: string
          price_cents: number
          sort_order?: number
          stripe_price_id?: string | null
          updated_at?: string
        }
        Update: {
          bonus_credits?: number
          created_at?: string
          credits?: number
          currency?: string
          id?: string
          is_active?: boolean
          is_popular?: boolean
          name?: string
          price_cents?: number
          sort_order?: number
          stripe_price_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      credit_transactions: {
        Row: {
          amount: number
          balance_after: number
          category: string | null
          created_at: string
          description: string | null
          id: string
          is_test_mode: boolean
          package_id: string | null
          performed_by: string | null
          reference_id: string | null
          reference_type: string | null
          stripe_payment_id: string | null
          tenant_id: string
          type: Database["public"]["Enums"]["credit_transaction_type"]
          wallet_id: string
        }
        Insert: {
          amount: number
          balance_after: number
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_test_mode?: boolean
          package_id?: string | null
          performed_by?: string | null
          reference_id?: string | null
          reference_type?: string | null
          stripe_payment_id?: string | null
          tenant_id: string
          type: Database["public"]["Enums"]["credit_transaction_type"]
          wallet_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_test_mode?: boolean
          package_id?: string | null
          performed_by?: string | null
          reference_id?: string | null
          reference_type?: string | null
          stripe_payment_id?: string | null
          tenant_id?: string
          type?: Database["public"]["Enums"]["credit_transaction_type"]
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_transactions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "credit_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "credit_transactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_transactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "credit_transactions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "credit_transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "tenant_credit_wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      cron_runs: {
        Row: {
          error: string | null
          failed: number | null
          finished_at: string | null
          id: string
          job_name: string
          processed: number | null
          started_at: string
          succeeded: number | null
          total_due: number | null
          truncated: boolean | null
        }
        Insert: {
          error?: string | null
          failed?: number | null
          finished_at?: string | null
          id?: string
          job_name: string
          processed?: number | null
          started_at?: string
          succeeded?: number | null
          total_due?: number | null
          truncated?: boolean | null
        }
        Update: {
          error?: string | null
          failed?: number | null
          finished_at?: string | null
          id?: string
          job_name?: string
          processed?: number | null
          started_at?: string
          succeeded?: number | null
          total_due?: number | null
          truncated?: boolean | null
        }
        Relationships: []
      }
      customer_announcement_views: {
        Row: {
          announcement_id: string
          created_at: string
          customer_user_id: string
          dismissed_at: string | null
          id: string
          seen_at: string | null
          updated_at: string
        }
        Insert: {
          announcement_id: string
          created_at?: string
          customer_user_id: string
          dismissed_at?: string | null
          id?: string
          seen_at?: string | null
          updated_at?: string
        }
        Update: {
          announcement_id?: string
          created_at?: string
          customer_user_id?: string
          dismissed_at?: string | null
          id?: string
          seen_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_announcement_views_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "feature_announcement_stats"
            referencedColumns: ["announcement_id"]
          },
          {
            foreignKeyName: "customer_announcement_views_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "feature_announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_announcement_views_customer_user_id_fkey"
            columns: ["customer_user_id"]
            isOneToOne: false
            referencedRelation: "customer_users"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_documents: {
        Row: {
          ai_confidence_score: number | null
          ai_extracted_data: Json | null
          ai_scan_errors: string[] | null
          ai_scan_status: string | null
          ai_validation_score: number | null
          created_at: string | null
          customer_id: string
          document_name: string
          document_type: string
          end_date: string | null
          extension_id: string | null
          file_name: string | null
          file_size: number | null
          file_url: string | null
          fraud_risk_score: number | null
          id: string
          insurance_provider: string | null
          mime_type: string | null
          notes: string | null
          policy_end_date: string | null
          policy_number: string | null
          policy_start_date: string | null
          rental_id: string | null
          review_reasons: string[] | null
          scanned_at: string | null
          start_date: string | null
          status: string | null
          tenant_id: string | null
          updated_at: string
          uploaded_at: string | null
          vehicle_id: string | null
          verification_decision: string | null
          verified: boolean
        }
        Insert: {
          ai_confidence_score?: number | null
          ai_extracted_data?: Json | null
          ai_scan_errors?: string[] | null
          ai_scan_status?: string | null
          ai_validation_score?: number | null
          created_at?: string | null
          customer_id: string
          document_name: string
          document_type: string
          end_date?: string | null
          extension_id?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url?: string | null
          fraud_risk_score?: number | null
          id?: string
          insurance_provider?: string | null
          mime_type?: string | null
          notes?: string | null
          policy_end_date?: string | null
          policy_number?: string | null
          policy_start_date?: string | null
          rental_id?: string | null
          review_reasons?: string[] | null
          scanned_at?: string | null
          start_date?: string | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string
          uploaded_at?: string | null
          vehicle_id?: string | null
          verification_decision?: string | null
          verified?: boolean
        }
        Update: {
          ai_confidence_score?: number | null
          ai_extracted_data?: Json | null
          ai_scan_errors?: string[] | null
          ai_scan_status?: string | null
          ai_validation_score?: number | null
          created_at?: string | null
          customer_id?: string
          document_name?: string
          document_type?: string
          end_date?: string | null
          extension_id?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url?: string | null
          fraud_risk_score?: number | null
          id?: string
          insurance_provider?: string | null
          mime_type?: string | null
          notes?: string | null
          policy_end_date?: string | null
          policy_number?: string | null
          policy_start_date?: string | null
          rental_id?: string | null
          review_reasons?: string[] | null
          scanned_at?: string | null
          start_date?: string | null
          status?: string | null
          tenant_id?: string | null
          updated_at?: string
          uploaded_at?: string | null
          vehicle_id?: string | null
          verification_decision?: string | null
          verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "customer_documents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_documents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_documents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_documents_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extension_totals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extensions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "customer_documents_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "customer_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "customer_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "customer_documents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "customer_documents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "customer_documents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "customer_documents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      customer_notifications: {
        Row: {
          created_at: string | null
          customer_user_id: string
          id: string
          is_read: boolean | null
          link: string | null
          message: string
          metadata: Json | null
          tenant_id: string | null
          title: string
          type: string | null
        }
        Insert: {
          created_at?: string | null
          customer_user_id: string
          id?: string
          is_read?: boolean | null
          link?: string | null
          message: string
          metadata?: Json | null
          tenant_id?: string | null
          title: string
          type?: string | null
        }
        Update: {
          created_at?: string | null
          customer_user_id?: string
          id?: string
          is_read?: boolean | null
          link?: string | null
          message?: string
          metadata?: Json | null
          tenant_id?: string | null
          title?: string
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_notifications_customer_user_id_fkey"
            columns: ["customer_user_id"]
            isOneToOne: false
            referencedRelation: "customer_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "customer_notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      customer_registration_invites: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string
          customer_id: string | null
          expires_at: string
          id: string
          status: string
          tenant_id: string
          token: string
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by: string
          customer_id?: string | null
          expires_at: string
          id?: string
          status?: string
          tenant_id: string
          token?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string
          customer_id?: string | null
          expires_at?: string
          id?: string
          status?: string
          tenant_id?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_registration_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_registration_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "customer_registration_invites_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_registration_invites_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_registration_invites_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_registration_invites_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_registration_invites_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_registration_invites_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "customer_registration_invites_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      customer_review_summaries: {
        Row: {
          average_rating: number | null
          created_at: string | null
          customer_id: string
          generated_at: string | null
          id: string
          summary: string | null
          tenant_id: string
          total_reviews: number | null
          updated_at: string | null
        }
        Insert: {
          average_rating?: number | null
          created_at?: string | null
          customer_id: string
          generated_at?: string | null
          id?: string
          summary?: string | null
          tenant_id: string
          total_reviews?: number | null
          updated_at?: string | null
        }
        Update: {
          average_rating?: number | null
          created_at?: string | null
          customer_id?: string
          generated_at?: string | null
          id?: string
          summary?: string | null
          tenant_id?: string
          total_reviews?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_review_summaries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_review_summaries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_review_summaries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_review_summaries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_review_summaries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_review_summaries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "customer_review_summaries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      customer_users: {
        Row: {
          auth_user_id: string
          created_at: string | null
          customer_id: string
          email_verified: boolean | null
          email_verified_at: string | null
          id: string
          pending_email: string | null
          pending_email_expires_at: string | null
          pending_email_token: string | null
          tenant_id: string | null
          updated_at: string | null
        }
        Insert: {
          auth_user_id: string
          created_at?: string | null
          customer_id: string
          email_verified?: boolean | null
          email_verified_at?: string | null
          id?: string
          pending_email?: string | null
          pending_email_expires_at?: string | null
          pending_email_token?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          auth_user_id?: string
          created_at?: string | null
          customer_id?: string
          email_verified?: boolean | null
          email_verified_at?: string | null
          id?: string
          pending_email?: string | null
          pending_email_expires_at?: string | null
          pending_email_token?: string | null
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_users_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_users_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_users_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_users_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "customer_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "customer_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      customers: {
        Row: {
          address_city: string | null
          address_state: string | null
          address_street: string | null
          address_zip: string | null
          blocked_at: string | null
          blocked_reason: string | null
          company_name: string | null
          company_registration: string | null
          created_at: string | null
          customer_type: string | null
          date_of_birth: string | null
          email: string | null
          high_switcher: boolean | null
          id: string
          id_number: string | null
          identity_verification_status: string | null
          is_blocked: boolean | null
          is_gig_driver: boolean | null
          license_number: string | null
          license_state: string | null
          name: string
          nok_address: string | null
          nok_email: string | null
          nok_full_name: string | null
          nok_phone: string | null
          nok_relationship: string | null
          phone: string | null
          profile_photo_url: string | null
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          sms_consent: boolean
          sms_consent_at: string | null
          status: string | null
          stripe_customer_id: string | null
          stripe_customer_id_uae: string | null
          stripe_customer_id_uk: string | null
          tenant_id: string | null
          timezone: string | null
          turo_guest_ref: string | null
          turo_promotion_batch_id: string | null
          type: string
          updated_at: string
          whatsapp_opt_in: boolean | null
        }
        Insert: {
          address_city?: string | null
          address_state?: string | null
          address_street?: string | null
          address_zip?: string | null
          blocked_at?: string | null
          blocked_reason?: string | null
          company_name?: string | null
          company_registration?: string | null
          created_at?: string | null
          customer_type?: string | null
          date_of_birth?: string | null
          email?: string | null
          high_switcher?: boolean | null
          id?: string
          id_number?: string | null
          identity_verification_status?: string | null
          is_blocked?: boolean | null
          is_gig_driver?: boolean | null
          license_number?: string | null
          license_state?: string | null
          name: string
          nok_address?: string | null
          nok_email?: string | null
          nok_full_name?: string | null
          nok_phone?: string | null
          nok_relationship?: string | null
          phone?: string | null
          profile_photo_url?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          sms_consent?: boolean
          sms_consent_at?: string | null
          status?: string | null
          stripe_customer_id?: string | null
          stripe_customer_id_uae?: string | null
          stripe_customer_id_uk?: string | null
          tenant_id?: string | null
          timezone?: string | null
          turo_guest_ref?: string | null
          turo_promotion_batch_id?: string | null
          type: string
          updated_at?: string
          whatsapp_opt_in?: boolean | null
        }
        Update: {
          address_city?: string | null
          address_state?: string | null
          address_street?: string | null
          address_zip?: string | null
          blocked_at?: string | null
          blocked_reason?: string | null
          company_name?: string | null
          company_registration?: string | null
          created_at?: string | null
          customer_type?: string | null
          date_of_birth?: string | null
          email?: string | null
          high_switcher?: boolean | null
          id?: string
          id_number?: string | null
          identity_verification_status?: string | null
          is_blocked?: boolean | null
          is_gig_driver?: boolean | null
          license_number?: string | null
          license_state?: string | null
          name?: string
          nok_address?: string | null
          nok_email?: string | null
          nok_full_name?: string | null
          nok_phone?: string | null
          nok_relationship?: string | null
          phone?: string | null
          profile_photo_url?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          sms_consent?: boolean
          sms_consent_at?: string | null
          status?: string | null
          stripe_customer_id?: string | null
          stripe_customer_id_uae?: string | null
          stripe_customer_id_uk?: string | null
          tenant_id?: string | null
          timezone?: string | null
          turo_guest_ref?: string | null
          turo_promotion_batch_id?: string | null
          type?: string
          updated_at?: string
          whatsapp_opt_in?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_rejected_by_fkey"
            columns: ["rejected_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_rejected_by_fkey"
            columns: ["rejected_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "customers_turo_promotion_batch_fkey"
            columns: ["turo_promotion_batch_id"]
            isOneToOne: false
            referencedRelation: "turo_promotion_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_locations: {
        Row: {
          address: string
          collection_fee: number
          created_at: string
          delivery_fee: number
          id: string
          is_active: boolean
          is_collection_enabled: boolean
          is_delivery_enabled: boolean
          name: string
          sort_order: number
          tenant_id: string
          updated_at: string
        }
        Insert: {
          address: string
          collection_fee?: number
          created_at?: string
          delivery_fee?: number
          id?: string
          is_active?: boolean
          is_collection_enabled?: boolean
          is_delivery_enabled?: boolean
          name: string
          sort_order?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          address?: string
          collection_fee?: number
          created_at?: string
          delivery_fee?: number
          id?: string
          is_active?: boolean
          is_collection_enabled?: boolean
          is_delivery_enabled?: boolean
          name?: string
          sort_order?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "delivery_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "delivery_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      deposit_hold_links: {
        Row: {
          action: string
          actor: string | null
          amount_cents: number | null
          attempt_seq: number
          capture_before: string | null
          card_funding: string | null
          completed_at: string | null
          connect_account_id: string | null
          created_at: string
          currency: string | null
          disclosed_amount: number | null
          disclosure_ref: string | null
          error_code: string | null
          error_message: string | null
          estimate_inputs: Json | null
          extended_auth_status: string | null
          id: string
          idempotency_key: string | null
          outcome: string | null
          payment_intent_id: string | null
          platform_account: string | null
          rental_id: string
          stripe_mode: string | null
          superseded_pi_id: string | null
          tenant_id: string
        }
        Insert: {
          action: string
          actor?: string | null
          amount_cents?: number | null
          attempt_seq: number
          capture_before?: string | null
          card_funding?: string | null
          completed_at?: string | null
          connect_account_id?: string | null
          created_at?: string
          currency?: string | null
          disclosed_amount?: number | null
          disclosure_ref?: string | null
          error_code?: string | null
          error_message?: string | null
          estimate_inputs?: Json | null
          extended_auth_status?: string | null
          id?: string
          idempotency_key?: string | null
          outcome?: string | null
          payment_intent_id?: string | null
          platform_account?: string | null
          rental_id: string
          stripe_mode?: string | null
          superseded_pi_id?: string | null
          tenant_id: string
        }
        Update: {
          action?: string
          actor?: string | null
          amount_cents?: number | null
          attempt_seq?: number
          capture_before?: string | null
          card_funding?: string | null
          completed_at?: string | null
          connect_account_id?: string | null
          created_at?: string
          currency?: string | null
          disclosed_amount?: number | null
          disclosure_ref?: string | null
          error_code?: string | null
          error_message?: string | null
          estimate_inputs?: Json | null
          extended_auth_status?: string | null
          id?: string
          idempotency_key?: string | null
          outcome?: string | null
          payment_intent_id?: string | null
          platform_account?: string | null
          rental_id?: string
          stripe_mode?: string | null
          superseded_pi_id?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deposit_hold_links_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_hold_links_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "deposit_hold_links_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "deposit_hold_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_hold_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "deposit_hold_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      email_logs: {
        Row: {
          created_at: string | null
          error_message: string | null
          id: string
          metadata: Json | null
          recipient_email: string
          recipient_name: string | null
          sent_at: string | null
          status: string | null
          subject: string
          template: string
          tenant_id: string | null
        }
        Insert: {
          created_at?: string | null
          error_message?: string | null
          id?: string
          metadata?: Json | null
          recipient_email: string
          recipient_name?: string | null
          sent_at?: string | null
          status?: string | null
          subject: string
          template: string
          tenant_id?: string | null
        }
        Update: {
          created_at?: string | null
          error_message?: string | null
          id?: string
          metadata?: Json | null
          recipient_email?: string
          recipient_name?: string | null
          sent_at?: string | null
          status?: string | null
          subject?: string
          template?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "email_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      email_notification_prefs: {
        Row: {
          category: string
          created_at: string
          id: string
          is_enabled: boolean
          tenant_id: string
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          id?: string
          is_enabled?: boolean
          tenant_id: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          is_enabled?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_notification_prefs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_notification_prefs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "email_notification_prefs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      email_templates: {
        Row: {
          body: string | null
          category: string | null
          created_at: string | null
          id: string
          is_active: boolean | null
          name: string | null
          subject: string
          template_content: string
          template_key: string
          template_name: string
          tenant_id: string | null
          updated_at: string | null
          variables: Json | null
        }
        Insert: {
          body?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name?: string | null
          subject: string
          template_content: string
          template_key: string
          template_name: string
          tenant_id?: string | null
          updated_at?: string | null
          variables?: Json | null
        }
        Update: {
          body?: string | null
          category?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name?: string | null
          subject?: string
          template_content?: string
          template_key?: string
          template_name?: string
          tenant_id?: string | null
          updated_at?: string | null
          variables?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "email_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "email_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      enquiries: {
        Row: {
          created_at: string
          customer_email: string
          customer_id: string | null
          customer_name: string
          customer_phone: string
          description: string
          end_date: string
          id: string
          ip_address: unknown
          is_read: boolean
          read_at: string | null
          read_by: string | null
          source: string
          start_date: string
          status: string
          tenant_id: string
          updated_at: string
          user_agent: string | null
          vehicle_id: string | null
        }
        Insert: {
          created_at?: string
          customer_email: string
          customer_id?: string | null
          customer_name: string
          customer_phone: string
          description: string
          end_date: string
          id?: string
          ip_address?: unknown
          is_read?: boolean
          read_at?: string | null
          read_by?: string | null
          source?: string
          start_date: string
          status?: string
          tenant_id: string
          updated_at?: string
          user_agent?: string | null
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string
          customer_email?: string
          customer_id?: string | null
          customer_name?: string
          customer_phone?: string
          description?: string
          end_date?: string
          id?: string
          ip_address?: unknown
          is_read?: boolean
          read_at?: string | null
          read_by?: string | null
          source?: string
          start_date?: string
          status?: string
          tenant_id?: string
          updated_at?: string
          user_agent?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "enquiries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enquiries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "enquiries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "enquiries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "enquiries_read_by_fkey"
            columns: ["read_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enquiries_read_by_fkey"
            columns: ["read_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "enquiries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enquiries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "enquiries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "enquiries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "enquiries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enquiries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "enquiries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "enquiries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      esign_usage_log: {
        Row: {
          created_at: string
          currency: string
          customer_id: string | null
          customer_name: string | null
          id: string
          rental_id: string | null
          rental_ref: string | null
          stripe_event_id: string | null
          tenant_id: string
          unit_cost: number
        }
        Insert: {
          created_at?: string
          currency?: string
          customer_id?: string | null
          customer_name?: string | null
          id?: string
          rental_id?: string | null
          rental_ref?: string | null
          stripe_event_id?: string | null
          tenant_id: string
          unit_cost?: number
        }
        Update: {
          created_at?: string
          currency?: string
          customer_id?: string | null
          customer_name?: string | null
          id?: string
          rental_id?: string | null
          rental_ref?: string | null
          stripe_event_id?: string | null
          tenant_id?: string
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "esign_usage_log_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "esign_usage_log_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "esign_usage_log_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "esign_usage_log_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "esign_usage_log_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "esign_usage_log_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "esign_usage_log_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "esign_usage_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "esign_usage_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "esign_usage_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      expense_ai_summaries: {
        Row: {
          created_at: string
          generated_at: string
          id: string
          scope: string
          source_count: number
          source_total: number
          summary: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          generated_at?: string
          id?: string
          scope: string
          source_count?: number
          source_total?: number
          summary?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          generated_at?: string
          id?: string
          scope?: string
          source_count?: number
          source_total?: number
          summary?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_ai_summaries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_ai_summaries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "expense_ai_summaries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      expense_categories: {
        Row: {
          category_type: string
          created_at: string | null
          id: string
          is_active: boolean
          is_default: boolean
          name: string
          pnl_bucket: string
          sort_order: number
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          category_type?: string
          created_at?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name: string
          pnl_bucket?: string
          sort_order?: number
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          category_type?: string
          created_at?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name?: string
          pnl_bucket?: string
          sort_order?: number
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expense_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expense_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "expense_categories_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      faqs: {
        Row: {
          answer: string
          created_at: string | null
          display_order: number | null
          id: string
          is_active: boolean | null
          question: string
          tenant_id: string | null
          updated_at: string | null
        }
        Insert: {
          answer: string
          created_at?: string | null
          display_order?: number | null
          id?: string
          is_active?: boolean | null
          question: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          answer?: string
          created_at?: string | null
          display_order?: number | null
          id?: string
          is_active?: boolean | null
          question?: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "faqs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faqs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "faqs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      feature_announcements: {
        Row: {
          audience_filter: Json | null
          body_format: string
          body_html: string | null
          created_at: string
          created_by: string | null
          cta_label: string | null
          cta_url: string | null
          expires_at: string | null
          id: string
          image_url: string | null
          is_active: boolean
          published_at: string | null
          severity: string
          sort_priority: number
          status: string
          summary: string | null
          title: string
          updated_at: string
          video_url: string | null
        }
        Insert: {
          audience_filter?: Json | null
          body_format?: string
          body_html?: string | null
          created_at?: string
          created_by?: string | null
          cta_label?: string | null
          cta_url?: string | null
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          published_at?: string | null
          severity?: string
          sort_priority?: number
          status?: string
          summary?: string | null
          title: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          audience_filter?: Json | null
          body_format?: string
          body_html?: string | null
          created_at?: string
          created_by?: string | null
          cta_label?: string | null
          cta_url?: string | null
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          published_at?: string | null
          severity?: string
          sort_priority?: number
          status?: string
          summary?: string | null
          title?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feature_announcements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feature_announcements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      financial_event_sync_state: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          dead_lettered_at: string | null
          external_contact_id: string | null
          external_credit_note_id: string | null
          external_invoice_id: string | null
          external_invoice_paid_at: string | null
          external_payment_id: string | null
          external_status: string | null
          financial_event_id: string
          id: string
          last_attempt_at: string | null
          last_error: string | null
          last_error_code: string | null
          next_attempt_at: string | null
          provider: Database["public"]["Enums"]["accounting_provider"]
          state: Database["public"]["Enums"]["sync_state"]
          synced_at: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          dead_lettered_at?: string | null
          external_contact_id?: string | null
          external_credit_note_id?: string | null
          external_invoice_id?: string | null
          external_invoice_paid_at?: string | null
          external_payment_id?: string | null
          external_status?: string | null
          financial_event_id: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          last_error_code?: string | null
          next_attempt_at?: string | null
          provider: Database["public"]["Enums"]["accounting_provider"]
          state?: Database["public"]["Enums"]["sync_state"]
          synced_at?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          dead_lettered_at?: string | null
          external_contact_id?: string | null
          external_credit_note_id?: string | null
          external_invoice_id?: string | null
          external_invoice_paid_at?: string | null
          external_payment_id?: string | null
          external_status?: string | null
          financial_event_id?: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          last_error_code?: string | null
          next_attempt_at?: string | null
          provider?: Database["public"]["Enums"]["accounting_provider"]
          state?: Database["public"]["Enums"]["sync_state"]
          synced_at?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_event_sync_state_financial_event_id_fkey"
            columns: ["financial_event_id"]
            isOneToOne: false
            referencedRelation: "financial_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_event_sync_state_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_event_sync_state_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "financial_event_sync_state_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      financial_events: {
        Row: {
          amount_cents: number
          created_at: string
          currency: string
          customer_id: string | null
          description: string | null
          event_type: Database["public"]["Enums"]["financial_event_type"]
          id: string
          metadata: Json
          occurred_at: string
          rental_id: string | null
          source_id: string | null
          source_table: string | null
          status: Database["public"]["Enums"]["financial_event_status"]
          tax_cents: number
          tenant_id: string
          updated_at: string
          vehicle_id: string | null
        }
        Insert: {
          amount_cents: number
          created_at?: string
          currency: string
          customer_id?: string | null
          description?: string | null
          event_type: Database["public"]["Enums"]["financial_event_type"]
          id?: string
          metadata?: Json
          occurred_at?: string
          rental_id?: string | null
          source_id?: string | null
          source_table?: string | null
          status?: Database["public"]["Enums"]["financial_event_status"]
          tax_cents?: number
          tenant_id: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          currency?: string
          customer_id?: string | null
          description?: string | null
          event_type?: Database["public"]["Enums"]["financial_event_type"]
          id?: string
          metadata?: Json
          occurred_at?: string
          rental_id?: string | null
          source_id?: string | null
          source_table?: string | null
          status?: Database["public"]["Enums"]["financial_event_status"]
          tax_cents?: number
          tenant_id?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_events_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_events_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "financial_events_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "financial_events_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "financial_events_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_events_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "financial_events_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "financial_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "financial_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "financial_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "financial_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "financial_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "financial_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      fine_files: {
        Row: {
          file_name: string | null
          file_url: string
          fine_id: string | null
          id: string
          tenant_id: string | null
          uploaded_at: string | null
        }
        Insert: {
          file_name?: string | null
          file_url: string
          fine_id?: string | null
          id?: string
          tenant_id?: string | null
          uploaded_at?: string | null
        }
        Update: {
          file_name?: string | null
          file_url?: string
          fine_id?: string | null
          id?: string
          tenant_id?: string | null
          uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fine_files_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: false
            referencedRelation: "fines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fine_files_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["fine_id"]
          },
          {
            foreignKeyName: "fine_files_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fine_files_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "fine_files_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      fines: {
        Row: {
          amount: number
          appealed_at: string | null
          charged_at: string | null
          created_at: string | null
          customer_id: string | null
          due_date: string
          id: string
          issue_date: string
          liability: string | null
          notes: string | null
          reference_no: string | null
          rental_id: string | null
          resolved_at: string | null
          status: string | null
          tenant_id: string | null
          type: string
          vehicle_id: string
          waived_at: string | null
        }
        Insert: {
          amount: number
          appealed_at?: string | null
          charged_at?: string | null
          created_at?: string | null
          customer_id?: string | null
          due_date: string
          id?: string
          issue_date: string
          liability?: string | null
          notes?: string | null
          reference_no?: string | null
          rental_id?: string | null
          resolved_at?: string | null
          status?: string | null
          tenant_id?: string | null
          type: string
          vehicle_id: string
          waived_at?: string | null
        }
        Update: {
          amount?: number
          appealed_at?: string | null
          charged_at?: string | null
          created_at?: string | null
          customer_id?: string | null
          due_date?: string
          id?: string
          issue_date?: string
          liability?: string | null
          notes?: string | null
          reference_no?: string | null
          rental_id?: string | null
          resolved_at?: string | null
          status?: string | null
          tenant_id?: string | null
          type?: string
          vehicle_id?: string
          waived_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fines_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fines_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "fines_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "fines_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "fines_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fines_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "fines_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "fines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "fines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "fines_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "fines_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fines_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "fines_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "fines_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      first_run_questions: {
        Row: {
          created_at: string
          help: string | null
          id: string
          is_published: boolean
          is_required: boolean
          kind: string
          options: Json
          placeholder: string | null
          prompt: string
          question_key: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          help?: string | null
          id?: string
          is_published?: boolean
          is_required?: boolean
          kind: string
          options?: Json
          placeholder?: string | null
          prompt: string
          question_key: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          help?: string | null
          id?: string
          is_published?: boolean
          is_required?: boolean
          kind?: string
          options?: Json
          placeholder?: string | null
          prompt?: string
          question_key?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      fleet_health_trigger_errors: {
        Row: {
          context_id: string | null
          function_name: string
          id: number
          message: string | null
          occurred_at: string
          sqlstate: string | null
          vehicle_id: string | null
        }
        Insert: {
          context_id?: string | null
          function_name: string
          id?: number
          message?: string | null
          occurred_at?: string
          sqlstate?: string | null
          vehicle_id?: string | null
        }
        Update: {
          context_id?: string | null
          function_name?: string
          id?: number
          message?: string | null
          occurred_at?: string
          sqlstate?: string | null
          vehicle_id?: string | null
        }
        Relationships: []
      }
      gig_driver_images: {
        Row: {
          created_at: string | null
          customer_id: string
          file_name: string
          file_size: number | null
          id: string
          image_url: string
          tenant_id: string
        }
        Insert: {
          created_at?: string | null
          customer_id: string
          file_name: string
          file_size?: number | null
          id?: string
          image_url: string
          tenant_id: string
        }
        Update: {
          created_at?: string | null
          customer_id?: string
          file_name?: string
          file_size?: number | null
          id?: string
          image_url?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gig_driver_images_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gig_driver_images_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "gig_driver_images_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "gig_driver_images_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "gig_driver_images_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gig_driver_images_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "gig_driver_images_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      global_admin_config: {
        Row: {
          created_at: string | null
          id: string
          master_email: string
          master_password_hash: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          master_email?: string
          master_password_hash: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          master_email?: string
          master_password_hash?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      global_blacklist: {
        Row: {
          blocked_tenant_count: number
          created_at: string | null
          email: string
          first_blocked_at: string | null
          id: string
          is_whitelisted: boolean | null
          last_blocked_at: string | null
          updated_at: string | null
          whitelist_reason: string | null
          whitelisted_at: string | null
          whitelisted_by: string | null
        }
        Insert: {
          blocked_tenant_count?: number
          created_at?: string | null
          email: string
          first_blocked_at?: string | null
          id?: string
          is_whitelisted?: boolean | null
          last_blocked_at?: string | null
          updated_at?: string | null
          whitelist_reason?: string | null
          whitelisted_at?: string | null
          whitelisted_by?: string | null
        }
        Update: {
          blocked_tenant_count?: number
          created_at?: string | null
          email?: string
          first_blocked_at?: string | null
          id?: string
          is_whitelisted?: boolean | null
          last_blocked_at?: string | null
          updated_at?: string | null
          whitelist_reason?: string | null
          whitelisted_at?: string | null
          whitelisted_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_blacklist_whitelisted_by_fkey"
            columns: ["whitelisted_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_blacklist_whitelisted_by_fkey"
            columns: ["whitelisted_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      go_live_requests: {
        Row: {
          admin_note: string | null
          created_at: string
          id: string
          integration_type: string
          note: string | null
          notified_at: string | null
          requested_by: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          admin_note?: string | null
          created_at?: string
          id?: string
          integration_type: string
          note?: string | null
          notified_at?: string | null
          requested_by: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          created_at?: string
          id?: string
          integration_type?: string
          note?: string | null
          notified_at?: string | null
          requested_by?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "go_live_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "go_live_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "go_live_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "go_live_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "go_live_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "go_live_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "go_live_requests_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      health_alert_deliveries: {
        Row: {
          attempt_count: number
          created_at: string
          id: string
          last_error: string | null
          outbox_id: string
          provider_message_id: string | null
          recipient_email: string
          sent_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          attempt_count?: number
          created_at?: string
          id?: string
          last_error?: string | null
          outbox_id: string
          provider_message_id?: string | null
          recipient_email: string
          sent_at?: string | null
          status: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          created_at?: string
          id?: string
          last_error?: string | null
          outbox_id?: string
          provider_message_id?: string | null
          recipient_email?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_alert_deliveries_outbox_id_fkey"
            columns: ["outbox_id"]
            isOneToOne: false
            referencedRelation: "health_alert_outbox"
            referencedColumns: ["id"]
          },
        ]
      }
      health_alert_outbox: {
        Row: {
          created_at: string
          id: string
          incident_id: string
          kind: string
          recipient_emails: string[]
          run_id: string
          sent_at: string | null
          snapshot_id: string
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          incident_id: string
          kind: string
          recipient_emails?: string[]
          run_id: string
          sent_at?: string | null
          snapshot_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          incident_id?: string
          kind?: string
          recipient_emails?: string[]
          run_id?: string
          sent_at?: string | null
          snapshot_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_alert_outbox_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "tenant_health_incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_alert_outbox_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "health_score_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_alert_outbox_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "tenant_health_snapshots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_alert_outbox_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "v_latest_tenant_health"
            referencedColumns: ["snapshot_id"]
          },
        ]
      }
      health_score_recipients: {
        Row: {
          created_at: string
          created_by: string | null
          email: string
          enabled: boolean
          id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          email: string
          enabled?: boolean
          id?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string
          enabled?: boolean
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_score_recipients_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_score_recipients_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      health_score_runs: {
        Row: {
          at_risk_count: number
          completed_at: string | null
          error_message: string | null
          evaluated_at: string
          id: string
          new_incident_count: number
          run_key: string | null
          settings_version: number
          started_at: string
          status: string
          tenant_count: number
          trigger_type: string
        }
        Insert: {
          at_risk_count?: number
          completed_at?: string | null
          error_message?: string | null
          evaluated_at: string
          id?: string
          new_incident_count?: number
          run_key?: string | null
          settings_version: number
          started_at?: string
          status?: string
          tenant_count?: number
          trigger_type: string
        }
        Update: {
          at_risk_count?: number
          completed_at?: string | null
          error_message?: string | null
          evaluated_at?: string
          id?: string
          new_incident_count?: number
          run_key?: string | null
          settings_version?: number
          started_at?: string
          status?: string
          tenant_count?: number
          trigger_type?: string
        }
        Relationships: []
      }
      health_score_settings: {
        Row: {
          config_version: number
          created_at: string
          enabled: boolean
          id: string
          include_test_tenants: boolean
          minimum_baseline_events: number
          new_tenant_grace_days: number
          period_days: number
          recovery_notifications_enabled: boolean
          repeat_alert_after_days: number
          singleton: boolean
          threshold_percent: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          config_version?: number
          created_at?: string
          enabled?: boolean
          id?: string
          include_test_tenants?: boolean
          minimum_baseline_events?: number
          new_tenant_grace_days?: number
          period_days?: number
          recovery_notifications_enabled?: boolean
          repeat_alert_after_days?: number
          singleton?: boolean
          threshold_percent?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          config_version?: number
          created_at?: string
          enabled?: boolean
          id?: string
          include_test_tenants?: boolean
          minimum_baseline_events?: number
          new_tenant_grace_days?: number
          period_days?: number
          recovery_notifications_enabled?: boolean
          repeat_alert_after_days?: number
          singleton?: boolean
          threshold_percent?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "health_score_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "health_score_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      identity_verifications: {
        Row: {
          address: string | null
          ai_face_match_result: string | null
          ai_face_match_score: number | null
          ai_ocr_data: Json | null
          client_comment: string | null
          cmd_applicant_verification_id: string | null
          cmd_delivery_channels: string[] | null
          cmd_last_event_at: string | null
          cmd_license_status: string | null
          cmd_magic_link: string | null
          cmd_magic_link_expires_at: string | null
          cmd_status: string | null
          cmd_verification_id: string | null
          created_at: string | null
          customer_email: string | null
          customer_id: string | null
          date_of_birth: string | null
          document_back_url: string | null
          document_country: string | null
          document_expiry_date: string | null
          document_front_url: string | null
          document_issuing_date: string | null
          document_number: string | null
          document_type: string | null
          external_user_id: string | null
          face_image_url: string | null
          first_name: string | null
          id: string
          last_name: string | null
          media_fetched_at: string | null
          moderator_comment: string | null
          provider: string
          qr_session_expires_at: string | null
          qr_session_token: string | null
          rejection_labels: string[] | null
          rejection_reason: string | null
          review_result: string | null
          rental_id: string | null
          review_status: string | null
          selfie_image_url: string | null
          session_id: string | null
          status: string
          tenant_id: string | null
          updated_at: string | null
          upload_progress: Json | null
          verification_completed_at: string | null
          verification_provider: string | null
          verification_step: string | null
          verification_token: string | null
          verification_url: string | null
          verified_by: string | null
        }
        Insert: {
          address?: string | null
          ai_face_match_result?: string | null
          ai_face_match_score?: number | null
          ai_ocr_data?: Json | null
          client_comment?: string | null
          cmd_applicant_verification_id?: string | null
          cmd_delivery_channels?: string[] | null
          cmd_last_event_at?: string | null
          cmd_license_status?: string | null
          cmd_magic_link?: string | null
          cmd_magic_link_expires_at?: string | null
          cmd_status?: string | null
          cmd_verification_id?: string | null
          created_at?: string | null
          customer_email?: string | null
          customer_id?: string | null
          date_of_birth?: string | null
          document_back_url?: string | null
          document_country?: string | null
          document_expiry_date?: string | null
          document_front_url?: string | null
          document_issuing_date?: string | null
          document_number?: string | null
          document_type?: string | null
          external_user_id?: string | null
          face_image_url?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          media_fetched_at?: string | null
          moderator_comment?: string | null
          provider?: string
          qr_session_expires_at?: string | null
          qr_session_token?: string | null
          rejection_labels?: string[] | null
          rejection_reason?: string | null
          review_result?: string | null
          rental_id?: string | null
          review_status?: string | null
          selfie_image_url?: string | null
          session_id?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string | null
          upload_progress?: Json | null
          verification_completed_at?: string | null
          verification_provider?: string | null
          verification_step?: string | null
          verification_token?: string | null
          verification_url?: string | null
          verified_by?: string | null
        }
        Update: {
          address?: string | null
          ai_face_match_result?: string | null
          ai_face_match_score?: number | null
          ai_ocr_data?: Json | null
          client_comment?: string | null
          cmd_applicant_verification_id?: string | null
          cmd_delivery_channels?: string[] | null
          cmd_last_event_at?: string | null
          cmd_license_status?: string | null
          cmd_magic_link?: string | null
          cmd_magic_link_expires_at?: string | null
          cmd_status?: string | null
          cmd_verification_id?: string | null
          created_at?: string | null
          customer_email?: string | null
          customer_id?: string | null
          date_of_birth?: string | null
          document_back_url?: string | null
          document_country?: string | null
          document_expiry_date?: string | null
          document_front_url?: string | null
          document_issuing_date?: string | null
          document_number?: string | null
          document_type?: string | null
          external_user_id?: string | null
          face_image_url?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          media_fetched_at?: string | null
          moderator_comment?: string | null
          provider?: string
          qr_session_expires_at?: string | null
          qr_session_token?: string | null
          rejection_labels?: string[] | null
          rejection_reason?: string | null
          review_result?: string | null
          rental_id?: string | null
          review_status?: string | null
          selfie_image_url?: string | null
          session_id?: string | null
          status?: string
          tenant_id?: string | null
          updated_at?: string | null
          upload_progress?: Json | null
          verification_completed_at?: string | null
          verification_provider?: string | null
          verification_step?: string | null
          verification_token?: string | null
          verification_url?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "identity_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "identity_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "identity_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "identity_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "identity_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "identity_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "identity_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      inshur_rental_coverage: {
        Row: {
          attempt_count: number
          cancelled_at: string | null
          created_at: string
          customer_id: string | null
          end_time_sent: string | null
          ended_at: string | null
          error_code: string | null
          error_message: string | null
          has_comp_coll: boolean | null
          id: string
          id_card_fetched_at: string | null
          id_card_file_type: string | null
          id_card_url: string | null
          inshur_rental_id: string | null
          inshur_renter_id: string | null
          last_attempt_at: string | null
          rental_id: string
          source_mode: string
          start_time_sent: string | null
          state: string | null
          status: string
          tenant_id: string
          timezone: string | null
          updated_at: string
          usage_type: string
          vehicle_id: string | null
          vin: string
        }
        Insert: {
          attempt_count?: number
          cancelled_at?: string | null
          created_at?: string
          customer_id?: string | null
          end_time_sent?: string | null
          ended_at?: string | null
          error_code?: string | null
          error_message?: string | null
          has_comp_coll?: boolean | null
          id?: string
          id_card_fetched_at?: string | null
          id_card_file_type?: string | null
          id_card_url?: string | null
          inshur_rental_id?: string | null
          inshur_renter_id?: string | null
          last_attempt_at?: string | null
          rental_id: string
          source_mode?: string
          start_time_sent?: string | null
          state?: string | null
          status?: string
          tenant_id: string
          timezone?: string | null
          updated_at?: string
          usage_type?: string
          vehicle_id?: string | null
          vin: string
        }
        Update: {
          attempt_count?: number
          cancelled_at?: string | null
          created_at?: string
          customer_id?: string | null
          end_time_sent?: string | null
          ended_at?: string | null
          error_code?: string | null
          error_message?: string | null
          has_comp_coll?: boolean | null
          id?: string
          id_card_fetched_at?: string | null
          id_card_file_type?: string | null
          id_card_url?: string | null
          inshur_rental_id?: string | null
          inshur_renter_id?: string | null
          last_attempt_at?: string | null
          rental_id?: string
          source_mode?: string
          start_time_sent?: string | null
          state?: string | null
          status?: string
          tenant_id?: string
          timezone?: string | null
          updated_at?: string
          usage_type?: string
          vehicle_id?: string | null
          vin?: string
        }
        Relationships: [
          {
            foreignKeyName: "inshur_rental_coverage_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "inshur_rental_coverage_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      inshur_renters: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          inshur_renter_id: string
          payload_hash: string | null
          source_mode: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          inshur_renter_id: string
          payload_hash?: string | null
          source_mode?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          inshur_renter_id?: string
          payload_hash?: string | null
          source_mode?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inshur_renters_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inshur_renters_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "inshur_renters_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "inshur_renters_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "inshur_renters_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inshur_renters_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "inshur_renters_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      inshur_vehicle_eligibility: {
        Row: {
          checked_at: string
          created_at: string
          eligible: boolean
          has_comp_coll: boolean
          has_tracking_device: boolean
          id: string
          on_period_x: boolean
          reason: string | null
          source_mode: string
          tenant_id: string
          updated_at: string
          vehicle_id: string
          vin: string
        }
        Insert: {
          checked_at?: string
          created_at?: string
          eligible?: boolean
          has_comp_coll?: boolean
          has_tracking_device?: boolean
          id?: string
          on_period_x?: boolean
          reason?: string | null
          source_mode?: string
          tenant_id: string
          updated_at?: string
          vehicle_id: string
          vin: string
        }
        Update: {
          checked_at?: string
          created_at?: string
          eligible?: boolean
          has_comp_coll?: boolean
          has_tracking_device?: boolean
          id?: string
          on_period_x?: boolean
          reason?: string | null
          source_mode?: string
          tenant_id?: string
          updated_at?: string
          vehicle_id?: string
          vin?: string
        }
        Relationships: [
          {
            foreignKeyName: "inshur_vehicle_eligibility_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inshur_vehicle_eligibility_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "inshur_vehicle_eligibility_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "inshur_vehicle_eligibility_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "inshur_vehicle_eligibility_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inshur_vehicle_eligibility_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "inshur_vehicle_eligibility_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "inshur_vehicle_eligibility_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      installment_notifications: {
        Row: {
          amount: number | null
          created_at: string
          id: string
          installment_id: string
          installment_plan_id: string | null
          message: string | null
          metadata: Json | null
          notification_type: string
          payment_id: string | null
          sent_at: string
          status: string | null
          tenant_id: string | null
        }
        Insert: {
          amount?: number | null
          created_at?: string
          id?: string
          installment_id: string
          installment_plan_id?: string | null
          message?: string | null
          metadata?: Json | null
          notification_type: string
          payment_id?: string | null
          sent_at?: string
          status?: string | null
          tenant_id?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          id?: string
          installment_id?: string
          installment_plan_id?: string | null
          message?: string | null
          metadata?: Json | null
          notification_type?: string
          payment_id?: string | null
          sent_at?: string
          status?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "installment_notifications_installment_id_fkey"
            columns: ["installment_id"]
            isOneToOne: false
            referencedRelation: "scheduled_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_notifications_installment_plan_id_fkey"
            columns: ["installment_plan_id"]
            isOneToOne: false
            referencedRelation: "installment_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_notifications_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_notifications_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "v_payment_remaining"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "installment_notifications_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "installment_notifications_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "view_payments_export"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "installment_notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "installment_notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      installment_payment_links: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          installment_plan_id: string
          last_used_session_id: string | null
          tenant_id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          installment_plan_id: string
          last_used_session_id?: string | null
          tenant_id: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          installment_plan_id?: string
          last_used_session_id?: string | null
          tenant_id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "installment_payment_links_installment_plan_id_fkey"
            columns: ["installment_plan_id"]
            isOneToOne: false
            referencedRelation: "installment_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_payment_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_payment_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "installment_payment_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      installment_plans: {
        Row: {
          collection_mode: Database["public"]["Enums"]["installment_collection_mode"]
          config: Json | null
          consecutive_sca_failures: number | null
          created_at: string | null
          customer_id: string
          id: string
          installment_amount: number
          last_reminder_sent_at: string | null
          next_due_date: string | null
          number_of_installments: number
          paid_installments: number | null
          payments_per_unit: number
          plan_type: string
          rental_id: string
          status: string
          stripe_customer_id: string | null
          stripe_payment_method_id: string | null
          stripe_setup_intent_id: string | null
          tenant_id: string
          total_installable_amount: number
          total_paid: number | null
          unit: Database["public"]["Enums"]["installment_unit"]
          updated_at: string | null
          upfront_amount: number
          upfront_paid: boolean | null
          upfront_payment_id: string | null
        }
        Insert: {
          collection_mode?: Database["public"]["Enums"]["installment_collection_mode"]
          config?: Json | null
          consecutive_sca_failures?: number | null
          created_at?: string | null
          customer_id: string
          id?: string
          installment_amount: number
          last_reminder_sent_at?: string | null
          next_due_date?: string | null
          number_of_installments: number
          paid_installments?: number | null
          payments_per_unit?: number
          plan_type: string
          rental_id: string
          status?: string
          stripe_customer_id?: string | null
          stripe_payment_method_id?: string | null
          stripe_setup_intent_id?: string | null
          tenant_id: string
          total_installable_amount: number
          total_paid?: number | null
          unit: Database["public"]["Enums"]["installment_unit"]
          updated_at?: string | null
          upfront_amount?: number
          upfront_paid?: boolean | null
          upfront_payment_id?: string | null
        }
        Update: {
          collection_mode?: Database["public"]["Enums"]["installment_collection_mode"]
          config?: Json | null
          consecutive_sca_failures?: number | null
          created_at?: string | null
          customer_id?: string
          id?: string
          installment_amount?: number
          last_reminder_sent_at?: string | null
          next_due_date?: string | null
          number_of_installments?: number
          paid_installments?: number | null
          payments_per_unit?: number
          plan_type?: string
          rental_id?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_payment_method_id?: string | null
          stripe_setup_intent_id?: string | null
          tenant_id?: string
          total_installable_amount?: number
          total_paid?: number | null
          unit?: Database["public"]["Enums"]["installment_unit"]
          updated_at?: string | null
          upfront_amount?: number
          upfront_paid?: boolean | null
          upfront_payment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "installment_plans_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_plans_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "installment_plans_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "installment_plans_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "installment_plans_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_plans_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "installment_plans_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "installment_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "installment_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "installment_plans_upfront_payment_id_fkey"
            columns: ["upfront_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installment_plans_upfront_payment_id_fkey"
            columns: ["upfront_payment_id"]
            isOneToOne: false
            referencedRelation: "v_payment_remaining"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "installment_plans_upfront_payment_id_fkey"
            columns: ["upfront_payment_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "installment_plans_upfront_payment_id_fkey"
            columns: ["upfront_payment_id"]
            isOneToOne: false
            referencedRelation: "view_payments_export"
            referencedColumns: ["payment_id"]
          },
        ]
      }
      insurance_documents: {
        Row: {
          doc_type: string
          file_name: string | null
          file_url: string
          id: string
          policy_id: string
          tenant_id: string | null
          uploaded_at: string | null
        }
        Insert: {
          doc_type: string
          file_name?: string | null
          file_url: string
          id?: string
          policy_id: string
          tenant_id?: string | null
          uploaded_at?: string | null
        }
        Update: {
          doc_type?: string
          file_name?: string | null
          file_url?: string
          id?: string
          policy_id?: string
          tenant_id?: string | null
          uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "insurance_documents_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "insurance_policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "insurance_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      insurance_policies: {
        Row: {
          created_at: string | null
          customer_id: string
          docs_count: number | null
          expiry_date: string
          id: string
          notes: string | null
          policy_number: string
          provider: string | null
          start_date: string
          status: string
          tenant_id: string | null
          updated_at: string | null
          vehicle_id: string | null
        }
        Insert: {
          created_at?: string | null
          customer_id: string
          docs_count?: number | null
          expiry_date: string
          id?: string
          notes?: string | null
          policy_number: string
          provider?: string | null
          start_date: string
          status?: string
          tenant_id?: string | null
          updated_at?: string | null
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string | null
          customer_id?: string
          docs_count?: number | null
          expiry_date?: string
          id?: string
          notes?: string | null
          policy_number?: string
          provider?: string | null
          start_date?: string
          status?: string
          tenant_id?: string | null
          updated_at?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "insurance_policies_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_policies_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "insurance_policies_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "insurance_policies_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "insurance_policies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_policies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "insurance_policies_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "insurance_policies_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "insurance_policies_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_policies_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "insurance_policies_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "insurance_policies_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      insurance_verifications: {
        Row: {
          ai_error: string | null
          ai_findings: Json | null
          ai_score: number | null
          attached_at: string | null
          attached_by: string | null
          created_at: string
          customer_id: string | null
          extracted_fields: Json | null
          file_name: string
          file_size: number | null
          file_url: string
          id: string
          mime_type: string | null
          rental_id: string | null
          status: string
          tenant_id: string
          updated_at: string
          uploaded_by: string | null
        }
        Insert: {
          ai_error?: string | null
          ai_findings?: Json | null
          ai_score?: number | null
          attached_at?: string | null
          attached_by?: string | null
          created_at?: string
          customer_id?: string | null
          extracted_fields?: Json | null
          file_name: string
          file_size?: number | null
          file_url: string
          id?: string
          mime_type?: string | null
          rental_id?: string | null
          status?: string
          tenant_id: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          ai_error?: string | null
          ai_findings?: Json | null
          ai_score?: number | null
          attached_at?: string | null
          attached_by?: string | null
          created_at?: string
          customer_id?: string | null
          extracted_fields?: Json | null
          file_name?: string
          file_size?: number | null
          file_url?: string
          id?: string
          mime_type?: string | null
          rental_id?: string | null
          status?: string
          tenant_id?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "insurance_verifications_attached_by_fkey"
            columns: ["attached_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_verifications_attached_by_fkey"
            columns: ["attached_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "insurance_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "insurance_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "insurance_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "insurance_verifications_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_verifications_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "insurance_verifications_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "insurance_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "insurance_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "insurance_verifications_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_verifications_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      invoices: {
        Row: {
          created_at: string | null
          customer_id: string | null
          delivery_fee: number | null
          due_date: string | null
          extras_total: number | null
          id: string
          insurance_premium: number | null
          invoice_date: string
          invoice_number: string
          notes: string | null
          protection_fee: number | null
          rental_fee: number | null
          rental_id: string
          security_deposit: number | null
          service_fee: number | null
          status: string | null
          subtotal: number
          tax_amount: number | null
          tenant_id: string | null
          total_amount: number
          updated_at: string | null
          vehicle_id: string | null
        }
        Insert: {
          created_at?: string | null
          customer_id?: string | null
          delivery_fee?: number | null
          due_date?: string | null
          extras_total?: number | null
          id?: string
          insurance_premium?: number | null
          invoice_date: string
          invoice_number: string
          notes?: string | null
          protection_fee?: number | null
          rental_fee?: number | null
          rental_id: string
          security_deposit?: number | null
          service_fee?: number | null
          status?: string | null
          subtotal: number
          tax_amount?: number | null
          tenant_id?: string | null
          total_amount: number
          updated_at?: string | null
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string | null
          customer_id?: string | null
          delivery_fee?: number | null
          due_date?: string | null
          extras_total?: number | null
          id?: string
          insurance_premium?: number | null
          invoice_date?: string
          invoice_number?: string
          notes?: string | null
          protection_fee?: number | null
          rental_fee?: number | null
          rental_id?: string
          security_deposit?: number | null
          service_fee?: number | null
          status?: string | null
          subtotal?: number
          tax_amount?: number | null
          tenant_id?: string | null
          total_amount?: number
          updated_at?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "invoices_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "invoices_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "invoices_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "invoices_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "invoices_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "invoices_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      knowledge_articles: {
        Row: {
          category: string
          content: string
          created_at: string | null
          id: string
          is_active: boolean | null
          sort_order: number | null
          tags: string[] | null
          tenant_id: string | null
          title: string
          updated_at: string | null
        }
        Insert: {
          category: string
          content: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          sort_order?: number | null
          tags?: string[] | null
          tenant_id?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          category?: string
          content?: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          sort_order?: number | null
          tags?: string[] | null
          tenant_id?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_articles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_articles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "knowledge_articles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      lead_activity: {
        Row: {
          actor_id: string | null
          actor_type: string
          created_at: string
          event_type: string
          id: string
          lead_id: string
          payload: Json
          tenant_id: string
        }
        Insert: {
          actor_id?: string | null
          actor_type: string
          created_at?: string
          event_type: string
          id?: string
          lead_id: string
          payload?: Json
          tenant_id: string
        }
        Update: {
          actor_id?: string | null
          actor_type?: string
          created_at?: string
          event_type?: string
          id?: string
          lead_id?: string
          payload?: Json
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_activity_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_activity_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_activity_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "lead_activity_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      lead_documents: {
        Row: {
          created_at: string
          document_type: string
          expires_at: string | null
          file_name: string | null
          file_size: number | null
          file_url: string
          id: string
          lead_id: string
          mime_type: string | null
          tenant_id: string
          updated_at: string
          uploaded_at: string
          uploaded_by_lead: boolean
          verification_error: string | null
          verification_id: string | null
          verification_status: string
        }
        Insert: {
          created_at?: string
          document_type: string
          expires_at?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url: string
          id?: string
          lead_id: string
          mime_type?: string | null
          tenant_id: string
          updated_at?: string
          uploaded_at?: string
          uploaded_by_lead?: boolean
          verification_error?: string | null
          verification_id?: string | null
          verification_status?: string
        }
        Update: {
          created_at?: string
          document_type?: string
          expires_at?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url?: string
          id?: string
          lead_id?: string
          mime_type?: string | null
          tenant_id?: string
          updated_at?: string
          uploaded_at?: string
          uploaded_by_lead?: boolean
          verification_error?: string | null
          verification_id?: string | null
          verification_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_documents_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "lead_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      lead_message_templates: {
        Row: {
          body: string
          category: string
          channel: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          is_default: boolean
          name: string
          subject: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          body: string
          category: string
          channel: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name: string
          subject?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          body?: string
          category?: string
          channel?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          is_default?: boolean
          name?: string
          subject?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_message_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_message_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "lead_message_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_message_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "lead_message_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      lead_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          is_pinned: boolean
          lead_id: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          lead_id: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          is_pinned?: boolean
          lead_id?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "lead_notes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "lead_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      lead_offers: {
        Row: {
          accepted_at: string | null
          accepted_end_date: string | null
          accepted_start_date: string | null
          accepted_vehicle_id: string | null
          created_at: string
          created_by: string | null
          custom_message: string | null
          date_flex_days: number
          default_end_date: string
          default_start_date: string
          deposit_amount: number | null
          expires_at: string
          first_viewed_at: string | null
          id: string
          last_viewed_at: string | null
          lead_id: string
          short_code: string
          show_prices: boolean
          status: string
          tenant_id: string
          updated_at: string
          vehicles: Json
          view_count: number
        }
        Insert: {
          accepted_at?: string | null
          accepted_end_date?: string | null
          accepted_start_date?: string | null
          accepted_vehicle_id?: string | null
          created_at?: string
          created_by?: string | null
          custom_message?: string | null
          date_flex_days?: number
          default_end_date: string
          default_start_date: string
          deposit_amount?: number | null
          expires_at: string
          first_viewed_at?: string | null
          id?: string
          last_viewed_at?: string | null
          lead_id: string
          short_code: string
          show_prices?: boolean
          status?: string
          tenant_id: string
          updated_at?: string
          vehicles: Json
          view_count?: number
        }
        Update: {
          accepted_at?: string | null
          accepted_end_date?: string | null
          accepted_start_date?: string | null
          accepted_vehicle_id?: string | null
          created_at?: string
          created_by?: string | null
          custom_message?: string | null
          date_flex_days?: number
          default_end_date?: string
          default_start_date?: string
          deposit_amount?: number | null
          expires_at?: string
          first_viewed_at?: string | null
          id?: string
          last_viewed_at?: string | null
          lead_id?: string
          short_code?: string
          show_prices?: boolean
          status?: string
          tenant_id?: string
          updated_at?: string
          vehicles?: Json
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "lead_offers_accepted_vehicle_id_fkey"
            columns: ["accepted_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "lead_offers_accepted_vehicle_id_fkey"
            columns: ["accepted_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_offers_accepted_vehicle_id_fkey"
            columns: ["accepted_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "lead_offers_accepted_vehicle_id_fkey"
            columns: ["accepted_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "lead_offers_accepted_vehicle_id_fkey"
            columns: ["accepted_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "lead_offers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_offers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "lead_offers_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_offers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_offers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "lead_offers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      leads: {
        Row: {
          application_data: Json
          assigned_to: string | null
          blacklist_match_id: string | null
          converted_at: string | null
          converted_to_rental_id: string | null
          created_at: string
          customer_id: string | null
          email: string
          email_lower: string
          end_date: string | null
          full_name: string
          id: string
          ip_address: unknown
          is_read: boolean
          last_activity_at: string
          last_contacted_at: string | null
          last_message_at: string | null
          lead_score: number | null
          phone: string
          phone_normalised: string
          read_at: string | null
          read_by: string | null
          rental_type: string | null
          score_band: string | null
          score_reason: Json | null
          source: string
          source_metadata: Json | null
          stage: string
          stage_updated_at: string
          start_date: string | null
          tags: string[]
          tenant_id: string
          updated_at: string
          user_agent: string | null
          vehicle_class: string | null
          vehicle_id: string | null
        }
        Insert: {
          application_data?: Json
          assigned_to?: string | null
          blacklist_match_id?: string | null
          converted_at?: string | null
          converted_to_rental_id?: string | null
          created_at?: string
          customer_id?: string | null
          email: string
          email_lower: string
          end_date?: string | null
          full_name: string
          id?: string
          ip_address?: unknown
          is_read?: boolean
          last_activity_at?: string
          last_contacted_at?: string | null
          last_message_at?: string | null
          lead_score?: number | null
          phone: string
          phone_normalised: string
          read_at?: string | null
          read_by?: string | null
          rental_type?: string | null
          score_band?: string | null
          score_reason?: Json | null
          source: string
          source_metadata?: Json | null
          stage?: string
          stage_updated_at?: string
          start_date?: string | null
          tags?: string[]
          tenant_id: string
          updated_at?: string
          user_agent?: string | null
          vehicle_class?: string | null
          vehicle_id?: string | null
        }
        Update: {
          application_data?: Json
          assigned_to?: string | null
          blacklist_match_id?: string | null
          converted_at?: string | null
          converted_to_rental_id?: string | null
          created_at?: string
          customer_id?: string | null
          email?: string
          email_lower?: string
          end_date?: string | null
          full_name?: string
          id?: string
          ip_address?: unknown
          is_read?: boolean
          last_activity_at?: string
          last_contacted_at?: string | null
          last_message_at?: string | null
          lead_score?: number | null
          phone?: string
          phone_normalised?: string
          read_at?: string | null
          read_by?: string | null
          rental_type?: string | null
          score_band?: string | null
          score_reason?: Json | null
          source?: string
          source_metadata?: Json | null
          stage?: string
          stage_updated_at?: string
          start_date?: string | null
          tags?: string[]
          tenant_id?: string
          updated_at?: string
          user_agent?: string | null
          vehicle_class?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "leads_blacklist_match_id_fkey"
            columns: ["blacklist_match_id"]
            isOneToOne: false
            referencedRelation: "blacklist_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_converted_to_rental_id_fkey"
            columns: ["converted_to_rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_converted_to_rental_id_fkey"
            columns: ["converted_to_rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "leads_converted_to_rental_id_fkey"
            columns: ["converted_to_rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "leads_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "leads_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "leads_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "leads_read_by_fkey"
            columns: ["read_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_read_by_fkey"
            columns: ["read_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "leads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "leads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "leads_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "leads_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "leads_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "leads_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          amount: number
          category: string
          created_at: string
          customer_id: string | null
          due_date: string | null
          entry_date: string
          extension_id: string | null
          id: string
          payment_id: string | null
          reference: string | null
          remaining_amount: number
          rental_id: string | null
          tenant_id: string | null
          type: string
          updated_at: string
          vehicle_id: string | null
        }
        Insert: {
          amount: number
          category: string
          created_at?: string
          customer_id?: string | null
          due_date?: string | null
          entry_date: string
          extension_id?: string | null
          id?: string
          payment_id?: string | null
          reference?: string | null
          remaining_amount?: number
          rental_id?: string | null
          tenant_id?: string | null
          type: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          customer_id?: string | null
          due_date?: string | null
          entry_date?: string
          extension_id?: string | null
          id?: string
          payment_id?: string | null
          reference?: string | null
          remaining_amount?: number
          rental_id?: string | null
          tenant_id?: string | null
          type?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_ledger_entries_payment_id"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_ledger_entries_payment_id"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "v_payment_remaining"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "fk_ledger_entries_payment_id"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "fk_ledger_entries_payment_id"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "view_payments_export"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "ledger_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "ledger_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "ledger_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "ledger_entries_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extension_totals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extensions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "ledger_entries_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "ledger_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "ledger_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "ledger_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "ledger_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "ledger_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "ledger_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      lockbox_send_log: {
        Row: {
          channel: string
          created_at: string
          details: string | null
          event_type: string
          id: string
          rental_id: string
          scheduled_for: string | null
          sent_by: string | null
          sent_by_name: string | null
          tenant_id: string
        }
        Insert: {
          channel?: string
          created_at?: string
          details?: string | null
          event_type: string
          id?: string
          rental_id: string
          scheduled_for?: string | null
          sent_by?: string | null
          sent_by_name?: string | null
          tenant_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          details?: string | null
          event_type?: string
          id?: string
          rental_id?: string
          scheduled_for?: string | null
          sent_by?: string | null
          sent_by_name?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lockbox_send_log_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lockbox_send_log_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "lockbox_send_log_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "lockbox_send_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lockbox_send_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "lockbox_send_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      lockbox_templates: {
        Row: {
          body: string
          channel: string
          created_at: string | null
          id: string
          is_active: boolean | null
          subject: string | null
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          body: string
          channel: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          subject?: string | null
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          body?: string
          channel?: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          subject?: string | null
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lockbox_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lockbox_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "lockbox_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      login_attempts: {
        Row: {
          attempted_at: string | null
          id: string
          ip_address: string | null
          success: boolean
          tenant_id: string | null
          username: string
        }
        Insert: {
          attempted_at?: string | null
          id?: string
          ip_address?: string | null
          success?: boolean
          tenant_id?: string | null
          username: string
        }
        Update: {
          attempted_at?: string | null
          id?: string
          ip_address?: string | null
          success?: boolean
          tenant_id?: string | null
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "login_attempts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "login_attempts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "login_attempts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      maintenance_runs: {
        Row: {
          completed_at: string | null
          customers_affected: number | null
          duration_seconds: number | null
          error_message: string | null
          id: string
          operation_type: string
          payments_processed: number | null
          revenue_recalculated: number | null
          started_at: string
          started_by: string | null
          status: string
          tenant_id: string | null
        }
        Insert: {
          completed_at?: string | null
          customers_affected?: number | null
          duration_seconds?: number | null
          error_message?: string | null
          id?: string
          operation_type: string
          payments_processed?: number | null
          revenue_recalculated?: number | null
          started_at?: string
          started_by?: string | null
          status?: string
          tenant_id?: string | null
        }
        Update: {
          completed_at?: string | null
          customers_affected?: number | null
          duration_seconds?: number | null
          error_message?: string | null
          id?: string
          operation_type?: string
          payments_processed?: number | null
          revenue_recalculated?: number | null
          started_at?: string
          started_by?: string | null
          status?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "maintenance_runs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      manager_permissions: {
        Row: {
          access_level: string
          app_user_id: string
          created_at: string
          id: string
          tab_key: string
          updated_at: string
        }
        Insert: {
          access_level?: string
          app_user_id: string
          created_at?: string
          id?: string
          tab_key: string
          updated_at?: string
        }
        Update: {
          access_level?: string
          app_user_id?: string
          created_at?: string
          id?: string
          tab_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "manager_permissions_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manager_permissions_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      modives_config: {
        Row: {
          created_at: string
          dealer_guid: string | null
          environment: string
          id: string
          location_guid: string | null
          notes: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          dealer_guid?: string | null
          environment?: string
          id?: string
          location_guid?: string | null
          notes?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          dealer_guid?: string | null
          environment?: string
          id?: string
          location_guid?: string | null
          notes?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string | null
          id: string
          is_read: boolean | null
          link: string | null
          message: string
          metadata: Json | null
          tenant_id: string | null
          title: string
          type: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          link?: string | null
          message: string
          metadata?: Json | null
          tenant_id?: string | null
          title: string
          type?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          link?: string | null
          message?: string
          metadata?: Json | null
          tenant_id?: string | null
          title?: string
          type?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "notifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      onboarding_followups: {
        Row: {
          channel: string
          contacted_at: string
          created_at: string
          id: string
          message: string | null
          note: string | null
          stage: string
          tenant_id: string
        }
        Insert: {
          channel?: string
          contacted_at?: string
          created_at?: string
          id?: string
          message?: string | null
          note?: string | null
          stage: string
          tenant_id: string
        }
        Update: {
          channel?: string
          contacted_at?: string
          created_at?: string
          id?: string
          message?: string | null
          note?: string | null
          stage?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_followups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboarding_followups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "onboarding_followups_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      openai_usage_logs: {
        Row: {
          completion_tokens: number
          cost_usd: number
          created_at: string
          duration_ms: number | null
          endpoint: string
          error_message: string | null
          function_name: string
          id: string
          is_fallback: boolean
          metadata: Json | null
          model: string
          prompt_tokens: number
          status: string
          tenant_id: string | null
          total_tokens: number
        }
        Insert: {
          completion_tokens?: number
          cost_usd?: number
          created_at?: string
          duration_ms?: number | null
          endpoint: string
          error_message?: string | null
          function_name: string
          id?: string
          is_fallback?: boolean
          metadata?: Json | null
          model: string
          prompt_tokens?: number
          status?: string
          tenant_id?: string | null
          total_tokens?: number
        }
        Update: {
          completion_tokens?: number
          cost_usd?: number
          created_at?: string
          duration_ms?: number | null
          endpoint?: string
          error_message?: string | null
          function_name?: string
          id?: string
          is_fallback?: boolean
          metadata?: Json | null
          model?: string
          prompt_tokens?: number
          status?: string
          tenant_id?: string | null
          total_tokens?: number
        }
        Relationships: [
          {
            foreignKeyName: "openai_usage_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "openai_usage_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "openai_usage_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      org_settings: {
        Row: {
          accent_color: string | null
          app_name: string | null
          booking_payment_mode: string | null
          company_name: string
          created_at: string
          currency_code: string
          dark_accent_color: string | null
          dark_background_color: string | null
          dark_header_footer_color: string | null
          dark_primary_color: string | null
          dark_secondary_color: string | null
          date_format: string
          distance_unit: string
          email_from_address: string | null
          email_from_name: string | null
          email_reply_to: string | null
          favicon_url: string | null
          id: string
          light_accent_color: string | null
          light_background_color: string | null
          light_header_footer_color: string | null
          light_primary_color: string | null
          light_secondary_color: string | null
          logo_url: string | null
          meta_description: string | null
          meta_title: string | null
          og_image_url: string | null
          org_id: string
          payment_mode: string | null
          primary_color: string | null
          reminder_due_soon_2d: boolean
          reminder_due_today: boolean
          reminder_overdue_1d: boolean
          reminder_overdue_multi: boolean
          secondary_color: string | null
          sms_sender_name: string | null
          tenant_id: string | null
          tests_last_result_dashboard: Json | null
          tests_last_result_finance: Json | null
          tests_last_result_rental: Json | null
          tests_last_run_dashboard: string | null
          tests_last_run_finance: string | null
          tests_last_run_rental: string | null
          timezone: string
          updated_at: string
        }
        Insert: {
          accent_color?: string | null
          app_name?: string | null
          booking_payment_mode?: string | null
          company_name?: string
          created_at?: string
          currency_code?: string
          dark_accent_color?: string | null
          dark_background_color?: string | null
          dark_header_footer_color?: string | null
          dark_primary_color?: string | null
          dark_secondary_color?: string | null
          date_format?: string
          distance_unit?: string
          email_from_address?: string | null
          email_from_name?: string | null
          email_reply_to?: string | null
          favicon_url?: string | null
          id?: string
          light_accent_color?: string | null
          light_background_color?: string | null
          light_header_footer_color?: string | null
          light_primary_color?: string | null
          light_secondary_color?: string | null
          logo_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          og_image_url?: string | null
          org_id?: string
          payment_mode?: string | null
          primary_color?: string | null
          reminder_due_soon_2d?: boolean
          reminder_due_today?: boolean
          reminder_overdue_1d?: boolean
          reminder_overdue_multi?: boolean
          secondary_color?: string | null
          sms_sender_name?: string | null
          tenant_id?: string | null
          tests_last_result_dashboard?: Json | null
          tests_last_result_finance?: Json | null
          tests_last_result_rental?: Json | null
          tests_last_run_dashboard?: string | null
          tests_last_run_finance?: string | null
          tests_last_run_rental?: string | null
          timezone?: string
          updated_at?: string
        }
        Update: {
          accent_color?: string | null
          app_name?: string | null
          booking_payment_mode?: string | null
          company_name?: string
          created_at?: string
          currency_code?: string
          dark_accent_color?: string | null
          dark_background_color?: string | null
          dark_header_footer_color?: string | null
          dark_primary_color?: string | null
          dark_secondary_color?: string | null
          date_format?: string
          distance_unit?: string
          email_from_address?: string | null
          email_from_name?: string | null
          email_reply_to?: string | null
          favicon_url?: string | null
          id?: string
          light_accent_color?: string | null
          light_background_color?: string | null
          light_header_footer_color?: string | null
          light_primary_color?: string | null
          light_secondary_color?: string | null
          logo_url?: string | null
          meta_description?: string | null
          meta_title?: string | null
          og_image_url?: string | null
          org_id?: string
          payment_mode?: string | null
          primary_color?: string | null
          reminder_due_soon_2d?: boolean
          reminder_due_today?: boolean
          reminder_overdue_1d?: boolean
          reminder_overdue_multi?: boolean
          secondary_color?: string | null
          sms_sender_name?: string | null
          tenant_id?: string | null
          tests_last_result_dashboard?: Json | null
          tests_last_result_finance?: Json | null
          tests_last_result_rental?: Json | null
          tests_last_run_dashboard?: string | null
          tests_last_run_finance?: string | null
          tests_last_run_rental?: string | null
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "org_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      owner_payout_lines: {
        Row: {
          commission_amount: number
          commission_type: string
          commission_value: number
          created_at: string
          id: string
          net_to_owner: number
          paid_revenue: number
          payout_id: string
          rental_id: string | null
          tenant_id: string
          vehicle_id: string
          vehicle_reg: string
        }
        Insert: {
          commission_amount: number
          commission_type: string
          commission_value: number
          created_at?: string
          id?: string
          net_to_owner: number
          paid_revenue: number
          payout_id: string
          rental_id?: string | null
          tenant_id: string
          vehicle_id: string
          vehicle_reg: string
        }
        Update: {
          commission_amount?: number
          commission_type?: string
          commission_value?: number
          created_at?: string
          id?: string
          net_to_owner?: number
          paid_revenue?: number
          payout_id?: string
          rental_id?: string | null
          tenant_id?: string
          vehicle_id?: string
          vehicle_reg?: string
        }
        Relationships: [
          {
            foreignKeyName: "owner_payout_lines_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "owner_payouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owner_payout_lines_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owner_payout_lines_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "owner_payout_lines_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "owner_payout_lines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owner_payout_lines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "owner_payout_lines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "owner_payout_lines_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "owner_payout_lines_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owner_payout_lines_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "owner_payout_lines_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "owner_payout_lines_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      owner_payouts: {
        Row: {
          amount_paid: number
          commission_amount: number
          created_at: string
          gross_revenue: number
          id: string
          net_owed: number
          notes: string | null
          owner_id: string
          paid_at: string | null
          payment_method: string | null
          payment_reference: string | null
          period_end: string
          period_start: string
          recorded_by: string | null
          refund_adjustments: number
          status: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          amount_paid?: number
          commission_amount?: number
          created_at?: string
          gross_revenue?: number
          id?: string
          net_owed?: number
          notes?: string | null
          owner_id: string
          paid_at?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          period_end: string
          period_start: string
          recorded_by?: string | null
          refund_adjustments?: number
          status?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          amount_paid?: number
          commission_amount?: number
          created_at?: string
          gross_revenue?: number
          id?: string
          net_owed?: number
          notes?: string | null
          owner_id?: string
          paid_at?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          period_end?: string
          period_start?: string
          recorded_by?: string | null
          refund_adjustments?: number
          status?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "owner_payouts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "vehicle_owners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owner_payouts_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owner_payouts_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "owner_payouts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "owner_payouts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "owner_payouts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      payg_accruals: {
        Row: {
          accrual_day_index: number
          accrual_window_end: string
          accrual_window_start: string
          created_at: string
          daily_rate: number
          hours_covered: number
          id: string
          invoice_status: string
          is_partial: boolean
          ledger_entry_ids: string[]
          paid_at: string | null
          rental_id: string
          service_fee_amount: number
          settling_payment_id: string | null
          superseded_by_accrual_id: string | null
          tax_amount: number
          tenant_id: string
        }
        Insert: {
          accrual_day_index: number
          accrual_window_end: string
          accrual_window_start: string
          created_at?: string
          daily_rate: number
          hours_covered?: number
          id?: string
          invoice_status?: string
          is_partial?: boolean
          ledger_entry_ids?: string[]
          paid_at?: string | null
          rental_id: string
          service_fee_amount?: number
          settling_payment_id?: string | null
          superseded_by_accrual_id?: string | null
          tax_amount?: number
          tenant_id: string
        }
        Update: {
          accrual_day_index?: number
          accrual_window_end?: string
          accrual_window_start?: string
          created_at?: string
          daily_rate?: number
          hours_covered?: number
          id?: string
          invoice_status?: string
          is_partial?: boolean
          ledger_entry_ids?: string[]
          paid_at?: string | null
          rental_id?: string
          service_fee_amount?: number
          settling_payment_id?: string | null
          superseded_by_accrual_id?: string | null
          tax_amount?: number
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payg_accruals_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payg_accruals_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "payg_accruals_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "payg_accruals_settling_payment_id_fkey"
            columns: ["settling_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payg_accruals_settling_payment_id_fkey"
            columns: ["settling_payment_id"]
            isOneToOne: false
            referencedRelation: "v_payment_remaining"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "payg_accruals_settling_payment_id_fkey"
            columns: ["settling_payment_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "payg_accruals_settling_payment_id_fkey"
            columns: ["settling_payment_id"]
            isOneToOne: false
            referencedRelation: "view_payments_export"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "payg_accruals_superseded_by_accrual_id_fkey"
            columns: ["superseded_by_accrual_id"]
            isOneToOne: false
            referencedRelation: "payg_accruals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payg_accruals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payg_accruals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "payg_accruals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      payg_reminder_log: {
        Row: {
          accrual_id: string | null
          channel: string
          created_at: string
          days_active: number
          days_overdue: number
          error_message: string | null
          id: string
          outstanding_amount: number
          recipient: string
          reminder_number: number
          rental_id: string
          sent_at: string
          stripe_checkout_session_id: string | null
          stripe_session_expired_at: string | null
          success: boolean
          tenant_id: string
        }
        Insert: {
          accrual_id?: string | null
          channel?: string
          created_at?: string
          days_active?: number
          days_overdue?: number
          error_message?: string | null
          id?: string
          outstanding_amount: number
          recipient?: string
          reminder_number: number
          rental_id: string
          sent_at?: string
          stripe_checkout_session_id?: string | null
          stripe_session_expired_at?: string | null
          success?: boolean
          tenant_id: string
        }
        Update: {
          accrual_id?: string | null
          channel?: string
          created_at?: string
          days_active?: number
          days_overdue?: number
          error_message?: string | null
          id?: string
          outstanding_amount?: number
          recipient?: string
          reminder_number?: number
          rental_id?: string
          sent_at?: string
          stripe_checkout_session_id?: string | null
          stripe_session_expired_at?: string | null
          success?: boolean
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payg_reminder_log_accrual_id_fkey"
            columns: ["accrual_id"]
            isOneToOne: false
            referencedRelation: "payg_accruals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payg_reminder_log_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payg_reminder_log_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "payg_reminder_log_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "payg_reminder_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payg_reminder_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "payg_reminder_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      payment_applications: {
        Row: {
          amount_applied: number
          charge_entry_id: string | null
          id: string
          payment_id: string | null
          tenant_id: string | null
        }
        Insert: {
          amount_applied: number
          charge_entry_id?: string | null
          id?: string
          payment_id?: string | null
          tenant_id?: string | null
        }
        Update: {
          amount_applied?: number
          charge_entry_id?: string | null
          id?: string
          payment_id?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_applications_charge_entry_id_fkey"
            columns: ["charge_entry_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_applications_charge_entry_id_fkey"
            columns: ["charge_entry_id"]
            isOneToOne: false
            referencedRelation: "view_customer_statements"
            referencedColumns: ["entry_id"]
          },
          {
            foreignKeyName: "payment_applications_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_applications_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "v_payment_remaining"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "payment_applications_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "payment_applications_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "view_payments_export"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "payment_applications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_applications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "payment_applications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          apply_from_date: string | null
          booking_source: string | null
          capture_status: string | null
          created_at: string
          customer_id: string
          extension_id: string | null
          id: string
          is_early: boolean
          is_manual_mode: boolean | null
          method: string | null
          paid_at: string | null
          payment_date: string
          payment_provider: string
          payment_type: string
          platform_account: string
          preauth_expires_at: string | null
          refund_amount: number | null
          refund_processed_at: string | null
          refund_reason: string | null
          refund_scheduled_by: string | null
          refund_scheduled_date: string | null
          refund_status: string | null
          rejection_reason: string | null
          remaining_amount: number | null
          rental_id: string | null
          square_idempotency_key: string | null
          square_order_id: string | null
          square_payment_id: string | null
          square_payment_link_id: string | null
          square_refund_id: string | null
          status: string | null
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          stripe_refund_id: string | null
          target_categories: Json | null
          tenant_id: string | null
          updated_at: string
          vehicle_id: string | null
          verification_status: string | null
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          amount: number
          apply_from_date?: string | null
          booking_source?: string | null
          capture_status?: string | null
          created_at?: string
          customer_id: string
          extension_id?: string | null
          id?: string
          is_early?: boolean
          is_manual_mode?: boolean | null
          method?: string | null
          paid_at?: string | null
          payment_date?: string
          payment_provider?: string
          payment_type?: string
          platform_account?: string
          preauth_expires_at?: string | null
          refund_amount?: number | null
          refund_processed_at?: string | null
          refund_reason?: string | null
          refund_scheduled_by?: string | null
          refund_scheduled_date?: string | null
          refund_status?: string | null
          rejection_reason?: string | null
          remaining_amount?: number | null
          rental_id?: string | null
          square_idempotency_key?: string | null
          square_order_id?: string | null
          square_payment_id?: string | null
          square_payment_link_id?: string | null
          square_refund_id?: string | null
          status?: string | null
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_refund_id?: string | null
          target_categories?: Json | null
          tenant_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
          verification_status?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          amount?: number
          apply_from_date?: string | null
          booking_source?: string | null
          capture_status?: string | null
          created_at?: string
          customer_id?: string
          extension_id?: string | null
          id?: string
          is_early?: boolean
          is_manual_mode?: boolean | null
          method?: string | null
          paid_at?: string | null
          payment_date?: string
          payment_provider?: string
          payment_type?: string
          platform_account?: string
          preauth_expires_at?: string | null
          refund_amount?: number | null
          refund_processed_at?: string | null
          refund_reason?: string | null
          refund_scheduled_by?: string | null
          refund_scheduled_date?: string | null
          refund_status?: string | null
          rejection_reason?: string | null
          remaining_amount?: number | null
          rental_id?: string | null
          square_idempotency_key?: string | null
          square_order_id?: string | null
          square_payment_id?: string | null
          square_payment_link_id?: string | null
          square_refund_id?: string | null
          status?: string | null
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_refund_id?: string | null
          target_categories?: Json | null
          tenant_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
          verification_status?: string | null
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "payments_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extension_totals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_extension_id_fkey"
            columns: ["extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extensions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_refund_scheduled_by_fkey"
            columns: ["refund_scheduled_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_refund_scheduled_by_fkey"
            columns: ["refund_scheduled_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "payments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "payments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "payments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "payments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "payments_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      pickup_locations: {
        Row: {
          address: string
          created_at: string
          delivery_fee: number
          description: string | null
          id: string
          is_active: boolean
          is_pickup_enabled: boolean
          is_return_enabled: boolean
          name: string
          sort_order: number
          tenant_id: string
          updated_at: string
        }
        Insert: {
          address: string
          created_at?: string
          delivery_fee?: number
          description?: string | null
          id?: string
          is_active?: boolean
          is_pickup_enabled?: boolean
          is_return_enabled?: boolean
          name: string
          sort_order?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          address?: string
          created_at?: string
          delivery_fee?: number
          description?: string | null
          id?: string
          is_active?: boolean
          is_pickup_enabled?: boolean
          is_return_enabled?: boolean
          name?: string
          sort_order?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pickup_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pickup_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "pickup_locations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      plates: {
        Row: {
          assigned_vehicle_id: string | null
          cost: number | null
          created_at: string | null
          document_name: string | null
          document_url: string | null
          id: string
          notes: string | null
          order_date: string | null
          plate_number: string
          retention_doc_reference: string | null
          status: string | null
          supplier: string | null
          tenant_id: string | null
          updated_at: string | null
          vehicle_id: string | null
        }
        Insert: {
          assigned_vehicle_id?: string | null
          cost?: number | null
          created_at?: string | null
          document_name?: string | null
          document_url?: string | null
          id?: string
          notes?: string | null
          order_date?: string | null
          plate_number: string
          retention_doc_reference?: string | null
          status?: string | null
          supplier?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          vehicle_id?: string | null
        }
        Update: {
          assigned_vehicle_id?: string | null
          cost?: number | null
          created_at?: string | null
          document_name?: string | null
          document_url?: string | null
          id?: string
          notes?: string | null
          order_date?: string | null
          plate_number?: string
          retention_doc_reference?: string | null
          status?: string | null
          supplier?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "plates_assigned_vehicle_id_fkey"
            columns: ["assigned_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "plates_assigned_vehicle_id_fkey"
            columns: ["assigned_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plates_assigned_vehicle_id_fkey"
            columns: ["assigned_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "plates_assigned_vehicle_id_fkey"
            columns: ["assigned_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "plates_assigned_vehicle_id_fkey"
            columns: ["assigned_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "plates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "plates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "plates_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "plates_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plates_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "plates_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "plates_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      platform_activity_prefs: {
        Row: {
          actions: string[]
          app_user_id: string
          created_at: string
          id: string
          include_test_tenants: boolean
          is_enabled: boolean
          updated_at: string
        }
        Insert: {
          actions?: string[]
          app_user_id: string
          created_at?: string
          id?: string
          include_test_tenants?: boolean
          is_enabled?: boolean
          updated_at?: string
        }
        Update: {
          actions?: string[]
          app_user_id?: string
          created_at?: string
          id?: string
          include_test_tenants?: boolean
          is_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_activity_prefs_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: true
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_activity_prefs_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: true
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      platform_legal_documents: {
        Row: {
          body_md: string
          created_at: string
          effective_date: string | null
          id: string
          is_published: boolean
          slug: string
          title: string
          updated_at: string
          version: string
        }
        Insert: {
          body_md?: string
          created_at?: string
          effective_date?: string | null
          id?: string
          is_published?: boolean
          slug: string
          title: string
          updated_at?: string
          version: string
        }
        Update: {
          body_md?: string
          created_at?: string
          effective_date?: string | null
          id?: string
          is_published?: boolean
          slug?: string
          title?: string
          updated_at?: string
          version?: string
        }
        Relationships: []
      }
      pnl_entries: {
        Row: {
          amount: number
          category: string | null
          customer_id: string | null
          entry_date: string
          id: string
          payment_id: string | null
          reference: string | null
          rental_id: string | null
          side: string
          source_ref: string | null
          tenant_id: string | null
          vehicle_id: string | null
        }
        Insert: {
          amount: number
          category?: string | null
          customer_id?: string | null
          entry_date: string
          id?: string
          payment_id?: string | null
          reference?: string | null
          rental_id?: string | null
          side: string
          source_ref?: string | null
          tenant_id?: string | null
          vehicle_id?: string | null
        }
        Update: {
          amount?: number
          category?: string | null
          customer_id?: string | null
          entry_date?: string
          id?: string
          payment_id?: string | null
          reference?: string | null
          rental_id?: string | null
          side?: string
          source_ref?: string | null
          tenant_id?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pnl_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnl_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "pnl_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "pnl_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "pnl_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnl_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "pnl_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "pnl_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      policy_acceptances: {
        Row: {
          accepted_at: string
          app_user_id: string
          created_at: string
          id: string
          ip_address: unknown
          policy_type: string
          tenant_id: string
          user_agent: string | null
          version: string
        }
        Insert: {
          accepted_at?: string
          app_user_id: string
          created_at?: string
          id?: string
          ip_address?: unknown
          policy_type: string
          tenant_id: string
          user_agent?: string | null
          version: string
        }
        Update: {
          accepted_at?: string
          app_user_id?: string
          created_at?: string
          id?: string
          ip_address?: unknown
          policy_type?: string
          tenant_id?: string
          user_agent?: string | null
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "policy_acceptances_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policy_acceptances_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "policy_acceptances_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policy_acceptances_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "policy_acceptances_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      processed_stripe_events: {
        Row: {
          event_id: string
          event_type: string
          processed_at: string
          stripe_account: string | null
        }
        Insert: {
          event_id: string
          event_type: string
          processed_at?: string
          stripe_account?: string | null
        }
        Update: {
          event_id?: string
          event_type?: string
          processed_at?: string
          stripe_account?: string | null
        }
        Relationships: []
      }
      promocodes: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          max_users: number
          min_duration_days: number | null
          name: string
          promo_id: number | null
          tenant_id: string | null
          type: string
          value: number
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          max_users?: number
          min_duration_days?: number | null
          name: string
          promo_id?: number | null
          tenant_id?: string | null
          type: string
          value: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          max_users?: number
          min_duration_days?: number | null
          name?: string
          promo_id?: number | null
          tenant_id?: string | null
          type?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "promocodes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promocodes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "promocodes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      promotions: {
        Row: {
          created_at: string | null
          description: string
          discount_type: string
          discount_value: number
          end_date: string
          id: string
          image_url: string | null
          is_active: boolean | null
          minimum_spend: number | null
          promo_code: string | null
          start_date: string
          tenant_id: string | null
          title: string
        }
        Insert: {
          created_at?: string | null
          description: string
          discount_type: string
          discount_value: number
          end_date: string
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          minimum_spend?: number | null
          promo_code?: string | null
          start_date: string
          tenant_id?: string | null
          title: string
        }
        Update: {
          created_at?: string | null
          description?: string
          discount_type?: string
          discount_value?: number
          end_date?: string
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          minimum_spend?: number | null
          promo_code?: string | null
          start_date?: string
          tenant_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "promotions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "promotions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      push_notification_log: {
        Row: {
          audience: Database["public"]["Enums"]["push_audience"]
          body: string | null
          created_at: string
          endpoint: string
          error: string | null
          http_status: number | null
          id: string
          sent_by: string | null
          source: string
          status: Database["public"]["Enums"]["push_delivery_status"]
          subscription_id: string | null
          tenant_id: string | null
          title: string
          url: string | null
        }
        Insert: {
          audience: Database["public"]["Enums"]["push_audience"]
          body?: string | null
          created_at?: string
          endpoint: string
          error?: string | null
          http_status?: number | null
          id?: string
          sent_by?: string | null
          source?: string
          status: Database["public"]["Enums"]["push_delivery_status"]
          subscription_id?: string | null
          tenant_id?: string | null
          title: string
          url?: string | null
        }
        Update: {
          audience?: Database["public"]["Enums"]["push_audience"]
          body?: string | null
          created_at?: string
          endpoint?: string
          error?: string | null
          http_status?: number | null
          id?: string
          sent_by?: string | null
          source?: string
          status?: Database["public"]["Enums"]["push_delivery_status"]
          subscription_id?: string | null
          tenant_id?: string | null
          title?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_notification_log_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_notification_log_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "push_notification_log_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "push_subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_notification_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_notification_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "push_notification_log_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          app_user_id: string | null
          audience: Database["public"]["Enums"]["push_audience"]
          auth: string
          created_at: string
          customer_id: string | null
          device_id: string
          endpoint: string
          failure_count: number
          id: string
          is_active: boolean
          is_standalone: boolean
          last_error: string | null
          last_seen_at: string
          last_success_at: string | null
          p256dh: string
          platform: Database["public"]["Enums"]["push_platform"]
          revoked_at: string | null
          tenant_id: string | null
          updated_at: string
          user_agent: string | null
        }
        Insert: {
          app_user_id?: string | null
          audience: Database["public"]["Enums"]["push_audience"]
          auth: string
          created_at?: string
          customer_id?: string | null
          device_id: string
          endpoint: string
          failure_count?: number
          id?: string
          is_active?: boolean
          is_standalone?: boolean
          last_error?: string | null
          last_seen_at?: string
          last_success_at?: string | null
          p256dh: string
          platform?: Database["public"]["Enums"]["push_platform"]
          revoked_at?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          app_user_id?: string | null
          audience?: Database["public"]["Enums"]["push_audience"]
          auth?: string
          created_at?: string
          customer_id?: string | null
          device_id?: string
          endpoint?: string
          failure_count?: number
          id?: string
          is_active?: boolean
          is_standalone?: boolean
          last_error?: string | null
          last_seen_at?: string
          last_success_at?: string | null
          p256dh?: string
          platform?: Database["public"]["Enums"]["push_platform"]
          revoked_at?: string | null
          tenant_id?: string | null
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "push_subscriptions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "push_subscriptions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "push_subscriptions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "push_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "push_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rag_documents: {
        Row: {
          content: string
          created_at: string | null
          embedding: string | null
          id: number
          metadata: Json | null
          source_id: string
          source_table: string
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          content: string
          created_at?: string | null
          embedding?: string | null
          id?: number
          metadata?: Json | null
          source_id: string
          source_table: string
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          content?: string
          created_at?: string | null
          embedding?: string | null
          id?: number
          metadata?: Json | null
          source_id?: string
          source_table?: string
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rag_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rag_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rag_documents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rag_sync_queue: {
        Row: {
          action: string
          created_at: string | null
          error_message: string | null
          id: number
          processed_at: string | null
          source_id: string
          source_table: string
          tenant_id: string | null
        }
        Insert: {
          action: string
          created_at?: string | null
          error_message?: string | null
          id?: number
          processed_at?: string | null
          source_id: string
          source_table: string
          tenant_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          error_message?: string | null
          id?: number
          processed_at?: string | null
          source_id?: string
          source_table?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rag_sync_queue_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rag_sync_queue_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rag_sync_queue_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      reminder_actions: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          note: string | null
          reminder_id: string
          tenant_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          reminder_id: string
          tenant_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          note?: string | null
          reminder_id?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reminder_actions_reminder_id_fkey"
            columns: ["reminder_id"]
            isOneToOne: false
            referencedRelation: "reminders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_actions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_actions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "reminder_actions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      reminder_config: {
        Row: {
          config_key: string
          config_value: Json
          id: string
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          config_key: string
          config_value: Json
          id?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          config_key?: string
          config_value?: Json
          id?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "reminder_config_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      reminder_emails: {
        Row: {
          body_html: string | null
          body_text: string | null
          id: string
          meta: Json | null
          sent_at: string
          subject: string
          tenant_id: string | null
          to_address: string
        }
        Insert: {
          body_html?: string | null
          body_text?: string | null
          id?: string
          meta?: Json | null
          sent_at?: string
          subject: string
          tenant_id?: string | null
          to_address: string
        }
        Update: {
          body_html?: string | null
          body_text?: string | null
          id?: string
          meta?: Json | null
          sent_at?: string
          subject?: string
          tenant_id?: string | null
          to_address?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_emails_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_emails_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "reminder_emails_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      reminder_events: {
        Row: {
          charge_id: string
          created_at: string
          customer_id: string
          delivered_at: string | null
          delivered_to: string
          id: string
          message_preview: string
          reminder_type: string
          rental_id: string
          snoozed_until: string | null
          status: string
          tenant_id: string | null
          unique_key: string | null
          vehicle_id: string
        }
        Insert: {
          charge_id: string
          created_at?: string
          customer_id: string
          delivered_at?: string | null
          delivered_to?: string
          id?: string
          message_preview: string
          reminder_type: string
          rental_id: string
          snoozed_until?: string | null
          status?: string
          tenant_id?: string | null
          unique_key?: string | null
          vehicle_id: string
        }
        Update: {
          charge_id?: string
          created_at?: string
          customer_id?: string
          delivered_at?: string | null
          delivered_to?: string
          id?: string
          message_preview?: string
          reminder_type?: string
          rental_id?: string
          snoozed_until?: string | null
          status?: string
          tenant_id?: string | null
          unique_key?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_events_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_events_charge_id_fkey"
            columns: ["charge_id"]
            isOneToOne: false
            referencedRelation: "view_customer_statements"
            referencedColumns: ["entry_id"]
          },
          {
            foreignKeyName: "reminder_events_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_events_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "reminder_events_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "reminder_events_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "reminder_events_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_events_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "reminder_events_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "reminder_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "reminder_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "reminder_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "reminder_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "reminder_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "reminder_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      reminder_logs: {
        Row: {
          amount: number
          channel: string
          charge_id: string
          created_at: string
          customer_id: string
          due_date: string
          id: string
          reminder_type: string
          rental_id: string
          sent_at: string
          tenant_id: string | null
        }
        Insert: {
          amount: number
          channel: string
          charge_id: string
          created_at?: string
          customer_id: string
          due_date: string
          id?: string
          reminder_type: string
          rental_id: string
          sent_at?: string
          tenant_id?: string | null
        }
        Update: {
          amount?: number
          channel?: string
          charge_id?: string
          created_at?: string
          customer_id?: string
          due_date?: string
          id?: string
          reminder_type?: string
          rental_id?: string
          sent_at?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reminder_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "reminder_logs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      reminder_rules: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          interval_type: string | null
          is_enabled: boolean
          is_recurring: boolean | null
          lead_days: number
          rule_code: string
          rule_type: string
          severity: string
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          description?: string | null
          id?: string
          interval_type?: string | null
          is_enabled?: boolean
          is_recurring?: boolean | null
          lead_days: number
          rule_code: string
          rule_type: string
          severity?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          interval_type?: string | null
          is_enabled?: boolean
          is_recurring?: boolean | null
          lead_days?: number
          rule_code?: string
          rule_type?: string
          severity?: string
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "reminder_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      reminder_settings: {
        Row: {
          id: string
          setting_key: string
          setting_value: Json
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          id?: string
          setting_key: string
          setting_value: Json
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          setting_key?: string
          setting_value?: Json
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "reminder_settings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      reminders: {
        Row: {
          context: Json
          created_at: string
          due_on: string
          id: string
          last_sent_at: string | null
          message: string
          object_id: string
          object_type: string
          remind_on: string
          rule_code: string
          severity: string
          snooze_until: string | null
          status: string
          tenant_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          context?: Json
          created_at?: string
          due_on: string
          id?: string
          last_sent_at?: string | null
          message: string
          object_id: string
          object_type: string
          remind_on: string
          rule_code: string
          severity?: string
          snooze_until?: string | null
          status?: string
          tenant_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          context?: Json
          created_at?: string
          due_on?: string
          id?: string
          last_sent_at?: string | null
          message?: string
          object_id?: string
          object_type?: string
          remind_on?: string
          rule_code?: string
          severity?: string
          snooze_until?: string | null
          status?: string
          tenant_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "reminders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rental_additional_drivers: {
        Row: {
          boldsign_signer_email: string | null
          created_at: string
          email: string | null
          id: string
          identity_verification_id: string | null
          license_number: string | null
          listing_only: boolean
          name: string
          phone: string | null
          rental_id: string
          signed_at: string | null
          signing_status: string
          tenant_id: string
          updated_at: string
          verification_status: string
          verification_url: string | null
        }
        Insert: {
          boldsign_signer_email?: string | null
          created_at?: string
          email?: string | null
          id?: string
          identity_verification_id?: string | null
          license_number?: string | null
          listing_only?: boolean
          name: string
          phone?: string | null
          rental_id: string
          signed_at?: string | null
          signing_status?: string
          tenant_id: string
          updated_at?: string
          verification_status?: string
          verification_url?: string | null
        }
        Update: {
          boldsign_signer_email?: string | null
          created_at?: string
          email?: string | null
          id?: string
          identity_verification_id?: string | null
          license_number?: string | null
          listing_only?: boolean
          name?: string
          phone?: string | null
          rental_id?: string
          signed_at?: string | null
          signing_status?: string
          tenant_id?: string
          updated_at?: string
          verification_status?: string
          verification_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_additional_drivers_identity_verification_id_fkey"
            columns: ["identity_verification_id"]
            isOneToOne: false
            referencedRelation: "identity_verifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_additional_drivers_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_additional_drivers_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_additional_drivers_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_additional_drivers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_additional_drivers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_additional_drivers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rental_agreement_templates: {
        Row: {
          created_at: string | null
          created_by: string | null
          html_content: string
          id: string
          is_active: boolean | null
          is_default: boolean | null
          name: string
          tenant_id: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          html_content: string
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          name?: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          html_content?: string
          id?: string
          is_active?: boolean | null
          is_default?: boolean | null
          name?: string
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_agreement_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_agreement_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "rental_agreement_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_agreement_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_agreement_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rental_agreements: {
        Row: {
          agreement_type: string
          boldsign_mode: string | null
          created_at: string | null
          document_id: string | null
          document_status: string | null
          email_delivered_at: string | null
          email_delivery_error: string | null
          email_delivery_status: string | null
          email_provider_message_id: string | null
          envelope_completed_at: string | null
          envelope_created_at: string | null
          envelope_sent_at: string | null
          id: string
          period_end_date: string | null
          period_start_date: string | null
          rental_id: string
          signed_document_id: string | null
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          agreement_type: string
          boldsign_mode?: string | null
          created_at?: string | null
          document_id?: string | null
          document_status?: string | null
          email_delivered_at?: string | null
          email_delivery_error?: string | null
          email_delivery_status?: string | null
          email_provider_message_id?: string | null
          envelope_completed_at?: string | null
          envelope_created_at?: string | null
          envelope_sent_at?: string | null
          id?: string
          period_end_date?: string | null
          period_start_date?: string | null
          rental_id: string
          signed_document_id?: string | null
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          agreement_type?: string
          boldsign_mode?: string | null
          created_at?: string | null
          document_id?: string | null
          document_status?: string | null
          email_delivered_at?: string | null
          email_delivery_error?: string | null
          email_delivery_status?: string | null
          email_provider_message_id?: string | null
          envelope_completed_at?: string | null
          envelope_created_at?: string | null
          envelope_sent_at?: string | null
          id?: string
          period_end_date?: string | null
          period_start_date?: string | null
          rental_id?: string
          signed_document_id?: string | null
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_agreements_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_agreements_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_agreements_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_agreements_signed_document_id_fkey"
            columns: ["signed_document_id"]
            isOneToOne: false
            referencedRelation: "customer_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_agreements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_agreements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_agreements_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rental_card_mandates: {
        Row: {
          accepted_at: string
          card_brand: string | null
          card_last4: string | null
          customer_id: string
          disclosed_amount: number | null
          id: string
          invalidated_at: string | null
          invalidated_reason: string | null
          mandate_text: string
          mandate_version: string
          payment_method_id: string | null
          rental_id: string | null
          signed_document_id: string | null
          source: string
          tenant_id: string
        }
        Insert: {
          accepted_at?: string
          card_brand?: string | null
          card_last4?: string | null
          customer_id: string
          disclosed_amount?: number | null
          id?: string
          invalidated_at?: string | null
          invalidated_reason?: string | null
          mandate_text: string
          mandate_version: string
          payment_method_id?: string | null
          rental_id?: string | null
          signed_document_id?: string | null
          source: string
          tenant_id: string
        }
        Update: {
          accepted_at?: string
          card_brand?: string | null
          card_last4?: string | null
          customer_id?: string
          disclosed_amount?: number | null
          id?: string
          invalidated_at?: string | null
          invalidated_reason?: string | null
          mandate_text?: string
          mandate_version?: string
          payment_method_id?: string | null
          rental_id?: string | null
          signed_document_id?: string | null
          source?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_card_mandates_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_card_mandates_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rental_card_mandates_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rental_card_mandates_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rental_card_mandates_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_card_mandates_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_card_mandates_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_card_mandates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_card_mandates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_card_mandates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rental_damage_reports: {
        Row: {
          created_at: string | null
          findings: Json | null
          generated_at: string | null
          generated_by: string | null
          giving_photo_count: number | null
          has_new_damage: boolean | null
          id: string
          model: string | null
          overall_severity: string | null
          receiving_photo_count: number | null
          rental_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          reviewer_notes: string | null
          summary: string | null
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          findings?: Json | null
          generated_at?: string | null
          generated_by?: string | null
          giving_photo_count?: number | null
          has_new_damage?: boolean | null
          id?: string
          model?: string | null
          overall_severity?: string | null
          receiving_photo_count?: number | null
          rental_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          summary?: string | null
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          findings?: Json | null
          generated_at?: string | null
          generated_by?: string | null
          giving_photo_count?: number | null
          has_new_damage?: boolean | null
          id?: string
          model?: string | null
          overall_severity?: string | null
          receiving_photo_count?: number | null
          rental_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviewer_notes?: string | null
          summary?: string | null
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_damage_reports_generated_by_fkey"
            columns: ["generated_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_damage_reports_generated_by_fkey"
            columns: ["generated_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "rental_damage_reports_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: true
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_damage_reports_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: true
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_damage_reports_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: true
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_damage_reports_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_damage_reports_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "rental_damage_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_damage_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_damage_reports_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rental_extensions: {
        Row: {
          approved_at: string | null
          bonzah_confirmed_at: string | null
          bonzah_policy_id: string | null
          cancelled_at: string | null
          checkout_url: string | null
          created_at: string
          extension_days: number | null
          id: string
          insurance_amount: number
          new_end_date: string | null
          paid_amount: number
          paid_at: string | null
          previous_end_date: string | null
          refunded_amount: number
          rental_amount: number
          rental_id: string
          requested_at: string | null
          sequence_number: number
          service_fee_amount: number
          status: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          tax_amount: number
          tenant_id: string
          total_amount: number | null
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          bonzah_confirmed_at?: string | null
          bonzah_policy_id?: string | null
          cancelled_at?: string | null
          checkout_url?: string | null
          created_at?: string
          extension_days?: number | null
          id?: string
          insurance_amount?: number
          new_end_date?: string | null
          paid_amount?: number
          paid_at?: string | null
          previous_end_date?: string | null
          refunded_amount?: number
          rental_amount?: number
          rental_id: string
          requested_at?: string | null
          sequence_number: number
          service_fee_amount?: number
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          tax_amount?: number
          tenant_id: string
          total_amount?: number | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          bonzah_confirmed_at?: string | null
          bonzah_policy_id?: string | null
          cancelled_at?: string | null
          checkout_url?: string | null
          created_at?: string
          extension_days?: number | null
          id?: string
          insurance_amount?: number
          new_end_date?: string | null
          paid_amount?: number
          paid_at?: string | null
          previous_end_date?: string | null
          refunded_amount?: number
          rental_amount?: number
          rental_id?: string
          requested_at?: string | null
          sequence_number?: number
          service_fee_amount?: number
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          tax_amount?: number
          tenant_id?: string
          total_amount?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_extensions_bonzah_policy_id_fkey"
            columns: ["bonzah_policy_id"]
            isOneToOne: false
            referencedRelation: "bonzah_insurance_policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extensions_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extensions_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_extensions_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_extensions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extensions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_extensions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rental_extras: {
        Row: {
          billing_type: string
          created_at: string
          description: string | null
          id: string
          image_urls: string[] | null
          is_active: boolean
          max_quantity: number | null
          name: string
          price: number
          pricing_type: string
          sort_order: number
          tenant_id: string
          updated_at: string
        }
        Insert: {
          billing_type?: string
          created_at?: string
          description?: string | null
          id?: string
          image_urls?: string[] | null
          is_active?: boolean
          max_quantity?: number | null
          name: string
          price: number
          pricing_type?: string
          sort_order?: number
          tenant_id: string
          updated_at?: string
        }
        Update: {
          billing_type?: string
          created_at?: string
          description?: string | null
          id?: string
          image_urls?: string[] | null
          is_active?: boolean
          max_quantity?: number | null
          name?: string
          price?: number
          pricing_type?: string
          sort_order?: number
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_extras_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extras_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_extras_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rental_extras_selections: {
        Row: {
          billing_type_at_booking: string
          created_at: string
          extra_id: string
          id: string
          price_at_booking: number
          quantity: number
          rental_id: string
        }
        Insert: {
          billing_type_at_booking?: string
          created_at?: string
          extra_id: string
          id?: string
          price_at_booking: number
          quantity?: number
          rental_id: string
        }
        Update: {
          billing_type_at_booking?: string
          created_at?: string
          extra_id?: string
          id?: string
          price_at_booking?: number
          quantity?: number
          rental_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_extras_selections_extra_id_fkey"
            columns: ["extra_id"]
            isOneToOne: false
            referencedRelation: "rental_extras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extras_selections_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extras_selections_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_extras_selections_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
        ]
      }
      rental_extras_vehicle_pricing: {
        Row: {
          created_at: string
          extra_id: string
          id: string
          price: number
          updated_at: string
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          extra_id: string
          id?: string
          price: number
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          extra_id?: string
          id?: string
          price?: number
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_extras_vehicle_pricing_extra_id_fkey"
            columns: ["extra_id"]
            isOneToOne: false
            referencedRelation: "rental_extras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extras_vehicle_pricing_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_extras_vehicle_pricing_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extras_vehicle_pricing_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_extras_vehicle_pricing_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_extras_vehicle_pricing_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      rental_handover_photos: {
        Row: {
          caption: string | null
          file_name: string
          file_path: string
          file_url: string
          handover_id: string
          id: string
          tenant_id: string | null
          uploaded_at: string | null
          uploaded_by: string | null
        }
        Insert: {
          caption?: string | null
          file_name: string
          file_path: string
          file_url: string
          handover_id: string
          id?: string
          tenant_id?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          caption?: string | null
          file_name?: string
          file_path?: string
          file_url?: string
          handover_id?: string
          id?: string
          tenant_id?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_handover_photos_handover_id_fkey"
            columns: ["handover_id"]
            isOneToOne: false
            referencedRelation: "rental_key_handovers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_handover_photos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_handover_photos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_handover_photos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_handover_photos_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_handover_photos_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      rental_insurance_verifications: {
        Row: {
          axle_account_id: string | null
          axle_policy_id: string | null
          carrier_name: string | null
          coverage_verified: boolean | null
          created_at: string | null
          customer_id: string | null
          id: string
          policy_details: Json | null
          policy_number: string | null
          rental_id: string | null
          tenant_id: string | null
          updated_at: string | null
          verification_status: string
          verification_type: string
        }
        Insert: {
          axle_account_id?: string | null
          axle_policy_id?: string | null
          carrier_name?: string | null
          coverage_verified?: boolean | null
          created_at?: string | null
          customer_id?: string | null
          id?: string
          policy_details?: Json | null
          policy_number?: string | null
          rental_id?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          verification_status?: string
          verification_type?: string
        }
        Update: {
          axle_account_id?: string | null
          axle_policy_id?: string | null
          carrier_name?: string | null
          coverage_verified?: boolean | null
          created_at?: string | null
          customer_id?: string | null
          id?: string
          policy_details?: Json | null
          policy_number?: string | null
          rental_id?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          verification_status?: string
          verification_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_insurance_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_insurance_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rental_insurance_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rental_insurance_verifications_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rental_insurance_verifications_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_insurance_verifications_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_insurance_verifications_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_insurance_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_insurance_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_insurance_verifications_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rental_key_handovers: {
        Row: {
          created_at: string | null
          handed_at: string | null
          handed_by: string | null
          handover_type: Database["public"]["Enums"]["key_handover_type"]
          id: string
          mileage: number | null
          notes: string | null
          rental_id: string
          tenant_id: string | null
          updated_at: string | null
          vehicle_id: string | null
        }
        Insert: {
          created_at?: string | null
          handed_at?: string | null
          handed_by?: string | null
          handover_type: Database["public"]["Enums"]["key_handover_type"]
          id?: string
          mileage?: number | null
          notes?: string | null
          rental_id: string
          tenant_id?: string | null
          updated_at?: string | null
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string | null
          handed_at?: string | null
          handed_by?: string | null
          handover_type?: Database["public"]["Enums"]["key_handover_type"]
          id?: string
          mileage?: number | null
          notes?: string | null
          rental_id?: string
          tenant_id?: string | null
          updated_at?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_key_handovers_handed_by_fkey"
            columns: ["handed_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_key_handovers_handed_by_fkey"
            columns: ["handed_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "rental_key_handovers_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_key_handovers_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_key_handovers_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_key_handovers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_key_handovers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_key_handovers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_key_handovers_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_key_handovers_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_key_handovers_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_key_handovers_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_key_handovers_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      rental_reviews: {
        Row: {
          comment: string | null
          created_at: string | null
          customer_id: string
          id: string
          is_skipped: boolean | null
          rating: number | null
          rental_id: string
          reviewer_id: string
          tags: Json | null
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          comment?: string | null
          created_at?: string | null
          customer_id: string
          id?: string
          is_skipped?: boolean | null
          rating?: number | null
          rental_id: string
          reviewer_id: string
          tags?: Json | null
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string | null
          customer_id?: string
          id?: string
          is_skipped?: boolean | null
          rating?: number | null
          rental_id?: string
          reviewer_id?: string
          tags?: Json | null
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_reviews_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_reviews_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rental_reviews_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rental_reviews_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rental_reviews_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: true
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_reviews_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: true
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_reviews_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: true
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "rental_reviews_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_reviews_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_reviews_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rental_sync_locks: {
        Row: {
          expires_at: string
          locked_at: string
          locked_by: string
          provider: string
          rental_id: string
          tenant_id: string
        }
        Insert: {
          expires_at: string
          locked_at?: string
          locked_by: string
          provider: string
          rental_id: string
          tenant_id: string
        }
        Update: {
          expires_at?: string
          locked_at?: string
          locked_by?: string
          provider?: string
          rental_id?: string
          tenant_id?: string
        }
        Relationships: []
      }
      rental_vehicle_swaps: {
        Row: {
          created_at: string
          id: string
          new_vehicle_id: string | null
          old_vehicle_id: string | null
          reason: string | null
          rental_id: string
          swapped_by: string | null
          tenant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          new_vehicle_id?: string | null
          old_vehicle_id?: string | null
          reason?: string | null
          rental_id: string
          swapped_by?: string | null
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          new_vehicle_id?: string | null
          old_vehicle_id?: string | null
          reason?: string | null
          rental_id?: string
          swapped_by?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rental_vehicle_swaps_new_vehicle_id_fkey"
            columns: ["new_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_new_vehicle_id_fkey"
            columns: ["new_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_new_vehicle_id_fkey"
            columns: ["new_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_new_vehicle_id_fkey"
            columns: ["new_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_new_vehicle_id_fkey"
            columns: ["new_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_old_vehicle_id_fkey"
            columns: ["old_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_old_vehicle_id_fkey"
            columns: ["old_vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_old_vehicle_id_fkey"
            columns: ["old_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_old_vehicle_id_fkey"
            columns: ["old_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_old_vehicle_id_fkey"
            columns: ["old_vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_swapped_by_fkey"
            columns: ["swapped_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_swapped_by_fkey"
            columns: ["swapped_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_vehicle_swaps_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      rentals: {
        Row: {
          approval_status: string | null
          approved_at: string | null
          auto_extend_charge_count: number
          auto_extend_charge_mode: string
          auto_extend_enabled: boolean
          auto_extend_exceptions: Json
          auto_extend_failed_attempts: number
          auto_extend_interval_count: number
          auto_extend_last_charge_at: string | null
          auto_extend_last_reminder_at: string | null
          auto_extend_lead_hours: number
          auto_extend_max_periods: number | null
          auto_extend_next_charge_at: string | null
          auto_extend_overrides: Json
          auto_extend_paused: boolean
          auto_extend_paused_at: string | null
          auto_extend_pending_extension_id: string | null
          auto_extend_period_unit: string
          auto_extend_reminder_count: number
          auto_extend_reminder_enabled: boolean
          auto_extend_reminder_interval_days: number
          auto_extend_reminder_max: number
          auto_extend_reminder_send_weekday: number | null
          auto_extend_status: string
          boldsign_mode: string | null
          bonzah_policy_id: string | null
          cancellation_reason: string | null
          cancellation_requested: boolean | null
          collection_address: string | null
          collection_fee: number | null
          collection_location_id: string | null
          created_at: string | null
          creation_context: Json | null
          customer_id: string | null
          daily_mileage_override: number | null
          delivery_address: string | null
          delivery_fee: number | null
          delivery_location_id: string | null
          delivery_method: string | null
          delivery_option: string | null
          deposit_amount_override: number | null
          deposit_hold_amount: number | null
          deposit_hold_attempt_seq: number
          deposit_hold_card_brand: string | null
          deposit_hold_card_exp_month: number | null
          deposit_hold_card_exp_year: number | null
          deposit_hold_card_funding: string | null
          deposit_hold_card_last4: string | null
          deposit_hold_chain_expires_at: string | null
          deposit_hold_connect_account_id: string | null
          deposit_hold_currency: string | null
          deposit_hold_expires_at: string | null
          deposit_hold_expiry_source: string | null
          deposit_hold_extended_auth: boolean | null
          deposit_hold_failure_count: number
          deposit_hold_last_error: string | null
          deposit_hold_last_error_code: string | null
          deposit_hold_next_retry_at: string | null
          deposit_hold_payment_intent_id: string | null
          deposit_hold_payment_method_id: string | null
          deposit_hold_placed_at: string | null
          deposit_hold_platform_account: string | null
          deposit_hold_release_requested_at: string | null
          deposit_hold_status: string | null
          deposit_hold_status_changed_at: string | null
          deposit_hold_stripe_customer_id: string | null
          deposit_hold_stripe_mode: string | null
          deposit_hold_target_amount: number | null
          deposit_hold_verified_at: string | null
          deposit_hold_window_seconds: number | null
          disclosed_hold_amount: number | null
          disclosed_hold_at: string | null
          disclosed_hold_source: string | null
          disclosed_hold_version: string | null
          discount_applied: number | null
          document_status: string | null
          docusign_envelope_id: string | null
          driver_age_range: string | null
          end_date: string | null
          envelope_completed_at: string | null
          envelope_created_at: string | null
          envelope_sent_at: string | null
          excess_mileage_rate_override: number | null
          extension_amount: number | null
          extension_checkout_url: string | null
          has_installment_plan: boolean | null
          health_severity: string | null
          id: string
          id_verification_waived: boolean
          id_verification_waived_at: string | null
          id_verification_waived_by: string | null
          id_verification_waived_reason: string | null
          installment_plan_id: string | null
          insurance_premium: number | null
          insurance_status: string | null
          is_extended: boolean | null
          is_gig_driver: boolean | null
          is_pay_as_you_go: boolean
          is_unlimited_mileage: boolean
          lockbox_sent_at: string | null
          monthly_amount: number
          monthly_mileage_override: number | null
          original_end_date: string | null
          payg_accrual_day_count: number
          payg_auto_reminders_enabled: boolean
          payg_closed_at: string | null
          payg_last_accrual_at: string | null
          payg_last_reminder_sent_at: string | null
          payg_max_duration_alerted: boolean
          payg_next_accrual_at: string | null
          payg_paused: boolean
          payg_paused_at: string | null
          payg_reminder_count: number
          payg_reminder_interval_days: number | null
          payg_start_ts: string | null
          payment_mode: string | null
          payment_status: string | null
          pickup_location: string | null
          pickup_location_id: string | null
          pickup_time: string | null
          platform_account: string
          previous_end_date: string | null
          promo_code: string | null
          renewed_from_rental_id: string | null
          rental_number: string | null
          rental_period_type: string | null
          return_location: string | null
          return_location_id: string | null
          return_reminder_sent_at: string | null
          return_time: string | null
          schedule: string | null
          signed_document_id: string | null
          sms_consent: boolean
          sms_consent_at: string | null
          source: string | null
          start_date: string
          status: string | null
          tenant_id: string | null
          turo_promoted_at: string | null
          turo_promotion_batch_id: string | null
          turo_reservation_id: string | null
          turo_total_amount: number | null
          turo_vehicle_match: string | null
          unlimited_mileage_tier: string | null
          unlimited_mileage_total: number | null
          updated_at: string
          uses_delivery_service: boolean | null
          vehicle_id: string | null
          weekly_mileage_override: number | null
        }
        Insert: {
          approval_status?: string | null
          approved_at?: string | null
          auto_extend_charge_count?: number
          auto_extend_charge_mode?: string
          auto_extend_enabled?: boolean
          auto_extend_exceptions?: Json
          auto_extend_failed_attempts?: number
          auto_extend_interval_count?: number
          auto_extend_last_charge_at?: string | null
          auto_extend_last_reminder_at?: string | null
          auto_extend_lead_hours?: number
          auto_extend_max_periods?: number | null
          auto_extend_next_charge_at?: string | null
          auto_extend_overrides?: Json
          auto_extend_paused?: boolean
          auto_extend_paused_at?: string | null
          auto_extend_pending_extension_id?: string | null
          auto_extend_period_unit?: string
          auto_extend_reminder_count?: number
          auto_extend_reminder_enabled?: boolean
          auto_extend_reminder_interval_days?: number
          auto_extend_reminder_max?: number
          auto_extend_reminder_send_weekday?: number | null
          auto_extend_status?: string
          boldsign_mode?: string | null
          bonzah_policy_id?: string | null
          cancellation_reason?: string | null
          cancellation_requested?: boolean | null
          collection_address?: string | null
          collection_fee?: number | null
          collection_location_id?: string | null
          created_at?: string | null
          creation_context?: Json | null
          customer_id?: string | null
          daily_mileage_override?: number | null
          delivery_address?: string | null
          delivery_fee?: number | null
          delivery_location_id?: string | null
          delivery_method?: string | null
          delivery_option?: string | null
          deposit_amount_override?: number | null
          deposit_hold_amount?: number | null
          deposit_hold_attempt_seq?: number
          deposit_hold_card_brand?: string | null
          deposit_hold_card_exp_month?: number | null
          deposit_hold_card_exp_year?: number | null
          deposit_hold_card_funding?: string | null
          deposit_hold_card_last4?: string | null
          deposit_hold_chain_expires_at?: string | null
          deposit_hold_connect_account_id?: string | null
          deposit_hold_currency?: string | null
          deposit_hold_expires_at?: string | null
          deposit_hold_expiry_source?: string | null
          deposit_hold_extended_auth?: boolean | null
          deposit_hold_failure_count?: number
          deposit_hold_last_error?: string | null
          deposit_hold_last_error_code?: string | null
          deposit_hold_next_retry_at?: string | null
          deposit_hold_payment_intent_id?: string | null
          deposit_hold_payment_method_id?: string | null
          deposit_hold_placed_at?: string | null
          deposit_hold_platform_account?: string | null
          deposit_hold_release_requested_at?: string | null
          deposit_hold_status?: string | null
          deposit_hold_status_changed_at?: string | null
          deposit_hold_stripe_customer_id?: string | null
          deposit_hold_stripe_mode?: string | null
          deposit_hold_target_amount?: number | null
          deposit_hold_verified_at?: string | null
          deposit_hold_window_seconds?: number | null
          disclosed_hold_amount?: number | null
          disclosed_hold_at?: string | null
          disclosed_hold_source?: string | null
          disclosed_hold_version?: string | null
          discount_applied?: number | null
          document_status?: string | null
          docusign_envelope_id?: string | null
          driver_age_range?: string | null
          end_date?: string | null
          envelope_completed_at?: string | null
          envelope_created_at?: string | null
          envelope_sent_at?: string | null
          excess_mileage_rate_override?: number | null
          extension_amount?: number | null
          extension_checkout_url?: string | null
          has_installment_plan?: boolean | null
          health_severity?: string | null
          id?: string
          id_verification_waived?: boolean
          id_verification_waived_at?: string | null
          id_verification_waived_by?: string | null
          id_verification_waived_reason?: string | null
          installment_plan_id?: string | null
          insurance_premium?: number | null
          insurance_status?: string | null
          is_extended?: boolean | null
          is_gig_driver?: boolean | null
          is_pay_as_you_go?: boolean
          is_unlimited_mileage?: boolean
          lockbox_sent_at?: string | null
          monthly_amount: number
          monthly_mileage_override?: number | null
          original_end_date?: string | null
          payg_accrual_day_count?: number
          payg_auto_reminders_enabled?: boolean
          payg_closed_at?: string | null
          payg_last_accrual_at?: string | null
          payg_last_reminder_sent_at?: string | null
          payg_max_duration_alerted?: boolean
          payg_next_accrual_at?: string | null
          payg_paused?: boolean
          payg_paused_at?: string | null
          payg_reminder_count?: number
          payg_reminder_interval_days?: number | null
          payg_start_ts?: string | null
          payment_mode?: string | null
          payment_status?: string | null
          pickup_location?: string | null
          pickup_location_id?: string | null
          pickup_time?: string | null
          platform_account?: string
          previous_end_date?: string | null
          promo_code?: string | null
          renewed_from_rental_id?: string | null
          rental_number?: string | null
          rental_period_type?: string | null
          return_location?: string | null
          return_location_id?: string | null
          return_reminder_sent_at?: string | null
          return_time?: string | null
          schedule?: string | null
          signed_document_id?: string | null
          sms_consent?: boolean
          sms_consent_at?: string | null
          source?: string | null
          start_date: string
          status?: string | null
          tenant_id?: string | null
          turo_promoted_at?: string | null
          turo_promotion_batch_id?: string | null
          turo_reservation_id?: string | null
          turo_total_amount?: number | null
          turo_vehicle_match?: string | null
          unlimited_mileage_tier?: string | null
          unlimited_mileage_total?: number | null
          updated_at?: string
          uses_delivery_service?: boolean | null
          vehicle_id?: string | null
          weekly_mileage_override?: number | null
        }
        Update: {
          approval_status?: string | null
          approved_at?: string | null
          auto_extend_charge_count?: number
          auto_extend_charge_mode?: string
          auto_extend_enabled?: boolean
          auto_extend_exceptions?: Json
          auto_extend_failed_attempts?: number
          auto_extend_interval_count?: number
          auto_extend_last_charge_at?: string | null
          auto_extend_last_reminder_at?: string | null
          auto_extend_lead_hours?: number
          auto_extend_max_periods?: number | null
          auto_extend_next_charge_at?: string | null
          auto_extend_overrides?: Json
          auto_extend_paused?: boolean
          auto_extend_paused_at?: string | null
          auto_extend_pending_extension_id?: string | null
          auto_extend_period_unit?: string
          auto_extend_reminder_count?: number
          auto_extend_reminder_enabled?: boolean
          auto_extend_reminder_interval_days?: number
          auto_extend_reminder_max?: number
          auto_extend_reminder_send_weekday?: number | null
          auto_extend_status?: string
          boldsign_mode?: string | null
          bonzah_policy_id?: string | null
          cancellation_reason?: string | null
          cancellation_requested?: boolean | null
          collection_address?: string | null
          collection_fee?: number | null
          collection_location_id?: string | null
          created_at?: string | null
          creation_context?: Json | null
          customer_id?: string | null
          daily_mileage_override?: number | null
          delivery_address?: string | null
          delivery_fee?: number | null
          delivery_location_id?: string | null
          delivery_method?: string | null
          delivery_option?: string | null
          deposit_amount_override?: number | null
          deposit_hold_amount?: number | null
          deposit_hold_attempt_seq?: number
          deposit_hold_card_brand?: string | null
          deposit_hold_card_exp_month?: number | null
          deposit_hold_card_exp_year?: number | null
          deposit_hold_card_funding?: string | null
          deposit_hold_card_last4?: string | null
          deposit_hold_chain_expires_at?: string | null
          deposit_hold_connect_account_id?: string | null
          deposit_hold_currency?: string | null
          deposit_hold_expires_at?: string | null
          deposit_hold_expiry_source?: string | null
          deposit_hold_extended_auth?: boolean | null
          deposit_hold_failure_count?: number
          deposit_hold_last_error?: string | null
          deposit_hold_last_error_code?: string | null
          deposit_hold_next_retry_at?: string | null
          deposit_hold_payment_intent_id?: string | null
          deposit_hold_payment_method_id?: string | null
          deposit_hold_placed_at?: string | null
          deposit_hold_platform_account?: string | null
          deposit_hold_release_requested_at?: string | null
          deposit_hold_status?: string | null
          deposit_hold_status_changed_at?: string | null
          deposit_hold_stripe_customer_id?: string | null
          deposit_hold_stripe_mode?: string | null
          deposit_hold_target_amount?: number | null
          deposit_hold_verified_at?: string | null
          deposit_hold_window_seconds?: number | null
          disclosed_hold_amount?: number | null
          disclosed_hold_at?: string | null
          disclosed_hold_source?: string | null
          disclosed_hold_version?: string | null
          discount_applied?: number | null
          document_status?: string | null
          docusign_envelope_id?: string | null
          driver_age_range?: string | null
          end_date?: string | null
          envelope_completed_at?: string | null
          envelope_created_at?: string | null
          envelope_sent_at?: string | null
          excess_mileage_rate_override?: number | null
          extension_amount?: number | null
          extension_checkout_url?: string | null
          has_installment_plan?: boolean | null
          health_severity?: string | null
          id?: string
          id_verification_waived?: boolean
          id_verification_waived_at?: string | null
          id_verification_waived_by?: string | null
          id_verification_waived_reason?: string | null
          installment_plan_id?: string | null
          insurance_premium?: number | null
          insurance_status?: string | null
          is_extended?: boolean | null
          is_gig_driver?: boolean | null
          is_pay_as_you_go?: boolean
          is_unlimited_mileage?: boolean
          lockbox_sent_at?: string | null
          monthly_amount?: number
          monthly_mileage_override?: number | null
          original_end_date?: string | null
          payg_accrual_day_count?: number
          payg_auto_reminders_enabled?: boolean
          payg_closed_at?: string | null
          payg_last_accrual_at?: string | null
          payg_last_reminder_sent_at?: string | null
          payg_max_duration_alerted?: boolean
          payg_next_accrual_at?: string | null
          payg_paused?: boolean
          payg_paused_at?: string | null
          payg_reminder_count?: number
          payg_reminder_interval_days?: number | null
          payg_start_ts?: string | null
          payment_mode?: string | null
          payment_status?: string | null
          pickup_location?: string | null
          pickup_location_id?: string | null
          pickup_time?: string | null
          platform_account?: string
          previous_end_date?: string | null
          promo_code?: string | null
          renewed_from_rental_id?: string | null
          rental_number?: string | null
          rental_period_type?: string | null
          return_location?: string | null
          return_location_id?: string | null
          return_reminder_sent_at?: string | null
          return_time?: string | null
          schedule?: string | null
          signed_document_id?: string | null
          sms_consent?: boolean
          sms_consent_at?: string | null
          source?: string | null
          start_date?: string
          status?: string | null
          tenant_id?: string | null
          turo_promoted_at?: string | null
          turo_promotion_batch_id?: string | null
          turo_reservation_id?: string | null
          turo_total_amount?: number | null
          turo_vehicle_match?: string | null
          unlimited_mileage_tier?: string | null
          unlimited_mileage_total?: number | null
          updated_at?: string
          uses_delivery_service?: boolean | null
          vehicle_id?: string | null
          weekly_mileage_override?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rentals_auto_extend_pending_ext_fk"
            columns: ["auto_extend_pending_extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extension_totals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_auto_extend_pending_ext_fk"
            columns: ["auto_extend_pending_extension_id"]
            isOneToOne: false
            referencedRelation: "rental_extensions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_bonzah_policy_id_fkey"
            columns: ["bonzah_policy_id"]
            isOneToOne: false
            referencedRelation: "bonzah_insurance_policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_collection_location_id_fkey"
            columns: ["collection_location_id"]
            isOneToOne: false
            referencedRelation: "delivery_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rentals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rentals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rentals_delivery_location_id_fkey"
            columns: ["delivery_location_id"]
            isOneToOne: false
            referencedRelation: "delivery_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_id_verification_waived_by_fkey"
            columns: ["id_verification_waived_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_id_verification_waived_by_fkey"
            columns: ["id_verification_waived_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "rentals_installment_plan_id_fkey"
            columns: ["installment_plan_id"]
            isOneToOne: false
            referencedRelation: "installment_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_pickup_location_id_fkey"
            columns: ["pickup_location_id"]
            isOneToOne: false
            referencedRelation: "pickup_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_renewed_from_rental_id_fkey"
            columns: ["renewed_from_rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_renewed_from_rental_id_fkey"
            columns: ["renewed_from_rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rentals_renewed_from_rental_id_fkey"
            columns: ["renewed_from_rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rentals_return_location_id_fkey"
            columns: ["return_location_id"]
            isOneToOne: false
            referencedRelation: "pickup_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_signed_document_id_fkey"
            columns: ["signed_document_id"]
            isOneToOne: false
            referencedRelation: "customer_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rentals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rentals_turo_promotion_batch_fkey"
            columns: ["turo_promotion_batch_id"]
            isOneToOne: false
            referencedRelation: "turo_promotion_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rentals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rentals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rentals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      review_tags: {
        Row: {
          created_at: string
          id: string
          name: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_tags_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_tags_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "review_tags_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      sales_onboarding_submissions: {
        Row: {
          booking_url: string | null
          business_colours: string | null
          business_email: string | null
          business_name: string | null
          business_phone: string | null
          created_at: string
          created_by: string | null
          error_message: string | null
          extracted_colors: Json | null
          first_name: string | null
          fleet_size: string | null
          generated_email: string | null
          has_meta_ad_account: boolean | null
          id: string
          location: string | null
          logo_url: string | null
          meta_daily_budget: string | null
          operating_hours: string | null
          other_info: string | null
          portal_url: string | null
          slug: string | null
          status: string
          subscription_amount: number | null
          subscription_currency: string | null
          tenant_id: string | null
          updated_at: string
          vehicle_type: string | null
          wants_marketing: boolean | null
        }
        Insert: {
          booking_url?: string | null
          business_colours?: string | null
          business_email?: string | null
          business_name?: string | null
          business_phone?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          extracted_colors?: Json | null
          first_name?: string | null
          fleet_size?: string | null
          generated_email?: string | null
          has_meta_ad_account?: boolean | null
          id?: string
          location?: string | null
          logo_url?: string | null
          meta_daily_budget?: string | null
          operating_hours?: string | null
          other_info?: string | null
          portal_url?: string | null
          slug?: string | null
          status?: string
          subscription_amount?: number | null
          subscription_currency?: string | null
          tenant_id?: string | null
          updated_at?: string
          vehicle_type?: string | null
          wants_marketing?: boolean | null
        }
        Update: {
          booking_url?: string | null
          business_colours?: string | null
          business_email?: string | null
          business_name?: string | null
          business_phone?: string | null
          created_at?: string
          created_by?: string | null
          error_message?: string | null
          extracted_colors?: Json | null
          first_name?: string | null
          fleet_size?: string | null
          generated_email?: string | null
          has_meta_ad_account?: boolean | null
          id?: string
          location?: string | null
          logo_url?: string | null
          meta_daily_budget?: string | null
          operating_hours?: string | null
          other_info?: string | null
          portal_url?: string | null
          slug?: string | null
          status?: string
          subscription_amount?: number | null
          subscription_currency?: string | null
          tenant_id?: string | null
          updated_at?: string
          vehicle_type?: string | null
          wants_marketing?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_onboarding_submissions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_onboarding_submissions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "sales_onboarding_submissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_onboarding_submissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "sales_onboarding_submissions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      scheduled_installments: {
        Row: {
          amount: number
          created_at: string | null
          customer_id: string
          due_date: string
          failure_count: number | null
          id: string
          installment_number: number
          installment_plan_id: string
          invoice_status: Database["public"]["Enums"]["installment_invoice_status"]
          last_attempted_at: string | null
          last_failure_reason: string | null
          ledger_entry_id: string | null
          paid_at: string | null
          payment_id: string | null
          rental_id: string
          settling_payment_id: string | null
          status: string
          stripe_charge_id: string | null
          stripe_payment_intent_id: string | null
          superseded_by_installment_id: string | null
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          amount: number
          created_at?: string | null
          customer_id: string
          due_date: string
          failure_count?: number | null
          id?: string
          installment_number: number
          installment_plan_id: string
          invoice_status?: Database["public"]["Enums"]["installment_invoice_status"]
          last_attempted_at?: string | null
          last_failure_reason?: string | null
          ledger_entry_id?: string | null
          paid_at?: string | null
          payment_id?: string | null
          rental_id: string
          settling_payment_id?: string | null
          status?: string
          stripe_charge_id?: string | null
          stripe_payment_intent_id?: string | null
          superseded_by_installment_id?: string | null
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          customer_id?: string
          due_date?: string
          failure_count?: number | null
          id?: string
          installment_number?: number
          installment_plan_id?: string
          invoice_status?: Database["public"]["Enums"]["installment_invoice_status"]
          last_attempted_at?: string | null
          last_failure_reason?: string | null
          ledger_entry_id?: string | null
          paid_at?: string | null
          payment_id?: string | null
          rental_id?: string
          settling_payment_id?: string | null
          status?: string
          stripe_charge_id?: string | null
          stripe_payment_intent_id?: string | null
          superseded_by_installment_id?: string | null
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_installments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_installments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "scheduled_installments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "scheduled_installments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "scheduled_installments_installment_plan_id_fkey"
            columns: ["installment_plan_id"]
            isOneToOne: false
            referencedRelation: "installment_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_installments_ledger_entry_id_fkey"
            columns: ["ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_installments_ledger_entry_id_fkey"
            columns: ["ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "view_customer_statements"
            referencedColumns: ["entry_id"]
          },
          {
            foreignKeyName: "scheduled_installments_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_installments_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "v_payment_remaining"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "scheduled_installments_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "scheduled_installments_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "view_payments_export"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "scheduled_installments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_installments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "scheduled_installments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "scheduled_installments_settling_payment_id_fkey"
            columns: ["settling_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_installments_settling_payment_id_fkey"
            columns: ["settling_payment_id"]
            isOneToOne: false
            referencedRelation: "v_payment_remaining"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "scheduled_installments_settling_payment_id_fkey"
            columns: ["settling_payment_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "scheduled_installments_settling_payment_id_fkey"
            columns: ["settling_payment_id"]
            isOneToOne: false
            referencedRelation: "view_payments_export"
            referencedColumns: ["payment_id"]
          },
          {
            foreignKeyName: "scheduled_installments_superseded_by_installment_id_fkey"
            columns: ["superseded_by_installment_id"]
            isOneToOne: false
            referencedRelation: "scheduled_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_installments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_installments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "scheduled_installments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      service_records: {
        Row: {
          cost: number
          created_at: string | null
          description: string | null
          id: string
          mileage: number | null
          service_date: string
          service_type: string | null
          tenant_id: string | null
          vehicle_id: string
        }
        Insert: {
          cost?: number
          created_at?: string | null
          description?: string | null
          id?: string
          mileage?: number | null
          service_date: string
          service_type?: string | null
          tenant_id?: string | null
          vehicle_id: string
        }
        Update: {
          cost?: number
          created_at?: string | null
          description?: string | null
          id?: string
          mileage?: number | null
          service_date?: string
          service_type?: string | null
          tenant_id?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_records_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_records_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "service_records_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "service_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "service_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "service_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "service_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      settings_audit: {
        Row: {
          changed_at: string
          changed_by: string | null
          changed_fields: string[] | null
          id: string
          new_values: Json | null
          old_values: Json | null
          operation: string
          table_name: string
          tenant_id: string | null
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          changed_fields?: string[] | null
          id?: string
          new_values?: Json | null
          old_values?: Json | null
          operation: string
          table_name: string
          tenant_id?: string | null
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          changed_fields?: string[] | null
          id?: string
          new_values?: Json | null
          old_values?: Json | null
          operation?: string
          table_name?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "settings_audit_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "settings_audit_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "settings_audit_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      setup_checklist_items: {
        Row: {
          created_at: string
          description: string | null
          guide_url: string | null
          id: string
          is_published: boolean
          item_key: string
          sort_order: number
          title: string
          updated_at: string
          video_duration_seconds: number | null
          video_url: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          guide_url?: string | null
          id?: string
          is_published?: boolean
          item_key: string
          sort_order?: number
          title: string
          updated_at?: string
          video_duration_seconds?: number | null
          video_url?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          guide_url?: string | null
          id?: string
          is_published?: boolean
          item_key?: string
          sort_order?: number
          title?: string
          updated_at?: string
          video_duration_seconds?: number | null
          video_url?: string | null
        }
        Relationships: []
      }
      signup_attempts: {
        Row: {
          auth_user_id: string | null
          created_at: string
          email: string | null
          error_code: string | null
          id: string
          ip_address: string | null
          metadata: Json
          outcome: string
          plan_id: string | null
          scope: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          tenant_id: string | null
        }
        Insert: {
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          error_code?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json
          outcome: string
          plan_id?: string | null
          scope: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id?: string | null
        }
        Update: {
          auth_user_id?: string | null
          created_at?: string
          email?: string | null
          error_code?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json
          outcome?: string
          plan_id?: string | null
          scope?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signup_attempts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signup_attempts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "signup_attempts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      signup_plans: {
        Row: {
          amount_cents: number
          bullets: Json
          created_at: string
          currency: string
          fleet_band: string
          id: string
          interval: string
          is_highlighted: boolean
          is_visible: boolean
          max_vehicles: number
          name: string
          plan_key: string
          price_version: number
          sort_order: number
          stripe_lookup_key: string | null
          stripe_price_id: string | null
          tagline: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          amount_cents: number
          bullets?: Json
          created_at?: string
          currency?: string
          fleet_band?: string
          id?: string
          interval?: string
          is_highlighted?: boolean
          is_visible?: boolean
          max_vehicles: number
          name: string
          plan_key: string
          price_version?: number
          sort_order?: number
          stripe_lookup_key?: string | null
          stripe_price_id?: string | null
          tagline?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount_cents?: number
          bullets?: Json
          created_at?: string
          currency?: string
          fleet_band?: string
          id?: string
          interval?: string
          is_highlighted?: boolean
          is_visible?: boolean
          max_vehicles?: number
          name?: string
          plan_key?: string
          price_version?: number
          sort_order?: number
          stripe_lookup_key?: string | null
          stripe_price_id?: string | null
          tagline?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      sms_message_log: {
        Row: {
          created_at: string | null
          error_code: string | null
          error_message: string | null
          id: string
          message_id: number | null
          raw_payload: Json | null
          status: string
          twilio_sid: string
        }
        Insert: {
          created_at?: string | null
          error_code?: string | null
          error_message?: string | null
          id?: string
          message_id?: number | null
          raw_payload?: Json | null
          status: string
          twilio_sid: string
        }
        Update: {
          created_at?: string | null
          error_code?: string | null
          error_message?: string | null
          id?: string
          message_id?: number | null
          raw_payload?: Json | null
          status?: string
          twilio_sid?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_message_log_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_channel_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_unknown_messages: {
        Row: {
          channel: string
          content: string
          created_at: string | null
          direction: string
          external_id: string | null
          external_status: string | null
          id: number
          metadata: Json | null
          sender_id: string | null
          thread_id: string
        }
        Insert: {
          channel?: string
          content: string
          created_at?: string | null
          direction: string
          external_id?: string | null
          external_status?: string | null
          id?: number
          metadata?: Json | null
          sender_id?: string | null
          thread_id: string
        }
        Update: {
          channel?: string
          content?: string
          created_at?: string | null
          direction?: string
          external_id?: string | null
          external_status?: string | null
          id?: number
          metadata?: Json | null
          sender_id?: string | null
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_unknown_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "sms_unknown_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_unknown_threads: {
        Row: {
          created_at: string | null
          id: string
          last_message_at: string | null
          linked_at: string | null
          linked_customer_id: string | null
          message_count: number
          phone_number: string
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          last_message_at?: string | null
          linked_at?: string | null
          linked_customer_id?: string | null
          message_count?: number
          phone_number: string
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          last_message_at?: string | null
          linked_at?: string | null
          linked_customer_id?: string | null
          message_count?: number
          phone_number?: string
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sms_unknown_threads_linked_customer_id_fkey"
            columns: ["linked_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_unknown_threads_linked_customer_id_fkey"
            columns: ["linked_customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "sms_unknown_threads_linked_customer_id_fkey"
            columns: ["linked_customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "sms_unknown_threads_linked_customer_id_fkey"
            columns: ["linked_customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "sms_unknown_threads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_unknown_threads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "sms_unknown_threads_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      square_connections: {
        Row: {
          access_token_secret_id: string | null
          business_name: string | null
          connected_at: string
          connected_by: string | null
          created_at: string
          disconnected_at: string | null
          id: string
          last_error: string | null
          location_currency: string | null
          location_id: string | null
          merchant_id: string
          refresh_failure_count: number
          refresh_token_secret_id: string | null
          scopes: string[]
          square_mode: string
          status: string
          tenant_id: string
          token_expires_at: string | null
          updated_at: string
        }
        Insert: {
          access_token_secret_id?: string | null
          business_name?: string | null
          connected_at?: string
          connected_by?: string | null
          created_at?: string
          disconnected_at?: string | null
          id?: string
          last_error?: string | null
          location_currency?: string | null
          location_id?: string | null
          merchant_id: string
          refresh_failure_count?: number
          refresh_token_secret_id?: string | null
          scopes?: string[]
          square_mode?: string
          status?: string
          tenant_id: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          access_token_secret_id?: string | null
          business_name?: string | null
          connected_at?: string
          connected_by?: string | null
          created_at?: string
          disconnected_at?: string | null
          id?: string
          last_error?: string | null
          location_currency?: string | null
          location_id?: string | null
          merchant_id?: string
          refresh_failure_count?: number
          refresh_token_secret_id?: string | null
          scopes?: string[]
          square_mode?: string
          status?: string
          tenant_id?: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "square_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "square_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "square_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      square_oauth_state: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          origin: string | null
          return_to: string | null
          square_mode: string
          state: string
          tenant_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          origin?: string | null
          return_to?: string | null
          square_mode?: string
          state: string
          tenant_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          origin?: string | null
          return_to?: string | null
          square_mode?: string
          state?: string
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "square_oauth_state_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "square_oauth_state_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "square_oauth_state_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      square_webhook_events: {
        Row: {
          event_id: string
          event_type: string
          merchant_id: string | null
          payload: Json | null
          processed_at: string
          tenant_id: string | null
        }
        Insert: {
          event_id: string
          event_type: string
          merchant_id?: string | null
          payload?: Json | null
          processed_at?: string
          tenant_id?: string | null
        }
        Update: {
          event_id?: string
          event_type?: string
          merchant_id?: string | null
          payload?: Json | null
          processed_at?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "square_webhook_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "square_webhook_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "square_webhook_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      strategy_call_bookings: {
        Row: {
          booked_at: string
          booking_timezone: string | null
          cancel_url: string | null
          contact_request_id: string
          created_at: string
          external_booking_id: string
          external_calendar_id: string | null
          external_contact_id: string | null
          id: string
          last_provider_event_at: string
          last_provider_event_id: string | null
          last_provider_event_was_schedule_change: boolean
          meeting_url: string | null
          provider: string
          reschedule_url: string | null
          scheduled_end_at: string
          scheduled_start_at: string
          session_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          booked_at?: string
          booking_timezone?: string | null
          cancel_url?: string | null
          contact_request_id: string
          created_at?: string
          external_booking_id: string
          external_calendar_id?: string | null
          external_contact_id?: string | null
          id?: string
          last_provider_event_at: string
          last_provider_event_id?: string | null
          last_provider_event_was_schedule_change?: boolean
          meeting_url?: string | null
          provider?: string
          reschedule_url?: string | null
          scheduled_end_at: string
          scheduled_start_at: string
          session_id?: string | null
          status: string
          updated_at?: string
        }
        Update: {
          booked_at?: string
          booking_timezone?: string | null
          cancel_url?: string | null
          contact_request_id?: string
          created_at?: string
          external_booking_id?: string
          external_calendar_id?: string | null
          external_contact_id?: string | null
          id?: string
          last_provider_event_at?: string
          last_provider_event_id?: string | null
          last_provider_event_was_schedule_change?: boolean
          meeting_url?: string | null
          provider?: string
          reschedule_url?: string | null
          scheduled_end_at?: string
          scheduled_start_at?: string
          session_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "strategy_call_bookings_contact_request_id_fkey"
            columns: ["contact_request_id"]
            isOneToOne: false
            referencedRelation: "contact_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "strategy_call_bookings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "strategy_call_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      strategy_call_emails: {
        Row: {
          attempt_count: number
          booking_id: string | null
          call_status: string | null
          call_time: string | null
          contact_request_id: string
          created_at: string | null
          delivery_status: string
          email_type: string
          id: string
          idempotency_key: string
          last_attempt_at: string | null
          last_error: string | null
          provider_message_id: string | null
          scheduled_at: string
          sent_at: string | null
          suppressed_at: string | null
        }
        Insert: {
          attempt_count?: number
          booking_id?: string | null
          call_status?: string | null
          call_time?: string | null
          contact_request_id: string
          created_at?: string | null
          delivery_status?: string
          email_type: string
          id?: string
          idempotency_key: string
          last_attempt_at?: string | null
          last_error?: string | null
          provider_message_id?: string | null
          scheduled_at: string
          sent_at?: string | null
          suppressed_at?: string | null
        }
        Update: {
          attempt_count?: number
          booking_id?: string | null
          call_status?: string | null
          call_time?: string | null
          contact_request_id?: string
          created_at?: string | null
          delivery_status?: string
          email_type?: string
          id?: string
          idempotency_key?: string
          last_attempt_at?: string | null
          last_error?: string | null
          provider_message_id?: string | null
          scheduled_at?: string
          sent_at?: string | null
          suppressed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "strategy_call_emails_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "strategy_call_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "strategy_call_emails_contact_request_id_fkey"
            columns: ["contact_request_id"]
            isOneToOne: false
            referencedRelation: "contact_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      strategy_call_funnel_events: {
        Row: {
          booking_id: string | null
          content_version: string
          created_at: string
          dedupe_key: string
          event_name: string
          id: string
          metadata: Json
          occurred_at: string
          position_seconds: number | null
          progress_percent: number | null
          rate_limit_key: string
          session_id: string | null
          video_slug: string | null
        }
        Insert: {
          booking_id?: string | null
          content_version: string
          created_at?: string
          dedupe_key: string
          event_name: string
          id?: string
          metadata?: Json
          occurred_at?: string
          position_seconds?: number | null
          progress_percent?: number | null
          rate_limit_key: string
          session_id?: string | null
          video_slug?: string | null
        }
        Update: {
          booking_id?: string | null
          content_version?: string
          created_at?: string
          dedupe_key?: string
          event_name?: string
          id?: string
          metadata?: Json
          occurred_at?: string
          position_seconds?: number | null
          progress_percent?: number | null
          rate_limit_key?: string
          session_id?: string | null
          video_slug?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "strategy_call_funnel_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "strategy_call_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "strategy_call_funnel_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "strategy_call_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      strategy_call_sessions: {
        Row: {
          contact_request_id: string
          created_at: string
          expires_at: string
          id: string
          last_seen_at: string | null
          status: string
          submission_rate_key: string
          token_hash: string
          updated_at: string
        }
        Insert: {
          contact_request_id: string
          created_at?: string
          expires_at?: string
          id?: string
          last_seen_at?: string | null
          status?: string
          submission_rate_key: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          contact_request_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          last_seen_at?: string | null
          status?: string
          submission_rate_key?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "strategy_call_sessions_contact_request_id_fkey"
            columns: ["contact_request_id"]
            isOneToOne: true
            referencedRelation: "contact_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      strategy_call_webhook_events: {
        Row: {
          attempt_count: number
          booking_id: string | null
          event_type: string
          external_booking_id: string
          failure_code: string | null
          id: string
          processed_at: string | null
          processing_status: string
          provider: string
          provider_event_id: string
          provider_occurred_at: string
          received_at: string
          updated_at: string
        }
        Insert: {
          attempt_count?: number
          booking_id?: string | null
          event_type: string
          external_booking_id: string
          failure_code?: string | null
          id?: string
          processed_at?: string | null
          processing_status?: string
          provider?: string
          provider_event_id: string
          provider_occurred_at: string
          received_at?: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          booking_id?: string | null
          event_type?: string
          external_booking_id?: string
          failure_code?: string | null
          id?: string
          processed_at?: string | null
          processing_status?: string
          provider?: string
          provider_event_id?: string
          provider_occurred_at?: string
          received_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "strategy_call_webhook_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "strategy_call_bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_links: {
        Row: {
          activation_notified_at: string | null
          amount_snapshot: number
          awaiting_subscription_row_since: string | null
          billing_model_snapshot: string
          created_at: string
          created_by: string | null
          currency_snapshot: string
          expired_at: string | null
          expires_at: string
          first_started_at: string | null
          id: string
          interval_snapshot: string
          invoice_url_ref: string | null
          kind: string
          last_failure_reason: string | null
          last_session_expires_at: string | null
          last_session_id: string | null
          last_started_at: string | null
          link_mode: string
          mint_count: number
          money_reversal_reason: string | null
          money_reversed_at: string | null
          paid_after_expiry: boolean
          paid_at: string | null
          paid_source: string | null
          payment_attempted_at: string | null
          plan_id: string | null
          plan_name_snapshot: string
          rate_limited_at: string | null
          revoked_at: string | null
          revoked_by: string | null
          send_count: number
          sent_at: string | null
          sent_to: string | null
          status: string
          stripe_account_snapshot: string
          stripe_mode_snapshot: string
          stripe_price_id_snapshot: string
          stripe_subscription_id: string | null
          subscription_row_id: string | null
          superseded_at: string | null
          superseded_by: string | null
          tenant_id: string
          token_hash: string
          tos_accepted_at: string | null
          tos_accepted_ip: string | null
          tos_accepted_user_agent: string | null
          tos_version: string | null
          trial_days_snapshot: number
          updated_at: string
        }
        Insert: {
          activation_notified_at?: string | null
          amount_snapshot: number
          awaiting_subscription_row_since?: string | null
          billing_model_snapshot: string
          created_at?: string
          created_by?: string | null
          currency_snapshot: string
          expired_at?: string | null
          expires_at: string
          first_started_at?: string | null
          id?: string
          interval_snapshot: string
          invoice_url_ref?: string | null
          kind?: string
          last_failure_reason?: string | null
          last_session_expires_at?: string | null
          last_session_id?: string | null
          last_started_at?: string | null
          link_mode?: string
          mint_count?: number
          money_reversal_reason?: string | null
          money_reversed_at?: string | null
          paid_after_expiry?: boolean
          paid_at?: string | null
          paid_source?: string | null
          payment_attempted_at?: string | null
          plan_id?: string | null
          plan_name_snapshot: string
          rate_limited_at?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          send_count?: number
          sent_at?: string | null
          sent_to?: string | null
          status?: string
          stripe_account_snapshot: string
          stripe_mode_snapshot: string
          stripe_price_id_snapshot: string
          stripe_subscription_id?: string | null
          subscription_row_id?: string | null
          superseded_at?: string | null
          superseded_by?: string | null
          tenant_id: string
          token_hash: string
          tos_accepted_at?: string | null
          tos_accepted_ip?: string | null
          tos_accepted_user_agent?: string | null
          tos_version?: string | null
          trial_days_snapshot?: number
          updated_at?: string
        }
        Update: {
          activation_notified_at?: string | null
          amount_snapshot?: number
          awaiting_subscription_row_since?: string | null
          billing_model_snapshot?: string
          created_at?: string
          created_by?: string | null
          currency_snapshot?: string
          expired_at?: string | null
          expires_at?: string
          first_started_at?: string | null
          id?: string
          interval_snapshot?: string
          invoice_url_ref?: string | null
          kind?: string
          last_failure_reason?: string | null
          last_session_expires_at?: string | null
          last_session_id?: string | null
          last_started_at?: string | null
          link_mode?: string
          mint_count?: number
          money_reversal_reason?: string | null
          money_reversed_at?: string | null
          paid_after_expiry?: boolean
          paid_at?: string | null
          paid_source?: string | null
          payment_attempted_at?: string | null
          plan_id?: string | null
          plan_name_snapshot?: string
          rate_limited_at?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          send_count?: number
          sent_at?: string | null
          sent_to?: string | null
          status?: string
          stripe_account_snapshot?: string
          stripe_mode_snapshot?: string
          stripe_price_id_snapshot?: string
          stripe_subscription_id?: string | null
          subscription_row_id?: string | null
          superseded_at?: string | null
          superseded_by?: string | null
          tenant_id?: string
          token_hash?: string
          tos_accepted_at?: string | null
          tos_accepted_ip?: string | null
          tos_accepted_user_agent?: string | null
          tos_version?: string | null
          trial_days_snapshot?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "subscription_links_invoice_url_ref_fkey"
            columns: ["invoice_url_ref"]
            isOneToOne: false
            referencedRelation: "tenant_subscription_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_links_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_links_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_links_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "subscription_links_subscription_row_id_fkey"
            columns: ["subscription_row_id"]
            isOneToOne: false
            referencedRelation: "tenant_subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_links_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "subscription_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "subscription_links_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          amount: number
          billing_model: string
          created_at: string
          currency: string
          description: string | null
          features: Json
          id: string
          interval: string
          is_active: boolean
          name: string
          sort_order: number
          stripe_account: string
          stripe_price_id: string | null
          stripe_product_id: string | null
          tenant_id: string
          trial_days: number
          updated_at: string
        }
        Insert: {
          amount: number
          billing_model?: string
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json
          id?: string
          interval?: string
          is_active?: boolean
          name: string
          sort_order?: number
          stripe_account?: string
          stripe_price_id?: string | null
          stripe_product_id?: string | null
          tenant_id: string
          trial_days?: number
          updated_at?: string
        }
        Update: {
          amount?: number
          billing_model?: string
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json
          id?: string
          interval?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          stripe_account?: string
          stripe_price_id?: string | null
          stripe_product_id?: string | null
          tenant_id?: string
          trial_days?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "subscription_plans_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenant_api_keys: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          label: string | null
          last_used_at: string | null
          rate_window_count: number
          rate_window_start: string | null
          revoked_at: string | null
          revoked_by: string | null
          scope: string
          tenant_id: string
          token_hash: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          last_used_at?: string | null
          rate_window_count?: number
          rate_window_start?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          scope?: string
          tenant_id: string
          token_hash: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          last_used_at?: string | null
          rate_window_count?: number
          rate_window_start?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          scope?: string
          tenant_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_api_keys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_api_keys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_api_keys_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenant_credit_wallets: {
        Row: {
          auto_refill_amount: number
          auto_refill_enabled: boolean
          auto_refill_package_id: string | null
          auto_refill_threshold: number
          balance: number
          created_at: string
          id: string
          lifetime_purchased: number
          lifetime_used: number
          low_balance_threshold: number
          stripe_payment_method_id: string | null
          tenant_id: string
          test_balance: number
          test_lifetime_purchased: number
          test_lifetime_used: number
          updated_at: string
        }
        Insert: {
          auto_refill_amount?: number
          auto_refill_enabled?: boolean
          auto_refill_package_id?: string | null
          auto_refill_threshold?: number
          balance?: number
          created_at?: string
          id?: string
          lifetime_purchased?: number
          lifetime_used?: number
          low_balance_threshold?: number
          stripe_payment_method_id?: string | null
          tenant_id: string
          test_balance?: number
          test_lifetime_purchased?: number
          test_lifetime_used?: number
          updated_at?: string
        }
        Update: {
          auto_refill_amount?: number
          auto_refill_enabled?: boolean
          auto_refill_package_id?: string | null
          auto_refill_threshold?: number
          balance?: number
          created_at?: string
          id?: string
          lifetime_purchased?: number
          lifetime_used?: number
          low_balance_threshold?: number
          stripe_payment_method_id?: string | null
          tenant_id?: string
          test_balance?: number
          test_lifetime_purchased?: number
          test_lifetime_used?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_credit_wallets_auto_refill_package_id_fkey"
            columns: ["auto_refill_package_id"]
            isOneToOne: false
            referencedRelation: "credit_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_credit_wallets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_credit_wallets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_credit_wallets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenant_feedback: {
        Row: {
          app_user_id: string | null
          category: string
          created_at: string
          id: string
          message: string
          notified_at: string | null
          page_path: string | null
          resolved_at: string | null
          resolved_by: string | null
          screenshot_path: string | null
          source: string | null
          status: string
          submitter_email: string | null
          submitter_name: string | null
          submitter_role: string | null
          tenant_id: string
          updated_at: string
          user_agent: string | null
        }
        Insert: {
          app_user_id?: string | null
          category: string
          created_at?: string
          id?: string
          message: string
          notified_at?: string | null
          page_path?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          screenshot_path?: string | null
          source?: string | null
          status?: string
          submitter_email?: string | null
          submitter_name?: string | null
          submitter_role?: string | null
          tenant_id: string
          updated_at?: string
          user_agent?: string | null
        }
        Update: {
          app_user_id?: string | null
          category?: string
          created_at?: string
          id?: string
          message?: string
          notified_at?: string | null
          page_path?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          screenshot_path?: string | null
          source?: string | null
          status?: string
          submitter_email?: string | null
          submitter_name?: string | null
          submitter_role?: string | null
          tenant_id?: string
          updated_at?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_feedback_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_feedback_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "tenant_feedback_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_feedback_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "tenant_feedback_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_feedback_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_feedback_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenant_feedback_insights: {
        Row: {
          feedback_count: number
          generated_at: string
          generated_by: string | null
          id: string
          model: string | null
          summary: string
          top_themes: Json
        }
        Insert: {
          feedback_count?: number
          generated_at?: string
          generated_by?: string | null
          id?: string
          model?: string | null
          summary: string
          top_themes?: Json
        }
        Update: {
          feedback_count?: number
          generated_at?: string
          generated_by?: string | null
          id?: string
          model?: string | null
          summary?: string
          top_themes?: Json
        }
        Relationships: [
          {
            foreignKeyName: "tenant_feedback_insights_generated_by_fkey"
            columns: ["generated_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_feedback_insights_generated_by_fkey"
            columns: ["generated_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      tenant_feedback_recipients: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      tenant_feedback_settings: {
        Row: {
          force_login_triggered_at: string | null
          form_enabled: boolean
          id: string
          singleton: boolean
          updated_at: string
        }
        Insert: {
          force_login_triggered_at?: string | null
          form_enabled?: boolean
          id?: string
          singleton?: boolean
          updated_at?: string
        }
        Update: {
          force_login_triggered_at?: string | null
          form_enabled?: boolean
          id?: string
          singleton?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      tenant_first_run: {
        Row: {
          answers: Json
          completed_at: string
          completed_by: string | null
          created_at: string
          id: string
          question_set_version: number
          tenant_id: string
          updated_at: string
          was_skipped: boolean
        }
        Insert: {
          answers?: Json
          completed_at?: string
          completed_by?: string | null
          created_at?: string
          id?: string
          question_set_version?: number
          tenant_id: string
          updated_at?: string
          was_skipped?: boolean
        }
        Update: {
          answers?: Json
          completed_at?: string
          completed_by?: string | null
          created_at?: string
          id?: string
          question_set_version?: number
          tenant_id?: string
          updated_at?: string
          was_skipped?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tenant_first_run_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_first_run_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "tenant_first_run_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_first_run_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_first_run_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenant_health_incidents: {
        Row: {
          acknowledged_at: string | null
          assigned_to: string | null
          contacted_at: string | null
          created_at: string
          id: string
          last_notified_at: string | null
          latest_snapshot_id: string
          notes: string | null
          opened_at: string
          opened_snapshot_id: string
          reason: string
          recovery_streak: number
          resolved_at: string | null
          snoozed_until: string | null
          state: string
          tenant_id: string
          updated_at: string
        }
        Insert: {
          acknowledged_at?: string | null
          assigned_to?: string | null
          contacted_at?: string | null
          created_at?: string
          id?: string
          last_notified_at?: string | null
          latest_snapshot_id: string
          notes?: string | null
          opened_at?: string
          opened_snapshot_id: string
          reason: string
          recovery_streak?: number
          resolved_at?: string | null
          snoozed_until?: string | null
          state?: string
          tenant_id: string
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          assigned_to?: string | null
          contacted_at?: string | null
          created_at?: string
          id?: string
          last_notified_at?: string | null
          latest_snapshot_id?: string
          notes?: string | null
          opened_at?: string
          opened_snapshot_id?: string
          reason?: string
          recovery_streak?: number
          resolved_at?: string | null
          snoozed_until?: string | null
          state?: string
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_health_incidents_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_health_incidents_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "tenant_health_incidents_latest_snapshot_id_fkey"
            columns: ["latest_snapshot_id"]
            isOneToOne: false
            referencedRelation: "tenant_health_snapshots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_health_incidents_latest_snapshot_id_fkey"
            columns: ["latest_snapshot_id"]
            isOneToOne: false
            referencedRelation: "v_latest_tenant_health"
            referencedColumns: ["snapshot_id"]
          },
          {
            foreignKeyName: "tenant_health_incidents_opened_snapshot_id_fkey"
            columns: ["opened_snapshot_id"]
            isOneToOne: false
            referencedRelation: "tenant_health_snapshots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_health_incidents_opened_snapshot_id_fkey"
            columns: ["opened_snapshot_id"]
            isOneToOne: false
            referencedRelation: "v_latest_tenant_health"
            referencedColumns: ["snapshot_id"]
          },
          {
            foreignKeyName: "tenant_health_incidents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_health_incidents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_health_incidents_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenant_health_snapshots: {
        Row: {
          activity_change_percent: number | null
          baseline_count: number
          baseline_period_end: string
          baseline_period_start: string
          confidence: string
          created_at: string
          current_count: number
          current_period_end: string
          current_period_start: string
          data_quality_details: Json
          evaluated_at: string
          health_score: number | null
          id: string
          incident_id: string | null
          last_activity_at: string | null
          last_login_at: string | null
          run_id: string
          settings_version: number
          status: string
          subscription_cancel_at: string | null
          subscription_status: string | null
          tenant_id: string
        }
        Insert: {
          activity_change_percent?: number | null
          baseline_count?: number
          baseline_period_end: string
          baseline_period_start: string
          confidence: string
          created_at?: string
          current_count?: number
          current_period_end: string
          current_period_start: string
          data_quality_details?: Json
          evaluated_at: string
          health_score?: number | null
          id?: string
          incident_id?: string | null
          last_activity_at?: string | null
          last_login_at?: string | null
          run_id: string
          settings_version: number
          status: string
          subscription_cancel_at?: string | null
          subscription_status?: string | null
          tenant_id: string
        }
        Update: {
          activity_change_percent?: number | null
          baseline_count?: number
          baseline_period_end?: string
          baseline_period_start?: string
          confidence?: string
          created_at?: string
          current_count?: number
          current_period_end?: string
          current_period_start?: string
          data_quality_details?: Json
          evaluated_at?: string
          health_score?: number | null
          id?: string
          incident_id?: string | null
          last_activity_at?: string | null
          last_login_at?: string | null
          run_id?: string
          settings_version?: number
          status?: string
          subscription_cancel_at?: string | null
          subscription_status?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_health_snapshots_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "tenant_health_incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_health_snapshots_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "health_score_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_health_snapshots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_health_snapshots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_health_snapshots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenant_holidays: {
        Row: {
          created_at: string | null
          end_date: string
          excluded_vehicle_ids: string[] | null
          id: string
          name: string
          recurs_annually: boolean | null
          start_date: string
          surcharge_percent: number
          tenant_id: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          end_date: string
          excluded_vehicle_ids?: string[] | null
          id?: string
          name: string
          recurs_annually?: boolean | null
          start_date: string
          surcharge_percent?: number
          tenant_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          end_date?: string
          excluded_vehicle_ids?: string[] | null
          id?: string
          name?: string
          recurs_annually?: boolean | null
          start_date?: string
          surcharge_percent?: number
          tenant_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_holidays_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_holidays_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_holidays_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenant_notes: {
        Row: {
          body: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          id: string
          is_done: boolean
          remind_at: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          body: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_done?: boolean
          remind_at?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          body?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_done?: boolean
          remind_at?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "tenant_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_notes_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenant_onboarding_checklist: {
        Row: {
          bonzah_override: boolean
          branding_override: boolean
          brandon_sent_at: string | null
          created_at: string
          excluded: boolean
          id: string
          notes: string | null
          subscription_override: boolean
          tenant_id: string
          updated_at: string
        }
        Insert: {
          bonzah_override?: boolean
          branding_override?: boolean
          brandon_sent_at?: string | null
          created_at?: string
          excluded?: boolean
          id?: string
          notes?: string | null
          subscription_override?: boolean
          tenant_id: string
          updated_at?: string
        }
        Update: {
          bonzah_override?: boolean
          branding_override?: boolean
          brandon_sent_at?: string | null
          created_at?: string
          excluded?: boolean
          id?: string
          notes?: string | null
          subscription_override?: boolean
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_onboarding_checklist_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_onboarding_checklist_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_onboarding_checklist_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: true
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenant_subscription_invoices: {
        Row: {
          amount_due: number
          amount_paid: number
          amount_refunded: number
          attempt_count: number | null
          base_amount: number | null
          billing_reason: string | null
          created_at: string
          currency: string
          dispute_status: string | null
          disputed_at: string | null
          due_date: string | null
          id: string
          invoice_date: string | null
          invoice_number: string | null
          next_payment_attempt: string | null
          paid_at: string | null
          period_end: string | null
          period_start: string | null
          refunded_at: string | null
          status: string
          stripe_charge_id: string | null
          stripe_hosted_invoice_url: string | null
          stripe_invoice_id: string
          stripe_invoice_pdf: string | null
          stripe_payment_intent_id: string | null
          stripe_receipt_url: string | null
          subscription_id: string | null
          tenant_id: string
          updated_at: string
          usage_amount: number | null
          usage_quantity: number | null
        }
        Insert: {
          amount_due?: number
          amount_paid?: number
          amount_refunded?: number
          attempt_count?: number | null
          base_amount?: number | null
          billing_reason?: string | null
          created_at?: string
          currency?: string
          dispute_status?: string | null
          disputed_at?: string | null
          due_date?: string | null
          id?: string
          invoice_date?: string | null
          invoice_number?: string | null
          next_payment_attempt?: string | null
          paid_at?: string | null
          period_end?: string | null
          period_start?: string | null
          refunded_at?: string | null
          status?: string
          stripe_charge_id?: string | null
          stripe_hosted_invoice_url?: string | null
          stripe_invoice_id: string
          stripe_invoice_pdf?: string | null
          stripe_payment_intent_id?: string | null
          stripe_receipt_url?: string | null
          subscription_id?: string | null
          tenant_id: string
          updated_at?: string
          usage_amount?: number | null
          usage_quantity?: number | null
        }
        Update: {
          amount_due?: number
          amount_paid?: number
          amount_refunded?: number
          attempt_count?: number | null
          base_amount?: number | null
          billing_reason?: string | null
          created_at?: string
          currency?: string
          dispute_status?: string | null
          disputed_at?: string | null
          due_date?: string | null
          id?: string
          invoice_date?: string | null
          invoice_number?: string | null
          next_payment_attempt?: string | null
          paid_at?: string | null
          period_end?: string | null
          period_start?: string | null
          refunded_at?: string | null
          status?: string
          stripe_charge_id?: string | null
          stripe_hosted_invoice_url?: string | null
          stripe_invoice_id?: string
          stripe_invoice_pdf?: string | null
          stripe_payment_intent_id?: string | null
          stripe_receipt_url?: string | null
          subscription_id?: string | null
          tenant_id?: string
          updated_at?: string
          usage_amount?: number | null
          usage_quantity?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_subscription_invoices_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "tenant_subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_subscription_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_subscription_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_subscription_invoices_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenant_subscriptions: {
        Row: {
          amount: number
          cancel_at: string | null
          canceled_at: string | null
          card_brand: string | null
          card_exp_month: number | null
          card_exp_year: number | null
          card_last4: string | null
          created_at: string
          currency: string
          current_period_end: string | null
          current_period_start: string | null
          ended_at: string | null
          id: string
          interval: string
          last_stripe_event_at: string | null
          last_sync_source: string | null
          last_synced_at: string | null
          plan_id: string | null
          plan_name: string
          status: string
          stripe_account: string
          stripe_customer_id: string
          stripe_subscription_id: string
          tenant_id: string
          trial_end: string | null
          updated_at: string
        }
        Insert: {
          amount?: number
          cancel_at?: string | null
          canceled_at?: string | null
          card_brand?: string | null
          card_exp_month?: number | null
          card_exp_year?: number | null
          card_last4?: string | null
          created_at?: string
          currency?: string
          current_period_end?: string | null
          current_period_start?: string | null
          ended_at?: string | null
          id?: string
          interval?: string
          last_stripe_event_at?: string | null
          last_sync_source?: string | null
          last_synced_at?: string | null
          plan_id?: string | null
          plan_name?: string
          status?: string
          stripe_account?: string
          stripe_customer_id: string
          stripe_subscription_id: string
          tenant_id: string
          trial_end?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          cancel_at?: string | null
          canceled_at?: string | null
          card_brand?: string | null
          card_exp_month?: number | null
          card_exp_year?: number | null
          card_last4?: string | null
          created_at?: string
          currency?: string
          current_period_end?: string | null
          current_period_start?: string | null
          ended_at?: string | null
          id?: string
          interval?: string
          last_stripe_event_at?: string | null
          last_sync_source?: string | null
          last_synced_at?: string | null
          plan_id?: string | null
          plan_name?: string
          status?: string
          stripe_account?: string
          stripe_customer_id?: string
          stripe_subscription_id?: string
          tenant_id?: string
          trial_end?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_subscriptions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      tenants: {
        Row: {
          accent_color: string | null
          accepted_verification_document: string
          address: string | null
          admin_email: string | null
          admin_name: string | null
          ai_monthly_quota: number
          allow_rental_without_id_verification: boolean
          app_name: string | null
          area_around_enabled: boolean | null
          area_center_lat: number | null
          area_center_lon: number | null
          area_delivery_fee: number | null
          auth_logo_url: string | null
          auto_extend_default_charge_mode: string
          auto_extend_default_lead_hours: number
          auto_extend_enabled: boolean
          auto_extend_grace_hours: number
          auto_extend_max_retries: number
          automations_enabled: boolean
          blog_enabled: boolean | null
          boldsign_live_brand_id: string | null
          boldsign_mode: string
          boldsign_test_brand_id: string | null
          bonzah_brochure_url: string | null
          bonzah_mode: string
          bonzah_partner_id: string | null
          bonzah_partner_id_set_at: string | null
          bonzah_partner_id_set_by: string | null
          bonzah_password: string | null
          bonzah_sandbox_override: boolean
          bonzah_username: string | null
          booking_lead_time_hours: number | null
          booking_lead_time_unit: string | null
          booking_v2_enabled: boolean
          buffer_time_minutes: number
          business_hours: string | null
          call_forwarding_enabled: boolean | null
          call_recording_enabled: boolean | null
          collection_enabled: boolean | null
          communication_tone: string
          company_name: string
          contact_email: string | null
          contact_phone: string | null
          country: string | null
          created_at: string | null
          cross_tenant_blacklist_enabled: boolean
          currency_code: string | null
          custom_booking_domain: string | null
          custom_portal_domain: string | null
          custom_site_accent_color: string | null
          custom_site_eligible: boolean
          custom_site_theme: Json | null
          customer_theme_mode: string
          dark_accent_color: string | null
          dark_background_color: string | null
          dark_header_footer_color: string | null
          dark_logo_url: string | null
          dark_primary_color: string | null
          dark_secondary_color: string | null
          date_format: string | null
          delivery_distance_tiers: Json
          delivery_enabled: boolean | null
          delivery_max_distance_km: number | null
          delivery_tiers_enabled: boolean
          deposit_charge_enabled: boolean
          deposit_mode: string | null
          distance_unit: string | null
          email_notifications_enabled: boolean
          enquiries_enabled: boolean
          facebook_url: string | null
          favicon_url: string | null
          fixed_address_enabled: boolean | null
          fixed_pickup_address: string | null
          fixed_return_address: string | null
          fleet_health_enabled: boolean
          forwarding_caller_id_mode: string
          forwarding_number: string | null
          friday_close: string | null
          friday_enabled: boolean | null
          friday_open: string | null
          ga_measurement_id: string | null
          gig_driver_enabled: boolean
          global_deposit_amount: number | null
          google_maps_url: string | null
          hero_background_url: string | null
          hide_checkout_price_breakdown: boolean
          hide_vehicle_registration: boolean
          id: string
          inshur_2fa_token: string | null
          inshur_billing_mode: string | null
          inshur_customer_number: string | null
          inshur_endpoint_overrides: Json | null
          inshur_mode: string | null
          inshur_password: string | null
          inshur_policy_number: string | null
          inshur_states_allowed: Json | null
          inshur_states_synced_at: string | null
          inshur_username: string | null
          instagram_url: string | null
          installment_config: Json | null
          installments_enabled: boolean | null
          integration_bonzah: boolean | null
          integration_canopy: boolean | null
          integration_inshur: boolean | null
          integration_tesla_fleet: boolean | null
          integration_twilio_sms: boolean | null
          integration_twilio_whatsapp: boolean | null
          integration_veriff: boolean | null
          integration_whatsapp: boolean | null
          integration_xero: boolean
          integration_zoho_books: boolean
          lead_auto_lost_threshold_hours: number
          lead_management_enabled: boolean
          lead_stale_threshold_hours: number
          light_accent_color: string | null
          light_background_color: string | null
          light_header_footer_color: string | null
          light_primary_color: string | null
          light_secondary_color: string | null
          linkedin_url: string | null
          lockbox_code_length: number | null
          lockbox_default_instructions: string | null
          lockbox_enabled: boolean | null
          lockbox_notification_methods: Json | null
          lockbox_send_offset_minutes: number | null
          logo_url: string | null
          maintenance_banner_enabled: boolean
          maintenance_banner_message: string
          master_password_hash: string | null
          max_rental_days: number | null
          meta_description: string | null
          meta_title: string | null
          meta_whatsapp_access_token: string | null
          meta_whatsapp_phone_number: string | null
          meta_whatsapp_phone_number_id: string | null
          meta_whatsapp_waba_id: string | null
          migration_blocker: string
          migration_blocker_dismiss_count: number
          migration_blocker_dismissed_at: string | null
          migration_reward_granted_at: string | null
          min_rental_days: number | null
          min_rental_hours: number
          minimum_rental_age: number | null
          monday_close: string | null
          monday_enabled: boolean | null
          monday_open: string | null
          monthly_tier_days: number
          multiple_locations_enabled: boolean | null
          notification_recipient_email: string | null
          og_image_url: string | null
          own_stripe_account_id: string | null
          own_stripe_connected_at: string | null
          own_stripe_test_account_id: string | null
          own_stripe_test_connected_at: string | null
          pay_as_you_go_enabled: boolean
          payg_accrual_window_seconds: number
          payg_auto_reminders_enabled: boolean
          payg_grace_period_days: number
          payg_max_duration_days: number
          payg_max_reminders: number
          payg_preauth_days: number
          payg_reminder_interval_days: number
          payg_upfront_required: boolean
          payment_mode: string | null
          payment_model: string
          payment_provider: string
          payment_provider_locked_at: string | null
          phone: string | null
          pickup_area_enabled: boolean | null
          pickup_area_radius_km: number | null
          pickup_fixed_enabled: boolean | null
          pickup_location_mode: string | null
          pickup_multiple_locations_enabled: boolean | null
          platform_tos_accepted_at: string | null
          platform_tos_accepted_by: string | null
          platform_tos_accepted_by_email: string | null
          platform_tos_accepted_ip: string | null
          platform_tos_version: string | null
          policies_accepted_at: string | null
          primary_color: string | null
          privacy_policy_version: string | null
          push_notifications_enabled: boolean
          require_identity_verification: boolean | null
          require_insurance_upload: boolean | null
          return_area_enabled: boolean | null
          return_area_radius_km: number | null
          return_fixed_enabled: boolean | null
          return_location_mode: string | null
          return_multiple_locations_enabled: boolean | null
          return_reminder_enabled: boolean
          return_reminder_hours: number
          revenue_optimiser_enabled: boolean
          saturday_close: string | null
          saturday_enabled: boolean | null
          saturday_open: string | null
          secondary_color: string | null
          security_deposit_enabled: boolean | null
          service_fee_amount: number | null
          service_fee_enabled: boolean | null
          service_fee_type: string | null
          service_fee_value: number | null
          setup_completed_at: string | null
          show_effective_daily_rate: boolean
          slug: string
          square_mode: string
          stack_surcharges: boolean
          status: string
          stripe_account_disabled_reason: string | null
          stripe_account_id: string | null
          stripe_account_status: string | null
          stripe_charges_enabled: boolean | null
          stripe_mode: string
          stripe_onboarding_complete: boolean | null
          stripe_payouts_enabled: boolean | null
          stripe_requirements_due: Json | null
          stripe_status_synced_at: string | null
          stripe_subscription_customer_id: string | null
          subscription_account: string
          subscription_billing_anchor: string | null
          subscription_gate_disabled: boolean
          subscription_plan: string | null
          subscription_stripe_mode: string
          sunday_close: string | null
          sunday_enabled: boolean | null
          sunday_open: string | null
          tax_enabled: boolean | null
          tax_percentage: number | null
          tenant_type: string | null
          terms_version: string | null
          tesla_fleet_api_token_secret_id: string | null
          tesla_fleet_refresh_token_secret_id: string | null
          tesla_fleet_token_expires_at: string | null
          thursday_close: string | null
          thursday_enabled: boolean | null
          thursday_open: string | null
          timezone: string | null
          trial_ends_at: string | null
          tuesday_close: string | null
          tuesday_enabled: boolean | null
          tuesday_open: string | null
          turo_bridge_enabled: boolean
          twilio_account_sid: string | null
          twilio_api_key_secret: string | null
          twilio_api_key_sid: string | null
          twilio_auth_token: string | null
          twilio_connection_verified_at: string | null
          twilio_messaging_service_sid: string | null
          twilio_phone_number: string | null
          twilio_phone_number_sid: string | null
          twilio_twiml_app_sid: string | null
          twilio_voice_enabled: boolean | null
          twilio_voice_webhook_configured: boolean | null
          twilio_whatsapp_lockbox_template_sid: string | null
          twilio_whatsapp_number: string | null
          twitter_url: string | null
          uae_customer_id: string | null
          updated_at: string | null
          vehicle_owners_enabled: boolean
          verification_document_type: string
          voicemail_enabled: boolean | null
          voicemail_greeting_url: string | null
          wednesday_close: string | null
          wednesday_enabled: boolean | null
          wednesday_open: string | null
          weekend_days: Json | null
          weekend_surcharge_percent: number | null
          working_hours_always_open: boolean | null
          working_hours_close: string | null
          working_hours_enabled: boolean | null
          working_hours_open: string | null
        }
        Insert: {
          accent_color?: string | null
          accepted_verification_document?: string
          address?: string | null
          admin_email?: string | null
          admin_name?: string | null
          ai_monthly_quota?: number
          allow_rental_without_id_verification?: boolean
          app_name?: string | null
          area_around_enabled?: boolean | null
          area_center_lat?: number | null
          area_center_lon?: number | null
          area_delivery_fee?: number | null
          auth_logo_url?: string | null
          auto_extend_default_charge_mode?: string
          auto_extend_default_lead_hours?: number
          auto_extend_enabled?: boolean
          auto_extend_grace_hours?: number
          auto_extend_max_retries?: number
          automations_enabled?: boolean
          blog_enabled?: boolean | null
          boldsign_live_brand_id?: string | null
          boldsign_mode?: string
          boldsign_test_brand_id?: string | null
          bonzah_brochure_url?: string | null
          bonzah_mode?: string
          bonzah_partner_id?: string | null
          bonzah_partner_id_set_at?: string | null
          bonzah_partner_id_set_by?: string | null
          bonzah_password?: string | null
          bonzah_sandbox_override?: boolean
          bonzah_username?: string | null
          booking_lead_time_hours?: number | null
          booking_lead_time_unit?: string | null
          booking_v2_enabled?: boolean
          buffer_time_minutes?: number
          business_hours?: string | null
          call_forwarding_enabled?: boolean | null
          call_recording_enabled?: boolean | null
          collection_enabled?: boolean | null
          communication_tone?: string
          company_name: string
          contact_email?: string | null
          contact_phone?: string | null
          country?: string | null
          created_at?: string | null
          cross_tenant_blacklist_enabled?: boolean
          currency_code?: string | null
          custom_booking_domain?: string | null
          custom_portal_domain?: string | null
          custom_site_accent_color?: string | null
          custom_site_eligible?: boolean
          custom_site_theme?: Json | null
          customer_theme_mode?: string
          dark_accent_color?: string | null
          dark_background_color?: string | null
          dark_header_footer_color?: string | null
          dark_logo_url?: string | null
          dark_primary_color?: string | null
          dark_secondary_color?: string | null
          date_format?: string | null
          delivery_distance_tiers?: Json
          delivery_enabled?: boolean | null
          delivery_max_distance_km?: number | null
          delivery_tiers_enabled?: boolean
          deposit_charge_enabled?: boolean
          deposit_mode?: string | null
          distance_unit?: string | null
          email_notifications_enabled?: boolean
          enquiries_enabled?: boolean
          facebook_url?: string | null
          favicon_url?: string | null
          fixed_address_enabled?: boolean | null
          fixed_pickup_address?: string | null
          fixed_return_address?: string | null
          fleet_health_enabled?: boolean
          forwarding_caller_id_mode?: string
          forwarding_number?: string | null
          friday_close?: string | null
          friday_enabled?: boolean | null
          friday_open?: string | null
          ga_measurement_id?: string | null
          gig_driver_enabled?: boolean
          global_deposit_amount?: number | null
          google_maps_url?: string | null
          hero_background_url?: string | null
          hide_checkout_price_breakdown?: boolean
          hide_vehicle_registration?: boolean
          id?: string
          inshur_2fa_token?: string | null
          inshur_billing_mode?: string | null
          inshur_customer_number?: string | null
          inshur_endpoint_overrides?: Json | null
          inshur_mode?: string | null
          inshur_password?: string | null
          inshur_policy_number?: string | null
          inshur_states_allowed?: Json | null
          inshur_states_synced_at?: string | null
          inshur_username?: string | null
          instagram_url?: string | null
          installment_config?: Json | null
          installments_enabled?: boolean | null
          integration_bonzah?: boolean | null
          integration_canopy?: boolean | null
          integration_inshur?: boolean | null
          integration_tesla_fleet?: boolean | null
          integration_twilio_sms?: boolean | null
          integration_twilio_whatsapp?: boolean | null
          integration_veriff?: boolean | null
          integration_whatsapp?: boolean | null
          integration_xero?: boolean
          integration_zoho_books?: boolean
          lead_auto_lost_threshold_hours?: number
          lead_management_enabled?: boolean
          lead_stale_threshold_hours?: number
          light_accent_color?: string | null
          light_background_color?: string | null
          light_header_footer_color?: string | null
          light_primary_color?: string | null
          light_secondary_color?: string | null
          linkedin_url?: string | null
          lockbox_code_length?: number | null
          lockbox_default_instructions?: string | null
          lockbox_enabled?: boolean | null
          lockbox_notification_methods?: Json | null
          lockbox_send_offset_minutes?: number | null
          logo_url?: string | null
          maintenance_banner_enabled?: boolean
          maintenance_banner_message?: string
          master_password_hash?: string | null
          max_rental_days?: number | null
          meta_description?: string | null
          meta_title?: string | null
          meta_whatsapp_access_token?: string | null
          meta_whatsapp_phone_number?: string | null
          meta_whatsapp_phone_number_id?: string | null
          meta_whatsapp_waba_id?: string | null
          migration_blocker?: string
          migration_blocker_dismiss_count?: number
          migration_blocker_dismissed_at?: string | null
          migration_reward_granted_at?: string | null
          min_rental_days?: number | null
          min_rental_hours?: number
          minimum_rental_age?: number | null
          monday_close?: string | null
          monday_enabled?: boolean | null
          monday_open?: string | null
          monthly_tier_days?: number
          multiple_locations_enabled?: boolean | null
          notification_recipient_email?: string | null
          og_image_url?: string | null
          own_stripe_account_id?: string | null
          own_stripe_connected_at?: string | null
          own_stripe_test_account_id?: string | null
          own_stripe_test_connected_at?: string | null
          pay_as_you_go_enabled?: boolean
          payg_accrual_window_seconds?: number
          payg_auto_reminders_enabled?: boolean
          payg_grace_period_days?: number
          payg_max_duration_days?: number
          payg_max_reminders?: number
          payg_preauth_days?: number
          payg_reminder_interval_days?: number
          payg_upfront_required?: boolean
          payment_mode?: string | null
          payment_model?: string
          payment_provider?: string
          payment_provider_locked_at?: string | null
          phone?: string | null
          pickup_area_enabled?: boolean | null
          pickup_area_radius_km?: number | null
          pickup_fixed_enabled?: boolean | null
          pickup_location_mode?: string | null
          pickup_multiple_locations_enabled?: boolean | null
          platform_tos_accepted_at?: string | null
          platform_tos_accepted_by?: string | null
          platform_tos_accepted_by_email?: string | null
          platform_tos_accepted_ip?: string | null
          platform_tos_version?: string | null
          policies_accepted_at?: string | null
          primary_color?: string | null
          privacy_policy_version?: string | null
          push_notifications_enabled?: boolean
          require_identity_verification?: boolean | null
          require_insurance_upload?: boolean | null
          return_area_enabled?: boolean | null
          return_area_radius_km?: number | null
          return_fixed_enabled?: boolean | null
          return_location_mode?: string | null
          return_multiple_locations_enabled?: boolean | null
          return_reminder_enabled?: boolean
          return_reminder_hours?: number
          revenue_optimiser_enabled?: boolean
          saturday_close?: string | null
          saturday_enabled?: boolean | null
          saturday_open?: string | null
          secondary_color?: string | null
          security_deposit_enabled?: boolean | null
          service_fee_amount?: number | null
          service_fee_enabled?: boolean | null
          service_fee_type?: string | null
          service_fee_value?: number | null
          setup_completed_at?: string | null
          show_effective_daily_rate?: boolean
          slug: string
          square_mode?: string
          stack_surcharges?: boolean
          status?: string
          stripe_account_disabled_reason?: string | null
          stripe_account_id?: string | null
          stripe_account_status?: string | null
          stripe_charges_enabled?: boolean | null
          stripe_mode?: string
          stripe_onboarding_complete?: boolean | null
          stripe_payouts_enabled?: boolean | null
          stripe_requirements_due?: Json | null
          stripe_status_synced_at?: string | null
          stripe_subscription_customer_id?: string | null
          subscription_account?: string
          subscription_billing_anchor?: string | null
          subscription_gate_disabled?: boolean
          subscription_plan?: string | null
          subscription_stripe_mode?: string
          sunday_close?: string | null
          sunday_enabled?: boolean | null
          sunday_open?: string | null
          tax_enabled?: boolean | null
          tax_percentage?: number | null
          tenant_type?: string | null
          terms_version?: string | null
          tesla_fleet_api_token_secret_id?: string | null
          tesla_fleet_refresh_token_secret_id?: string | null
          tesla_fleet_token_expires_at?: string | null
          thursday_close?: string | null
          thursday_enabled?: boolean | null
          thursday_open?: string | null
          timezone?: string | null
          trial_ends_at?: string | null
          tuesday_close?: string | null
          tuesday_enabled?: boolean | null
          tuesday_open?: string | null
          turo_bridge_enabled?: boolean
          twilio_account_sid?: string | null
          twilio_api_key_secret?: string | null
          twilio_api_key_sid?: string | null
          twilio_auth_token?: string | null
          twilio_connection_verified_at?: string | null
          twilio_messaging_service_sid?: string | null
          twilio_phone_number?: string | null
          twilio_phone_number_sid?: string | null
          twilio_twiml_app_sid?: string | null
          twilio_voice_enabled?: boolean | null
          twilio_voice_webhook_configured?: boolean | null
          twilio_whatsapp_lockbox_template_sid?: string | null
          twilio_whatsapp_number?: string | null
          twitter_url?: string | null
          uae_customer_id?: string | null
          updated_at?: string | null
          vehicle_owners_enabled?: boolean
          verification_document_type?: string
          voicemail_enabled?: boolean | null
          voicemail_greeting_url?: string | null
          wednesday_close?: string | null
          wednesday_enabled?: boolean | null
          wednesday_open?: string | null
          weekend_days?: Json | null
          weekend_surcharge_percent?: number | null
          working_hours_always_open?: boolean | null
          working_hours_close?: string | null
          working_hours_enabled?: boolean | null
          working_hours_open?: string | null
        }
        Update: {
          accent_color?: string | null
          accepted_verification_document?: string
          address?: string | null
          admin_email?: string | null
          admin_name?: string | null
          ai_monthly_quota?: number
          allow_rental_without_id_verification?: boolean
          app_name?: string | null
          area_around_enabled?: boolean | null
          area_center_lat?: number | null
          area_center_lon?: number | null
          area_delivery_fee?: number | null
          auth_logo_url?: string | null
          auto_extend_default_charge_mode?: string
          auto_extend_default_lead_hours?: number
          auto_extend_enabled?: boolean
          auto_extend_grace_hours?: number
          auto_extend_max_retries?: number
          automations_enabled?: boolean
          blog_enabled?: boolean | null
          boldsign_live_brand_id?: string | null
          boldsign_mode?: string
          boldsign_test_brand_id?: string | null
          bonzah_brochure_url?: string | null
          bonzah_mode?: string
          bonzah_partner_id?: string | null
          bonzah_partner_id_set_at?: string | null
          bonzah_partner_id_set_by?: string | null
          bonzah_password?: string | null
          bonzah_sandbox_override?: boolean
          bonzah_username?: string | null
          booking_lead_time_hours?: number | null
          booking_lead_time_unit?: string | null
          booking_v2_enabled?: boolean
          buffer_time_minutes?: number
          business_hours?: string | null
          call_forwarding_enabled?: boolean | null
          call_recording_enabled?: boolean | null
          collection_enabled?: boolean | null
          communication_tone?: string
          company_name?: string
          contact_email?: string | null
          contact_phone?: string | null
          country?: string | null
          created_at?: string | null
          cross_tenant_blacklist_enabled?: boolean
          currency_code?: string | null
          custom_booking_domain?: string | null
          custom_portal_domain?: string | null
          custom_site_accent_color?: string | null
          custom_site_eligible?: boolean
          custom_site_theme?: Json | null
          customer_theme_mode?: string
          dark_accent_color?: string | null
          dark_background_color?: string | null
          dark_header_footer_color?: string | null
          dark_logo_url?: string | null
          dark_primary_color?: string | null
          dark_secondary_color?: string | null
          date_format?: string | null
          delivery_distance_tiers?: Json
          delivery_enabled?: boolean | null
          delivery_max_distance_km?: number | null
          delivery_tiers_enabled?: boolean
          deposit_charge_enabled?: boolean
          deposit_mode?: string | null
          distance_unit?: string | null
          email_notifications_enabled?: boolean
          enquiries_enabled?: boolean
          facebook_url?: string | null
          favicon_url?: string | null
          fixed_address_enabled?: boolean | null
          fixed_pickup_address?: string | null
          fixed_return_address?: string | null
          fleet_health_enabled?: boolean
          forwarding_caller_id_mode?: string
          forwarding_number?: string | null
          friday_close?: string | null
          friday_enabled?: boolean | null
          friday_open?: string | null
          ga_measurement_id?: string | null
          gig_driver_enabled?: boolean
          global_deposit_amount?: number | null
          google_maps_url?: string | null
          hero_background_url?: string | null
          hide_checkout_price_breakdown?: boolean
          hide_vehicle_registration?: boolean
          id?: string
          inshur_2fa_token?: string | null
          inshur_billing_mode?: string | null
          inshur_customer_number?: string | null
          inshur_endpoint_overrides?: Json | null
          inshur_mode?: string | null
          inshur_password?: string | null
          inshur_policy_number?: string | null
          inshur_states_allowed?: Json | null
          inshur_states_synced_at?: string | null
          inshur_username?: string | null
          instagram_url?: string | null
          installment_config?: Json | null
          installments_enabled?: boolean | null
          integration_bonzah?: boolean | null
          integration_canopy?: boolean | null
          integration_inshur?: boolean | null
          integration_tesla_fleet?: boolean | null
          integration_twilio_sms?: boolean | null
          integration_twilio_whatsapp?: boolean | null
          integration_veriff?: boolean | null
          integration_whatsapp?: boolean | null
          integration_xero?: boolean
          integration_zoho_books?: boolean
          lead_auto_lost_threshold_hours?: number
          lead_management_enabled?: boolean
          lead_stale_threshold_hours?: number
          light_accent_color?: string | null
          light_background_color?: string | null
          light_header_footer_color?: string | null
          light_primary_color?: string | null
          light_secondary_color?: string | null
          linkedin_url?: string | null
          lockbox_code_length?: number | null
          lockbox_default_instructions?: string | null
          lockbox_enabled?: boolean | null
          lockbox_notification_methods?: Json | null
          lockbox_send_offset_minutes?: number | null
          logo_url?: string | null
          maintenance_banner_enabled?: boolean
          maintenance_banner_message?: string
          master_password_hash?: string | null
          max_rental_days?: number | null
          meta_description?: string | null
          meta_title?: string | null
          meta_whatsapp_access_token?: string | null
          meta_whatsapp_phone_number?: string | null
          meta_whatsapp_phone_number_id?: string | null
          meta_whatsapp_waba_id?: string | null
          migration_blocker?: string
          migration_blocker_dismiss_count?: number
          migration_blocker_dismissed_at?: string | null
          migration_reward_granted_at?: string | null
          min_rental_days?: number | null
          min_rental_hours?: number
          minimum_rental_age?: number | null
          monday_close?: string | null
          monday_enabled?: boolean | null
          monday_open?: string | null
          monthly_tier_days?: number
          multiple_locations_enabled?: boolean | null
          notification_recipient_email?: string | null
          og_image_url?: string | null
          own_stripe_account_id?: string | null
          own_stripe_connected_at?: string | null
          own_stripe_test_account_id?: string | null
          own_stripe_test_connected_at?: string | null
          pay_as_you_go_enabled?: boolean
          payg_accrual_window_seconds?: number
          payg_auto_reminders_enabled?: boolean
          payg_grace_period_days?: number
          payg_max_duration_days?: number
          payg_max_reminders?: number
          payg_preauth_days?: number
          payg_reminder_interval_days?: number
          payg_upfront_required?: boolean
          payment_mode?: string | null
          payment_model?: string
          payment_provider?: string
          payment_provider_locked_at?: string | null
          phone?: string | null
          pickup_area_enabled?: boolean | null
          pickup_area_radius_km?: number | null
          pickup_fixed_enabled?: boolean | null
          pickup_location_mode?: string | null
          pickup_multiple_locations_enabled?: boolean | null
          platform_tos_accepted_at?: string | null
          platform_tos_accepted_by?: string | null
          platform_tos_accepted_by_email?: string | null
          platform_tos_accepted_ip?: string | null
          platform_tos_version?: string | null
          policies_accepted_at?: string | null
          primary_color?: string | null
          privacy_policy_version?: string | null
          push_notifications_enabled?: boolean
          require_identity_verification?: boolean | null
          require_insurance_upload?: boolean | null
          return_area_enabled?: boolean | null
          return_area_radius_km?: number | null
          return_fixed_enabled?: boolean | null
          return_location_mode?: string | null
          return_multiple_locations_enabled?: boolean | null
          return_reminder_enabled?: boolean
          return_reminder_hours?: number
          revenue_optimiser_enabled?: boolean
          saturday_close?: string | null
          saturday_enabled?: boolean | null
          saturday_open?: string | null
          secondary_color?: string | null
          security_deposit_enabled?: boolean | null
          service_fee_amount?: number | null
          service_fee_enabled?: boolean | null
          service_fee_type?: string | null
          service_fee_value?: number | null
          setup_completed_at?: string | null
          show_effective_daily_rate?: boolean
          slug?: string
          square_mode?: string
          stack_surcharges?: boolean
          status?: string
          stripe_account_disabled_reason?: string | null
          stripe_account_id?: string | null
          stripe_account_status?: string | null
          stripe_charges_enabled?: boolean | null
          stripe_mode?: string
          stripe_onboarding_complete?: boolean | null
          stripe_payouts_enabled?: boolean | null
          stripe_requirements_due?: Json | null
          stripe_status_synced_at?: string | null
          stripe_subscription_customer_id?: string | null
          subscription_account?: string
          subscription_billing_anchor?: string | null
          subscription_gate_disabled?: boolean
          subscription_plan?: string | null
          subscription_stripe_mode?: string
          sunday_close?: string | null
          sunday_enabled?: boolean | null
          sunday_open?: string | null
          tax_enabled?: boolean | null
          tax_percentage?: number | null
          tenant_type?: string | null
          terms_version?: string | null
          tesla_fleet_api_token_secret_id?: string | null
          tesla_fleet_refresh_token_secret_id?: string | null
          tesla_fleet_token_expires_at?: string | null
          thursday_close?: string | null
          thursday_enabled?: boolean | null
          thursday_open?: string | null
          timezone?: string | null
          trial_ends_at?: string | null
          tuesday_close?: string | null
          tuesday_enabled?: boolean | null
          tuesday_open?: string | null
          turo_bridge_enabled?: boolean
          twilio_account_sid?: string | null
          twilio_api_key_secret?: string | null
          twilio_api_key_sid?: string | null
          twilio_auth_token?: string | null
          twilio_connection_verified_at?: string | null
          twilio_messaging_service_sid?: string | null
          twilio_phone_number?: string | null
          twilio_phone_number_sid?: string | null
          twilio_twiml_app_sid?: string | null
          twilio_voice_enabled?: boolean | null
          twilio_voice_webhook_configured?: boolean | null
          twilio_whatsapp_lockbox_template_sid?: string | null
          twilio_whatsapp_number?: string | null
          twitter_url?: string | null
          uae_customer_id?: string | null
          updated_at?: string | null
          vehicle_owners_enabled?: boolean
          verification_document_type?: string
          voicemail_enabled?: boolean | null
          voicemail_greeting_url?: string | null
          wednesday_close?: string | null
          wednesday_enabled?: boolean | null
          wednesday_open?: string | null
          weekend_days?: Json | null
          weekend_surcharge_percent?: number | null
          working_hours_always_open?: boolean | null
          working_hours_close?: string | null
          working_hours_enabled?: boolean | null
          working_hours_open?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenants_bonzah_partner_id_set_by_fkey"
            columns: ["bonzah_partner_id_set_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenants_bonzah_partner_id_set_by_fkey"
            columns: ["bonzah_partner_id_set_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      tesla_supercharger_charges: {
        Row: {
          amount: number
          charge_date: string
          charged_amount: number | null
          created_at: string | null
          currency: string | null
          id: string
          kwh_used: number | null
          ledger_entry_id: string | null
          location: string | null
          rental_id: string | null
          status: string | null
          tenant_id: string
          tesla_charge_id: string | null
          updated_at: string | null
          vehicle_id: string
        }
        Insert: {
          amount: number
          charge_date: string
          charged_amount?: number | null
          created_at?: string | null
          currency?: string | null
          id?: string
          kwh_used?: number | null
          ledger_entry_id?: string | null
          location?: string | null
          rental_id?: string | null
          status?: string | null
          tenant_id: string
          tesla_charge_id?: string | null
          updated_at?: string | null
          vehicle_id: string
        }
        Update: {
          amount?: number
          charge_date?: string
          charged_amount?: number | null
          created_at?: string | null
          currency?: string | null
          id?: string
          kwh_used?: number | null
          ledger_entry_id?: string | null
          location?: string | null
          rental_id?: string | null
          status?: string | null
          tenant_id?: string
          tesla_charge_id?: string | null
          updated_at?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tesla_supercharger_charges_ledger_entry_id_fkey"
            columns: ["ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "ledger_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_ledger_entry_id_fkey"
            columns: ["ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "view_customer_statements"
            referencedColumns: ["entry_id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "tesla_supercharger_charges_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      testimonials: {
        Row: {
          author: string
          company_name: string
          created_at: string | null
          created_by: string | null
          id: string
          review: string
          stars: number
          tenant_id: string | null
          updated_at: string | null
        }
        Insert: {
          author: string
          company_name: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          review: string
          stars: number
          tenant_id?: string | null
          updated_at?: string | null
        }
        Update: {
          author?: string
          company_name?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          review?: string
          stars?: number
          tenant_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "testimonials_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "testimonials_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "testimonials_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      turo_bridge_conflicts: {
        Row: {
          created_at: string
          detail: Json
          id: string
          job_id: string | null
          kind: string
          overlap_end: string | null
          overlap_start: string | null
          rental_id: string | null
          reservation_row_id: string
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: string
          tenant_id: string
          updated_at: string
          vehicle_id: string | null
        }
        Insert: {
          created_at?: string
          detail?: Json
          id?: string
          job_id?: string | null
          kind: string
          overlap_end?: string | null
          overlap_start?: string | null
          rental_id?: string | null
          reservation_row_id: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity: string
          tenant_id: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: Json
          id?: string
          job_id?: string | null
          kind?: string
          overlap_end?: string | null
          overlap_start?: string | null
          rental_id?: string | null
          reservation_row_id?: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string
          tenant_id?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "turo_bridge_conflicts_job_tenant_fkey"
            columns: ["job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_runs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_job_tenant_fkey"
            columns: ["job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_sync_jobs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_reservation_tenant_fkey"
            columns: ["reservation_row_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_reservations"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "turo_bridge_conflicts_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      turo_bridge_customers: {
        Row: {
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          display_name: string | null
          display_name_norm: string | null
          email: string | null
          field_confidence: Json
          first_seen_job_id: string | null
          id: string
          last_seen_at: string | null
          last_seen_job_id: string | null
          match_basis: string | null
          match_key: string | null
          match_state: string
          matched_customer_id: string | null
          phone: string | null
          raw: Json
          tenant_id: string
          turo_guest_id: string | null
          unmapped: Json
          updated_at: string
        }
        Insert: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          display_name?: string | null
          display_name_norm?: string | null
          email?: string | null
          field_confidence?: Json
          first_seen_job_id?: string | null
          id?: string
          last_seen_at?: string | null
          last_seen_job_id?: string | null
          match_basis?: string | null
          match_key?: string | null
          match_state?: string
          matched_customer_id?: string | null
          phone?: string | null
          raw?: Json
          tenant_id: string
          turo_guest_id?: string | null
          unmapped?: Json
          updated_at?: string
        }
        Update: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          display_name?: string | null
          display_name_norm?: string | null
          email?: string | null
          field_confidence?: Json
          first_seen_job_id?: string | null
          id?: string
          last_seen_at?: string | null
          last_seen_job_id?: string | null
          match_basis?: string | null
          match_key?: string | null
          match_state?: string
          matched_customer_id?: string | null
          phone?: string | null
          raw?: Json
          tenant_id?: string
          turo_guest_id?: string | null
          unmapped?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "turo_bridge_customers_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_customers_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "turo_bridge_customers_customer_tenant_fkey"
            columns: ["matched_customer_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_customers_customer_tenant_fkey"
            columns: ["matched_customer_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_customers_first_job_tenant_fkey"
            columns: ["first_seen_job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_runs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_customers_first_job_tenant_fkey"
            columns: ["first_seen_job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_sync_jobs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_customers_job_tenant_fkey"
            columns: ["last_seen_job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_runs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_customers_job_tenant_fkey"
            columns: ["last_seen_job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_sync_jobs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      turo_bridge_reservations: {
        Row: {
          block_id: string | null
          blocked_date_id: string | null
          created_at: string
          currency: string | null
          ends_at: string | null
          field_confidence: Json
          first_seen_job_id: string | null
          first_seen_run_id: string | null
          guest_name: string | null
          hold_override_until: string | null
          hold_until: string | null
          id: string
          ignore_reason: string | null
          ignored_at: string | null
          ignored_by: string | null
          last_seen_at: string | null
          last_seen_job_id: string | null
          last_seen_run_id: string | null
          match_basis: string | null
          matched_vehicle_id: string | null
          missing_evidence_job_id: string | null
          missing_review_raised_at: string | null
          missing_run_count: number | null
          missing_since: string | null
          missing_streak: number
          parser_version: string | null
          presence_changed_at: string
          presence_reason: string | null
          presence_state: string
          previous_vehicle_map_id: string | null
          promoted_at: string | null
          promoted_by: string | null
          promoted_rental_id: string | null
          promotion_batch_id: string | null
          raw: Json
          release_evidence: Json | null
          reservation_id: string
          seen_count: number
          source: string
          starts_at: string | null
          state_changed_at: string
          state_reason: string | null
          status: string
          superseded_at: string | null
          superseded_by_reservation_id: string | null
          sync_state: string
          synced_at: string
          tenant_id: string
          total_amount: number | null
          turo_account_fingerprint: string | null
          turo_bridge_customer_id: string | null
          turo_guest_id: string | null
          turo_status: string | null
          turo_trip_status: string | null
          turo_vehicle_id: string | null
          unknown_fields: Json | null
          unmapped: Json
          updated_at: string
          vehicle_changed_at: string | null
          vehicle_label: string | null
          vehicle_map_id: string | null
          vehicle_match_confidence: number | null
          vehicle_match_method: string | null
          vehicle_plate: string | null
        }
        Insert: {
          block_id?: string | null
          blocked_date_id?: string | null
          created_at?: string
          currency?: string | null
          ends_at?: string | null
          field_confidence?: Json
          first_seen_job_id?: string | null
          first_seen_run_id?: string | null
          guest_name?: string | null
          hold_override_until?: string | null
          hold_until?: string | null
          id?: string
          ignore_reason?: string | null
          ignored_at?: string | null
          ignored_by?: string | null
          last_seen_at?: string | null
          last_seen_job_id?: string | null
          last_seen_run_id?: string | null
          match_basis?: string | null
          matched_vehicle_id?: string | null
          missing_evidence_job_id?: string | null
          missing_review_raised_at?: string | null
          missing_run_count?: number | null
          missing_since?: string | null
          missing_streak?: number
          parser_version?: string | null
          presence_changed_at?: string
          presence_reason?: string | null
          presence_state?: string
          previous_vehicle_map_id?: string | null
          promoted_at?: string | null
          promoted_by?: string | null
          promoted_rental_id?: string | null
          promotion_batch_id?: string | null
          raw?: Json
          release_evidence?: Json | null
          reservation_id: string
          seen_count?: number
          source?: string
          starts_at?: string | null
          state_changed_at?: string
          state_reason?: string | null
          status?: string
          superseded_at?: string | null
          superseded_by_reservation_id?: string | null
          sync_state?: string
          synced_at?: string
          tenant_id: string
          total_amount?: number | null
          turo_account_fingerprint?: string | null
          turo_bridge_customer_id?: string | null
          turo_guest_id?: string | null
          turo_status?: string | null
          turo_trip_status?: string | null
          turo_vehicle_id?: string | null
          unknown_fields?: Json | null
          unmapped?: Json
          updated_at?: string
          vehicle_changed_at?: string | null
          vehicle_label?: string | null
          vehicle_map_id?: string | null
          vehicle_match_confidence?: number | null
          vehicle_match_method?: string | null
          vehicle_plate?: string | null
        }
        Update: {
          block_id?: string | null
          blocked_date_id?: string | null
          created_at?: string
          currency?: string | null
          ends_at?: string | null
          field_confidence?: Json
          first_seen_job_id?: string | null
          first_seen_run_id?: string | null
          guest_name?: string | null
          hold_override_until?: string | null
          hold_until?: string | null
          id?: string
          ignore_reason?: string | null
          ignored_at?: string | null
          ignored_by?: string | null
          last_seen_at?: string | null
          last_seen_job_id?: string | null
          last_seen_run_id?: string | null
          match_basis?: string | null
          matched_vehicle_id?: string | null
          missing_evidence_job_id?: string | null
          missing_review_raised_at?: string | null
          missing_run_count?: number | null
          missing_since?: string | null
          missing_streak?: number
          parser_version?: string | null
          presence_changed_at?: string
          presence_reason?: string | null
          presence_state?: string
          previous_vehicle_map_id?: string | null
          promoted_at?: string | null
          promoted_by?: string | null
          promoted_rental_id?: string | null
          promotion_batch_id?: string | null
          raw?: Json
          release_evidence?: Json | null
          reservation_id?: string
          seen_count?: number
          source?: string
          starts_at?: string | null
          state_changed_at?: string
          state_reason?: string | null
          status?: string
          superseded_at?: string | null
          superseded_by_reservation_id?: string | null
          sync_state?: string
          synced_at?: string
          tenant_id?: string
          total_amount?: number | null
          turo_account_fingerprint?: string | null
          turo_bridge_customer_id?: string | null
          turo_guest_id?: string | null
          turo_status?: string | null
          turo_trip_status?: string | null
          turo_vehicle_id?: string | null
          unknown_fields?: Json | null
          unmapped?: Json
          updated_at?: string
          vehicle_changed_at?: string | null
          vehicle_label?: string | null
          vehicle_map_id?: string | null
          vehicle_match_confidence?: number | null
          vehicle_match_method?: string | null
          vehicle_plate?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "turo_bridge_reservations_blocked_date_fkey"
            columns: ["blocked_date_id"]
            isOneToOne: false
            referencedRelation: "blocked_dates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_first_job_tenant_fkey"
            columns: ["first_seen_job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_runs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_first_job_tenant_fkey"
            columns: ["first_seen_job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_sync_jobs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_guest_tenant_fkey"
            columns: ["turo_bridge_customer_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_customers"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_ignored_by_fkey"
            columns: ["ignored_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_ignored_by_fkey"
            columns: ["ignored_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_last_job_tenant_fkey"
            columns: ["last_seen_job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_runs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_last_job_tenant_fkey"
            columns: ["last_seen_job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_sync_jobs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_matched_vehicle_tenant_fkey"
            columns: ["matched_vehicle_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_matched_vehicle_tenant_fkey"
            columns: ["matched_vehicle_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_matched_vehicle_tenant_fkey"
            columns: ["matched_vehicle_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_missing_job_tenant_fkey"
            columns: ["missing_evidence_job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_runs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_missing_job_tenant_fkey"
            columns: ["missing_evidence_job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_sync_jobs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_promoted_by_fkey"
            columns: ["promoted_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_promoted_by_fkey"
            columns: ["promoted_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_promoted_rental_fkey"
            columns: ["promoted_rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_promoted_rental_fkey"
            columns: ["promoted_rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_promoted_rental_fkey"
            columns: ["promoted_rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_promotion_batch_fkey"
            columns: ["promotion_batch_id"]
            isOneToOne: false
            referencedRelation: "turo_promotion_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_reservations_vehicle_map_tenant_fkey"
            columns: ["vehicle_map_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_vehicle_map"
            referencedColumns: ["id", "tenant_id"]
          },
        ]
      }
      turo_bridge_tokens: {
        Row: {
          created_at: string
          id: string
          label: string | null
          last_used_at: string | null
          revoked_at: string | null
          tenant_id: string
          token: string
          turo_account_fingerprint: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          label?: string | null
          last_used_at?: string | null
          revoked_at?: string | null
          tenant_id: string
          token: string
          turo_account_fingerprint?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          label?: string | null
          last_used_at?: string | null
          revoked_at?: string | null
          tenant_id?: string
          token?: string
          turo_account_fingerprint?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "turo_bridge_tokens_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_bridge_tokens_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_bridge_tokens_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      turo_promotion_batches: {
        Row: {
          acknowledgements: Json
          actor_app_user_id: string | null
          counts: Json
          created_at: string
          id: string
          plan_hash: string
          revert_report: Json | null
          reverted_at: string | null
          reverted_by: string | null
          tenant_id: string
        }
        Insert: {
          acknowledgements?: Json
          actor_app_user_id?: string | null
          counts?: Json
          created_at?: string
          id?: string
          plan_hash: string
          revert_report?: Json | null
          reverted_at?: string | null
          reverted_by?: string | null
          tenant_id: string
        }
        Update: {
          acknowledgements?: Json
          actor_app_user_id?: string | null
          counts?: Json
          created_at?: string
          id?: string
          plan_hash?: string
          revert_report?: Json | null
          reverted_at?: string | null
          reverted_by?: string | null
          tenant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "turo_promotion_batches_actor_app_user_id_fkey"
            columns: ["actor_app_user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_promotion_batches_actor_app_user_id_fkey"
            columns: ["actor_app_user_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "turo_promotion_batches_reverted_by_fkey"
            columns: ["reverted_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_promotion_batches_reverted_by_fkey"
            columns: ["reverted_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "turo_promotion_batches_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_promotion_batches_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_promotion_batches_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      turo_sync_job_pages: {
        Row: {
          byte_count: number | null
          cursor_in: string | null
          cursor_out: string | null
          degraded_reason: string | null
          http_status: number | null
          id: string
          job_id: string
          observed_keys: Json
          record_count: number | null
          requested_at: string
          seq: number
          tenant_id: string
          url_path: string | null
        }
        Insert: {
          byte_count?: number | null
          cursor_in?: string | null
          cursor_out?: string | null
          degraded_reason?: string | null
          http_status?: number | null
          id?: string
          job_id: string
          observed_keys?: Json
          record_count?: number | null
          requested_at?: string
          seq: number
          tenant_id: string
          url_path?: string | null
        }
        Update: {
          byte_count?: number | null
          cursor_in?: string | null
          cursor_out?: string | null
          degraded_reason?: string | null
          http_status?: number | null
          id?: string
          job_id?: string
          observed_keys?: Json
          record_count?: number | null
          requested_at?: string
          seq?: number
          tenant_id?: string
          url_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "turo_sync_job_pages_job_tenant_fkey"
            columns: ["job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_runs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_sync_job_pages_job_tenant_fkey"
            columns: ["job_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "turo_sync_jobs"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_sync_job_pages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_sync_job_pages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_sync_job_pages_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      turo_sync_jobs: {
        Row: {
          completeness: string | null
          created_at: string
          degraded: boolean | null
          degraded_reason: string | null
          feed_reported_total: number | null
          finished_at: string | null
          heartbeat_at: string
          http_error_count: number
          id: string
          is_authoritative: boolean | null
          job_kind: string
          notes: string | null
          observed_complete: boolean | null
          observed_from: string | null
          observed_to: string | null
          observed_turo_vehicle_ids: string[]
          pages_fetched: number
          parse_failure_count: number
          parsed_count: number
          progress_denominator: number | null
          raw_item_count: number | null
          reader_outcome: string | null
          records_ingested: number
          records_seen: number
          requested_window_end: string | null
          requested_window_start: string | null
          saw_end_of_feed: boolean
          source: string
          started_at: string
          state: string
          tenant_id: string
          token_id: string | null
          turo_account_fingerprint: string | null
          turo_account_ref: string | null
          updated_at: string
          window_end: string | null
          window_start: string | null
        }
        Insert: {
          completeness?: string | null
          created_at?: string
          degraded?: boolean | null
          degraded_reason?: string | null
          feed_reported_total?: number | null
          finished_at?: string | null
          heartbeat_at?: string
          http_error_count?: number
          id?: string
          is_authoritative?: boolean | null
          job_kind: string
          notes?: string | null
          observed_complete?: boolean | null
          observed_from?: string | null
          observed_to?: string | null
          observed_turo_vehicle_ids?: string[]
          pages_fetched?: number
          parse_failure_count?: number
          parsed_count?: number
          progress_denominator?: number | null
          raw_item_count?: number | null
          reader_outcome?: string | null
          records_ingested?: number
          records_seen?: number
          requested_window_end?: string | null
          requested_window_start?: string | null
          saw_end_of_feed?: boolean
          source?: string
          started_at?: string
          state?: string
          tenant_id: string
          token_id?: string | null
          turo_account_fingerprint?: string | null
          turo_account_ref?: string | null
          updated_at?: string
          window_end?: string | null
          window_start?: string | null
        }
        Update: {
          completeness?: string | null
          created_at?: string
          degraded?: boolean | null
          degraded_reason?: string | null
          feed_reported_total?: number | null
          finished_at?: string | null
          heartbeat_at?: string
          http_error_count?: number
          id?: string
          is_authoritative?: boolean | null
          job_kind?: string
          notes?: string | null
          observed_complete?: boolean | null
          observed_from?: string | null
          observed_to?: string | null
          observed_turo_vehicle_ids?: string[]
          pages_fetched?: number
          parse_failure_count?: number
          parsed_count?: number
          progress_denominator?: number | null
          raw_item_count?: number | null
          reader_outcome?: string | null
          records_ingested?: number
          records_seen?: number
          requested_window_end?: string | null
          requested_window_start?: string | null
          saw_end_of_feed?: boolean
          source?: string
          started_at?: string
          state?: string
          tenant_id?: string
          token_id?: string | null
          turo_account_fingerprint?: string | null
          turo_account_ref?: string | null
          updated_at?: string
          window_end?: string | null
          window_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "turo_sync_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_sync_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_sync_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_sync_jobs_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      turo_vehicle_map: {
        Row: {
          alias_labels: string[]
          confirmation_note: string | null
          confirmed_at: string
          confirmed_by: string
          created_at: string
          display_label: string | null
          display_label_norm: string | null
          first_seen_job_id: string | null
          id: string
          is_active: boolean
          match_key: string | null
          plate_hint: string | null
          retired_at: string | null
          tenant_id: string
          turo_vehicle_id: string | null
          updated_at: string
          vehicle_id: string
          vin_hint: string | null
        }
        Insert: {
          alias_labels?: string[]
          confirmation_note?: string | null
          confirmed_at?: string
          confirmed_by: string
          created_at?: string
          display_label?: string | null
          display_label_norm?: string | null
          first_seen_job_id?: string | null
          id?: string
          is_active?: boolean
          match_key?: string | null
          plate_hint?: string | null
          retired_at?: string | null
          tenant_id: string
          turo_vehicle_id?: string | null
          updated_at?: string
          vehicle_id: string
          vin_hint?: string | null
        }
        Update: {
          alias_labels?: string[]
          confirmation_note?: string | null
          confirmed_at?: string
          confirmed_by?: string
          created_at?: string
          display_label?: string | null
          display_label_norm?: string | null
          first_seen_job_id?: string | null
          id?: string
          is_active?: boolean
          match_key?: string | null
          plate_hint?: string | null
          retired_at?: string | null
          tenant_id?: string
          turo_vehicle_id?: string | null
          updated_at?: string
          vehicle_id?: string
          vin_hint?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "turo_vehicle_map_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_vehicle_map_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "turo_vehicle_map_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_vehicle_map_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_vehicle_map_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_vehicle_map_vehicle_tenant_fkey"
            columns: ["vehicle_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_vehicle_map_vehicle_tenant_fkey"
            columns: ["vehicle_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id", "tenant_id"]
          },
          {
            foreignKeyName: "turo_vehicle_map_vehicle_tenant_fkey"
            columns: ["vehicle_id", "tenant_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id", "tenant_id"]
          },
        ]
      }
      user_nav_preferences: {
        Row: {
          app_user_id: string
          created_at: string
          id: string
          preferences: Json
          tenant_id: string | null
          updated_at: string
        }
        Insert: {
          app_user_id: string
          created_at?: string
          id?: string
          preferences?: Json
          tenant_id?: string | null
          updated_at?: string
        }
        Update: {
          app_user_id?: string
          created_at?: string
          id?: string
          preferences?: Json
          tenant_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_nav_preferences_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: true
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_nav_preferences_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: true
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "user_nav_preferences_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_nav_preferences_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "user_nav_preferences_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      vehicle_daily_prices: {
        Row: {
          created_at: string
          date: string
          id: string
          price: number
          updated_at: string
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          date: string
          id?: string
          price: number
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          price?: number
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_daily_prices_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_daily_prices_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_daily_prices_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_daily_prices_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_daily_prices_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      vehicle_disposal_restore: {
        Row: {
          blocks: Json
          captured_at: string
          id: string
          jobs: Json
          reminders: Json
          vehicle_id: string
        }
        Insert: {
          blocks?: Json
          captured_at?: string
          id?: string
          jobs?: Json
          reminders?: Json
          vehicle_id: string
        }
        Update: {
          blocks?: Json
          captured_at?: string
          id?: string
          jobs?: Json
          reminders?: Json
          vehicle_id?: string
        }
        Relationships: []
      }
      vehicle_events: {
        Row: {
          created_at: string | null
          event_date: string
          event_type: Database["public"]["Enums"]["vehicle_event_type"]
          id: string
          reference_id: string | null
          reference_table: string | null
          summary: string
          tenant_id: string | null
          vehicle_id: string
        }
        Insert: {
          created_at?: string | null
          event_date?: string
          event_type: Database["public"]["Enums"]["vehicle_event_type"]
          id?: string
          reference_id?: string | null
          reference_table?: string | null
          summary: string
          tenant_id?: string | null
          vehicle_id: string
        }
        Update: {
          created_at?: string | null
          event_date?: string
          event_type?: Database["public"]["Enums"]["vehicle_event_type"]
          id?: string
          reference_id?: string | null
          reference_table?: string | null
          summary?: string
          tenant_id?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_events_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_events_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      vehicle_expenses: {
        Row: {
          amount: number
          category: string
          created_at: string | null
          created_by: string | null
          expense_at: string | null
          expense_date: string
          id: string
          is_recurring: boolean
          notes: string | null
          payment_method: string | null
          receipt_url: string | null
          recurrence_interval: string | null
          reference: string | null
          tenant_id: string | null
          updated_at: string | null
          vehicle_id: string | null
          vendor: string | null
        }
        Insert: {
          amount: number
          category?: string
          created_at?: string | null
          created_by?: string | null
          expense_at?: string | null
          expense_date?: string
          id?: string
          is_recurring?: boolean
          notes?: string | null
          payment_method?: string | null
          receipt_url?: string | null
          recurrence_interval?: string | null
          reference?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          vehicle_id?: string | null
          vendor?: string | null
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string | null
          created_by?: string | null
          expense_at?: string | null
          expense_date?: string
          id?: string
          is_recurring?: boolean
          notes?: string | null
          payment_method?: string | null
          receipt_url?: string | null
          recurrence_interval?: string | null
          reference?: string | null
          tenant_id?: string | null
          updated_at?: string | null
          vehicle_id?: string | null
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_expenses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_expenses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_expenses_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_expenses_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_expenses_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_expenses_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_expenses_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_expenses_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      vehicle_files: {
        Row: {
          content_type: string | null
          created_at: string | null
          file_name: string
          id: string
          size_bytes: number | null
          storage_path: string
          tenant_id: string | null
          uploaded_at: string | null
          uploaded_by: string | null
          vehicle_id: string
        }
        Insert: {
          content_type?: string | null
          created_at?: string | null
          file_name: string
          id?: string
          size_bytes?: number | null
          storage_path: string
          tenant_id?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
          vehicle_id: string
        }
        Update: {
          content_type?: string | null
          created_at?: string | null
          file_name?: string
          id?: string
          size_bytes?: number | null
          storage_path?: string
          tenant_id?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_files_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_files_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_files_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_files_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_files_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_files_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_files_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_files_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      vehicle_health_cache: {
        Row: {
          computed_at: string
          confidence: string | null
          daily_burn: number | null
          next_due_date: string | null
          next_due_miles: number | null
          open_job_count: number
          reasons: Json
          status: string
          tenant_id: string
          vehicle_id: string
        }
        Insert: {
          computed_at?: string
          confidence?: string | null
          daily_burn?: number | null
          next_due_date?: string | null
          next_due_miles?: number | null
          open_job_count?: number
          reasons?: Json
          status?: string
          tenant_id: string
          vehicle_id: string
        }
        Update: {
          computed_at?: string
          confidence?: string | null
          daily_burn?: number | null
          next_due_date?: string | null
          next_due_miles?: number | null
          open_job_count?: number
          reasons?: Json
          status?: string
          tenant_id?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_health_cache_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_health_cache_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_health_cache_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_health_cache_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: true
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_health_cache_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: true
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_health_cache_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: true
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_health_cache_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: true
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_health_cache_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: true
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      vehicle_maintenance_jobs: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          blocked_date_id: string | null
          category: string | null
          completed_at: string | null
          created_at: string
          id: string
          notes: string | null
          priority: string
          rental_id: string | null
          reported_by: string | null
          rule_id: string | null
          scheduled_end: string | null
          scheduled_start: string | null
          service_record_id: string | null
          service_type: string | null
          status: string
          tenant_id: string
          title: string
          updated_at: string
          vehicle_id: string
          vendor_name: string | null
        }
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          blocked_date_id?: string | null
          category?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          priority?: string
          rental_id?: string | null
          reported_by?: string | null
          rule_id?: string | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          service_record_id?: string | null
          service_type?: string | null
          status?: string
          tenant_id: string
          title: string
          updated_at?: string
          vehicle_id: string
          vendor_name?: string | null
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          blocked_date_id?: string | null
          category?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          priority?: string
          rental_id?: string | null
          reported_by?: string | null
          rule_id?: string | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          service_record_id?: string | null
          service_type?: string | null
          status?: string
          tenant_id?: string
          title?: string
          updated_at?: string
          vehicle_id?: string
          vendor_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_maintenance_jobs_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_blocked_date_id_fkey"
            columns: ["blocked_date_id"]
            isOneToOne: false
            referencedRelation: "blocked_dates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "vehicle_maintenance_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_service_record_id_fkey"
            columns: ["service_record_id"]
            isOneToOne: false
            referencedRelation: "service_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_jobs_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      vehicle_maintenance_rules: {
        Row: {
          created_at: string
          id: string
          interval_miles: number | null
          interval_months: number | null
          is_active: boolean
          is_excluded: boolean
          lead_days: number
          lead_miles: number
          name: string
          service_type: string | null
          sort_order: number
          tenant_id: string
          updated_at: string
          vehicle_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          interval_miles?: number | null
          interval_months?: number | null
          is_active?: boolean
          is_excluded?: boolean
          lead_days?: number
          lead_miles?: number
          name: string
          service_type?: string | null
          sort_order?: number
          tenant_id: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          interval_miles?: number | null
          interval_months?: number | null
          is_active?: boolean
          is_excluded?: boolean
          lead_days?: number
          lead_miles?: number
          name?: string
          service_type?: string | null
          sort_order?: number
          tenant_id?: string
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_maintenance_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_rules_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_rules_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_rules_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_rules_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_rules_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_maintenance_rules_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      vehicle_odometer_readings: {
        Row: {
          created_at: string
          id: string
          is_suspect: boolean
          note: string | null
          observed_at: string
          reading: number
          recorded_by: string | null
          source: string
          source_ref: string | null
          tenant_id: string
          unit: string
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_suspect?: boolean
          note?: string | null
          observed_at?: string
          reading: number
          recorded_by?: string | null
          source?: string
          source_ref?: string | null
          tenant_id: string
          unit?: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_suspect?: boolean
          note?: string | null
          observed_at?: string
          reading?: number
          recorded_by?: string | null
          source?: string
          source_ref?: string | null
          tenant_id?: string
          unit?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_odometer_readings_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_odometer_readings_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "vehicle_odometer_readings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_odometer_readings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_odometer_readings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_odometer_readings_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_odometer_readings_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_odometer_readings_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_odometer_readings_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_odometer_readings_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      vehicle_owners: {
        Row: {
          address: string | null
          archived_at: string | null
          commission_type: string
          commission_value: number
          created_at: string
          email: string | null
          flat_fee_period: string | null
          full_name: string
          id: string
          is_active: boolean
          notes: string | null
          payout_frequency: string
          phone: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          archived_at?: string | null
          commission_type?: string
          commission_value?: number
          created_at?: string
          email?: string | null
          flat_fee_period?: string | null
          full_name: string
          id?: string
          is_active?: boolean
          notes?: string | null
          payout_frequency?: string
          phone?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          archived_at?: string | null
          commission_type?: string
          commission_value?: number
          created_at?: string
          email?: string | null
          flat_fee_period?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          notes?: string | null
          payout_frequency?: string
          phone?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_owners_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_owners_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_owners_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      vehicle_photos: {
        Row: {
          created_at: string
          display_order: number | null
          id: string
          original_url: string | null
          photo_url: string
          redacted_at: string | null
          redacted_by: string | null
          redacted_url: string | null
          redaction_regions: Json | null
          redaction_status: string
          tenant_id: string | null
          updated_at: string
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          display_order?: number | null
          id?: string
          original_url?: string | null
          photo_url: string
          redacted_at?: string | null
          redacted_by?: string | null
          redacted_url?: string | null
          redaction_regions?: Json | null
          redaction_status?: string
          tenant_id?: string | null
          updated_at?: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          display_order?: number | null
          id?: string
          original_url?: string | null
          photo_url?: string
          redacted_at?: string | null
          redacted_by?: string | null
          redacted_url?: string | null
          redaction_regions?: Json | null
          redaction_status?: string
          tenant_id?: string | null
          updated_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_photos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_photos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_photos_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_photos_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_photos_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_photos_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_photos_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_photos_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      vehicle_pricing_overrides: {
        Row: {
          created_at: string | null
          custom_percent: number | null
          fixed_price: number | null
          holiday_id: string | null
          id: string
          override_type: string
          rule_type: string
          updated_at: string | null
          vehicle_id: string
        }
        Insert: {
          created_at?: string | null
          custom_percent?: number | null
          fixed_price?: number | null
          holiday_id?: string | null
          id?: string
          override_type: string
          rule_type: string
          updated_at?: string | null
          vehicle_id: string
        }
        Update: {
          created_at?: string | null
          custom_percent?: number | null
          fixed_price?: number | null
          holiday_id?: string | null
          id?: string
          override_type?: string
          rule_type?: string
          updated_at?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_pricing_overrides_holiday_id_fkey"
            columns: ["holiday_id"]
            isOneToOne: false
            referencedRelation: "tenant_holidays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_pricing_overrides_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_pricing_overrides_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_pricing_overrides_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_pricing_overrides_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_pricing_overrides_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      vehicle_status_history: {
        Row: {
          actor_id: string | null
          created_at: string
          from_status: string | null
          id: string
          reason: string | null
          source: string
          tenant_id: string | null
          to_status: string
          vehicle_id: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          reason?: string | null
          source?: string
          tenant_id?: string | null
          to_status: string
          vehicle_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          from_status?: string | null
          id?: string
          reason?: string | null
          source?: string
          tenant_id?: string | null
          to_status?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_status_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_status_history_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "vehicle_status_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_status_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_status_history_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicle_status_history_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_status_history_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_status_history_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_status_history_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_status_history_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      vehicles: {
        Row: {
          acquisition_date: string | null
          acquisition_type: string | null
          available_daily: boolean
          available_monthly: boolean
          available_weekly: boolean
          balloon: number | null
          category: string | null
          color: string | null
          colour: string | null
          commission_type_override: string | null
          commission_value_override: number | null
          created_at: string | null
          current_mileage: number | null
          daily_mileage: number | null
          daily_rent: number | null
          description: string | null
          disposal_buyer: string | null
          disposal_date: string | null
          disposal_notes: string | null
          excess_mileage_rate: number | null
          finance_start_date: string | null
          flat_fee_period_override: string | null
          fuel_type: string | null
          garaging_state: string | null
          has_logbook: boolean
          has_remote_immobiliser: boolean | null
          has_service_plan: boolean | null
          has_spare_key: boolean | null
          has_tracker: boolean | null
          id: string
          initial_payment: number | null
          is_disposed: boolean | null
          is_paused: boolean
          last_service_date: string | null
          last_service_mileage: number | null
          lockbox_code: string | null
          lockbox_instructions: string | null
          make: string | null
          model: string | null
          monthly_mileage: number | null
          monthly_payment: number | null
          monthly_rent: number | null
          mot_due_date: string | null
          owner_id: string | null
          ownership_assigned_at: string | null
          paused_at: string | null
          paused_by: string | null
          paused_reason: string | null
          photo_url: string | null
          pickup_location_id: string | null
          purchase_price: number | null
          reg: string
          sale_proceeds: number | null
          security_deposit: number | null
          security_notes: string | null
          show_on_website: boolean
          spare_key_holder: string | null
          spare_key_notes: string | null
          status: string | null
          tax_due_date: string | null
          tenant_id: string | null
          term_months: number | null
          tesla_fleet_enabled: boolean | null
          tesla_fleet_vehicle_id: string | null
          unlimited_mileage_available: boolean
          unlimited_mileage_price_daily: number | null
          unlimited_mileage_price_monthly: number | null
          unlimited_mileage_price_weekly: number | null
          updated_at: string
          vin: string | null
          warranty_end_date: string | null
          warranty_start_date: string | null
          weekly_mileage: number | null
          weekly_rent: number | null
          year: number | null
        }
        Insert: {
          acquisition_date?: string | null
          acquisition_type?: string | null
          available_daily?: boolean
          available_monthly?: boolean
          available_weekly?: boolean
          balloon?: number | null
          category?: string | null
          color?: string | null
          colour?: string | null
          commission_type_override?: string | null
          commission_value_override?: number | null
          created_at?: string | null
          current_mileage?: number | null
          daily_mileage?: number | null
          daily_rent?: number | null
          description?: string | null
          disposal_buyer?: string | null
          disposal_date?: string | null
          disposal_notes?: string | null
          excess_mileage_rate?: number | null
          finance_start_date?: string | null
          flat_fee_period_override?: string | null
          fuel_type?: string | null
          garaging_state?: string | null
          has_logbook?: boolean
          has_remote_immobiliser?: boolean | null
          has_service_plan?: boolean | null
          has_spare_key?: boolean | null
          has_tracker?: boolean | null
          id?: string
          initial_payment?: number | null
          is_disposed?: boolean | null
          is_paused?: boolean
          last_service_date?: string | null
          last_service_mileage?: number | null
          lockbox_code?: string | null
          lockbox_instructions?: string | null
          make?: string | null
          model?: string | null
          monthly_mileage?: number | null
          monthly_payment?: number | null
          monthly_rent?: number | null
          mot_due_date?: string | null
          owner_id?: string | null
          ownership_assigned_at?: string | null
          paused_at?: string | null
          paused_by?: string | null
          paused_reason?: string | null
          photo_url?: string | null
          pickup_location_id?: string | null
          purchase_price?: number | null
          reg: string
          sale_proceeds?: number | null
          security_deposit?: number | null
          security_notes?: string | null
          show_on_website?: boolean
          spare_key_holder?: string | null
          spare_key_notes?: string | null
          status?: string | null
          tax_due_date?: string | null
          tenant_id?: string | null
          term_months?: number | null
          tesla_fleet_enabled?: boolean | null
          tesla_fleet_vehicle_id?: string | null
          unlimited_mileage_available?: boolean
          unlimited_mileage_price_daily?: number | null
          unlimited_mileage_price_monthly?: number | null
          unlimited_mileage_price_weekly?: number | null
          updated_at?: string
          vin?: string | null
          warranty_end_date?: string | null
          warranty_start_date?: string | null
          weekly_mileage?: number | null
          weekly_rent?: number | null
          year?: number | null
        }
        Update: {
          acquisition_date?: string | null
          acquisition_type?: string | null
          available_daily?: boolean
          available_monthly?: boolean
          available_weekly?: boolean
          balloon?: number | null
          category?: string | null
          color?: string | null
          colour?: string | null
          commission_type_override?: string | null
          commission_value_override?: number | null
          created_at?: string | null
          current_mileage?: number | null
          daily_mileage?: number | null
          daily_rent?: number | null
          description?: string | null
          disposal_buyer?: string | null
          disposal_date?: string | null
          disposal_notes?: string | null
          excess_mileage_rate?: number | null
          finance_start_date?: string | null
          flat_fee_period_override?: string | null
          fuel_type?: string | null
          garaging_state?: string | null
          has_logbook?: boolean
          has_remote_immobiliser?: boolean | null
          has_service_plan?: boolean | null
          has_spare_key?: boolean | null
          has_tracker?: boolean | null
          id?: string
          initial_payment?: number | null
          is_disposed?: boolean | null
          is_paused?: boolean
          last_service_date?: string | null
          last_service_mileage?: number | null
          lockbox_code?: string | null
          lockbox_instructions?: string | null
          make?: string | null
          model?: string | null
          monthly_mileage?: number | null
          monthly_payment?: number | null
          monthly_rent?: number | null
          mot_due_date?: string | null
          owner_id?: string | null
          ownership_assigned_at?: string | null
          paused_at?: string | null
          paused_by?: string | null
          paused_reason?: string | null
          photo_url?: string | null
          pickup_location_id?: string | null
          purchase_price?: number | null
          reg?: string
          sale_proceeds?: number | null
          security_deposit?: number | null
          security_notes?: string | null
          show_on_website?: boolean
          spare_key_holder?: string | null
          spare_key_notes?: string | null
          status?: string | null
          tax_due_date?: string | null
          tenant_id?: string | null
          term_months?: number | null
          tesla_fleet_enabled?: boolean | null
          tesla_fleet_vehicle_id?: string | null
          unlimited_mileage_available?: boolean
          unlimited_mileage_price_daily?: number | null
          unlimited_mileage_price_monthly?: number | null
          unlimited_mileage_price_weekly?: number | null
          updated_at?: string
          vin?: string | null
          warranty_end_date?: string | null
          warranty_start_date?: string | null
          weekly_mileage?: number | null
          weekly_rent?: number | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "vehicle_owners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_paused_by_fkey"
            columns: ["paused_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_paused_by_fkey"
            columns: ["paused_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "vehicles_pickup_location_id_fkey"
            columns: ["pickup_location_id"]
            isOneToOne: false
            referencedRelation: "pickup_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      verification_otps: {
        Row: {
          code: string
          created_at: string
          email: string
          expires_at: string
          id: string
          tenant_id: string | null
        }
        Insert: {
          code: string
          created_at?: string
          email: string
          expires_at: string
          id?: string
          tenant_id?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          tenant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "verification_otps_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verification_otps_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "verification_otps_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      voicemail_recordings: {
        Row: {
          call_log_id: string | null
          channel_id: string | null
          created_at: string | null
          customer_id: string | null
          duration_seconds: number | null
          from_number: string | null
          id: string
          is_listened: boolean | null
          listened_at: string | null
          listened_by: string | null
          recording_url: string
          storage_path: string | null
          tenant_id: string
          to_number: string | null
          twilio_call_sid: string | null
          twilio_recording_sid: string | null
          updated_at: string | null
        }
        Insert: {
          call_log_id?: string | null
          channel_id?: string | null
          created_at?: string | null
          customer_id?: string | null
          duration_seconds?: number | null
          from_number?: string | null
          id?: string
          is_listened?: boolean | null
          listened_at?: string | null
          listened_by?: string | null
          recording_url: string
          storage_path?: string | null
          tenant_id: string
          to_number?: string | null
          twilio_call_sid?: string | null
          twilio_recording_sid?: string | null
          updated_at?: string | null
        }
        Update: {
          call_log_id?: string | null
          channel_id?: string | null
          created_at?: string | null
          customer_id?: string | null
          duration_seconds?: number | null
          from_number?: string | null
          id?: string
          is_listened?: boolean | null
          listened_at?: string | null
          listened_by?: string | null
          recording_url?: string
          storage_path?: string | null
          tenant_id?: string
          to_number?: string | null
          twilio_call_sid?: string | null
          twilio_recording_sid?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "voicemail_recordings_call_log_id_fkey"
            columns: ["call_log_id"]
            isOneToOne: false
            referencedRelation: "call_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voicemail_recordings_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voicemail_recordings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voicemail_recordings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "voicemail_recordings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "voicemail_recordings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "voicemail_recordings_listened_by_fkey"
            columns: ["listened_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voicemail_recordings_listened_by_fkey"
            columns: ["listened_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "voicemail_recordings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voicemail_recordings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "voicemail_recordings_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      welcome_pack_completions: {
        Row: {
          app_user_id: string
          completed_at: string
          id: string
          version: number
        }
        Insert: {
          app_user_id: string
          completed_at?: string
          id?: string
          version?: number
        }
        Update: {
          app_user_id?: string
          completed_at?: string
          id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "welcome_pack_completions_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: true
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "welcome_pack_completions_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: true
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      welcome_pack_faqs: {
        Row: {
          answer_md: string
          created_at: string
          group_id: string | null
          id: string
          is_published: boolean
          question: string
          required_flag: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          answer_md?: string
          created_at?: string
          group_id?: string | null
          id?: string
          is_published?: boolean
          question: string
          required_flag?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          answer_md?: string
          created_at?: string
          group_id?: string | null
          id?: string
          is_published?: boolean
          question?: string
          required_flag?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "welcome_pack_faqs_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "welcome_pack_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      welcome_pack_groups: {
        Row: {
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_published: boolean
          key: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_published?: boolean
          key: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_published?: boolean
          key?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      welcome_pack_reads: {
        Row: {
          app_user_id: string
          id: string
          section_id: string
          seen_at: string
        }
        Insert: {
          app_user_id: string
          id?: string
          section_id: string
          seen_at?: string
        }
        Update: {
          app_user_id?: string
          id?: string
          section_id?: string
          seen_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "welcome_pack_reads_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "welcome_pack_reads_app_user_id_fkey"
            columns: ["app_user_id"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "welcome_pack_reads_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "welcome_pack_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      welcome_pack_sections: {
        Row: {
          body_md: string
          created_at: string
          group_id: string
          icon: string | null
          id: string
          is_published: boolean
          required_flag: string | null
          slug: string
          sort_order: number
          summary: string | null
          title: string
          updated_at: string
        }
        Insert: {
          body_md?: string
          created_at?: string
          group_id: string
          icon?: string | null
          id?: string
          is_published?: boolean
          required_flag?: string | null
          slug: string
          sort_order?: number
          summary?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          body_md?: string
          created_at?: string
          group_id?: string
          icon?: string | null
          id?: string
          is_published?: boolean
          required_flag?: string | null
          slug?: string
          sort_order?: number
          summary?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "welcome_pack_sections_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "welcome_pack_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      welcome_pack_settings: {
        Row: {
          doc_subtitle: string | null
          doc_title: string
          id: string
          intro_md: string | null
          show_on_first_login: boolean
          singleton: boolean
          updated_at: string
          version: number
        }
        Insert: {
          doc_subtitle?: string | null
          doc_title?: string
          id?: string
          intro_md?: string | null
          show_on_first_login?: boolean
          singleton?: boolean
          updated_at?: string
          version?: number
        }
        Update: {
          doc_subtitle?: string | null
          doc_title?: string
          id?: string
          intro_md?: string | null
          show_on_first_login?: boolean
          singleton?: boolean
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      whatsapp_content_templates: {
        Row: {
          approval_status: string
          body: string
          created_at: string
          friendly_name: string
          id: string
          is_default: boolean | null
          name: string
          template_type: string
          tenant_id: string
          twilio_content_sid: string | null
          updated_at: string
          variables: Json | null
        }
        Insert: {
          approval_status?: string
          body: string
          created_at?: string
          friendly_name: string
          id?: string
          is_default?: boolean | null
          name: string
          template_type?: string
          tenant_id: string
          twilio_content_sid?: string | null
          updated_at?: string
          variables?: Json | null
        }
        Update: {
          approval_status?: string
          body?: string
          created_at?: string
          friendly_name?: string
          id?: string
          is_default?: boolean | null
          name?: string
          template_type?: string
          tenant_id?: string
          twilio_content_sid?: string | null
          updated_at?: string
          variables?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_content_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_content_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "whatsapp_content_templates_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      zz_tenant_subscriptions_bak_20260727: {
        Row: {
          amount: number | null
          cancel_at: string | null
          canceled_at: string | null
          card_brand: string | null
          card_exp_month: number | null
          card_exp_year: number | null
          card_last4: string | null
          created_at: string | null
          currency: string | null
          current_period_end: string | null
          current_period_start: string | null
          ended_at: string | null
          id: string | null
          interval: string | null
          last_stripe_event_at: string | null
          last_sync_source: string | null
          last_synced_at: string | null
          plan_id: string | null
          plan_name: string | null
          status: string | null
          stripe_account: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          tenant_id: string | null
          trial_end: string | null
          updated_at: string | null
        }
        Insert: {
          amount?: number | null
          cancel_at?: string | null
          canceled_at?: string | null
          card_brand?: string | null
          card_exp_month?: number | null
          card_exp_year?: number | null
          card_last4?: string | null
          created_at?: string | null
          currency?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          ended_at?: string | null
          id?: string | null
          interval?: string | null
          last_stripe_event_at?: string | null
          last_sync_source?: string | null
          last_synced_at?: string | null
          plan_id?: string | null
          plan_name?: string | null
          status?: string | null
          stripe_account?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id?: string | null
          trial_end?: string | null
          updated_at?: string | null
        }
        Update: {
          amount?: number | null
          cancel_at?: string | null
          canceled_at?: string | null
          card_brand?: string | null
          card_exp_month?: number | null
          card_exp_year?: number | null
          card_last4?: string | null
          created_at?: string | null
          currency?: string | null
          current_period_end?: string | null
          current_period_start?: string | null
          ended_at?: string | null
          id?: string | null
          interval?: string | null
          last_stripe_event_at?: string | null
          last_sync_source?: string | null
          last_synced_at?: string | null
          plan_id?: string | null
          plan_name?: string | null
          status?: string | null
          stripe_account?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tenant_id?: string | null
          trial_end?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      accounting_connections_public: {
        Row: {
          connected_at: string | null
          connected_by: string | null
          created_at: string | null
          disconnected_at: string | null
          external_org_id: string | null
          external_org_name: string | null
          external_region: string | null
          id: string | null
          last_error: string | null
          last_synced_at: string | null
          provider: Database["public"]["Enums"]["accounting_provider"] | null
          status:
            | Database["public"]["Enums"]["accounting_connection_status"]
            | null
          tenant_id: string | null
          token_expires_at: string | null
          updated_at: string | null
        }
        Insert: {
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string | null
          disconnected_at?: string | null
          external_org_id?: string | null
          external_org_name?: string | null
          external_region?: string | null
          id?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          provider?: Database["public"]["Enums"]["accounting_provider"] | null
          status?:
            | Database["public"]["Enums"]["accounting_connection_status"]
            | null
          tenant_id?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
        }
        Update: {
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string | null
          disconnected_at?: string | null
          external_org_id?: string | null
          external_org_name?: string | null
          external_region?: string | null
          id?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          provider?: Database["public"]["Enums"]["accounting_provider"] | null
          status?:
            | Database["public"]["Enums"]["accounting_connection_status"]
            | null
          tenant_id?: string | null
          token_expires_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accounting_connections_connected_by_fkey"
            columns: ["connected_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_connections_connected_by_fkey"
            columns: ["connected_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "accounting_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounting_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "accounting_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      bonzah_quiz_questions_public: {
        Row: {
          id: string | null
          options: Json | null
          question: string | null
          sort_order: number | null
        }
        Insert: {
          id?: string | null
          options?: Json | null
          question?: string | null
          sort_order?: number | null
        }
        Update: {
          id?: string | null
          options?: Json | null
          question?: string | null
          sort_order?: number | null
        }
        Relationships: []
      }
      feature_announcement_stats: {
        Row: {
          announcement_id: string | null
          dismissed_count: number | null
          published_at: string | null
          seen_count: number | null
          severity: string | null
          title: string | null
        }
        Relationships: []
      }
      rental_extension_totals: {
        Row: {
          approved_at: string | null
          bonzah_confirmed_at: string | null
          bonzah_policy_id: string | null
          bonzah_policy_no: string | null
          bonzah_policy_status: string | null
          bonzah_premium_amount: number | null
          cancelled_at: string | null
          checkout_url: string | null
          created_at: string | null
          display_status: string | null
          extension_days: number | null
          id: string | null
          insurance_amount: number | null
          new_end_date: string | null
          outstanding_amount: number | null
          paid_amount: number | null
          paid_at: string | null
          previous_end_date: string | null
          refunded_amount: number | null
          rental_amount: number | null
          rental_id: string | null
          requested_at: string | null
          sequence_number: number | null
          service_fee_amount: number | null
          status: string | null
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          tax_amount: number | null
          tenant_id: string | null
          total_amount: number | null
          updated_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rental_extensions_bonzah_policy_id_fkey"
            columns: ["bonzah_policy_id"]
            isOneToOne: false
            referencedRelation: "bonzah_insurance_policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extensions_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extensions_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_extensions_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "rental_extensions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rental_extensions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rental_extensions_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      square_connections_public: {
        Row: {
          business_name: string | null
          connected_at: string | null
          disconnected_at: string | null
          id: string | null
          last_error: string | null
          location_currency: string | null
          location_id: string | null
          merchant_id: string | null
          refresh_failure_count: number | null
          scopes: string[] | null
          square_mode: string | null
          status: string | null
          tenant_id: string | null
          token_expires_at: string | null
        }
        Insert: {
          business_name?: string | null
          connected_at?: string | null
          disconnected_at?: string | null
          id?: string | null
          last_error?: string | null
          location_currency?: string | null
          location_id?: string | null
          merchant_id?: string | null
          refresh_failure_count?: number | null
          scopes?: string[] | null
          square_mode?: string | null
          status?: string | null
          tenant_id?: string | null
          token_expires_at?: string | null
        }
        Update: {
          business_name?: string | null
          connected_at?: string | null
          disconnected_at?: string | null
          id?: string | null
          last_error?: string | null
          location_currency?: string | null
          location_id?: string | null
          merchant_id?: string | null
          refresh_failure_count?: number | null
          scopes?: string[] | null
          square_mode?: string | null
          status?: string | null
          tenant_id?: string | null
          token_expires_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "square_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "square_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "square_connections_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      turo_bridge_runs: {
        Row: {
          completeness: string | null
          created_at: string | null
          degraded: boolean | null
          degraded_reason: string | null
          feed_reported_total: number | null
          finished_at: string | null
          id: string | null
          is_authoritative: boolean | null
          job_kind: string | null
          observed_complete: boolean | null
          observed_from: string | null
          observed_to: string | null
          observed_turo_vehicle_ids: string[] | null
          page_count: number | null
          pagination_exhausted: boolean | null
          parsed_count: number | null
          progress_denominator: number | null
          raw_item_count: number | null
          reader_outcome: string | null
          records_ingested: number | null
          records_seen: number | null
          source: string | null
          started_at: string | null
          state: string | null
          tenant_id: string | null
          token_id: string | null
          turo_account_ref: string | null
        }
        Insert: {
          completeness?: string | null
          created_at?: string | null
          degraded?: boolean | null
          degraded_reason?: string | null
          feed_reported_total?: number | null
          finished_at?: string | null
          id?: string | null
          is_authoritative?: boolean | null
          job_kind?: string | null
          observed_complete?: boolean | null
          observed_from?: string | null
          observed_to?: string | null
          observed_turo_vehicle_ids?: string[] | null
          page_count?: number | null
          pagination_exhausted?: boolean | null
          parsed_count?: number | null
          progress_denominator?: number | null
          raw_item_count?: number | null
          reader_outcome?: string | null
          records_ingested?: number | null
          records_seen?: number | null
          source?: string | null
          started_at?: string | null
          state?: string | null
          tenant_id?: string | null
          token_id?: string | null
          turo_account_ref?: string | null
        }
        Update: {
          completeness?: string | null
          created_at?: string | null
          degraded?: boolean | null
          degraded_reason?: string | null
          feed_reported_total?: number | null
          finished_at?: string | null
          id?: string | null
          is_authoritative?: boolean | null
          job_kind?: string | null
          observed_complete?: boolean | null
          observed_from?: string | null
          observed_to?: string | null
          observed_turo_vehicle_ids?: string[] | null
          page_count?: number | null
          pagination_exhausted?: boolean | null
          parsed_count?: number | null
          progress_denominator?: number | null
          raw_item_count?: number | null
          reader_outcome?: string | null
          records_ingested?: number | null
          records_seen?: number | null
          source?: string | null
          started_at?: string | null
          state?: string | null
          tenant_id?: string | null
          token_id?: string | null
          turo_account_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "turo_sync_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turo_sync_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_sync_jobs_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "turo_sync_jobs_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "turo_bridge_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      v_customer_credit: {
        Row: {
          credit_available: number | null
          customer_id: string | null
        }
        Insert: {
          credit_available?: never
          customer_id?: string | null
        }
        Update: {
          credit_available?: never
          customer_id?: string | null
        }
        Relationships: []
      }
      v_global_blacklist_details: {
        Row: {
          blocked_tenant_count: number | null
          blocking_tenants: Json | null
          created_at: string | null
          email: string | null
          first_blocked_at: string | null
          id: string | null
          is_whitelisted: boolean | null
          last_blocked_at: string | null
          whitelist_reason: string | null
          whitelisted_at: string | null
          whitelisted_by: string | null
        }
        Relationships: [
          {
            foreignKeyName: "global_blacklist_whitelisted_by_fkey"
            columns: ["whitelisted_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "global_blacklist_whitelisted_by_fkey"
            columns: ["whitelisted_by"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
        ]
      }
      v_latest_tenant_health: {
        Row: {
          acknowledged_at: string | null
          activity_change_percent: number | null
          assigned_to: string | null
          baseline_count: number | null
          baseline_period_end: string | null
          baseline_period_start: string | null
          company_name: string | null
          confidence: string | null
          contacted_at: string | null
          current_count: number | null
          current_period_end: string | null
          current_period_start: string | null
          data_quality_details: Json | null
          evaluated_at: string | null
          health_score: number | null
          incident_id: string | null
          incident_reason: string | null
          incident_state: string | null
          last_activity_at: string | null
          last_login_at: string | null
          last_notified_at: string | null
          notes: string | null
          resolved_at: string | null
          risk_since: string | null
          settings_version: number | null
          slug: string | null
          snapshot_id: string | null
          snoozed_until: string | null
          status: string | null
          subscription_cancel_at: string | null
          subscription_plan: string | null
          subscription_status: string | null
          tenant_id: string | null
          tenant_status: string | null
          tenant_type: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tenant_health_incidents_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_health_incidents_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "v_welcome_pack_readership"
            referencedColumns: ["app_user_id"]
          },
          {
            foreignKeyName: "tenant_health_snapshots_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "tenant_health_incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_health_snapshots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tenant_health_snapshots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "tenant_health_snapshots_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      v_payment_remaining: {
        Row: {
          customer_id: string | null
          payment_id: string | null
          remaining: number | null
          rental_id: string | null
        }
        Insert: {
          customer_id?: string | null
          payment_id?: string | null
          remaining?: never
          rental_id?: string | null
        }
        Update: {
          customer_id?: string | null
          payment_id?: string | null
          remaining?: never
          rental_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
        ]
      }
      v_rental_credit: {
        Row: {
          credit_available: number | null
          rental_id: string | null
        }
        Insert: {
          credit_available?: never
          rental_id?: string | null
        }
        Update: {
          credit_available?: never
          rental_id?: string | null
        }
        Relationships: []
      }
      v_tenant_onboarding_status: {
        Row: {
          admin_name: string | null
          bonzah_auto: boolean | null
          bonzah_done: boolean | null
          bonzah_form_status: string | null
          bonzah_form_submitted: boolean | null
          bonzah_override: boolean | null
          branding_auto: boolean | null
          branding_done: boolean | null
          branding_override: boolean | null
          brandon_sent: boolean | null
          brandon_sent_at: string | null
          company_name: string | null
          contact_email: string | null
          created_at: string | null
          excluded: boolean | null
          notes: string | null
          slug: string | null
          subscription_auto: boolean | null
          subscription_done: boolean | null
          subscription_override: boolean | null
          tenant_id: string | null
        }
        Relationships: []
      }
      v_tenant_readiness: {
        Row: {
          boldsign_has_live_brand: boolean | null
          boldsign_mode: string | null
          boldsign_ready: boolean | null
          bonzah_enabled: boolean | null
          bonzah_mode: string | null
          bonzah_ready: boolean | null
          company_name: string | null
          issue_count: number | null
          overall_ready: boolean | null
          payment_provider: string | null
          payments_ready: boolean | null
          slug: string | null
          square_ready: boolean | null
          status: string | null
          stripe_account_status: string | null
          stripe_mode: string | null
          stripe_onboarding_complete: boolean | null
          stripe_ready: boolean | null
          subscription_plan: string | null
          subscription_ready: boolean | null
          subscription_status: string | null
          subscription_stripe_mode: string | null
          tenant_id: string | null
          tenant_type: string | null
        }
        Relationships: []
      }
      v_welcome_pack_readership: {
        Row: {
          app_user_id: string | null
          company_name: string | null
          completed: boolean | null
          completed_at: string | null
          completed_version: number | null
          email: string | null
          last_read_at: string | null
          name: string | null
          role: string | null
          sections_read: number | null
          tenant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "app_users_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      vehicle_pnl_rollup: {
        Row: {
          cost_acquisition: number | null
          cost_finance: number | null
          cost_fines: number | null
          cost_other: number | null
          cost_service: number | null
          cost_total: number | null
          entry_date: string | null
          make: string | null
          model: string | null
          reg: string | null
          revenue_initial_fees: number | null
          revenue_other: number | null
          revenue_rental: number | null
          vehicle_id: string | null
        }
        Relationships: []
      }
      view_aging_receivables: {
        Row: {
          bucket_0_30: number | null
          bucket_31_60: number | null
          bucket_61_90: number | null
          bucket_90_plus: number | null
          customer_id: string | null
          customer_name: string | null
          tenant_id: string | null
          total_due: number | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      view_customer_statements: {
        Row: {
          amount: number | null
          category: string | null
          customer_email: string | null
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          description: string | null
          due_date: string | null
          entry_date: string | null
          entry_id: string | null
          remaining_amount: number | null
          rental_id: string | null
          running_balance: number | null
          tenant_id: string | null
          transaction_amount: number | null
          type: string | null
          vehicle_id: string | null
          vehicle_make: string | null
          vehicle_model: string | null
          vehicle_reg: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "customers_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "ledger_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "ledger_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "ledger_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "ledger_entries_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "ledger_entries_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "ledger_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "ledger_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "ledger_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "ledger_entries_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      view_fines_export: {
        Row: {
          amount: number | null
          appeal_status: string | null
          customer_email: string | null
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          due_date: string | null
          fine_id: string | null
          issue_date: string | null
          liability: string | null
          notes: string | null
          reference_no: string | null
          remaining_amount: number | null
          status: string | null
          tenant_id: string | null
          type: string | null
          vehicle_id: string | null
          vehicle_make: string | null
          vehicle_model: string | null
          vehicle_reg: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "fines_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      view_owner_revenue: {
        Row: {
          owner_id: string | null
          paid_amount: number | null
          payment_id: string | null
          rental_id: string | null
          revenue_date: string | null
          tenant_id: string | null
          vehicle_id: string | null
          vehicle_reg: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "ledger_entries_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "vehicles_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "vehicle_owners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      view_payments_export: {
        Row: {
          allocations_json: Json | null
          amount: number | null
          applied_amount: number | null
          customer_email: string | null
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          method: string | null
          payment_date: string | null
          payment_id: string | null
          payment_type: string | null
          rental_id: string | null
          tenant_id: string | null
          unapplied_amount: number | null
          vehicle_id: string | null
          vehicle_make: string | null
          vehicle_model: string | null
          vehicle_reg: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "payments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "rentals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "v_rental_credit"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "payments_rental_id_fkey"
            columns: ["rental_id"]
            isOneToOne: false
            referencedRelation: "view_rentals_export"
            referencedColumns: ["rental_id"]
          },
          {
            foreignKeyName: "payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "payments_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "payments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "payments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "payments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "payments_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
      view_pl_by_vehicle: {
        Row: {
          cost_acquisition: number | null
          cost_finance: number | null
          cost_fines: number | null
          cost_other: number | null
          cost_service: number | null
          make_model: string | null
          net_profit: number | null
          revenue_fees: number | null
          revenue_other: number | null
          revenue_rental: number | null
          tenant_id: string | null
          total_costs: number | null
          total_revenue: number | null
          vehicle_id: string | null
          vehicle_reg: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "vehicles_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      view_pl_consolidated: {
        Row: {
          cost_acquisition: number | null
          cost_finance: number | null
          cost_fines: number | null
          cost_other: number | null
          cost_service: number | null
          net_profit: number | null
          revenue_fees: number | null
          revenue_other: number | null
          revenue_rental: number | null
          tenant_id: string | null
          total_costs: number | null
          total_revenue: number | null
          view_type: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pnl_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pnl_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "pnl_entries_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
        ]
      }
      view_rentals_export: {
        Row: {
          balance: number | null
          customer_id: string | null
          customer_name: string | null
          end_date: string | null
          initial_fee_amount: number | null
          monthly_amount: number | null
          rental_id: string | null
          schedule: string | null
          start_date: string | null
          status: string | null
          tenant_id: string | null
          vehicle_id: string | null
          vehicle_reg: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rentals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "v_customer_credit"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rentals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_aging_receivables"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rentals_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["customer_id"]
          },
          {
            foreignKeyName: "rentals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_onboarding_status"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rentals_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "v_tenant_readiness"
            referencedColumns: ["tenant_id"]
          },
          {
            foreignKeyName: "rentals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicle_pnl_rollup"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rentals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rentals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_fines_export"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rentals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_owner_revenue"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "rentals_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "view_pl_by_vehicle"
            referencedColumns: ["vehicle_id"]
          },
        ]
      }
    }
    Functions: {
      accounting_clear_tokens: {
        Args: {
          p_new_status?: Database["public"]["Enums"]["accounting_connection_status"]
          p_provider: Database["public"]["Enums"]["accounting_provider"]
          p_tenant_id: string
        }
        Returns: undefined
      }
      accounting_get_tokens: {
        Args: {
          p_provider: Database["public"]["Enums"]["accounting_provider"]
          p_tenant_id: string
        }
        Returns: {
          access_token: string
          connection_id: string
          expires_at: string
          external_org_id: string
          external_region: string
          refresh_token: string
        }[]
      }
      accounting_oauth_state_reap: { Args: never; Returns: number }
      accounting_store_tokens: {
        Args: {
          p_access_token: string
          p_connected_by?: string
          p_expires_at: string
          p_external_org_id: string
          p_external_org_name?: string
          p_external_region?: string
          p_provider: Database["public"]["Enums"]["accounting_provider"]
          p_refresh_token: string
          p_tenant_id: string
        }
        Returns: string
      }
      add_credits:
        | {
            Args: {
              p_amount: number
              p_category?: string
              p_description?: string
              p_package_id?: string
              p_performed_by?: string
              p_stripe_payment_id?: string
              p_tenant_id: string
              p_type: Database["public"]["Enums"]["credit_transaction_type"]
            }
            Returns: Json
          }
        | {
            Args: {
              p_amount: number
              p_category?: string
              p_description?: string
              p_is_test_mode?: boolean
              p_package_id?: string
              p_performed_by?: string
              p_stripe_payment_id?: string
              p_tenant_id: string
              p_type: Database["public"]["Enums"]["credit_transaction_type"]
            }
            Returns: Json
          }
      admin_find_auth_user_by_email: {
        Args: { p_email: string }
        Returns: {
          email: string
          id: string
        }[]
      }
      admin_revoke_user_sessions: {
        Args: { p_user_ids: string[] }
        Returns: number
      }
      app_login: {
        Args: { p_password: string; p_username: string }
        Returns: {
          id: string
          require_password_change: boolean
          role: string
          username: string
        }[]
      }
      apply_payment: { Args: { payment_id: string }; Returns: undefined }
      apply_payment_fully: {
        Args: { p_payment_id: string }
        Returns: undefined
      }
      apply_payments_to_charges: {
        Args: { p_rental_id?: string }
        Returns: undefined
      }
      apply_strategy_call_booking_event: {
        Args: {
          p_booking_timezone: string
          p_cancel_url: string
          p_contact_request_id: string
          p_external_booking_id: string
          p_external_calendar_id: string
          p_external_contact_id: string
          p_meeting_url: string
          p_provider_event_at: string
          p_provider_event_id: string
          p_reschedule_url: string
          p_scheduled_end_at: string
          p_scheduled_start_at: string
          p_session_id: string
          p_status: string
        }
        Returns: {
          booking_created: boolean
          booking_id: string
          booking_status: string
          event_applied: boolean
          event_disposition: string
          schedule_changed: boolean
        }[]
      }
      approve_booking_payment: {
        Args: { p_approved_by: string; p_payment_id: string }
        Returns: Json
      }
      approve_payment: {
        Args: { p_approved_by: string; p_payment_id: string }
        Returns: Json
      }
      attach_payments_to_rentals: { Args: never; Returns: undefined }
      backfill_missing_sync_rows: {
        Args: {
          p_provider: Database["public"]["Enums"]["accounting_provider"]
          p_since?: string
          p_tenant_id: string
        }
        Returns: number
      }
      backfill_payment_rental_ids: {
        Args: never
        Returns: {
          payments_skipped: number
          payments_updated: number
        }[]
      }
      backfill_rental_charges_first_month_only: {
        Args: never
        Returns: undefined
      }
      backfill_rental_charges_full: { Args: never; Returns: undefined }
      block_customer: {
        Args: { p_blocked_by?: string; p_customer_id: string; p_reason: string }
        Returns: Json
      }
      calculate_owner_owed: {
        Args: { p_from_date: string; p_owner_id: string; p_to_date: string }
        Returns: {
          commission_amount: number
          commission_type: string
          commission_value: number
          flat_fee_period: string
          net_to_owner: number
          paid_revenue: number
          rental_count: number
          vehicle_id: string
          vehicle_reg: string
        }[]
      }
      calculate_vehicle_book_cost: {
        Args: { p_vehicle_id: string }
        Returns: number
      }
      cancel_installment_plan: {
        Args: { p_plan_id: string; p_reason?: string }
        Returns: boolean
      }
      check_and_update_global_blacklist: {
        Args: { p_email: string }
        Returns: boolean
      }
      check_policy_overlap: {
        Args: {
          p_customer_id: string
          p_expiry_date: string
          p_policy_id?: string
          p_start_date: string
          p_vehicle_id: string
        }
        Returns: {
          overlapping_expiry_date: string
          overlapping_policy_id: string
          overlapping_policy_number: string
          overlapping_start_date: string
        }[]
      }
      complete_vehicle_maintenance_job: {
        Args: {
          p_cost?: number
          p_description?: string
          p_job_id: string
          p_mileage?: number
          p_service_date?: string
        }
        Returns: Json
      }
      create_installment_plan:
        | {
            Args: {
              p_customer_id: string
              p_number_of_installments: number
              p_plan_type: string
              p_rental_id: string
              p_start_date?: string
              p_stripe_customer_id?: string
              p_tenant_id: string
              p_total_installable_amount: number
              p_upfront_amount?: number
            }
            Returns: string
          }
        | {
            Args: {
              p_customer_id: string
              p_number_of_installments: number
              p_plan_type: string
              p_rental_id: string
              p_start_date: string
              p_stripe_customer_id?: string
              p_stripe_payment_method_id?: string
              p_tenant_id: string
              p_total_installable_amount: number
              p_upfront_amount: number
            }
            Returns: string
          }
      create_strategy_call_session: {
        Args: {
          p_budget: string
          p_contact_name: string
          p_current_platform: string
          p_email: string
          p_expires_at: string
          p_fleet_size: string
          p_main_booking_source: string
          p_phone: string
          p_readiness: string
          p_submission_rate_key: string
          p_token_hash: string
        }
        Returns: {
          contact_request_id: string
          session_id: string
        }[]
      }
      deduct_credits: {
        Args: {
          p_category: string
          p_description?: string
          p_is_test_mode?: boolean
          p_reference_id?: string
          p_reference_type?: string
          p_tenant_id: string
        }
        Returns: Json
      }
      delete_rental_cascade: {
        Args: { rental_uuid: string }
        Returns: undefined
      }
      dispose_vehicle: {
        Args: {
          p_buyer?: string
          p_disposal_date: string
          p_notes?: string
          p_sale_proceeds: number
          p_vehicle_id: string
        }
        Returns: Json
      }
      enqueue_financial_event: {
        Args: {
          p_amount_cents: number
          p_currency: string
          p_customer_id?: string
          p_description?: string
          p_event_type: Database["public"]["Enums"]["financial_event_type"]
          p_metadata?: Json
          p_occurred_at?: string
          p_rental_id?: string
          p_source_id?: string
          p_source_table?: string
          p_tax_cents?: number
          p_tenant_id: string
          p_vehicle_id?: string
        }
        Returns: string
      }
      evaluate_fleet_health: { Args: { p_tenant_id?: string }; Returns: number }
      evaluate_tenant_health: {
        Args: { p_evaluated_at?: string; p_force?: boolean; p_trigger?: string }
        Returns: Json
      }
      evaluate_vehicle_health: {
        Args: { p_vehicle_id: string }
        Returns: undefined
      }
      exec_sql: { Args: { query: string }; Returns: undefined }
      finalize_credit_covered_extension: {
        Args: { p_extension_id: string }
        Returns: boolean
      }
      finalize_rental_extension: {
        Args: { p_extension_id: string; p_payment_id: string }
        Returns: {
          out_end_date_updated: boolean
          out_extension_id: string
          out_new_end_date: string
          out_previous_end_date: string
          out_rental_id: string
          out_status: string
        }[]
      }
      find_autoextend_reconcile_candidates: {
        Args: { p_only_rental_id?: string }
        Returns: {
          charge_count: number
          current_end_date: string
          new_end_date: string
          paying_payment_id: string
          pending_ext_id: string
          rental_id: string
        }[]
      }
      fine_void_charge: { Args: { f_id: string }; Returns: undefined }
      fleet_health_gate: { Args: { p_vehicle_id: string }; Returns: boolean }
      generate_daily_reminders: { Args: never; Returns: undefined }
      generate_first_charge_for_rental: {
        Args: { rental_id_param: string }
        Returns: undefined
      }
      generate_monthly_charges: {
        Args: { rental_id: string }
        Returns: undefined
      }
      generate_next_invoice_number: { Args: never; Returns: string }
      generate_next_rental_charge: {
        Args: { r_id: string }
        Returns: undefined
      }
      generate_rental_charges: { Args: { r_id: string }; Returns: undefined }
      get_chat_history: {
        Args: {
          p_conversation_id: string
          p_limit?: number
          p_tenant_id: string
        }
        Returns: {
          chart_data: Json
          content: string
          created_at: string
          id: number
          role: string
          sources: Json
        }[]
      }
      get_current_user_role: { Args: never; Returns: string }
      get_customer_balance_with_status: {
        Args: { customer_id_param: string }
        Returns: {
          balance: number
          status: string
          total_charges: number
          total_payments: number
        }[]
      }
      get_customer_credit: {
        Args: { customer_id_param: string }
        Returns: number
      }
      get_customer_net_position: {
        Args: { customer_id_param: string }
        Returns: number
      }
      get_customer_rag_context:
        | { Args: { p_customer_id: string }; Returns: Json }
        | {
            Args: { p_customer_id: string; p_tenant_id: string }
            Returns: Json
          }
      get_customer_statement: {
        Args: { p_customer_id: string; p_from_date: string; p_to_date: string }
        Returns: {
          credit: number
          debit: number
          description: string
          rental_id: string
          running_balance: number
          transaction_date: string
          type: string
          vehicle_reg: string
        }[]
      }
      get_due_installments: {
        Args: { p_process_date?: string }
        Returns: {
          amount: number
          customer_id: string
          due_date: string
          id: string
          installment_number: number
          installment_plan_id: string
          rental_id: string
          stripe_customer_id: string
          stripe_payment_method_id: string
          tenant_id: string
        }[]
      }
      get_effective_tenant_id: { Args: never; Returns: string }
      get_expiring_bookings: {
        Args: never
        Returns: {
          amount: number
          customer_name: string
          days_remaining: number
          payment_id: string
          rental_id: string
          vehicle_reg: string
        }[]
      }
      get_fleet_health_metrics: { Args: { p_tenant_id: string }; Returns: Json }
      get_health_score_dashboard: {
        Args: { p_history_days?: number }
        Returns: Json
      }
      get_installment_plan_summary: {
        Args: { p_rental_id: string }
        Returns: Json
      }
      get_installments_for_reminder: {
        Args: never
        Returns: {
          amount: number
          customer_email: string
          customer_id: string
          customer_name: string
          customer_phone: string
          due_date: string
          installment_id: string
          installment_number: number
          plan_id: string
          rental_id: string
          rental_number: string
          tenant_id: string
          vehicle_make: string
          vehicle_model: string
          vehicle_reg: string
        }[]
      }
      get_installments_for_retry: {
        Args: { p_process_date?: string }
        Returns: {
          amount: number
          customer_id: string
          due_date: string
          failure_count: number
          id: string
          installment_number: number
          installment_plan_id: string
          last_attempted_at: string
          max_retry_attempts: number
          rental_id: string
          retry_interval_days: number
          stripe_customer_id: string
          stripe_payment_method_id: string
          tenant_id: string
        }[]
      }
      get_payment_remaining: {
        Args: { payment_id_param: string }
        Returns: number
      }
      get_pending_bookings_count: { Args: never; Returns: number }
      get_pending_charges_for_reminders: {
        Args: never
        Returns: {
          amount: number
          charge_id: string
          charge_type: string
          customer_balance: number
          customer_email: string
          customer_id: string
          customer_name: string
          customer_phone: string
          days_overdue: number
          days_until_due: number
          due_date: string
          remaining_amount: number
          rental_id: string
          vehicle_id: string
          vehicle_reg: string
          whatsapp_opt_in: boolean
        }[]
      }
      get_pending_payments_count: { Args: never; Returns: number }
      get_pending_rental_requests: {
        Args: { p_tenant_id: string }
        Returns: Json
      }
      get_rag_metrics: { Args: { p_tenant_id: string }; Returns: Json }
      get_refunds_due_today: {
        Args: never
        Returns: {
          customer_email: string
          customer_id: string
          customer_name: string
          payment_amount: number
          payment_id: string
          refund_amount: number
          refund_reason: string
          rental_id: string
          stripe_payment_intent_id: string
        }[]
      }
      get_rental_credit: { Args: { rental_id_param: string }; Returns: number }
      get_rental_insurance_documents: {
        Args: { p_rental_id: string }
        Returns: {
          ai_confidence_score: number
          ai_extracted_data: Json
          ai_scan_status: string
          ai_validation_score: number
          document_name: string
          file_url: string
          id: string
          uploaded_at: string
        }[]
      }
      get_tenant_health_activity: {
        Args: { p_anchor?: string; p_period_days?: number; p_tenant_id: string }
        Returns: Json
      }
      get_user_role: { Args: { user_id: string }; Returns: string }
      get_user_tenant_id: { Args: never; Returns: string }
      has_any_role: {
        Args: { _roles: string[]; _user_id: string }
        Returns: boolean
      }
      has_role: { Args: { _role: string; _user_id: string }; Returns: boolean }
      has_upfront_finance_entry: { Args: { v_id: string }; Returns: boolean }
      hash_password: { Args: { password: string }; Returns: string }
      increment_payg_reminder_count: {
        Args: { p_last_sent_at: string; p_rental_id: string }
        Returns: undefined
      }
      installment_settle_invoice: {
        Args: { p_installment_id: string; p_payment_id: string }
        Returns: undefined
      }
      is_bonzah_partner: { Args: never; Returns: boolean }
      is_bonzah_partner_for: { Args: { p_tenant_id: string }; Returns: boolean }
      is_current_user_admin: { Args: never; Returns: boolean }
      is_global_master_admin: { Args: never; Returns: boolean }
      is_globally_blacklisted: { Args: { p_email: string }; Returns: boolean }
      is_identity_blocked: {
        Args: { p_identity_number: string }
        Returns: {
          block_reason: string
          identity_type: string
          is_blocked: boolean
        }[]
      }
      is_identity_blocked_for_tenant: {
        Args: { p_identity_number: string; p_tenant_id: string }
        Returns: {
          block_reason: string
          identity_type: string
          is_blocked: boolean
        }[]
      }
      is_portal_staff: { Args: never; Returns: boolean }
      is_portal_user: { Args: never; Returns: boolean }
      is_primary_super_admin: { Args: never; Returns: boolean }
      is_sales_agent: { Args: never; Returns: boolean }
      is_super_admin: { Args: never; Returns: boolean }
      mark_installment_failed: {
        Args: {
          p_failure_reason: string
          p_installment_id: string
          p_stripe_payment_intent_id?: string
        }
        Returns: boolean
      }
      mark_installment_paid: {
        Args: {
          p_installment_id: string
          p_ledger_entry_id?: string
          p_payment_id?: string
          p_stripe_charge_id?: string
          p_stripe_payment_intent_id?: string
        }
        Returns: boolean
      }
      mark_overdue_installments: { Args: never; Returns: undefined }
      match_documents: {
        Args: {
          filter_tables?: string[]
          match_count?: number
          match_threshold?: number
          p_tenant_id: string
          query_embedding: string
        }
        Returns: {
          content: string
          id: number
          metadata: Json
          similarity: number
          source_id: string
          source_table: string
        }[]
      }
      notify_automation_event: {
        Args: {
          p_entity_id: string
          p_entity_type: string
          p_event_type: string
          p_payload?: Json
          p_tenant_id: string
        }
        Returns: undefined
      }
      payg_settle_invoice: {
        Args: { p_accrual_id: string; p_payment_id: string }
        Returns: undefined
      }
      payment_apply_fifo: { Args: { p_id: string }; Returns: undefined }
      payment_apply_fifo_v2: { Args: { p_id: string }; Returns: undefined }
      payment_auto_apply_due_credit: { Args: never; Returns: undefined }
      platform_verify_secret: { Args: { p_secret: string }; Returns: boolean }
      pnl_post_acquisition: { Args: { v_id: string }; Returns: undefined }
      preview_maintenance_conflicts: {
        Args: { p_end: string; p_start: string; p_vehicle_id: string }
        Returns: {
          customer_name: string
          end_date: string
          monthly_amount: number
          payment_status: string
          rental_id: string
          rental_number: string
          start_date: string
          status: string
        }[]
      }
      preview_tenant_health_settings: {
        Args: {
          p_evaluated_at?: string
          p_include_test_tenants?: boolean
          p_minimum_baseline_events: number
          p_new_tenant_grace_days: number
          p_period_days: number
          p_threshold_percent: number
        }
        Returns: Json
      }
      process_accounting_sync_claim_batch: {
        Args: { p_batch_size?: number; p_claim_timeout_minutes?: number }
        Returns: {
          amount_cents: number
          attempts: number
          currency: string
          customer_id: string
          description: string
          event_type: string
          external_invoice_id: string
          financial_event_id: string
          id: string
          metadata: Json
          occurred_at: string
          provider: Database["public"]["Enums"]["accounting_provider"]
          rental_id: string
          state: Database["public"]["Enums"]["sync_state"]
          sync_id: string
          tax_cents: number
          tenant_id: string
          vehicle_id: string
        }[]
      }
      process_payment_transaction:
        | { Args: { p_payment_id: string }; Returns: Json }
        | {
            Args: {
              p_amount: number
              p_customer_id: string
              p_payment_date: string
              p_payment_id: string
              p_payment_type: string
              p_rental_id: string
              p_vehicle_id: string
            }
            Returns: Json
          }
      reapply_all_payments: { Args: never; Returns: undefined }
      reapply_all_payments_v2: {
        Args: never
        Returns: {
          customers_affected: number
          payments_processed: number
          total_credit_applied: number
        }[]
      }
      recalculate_insurance_status: {
        Args: never
        Returns: {
          expired_policies: number
          expiring_soon_policies: number
          updated_policies: number
        }[]
      }
      recalculate_vehicle_pl: {
        Args: { p_vehicle_id: string }
        Returns: undefined
      }
      reclassify_expense_pnl: {
        Args: { p_bucket: string; p_category: string; p_tenant_id: string }
        Returns: number
      }
      record_installment_notification: {
        Args: {
          p_installment_id: string
          p_notification_type: string
          p_sent_at?: string
        }
        Returns: undefined
      }
      record_payment: {
        Args: {
          p_amount: number
          p_customer: string
          p_method: string
          p_payment_date: string
          p_rental: string
          p_type: string
          p_vehicle: string
        }
        Returns: string
      }
      record_strategy_call_funnel_event: {
        Args: {
          p_booking_id: string
          p_content_version: string
          p_dedupe_key: string
          p_event_name: string
          p_metadata: Json
          p_position_seconds: number
          p_progress_percent: number
          p_rate_limit_key: string
          p_session_id: string
          p_video_slug: string
        }
        Returns: string
      }
      reject_booking_payment: {
        Args: { p_payment_id: string; p_reason: string; p_rejected_by: string }
        Returns: Json
      }
      reject_payment: {
        Args: { p_payment_id: string; p_reason: string; p_rejected_by: string }
        Returns: Json
      }
      release_rental_sync_lock: {
        Args: {
          p_provider: string
          p_rental_id: string
          p_tenant_id: string
          p_worker_id: string
        }
        Returns: undefined
      }
      rental_create_charge: {
        Args: { amt: number; due: string; r_id: string }
        Returns: string
      }
      reverse_extension_credit: {
        Args: { p_extension_id: string }
        Returns: undefined
      }
      schedule_vehicle_maintenance: {
        Args: {
          p_category?: string
          p_end: string
          p_force?: boolean
          p_notes?: string
          p_priority?: string
          p_reason_code?: string
          p_rule_id?: string
          p_service_type?: string
          p_start: string
          p_title: string
          p_vehicle_id: string
          p_vendor?: string
        }
        Returns: Json
      }
      seed_default_accounting_mappings: {
        Args: {
          p_provider: Database["public"]["Enums"]["accounting_provider"]
          p_tenant_id: string
        }
        Returns: number
      }
      seed_default_lead_templates: {
        Args: { p_tenant_id: string }
        Returns: undefined
      }
      session_is_active: {
        Args: { p_session_id: string; p_user_id: string }
        Returns: boolean
      }
      set_vehicle_status: {
        Args: {
          p_expect_in?: string[]
          p_reason?: string
          p_source?: string
          p_to_status: string
          p_vehicle_id: string
        }
        Returns: string
      }
      settle_subscription_link: {
        Args: {
          p_link_id: string
          p_paid_at?: string
          p_source: string
          p_stripe_subscription_id: string
        }
        Returns: boolean
      }
      square_clear_tokens: {
        Args: {
          p_error?: string
          p_new_status?: string
          p_square_mode?: string
          p_tenant_id: string
        }
        Returns: undefined
      }
      square_get_tokens: {
        Args: { p_square_mode?: string; p_tenant_id: string }
        Returns: {
          access_token: string
          location_currency: string
          location_id: string
          merchant_id: string
          refresh_token: string
          scopes: string[]
          square_mode: string
          status: string
          token_expires_at: string
        }[]
      }
      square_store_tokens: {
        Args: {
          p_access_token: string
          p_business_name?: string
          p_connected_by?: string
          p_expires_at: string
          p_location_currency?: string
          p_location_id?: string
          p_merchant_id: string
          p_refresh_token: string
          p_scopes?: string[]
          p_square_mode: string
          p_tenant_id: string
        }
        Returns: string
      }
      swap_rental_vehicle: {
        Args: {
          p_block_old_end?: string
          p_block_old_start?: string
          p_new_vehicle_id: string
          p_reason?: string
          p_rental_id: string
        }
        Returns: Json
      }
      sync_vehicle_maintenance_status: { Args: never; Returns: number }
      tenant_api_key_rate_limited: {
        Args: { p_key_id: string; p_limit: number; p_window_seconds?: number }
        Returns: boolean
      }
      tesla_clear_tokens: { Args: { p_tenant_id: string }; Returns: undefined }
      tesla_get_tokens: {
        Args: { p_tenant_id: string }
        Returns: {
          access_token: string
          expires_at: string
          refresh_token: string
        }[]
      }
      tesla_store_tokens: {
        Args: {
          p_access_token: string
          p_expires_at: string
          p_refresh_token: string
          p_tenant_id: string
        }
        Returns: undefined
      }
      touch_feedback_prompted_at: { Args: never; Returns: undefined }
      trax_price_suggest: {
        Args: {
          p_make?: string
          p_model?: string
          p_tier?: string
          p_vehicle_id?: string
          p_year?: number
        }
        Returns: Json
      }
      try_acquire_rental_sync_lock: {
        Args: {
          p_provider: string
          p_rental_id: string
          p_tenant_id: string
          p_ttl_seconds?: number
          p_worker_id: string
        }
        Returns: boolean
      }
      turo_norm_label: { Args: { p_label: string }; Returns: string }
      turo_promotion_guards: { Args: never; Returns: Json }
      turo_reap_stale_sync_jobs: {
        Args: { p_stale_after?: string }
        Returns: number
      }
      turo_release_block: {
        Args: { p_block_id: string; p_job_id: string }
        Returns: boolean
      }
      unblock_customer: { Args: { p_customer_id: string }; Returns: Json }
      undo_vehicle_disposal: { Args: { p_vehicle_id: string }; Returns: Json }
      update_customer_balance: {
        Args: { customer_id: string }
        Returns: undefined
      }
      update_health_score_config: {
        Args: {
          p_enabled: boolean
          p_expected_version: number
          p_include_test_tenants: boolean
          p_minimum_baseline_events: number
          p_new_tenant_grace_days: number
          p_period_days: number
          p_recipient_emails: string[]
          p_recovery_notifications_enabled: boolean
          p_repeat_alert_after_days: number
          p_threshold_percent: number
        }
        Returns: Json
      }
      update_refund_status: {
        Args: {
          p_error_message?: string
          p_new_status: string
          p_payment_id: string
          p_stripe_refund_id?: string
        }
        Returns: undefined
      }
      update_vehicle_last_service: {
        Args: { p_vehicle_id: string }
        Returns: undefined
      }
      upsert_plate_pnl_entry: {
        Args: {
          p_cost: number
          p_created_at: string
          p_order_date: string
          p_plate_id: string
          p_vehicle_id: string
        }
        Returns: undefined
      }
      upsert_service_pnl_entry: {
        Args: {
          p_cost: number
          p_service_date: string
          p_service_record_id: string
          p_vehicle_id: string
        }
        Returns: undefined
      }
      user_can_access_rental: {
        Args: { p_rental_id: string }
        Returns: boolean
      }
      vehicle_daily_burn: {
        Args: { p_vehicle_id: string; p_window_days?: number }
        Returns: number
      }
      verify_global_master_password: {
        Args: { p_email: string; p_password: string }
        Returns: boolean
      }
      customer_set_extension_request: {
        Args: { p_new_end_date: string | null; p_rental_id: string }
        Returns: boolean
      }
      public_extras_in_use: {
        Args: { p_tenant_id: string }
        Returns: {
          end_date: string
          extra_id: string
          quantity: number
          start_date: string
          status: string
        }[]
      }
      public_vehicle_rentals: {
        Args: { p_tenant_id: string }
        Returns: {
          end_date: string
          id: string
          pickup_time: string
          rental_number: string
          return_time: string
          start_date: string
          status: string
          vehicle_id: string
        }[]
      }
      verify_password: {
        Args: { provided_password: string; stored_hash: string }
        Returns: boolean
      }
    }
    Enums: {
      accounting_connection_status: "active" | "expired" | "revoked" | "error"
      accounting_provider: "xero" | "zoho"
      acquisition_type: "purchase" | "finance" | "lease"
      backfill_job_status:
        | "pending"
        | "running"
        | "completed"
        | "failed"
        | "cancelled"
      credit_transaction_type:
        | "purchase"
        | "usage"
        | "refund"
        | "gift"
        | "adjustment"
        | "auto_refill"
      customer_status: "active" | "inactive"
      customer_type: "individual" | "company"
      entry_type: "charge" | "payment" | "adjustment"
      expense_category:
        | "Repair"
        | "Service"
        | "Tyres"
        | "Valet"
        | "Accessory"
        | "Other"
      financial_event_status: "open" | "finalised" | "voided"
      financial_event_type:
        | "rental_charge"
        | "payment_receipt"
        | "deposit_capture"
        | "security_hold_release"
        | "insurance_charge"
        | "late_fee"
        | "mileage_charge"
        | "damage_charge"
        | "charging_cost"
        | "extension_charge"
        | "refund"
        | "discount"
        | "maintenance_expense"
        | "partner_payout"
      installment_collection_mode: "auto" | "manual"
      installment_invoice_status: "open" | "paid" | "superseded"
      installment_unit: "week" | "month"
      key_handover_type: "giving" | "receiving"
      ledger_status: "pending" | "applied"
      payment_status: "paid" | "due" | "overdue" | "void"
      payment_type: "initial_fee" | "monthly" | "fine" | "service" | "other"
      push_audience: "customer" | "staff" | "platform"
      push_delivery_status: "sent" | "failed" | "expired"
      push_platform: "ios" | "android" | "desktop" | "unknown"
      rental_status: "active" | "completed" | "cancelled"
      sync_state: "pending" | "syncing" | "synced" | "failed" | "skipped"
      vehicle_event_type:
        | "acquisition_created"
        | "acquisition_updated"
        | "rental_started"
        | "rental_ended"
        | "expense_added"
        | "expense_removed"
        | "fine_assigned"
        | "fine_closed"
        | "file_uploaded"
        | "file_deleted"
        | "disposal"
        | "service_added"
        | "service_updated"
        | "service_removed"
      vehicle_status: "available" | "rented" | "sold"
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
    Enums: {
      accounting_connection_status: ["active", "expired", "revoked", "error"],
      accounting_provider: ["xero", "zoho"],
      acquisition_type: ["purchase", "finance", "lease"],
      backfill_job_status: [
        "pending",
        "running",
        "completed",
        "failed",
        "cancelled",
      ],
      credit_transaction_type: [
        "purchase",
        "usage",
        "refund",
        "gift",
        "adjustment",
        "auto_refill",
      ],
      customer_status: ["active", "inactive"],
      customer_type: ["individual", "company"],
      entry_type: ["charge", "payment", "adjustment"],
      expense_category: [
        "Repair",
        "Service",
        "Tyres",
        "Valet",
        "Accessory",
        "Other",
      ],
      financial_event_status: ["open", "finalised", "voided"],
      financial_event_type: [
        "rental_charge",
        "payment_receipt",
        "deposit_capture",
        "security_hold_release",
        "insurance_charge",
        "late_fee",
        "mileage_charge",
        "damage_charge",
        "charging_cost",
        "extension_charge",
        "refund",
        "discount",
        "maintenance_expense",
        "partner_payout",
      ],
      installment_collection_mode: ["auto", "manual"],
      installment_invoice_status: ["open", "paid", "superseded"],
      installment_unit: ["week", "month"],
      key_handover_type: ["giving", "receiving"],
      ledger_status: ["pending", "applied"],
      payment_status: ["paid", "due", "overdue", "void"],
      payment_type: ["initial_fee", "monthly", "fine", "service", "other"],
      push_audience: ["customer", "staff", "platform"],
      push_delivery_status: ["sent", "failed", "expired"],
      push_platform: ["ios", "android", "desktop", "unknown"],
      rental_status: ["active", "completed", "cancelled"],
      sync_state: ["pending", "syncing", "synced", "failed", "skipped"],
      vehicle_event_type: [
        "acquisition_created",
        "acquisition_updated",
        "rental_started",
        "rental_ended",
        "expense_added",
        "expense_removed",
        "fine_assigned",
        "fine_closed",
        "file_uploaded",
        "file_deleted",
        "disposal",
        "service_added",
        "service_updated",
        "service_removed",
      ],
      vehicle_status: ["available", "rented", "sold"],
    },
  },
} as const
