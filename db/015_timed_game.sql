CREATE TABLE IF NOT EXISTS sketchlet_timed_prompts (
  day date PRIMARY KEY,
  prompts jsonb NOT NULL CHECK (jsonb_array_length(prompts) = 3)
);
CREATE TABLE IF NOT EXISTS sketchlet_timed_entries (
  id uuid PRIMARY KEY,
  owner_hash text NOT NULL,
  prompt_day date NOT NULL REFERENCES sketchlet_timed_prompts(day),
  prompts jsonb NOT NULL CHECK (jsonb_array_length(prompts) = 3),
  object_keys jsonb NOT NULL DEFAULT '[null,null,null]'::jsonb CHECK (jsonb_array_length(object_keys) = 3),
  published_at timestamptz CHECK (published_at IS NULL OR (object_keys->>0 IS NOT NULL AND object_keys->>1 IS NOT NULL AND object_keys->>2 IS NOT NULL)),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(owner_hash, prompt_day)
);
CREATE INDEX IF NOT EXISTS sketchlet_timed_gallery_idx ON sketchlet_timed_entries(prompt_day DESC, id DESC) WHERE published_at IS NOT NULL;
DROP TRIGGER IF EXISTS sketchlet_timed_identity ON sketchlet_timed_entries;
CREATE TRIGGER sketchlet_timed_identity BEFORE INSERT OR UPDATE ON sketchlet_timed_entries
FOR EACH ROW EXECUTE FUNCTION sketchlet_guard_identity('owner_hash');
