-- Run as the migration owner after applying all migrations.
-- Provision a fresh sketchlet_runtime login separately. This file contains no credentials.
BEGIN;
SET LOCAL search_path TO pg_catalog, public;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'sketchlet_runtime' AND rolcanlogin
      AND NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'Provision a dedicated, unprivileged sketchlet_runtime login first';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname <> 'sketchlet_runtime'
      AND pg_has_role('sketchlet_runtime', oid, 'MEMBER')
  ) OR has_schema_privilege('sketchlet_runtime', 'public', 'CREATE')
    OR has_database_privilege('sketchlet_runtime', current_database(), 'CREATE') THEN
    RAISE EXCEPTION 'Runtime login has role memberships or database/schema creation privileges';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND c.relowner = 'sketchlet_runtime'::regrole
  ) OR EXISTS (
    SELECT 1 FROM pg_namespace WHERE nspowner = 'sketchlet_runtime'::regrole
  ) OR EXISTS (
    SELECT 1 FROM pg_proc WHERE proowner = 'sketchlet_runtime'::regrole
  ) OR EXISTS (
    SELECT 1 FROM pg_type WHERE typowner = 'sketchlet_runtime'::regrole
  ) OR EXISTS (
    SELECT 1 FROM pg_database WHERE datdba = 'sketchlet_runtime'::regrole
  ) THEN
    RAISE EXCEPTION 'Runtime login must not own relations, schemas, functions, types, or databases';
  END IF;
END;
$$;

SET LOCAL search_path TO public, pg_catalog;
GRANT USAGE ON SCHEMA public TO sketchlet_runtime;

GRANT SELECT ON
  sketchlet_accounts, sketchlet_admin_actions, sketchlet_admin_oauth, sketchlet_admin_sessions,
  sketchlet_announcements, sketchlet_drawing_moderation, sketchlet_drawings, sketchlet_group_events,
  sketchlet_group_members, sketchlet_groups, sketchlet_guest_links, sketchlet_guest_transfers,
  sketchlet_link_conflicts, sketchlet_profiles, sketchlet_prompts, sketchlet_public_drawings,
  sketchlet_public_timed_entries, sketchlet_rate_limits, sketchlet_reports, sketchlet_timed_entries,
  sketchlet_timed_moderation, sketchlet_timed_prompts, sketchlet_votes
TO sketchlet_runtime;

GRANT INSERT ON
  sketchlet_accounts, sketchlet_admin_actions, sketchlet_admin_oauth, sketchlet_admin_sessions,
  sketchlet_announcements, sketchlet_drawing_moderation, sketchlet_drawings, sketchlet_group_events,
  sketchlet_group_members, sketchlet_groups, sketchlet_guest_links, sketchlet_guest_transfers,
  sketchlet_link_conflicts, sketchlet_profiles, sketchlet_prompts, sketchlet_rate_limits,
  sketchlet_reports, sketchlet_timed_entries, sketchlet_timed_moderation, sketchlet_timed_prompts, sketchlet_votes
TO sketchlet_runtime;

-- The account and timed entry updates also permit the row locks used by group/admin actions.
GRANT UPDATE (clerk_user_id, avatar_key) ON sketchlet_accounts TO sketchlet_runtime;
GRANT UPDATE (owner_hash) ON sketchlet_drawings TO sketchlet_runtime;
GRANT UPDATE (day) ON sketchlet_prompts, sketchlet_timed_prompts TO sketchlet_runtime;
GRANT UPDATE (owner_hash, object_keys, published_at) ON sketchlet_timed_entries TO sketchlet_runtime;
GRANT UPDATE (display_name, updated_at) ON sketchlet_profiles TO sketchlet_runtime;
GRANT UPDATE (stars) ON sketchlet_votes TO sketchlet_runtime;
GRANT UPDATE (window_start, request_count) ON sketchlet_rate_limits TO sketchlet_runtime;
GRANT UPDATE (status, reporter_hash, resolved_at, resolved_by) ON sketchlet_reports TO sketchlet_runtime;
GRANT UPDATE (status, public_reason, updated_by, updated_at) ON sketchlet_drawing_moderation TO sketchlet_runtime;
GRANT UPDATE (hidden_reason) ON sketchlet_timed_moderation TO sketchlet_runtime;
GRANT UPDATE (token_hash, expires_at, account_id, result) ON sketchlet_guest_transfers TO sketchlet_runtime;
GRANT UPDATE (description, listed, owner_id) ON sketchlet_groups TO sketchlet_runtime;
GRANT UPDATE (role, status) ON sketchlet_group_members TO sketchlet_runtime;
GRANT UPDATE ON sketchlet_announcements TO sketchlet_runtime;

GRANT DELETE ON sketchlet_admin_oauth, sketchlet_admin_sessions, sketchlet_group_members,
  sketchlet_reports, sketchlet_timed_moderation, sketchlet_votes TO sketchlet_runtime;

GRANT EXECUTE ON FUNCTION sketchlet_guest_plan(uuid,text),
  sketchlet_link_guest(uuid,text,text,jsonb), sketchlet_redeem_transfer(uuid,text,text,jsonb),
  sketchlet_group_action(uuid,uuid,text,uuid,jsonb), sketchlet_announcement_slug(text,uuid)
TO sketchlet_runtime;

-- Fail closed on effective excess privileges, including grants through PUBLIC.
-- Do not revoke PUBLIC privileges automatically: other clients may rely on them.
-- Keep this allowlist in sync with the grants above when application SQL changes.
DO $$
DECLARE
  relation record;
  col record;
  privilege text;
  allowed boolean;
  writable jsonb := '{
    "sketchlet_accounts":["clerk_user_id","avatar_key"],
    "sketchlet_drawings":["owner_hash"],
    "sketchlet_prompts":["day"],
    "sketchlet_timed_prompts":["day"],
    "sketchlet_timed_entries":["owner_hash","object_keys","published_at"],
    "sketchlet_profiles":["display_name","updated_at"],
    "sketchlet_votes":["stars"],
    "sketchlet_rate_limits":["window_start","request_count"],
    "sketchlet_reports":["status","reporter_hash","resolved_at","resolved_by"],
    "sketchlet_drawing_moderation":["status","public_reason","updated_by","updated_at"],
    "sketchlet_timed_moderation":["hidden_reason"],
    "sketchlet_guest_transfers":["token_hash","expires_at","account_id","result"],
    "sketchlet_groups":["description","listed","owner_id"],
    "sketchlet_group_members":["role","status"]
  }'::jsonb;
  readable text[] := ARRAY[
    'sketchlet_accounts','sketchlet_admin_actions','sketchlet_admin_oauth','sketchlet_admin_sessions',
    'sketchlet_announcements','sketchlet_drawing_moderation','sketchlet_drawings','sketchlet_group_events',
    'sketchlet_group_members','sketchlet_groups','sketchlet_guest_links','sketchlet_guest_transfers',
    'sketchlet_link_conflicts','sketchlet_profiles','sketchlet_prompts','sketchlet_public_drawings',
    'sketchlet_public_timed_entries','sketchlet_rate_limits','sketchlet_reports','sketchlet_timed_entries',
    'sketchlet_timed_moderation','sketchlet_timed_prompts','sketchlet_votes'
  ];
BEGIN
  FOR relation IN
    SELECT c.oid,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f')
  LOOP
    FOREACH privilege IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] LOOP
      allowed := CASE privilege
        WHEN 'SELECT' THEN relation.relname=ANY(readable)
        WHEN 'INSERT' THEN relation.relname=ANY(readable)
          AND relation.relname NOT IN ('sketchlet_public_drawings','sketchlet_public_timed_entries')
        WHEN 'UPDATE' THEN relation.relname='sketchlet_announcements'
        WHEN 'DELETE' THEN relation.relname IN ('sketchlet_admin_oauth','sketchlet_admin_sessions',
          'sketchlet_group_members','sketchlet_reports','sketchlet_timed_moderation','sketchlet_votes')
        ELSE false
      END;
      IF (NOT allowed AND has_table_privilege('sketchlet_runtime',relation.oid,privilege))
        OR has_table_privilege('sketchlet_runtime',relation.oid,privilege || ' WITH GRANT OPTION') THEN
        RAISE EXCEPTION 'Excess runtime privilege % on public.%',privilege,relation.relname;
      END IF;
    END LOOP;
    FOR col IN SELECT attnum,attname FROM pg_attribute
      WHERE attrelid=relation.oid AND attnum>0 AND NOT attisdropped LOOP
      FOREACH privilege IN ARRAY ARRAY['SELECT','INSERT','UPDATE','REFERENCES'] LOOP
        allowed := CASE privilege
          WHEN 'SELECT' THEN relation.relname=ANY(readable)
          WHEN 'INSERT' THEN relation.relname=ANY(readable)
            AND relation.relname NOT IN ('sketchlet_public_drawings','sketchlet_public_timed_entries')
          WHEN 'UPDATE' THEN relation.relname='sketchlet_announcements'
            OR coalesce((writable->relation.relname) ? col.attname,false)
          ELSE false
        END;
        IF (NOT allowed AND has_column_privilege('sketchlet_runtime',relation.oid,col.attnum,privilege))
          OR has_column_privilege('sketchlet_runtime',relation.oid,col.attnum,privilege || ' WITH GRANT OPTION') THEN
          RAISE EXCEPTION 'Excess runtime privilege % on public.%.%',privilege,relation.relname,col.attname;
        END IF;
      END LOOP;
    END LOOP;
  END LOOP;
END;
$$;

COMMIT;
