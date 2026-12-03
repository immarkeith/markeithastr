CREATE FUNCTION public.sports_storage_access_check() RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT
  (SELECT count(*)=15 AND bool_and(c.relrowsecurity AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relname=ANY(public.sports_storage_tables() || ARRAY['sports_cleanup_audit']))
  AND NOT has_function_privilege('anon','public.sports_storage_report()','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.sports_storage_report()','EXECUTE')
  AND NOT has_function_privilege('anon','public.sports_cleanup_records(text,text[],text)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.sports_cleanup_records(text,text[],text)','EXECUTE')
  AND NOT has_function_privilege('anon','public.sports_verify_storage()','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.sports_verify_storage()','EXECUTE')
$$;
REVOKE ALL ON FUNCTION public.sports_storage_access_check() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sports_storage_access_check() TO service_role;