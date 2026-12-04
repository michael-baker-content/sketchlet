CREATE TABLE IF NOT EXISTS sketchlet_timed_moderation (
  entry_id uuid PRIMARY KEY REFERENCES sketchlet_timed_entries(id) ON DELETE CASCADE,
  hidden_reason text NOT NULL
);

CREATE OR REPLACE VIEW sketchlet_public_timed_entries AS
SELECT e.* FROM sketchlet_timed_entries e
WHERE published_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM sketchlet_timed_moderation m WHERE m.entry_id=e.id);

ALTER TABLE sketchlet_reports ALTER COLUMN drawing_id DROP NOT NULL;
ALTER TABLE sketchlet_reports
  ADD COLUMN IF NOT EXISTS timed_entry_id uuid REFERENCES sketchlet_timed_entries(id) ON DELETE CASCADE;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
    WHERE conrelid = 'sketchlet_reports'::regclass AND conname = 'sketchlet_reports_one_target') THEN
    ALTER TABLE sketchlet_reports ADD CONSTRAINT sketchlet_reports_one_target
      CHECK (num_nonnulls(drawing_id, timed_entry_id) = 1);
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS sketchlet_reports_timed_reporter_idx
ON sketchlet_reports(timed_entry_id, reporter_hash);
