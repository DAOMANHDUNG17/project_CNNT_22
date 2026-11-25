-- psql include for reviewed write scripts. The service profile still needs manual project verification.
\set ON_ERROR_STOP on
\if :{?d154_approved_database}
SELECT current_database() = :'d154_approved_database'
   AND current_user = 'postgres'
   AND current_setting('server_version_num')::int BETWEEN 170000 AND 179999
   AS d154_target_ok
\gset
\else
\set d154_target_ok false
\endif
\if :d154_target_ok
\else
DO $guard$ BEGIN
  RAISE EXCEPTION 'Review required. Set d154_approved_database and use the approved PostgreSQL 17 owner connection.';
END $guard$;
\endif
