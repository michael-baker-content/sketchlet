import { neon } from '@neondatabase/serverless';

export function createAdminStore(databaseUrl) {
  const sql = neon(databaseUrl);
  return {
    async announcements() {
      return sql`SELECT id,title,body,description,slug,version,published_at,updated_at,
        CASE WHEN status='scheduled' AND published_at<=now() THEN 'published' ELSE status END AS status
        FROM sketchlet_announcements ORDER BY updated_at DESC,id DESC LIMIT 100`;
    },
    async saveAnnouncement(input,user) {
      const [,rows] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.id},0))`,
        sql`WITH previous AS MATERIALIZED (SELECT * FROM sketchlet_announcements WHERE id=${input.id}),
        changed AS (
          INSERT INTO sketchlet_announcements(id,title,body,description,slug,status,published_at)
          SELECT ${input.id},${input.title},${input.body},${input.description},sketchlet_announcement_slug(${input.title},${input.id}::uuid),${input.status},
            CASE WHEN ${input.status}='draft' THEN NULL WHEN ${input.status}='scheduled' THEN ${input.publishAt}::timestamptz ELSE now() END
          WHERE ${input.version}=0
          ON CONFLICT(id) DO NOTHING RETURNING *
        ), edited AS (
          UPDATE sketchlet_announcements SET title=${input.title},body=${input.body},description=${input.description},slug=coalesce(slug,sketchlet_announcement_slug(title,id)),status=${input.status},
            published_at=CASE WHEN ${input.status}='draft' THEN NULL WHEN ${input.status}='scheduled' THEN ${input.publishAt}::timestamptz
              WHEN published_at<=now() THEN published_at ELSE now() END,version=version+1,updated_at=now()
          WHERE id=${input.id} AND version=${input.version} AND ${input.version}>0 RETURNING *
        ), saved AS (SELECT * FROM changed UNION ALL SELECT * FROM edited),
        audit AS (
          INSERT INTO sketchlet_admin_actions(actor_github_id,actor_login,action,target_type,target_id,before_state,after_state)
          SELECT ${user.id},${user.login},'announcement_saved','announcement',s.id::text,
            (SELECT jsonb_build_object('status',p.status,'title',p.title,'version',p.version) FROM previous p),
            jsonb_build_object('status',s.status,'title',s.title,'version',s.version,'published_at',s.published_at) FROM saved s
        ) SELECT * FROM saved`,
      ]);
      return rows[0];
    },
    async limit(key) {
      const [row] = await sql`INSERT INTO sketchlet_rate_limits(key_hash,window_start,request_count)
        VALUES (${key},now(),1) ON CONFLICT(key_hash) DO UPDATE SET
        request_count=CASE WHEN sketchlet_rate_limits.window_start<now()-interval '1 minute' THEN 1 ELSE sketchlet_rate_limits.request_count+1 END,
        window_start=CASE WHEN sketchlet_rate_limits.window_start<now()-interval '1 minute' THEN now() ELSE sketchlet_rate_limits.window_start END
        RETURNING request_count`;
      return row.request_count <= 10;
    },
    async saveState(hash, verifier, previous) {
      await sql.transaction([
        sql`DELETE FROM sketchlet_admin_oauth WHERE expires_at<=now() OR state_hash=${previous}`,
        sql`INSERT INTO sketchlet_admin_oauth(state_hash,verifier,expires_at) VALUES (${hash},${verifier},now()+interval '10 minutes')`,
      ]);
    },
    async consumeState(hash) {
      // DELETE ... RETURNING atomically consumes the challenge across all instances.
      const [row] = await sql`DELETE FROM sketchlet_admin_oauth WHERE state_hash=${hash} AND expires_at>now() RETURNING verifier`;
      return row;
    },
    async createSession(hash, user, previous) {
      await sql.transaction([
        sql`DELETE FROM sketchlet_admin_sessions WHERE expires_at<=now() OR token_hash=${previous}`,
        sql`INSERT INTO sketchlet_admin_sessions(token_hash,github_id,github_login,expires_at)
          VALUES (${hash},${user.id},${user.login},now()+interval '8 hours')`,
        sql`INSERT INTO sketchlet_admin_actions(actor_github_id,actor_login,action,target_type)
          VALUES (${user.id},${user.login},'sign_in','admin_session')`,
      ]);
    },
    async session(hash) {
      const [row] = await sql`SELECT github_id AS id,github_login AS login,expires_at
        FROM sketchlet_admin_sessions WHERE token_hash=${hash} AND expires_at>now()`;
      return row;
    },
    async logout(hash, user) {
      // Only an actual revocation creates an audit entry, including concurrent requests.
      await sql`WITH removed AS (DELETE FROM sketchlet_admin_sessions WHERE token_hash=${hash} RETURNING github_id)
        INSERT INTO sketchlet_admin_actions(actor_github_id,actor_login,action,target_type)
        SELECT github_id,${user.login},'sign_out','admin_session' FROM removed`;
    },
    async activity(before = null) {
      return sql`SELECT id::text,actor_login,action,target_type,target_id,before_state,after_state,private_note,created_at
        FROM sketchlet_admin_actions
        WHERE (${before}::bigint IS NULL OR (created_at,id)<(SELECT created_at,id FROM sketchlet_admin_actions WHERE id=${before}::bigint))
        ORDER BY created_at DESC,id DESC LIMIT 6`;
    },
    async submissions(before, filter) {
      return sql`SELECT d.id,d.prompt_day::text AS date,p.title AS prompt,profile.display_name,
        CASE WHEN c.drawing_id IS NOT NULL THEN 'hidden' ELSE coalesce(m.status,'public') END AS status,
        coalesce(c.reason,m.public_reason,'') AS reason,c.drawing_id IS NOT NULL AS link_conflict,
        (SELECT count(*)::int FROM sketchlet_reports r WHERE r.drawing_id=d.id AND r.status='open') AS reports
        FROM sketchlet_drawings d JOIN sketchlet_prompts p ON p.day=d.prompt_day
        LEFT JOIN sketchlet_profiles profile ON profile.owner_hash=d.owner_hash
        LEFT JOIN sketchlet_drawing_moderation m ON m.drawing_id=d.id
        LEFT JOIN sketchlet_link_conflicts c ON c.drawing_id=d.id
        WHERE (${filter}='all' OR CASE WHEN c.drawing_id IS NOT NULL THEN 'hidden' ELSE coalesce(m.status,'public') END=${filter})
          AND (${before}::uuid IS NULL OR (d.created_at,d.id)<(SELECT created_at,id FROM sketchlet_drawings WHERE id=${before}::uuid))
        ORDER BY d.created_at DESC,d.id DESC LIMIT 25`;
    },
    async image(id) {
      const [row] = await sql`SELECT object_key FROM sketchlet_drawings WHERE id=${id}`;
      return row?.object_key;
    },
    async moderate(id, input, user) {
      const status = input.action === 'hide' ? 'hidden' : 'public';
      // Lock the submission before reading its previous state so concurrent admin
      // decisions cannot record the same stale before-state in the audit trail.
      const [, actions] = await sql.transaction([
        sql`SELECT id FROM sketchlet_drawings WHERE id=${id} FOR UPDATE`,
        sql`WITH previous AS MATERIALIZED (
          SELECT d.id,coalesce(m.status,'public') AS status,coalesce(m.public_reason,'') AS reason
          FROM sketchlet_drawings d LEFT JOIN sketchlet_drawing_moderation m ON m.drawing_id=d.id WHERE d.id=${id}
            AND (${status}<>'public' OR NOT EXISTS(SELECT 1 FROM sketchlet_link_conflicts c WHERE c.drawing_id=d.id))
        ), changed AS (
          INSERT INTO sketchlet_drawing_moderation(drawing_id,status,public_reason,updated_by)
          SELECT id,${status},${input.reason},${user.id} FROM previous WHERE true
          ON CONFLICT(drawing_id) DO UPDATE SET status=EXCLUDED.status,public_reason=EXCLUDED.public_reason,
            updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING drawing_id
        ) INSERT INTO sketchlet_admin_actions(actor_github_id,actor_login,action,target_type,target_id,before_state,after_state,private_note)
          SELECT ${user.id},${user.login},${input.action},'drawing',p.id::text,
            jsonb_build_object('status',p.status,'reason',p.reason),jsonb_build_object('status',${status}::text,'reason',${input.reason}::text),${input.note}
          FROM previous p JOIN changed c ON c.drawing_id=p.id RETURNING id`,
      ]);
      return actions.length > 0;
    },
    async clearName(id, note, user) {
      const [, actions] = await sql.transaction([
        sql`SELECT profile.owner_hash FROM sketchlet_profiles profile JOIN sketchlet_drawings d ON d.owner_hash=profile.owner_hash WHERE d.id=${id} FOR UPDATE OF profile`,
        sql`WITH previous AS MATERIALIZED (
          SELECT p.owner_hash,p.display_name FROM sketchlet_profiles p JOIN sketchlet_drawings d ON d.owner_hash=p.owner_hash WHERE d.id=${id}
        ), changed AS (
          UPDATE sketchlet_profiles SET display_name='',updated_at=now() WHERE owner_hash IN (SELECT owner_hash FROM previous) RETURNING owner_hash
        ) INSERT INTO sketchlet_admin_actions(actor_github_id,actor_login,action,target_type,target_id,before_state,after_state,private_note)
          SELECT ${user.id},${user.login},'clear_name','profile',p.owner_hash,jsonb_build_object('name',p.display_name),jsonb_build_object('name',''),${note}
          FROM previous p JOIN changed c USING(owner_hash) RETURNING id`,
      ]);
      return actions.length > 0;
    },
    async timedSubmissions(before, filter) {
      return sql`SELECT e.id,e.id AS timed_entry_id,e.prompt_day::text AS date,e.prompts->>2 AS prompt,profile.display_name,
        CASE WHEN m.entry_id IS NULL THEN 'public' ELSE 'hidden' END AS status,m.hidden_reason AS reason,
        (SELECT count(*)::int FROM sketchlet_reports r WHERE r.timed_entry_id=e.id AND r.status='open') AS reports
        FROM sketchlet_timed_entries e
        LEFT JOIN sketchlet_profiles profile ON profile.owner_hash=e.owner_hash
        LEFT JOIN sketchlet_timed_moderation m ON m.entry_id=e.id
        WHERE e.published_at IS NOT NULL
          AND (${filter}='all' OR CASE WHEN m.entry_id IS NULL THEN 'public' ELSE 'hidden' END=${filter})
          AND (${before}::uuid IS NULL OR (e.created_at,e.id)<(SELECT created_at,id FROM sketchlet_timed_entries WHERE id=${before}::uuid))
        ORDER BY e.created_at DESC,e.id DESC LIMIT 25`;
    },
    async timedImage(id, index) {
      const [row] = await sql`SELECT object_keys->>${index}::int AS key FROM sketchlet_timed_entries
        WHERE id=${id} AND published_at IS NOT NULL`;
      return row?.key;
    },
    async moderateTimed(id, input, user) {
      const hiding = input.action === 'hide';
      const [,actions] = await sql.transaction([
        sql`SELECT id FROM sketchlet_timed_entries WHERE id=${id} AND published_at IS NOT NULL FOR UPDATE`,
        sql`WITH previous AS MATERIALIZED (
          SELECT e.id,m.hidden_reason FROM sketchlet_timed_entries e
          LEFT JOIN sketchlet_timed_moderation m ON m.entry_id=e.id WHERE e.id=${id} AND e.published_at IS NOT NULL
        ), hidden AS (
          INSERT INTO sketchlet_timed_moderation(entry_id,hidden_reason)
          SELECT id,${input.reason} FROM previous WHERE ${hiding}::boolean
          ON CONFLICT(entry_id) DO UPDATE SET hidden_reason=EXCLUDED.hidden_reason
        ), restored AS (
          DELETE FROM sketchlet_timed_moderation WHERE entry_id IN (SELECT id FROM previous) AND NOT ${hiding}::boolean
        ) INSERT INTO sketchlet_admin_actions(actor_github_id,actor_login,action,target_type,target_id,before_state,after_state,private_note)
          SELECT ${user.id},${user.login},${input.action},'timed_trio',id::text,
            jsonb_build_object('status',CASE WHEN hidden_reason IS NULL THEN 'public' ELSE 'hidden' END,'reason',hidden_reason),
            jsonb_build_object('status',${hiding ? 'hidden' : 'public'}::text,'reason',${input.reason}::text),${input.note}
          FROM previous RETURNING id`,
      ]);
      return actions.length > 0;
    },
    async reports(before, status) {
      return sql`SELECT r.id::text,r.drawing_id,r.timed_entry_id,r.category,r.explanation,r.status,r.created_at,
        coalesce(d.prompt_day,e.prompt_day)::text AS date,coalesce(p.title,e.prompts->>2) AS prompt,profile.display_name,
        CASE WHEN c.drawing_id IS NOT NULL OR tm.entry_id IS NOT NULL THEN 'hidden' ELSE coalesce(m.status,'public') END AS drawing_status,
        tm.hidden_reason AS reason,
        c.drawing_id IS NOT NULL AS link_conflict
        FROM sketchlet_reports r LEFT JOIN sketchlet_drawings d ON d.id=r.drawing_id
        LEFT JOIN sketchlet_timed_entries e ON e.id=r.timed_entry_id
        LEFT JOIN sketchlet_prompts p ON p.day=d.prompt_day
        LEFT JOIN sketchlet_profiles profile ON profile.owner_hash=coalesce(d.owner_hash,e.owner_hash)
        LEFT JOIN sketchlet_timed_moderation tm ON tm.entry_id=e.id
        LEFT JOIN sketchlet_drawing_moderation m ON m.drawing_id=d.id
        LEFT JOIN sketchlet_link_conflicts c ON c.drawing_id=d.id
        WHERE r.status=${status} AND (${before}::bigint IS NULL OR r.id<${before}::bigint)
        ORDER BY r.id DESC LIMIT 25`;
    },
    async resolveReport(id, note, user) {
      const rows = await sql`WITH changed AS (
        UPDATE sketchlet_reports SET status='resolved',resolved_at=now(),resolved_by=${user.id}
        WHERE id=${id}::bigint AND status='open' RETURNING id
      ) INSERT INTO sketchlet_admin_actions(actor_github_id,actor_login,action,target_type,target_id,before_state,after_state,private_note)
        SELECT ${user.id},${user.login},'resolve_report','report',id::text,'{"status":"open"}'::jsonb,'{"status":"resolved"}'::jsonb,${note}
        FROM changed RETURNING id`;
      return rows.length > 0;
    },
  };
}
