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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      api_quota_observations: {
        Row: {
          created_at: string
          credential_slot: string
          evidence: NonNullable<Json>
          http_status: number | null
          id: string
          observed_at: string
          provider: string
          request_limit: number | null
          reset_seconds: number | null
          shared_bucket: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credential_slot: string
          evidence?: NonNullable<Json>
          http_status?: number | null
          id?: string
          observed_at: string
          provider: string
          request_limit?: number | null
          reset_seconds?: number | null
          shared_bucket?: string | null
        }
        Update: {
          created_at?: string
          credential_slot?: string
          evidence?: NonNullable<Json>
          http_status?: number | null
          id?: string
          observed_at?: string
          provider?: string
          request_limit?: number | null
          reset_seconds?: number | null
          shared_bucket?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          active_strategy_id: string | null
          auto_daily_loss_limit: number
          auto_live_trading: boolean
          auto_max_daily_trades: number
          auto_max_trade_dollars: number
          auto_run: boolean
          auto_spy_move_limit_pct: number
          auto_volatility_kill_switch: boolean
          bt_fee_pct: number
          bt_slippage_bps: number
          dollars_per_day_trade: number
          exit_buffer_minutes: number
          fundamentals_available: boolean
          hold_qualifying_positions: boolean
          id: number
          market_proxy: string
          max_universe: number
          min_avg_dollar_volume: number
          min_price: number
          min_score_to_trade: number
          ml_combine_weight: number
          ml_enabled: boolean
          ml_holding_days: number
          ml_min_return_pct: number
          ml_retrain: string
          ml_target: string
          ml_test_days: number
          ml_train_days: number
          ml_trees: number
          notify_day_pick: boolean
          notify_health: boolean
          notify_push: boolean
          notify_swing: boolean
          notify_theme: boolean
          notify_trades: boolean
          num_day_trades: number
          paper_mode: boolean
          preopen_recheck_minutes: number
          profit_keep_pct: number
          provider: string
          research_auto: boolean
          settlement_days: number
          strategy_enabled: boolean
          streak_suggest_days: number
          swing_dollars: number
          swing_max_hold_days: number
          updated_at: string
          weight_momentum: number
          weight_relative_strength: number
          weight_trend: number
          weight_volatility_quality: number
          weight_volume: number
        }
        ComputedFields: never
        Insert: {
          active_strategy_id?: string | null
          auto_daily_loss_limit?: number
          auto_live_trading?: boolean
          auto_max_daily_trades?: number
          auto_max_trade_dollars?: number
          auto_run?: boolean
          auto_spy_move_limit_pct?: number
          auto_volatility_kill_switch?: boolean
          bt_fee_pct?: number
          bt_slippage_bps?: number
          dollars_per_day_trade?: number
          exit_buffer_minutes?: number
          fundamentals_available?: boolean
          hold_qualifying_positions?: boolean
          id?: number
          market_proxy?: string
          max_universe?: number
          min_avg_dollar_volume?: number
          min_price?: number
          min_score_to_trade?: number
          ml_combine_weight?: number
          ml_enabled?: boolean
          ml_holding_days?: number
          ml_min_return_pct?: number
          ml_retrain?: string
          ml_target?: string
          ml_test_days?: number
          ml_train_days?: number
          ml_trees?: number
          notify_day_pick?: boolean
          notify_health?: boolean
          notify_push?: boolean
          notify_swing?: boolean
          notify_theme?: boolean
          notify_trades?: boolean
          num_day_trades?: number
          paper_mode?: boolean
          preopen_recheck_minutes?: number
          profit_keep_pct?: number
          provider?: string
          research_auto?: boolean
          settlement_days?: number
          strategy_enabled?: boolean
          streak_suggest_days?: number
          swing_dollars?: number
          swing_max_hold_days?: number
          updated_at?: string
          weight_momentum?: number
          weight_relative_strength?: number
          weight_trend?: number
          weight_volatility_quality?: number
          weight_volume?: number
        }
        Update: {
          active_strategy_id?: string | null
          auto_daily_loss_limit?: number
          auto_live_trading?: boolean
          auto_max_daily_trades?: number
          auto_max_trade_dollars?: number
          auto_run?: boolean
          auto_spy_move_limit_pct?: number
          auto_volatility_kill_switch?: boolean
          bt_fee_pct?: number
          bt_slippage_bps?: number
          dollars_per_day_trade?: number
          exit_buffer_minutes?: number
          fundamentals_available?: boolean
          hold_qualifying_positions?: boolean
          id?: number
          market_proxy?: string
          max_universe?: number
          min_avg_dollar_volume?: number
          min_price?: number
          min_score_to_trade?: number
          ml_combine_weight?: number
          ml_enabled?: boolean
          ml_holding_days?: number
          ml_min_return_pct?: number
          ml_retrain?: string
          ml_target?: string
          ml_test_days?: number
          ml_train_days?: number
          ml_trees?: number
          notify_day_pick?: boolean
          notify_health?: boolean
          notify_push?: boolean
          notify_swing?: boolean
          notify_theme?: boolean
          notify_trades?: boolean
          num_day_trades?: number
          paper_mode?: boolean
          preopen_recheck_minutes?: number
          profit_keep_pct?: number
          provider?: string
          research_auto?: boolean
          settlement_days?: number
          strategy_enabled?: boolean
          streak_suggest_days?: number
          swing_dollars?: number
          swing_max_hold_days?: number
          updated_at?: string
          weight_momentum?: number
          weight_relative_strength?: number
          weight_trend?: number
          weight_volatility_quality?: number
          weight_volume?: number
        }
        Relationships: []
      }
      audit_integrity_results: {
        Row: {
          cadence: string
          checked_at: string
          discrepancies: NonNullable<Json>
          id: string
          overall_verdict: string
          pillars: NonNullable<Json>
          summary: string | null
        }
        ComputedFields: never
        Insert: {
          cadence: string
          checked_at?: string
          discrepancies?: NonNullable<Json>
          id?: string
          overall_verdict: string
          pillars: NonNullable<Json>
          summary?: string | null
        }
        Update: {
          cadence?: string
          checked_at?: string
          discrepancies?: NonNullable<Json>
          id?: string
          overall_verdict?: string
          pillars?: NonNullable<Json>
          summary?: string | null
        }
        Relationships: []
      }
      backup_tests: {
        Row: {
          created_at: string
          discoveries: NonNullable<Json>
          edge: number | null
          entry_conditions: NonNullable<Json>
          escalate: boolean
          exit_conditions: NonNullable<Json>
          failed: NonNullable<Json>
          formula_version: string
          horizons: NonNullable<Json>
          id: string
          lane: string
          market_conditions: NonNullable<Json>
          note: string | null
          params: NonNullable<Json>
          picks: NonNullable<Json>
          problems: NonNullable<Json>
          repeatable: boolean
          researcher_name: string
          test_date: string
          worked: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          discoveries?: NonNullable<Json>
          edge?: number | null
          entry_conditions?: NonNullable<Json>
          escalate?: boolean
          exit_conditions?: NonNullable<Json>
          failed?: NonNullable<Json>
          formula_version: string
          horizons?: NonNullable<Json>
          id?: string
          lane: string
          market_conditions?: NonNullable<Json>
          note?: string | null
          params?: NonNullable<Json>
          picks?: NonNullable<Json>
          problems?: NonNullable<Json>
          repeatable?: boolean
          researcher_name: string
          test_date: string
          worked?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          discoveries?: NonNullable<Json>
          edge?: number | null
          entry_conditions?: NonNullable<Json>
          escalate?: boolean
          exit_conditions?: NonNullable<Json>
          failed?: NonNullable<Json>
          formula_version?: string
          horizons?: NonNullable<Json>
          id?: string
          lane?: string
          market_conditions?: NonNullable<Json>
          note?: string | null
          params?: NonNullable<Json>
          picks?: NonNullable<Json>
          problems?: NonNullable<Json>
          repeatable?: boolean
          researcher_name?: string
          test_date?: string
          worked?: NonNullable<Json>
        }
        Relationships: []
      }
      byob_activation_events: {
        Row: {
          created_at: string
          id: string
          model_id: string
          revision: number
          ticker: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          model_id: string
          revision: number
          ticker: string
        }
        Update: {
          created_at?: string
          id?: string
          model_id?: string
          revision?: number
          ticker?: string
        }
        Relationships: [
          {
            foreignKeyName: "byob_activation_events_ticker_model_id_fkey"
            columns: ["ticker", "model_id"]
            isOneToOne: false
            referencedRelation: "byob_models"
            referencedColumns: ["ticker", "id"]
          },
        ]
      }
      byob_models: {
        Row: {
          best_horizon_days: number | null
          created_at: string
          data_fingerprint: string
          evidence_state: string | null
          formula_type: string | null
          holdout_metrics: NonNullable<Json>
          id: string
          is_active: boolean
          methodology: string | null
          parameters: NonNullable<Json>
          provenance: Json | null
          qualification_reason: string
          regime_metrics: NonNullable<Json>
          result: NonNullable<Json>
          status: string
          ticker: string
          training_metrics: NonNullable<Json>
          validation_metrics: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          best_horizon_days?: number | null
          created_at?: string
          data_fingerprint: string
          evidence_state?: string | null
          formula_type?: string | null
          holdout_metrics?: NonNullable<Json>
          id?: string
          is_active?: boolean
          methodology?: string | null
          parameters?: NonNullable<Json>
          provenance?: Json | null
          qualification_reason: string
          regime_metrics?: NonNullable<Json>
          result: NonNullable<Json>
          status: string
          ticker: string
          training_metrics?: NonNullable<Json>
          validation_metrics?: NonNullable<Json>
          version?: number
        }
        Update: {
          best_horizon_days?: number | null
          created_at?: string
          data_fingerprint?: string
          evidence_state?: string | null
          formula_type?: string | null
          holdout_metrics?: NonNullable<Json>
          id?: string
          is_active?: boolean
          methodology?: string | null
          parameters?: NonNullable<Json>
          provenance?: Json | null
          qualification_reason?: string
          regime_metrics?: NonNullable<Json>
          result?: NonNullable<Json>
          status?: string
          ticker?: string
          training_metrics?: NonNullable<Json>
          validation_metrics?: NonNullable<Json>
          version?: number
        }
        Relationships: []
      }
      byob_registry: {
        Row: {
          active_model_id: string | null
          revision: number
          ticker: string
        }
        ComputedFields: never
        Insert: {
          active_model_id?: string | null
          revision?: number
          ticker: string
        }
        Update: {
          active_model_id?: string | null
          revision?: number
          ticker?: string
        }
        Relationships: [
          {
            foreignKeyName: "byob_registry_ticker_active_model_id_fkey"
            columns: ["ticker", "active_model_id"]
            isOneToOne: false
            referencedRelation: "byob_models"
            referencedColumns: ["ticker", "id"]
          },
        ]
      }
      byob_research_events: {
        Row: {
          created_at: string
          event: string
          evidence: NonNullable<Json>
          id: string
          run_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: string
          evidence?: NonNullable<Json>
          id?: string
          run_id: string
        }
        Update: {
          created_at?: string
          event?: string
          evidence?: NonNullable<Json>
          id?: string
          run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "byob_research_events_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "byob_research_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      byob_research_runs: {
        Row: {
          created_at: string
          fingerprint: string
          id: string
          methodology: string
          ticker: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fingerprint: string
          id?: string
          methodology: string
          ticker: string
        }
        Update: {
          created_at?: string
          fingerprint?: string
          id?: string
          methodology?: string
          ticker?: string
        }
        Relationships: []
      }
      capital_ladder_events: {
        Row: {
          capital: number
          created_at: string
          direction: string
          event_date: string
          from_dollars: number
          from_stocks: number
          id: string
          note: string | null
          required: number
          to_dollars: number
          to_stocks: number
        }
        ComputedFields: never
        Insert: {
          capital: number
          created_at?: string
          direction: string
          event_date?: string
          from_dollars: number
          from_stocks: number
          id?: string
          note?: string | null
          required: number
          to_dollars: number
          to_stocks: number
        }
        Update: {
          capital?: number
          created_at?: string
          direction?: string
          event_date?: string
          from_dollars?: number
          from_stocks?: number
          id?: string
          note?: string | null
          required?: number
          to_dollars?: number
          to_stocks?: number
        }
        Relationships: []
      }
      capital_ladder_state: {
        Row: {
          breach_days: number
          created_at: string
          hold_level: boolean
          id: number
          last_evaluated_date: string | null
          pending_target: string | null
          position_dollars: number
          stable_days: number
          stocks_per_day: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          breach_days?: number
          created_at?: string
          hold_level?: boolean
          id?: number
          last_evaluated_date?: string | null
          pending_target?: string | null
          position_dollars?: number
          stable_days?: number
          stocks_per_day?: number
          updated_at?: string
        }
        Update: {
          breach_days?: number
          created_at?: string
          hold_level?: boolean
          id?: number
          last_evaluated_date?: string | null
          pending_target?: string | null
          position_dollars?: number
          stable_days?: number
          stocks_per_day?: number
          updated_at?: string
        }
        Relationships: []
      }
      collection_attempts: {
        Row: {
          bars_received: number | null
          bars_saved: number | null
          failure_reason: string | null
          finished_at: string
          id: number
          mode: string | null
          scheduled_for: string | null
          session_date: string | null
          source: string
          started_at: string
          status: string
          trigger: string
        }
        ComputedFields: never
        Insert: {
          bars_received?: number | null
          bars_saved?: number | null
          failure_reason?: string | null
          finished_at?: string
          id?: never
          mode?: string | null
          scheduled_for?: string | null
          session_date?: string | null
          source: string
          started_at: string
          status: string
          trigger?: string
        }
        Update: {
          bars_received?: number | null
          bars_saved?: number | null
          failure_reason?: string | null
          finished_at?: string
          id?: never
          mode?: string | null
          scheduled_for?: string | null
          session_date?: string | null
          source?: string
          started_at?: string
          status?: string
          trigger?: string
        }
        Relationships: []
      }
      collection_status: {
        Row: {
          bars_pulled: number | null
          bars_qualified: number | null
          completed_at: string
          qualified_stocks: number | null
          scanned_stocks: number | null
          session_date: string
          sessions: NonNullable<Json>
          source: string
        }
        ComputedFields: never
        Insert: {
          bars_pulled?: number | null
          bars_qualified?: number | null
          completed_at: string
          qualified_stocks?: number | null
          scanned_stocks?: number | null
          session_date: string
          sessions?: NonNullable<Json>
          source: string
        }
        Update: {
          bars_pulled?: number | null
          bars_qualified?: number | null
          completed_at?: string
          qualified_stocks?: number | null
          scanned_stocks?: number | null
          session_date?: string
          sessions?: NonNullable<Json>
          source?: string
        }
        Relationships: []
      }
      daily_archives: {
        Row: {
          created_at: string
          csv_name: string
          csv_sha256: string
          database_rows: number
          drive_file_id: string
          file_name: string
          first_date: string
          id: string
          last_date: string
          range_end: string | null
          range_start: string
          row_count: number
          rows_in_database: boolean
          status: string
          supersedes: string | null
          ticker_count: number
          verified_at: string
          zip_bytes: number
          zip_sha256: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          csv_name: string
          csv_sha256: string
          database_rows?: number
          drive_file_id: string
          file_name: string
          first_date: string
          id: string
          last_date: string
          range_end?: string | null
          range_start: string
          row_count: number
          rows_in_database?: boolean
          status?: string
          supersedes?: string | null
          ticker_count: number
          verified_at: string
          zip_bytes: number
          zip_sha256: string
        }
        Update: {
          created_at?: string
          csv_name?: string
          csv_sha256?: string
          database_rows?: number
          drive_file_id?: string
          file_name?: string
          first_date?: string
          id?: string
          last_date?: string
          range_end?: string | null
          range_start?: string
          row_count?: number
          rows_in_database?: boolean
          status?: string
          supersedes?: string | null
          ticker_count?: number
          verified_at?: string
          zip_bytes?: number
          zip_sha256?: string
        }
        Relationships: []
      }
      daily_bars: {
        Row: {
          bar_date: string
          close: number
          high: number
          low: number
          open: number
          ticker: string
          volume: number
        }
        ComputedFields: never
        Insert: {
          bar_date: string
          close: number
          high: number
          low: number
          open: number
          ticker: string
          volume: number
        }
        Update: {
          bar_date?: string
          close?: number
          high?: number
          low?: number
          open?: number
          ticker?: string
          volume?: number
        }
        Relationships: []
      }
      engineer_change_log: {
        Row: {
          after_sha: string | null
          before_sha: string | null
          checkpoint_id: string | null
          created_at: string
          file_path: string
          id: string
          note: string | null
          operation: string
          task_id: string | null
        }
        ComputedFields: never
        Insert: {
          after_sha?: string | null
          before_sha?: string | null
          checkpoint_id?: string | null
          created_at?: string
          file_path: string
          id?: string
          note?: string | null
          operation: string
          task_id?: string | null
        }
        Update: {
          after_sha?: string | null
          before_sha?: string | null
          checkpoint_id?: string | null
          created_at?: string
          file_path?: string
          id?: string
          note?: string | null
          operation?: string
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "engineer_change_log_checkpoint_id_fkey"
            columns: ["checkpoint_id"]
            isOneToOne: false
            referencedRelation: "engineer_checkpoints"
            referencedColumns: ["id"]
          },
        ]
      }
      engineer_checkpoints: {
        Row: {
          created_at: string
          files_affected: string[]
          git_sha: string
          git_tag: string
          id: string
          summary: string
          task_id: string | null
          trigger: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          files_affected?: string[]
          git_sha: string
          git_tag: string
          id?: string
          summary: string
          task_id?: string | null
          trigger?: string
          verified?: boolean
        }
        Update: {
          created_at?: string
          files_affected?: string[]
          git_sha?: string
          git_tag?: string
          id?: string
          summary?: string
          task_id?: string | null
          trigger?: string
          verified?: boolean
        }
        Relationships: []
      }
      engineer_health_events: {
        Row: {
          checked_at: string
          component: string
          detail: string | null
          id: string
          repair_note: string | null
          repaired: boolean
          state: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          component: string
          detail?: string | null
          id?: string
          repair_note?: string | null
          repaired?: boolean
          state: string
        }
        Update: {
          checked_at?: string
          component?: string
          detail?: string | null
          id?: string
          repair_note?: string | null
          repaired?: boolean
          state?: string
        }
        Relationships: []
      }
      engineer_logs: {
        Row: {
          created_at: string
          id: string
          level: string
          log_text: string
          step_name: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          level?: string
          log_text: string
          step_name: string
          task_id: string
        }
        Update: {
          created_at?: string
          id?: string
          level?: string
          log_text?: string
          step_name?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "engineer_logs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "engineer_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      engineer_settings: {
        Row: {
          deploy_workflow: string | null
          deployment_enabled: boolean
          id: number
          llm_base_url: string | null
          llm_model: string | null
          llm_monthly_budget_usd: number
          llm_price_per_million_tokens: number
          target_branch: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          deploy_workflow?: string | null
          deployment_enabled?: boolean
          id?: number
          llm_base_url?: string | null
          llm_model?: string | null
          llm_monthly_budget_usd?: number
          llm_price_per_million_tokens?: number
          target_branch?: string
          updated_at?: string
        }
        Update: {
          deploy_workflow?: string | null
          deployment_enabled?: boolean
          id?: number
          llm_base_url?: string | null
          llm_model?: string | null
          llm_monthly_budget_usd?: number
          llm_price_per_million_tokens?: number
          target_branch?: string
          updated_at?: string
        }
        Relationships: []
      }
      engineer_tasks: {
        Row: {
          actions_minutes: number | null
          approved_at: string | null
          approved_by: string | null
          archived: boolean
          base_sha: string | null
          branch_name: string | null
          build_passed: boolean
          checkpoint_id: string | null
          classification: string | null
          classification_label: string | null
          commit_sha: string | null
          completed_at: string | null
          complexity: number | null
          cost_actual_usd: number | null
          cost_estimate_usd: number
          created_at: string
          created_by: string | null
          deployment_note: string | null
          deployment_status: string
          diagnosis: Json | null
          diff_content: string | null
          diff_stats: Json | null
          duration_seconds: number | null
          expected_files: string[] | null
          files_modified: string[] | null
          firewall: Json | null
          has_migration: boolean
          heartbeat_at: string | null
          id: string
          locked_at: string | null
          locked_by: string | null
          migration_approved: boolean
          migration_sql: string | null
          plan_summary: string | null
          prompt: string
          retry_count: number
          revision_feedback: string | null
          risk_notes: string | null
          runner_id: string | null
          scope: Json | null
          scope_violations: Json | null
          status: string
          tests_planned: string[] | null
          tokens_used: number
          updated_at: string
          verification: Json | null
          verified_sha: string | null
        }
        ComputedFields: never
        Insert: {
          actions_minutes?: number | null
          approved_at?: string | null
          approved_by?: string | null
          archived?: boolean
          base_sha?: string | null
          branch_name?: string | null
          build_passed?: boolean
          checkpoint_id?: string | null
          classification?: string | null
          classification_label?: string | null
          commit_sha?: string | null
          completed_at?: string | null
          complexity?: number | null
          cost_actual_usd?: number | null
          cost_estimate_usd?: number
          created_at?: string
          created_by?: string | null
          deployment_note?: string | null
          deployment_status?: string
          diagnosis?: Json | null
          diff_content?: string | null
          diff_stats?: Json | null
          duration_seconds?: number | null
          expected_files?: string[] | null
          files_modified?: string[] | null
          firewall?: Json | null
          has_migration?: boolean
          heartbeat_at?: string | null
          id?: string
          locked_at?: string | null
          locked_by?: string | null
          migration_approved?: boolean
          migration_sql?: string | null
          plan_summary?: string | null
          prompt: string
          retry_count?: number
          revision_feedback?: string | null
          risk_notes?: string | null
          runner_id?: string | null
          scope?: Json | null
          scope_violations?: Json | null
          status?: string
          tests_planned?: string[] | null
          tokens_used?: number
          updated_at?: string
          verification?: Json | null
          verified_sha?: string | null
        }
        Update: {
          actions_minutes?: number | null
          approved_at?: string | null
          approved_by?: string | null
          archived?: boolean
          base_sha?: string | null
          branch_name?: string | null
          build_passed?: boolean
          checkpoint_id?: string | null
          classification?: string | null
          classification_label?: string | null
          commit_sha?: string | null
          completed_at?: string | null
          complexity?: number | null
          cost_actual_usd?: number | null
          cost_estimate_usd?: number
          created_at?: string
          created_by?: string | null
          deployment_note?: string | null
          deployment_status?: string
          diagnosis?: Json | null
          diff_content?: string | null
          diff_stats?: Json | null
          duration_seconds?: number | null
          expected_files?: string[] | null
          files_modified?: string[] | null
          firewall?: Json | null
          has_migration?: boolean
          heartbeat_at?: string | null
          id?: string
          locked_at?: string | null
          locked_by?: string | null
          migration_approved?: boolean
          migration_sql?: string | null
          plan_summary?: string | null
          prompt?: string
          retry_count?: number
          revision_feedback?: string | null
          risk_notes?: string | null
          runner_id?: string | null
          scope?: Json | null
          scope_violations?: Json | null
          status?: string
          tests_planned?: string[] | null
          tokens_used?: number
          updated_at?: string
          verification?: Json | null
          verified_sha?: string | null
        }
        Relationships: []
      }
      health_checks: {
        Row: {
          checked_at: string
          id: string
          issues: NonNullable<Json>
          note: string | null
          ok: boolean
          repairs: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          id?: string
          issues?: NonNullable<Json>
          note?: string | null
          ok?: boolean
          repairs?: NonNullable<Json>
        }
        Update: {
          checked_at?: string
          id?: string
          issues?: NonNullable<Json>
          note?: string | null
          ok?: boolean
          repairs?: NonNullable<Json>
        }
        Relationships: []
      }
      hook_tokens: {
        Row: {
          created_at: string
          id: number
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          token?: string
        }
        Update: {
          created_at?: string
          id?: number
          token?: string
        }
        Relationships: []
      }
      intraday_archives: {
        Row: {
          created_at: string
          csv_sha256: string
          drive_file_id: string
          file_name: string
          first_bar_time: string
          first_session: string
          id: string
          last_bar_time: string
          last_session: string
          month: string
          pruned_at: string | null
          qualification_count: number
          row_count: number
          sessions: NonNullable<Json>
          status: string
          ticker_count: number
          verified_at: string
          zip_sha256: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          csv_sha256: string
          drive_file_id: string
          file_name: string
          first_bar_time: string
          first_session: string
          id: string
          last_bar_time: string
          last_session: string
          month: string
          pruned_at?: string | null
          qualification_count?: number
          row_count: number
          sessions: NonNullable<Json>
          status?: string
          ticker_count: number
          verified_at: string
          zip_sha256: string
        }
        Update: {
          created_at?: string
          csv_sha256?: string
          drive_file_id?: string
          file_name?: string
          first_bar_time?: string
          first_session?: string
          id?: string
          last_bar_time?: string
          last_session?: string
          month?: string
          pruned_at?: string | null
          qualification_count?: number
          row_count?: number
          sessions?: NonNullable<Json>
          status?: string
          ticker_count?: number
          verified_at?: string
          zip_sha256?: string
        }
        Relationships: []
      }
      intraday_bars_15m: {
        Row: {
          bar_time: string
          close: number
          created_at: string
          high: number
          low: number
          open: number
          source: string
          ticker: string
          volume: number
        }
        ComputedFields: never
        Insert: {
          bar_time: string
          close: number
          created_at?: string
          high: number
          low: number
          open: number
          source?: string
          ticker: string
          volume: number
        }
        Update: {
          bar_time?: string
          close?: number
          created_at?: string
          high?: number
          low?: number
          open?: number
          source?: string
          ticker?: string
          volume?: number
        }
        Relationships: []
      }
      intraday_bars_1h: {
        Row: {
          bar_time: string
          close: number
          created_at: string
          high: number
          low: number
          open: number
          source: string
          ticker: string
          volume: number
        }
        ComputedFields: never
        Insert: {
          bar_time: string
          close: number
          created_at?: string
          high: number
          low: number
          open: number
          source?: string
          ticker: string
          volume: number
        }
        Update: {
          bar_time?: string
          close?: number
          created_at?: string
          high?: number
          low?: number
          open?: number
          source?: string
          ticker?: string
          volume?: number
        }
        Relationships: []
      }
      intraday_bars_5m: {
        Row: {
          bar_time: string
          close: number
          created_at: string
          high: number
          low: number
          open: number
          source: string
          ticker: string
          volume: number
        }
        ComputedFields: never
        Insert: {
          bar_time: string
          close: number
          created_at?: string
          high: number
          low: number
          open: number
          source?: string
          ticker: string
          volume: number
        }
        Update: {
          bar_time?: string
          close?: number
          created_at?: string
          high?: number
          low?: number
          open?: number
          source?: string
          ticker?: string
          volume?: number
        }
        Relationships: []
      }
      intraday_qualifications: {
        Row: {
          qualified_at: string
          reasons: string[]
          session_date: string
          ticker: string
        }
        ComputedFields: never
        Insert: {
          qualified_at: string
          reasons?: string[]
          session_date: string
          ticker: string
        }
        Update: {
          qualified_at?: string
          reasons?: string[]
          session_date?: string
          ticker?: string
        }
        Relationships: []
      }
      intraday_universe: {
        Row: {
          as_of: string
          automatic: boolean
          baseline: NonNullable<Json>
          first_qualified: string | null
          last_qualified: string | null
          reasons: string[]
          retained: boolean
          ticker: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          as_of: string
          automatic?: boolean
          baseline?: NonNullable<Json>
          first_qualified?: string | null
          last_qualified?: string | null
          reasons?: string[]
          retained?: boolean
          ticker: string
          updated_at?: string
        }
        Update: {
          as_of?: string
          automatic?: boolean
          baseline?: NonNullable<Json>
          first_qualified?: string | null
          last_qualified?: string | null
          reasons?: string[]
          retained?: boolean
          ticker?: string
          updated_at?: string
        }
        Relationships: []
      }
      lead_tests: {
        Row: {
          contributing_rules: NonNullable<Json>
          created_at: string
          edge: number | null
          entry_conditions: NonNullable<Json>
          evidence: NonNullable<Json>
          exit_conditions: NonNullable<Json>
          factor_contributions: NonNullable<Json>
          horizons: NonNullable<Json>
          id: string
          losing_conditions: NonNullable<Json>
          market_conditions: NonNullable<Json>
          master_version: string
          note: string | null
          params: NonNullable<Json>
          picks: NonNullable<Json>
          test_date: string
          verdict: string
          winning_conditions: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          contributing_rules?: NonNullable<Json>
          created_at?: string
          edge?: number | null
          entry_conditions?: NonNullable<Json>
          evidence?: NonNullable<Json>
          exit_conditions?: NonNullable<Json>
          factor_contributions?: NonNullable<Json>
          horizons?: NonNullable<Json>
          id?: string
          losing_conditions?: NonNullable<Json>
          market_conditions?: NonNullable<Json>
          master_version: string
          note?: string | null
          params?: NonNullable<Json>
          picks?: NonNullable<Json>
          test_date: string
          verdict: string
          winning_conditions?: NonNullable<Json>
        }
        Update: {
          contributing_rules?: NonNullable<Json>
          created_at?: string
          edge?: number | null
          entry_conditions?: NonNullable<Json>
          evidence?: NonNullable<Json>
          exit_conditions?: NonNullable<Json>
          factor_contributions?: NonNullable<Json>
          horizons?: NonNullable<Json>
          id?: string
          losing_conditions?: NonNullable<Json>
          market_conditions?: NonNullable<Json>
          master_version?: string
          note?: string | null
          params?: NonNullable<Json>
          picks?: NonNullable<Json>
          test_date?: string
          verdict?: string
          winning_conditions?: NonNullable<Json>
        }
        Relationships: []
      }
      ledger_entries: {
        Row: {
          amount: number
          available_on: string
          created_at: string
          entry_date: string
          id: string
          kind: string
          note: string | null
          strategy_id: string | null
          trade_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          available_on?: string
          created_at?: string
          entry_date?: string
          id?: string
          kind: string
          note?: string | null
          strategy_id?: string | null
          trade_id?: string | null
        }
        Update: {
          amount?: number
          available_on?: string
          created_at?: string
          entry_date?: string
          id?: string
          kind?: string
          note?: string | null
          strategy_id?: string | null
          trade_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "strategies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_trade_id_fkey"
            columns: ["trade_id"]
            isOneToOne: false
            referencedRelation: "trades"
            referencedColumns: ["id"]
          },
        ]
      }
      market_data_gaps: {
        Row: {
          attempts: number
          bar_date: string
          first_detected_at: string
          last_attempt_at: string | null
          last_error: string | null
          resolved_at: string | null
          status: string
          ticker: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          bar_date: string
          first_detected_at?: string
          last_attempt_at?: string | null
          last_error?: string | null
          resolved_at?: string | null
          status: string
          ticker: string
        }
        Update: {
          attempts?: number
          bar_date?: string
          first_detected_at?: string
          last_attempt_at?: string | null
          last_error?: string | null
          resolved_at?: string | null
          status?: string
          ticker?: string
        }
        Relationships: []
      }
      market_data_runs: {
        Row: {
          bars_received: number
          bars_written: number
          details: NonNullable<Json>
          error_count: number
          expected_sessions: number
          finished_at: string | null
          gaps_found: number
          id: string
          mode: string
          requested_end: string
          requested_start: string
          started_at: string
          status: string
          tickers_scanned: number
          unresolved_gaps: number
          verified_no_bar: number
        }
        ComputedFields: never
        Insert: {
          bars_received?: number
          bars_written?: number
          details?: NonNullable<Json>
          error_count?: number
          expected_sessions?: number
          finished_at?: string | null
          gaps_found?: number
          id?: string
          mode: string
          requested_end: string
          requested_start: string
          started_at?: string
          status: string
          tickers_scanned?: number
          unresolved_gaps?: number
          verified_no_bar?: number
        }
        Update: {
          bars_received?: number
          bars_written?: number
          details?: NonNullable<Json>
          error_count?: number
          expected_sessions?: number
          finished_at?: string | null
          gaps_found?: number
          id?: string
          mode?: string
          requested_end?: string
          requested_start?: string
          started_at?: string
          status?: string
          tickers_scanned?: number
          unresolved_gaps?: number
          verified_no_bar?: number
        }
        Relationships: []
      }
      market_events: {
        Row: {
          accession: string
          category: string
          cik: string
          confidence: string
          created_at: string
          filed_on: string
          form: string
          id: string
          items: string[]
          reason: string
          score: number
          sentiment: string
          ticker: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          accession: string
          category: string
          cik: string
          confidence?: string
          created_at?: string
          filed_on: string
          form: string
          id?: string
          items?: string[]
          reason: string
          score?: number
          sentiment: string
          ticker: string
          url?: string | null
        }
        Update: {
          accession?: string
          category?: string
          cik?: string
          confidence?: string
          created_at?: string
          filed_on?: string
          form?: string
          id?: string
          items?: string[]
          reason?: string
          score?: number
          sentiment?: string
          ticker?: string
          url?: string | null
        }
        Relationships: []
      }
      master_formula_versions: {
        Row: {
          after_performance: NonNullable<Json>
          before_performance: NonNullable<Json>
          change_summary: string
          created_at: string
          discovered_by: string | null
          evidence: NonNullable<Json>
          id: string
          params: NonNullable<Json>
          reason: string
          rules: NonNullable<Json>
          skeptic_note: string | null
          tests: number
          version: string
        }
        ComputedFields: never
        Insert: {
          after_performance?: NonNullable<Json>
          before_performance?: NonNullable<Json>
          change_summary: string
          created_at?: string
          discovered_by?: string | null
          evidence?: NonNullable<Json>
          id?: string
          params?: NonNullable<Json>
          reason: string
          rules?: NonNullable<Json>
          skeptic_note?: string | null
          tests?: number
          version: string
        }
        Update: {
          after_performance?: NonNullable<Json>
          before_performance?: NonNullable<Json>
          change_summary?: string
          created_at?: string
          discovered_by?: string | null
          evidence?: NonNullable<Json>
          id?: string
          params?: NonNullable<Json>
          reason?: string
          rules?: NonNullable<Json>
          skeptic_note?: string | null
          tests?: number
          version?: string
        }
        Relationships: []
      }
      master_rules: {
        Row: {
          band_high: number | null
          band_low: number | null
          best_edge: number | null
          confirmations: number
          created_at: string
          discovered_by: string
          evidence: NonNullable<Json>
          factor: string | null
          failures: number
          filter_key: string | null
          filter_value: number | null
          first_seen_on: string
          id: string
          kind: string
          label: string
          last_edge: number | null
          promoted_on: string | null
          retired_on: string | null
          signature: string
          skeptic_note: string | null
          status: string
          updated_at: string
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          band_high?: number | null
          band_low?: number | null
          best_edge?: number | null
          confirmations?: number
          created_at?: string
          discovered_by: string
          evidence?: NonNullable<Json>
          factor?: string | null
          failures?: number
          filter_key?: string | null
          filter_value?: number | null
          first_seen_on?: string
          id?: string
          kind: string
          label: string
          last_edge?: number | null
          promoted_on?: string | null
          retired_on?: string | null
          signature: string
          skeptic_note?: string | null
          status?: string
          updated_at?: string
          weight?: number | null
        }
        Update: {
          band_high?: number | null
          band_low?: number | null
          best_edge?: number | null
          confirmations?: number
          created_at?: string
          discovered_by?: string
          evidence?: NonNullable<Json>
          factor?: string | null
          failures?: number
          filter_key?: string | null
          filter_value?: number | null
          first_seen_on?: string
          id?: string
          kind?: string
          label?: string
          last_edge?: number | null
          promoted_on?: string | null
          retired_on?: string | null
          signature?: string
          skeptic_note?: string | null
          status?: string
          updated_at?: string
          weight?: number | null
        }
        Relationships: []
      }
      model_predictions: {
        Row: {
          actual_return: number | null
          as_of_date: string
          astr_score: number | null
          benchmark_return: number | null
          combined_score: number | null
          created_at: string
          features: NonNullable<Json>
          id: string
          model_version_id: string | null
          predicted_return: number | null
          prob_positive: number | null
          prob_target: number | null
          result: string | null
          rf_prediction: number | null
          ticker: string
        }
        ComputedFields: never
        Insert: {
          actual_return?: number | null
          as_of_date: string
          astr_score?: number | null
          benchmark_return?: number | null
          combined_score?: number | null
          created_at?: string
          features?: NonNullable<Json>
          id?: string
          model_version_id?: string | null
          predicted_return?: number | null
          prob_positive?: number | null
          prob_target?: number | null
          result?: string | null
          rf_prediction?: number | null
          ticker: string
        }
        Update: {
          actual_return?: number | null
          as_of_date?: string
          astr_score?: number | null
          benchmark_return?: number | null
          combined_score?: number | null
          created_at?: string
          features?: NonNullable<Json>
          id?: string
          model_version_id?: string | null
          predicted_return?: number | null
          prob_positive?: number | null
          prob_target?: number | null
          result?: string | null
          rf_prediction?: number | null
          ticker?: string
        }
        Relationships: [
          {
            foreignKeyName: "model_predictions_model_version_id_fkey"
            columns: ["model_version_id"]
            isOneToOne: false
            referencedRelation: "model_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      model_versions: {
        Row: {
          created_at: string
          data_version: string | null
          feature_importance: NonNullable<Json>
          feature_set_version: string
          holding_days: number
          id: string
          kind: string
          metrics: NonNullable<Json>
          notes: string | null
          params: NonNullable<Json>
          target: string
          test_end: string | null
          test_start: string | null
          train_end: string | null
          train_start: string | null
          trained_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_version?: string | null
          feature_importance?: NonNullable<Json>
          feature_set_version?: string
          holding_days?: number
          id?: string
          kind?: string
          metrics?: NonNullable<Json>
          notes?: string | null
          params?: NonNullable<Json>
          target?: string
          test_end?: string | null
          test_start?: string | null
          train_end?: string | null
          train_start?: string | null
          trained_at?: string
          version: string
        }
        Update: {
          created_at?: string
          data_version?: string | null
          feature_importance?: NonNullable<Json>
          feature_set_version?: string
          holding_days?: number
          id?: string
          kind?: string
          metrics?: NonNullable<Json>
          notes?: string | null
          params?: NonNullable<Json>
          target?: string
          test_end?: string | null
          test_start?: string | null
          train_end?: string | null
          train_start?: string | null
          trained_at?: string
          version?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          action: string | null
          body: string
          created_at: string
          dedupe_key: string | null
          id: string
          kind: string
          meta: NonNullable<Json>
          pushed_at: string | null
          read_at: string | null
          severity: string
          ticker: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          body: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          kind: string
          meta?: NonNullable<Json>
          pushed_at?: string | null
          read_at?: string | null
          severity?: string
          ticker?: string | null
          title: string
        }
        Update: {
          action?: string | null
          body?: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          kind?: string
          meta?: NonNullable<Json>
          pushed_at?: string | null
          read_at?: string | null
          severity?: string
          ticker?: string | null
          title?: string
        }
        Relationships: []
      }
      paper_slots: {
        Row: {
          breach_days: number
          created_at: string
          enabled: boolean
          id: number
          lane: string | null
          last_evaluated_date: string | null
          position_dollars: number
          stable_days: number
          started_on: string
          stocks_per_day: number
          strategy_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          breach_days?: number
          created_at?: string
          enabled?: boolean
          id: number
          lane?: string | null
          last_evaluated_date?: string | null
          position_dollars?: number
          stable_days?: number
          started_on?: string
          stocks_per_day?: number
          strategy_id?: string | null
          updated_at?: string
        }
        Update: {
          breach_days?: number
          created_at?: string
          enabled?: boolean
          id?: number
          lane?: string | null
          last_evaluated_date?: string | null
          position_dollars?: number
          stable_days?: number
          started_on?: string
          stocks_per_day?: number
          strategy_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "paper_slots_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          failures: number
          id: string
          label: string | null
          last_sent_at: string | null
          p256dh: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          failures?: number
          id?: string
          label?: string | null
          last_sent_at?: string | null
          p256dh: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          failures?: number
          id?: string
          label?: string | null
          last_sent_at?: string | null
          p256dh?: string
        }
        Relationships: []
      }
      research_candidates: {
        Row: {
          base_version: string | null
          change_summary: string
          confidence: number | null
          created_at: string
          decided_at: string | null
          evidence: NonNullable<Json>
          expected_improvement: number | null
          hypothesis: string
          id: string
          name: string
          params: NonNullable<Json>
          robustness: number | null
          status: string
          updated_at: string
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          base_version?: string | null
          change_summary?: string
          confidence?: number | null
          created_at?: string
          decided_at?: string | null
          evidence?: NonNullable<Json>
          expected_improvement?: number | null
          hypothesis?: string
          id?: string
          name: string
          params?: NonNullable<Json>
          robustness?: number | null
          status?: string
          updated_at?: string
          warnings?: NonNullable<Json>
        }
        Update: {
          base_version?: string | null
          change_summary?: string
          confidence?: number | null
          created_at?: string
          decided_at?: string | null
          evidence?: NonNullable<Json>
          expected_improvement?: number | null
          hypothesis?: string
          id?: string
          name?: string
          params?: NonNullable<Json>
          robustness?: number | null
          status?: string
          updated_at?: string
          warnings?: NonNullable<Json>
        }
        Relationships: []
      }
      research_daily_selections: {
        Row: {
          comparable_universe: number
          created_at: string
          eligible_universe: number
          engine_version: string
          lane: string
          ranked_count: number
          runners_up: NonNullable<Json>
          score: number | null
          selected_at: string
          selection_close: number | null
          session_date: string
          ticker: string | null
          universe_basis: string
        }
        ComputedFields: never
        Insert: {
          comparable_universe: number
          created_at?: string
          eligible_universe: number
          engine_version: string
          lane: string
          ranked_count: number
          runners_up?: NonNullable<Json>
          score?: number | null
          selected_at: string
          selection_close?: number | null
          session_date: string
          ticker?: string | null
          universe_basis: string
        }
        Update: {
          comparable_universe?: number
          created_at?: string
          eligible_universe?: number
          engine_version?: string
          lane?: string
          ranked_count?: number
          runners_up?: NonNullable<Json>
          score?: number | null
          selected_at?: string
          selection_close?: number | null
          session_date?: string
          ticker?: string | null
          universe_basis?: string
        }
        Relationships: []
      }
      research_dead_ends: {
        Row: {
          created_at: string
          edge: number | null
          hits: number
          id: string
          label: string
          lane: string
          reason: string
          signature: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edge?: number | null
          hits?: number
          id?: string
          label?: string
          lane: string
          reason?: string
          signature: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          edge?: number | null
          hits?: number
          id?: string
          label?: string
          lane?: string
          reason?: string
          signature?: string
          updated_at?: string
        }
        Relationships: []
      }
      research_findings: {
        Row: {
          adopted: boolean
          change_summary: string
          confidence: number | null
          created_at: string
          edge: number | null
          evidence: NonNullable<Json>
          generation: number
          hypothesis: string
          id: string
          lane: string
          lead_note: string | null
          name: string
          objections: NonNullable<Json>
          params: NonNullable<Json>
          robustness: number | null
          verdict: string
        }
        ComputedFields: never
        Insert: {
          adopted?: boolean
          change_summary?: string
          confidence?: number | null
          created_at?: string
          edge?: number | null
          evidence?: NonNullable<Json>
          generation?: number
          hypothesis?: string
          id?: string
          lane: string
          lead_note?: string | null
          name: string
          objections?: NonNullable<Json>
          params?: NonNullable<Json>
          robustness?: number | null
          verdict?: string
        }
        Update: {
          adopted?: boolean
          change_summary?: string
          confidence?: number | null
          created_at?: string
          edge?: number | null
          evidence?: NonNullable<Json>
          generation?: number
          hypothesis?: string
          id?: string
          lane?: string
          lead_note?: string | null
          name?: string
          objections?: NonNullable<Json>
          params?: NonNullable<Json>
          robustness?: number | null
          verdict?: string
        }
        Relationships: []
      }
      research_horizon_predictions: {
        Row: {
          benchmark_return_pct: number | null
          created_at: string
          entry_price: number
          evaluate_on: string
          evaluated_at: string | null
          exit_price: number | null
          factors: NonNullable<Json>
          formula: NonNullable<Json>
          formula_version: string | null
          horizon: string
          id: string
          lane: string
          note: string | null
          outcome: string
          predicted_at: string
          prediction_date: string
          researcher_name: string
          return_pct: number | null
          score: number | null
          strategy_id: string | null
          successful: boolean | null
          ticker: string
        }
        ComputedFields: never
        Insert: {
          benchmark_return_pct?: number | null
          created_at?: string
          entry_price: number
          evaluate_on: string
          evaluated_at?: string | null
          exit_price?: number | null
          factors?: NonNullable<Json>
          formula?: NonNullable<Json>
          formula_version?: string | null
          horizon: string
          id?: string
          lane: string
          note?: string | null
          outcome?: string
          predicted_at?: string
          prediction_date: string
          researcher_name: string
          return_pct?: number | null
          score?: number | null
          strategy_id?: string | null
          successful?: boolean | null
          ticker: string
        }
        Update: {
          benchmark_return_pct?: number | null
          created_at?: string
          entry_price?: number
          evaluate_on?: string
          evaluated_at?: string | null
          exit_price?: number | null
          factors?: NonNullable<Json>
          formula?: NonNullable<Json>
          formula_version?: string | null
          horizon?: string
          id?: string
          lane?: string
          note?: string | null
          outcome?: string
          predicted_at?: string
          prediction_date?: string
          researcher_name?: string
          return_pct?: number | null
          score?: number | null
          strategy_id?: string | null
          successful?: boolean | null
          ticker?: string
        }
        Relationships: [
          {
            foreignKeyName: "research_horizon_predictions_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      research_notebook: {
        Row: {
          accepted: boolean
          conclusion: string
          created_at: string
          edge: number | null
          experiment_no: number
          generation: number
          horizons: NonNullable<Json>
          id: string
          lane: string
          new_value: string
          previous_value: string
          result: string
          variable: string
        }
        ComputedFields: never
        Insert: {
          accepted?: boolean
          conclusion?: string
          created_at?: string
          edge?: number | null
          experiment_no?: number
          generation?: number
          horizons?: NonNullable<Json>
          id?: string
          lane: string
          new_value?: string
          previous_value?: string
          result?: string
          variable?: string
        }
        Update: {
          accepted?: boolean
          conclusion?: string
          created_at?: string
          edge?: number | null
          experiment_no?: number
          generation?: number
          horizons?: NonNullable<Json>
          id?: string
          lane?: string
          new_value?: string
          previous_value?: string
          result?: string
          variable?: string
        }
        Relationships: []
      }
      research_queue_states: {
        Row: {
          as_of: string
          created_at: string
          id: string
          provider: string
          state: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          as_of: string
          created_at?: string
          id?: string
          provider: string
          state: NonNullable<Json>
        }
        Update: {
          as_of?: string
          created_at?: string
          id?: string
          provider?: string
          state?: NonNullable<Json>
        }
        Relationships: []
      }
      research_runs: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          id: string
          kind: string
          summary: NonNullable<Json>
          warnings: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          kind?: string
          summary?: NonNullable<Json>
          warnings?: NonNullable<Json>
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          kind?: string
          summary?: NonNullable<Json>
          warnings?: NonNullable<Json>
        }
        Relationships: []
      }
      research_selection_evaluations: {
        Row: {
          benchmark_return_pct: number | null
          created_at: string
          entry_date: string | null
          entry_price: number | null
          excess_return_pct: number | null
          exit_date: string | null
          exit_price: number | null
          horizon_sessions: number
          lane: string
          matured_at: string | null
          return_pct: number | null
          session_date: string
          status: string
          ticker: string
        }
        ComputedFields: never
        Insert: {
          benchmark_return_pct?: number | null
          created_at?: string
          entry_date?: string | null
          entry_price?: number | null
          excess_return_pct?: number | null
          exit_date?: string | null
          exit_price?: number | null
          horizon_sessions: number
          lane: string
          matured_at?: string | null
          return_pct?: number | null
          session_date: string
          status?: string
          ticker: string
        }
        Update: {
          benchmark_return_pct?: number | null
          created_at?: string
          entry_date?: string | null
          entry_price?: number | null
          excess_return_pct?: number | null
          exit_date?: string | null
          exit_price?: number | null
          horizon_sessions?: number
          lane?: string
          matured_at?: string | null
          return_pct?: number | null
          session_date?: string
          status?: string
          ticker?: string
        }
        Relationships: [
          {
            foreignKeyName: "research_selection_evaluations_lane_session_date_fkey"
            columns: ["lane", "session_date"]
            isOneToOne: false
            referencedRelation: "research_daily_selections"
            referencedColumns: ["lane", "session_date"]
          },
        ]
      }
      researcher_beliefs: {
        Row: {
          avg_return_in: number | null
          avg_return_out: number | null
          band: string
          characteristic: string
          confidence: number
          confirmations: number
          created_at: string
          direction: string
          down_market_lift: number | null
          failures: number
          first_half_lift: number | null
          first_seen_on: string
          horizon: string
          hypothesis: string
          id: string
          kind: string
          lane: string
          last_tested_on: string | null
          lift: number | null
          note: string | null
          sample_size: number
          second_half_lift: number | null
          status: string
          up_market_lift: number | null
          updated_at: string
          win_rate_in: number | null
          win_rate_out: number | null
        }
        ComputedFields: never
        Insert: {
          avg_return_in?: number | null
          avg_return_out?: number | null
          band: string
          characteristic: string
          confidence?: number
          confirmations?: number
          created_at?: string
          direction: string
          down_market_lift?: number | null
          failures?: number
          first_half_lift?: number | null
          first_seen_on?: string
          horizon: string
          hypothesis: string
          id?: string
          kind: string
          lane: string
          last_tested_on?: string | null
          lift?: number | null
          note?: string | null
          sample_size?: number
          second_half_lift?: number | null
          status?: string
          up_market_lift?: number | null
          updated_at?: string
          win_rate_in?: number | null
          win_rate_out?: number | null
        }
        Update: {
          avg_return_in?: number | null
          avg_return_out?: number | null
          band?: string
          characteristic?: string
          confidence?: number
          confirmations?: number
          created_at?: string
          direction?: string
          down_market_lift?: number | null
          failures?: number
          first_half_lift?: number | null
          first_seen_on?: string
          horizon?: string
          hypothesis?: string
          id?: string
          kind?: string
          lane?: string
          last_tested_on?: string | null
          lift?: number | null
          note?: string | null
          sample_size?: number
          second_half_lift?: number | null
          status?: string
          up_market_lift?: number | null
          updated_at?: string
          win_rate_in?: number | null
          win_rate_out?: number | null
        }
        Relationships: []
      }
      researcher_daily_ledger: {
        Row: {
          action: string | null
          created_at: string
          daily_return_pct: number
          engine_version: string
          equity: number
          held_ticker: string | null
          lane: string
          pnl: number
          pnl_pct: number
          session_date: string
          strategy_id: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          created_at?: string
          daily_return_pct: number
          engine_version?: string
          equity: number
          held_ticker?: string | null
          lane: string
          pnl: number
          pnl_pct: number
          session_date: string
          strategy_id?: string | null
        }
        Update: {
          action?: string | null
          created_at?: string
          daily_return_pct?: number
          engine_version?: string
          equity?: number
          held_ticker?: string | null
          lane?: string
          pnl?: number
          pnl_pct?: number
          session_date?: string
          strategy_id?: string | null
        }
        Relationships: []
      }
      researcher_examples: {
        Row: {
          benchmark_return_pct: number | null
          conditions: NonNullable<Json>
          created_at: string
          example_date: string
          factors: NonNullable<Json>
          horizon: string
          id: string
          lane: string
          regime: string | null
          resolved_on: string | null
          return_pct: number | null
          score: number | null
          source: string
          source_id: string
          successful: boolean | null
          ticker: string
        }
        ComputedFields: never
        Insert: {
          benchmark_return_pct?: number | null
          conditions?: NonNullable<Json>
          created_at?: string
          example_date: string
          factors?: NonNullable<Json>
          horizon: string
          id?: string
          lane: string
          regime?: string | null
          resolved_on?: string | null
          return_pct?: number | null
          score?: number | null
          source: string
          source_id: string
          successful?: boolean | null
          ticker: string
        }
        Update: {
          benchmark_return_pct?: number | null
          conditions?: NonNullable<Json>
          created_at?: string
          example_date?: string
          factors?: NonNullable<Json>
          horizon?: string
          id?: string
          lane?: string
          regime?: string | null
          resolved_on?: string | null
          return_pct?: number | null
          score?: number | null
          source?: string
          source_id?: string
          successful?: boolean | null
          ticker?: string
        }
        Relationships: []
      }
      researcher_formula_champions: {
        Row: {
          formula_id: string
          lane: string
          revision: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          formula_id: string
          lane: string
          revision?: number
          updated_at?: string
        }
        Update: {
          formula_id?: string
          lane?: string
          revision?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "researcher_formula_champions_lane_formula_id_fkey"
            columns: ["lane", "formula_id"]
            isOneToOne: false
            referencedRelation: "researcher_formula_versions"
            referencedColumns: ["lane", "id"]
          },
        ]
      }
      researcher_formula_experiments: {
        Row: {
          created_at: string
          evaluated_sessions: number
          formula_id: string
          formula_spec: NonNullable<Json>
          hypothesis_name: string
          id: string
          lane: string
          metrics_achieved: NonNullable<Json>
          opportunities: number
          regime_context: NonNullable<Json>
          rejection_reason: string
          resurrectable: boolean
          seasonal_niche: string | null
          target_holding_days: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          evaluated_sessions: number
          formula_id: string
          formula_spec: NonNullable<Json>
          hypothesis_name: string
          id?: string
          lane: string
          metrics_achieved: NonNullable<Json>
          opportunities: number
          regime_context: NonNullable<Json>
          rejection_reason: string
          resurrectable?: boolean
          seasonal_niche?: string | null
          target_holding_days: number
        }
        Update: {
          created_at?: string
          evaluated_sessions?: number
          formula_id?: string
          formula_spec?: NonNullable<Json>
          hypothesis_name?: string
          id?: string
          lane?: string
          metrics_achieved?: NonNullable<Json>
          opportunities?: number
          regime_context?: NonNullable<Json>
          rejection_reason?: string
          resurrectable?: boolean
          seasonal_niche?: string | null
          target_holding_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "researcher_formula_experiments_lane_formula_id_fkey"
            columns: ["lane", "formula_id"]
            isOneToOne: false
            referencedRelation: "researcher_formula_versions"
            referencedColumns: ["lane", "id"]
          },
        ]
      }
      researcher_formula_versions: {
        Row: {
          created_at: string
          evaluation_start: string | null
          formula_spec: NonNullable<Json>
          id: string
          in_sample_metrics: NonNullable<Json>
          lane: string
          out_of_sample_metrics: NonNullable<Json>
          promoted_at: string | null
          promotion_policy: Json | null
          retired_at: string | null
          review_after_sessions: number
          skeptic_stress_score: number | null
          status: string
          target_holding_days: number
          validation_evidence: Json | null
          version_number: number
          version_tag: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          evaluation_start?: string | null
          formula_spec: NonNullable<Json>
          id?: string
          in_sample_metrics?: NonNullable<Json>
          lane: string
          out_of_sample_metrics?: NonNullable<Json>
          promoted_at?: string | null
          promotion_policy?: Json | null
          retired_at?: string | null
          review_after_sessions?: number
          skeptic_stress_score?: number | null
          status: string
          target_holding_days: number
          validation_evidence?: Json | null
          version_number: number
          version_tag: string
        }
        Update: {
          created_at?: string
          evaluation_start?: string | null
          formula_spec?: NonNullable<Json>
          id?: string
          in_sample_metrics?: NonNullable<Json>
          lane?: string
          out_of_sample_metrics?: NonNullable<Json>
          promoted_at?: string | null
          promotion_policy?: Json | null
          retired_at?: string | null
          review_after_sessions?: number
          skeptic_stress_score?: number | null
          status?: string
          target_holding_days?: number
          validation_evidence?: Json | null
          version_number?: number
          version_tag?: string
        }
        Relationships: []
      }
      researcher_holding_benchmarks: {
        Row: {
          created_at: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      researcher_results: {
        Row: {
          created_at: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      researcher_seasonality_patterns: {
        Row: {
          created_at: string
          evidence: NonNullable<Json>
          evidence_summary: string
          id: string
          identifier: string
          lane: string
          pattern_type: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          evidence: NonNullable<Json>
          evidence_summary: string
          id?: string
          identifier: string
          lane: string
          pattern_type: string
          status?: string
        }
        Update: {
          created_at?: string
          evidence?: NonNullable<Json>
          evidence_summary?: string
          id?: string
          identifier?: string
          lane?: string
          pattern_type?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "researcher_seasonality_patterns_lane_fkey"
            columns: ["lane"]
            isOneToOne: false
            referencedRelation: "researcher_formula_champions"
            referencedColumns: ["lane"]
          },
        ]
      }
      researchers: {
        Row: {
          best_edge: number | null
          best_evidence: NonNullable<Json>
          best_params: Json | null
          created_at: string
          enabled: boolean
          experiments_run: number
          focus: string
          generation: number
          id: string
          lane: string
          last_run_at: string | null
          mission: string
          name: string
          params: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          best_edge?: number | null
          best_evidence?: NonNullable<Json>
          best_params?: Json | null
          created_at?: string
          enabled?: boolean
          experiments_run?: number
          focus?: string
          generation?: number
          id?: string
          lane: string
          last_run_at?: string | null
          mission?: string
          name: string
          params?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          best_edge?: number | null
          best_evidence?: NonNullable<Json>
          best_params?: Json | null
          created_at?: string
          enabled?: boolean
          experiments_run?: number
          focus?: string
          generation?: number
          id?: string
          lane?: string
          last_run_at?: string | null
          mission?: string
          name?: string
          params?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      scan_runs: {
        Row: {
          bars_as_of: string | null
          created_at: string
          id: string
          note: string | null
          run_date: string
          scored_count: number
          status: string
          universe_size: number
        }
        ComputedFields: never
        Insert: {
          bars_as_of?: string | null
          created_at?: string
          id?: string
          note?: string | null
          run_date: string
          scored_count?: number
          status?: string
          universe_size?: number
        }
        Update: {
          bars_as_of?: string | null
          created_at?: string
          id?: string
          note?: string | null
          run_date?: string
          scored_count?: number
          status?: string
          universe_size?: number
        }
        Relationships: []
      }
      scan_scores: {
        Row: {
          close: number
          factors: NonNullable<Json>
          id: string
          invalidation: string | null
          rank: number
          run_id: string
          score: number
          sma20: number | null
          ticker: string
          tradeable: boolean
        }
        ComputedFields: never
        Insert: {
          close: number
          factors?: NonNullable<Json>
          id?: string
          invalidation?: string | null
          rank: number
          run_id: string
          score: number
          sma20?: number | null
          ticker: string
          tradeable?: boolean
        }
        Update: {
          close?: number
          factors?: NonNullable<Json>
          id?: string
          invalidation?: string | null
          rank?: number
          run_id?: string
          score?: number
          sma20?: number | null
          ticker?: string
          tradeable?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "scan_scores_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "scan_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      sec_filings: {
        Row: {
          accepted_at: string | null
          accession_number: string
          cik: string
          company: string
          document_url: string | null
          filing_date: string
          first_seen_at: string
          form: string
          index_url: string
          items: string
          report_date: string | null
          tickers: string[]
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accession_number: string
          cik: string
          company: string
          document_url?: string | null
          filing_date: string
          first_seen_at?: string
          form: string
          index_url: string
          items?: string
          report_date?: string | null
          tickers?: string[]
        }
        Update: {
          accepted_at?: string | null
          accession_number?: string
          cik?: string
          company?: string
          document_url?: string | null
          filing_date?: string
          first_seen_at?: string
          form?: string
          index_url?: string
          items?: string
          report_date?: string | null
          tickers?: string[]
        }
        Relationships: []
      }
      shared_news_articles: {
        Row: {
          article_key: string
          excerpt: string
          first_seen_at: string
          provider: string
          published_at: string
          record_key: string
          revised_at: string | null
          source_url: string
          symbols: string[]
          title: string
        }
        ComputedFields: never
        Insert: {
          article_key: string
          excerpt?: string
          first_seen_at?: string
          provider: string
          published_at: string
          record_key: string
          revised_at?: string | null
          source_url: string
          symbols?: string[]
          title: string
        }
        Update: {
          article_key?: string
          excerpt?: string
          first_seen_at?: string
          provider?: string
          published_at?: string
          record_key?: string
          revised_at?: string | null
          source_url?: string
          symbols?: string[]
          title?: string
        }
        Relationships: []
      }
      shared_news_runs: {
        Row: {
          created_at: string
          end_at: string
          failure_reason: string | null
          id: string
          provider: string
          received: number
          requests: number
          saved: number
          start_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_at: string
          failure_reason?: string | null
          id?: string
          provider: string
          received?: number
          requests?: number
          saved?: number
          start_at: string
          status: string
        }
        Update: {
          created_at?: string
          end_at?: string
          failure_reason?: string | null
          id?: string
          provider?: string
          received?: number
          requests?: number
          saved?: number
          start_at?: string
          status?: string
        }
        Relationships: []
      }
      sports_cleanup_audit: {
        Row: {
          category: string
          created_at: string
          deleted_count: number
          id: string
          reason: string
          record_keys: string[]
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          deleted_count: number
          id?: string
          reason: string
          record_keys: string[]
        }
        Update: {
          category?: string
          created_at?: string
          deleted_count?: number
          id?: string
          reason?: string
          record_keys?: string[]
        }
        Relationships: []
      }
      sports_daily_pnl: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_entities: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_events: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_formula_rankings: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_formula_scores: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_formulas: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_holdings: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_relationships: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_schedule_evidence: {
        Row: {
          details: NonNullable<Json>
          event_date: string
          event_id: string
          first_seen_at: string
          league: string
          league_id: string
          name: string
          record_key: string
          source: string
          starts_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          details?: NonNullable<Json>
          event_date: string
          event_id: string
          first_seen_at?: string
          league: string
          league_id: string
          name: string
          record_key: string
          source: string
          starts_at?: string | null
          status: string
        }
        Update: {
          details?: NonNullable<Json>
          event_date?: string
          event_id?: string
          first_seen_at?: string
          league?: string
          league_id?: string
          name?: string
          record_key?: string
          source?: string
          starts_at?: string | null
          status?: string
        }
        Relationships: []
      }
      sports_score_components: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_source_evidence: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_source_runs: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_stock_evaluations: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_test_runs: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      sports_universe_history: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          record_key: string
          schema_version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload: NonNullable<Json>
          record_key: string
          schema_version?: number
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          record_key?: string
          schema_version?: number
        }
        Relationships: []
      }
      strategies: {
        Row: {
          builtin: boolean
          created_at: string
          description: string
          id: string
          name: string
          params: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          builtin?: boolean
          created_at?: string
          description?: string
          id?: string
          name: string
          params?: NonNullable<Json>
        }
        Update: {
          builtin?: boolean
          created_at?: string
          description?: string
          id?: string
          name?: string
          params?: NonNullable<Json>
        }
        Relationships: []
      }
      trades: {
        Row: {
          auto_managed: boolean
          broker_order_id: string | null
          created_at: string
          dollars: number
          entry_at: string | null
          entry_date: string
          entry_price: number
          exit_at: string | null
          exit_date: string | null
          exit_price: number | null
          filled_qty: number | null
          hold_days: number
          hold_horizon: string | null
          hold_target_date: string | null
          horizon_history: NonNullable<Json>
          id: string
          kept: number | null
          kind: string
          mode: string
          owning_researcher: string | null
          position_type: string
          profit: number | null
          review_date: string | null
          same_day_at: string | null
          same_day_pct: number | null
          same_day_price: number | null
          same_day_profit: number | null
          status: string
          status_note: string | null
          strategy_id: string | null
          ticker: string
        }
        ComputedFields: never
        Insert: {
          auto_managed?: boolean
          broker_order_id?: string | null
          created_at?: string
          dollars: number
          entry_at?: string | null
          entry_date: string
          entry_price: number
          exit_at?: string | null
          exit_date?: string | null
          exit_price?: number | null
          filled_qty?: number | null
          hold_days?: number
          hold_horizon?: string | null
          hold_target_date?: string | null
          horizon_history?: NonNullable<Json>
          id?: string
          kept?: number | null
          kind?: string
          mode?: string
          owning_researcher?: string | null
          position_type?: string
          profit?: number | null
          review_date?: string | null
          same_day_at?: string | null
          same_day_pct?: number | null
          same_day_price?: number | null
          same_day_profit?: number | null
          status?: string
          status_note?: string | null
          strategy_id?: string | null
          ticker: string
        }
        Update: {
          auto_managed?: boolean
          broker_order_id?: string | null
          created_at?: string
          dollars?: number
          entry_at?: string | null
          entry_date?: string
          entry_price?: number
          exit_at?: string | null
          exit_date?: string | null
          exit_price?: number | null
          filled_qty?: number | null
          hold_days?: number
          hold_horizon?: string | null
          hold_target_date?: string | null
          horizon_history?: NonNullable<Json>
          id?: string
          kept?: number | null
          kind?: string
          mode?: string
          owning_researcher?: string | null
          position_type?: string
          profit?: number | null
          review_date?: string | null
          same_day_at?: string | null
          same_day_pct?: number | null
          same_day_price?: number | null
          same_day_profit?: number | null
          status?: string
          status_note?: string | null
          strategy_id?: string | null
          ticker?: string
        }
        Relationships: [
          {
            foreignKeyName: "trades_strategy_id_fkey"
            columns: ["strategy_id"]
            isOneToOne: false
            referencedRelation: "strategies"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_reports: {
        Row: {
          assistant_id: string
          backtest_version: string
          comparable_signals: number
          conclusion: string
          confidence: string
          created_at: string
          data_quality: string
          data_source: string
          dedupe_key: string
          direction: string
          entry_conditions: NonNullable<Json>
          exit_conditions: NonNullable<Json>
          formula: NonNullable<Json>
          history_end: string | null
          history_start: string | null
          id: string
          lane: string
          limitations: NonNullable<Json>
          lookback_sessions: number
          reason: string
          results: NonNullable<Json>
          sample_size: number
          scientist_name: string
          signal_at: string
          signal_date: string
          signal_strength: number | null
          strategy_id: string
          strategy_version: string
          ticker: string
        }
        ComputedFields: never
        Insert: {
          assistant_id: string
          backtest_version: string
          comparable_signals?: number
          conclusion: string
          confidence: string
          created_at?: string
          data_quality?: string
          data_source?: string
          dedupe_key: string
          direction: string
          entry_conditions?: NonNullable<Json>
          exit_conditions?: NonNullable<Json>
          formula?: NonNullable<Json>
          history_end?: string | null
          history_start?: string | null
          id?: string
          lane: string
          limitations?: NonNullable<Json>
          lookback_sessions?: number
          reason?: string
          results?: NonNullable<Json>
          sample_size?: number
          scientist_name: string
          signal_at?: string
          signal_date: string
          signal_strength?: number | null
          strategy_id: string
          strategy_version: string
          ticker: string
        }
        Update: {
          assistant_id?: string
          backtest_version?: string
          comparable_signals?: number
          conclusion?: string
          confidence?: string
          created_at?: string
          data_quality?: string
          data_source?: string
          dedupe_key?: string
          direction?: string
          entry_conditions?: NonNullable<Json>
          exit_conditions?: NonNullable<Json>
          formula?: NonNullable<Json>
          history_end?: string | null
          history_start?: string | null
          id?: string
          lane?: string
          limitations?: NonNullable<Json>
          lookback_sessions?: number
          reason?: string
          results?: NonNullable<Json>
          sample_size?: number
          scientist_name?: string
          signal_at?: string
          signal_date?: string
          signal_strength?: number | null
          strategy_id?: string
          strategy_version?: string
          ticker?: string
        }
        Relationships: []
      }
      watchlist_candidates: {
        Row: {
          approved_at: string | null
          best_pick_ever: boolean
          hold_until: string | null
          last_seen_date: string | null
          status: string
          streak_days: number
          ticker: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          best_pick_ever?: boolean
          hold_until?: string | null
          last_seen_date?: string | null
          status?: string
          streak_days?: number
          ticker: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          best_pick_ever?: boolean
          hold_until?: string | null
          last_seen_date?: string | null
          status?: string
          streak_days?: number
          ticker?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bar_dates_present: {
        Args: Record<PropertyKey, never>
        Returns: {
          bar_date: string
          ticker_count: number
        }[]
      }
      bar_dates_present_since: {
        Args: { p_start: string }
        Returns: {
          bar_date: string
          ticker_count: number
        }[]
      }
      byob_activate: {
        Args: { p_model: string; p_revision: number; p_ticker: string }
        Returns: boolean
      }
      claim_next_engineer_task: {
        Args: { p_runner_id: string }
        Returns: {
          actions_minutes: number | null
          approved_at: string | null
          approved_by: string | null
          archived: boolean
          base_sha: string | null
          branch_name: string | null
          build_passed: boolean
          checkpoint_id: string | null
          classification: string | null
          classification_label: string | null
          commit_sha: string | null
          completed_at: string | null
          complexity: number | null
          cost_actual_usd: number | null
          cost_estimate_usd: number
          created_at: string
          created_by: string | null
          deployment_note: string | null
          deployment_status: string
          diagnosis: Json | null
          diff_content: string | null
          diff_stats: Json | null
          duration_seconds: number | null
          expected_files: string[] | null
          files_modified: string[] | null
          firewall: Json | null
          has_migration: boolean
          heartbeat_at: string | null
          id: string
          locked_at: string | null
          locked_by: string | null
          migration_approved: boolean
          migration_sql: string | null
          plan_summary: string | null
          prompt: string
          retry_count: number
          revision_feedback: string | null
          risk_notes: string | null
          runner_id: string | null
          scope: Json | null
          scope_violations: Json | null
          status: string
          tests_planned: string[] | null
          tokens_used: number
          updated_at: string
          verification: Json | null
          verified_sha: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "engineer_tasks"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      formula_archive_candidate: {
        Args: {
          p_id: string
          p_metrics: Json
          p_niche?: string
          p_opportunities: number
          p_reason: string
          p_regime: Json
          p_resurrectable?: boolean
          p_sessions: number
        }
        Returns: string
      }
      formula_assert_promotion: {
        Args: { p_evidence: Json; p_policy: Json }
        Returns: undefined
      }
      formula_assert_spec: { Args: { p_spec: Json }; Returns: undefined }
      formula_promote_candidate: {
        Args: { p_evidence: Json; p_expected_champion: string; p_id: string }
        Returns: string
      }
      formula_register_candidate: {
        Args: {
          p_holding: number
          p_lane: string
          p_name: string
          p_policy: Json
          p_spec: Json
          p_start: string
        }
        Returns: {
          created_at: string
          evaluation_start: string | null
          formula_spec: NonNullable<Json>
          id: string
          in_sample_metrics: NonNullable<Json>
          lane: string
          out_of_sample_metrics: NonNullable<Json>
          promoted_at: string | null
          promotion_policy: Json | null
          retired_at: string | null
          review_after_sessions: number
          skeptic_stress_score: number | null
          status: string
          target_holding_days: number
          validation_evidence: Json | null
          version_number: number
          version_tag: string
        }
        SetofOptions: {
          from: "*"
          to: "researcher_formula_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      heartbeat_engineer_task: {
        Args: { p_runner_id: string; p_task_id: string }
        Returns: boolean
      }
      intraday_session_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          bar_count: number
          session_date: string
        }[]
      }
      intraday_storage_report: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      market_data_baseline: {
        Args: Record<PropertyKey, never>
        Returns: {
          first_date: string
          last_date: string
          row_count: number
          ticker_count: number
        }[]
      }
      market_data_ticker_ranges: {
        Args: Record<PropertyKey, never>
        Returns: {
          first_date: string
          last_date: string
          ticker: string
        }[]
      }
      prune_intraday_bars: {
        Args: { p_now?: string }
        Returns: {
          five_minute_deleted: number
          hourly_deleted: number
        }[]
      }
      scan_input: {
        Args: { p_days: number; p_limit: number; p_offset: number }
        Returns: {
          bars: Json
          ticker: string
        }[]
      }
      sports_cleanup_records: {
        Args: { p_category: string; p_keys: string[]; p_reason: string }
        Returns: number
      }
      sports_storage_access_check: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      sports_storage_report: { Args: Record<PropertyKey, never>; Returns: Json }
      sports_storage_tables: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      sports_verify_storage: { Args: Record<PropertyKey, never>; Returns: Json }
      sweep_stalled_engineer_tasks: {
        Args: Record<PropertyKey, never>
        Returns: number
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
