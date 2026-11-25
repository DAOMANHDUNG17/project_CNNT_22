-- Included inside a reviewed transaction. Production requires separate approval.
-- Requires the approved postgres owner connection. No changes to managed Auth.
\set ON_ERROR_STOP on
DO $owner_guard$ BEGIN
  IF current_user <> 'postgres' THEN RAISE EXCEPTION 'Auth read boundary requires the reviewed owner'; END IF;
END $owner_guard$;
CREATE SCHEMA warehouse_private AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA warehouse_private FROM PUBLIC, anon, authenticated, service_role RESTRICT;
CREATE VIEW warehouse_private.linked_auth_accounts
  WITH (security_barrier=true,security_invoker=false)
AS SELECT a.id,a.email FROM auth.users a
WHERE EXISTS(SELECT 1 FROM public.users u WHERE u.auth_user_id=a.id);
REVOKE ALL ON TABLE warehouse_private.linked_auth_accounts
  FROM PUBLIC,anon,authenticated,service_role RESTRICT;
CREATE FUNCTION warehouse_private.auth_email_exists(candidate_email text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,pg_temp
AS $function$
  SELECT EXISTS(SELECT 1 FROM auth.users a
    WHERE pg_catalog.lower(a.email)=pg_catalog.lower(candidate_email));
$function$;
REVOKE ALL ON FUNCTION warehouse_private.auth_email_exists(text)
  FROM PUBLIC,anon,authenticated,service_role RESTRICT;
