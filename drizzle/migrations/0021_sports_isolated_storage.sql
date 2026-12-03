CREATE TABLE public.sports_formulas (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), record_key text NOT NULL UNIQUE, schema_version integer NOT NULL DEFAULT 1 CHECK(schema_version > 0), payload jsonb NOT NULL CHECK(jsonb_typeof(payload) = 'object'), created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.sports_formulas TO service_role;
ALTER TABLE public.sports_formulas ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_formula_scores (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_formula_scores TO service_role;
ALTER TABLE public.sports_formula_scores ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_formula_rankings (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_formula_rankings TO service_role;
ALTER TABLE public.sports_formula_rankings ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_daily_pnl (LIKE public.sports_formulas INCLUDING ALL);
GRANT SELECT, INSERT ON public.sports_daily_pnl TO service_role;
ALTER TABLE public.sports_daily_pnl ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_holdings (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_holdings TO service_role;
ALTER TABLE public.sports_holdings ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_stock_evaluations (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_stock_evaluations TO service_role;
ALTER TABLE public.sports_stock_evaluations ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_score_components (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_score_components TO service_role;
ALTER TABLE public.sports_score_components ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_test_runs (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_test_runs TO service_role;
ALTER TABLE public.sports_test_runs ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_entities (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_entities TO service_role;
ALTER TABLE public.sports_entities ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_relationships (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_relationships TO service_role;
ALTER TABLE public.sports_relationships ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_events (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_events TO service_role;
ALTER TABLE public.sports_events ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_source_runs (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_source_runs TO service_role;
ALTER TABLE public.sports_source_runs ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_source_evidence (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_source_evidence TO service_role;
ALTER TABLE public.sports_source_evidence ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_universe_history (LIKE public.sports_formulas INCLUDING ALL);
GRANT ALL ON public.sports_universe_history TO service_role;
ALTER TABLE public.sports_universe_history ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.sports_cleanup_audit (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category text NOT NULL, record_keys text[] NOT NULL, reason text NOT NULL, deleted_count bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.sports_cleanup_audit TO service_role;
ALTER TABLE public.sports_cleanup_audit ENABLE ROW LEVEL SECURITY;

-- No browser policies: service_role bypasses RLS. Explicitly remove any inherited/default grants.
REVOKE ALL ON public.sports_formulas, public.sports_formula_scores, public.sports_formula_rankings, public.sports_daily_pnl, public.sports_holdings, public.sports_stock_evaluations, public.sports_score_components, public.sports_test_runs, public.sports_entities, public.sports_relationships, public.sports_events, public.sports_source_runs, public.sports_source_evidence, public.sports_universe_history, public.sports_cleanup_audit FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.sports_storage_tables() RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT ARRAY['sports_formulas','sports_formula_scores','sports_formula_rankings','sports_daily_pnl','sports_holdings','sports_stock_evaluations','sports_score_components','sports_test_runs','sports_entities','sports_relationships','sports_events','sports_source_runs','sports_source_evidence','sports_universe_history']::text[]
$$;
REVOKE ALL ON FUNCTION public.sports_storage_tables() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sports_storage_tables() TO service_role;

CREATE FUNCTION public.sports_immutable_record() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN RAISE EXCEPTION 'Sports historical P&L and cleanup audit cannot be edited or deleted'; END $$;
REVOKE ALL ON FUNCTION public.sports_immutable_record() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER sports_pnl_immutable BEFORE UPDATE OR DELETE ON public.sports_daily_pnl FOR EACH ROW EXECUTE FUNCTION public.sports_immutable_record();
CREATE TRIGGER sports_cleanup_immutable BEFORE UPDATE OR DELETE ON public.sports_cleanup_audit FOR EACH ROW EXECUTE FUNCTION public.sports_immutable_record();

CREATE FUNCTION public.sports_storage_report() RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE t text; n bigint; rows jsonb := '[]'::jsonb;
BEGIN
 FOREACH t IN ARRAY public.sports_storage_tables() || ARRAY['sports_cleanup_audit'] LOOP
  EXECUTE format('SELECT count(*) FROM public.%I',t) INTO n;
  rows := rows || jsonb_build_array(jsonb_build_object('category',t,'row_count',n,'total_bytes',pg_total_relation_size(format('public.%I',t)::regclass)));
 END LOOP;
 RETURN jsonb_build_object('database_bytes',pg_database_size(current_database()),'categories',rows,'automatic_pruning',false);
END $$;
REVOKE ALL ON FUNCTION public.sports_storage_report() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sports_storage_report() TO service_role;

CREATE FUNCTION public.sports_cleanup_records(p_category text, p_keys text[], p_reason text) RETURNS bigint LANGUAGE plpgsql SET search_path=public AS $$
DECLARE removed bigint;
BEGIN
 IF p_category IS NULL OR NOT (p_category = ANY(public.sports_storage_tables())) OR p_category='sports_daily_pnl' THEN RAISE EXCEPTION 'Select one removable Sports category; P&L is protected'; END IF;
 IF p_keys IS NULL OR cardinality(p_keys) NOT BETWEEN 1 AND 1000 OR EXISTS(SELECT 1 FROM unnest(p_keys) k WHERE k IS NULL OR length(btrim(k))=0) OR p_reason IS NULL OR length(btrim(p_reason))=0 THEN RAISE EXCEPTION 'Explicit record keys (1 to 1000) and a reason required'; END IF;
 EXECUTE format('DELETE FROM public.%I WHERE record_key = ANY($1)',p_category) USING p_keys;
 GET DIAGNOSTICS removed=ROW_COUNT;
 INSERT INTO public.sports_cleanup_audit(category,record_keys,reason,deleted_count) VALUES(p_category,p_keys,p_reason,removed);
 RETURN removed;
END $$;
REVOKE ALL ON FUNCTION public.sports_cleanup_records(text,text[],text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sports_cleanup_records(text,text[],text) TO service_role;

-- Real table tests run inside a deliberately rolled-back subtransaction; fixtures never persist.
CREATE FUNCTION public.sports_verify_storage() RETURNS jsonb LANGUAGE plpgsql SET search_path=public AS $$
DECLARE t text; other text; k text := 'phase1-verification-' || gen_random_uuid()::text; before_counts jsonb := '{}'::jsonb; n bigint; removed bigint; cases integer := 0; unchanged boolean;
BEGIN
 IF EXISTS(SELECT 1 FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace ns ON ns.oid=r.relnamespace WHERE ns.nspname='public' AND r.relname=ANY(public.sports_storage_tables()) AND c.contype='f') THEN RAISE EXCEPTION 'Sports categories must have no cross-category foreign keys'; END IF;
 BEGIN
  FOREACH t IN ARRAY public.sports_storage_tables() LOOP
   EXECUTE format('INSERT INTO public.%I(record_key,payload) VALUES($1,$2)',t) USING k,jsonb_build_object('fixture',true,'formula_key',k,'pnl_decimal','12.34567890123456789');
   EXECUTE format('INSERT INTO public.%I(record_key,payload) VALUES($1,$2) ON CONFLICT(record_key) DO NOTHING',t) USING k,'{}'::jsonb;
   EXECUTE format('SELECT count(*) FROM public.%I WHERE record_key=$1',t) INTO n USING k;
   IF n<>1 THEN RAISE EXCEPTION 'Idempotency failed: %',t; END IF;
  END LOOP;
  FOREACH t IN ARRAY public.sports_storage_tables() LOOP
   IF t='sports_daily_pnl' THEN CONTINUE; END IF;
   removed := public.sports_cleanup_records(t,ARRAY[k],'Disposable Phase 1 verification');
   IF removed<>1 THEN RAISE EXCEPTION 'Cleanup failed: %',t; END IF;
   EXECUTE format('SELECT count(*) FROM public.%I WHERE record_key=$1',t) INTO n USING k;
   IF n<>0 THEN RAISE EXCEPTION 'Selected category retained fixture: %',t; END IF;
   FOREACH other IN ARRAY public.sports_storage_tables() LOOP
    IF other=t THEN CONTINUE; END IF;
    EXECUTE format('SELECT count(*) FROM public.%I WHERE record_key=$1',other) INTO n USING k;
    IF n<>1 THEN RAISE EXCEPTION 'Deleting % affected %',t,other; END IF;
   END LOOP;
   SELECT payload->>'pnl_decimal'='12.34567890123456789' INTO unchanged FROM public.sports_daily_pnl WHERE record_key=k;
   IF unchanged IS DISTINCT FROM true THEN RAISE EXCEPTION 'P&L changed'; END IF;
   EXECUTE format('INSERT INTO public.%I(record_key,payload) VALUES($1,$2)',t) USING k,jsonb_build_object('fixture',true,'formula_key',k);
   cases := cases+1;
  END LOOP;
  BEGIN UPDATE public.sports_daily_pnl SET payload='{}'::jsonb WHERE record_key=k; RAISE EXCEPTION 'P&L update allowed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Sports historical P&L and cleanup audit cannot be edited or deleted' THEN RAISE; END IF; END;
  BEGIN DELETE FROM public.sports_daily_pnl WHERE record_key=k; RAISE EXCEPTION 'P&L deletion allowed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Sports historical P&L and cleanup audit cannot be edited or deleted' THEN RAISE; END IF; END;
  BEGIN PERFORM public.sports_cleanup_records('daily_bars',ARRAY[k],'Must fail'); RAISE EXCEPTION 'Shared bars cleanup allowed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Select one removable Sports category; P&L is protected' THEN RAISE; END IF; END;
  BEGIN PERFORM public.sports_cleanup_records('sports_daily_pnl',ARRAY[k],'Must fail'); RAISE EXCEPTION 'P&L cleanup allowed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Select one removable Sports category; P&L is protected' THEN RAISE; END IF; END;
  BEGIN PERFORM public.sports_cleanup_records('sports_formula_scores',ARRAY[]::text[],'Must fail'); RAISE EXCEPTION 'Unscoped cleanup allowed'; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'Explicit record keys (1 to 1000) and a reason required' THEN RAISE; END IF; END;
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='Rollback disposable verification';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 FOREACH t IN ARRAY public.sports_storage_tables() LOOP
  EXECUTE format('SELECT count(*) FROM public.%I WHERE record_key=$1',t) INTO n USING k;
  IF n<>0 THEN RAISE EXCEPTION 'Verification left fixtures: %',t; END IF;
 END LOOP;
 SELECT count(*) INTO n FROM public.sports_cleanup_audit WHERE record_keys=ARRAY[k];
 IF n<>0 THEN RAISE EXCEPTION 'Verification left cleanup audit fixtures'; END IF;
 RETURN jsonb_build_object('verified',true,'idempotency_categories',14,'deletion_cases',cases,'pnl_immutable',true,'shared_bars_protected',true,'fixtures_rolled_back',true);
END $$;
REVOKE ALL ON FUNCTION public.sports_verify_storage() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sports_verify_storage() TO service_role;

COMMENT ON TABLE public.sports_formulas IS 'Sports-only versioned snapshots. All payloads are complete, self-contained JSON; historical identifiers are intentionally not foreign keys.';
COMMENT ON TABLE public.sports_daily_pnl IS 'Immutable mathematical paper P&L. Record key must include stream/mode and session; retrospective and prospective results remain separate. Decimal amounts are strings for lossless precision.';
COMMENT ON TABLE public.sports_formula_rankings IS 'Self-contained dated ranking snapshots, readable after corresponding score records are removed.';
COMMENT ON FUNCTION public.sports_cleanup_records(text,text[],text) IS 'Manual, explicit single-category cleanup only. No schedules, no cascades, no permanent bar or P&L deletion.';