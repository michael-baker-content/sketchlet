import { randomUUID } from 'node:crypto';
import { PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { easternDate } from '../src/prompts.js';
import { timedPrompts } from '../src/timed-game.js';
import { drawingIdPattern, reportInput } from './moderation.mjs';
import { trioPath } from '../src/drawing-links.js';

export async function handleTimed(req, res, pathname, { sql, storage, bucket, owner, json, fail, body, imageBytes, sendImage, limitReport }) {
  const present = row => ({ id:row.id, date:row.day, prompts:row.prompts, published:!!row.published_at,
    mine:row.owner_hash === owner, displayName:row.display_name || '', url:trioPath(row.id,row.prompts[2]),
    ...(row.hidden_reason != null ? { removed:true, reason:row.hidden_reason } : {}),
    images:row.published_at && row.hidden_reason == null ? [0,1,2].map(i => `/api/timed/entries/${row.id}/image/${i}`) : [] });
  const select = id => sql`SELECT e.*,e.prompt_day::text AS day,p.display_name,m.hidden_reason FROM sketchlet_timed_entries e
    LEFT JOIN sketchlet_profiles p ON p.owner_hash=e.owner_hash
    LEFT JOIN sketchlet_timed_moderation m ON m.entry_id=e.id WHERE e.id=${id}::uuid`;
  if (pathname === '/api/timed/today' && req.method === 'GET') {
    const day = easternDate();
    const entries = await sql`SELECT e.*,e.prompt_day::text AS day,p.display_name,m.hidden_reason FROM sketchlet_timed_entries e
      LEFT JOIN sketchlet_profiles p ON p.owner_hash=e.owner_hash
      LEFT JOIN sketchlet_timed_moderation m ON m.entry_id=e.id
      WHERE e.owner_hash=${owner} AND (e.prompt_day=${day}::date OR e.published_at IS NULL) ORDER BY e.prompt_day DESC`;
    json(res,200,{ date:day, entries:entries.map(present) }); return;
  }
  if (pathname === '/api/timed/start' && req.method === 'POST') {
    const day = easternDate(), id = randomUUID(), prompts = timedPrompts(day);
    // Once a date has started, every visitor receives the same stored expansions.
    const [daily] = await sql`INSERT INTO sketchlet_timed_prompts(day,prompts) VALUES (${day},${JSON.stringify(prompts)}::jsonb)
      ON CONFLICT(day) DO UPDATE SET day=EXCLUDED.day RETURNING prompts`;
    const [row] = await sql`INSERT INTO sketchlet_timed_entries(id,owner_hash,prompt_day,prompts) VALUES (${id},${owner},${day},${JSON.stringify(daily.prompts)}::jsonb)
      ON CONFLICT(owner_hash,prompt_day) DO UPDATE SET owner_hash=EXCLUDED.owner_hash RETURNING *,prompt_day::text AS day,
      (SELECT display_name FROM sketchlet_profiles WHERE owner_hash=${owner}) AS display_name,
      (SELECT hidden_reason FROM sketchlet_timed_moderation WHERE entry_id=sketchlet_timed_entries.id) AS hidden_reason`;
    json(res,200,{...present(row),created:row.id===id}); return;
  }
  if (['/api/timed/gallery','/api/timed/mine'].includes(pathname) && req.method === 'GET') {
    const mine = pathname === '/api/timed/mine';
    const pageSize = mine ? 5 : 24;
    const url = new URL(req.url,'https://sketchlet.invalid');
    const cursor = url.searchParams.get('before');
    if (cursor && !/^\d{4}-\d{2}-\d{2}\|[a-f0-9-]{36}$/i.test(cursor)) fail(400,'invalid gallery cursor');
    const [before,id] = cursor ? cursor.split('|') : [null,null];
    if (cursor) {
      if(!drawingIdPattern.test(id.toLowerCase()))fail(400,'invalid gallery cursor');
      try { timedPrompts(before); } catch { fail(400,'invalid gallery cursor'); }
    }
    // Owner history includes removal notices, never unpublished games or hidden images.
    // Ownership comes only from the shared verified-account/guest resolver.
    const rows = mine ? await sql`SELECT e.*,e.prompt_day::text AS day,p.display_name,m.hidden_reason
      FROM sketchlet_timed_entries e
      LEFT JOIN sketchlet_profiles p ON p.owner_hash=e.owner_hash
      LEFT JOIN sketchlet_timed_moderation m ON m.entry_id=e.id
      WHERE e.owner_hash=${owner} AND e.published_at IS NOT NULL
        AND (${before}::date IS NULL OR (e.prompt_day,e.id) < (${before}::date,${id}::uuid))
      ORDER BY e.prompt_day DESC,e.id DESC LIMIT ${pageSize+1}`
      : await sql`SELECT e.*,e.prompt_day::text AS day,p.display_name FROM sketchlet_public_timed_entries e
      LEFT JOIN sketchlet_profiles p ON p.owner_hash=e.owner_hash
      WHERE (${before}::date IS NULL OR (prompt_day,e.id) < (${before}::date,${id}::uuid))
      ORDER BY prompt_day DESC,id DESC LIMIT 25`;
    const page = rows.slice(0,pageSize);
    json(res,200,{ entries:page.map(present), next:rows.length>pageSize ? `${page.at(-1).day}|${page.at(-1).id}` : null }); return;
  }
  const match = pathname.match(/^\/api\/timed\/entries\/([a-f0-9-]{36})(?:\/(round|image)\/([0-2])|\/(publish|report))?$/i);
  if (!match || !drawingIdPattern.test(match[1].toLowerCase())) fail(404,'timed drawing not found');
  const [row] = await select(match[1]);
  if (!row || row.hidden_reason != null || (!row.published_at && row.owner_hash !== owner)) fail(404,'timed drawing not found');
  if (req.method === 'POST' && match[4] === 'report') {
    if (!row.published_at) fail(404,'timed drawing not found');
    const input = reportInput(await body(req));
    await limitReport();
    await sql`INSERT INTO sketchlet_reports(timed_entry_id,reporter_hash,category,explanation)
      SELECT id,${owner},${input.category},${input.explanation} FROM sketchlet_public_timed_entries WHERE id=${row.id}
      ON CONFLICT(timed_entry_id,reporter_hash) DO NOTHING`;
    json(res,200,{ reported:true }); return;
  }
  if (req.method === 'GET' && !match[2] && !match[4]) { json(res,200,present(row)); return; }
  if (req.method === 'GET' && match[2] === 'image' && row.published_at) {
    await sendImage(res,row.object_keys[Number(match[3])]); return;
  }
  if (req.method !== 'POST' || row.owner_hash !== owner) fail(403,'this timed drawing belongs to someone else');
  if (match[4] === 'publish') {
    if (row.object_keys.some(key => !key)) fail(409,'save all three drawings before publishing');
    const [published] = await sql`UPDATE sketchlet_timed_entries SET published_at=COALESCE(published_at,now()) WHERE id=${row.id} RETURNING *,prompt_day::text AS day,
      (SELECT display_name FROM sketchlet_profiles WHERE owner_hash=${owner}) AS display_name`;
    json(res,200,present(published)); return;
  }
  if (match[2] === 'round') {
    if (row.published_at) fail(409,'published drawings are final');
    const input = await body(req), bytes = await imageBytes(input.image), index = Number(match[3]);
    // Immutable per-round objects avoid races between retries and publication.
    if (!row.object_keys[index]) {
      const uniqueKey = `timed/${row.id}/${index}-${randomUUID()}.png`;
      await storage.send(new PutObjectCommand({ Bucket:bucket, Key:uniqueKey, Body:bytes, ContentType:'image/png' }));
      const updated = await sql`UPDATE sketchlet_timed_entries SET object_keys=jsonb_set(object_keys,ARRAY[${String(index)}],to_jsonb(${uniqueKey}::text))
        WHERE id=${row.id} AND published_at IS NULL AND object_keys->>${index}::int IS NULL RETURNING id`;
      if (!updated.length) {
        try { await storage.send(new DeleteObjectCommand({Bucket:bucket,Key:uniqueKey})); } catch { /* Retry cleanup must never alter the saved trio. */ }
      }
    }
    json(res,200,{ saved:true }); return;
  }
  fail(404,'timed drawing not found');
}
