-- DISPOSABLE TEST BRANCH ONLY. Apply all migrations and runtime-role-grants.sql first.
-- Execute through a connection authenticated as sketchlet_runtime, never the owner.
-- Run the entire file together. Test rows are rolled back. Identity sequences may advance.
BEGIN;
SET LOCAL search_path TO public, pg_catalog;

DO $$
DECLARE
  account_key uuid := gen_random_uuid();
  second_account uuid := gen_random_uuid();
  drawing_key uuid := gen_random_uuid();
  trio_key uuid := gen_random_uuid();
  group_key uuid := gen_random_uuid();
  announcement_key uuid := gen_random_uuid();
  guest text := md5(gen_random_uuid()::text) || md5(gen_random_uuid()::text);
  account_owner text := md5(gen_random_uuid()::text) || md5(gen_random_uuid()::text);
  other_owner text := md5(gen_random_uuid()::text) || md5(gen_random_uuid()::text);
  revision text;
  outcome jsonb;
BEGIN
  IF current_user <> 'sketchlet_runtime' OR session_user <> 'sketchlet_runtime' THEN
    RAISE EXCEPTION 'Use an actual sketchlet_runtime connection on the disposable test branch';
  END IF;
  IF has_schema_privilege(current_user,'public','CREATE')
    OR has_database_privilege(current_user,current_database(),'CREATE') THEN
    RAISE EXCEPTION 'Runtime must not have schema/database creation privileges';
  END IF;

  -- Registration upsert and avatar update.
  INSERT INTO sketchlet_accounts(id,clerk_instance,clerk_user_id,owner_hash)
    VALUES(account_key,'runtime-check',account_key::text,account_owner)
    ON CONFLICT(clerk_instance,clerk_user_id) DO UPDATE SET clerk_user_id=EXCLUDED.clerk_user_id;
  INSERT INTO sketchlet_accounts(id,clerk_instance,clerk_user_id,owner_hash)
    VALUES(second_account,'runtime-check',second_account::text,other_owner);
  UPDATE sketchlet_accounts SET avatar_key='runtime-check/avatar.png' WHERE id=account_key;
  PERFORM id FROM sketchlet_accounts WHERE id=account_key FOR UPDATE;

  INSERT INTO sketchlet_prompts(day,title) VALUES('1900-01-01','runtime check')
    ON CONFLICT(day) DO UPDATE SET day=EXCLUDED.day;
  INSERT INTO sketchlet_profiles(owner_hash,display_name) VALUES(guest,'runtime check')
    ON CONFLICT(owner_hash) DO UPDATE SET display_name=EXCLUDED.display_name,updated_at=now();
  INSERT INTO sketchlet_drawings(id,prompt_day,owner_hash,object_key)
    VALUES(drawing_key,'1900-01-01',guest,'runtime-check/' || drawing_key);
  PERFORM id FROM sketchlet_drawings WHERE id=drawing_key FOR UPDATE;
  INSERT INTO sketchlet_votes(drawing_id,voter_hash,stars) VALUES(drawing_key,other_owner,3)
    ON CONFLICT(drawing_id,voter_hash) DO UPDATE SET stars=EXCLUDED.stars;
  INSERT INTO sketchlet_rate_limits(key_hash,window_start,request_count)
    VALUES('runtime-check:' || drawing_key,now(),1)
    ON CONFLICT(key_hash) DO UPDATE SET window_start=now(),request_count=sketchlet_rate_limits.request_count+1;

  -- Timed start, immutable round-key update, publication, and report deduplication.
  INSERT INTO sketchlet_timed_prompts(day,prompts) VALUES('1900-01-01','["bird","singing bird","sleepy singing bird"]')
    ON CONFLICT(day) DO UPDATE SET day=EXCLUDED.day;
  INSERT INTO sketchlet_timed_entries(id,owner_hash,prompt_day,prompts)
    SELECT trio_key,other_owner,day,prompts FROM sketchlet_timed_prompts WHERE day='1900-01-01'
    ON CONFLICT(owner_hash,prompt_day) DO UPDATE SET owner_hash=EXCLUDED.owner_hash;
  UPDATE sketchlet_timed_entries SET object_keys='["runtime-check/a","runtime-check/b","runtime-check/c"]',published_at=now()
    WHERE id=trio_key;
  PERFORM id FROM sketchlet_timed_entries WHERE id=trio_key FOR UPDATE;
  INSERT INTO sketchlet_reports(timed_entry_id,reporter_hash,category)
    VALUES(trio_key,guest,'spam'),(trio_key,account_owner,'personal')
    ON CONFLICT(timed_entry_id,reporter_hash) DO NOTHING;
  INSERT INTO sketchlet_reports(drawing_id,reporter_hash,category) VALUES(drawing_key,other_owner,'spam')
    ON CONFLICT(drawing_id,reporter_hash) DO NOTHING;

  -- Invoker functions must work under runtime table permissions, not owner permissions.
  INSERT INTO sketchlet_guest_transfers(guest_hash,token_hash,expires_at)
    VALUES(guest,'runtime-check:' || drawing_key,now()+interval '15 minutes')
    ON CONFLICT(guest_hash) DO UPDATE SET token_hash=EXCLUDED.token_hash,expires_at=EXCLUDED.expires_at,account_id=NULL,result=NULL;
  SELECT md5(sketchlet_guest_plan(account_key,guest)::text) INTO revision;
  outcome := sketchlet_redeem_transfer(account_key,'runtime-check:' || drawing_key,revision,'{}'::jsonb);
  IF outcome ? 'error' OR (SELECT count(*) FROM sketchlet_reports WHERE timed_entry_id=trio_key)<>1 THEN
    RAISE EXCEPTION 'Transfer/linking or timed report deduplication failed';
  END IF;

  INSERT INTO sketchlet_groups(id,name,owner_id) VALUES(group_key,'check ' || left(group_key::text,20),account_key);
  INSERT INTO sketchlet_group_members(group_id,account_id,status) VALUES(group_key,account_key,'active');
  outcome := sketchlet_group_action(second_account,group_key,'request',NULL,'{}'::jsonb);
  IF outcome ? 'error' THEN RAISE EXCEPTION 'Group request failed'; END IF;
  outcome := sketchlet_group_action(account_key,group_key,'approve',second_account,'{}'::jsonb);
  IF outcome ? 'error' THEN RAISE EXCEPTION 'Group approval failed'; END IF;
  outcome := sketchlet_group_action(account_key,group_key,'transfer',second_account,'{}'::jsonb);
  IF outcome ? 'error' THEN RAISE EXCEPTION 'Group ownership transfer failed'; END IF;

  INSERT INTO sketchlet_admin_oauth(state_hash,verifier,expires_at) VALUES(drawing_key::text,'check',now());
  DELETE FROM sketchlet_admin_oauth WHERE state_hash=drawing_key::text;
  INSERT INTO sketchlet_admin_sessions(token_hash,github_id,github_login,expires_at)
    VALUES(drawing_key::text,'runtime-check','runtime-check',now());
  DELETE FROM sketchlet_admin_sessions WHERE token_hash=drawing_key::text;
  INSERT INTO sketchlet_announcements(id,title,body,slug)
    VALUES(announcement_key,'runtime check','test',sketchlet_announcement_slug('runtime check',announcement_key));
  UPDATE sketchlet_announcements SET version=version+1,updated_at=now() WHERE id=announcement_key;
  INSERT INTO sketchlet_drawing_moderation(drawing_id,status,public_reason,updated_by)
    VALUES(drawing_key,'hidden','runtime check','runtime-check')
    ON CONFLICT(drawing_id) DO UPDATE SET status=EXCLUDED.status,public_reason=EXCLUDED.public_reason,updated_by=EXCLUDED.updated_by,updated_at=now();
  INSERT INTO sketchlet_timed_moderation(entry_id,hidden_reason) VALUES(trio_key,'runtime check')
    ON CONFLICT(entry_id) DO UPDATE SET hidden_reason=EXCLUDED.hidden_reason;
  IF EXISTS(SELECT 1 FROM sketchlet_public_timed_entries WHERE id=trio_key)
    OR EXISTS(SELECT 1 FROM sketchlet_public_drawings WHERE id=drawing_key) THEN
    RAISE EXCEPTION 'Hidden artwork remains public';
  END IF;
  INSERT INTO sketchlet_admin_actions(actor_github_id,actor_login,action,target_type,target_id)
    VALUES('runtime-check','runtime-check','hide','timed_trio',trio_key::text);
  DELETE FROM sketchlet_timed_moderation WHERE entry_id=trio_key;
  IF NOT EXISTS(SELECT 1 FROM sketchlet_public_timed_entries WHERE id=trio_key) THEN
    RAISE EXCEPTION 'Restored trio remains unavailable';
  END IF;
  INSERT INTO sketchlet_admin_actions(actor_github_id,actor_login,action,target_type,target_id)
    VALUES('runtime-check','runtime-check','restore','timed_trio',trio_key::text);
  UPDATE sketchlet_reports SET status='resolved',resolved_at=now(),resolved_by='runtime-check' WHERE timed_entry_id=trio_key;

  -- Each forbidden operation must fail with insufficient_privilege (42501).
  BEGIN
    EXECUTE 'CREATE TABLE public.sketchlet_runtime_forbidden(id integer)';
    RAISE EXCEPTION 'Runtime unexpectedly created a public table';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    ALTER TABLE sketchlet_drawings ADD COLUMN runtime_forbidden integer;
    RAISE EXCEPTION 'Runtime unexpectedly altered an application table';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    UPDATE sketchlet_admin_actions SET private_note='tampered' WHERE false;
    RAISE EXCEPTION 'Runtime unexpectedly has audit update access';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    DELETE FROM sketchlet_admin_actions WHERE false;
    RAISE EXCEPTION 'Runtime unexpectedly has audit delete access';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END;
$$;

ROLLBACK;
