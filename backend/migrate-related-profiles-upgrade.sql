-- Talent tab upgrade: discovery metadata, criteria evidence, shortlist pipeline

ALTER TABLE related_profile_discoveries
  ADD COLUMN IF NOT EXISTS search_query text,
  ADD COLUMN IF NOT EXISTS search_country text,
  ADD COLUMN IF NOT EXISTS model_id text,
  ADD COLUMN IF NOT EXISTS urls_found int,
  ADD COLUMN IF NOT EXISTS search_provider text,
  ADD COLUMN IF NOT EXISTS needs_country boolean NOT NULL DEFAULT false;

ALTER TABLE related_profiles
  ADD COLUMN IF NOT EXISTS alignment_evidence jsonb,
  ADD COLUMN IF NOT EXISTS pipeline_status text NOT NULL DEFAULT 'new';

ALTER TABLE related_profiles
  DROP CONSTRAINT IF EXISTS related_profiles_pipeline_status_check;

ALTER TABLE related_profiles
  ADD CONSTRAINT related_profiles_pipeline_status_check
  CHECK (pipeline_status IN ('new', 'watching', 'interested', 'reach_out', 'rejected'));

ALTER TABLE related_profiles
  ADD COLUMN IF NOT EXISTS recruiter_note text,
  ADD COLUMN IF NOT EXISTS pipeline_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS pipeline_updated_by text REFERENCES users(sub);

CREATE INDEX IF NOT EXISTS idx_related_profiles_job_pipeline
  ON related_profiles(job_id, pipeline_status, alignment_stars DESC NULLS LAST);
