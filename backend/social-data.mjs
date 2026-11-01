import { neon } from '@neondatabase/serverless';

// Public, read-only queries: no visitor cookie, votes, or editor initialization.
const sql = neon(process.env.DATABASE_URL);
export async function socialTrio(id) {
  const [row]=await sql`SELECT e.id,e.prompt_day::text AS date,e.prompts,p.display_name AS name
    FROM sketchlet_timed_entries e LEFT JOIN sketchlet_profiles p ON p.owner_hash=e.owner_hash
    WHERE e.id=${id}::uuid AND e.published_at IS NOT NULL`;
  return row || null;
}
export async function socialAnnouncements() {
  return sql`SELECT id,title,body,description,slug,published_at FROM sketchlet_announcements
    WHERE status IN ('published','scheduled') AND published_at<=now()
    ORDER BY published_at DESC,id DESC LIMIT 50`;
}
export async function socialDrawing(id) {
  const [row] = await sql`SELECT d.id,d.prompt_day::text AS date,p.title AS prompt,
    profile.display_name AS name
    FROM sketchlet_public_drawings d JOIN sketchlet_prompts p ON p.day=d.prompt_day
    LEFT JOIN sketchlet_profiles profile ON profile.owner_hash=d.owner_hash WHERE d.id=${id}`;
  return row || null;
}
export async function socialPrompt(date) {
  const [row] = await sql`SELECT p.day::text AS date,p.title AS prompt,
    (SELECT count(*)::int FROM sketchlet_public_drawings d WHERE d.prompt_day=p.day) AS count
    FROM sketchlet_prompts p WHERE p.day=${date}::date`;
  return row || null;
}
