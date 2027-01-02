export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  api: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      profiles: {
        Row: {
          currency: string
          locale: string
          minor_digits: number
          time_zone: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          currency?: string | null
          locale?: string | null
          minor_digits?: number | null
          time_zone?: string | null
          user_id?: string | null
        }
        Update: {
          currency?: string | null
          locale?: string | null
          minor_digits?: number | null
          time_zone?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      activity_command: { Args: { operation: string; request: Json }; Returns: string }
      activity_detail: { Args: { activity_id: string }; Returns: Json }
      activity_list: { Args: { filters: Json }; Returns: Json }
      bill_command: { Args: { operation: string; request: Json }; Returns: string }
      bill_detail: {
        Args: { occurrence_id?: string; page_no?: number; schedule_id: string }
        Returns: Json
      }
      bill_list: { Args: { page_no: number; view_name: string }; Returns: Json }
      bill_sync: { Args: Record<PropertyKey, never>; Returns: Json }
      budget_command: { Args: { operation: string; request: Json }; Returns: string }
      budget_detail: { Args: { budget_id: string; page_no: number }; Returns: Json }
      budget_list: { Args: { page_no: number; period_status: string }; Returns: Json }
      label_command: { Args: { operation: string; request: Json }; Returns: string }
      label_list: { Args: Record<PropertyKey, never>; Returns: Json }
      overview: { Args: { month_start: string }; Returns: Json }
      overview_detail: {
        Args: {
          category_id?: string
          category_name?: string
          metric: string
          month_start: string
          page_no?: number
        }
        Returns: Json
      }
      personal_export: { Args: Record<PropertyKey, never>; Returns: Json }
      savings_command: { Args: { operation: string; request: Json }; Returns: string }
      savings_detail: {
        Args: { contribution_id?: string; goal_id: string; page_no: number }
        Returns: Json
      }
      savings_list: { Args: { archived: boolean; page_no: number }; Returns: Json }
      savings_wallets: { Args: Record<PropertyKey, never>; Returns: Json }
      wallet_command: { Args: { operation: string; request: Json }; Returns: string }
      wallet_history: { Args: { wallet_id: string }; Returns: Json }
      wallet_list: { Args: Record<PropertyKey, never>; Returns: Json }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  ledger: {
    Tables: {
      accounts: {
        Row: {
          class: string
          currency: string
          id: string
          system_purpose: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          class: string
          currency?: string
          id?: string
          system_purpose?: string | null
          user_id: string
        }
        Update: {
          class?: string
          currency?: string
          id?: string
          system_purpose?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'accounts_user_id_currency_fkey'
            columns: ['user_id', 'currency']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['user_id', 'currency']
          },
        ]
      }
      activity: {
        Row: {
          current_entry_id: string
          id: string
          kind: string
          origin_entry_id: string | null
          origin_id: string | null
          origin_line: number | null
          user_id: string
          version: number
          voided: boolean
        }
        ComputedFields: never
        Insert: {
          current_entry_id: string
          id: string
          kind: string
          origin_entry_id?: string | null
          origin_id?: string | null
          origin_line?: number | null
          user_id: string
          version?: number
          voided?: boolean
        }
        Update: {
          current_entry_id?: string
          id?: string
          kind?: string
          origin_entry_id?: string | null
          origin_id?: string | null
          origin_line?: number | null
          user_id?: string
          version?: number
          voided?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'activity_user_id_id_current_entry_id_fkey'
            columns: ['user_id', 'id', 'current_entry_id']
            isOneToOne: false
            referencedRelation: 'activity_events'
            referencedColumns: ['user_id', 'transaction_id', 'entry_id']
          },
          {
            foreignKeyName: 'activity_user_id_id_fkey'
            columns: ['user_id', 'id']
            isOneToOne: true
            referencedRelation: 'transactions'
            referencedColumns: ['user_id', 'id']
          },
          {
            foreignKeyName: 'activity_user_id_origin_entry_id_origin_line_fkey'
            columns: ['user_id', 'origin_entry_id', 'origin_line']
            isOneToOne: false
            referencedRelation: 'postings'
            referencedColumns: ['user_id', 'entry_id', 'line_no']
          },
          {
            foreignKeyName: 'activity_user_id_origin_id_fkey'
            columns: ['user_id', 'origin_id']
            isOneToOne: false
            referencedRelation: 'activity'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      activity_events: {
        Row: {
          copied_from: string | null
          entry_id: string
          payload: NonNullable<Json>
          refund_entry_id: string | null
          refund_line: number | null
          reverses: string | null
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          copied_from?: string | null
          entry_id: string
          payload: NonNullable<Json>
          refund_entry_id?: string | null
          refund_line?: number | null
          reverses?: string | null
          transaction_id: string
          user_id: string
        }
        Update: {
          copied_from?: string | null
          entry_id?: string
          payload?: NonNullable<Json>
          refund_entry_id?: string | null
          refund_line?: number | null
          reverses?: string | null
          transaction_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'activity_events_user_id_copied_from_fkey'
            columns: ['user_id', 'copied_from']
            isOneToOne: false
            referencedRelation: 'activity_events'
            referencedColumns: ['user_id', 'entry_id']
          },
          {
            foreignKeyName: 'activity_events_user_id_entry_id_fkey'
            columns: ['user_id', 'entry_id']
            isOneToOne: true
            referencedRelation: 'journal_entries'
            referencedColumns: ['user_id', 'id']
          },
          {
            foreignKeyName: 'activity_events_user_id_refund_entry_id_refund_line_fkey'
            columns: ['user_id', 'refund_entry_id', 'refund_line']
            isOneToOne: false
            referencedRelation: 'postings'
            referencedColumns: ['user_id', 'entry_id', 'line_no']
          },
          {
            foreignKeyName: 'activity_events_user_id_reverses_fkey'
            columns: ['user_id', 'reverses']
            isOneToOne: true
            referencedRelation: 'activity_events'
            referencedColumns: ['user_id', 'entry_id']
          },
          {
            foreignKeyName: 'activity_events_user_id_transaction_id_fkey'
            columns: ['user_id', 'transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      activity_receipts: {
        Row: {
          activity_id: string
          fingerprint: string
          operation_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          fingerprint: string
          operation_id: string
          user_id: string
        }
        Update: {
          activity_id?: string
          fingerprint?: string
          operation_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'activity_receipts_user_id_activity_id_fkey'
            columns: ['user_id', 'activity_id']
            isOneToOne: false
            referencedRelation: 'activity'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      bill_occurrences: {
        Row: {
          due_on: string
          id: string
          needs_review: boolean
          nominal_on: string
          rescheduled: boolean
          schedule_id: string
          state: string
          template: NonNullable<Json>
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          due_on: string
          id?: string
          needs_review?: boolean
          nominal_on: string
          rescheduled?: boolean
          schedule_id: string
          state?: string
          template: NonNullable<Json>
          user_id: string
          version?: number
        }
        Update: {
          due_on?: string
          id?: string
          needs_review?: boolean
          nominal_on?: string
          rescheduled?: boolean
          schedule_id?: string
          state?: string
          template?: NonNullable<Json>
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: 'bill_occurrences_user_id_schedule_id_fkey'
            columns: ['user_id', 'schedule_id']
            isOneToOne: false
            referencedRelation: 'bill_schedules'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      bill_payments: {
        Row: {
          activity_id: string
          occurrence_id: string
          recorded_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          occurrence_id: string
          recorded_at?: string
          user_id: string
        }
        Update: {
          activity_id?: string
          occurrence_id?: string
          recorded_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'bill_payments_user_id_activity_id_fkey'
            columns: ['user_id', 'activity_id']
            isOneToOne: true
            referencedRelation: 'activity'
            referencedColumns: ['user_id', 'id']
          },
          {
            foreignKeyName: 'bill_payments_user_id_occurrence_id_fkey'
            columns: ['user_id', 'occurrence_id']
            isOneToOne: false
            referencedRelation: 'bill_occurrences'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      bill_receipts: {
        Row: {
          fingerprint: string
          operation_id: string
          schedule_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          fingerprint: string
          operation_id: string
          schedule_id: string
          user_id: string
        }
        Update: {
          fingerprint?: string
          operation_id?: string
          schedule_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'bill_receipts_user_id_schedule_id_fkey'
            columns: ['user_id', 'schedule_id']
            isOneToOne: false
            referencedRelation: 'bill_schedules'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      bill_rules: {
        Row: {
          anchor: string
          cadence: string
          effective_on: string
          ends_before: string | null
          finish: string | null
          next_from: string
          revision: number
          schedule_id: string
          step: number
          template: NonNullable<Json>
          user_id: string
          weekdays: number[]
          bill_rule_due: string | null
        }
        ComputedFields: 'bill_rule_due'
        Insert: {
          anchor: string
          cadence: string
          effective_on: string
          ends_before?: string | null
          finish?: string | null
          next_from: string
          revision: number
          schedule_id: string
          step: number
          template: NonNullable<Json>
          user_id: string
          weekdays: number[]
        }
        Update: {
          anchor?: string
          cadence?: string
          effective_on?: string
          ends_before?: string | null
          finish?: string | null
          next_from?: string
          revision?: number
          schedule_id?: string
          step?: number
          template?: NonNullable<Json>
          user_id?: string
          weekdays?: number[]
        }
        Relationships: [
          {
            foreignKeyName: 'bill_rules_user_id_schedule_id_fkey'
            columns: ['user_id', 'schedule_id']
            isOneToOne: false
            referencedRelation: 'bill_schedules'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      bill_schedules: {
        Row: {
          id: string
          revision: number
          state: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          revision?: number
          state?: string
          user_id: string
          version?: number
        }
        Update: {
          id?: string
          revision?: number
          state?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: 'bill_schedules_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['user_id']
          },
        ]
      }
      budget_limits: {
        Row: {
          limit_minor: number
          period_id: string
          recorded_at: string
          user_id: string
          version: number
          warning: number
        }
        ComputedFields: never
        Insert: {
          limit_minor: number
          period_id: string
          recorded_at?: string
          user_id: string
          version: number
          warning: number
        }
        Update: {
          limit_minor?: number
          period_id?: string
          recorded_at?: string
          user_id?: string
          version?: number
          warning?: number
        }
        Relationships: [
          {
            foreignKeyName: 'budget_limits_user_id_period_id_fkey'
            columns: ['user_id', 'period_id']
            isOneToOne: false
            referencedRelation: 'budget_periods'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      budget_periods: {
        Row: {
          ends_before: string
          id: string
          kind: string
          name: string
          series_id: string
          starts_on: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ends_before: string
          id: string
          kind: string
          name: string
          series_id: string
          starts_on: string
          user_id: string
        }
        Update: {
          ends_before?: string
          id?: string
          kind?: string
          name?: string
          series_id?: string
          starts_on?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'budget_periods_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['user_id']
          },
          {
            foreignKeyName: 'budget_periods_user_id_series_id_fkey'
            columns: ['user_id', 'series_id']
            isOneToOne: false
            referencedRelation: 'budget_periods'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      budget_receipts: {
        Row: {
          fingerprint: string
          operation_id: string
          period_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          fingerprint: string
          operation_id: string
          period_id: string
          user_id: string
        }
        Update: {
          fingerprint?: string
          operation_id?: string
          period_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'budget_receipts_user_id_period_id_fkey'
            columns: ['user_id', 'period_id']
            isOneToOne: false
            referencedRelation: 'budget_periods'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      budget_scopes: {
        Row: {
          label_id: string
          label_name: string
          period_id: string
          selected: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          label_id: string
          label_name: string
          period_id: string
          selected: boolean
          user_id: string
        }
        Update: {
          label_id?: string
          label_name?: string
          period_id?: string
          selected?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'budget_scopes_user_id_label_id_fkey'
            columns: ['user_id', 'label_id']
            isOneToOne: false
            referencedRelation: 'labels'
            referencedColumns: ['user_id', 'id']
          },
          {
            foreignKeyName: 'budget_scopes_user_id_period_id_fkey'
            columns: ['user_id', 'period_id']
            isOneToOne: false
            referencedRelation: 'budget_periods'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      entry_tags: {
        Row: {
          entry_id: string
          label_id: string
          label_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          entry_id: string
          label_id: string
          label_name: string
          user_id: string
        }
        Update: {
          entry_id?: string
          label_id?: string
          label_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'entry_tags_user_id_entry_id_fkey'
            columns: ['user_id', 'entry_id']
            isOneToOne: false
            referencedRelation: 'journal_entries'
            referencedColumns: ['user_id', 'id']
          },
          {
            foreignKeyName: 'entry_tags_user_id_label_id_fkey'
            columns: ['user_id', 'label_id']
            isOneToOne: false
            referencedRelation: 'labels'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      journal_entries: {
        Row: {
          currency: string
          effective_date: string
          id: string
          line_count: number
          recorded_at: string
          revision: number
          transaction_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          currency?: string
          effective_date: string
          id?: string
          line_count: number
          recorded_at?: string
          revision: number
          transaction_id: string
          user_id: string
        }
        Update: {
          currency?: string
          effective_date?: string
          id?: string
          line_count?: number
          recorded_at?: string
          revision?: number
          transaction_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'journal_entries_user_id_currency_fkey'
            columns: ['user_id', 'currency']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['user_id', 'currency']
          },
          {
            foreignKeyName: 'journal_entries_user_id_transaction_id_fkey'
            columns: ['user_id', 'transaction_id']
            isOneToOne: false
            referencedRelation: 'transactions'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      label_receipts: {
        Row: {
          fingerprint: string
          label_id: string
          operation_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          fingerprint: string
          label_id: string
          operation_id: string
          user_id: string
        }
        Update: {
          fingerprint?: string
          label_id?: string
          operation_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'label_receipts_user_id_label_id_fkey'
            columns: ['user_id', 'label_id']
            isOneToOne: false
            referencedRelation: 'labels'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      labels: {
        Row: {
          archived_at: string | null
          depth: number | null
          icon: string | null
          id: string
          kind: string
          name: string
          parent_id: string | null
          root_depth: number | null
          sort_order: number
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          depth?: never
          icon?: string | null
          id?: string
          kind: string
          name: string
          parent_id?: string | null
          root_depth?: never
          sort_order?: number
          user_id: string
          version?: number
        }
        Update: {
          archived_at?: string | null
          depth?: never
          icon?: string | null
          id?: string
          kind?: string
          name?: string
          parent_id?: string | null
          root_depth?: never
          sort_order?: number
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: 'labels_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['user_id']
          },
          {
            foreignKeyName: 'labels_user_id_kind_parent_id_root_depth_fkey'
            columns: ['user_id', 'kind', 'parent_id', 'root_depth']
            isOneToOne: false
            referencedRelation: 'labels'
            referencedColumns: ['user_id', 'kind', 'id', 'depth']
          },
        ]
      }
      posting_categories: {
        Row: {
          entry_id: string
          label_id: string
          label_name: string
          line_no: number
          root_id: string
          root_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          entry_id: string
          label_id: string
          label_name: string
          line_no: number
          root_id: string
          root_name: string
          user_id: string
        }
        Update: {
          entry_id?: string
          label_id?: string
          label_name?: string
          line_no?: number
          root_id?: string
          root_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'posting_categories_user_id_entry_id_line_no_fkey'
            columns: ['user_id', 'entry_id', 'line_no']
            isOneToOne: true
            referencedRelation: 'postings'
            referencedColumns: ['user_id', 'entry_id', 'line_no']
          },
          {
            foreignKeyName: 'posting_categories_user_id_label_id_fkey'
            columns: ['user_id', 'label_id']
            isOneToOne: false
            referencedRelation: 'labels'
            referencedColumns: ['user_id', 'id']
          },
          {
            foreignKeyName: 'posting_categories_user_id_root_id_fkey'
            columns: ['user_id', 'root_id']
            isOneToOne: false
            referencedRelation: 'labels'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      postings: {
        Row: {
          account_id: string
          amount_minor: number
          entry_id: string
          line_no: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount_minor: number
          entry_id: string
          line_no: number
          user_id: string
        }
        Update: {
          account_id?: string
          amount_minor?: number
          entry_id?: string
          line_no?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'postings_user_id_account_id_fkey'
            columns: ['user_id', 'account_id']
            isOneToOne: false
            referencedRelation: 'accounts'
            referencedColumns: ['user_id', 'id']
          },
          {
            foreignKeyName: 'postings_user_id_entry_id_fkey'
            columns: ['user_id', 'entry_id']
            isOneToOne: false
            referencedRelation: 'journal_entries'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          currency: string
          locale: string
          minor_digits: number
          time_zone: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          locale?: string
          minor_digits?: number
          time_zone?: string
          user_id: string
        }
        Update: {
          created_at?: string
          currency?: string
          locale?: string
          minor_digits?: number
          time_zone?: string
          user_id?: string
        }
        Relationships: []
      }
      savings_allocations: {
        Row: {
          amount_minor: number
          goal_id: string
          id: string
          recorded_at: string
          release_of: string | null
          transfer_id: string | null
          user_id: string
          wallet_id: string
          savings_remaining: number | null
        }
        ComputedFields: 'savings_remaining'
        Insert: {
          amount_minor: number
          goal_id: string
          id?: string
          recorded_at?: string
          release_of?: string | null
          transfer_id?: string | null
          user_id: string
          wallet_id: string
        }
        Update: {
          amount_minor?: number
          goal_id?: string
          id?: string
          recorded_at?: string
          release_of?: string | null
          transfer_id?: string | null
          user_id?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'savings_allocations_user_id_goal_id_fkey'
            columns: ['user_id', 'goal_id']
            isOneToOne: false
            referencedRelation: 'savings_goals'
            referencedColumns: ['user_id', 'id']
          },
          {
            foreignKeyName: 'savings_allocations_user_id_goal_id_wallet_id_release_of_fkey'
            columns: ['user_id', 'goal_id', 'wallet_id', 'release_of']
            isOneToOne: false
            referencedRelation: 'savings_allocations'
            referencedColumns: ['user_id', 'goal_id', 'wallet_id', 'id']
          },
          {
            foreignKeyName: 'savings_allocations_user_id_transfer_id_fkey'
            columns: ['user_id', 'transfer_id']
            isOneToOne: true
            referencedRelation: 'activity'
            referencedColumns: ['user_id', 'id']
          },
          {
            foreignKeyName: 'savings_allocations_user_id_wallet_id_fkey'
            columns: ['user_id', 'wallet_id']
            isOneToOne: false
            referencedRelation: 'wallets'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      savings_goals: {
        Row: {
          archived_at: string | null
          due_on: string | null
          id: string
          name: string
          target_minor: number
          user_id: string
          version: number
          wallet_id: string | null
          savings_summary: Json | null
        }
        ComputedFields: 'savings_summary'
        Insert: {
          archived_at?: string | null
          due_on?: string | null
          id: string
          name: string
          target_minor: number
          user_id: string
          version?: number
          wallet_id?: string | null
        }
        Update: {
          archived_at?: string | null
          due_on?: string | null
          id?: string
          name?: string
          target_minor?: number
          user_id?: string
          version?: number
          wallet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'savings_goals_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['user_id']
          },
          {
            foreignKeyName: 'savings_goals_user_id_wallet_id_fkey'
            columns: ['user_id', 'wallet_id']
            isOneToOne: false
            referencedRelation: 'wallets'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      savings_receipts: {
        Row: {
          fingerprint: string
          goal_id: string
          operation_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          fingerprint: string
          goal_id: string
          operation_id: string
          user_id: string
        }
        Update: {
          fingerprint?: string
          goal_id?: string
          operation_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'savings_receipts_user_id_goal_id_fkey'
            columns: ['user_id', 'goal_id']
            isOneToOne: false
            referencedRelation: 'savings_goals'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      transactions: {
        Row: {
          created_at: string
          id: string
          purpose: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          purpose?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          purpose?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'transactions_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['user_id']
          },
        ]
      }
      wallet_receipts: {
        Row: {
          fingerprint: string
          operation_id: string
          recorded_at: string
          user_id: string
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          fingerprint: string
          operation_id: string
          recorded_at?: string
          user_id: string
          wallet_id: string
        }
        Update: {
          fingerprint?: string
          operation_id?: string
          recorded_at?: string
          user_id?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wallet_receipts_user_id_wallet_id_fkey'
            columns: ['user_id', 'wallet_id']
            isOneToOne: false
            referencedRelation: 'wallets'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      wallet_schedule_links: {
        Row: {
          schedule_id: string
          user_id: string
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          schedule_id: string
          user_id: string
          wallet_id: string
        }
        Update: {
          schedule_id?: string
          user_id?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wallet_schedule_links_user_id_wallet_id_fkey'
            columns: ['user_id', 'wallet_id']
            isOneToOne: false
            referencedRelation: 'wallets'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
      wallet_types: {
        Row: {
          class: string
          label: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          class: string
          label: string
          user_id: string
        }
        Update: {
          class?: string
          label?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wallet_types_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['user_id']
          },
        ]
      }
      wallets: {
        Row: {
          archived_at: string | null
          available: boolean
          custom_type: string | null
          group_name: string | null
          id: string
          kind: string
          name: string
          opened_on: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          available: boolean
          custom_type?: string | null
          group_name?: string | null
          id: string
          kind: string
          name: string
          opened_on: string
          user_id: string
          version?: number
        }
        Update: {
          archived_at?: string | null
          available?: boolean
          custom_type?: string | null
          group_name?: string | null
          id?: string
          kind?: string
          name?: string
          opened_on?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: 'wallets_user_id_custom_type_fkey'
            columns: ['user_id', 'custom_type']
            isOneToOne: false
            referencedRelation: 'wallet_types'
            referencedColumns: ['user_id', 'label']
          },
          {
            foreignKeyName: 'wallets_user_id_id_fkey'
            columns: ['user_id', 'id']
            isOneToOne: true
            referencedRelation: 'accounts'
            referencedColumns: ['user_id', 'id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activity_amount: { Args: { val: Json }; Returns: number }
      activity_command: { Args: { operation: string; request: Json }; Returns: string }
      activity_detail: { Args: { activity_id: string }; Returns: Json }
      activity_event_summary: { Args: { event_id: string; owner_id: string }; Returns: Json }
      activity_list: { Args: { filters: Json }; Returns: Json }
      bill_candidates: {
        Args: { near_day: string; owner_id: string; template: Json; window_end?: string }
        Returns: {
          day: string
          id: string
          note: string
        }[]
      }
      bill_command: { Args: { operation: string; request: Json }; Returns: string }
      bill_dates: {
        Args: {
          anchor: string
          cadence: string
          from_day: string
          page_size: number
          step: number
          until_day: string
          weekdays: number[]
        }
        Returns: string[]
      }
      bill_day: { Args: { value: string }; Returns: string }
      bill_detail: {
        Args: { occurrence_id?: string; page_no?: number; schedule_id: string }
        Returns: Json
      }
      bill_history: {
        Args: { occurrence_id: string; owner_id: string }
        Returns: {
          day: string
          id: string
          voided: boolean
        }[]
      }
      bill_list: { Args: { page_no: number; view_name: string }; Returns: Json }
      bill_matches: { Args: { payload: Json; template: Json }; Returns: boolean }
      bill_occurrence_read: {
        Args: {
          as_of: string
          o: Omit<
            Database['ledger']['Tables']['bill_occurrences']['Row'],
            Database['ledger']['Tables']['bill_occurrences']['ComputedFields']
          >
        }
        Returns: Json
      }
      bill_rule_due: {
        Args: {
          rule: Omit<
            Database['ledger']['Tables']['bill_rules']['Row'],
            Database['ledger']['Tables']['bill_rules']['ComputedFields']
          >
        }
        Returns: string
      }
      bill_schedule_read: {
        Args: {
          as_of: string
          r: Omit<
            Database['ledger']['Tables']['bill_rules']['Row'],
            Database['ledger']['Tables']['bill_rules']['ComputedFields']
          >
          s: Omit<
            Database['ledger']['Tables']['bill_schedules']['Row'],
            Database['ledger']['Tables']['bill_schedules']['ComputedFields']
          >
        }
        Returns: Json
      }
      bill_sync: { Args: Record<PropertyKey, never>; Returns: Json }
      budget_command: { Args: { operation: string; request: Json }; Returns: string }
      budget_detail: { Args: { budget_id: string; page_no: number }; Returns: Json }
      budget_lines: {
        Args: { ends: string; owner_id: string; period_id: string; starts: string }
        Returns: {
          amount: number
          category_name: string
          day: string
          entry_id: string
          label: string
          line_no: number
          recorded_at: string
          reversal: boolean
          transaction_id: string
        }[]
      }
      budget_summary: {
        Args: {
          period: Omit<
            Database['ledger']['Tables']['budget_periods']['Row'],
            Database['ledger']['Tables']['budget_periods']['ComputedFields']
          >
          spent: number
        }
        Returns: Json
      }
      default_categories: {
        Args: Record<PropertyKey, never>
        Returns: {
          icon: string
          kind: string
          name: string
          sort_order: number
        }[]
      }
      label_command: { Args: { operation: string; request: Json }; Returns: string }
      label_owner: { Args: Record<PropertyKey, never>; Returns: string }
      list_budgets: { Args: { page_no: number; period_status: string }; Returns: Json }
      list_labels: { Args: Record<PropertyKey, never>; Returns: Json }
      lock_activity_wallets: { Args: { wallet_ids: string[] }; Returns: undefined }
      lock_labels: { Args: { owner_id: string }; Returns: undefined }
      materialize_bills: {
        Args: {
          horizon: string
          rule: Omit<
            Database['ledger']['Tables']['bill_rules']['Row'],
            Database['ledger']['Tables']['bill_rules']['ComputedFields']
          >
        }
        Returns: undefined
      }
      overview: { Args: { month_start: string }; Returns: Json }
      overview_cash: {
        Args: { from_day: string; owner_id: string; until_day: string }
        Returns: {
          amount: number
          bucket: string
          day: string
          entry_id: string
          label: string
          recorded_at: string
          reversal: boolean
          transaction_id: string
        }[]
      }
      overview_detail: {
        Args: {
          group_id: string
          group_name: string
          metric: string
          month_start: string
          page_no: number
        }
        Returns: Json
      }
      overview_income_expense: {
        Args: { from_day: string; owner_id: string; until_day: string }
        Returns: {
          amount: number
          category_id: string
          category_name: string
          day: string
          entry_id: string
          kind: string
          label: string
          line_no: number
          recorded_at: string
          reversal: boolean
          root_id: string
          root_name: string
          transaction_id: string
        }[]
      }
      overview_month: { Args: { month_start: string; today: string }; Returns: string }
      overview_positions: {
        Args: { before_day: string; owner_id: string }
        Returns: {
          archived: boolean
          available: boolean
          balance: number
          id: string
          in_cash: boolean
          name: string
        }[]
      }
      personal_export: { Args: Record<PropertyKey, never>; Returns: Json }
      post_bill: {
        Args: {
          occurrence: Omit<
            Database['ledger']['Tables']['bill_occurrences']['Row'],
            Database['ledger']['Tables']['bill_occurrences']['ComputedFields']
          >
          paid_on: string
        }
        Returns: string
      }
      savings_command: { Args: { operation: string; request: Json }; Returns: string }
      savings_detail: {
        Args: { contribution_id?: string; goal_id: string; page_no: number }
        Returns: Json
      }
      savings_list: { Args: { archived: boolean; page_no: number }; Returns: Json }
      savings_positions: {
        Args: { owner_id: string; wallet_filter: string[] }
        Returns: {
          archived: boolean
          balance: number
          id: string
          name: string
          reserved: number
        }[]
      }
      savings_remaining: {
        Args: {
          contribution: Omit<
            Database['ledger']['Tables']['savings_allocations']['Row'],
            Database['ledger']['Tables']['savings_allocations']['ComputedFields']
          >
        }
        Returns: number
      }
      savings_summary: {
        Args: {
          goal: Omit<
            Database['ledger']['Tables']['savings_goals']['Row'],
            Database['ledger']['Tables']['savings_goals']['ComputedFields']
          >
        }
        Returns: Json
      }
      savings_wallets: { Args: Record<PropertyKey, never>; Returns: Json }
      unposted_autobills: {
        Args: { owner_id: string; through_day: string }
        Returns: {
          due_on: string
          id: string
          needs_review: boolean
          nominal_on: string
          rescheduled: boolean
          schedule_id: string
          state: string
          template: NonNullable<Json>
          user_id: string
          version: number
        }[]
        SetofOptions: {
          from: '*'
          to: 'bill_occurrences'
          isOneToOne: false
          isSetofReturn: true
        }
      }
      wallet_command: { Args: { operation: string; request: Json }; Returns: string }
      wallet_owner: { Args: Record<PropertyKey, never>; Returns: string }
      wallet_read: { Args: { wallet_id: string }; Returns: Json }
      write_activity_entry: {
        Args: {
          activity_id: string
          copy_entry: string
          details: Json
          event_date: string
          owner_id: string
          refund_entry: string
          refund_line_no: number
          reverse_entry: boolean
          revision_no: number
        }
        Returns: string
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'api'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  api: {
    Enums: {},
  },
  ledger: {
    Enums: {},
  },
} as const
