-- Tenant isolation (OWASP API1 / AI Security Standard). Idempotent.
-- Request connections set app.workspace_id / app.user_id / app.user_email.
-- Background jobs set app.rls_bypass=on. Child tables denormalize workspace_id
-- so policies never subquery other RLS tables (avoids recursion).

CREATE OR REPLACE FUNCTION app_rls_bypass() RETURNS boolean AS $$
  SELECT current_setting('app.rls_bypass', true) = 'on';
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION app_user_id() RETURNS text AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '');
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION app_user_email() RETURNS text AS $$
  SELECT lower(NULLIF(current_setting('app.user_email', true), ''));
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION app_workspace_id() RETURNS uuid AS $$
DECLARE
  raw text;
BEGIN
  raw := NULLIF(current_setting('app.workspace_id', true), '');
  IF raw IS NULL THEN
    RETURN NULL;
  END IF;
  BEGIN
    RETURN raw::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN NULL;
  END;
END;
$$ LANGUAGE plpgsql STABLE;

ALTER TABLE job_criteria ADD COLUMN IF NOT EXISTS workspace_id uuid REFERENCES workspaces(id);
UPDATE job_criteria jc
SET workspace_id = jp.workspace_id
FROM job_profiles jp
WHERE jc.job_id = jp.id AND jc.workspace_id IS NULL;

ALTER TABLE run_shares ADD COLUMN IF NOT EXISTS workspace_id uuid REFERENCES workspaces(id);
UPDATE run_shares rs
SET workspace_id = sr.workspace_id
FROM screening_runs sr
WHERE rs.run_id = sr.id AND rs.workspace_id IS NULL;

ALTER TABLE run_candidates ADD COLUMN IF NOT EXISTS workspace_id uuid REFERENCES workspaces(id);
UPDATE run_candidates rc
SET workspace_id = sr.workspace_id
FROM screening_runs sr
WHERE rc.run_id = sr.id AND rc.workspace_id IS NULL;

ALTER TABLE candidate_evaluations ADD COLUMN IF NOT EXISTS workspace_id uuid REFERENCES workspaces(id);
UPDATE candidate_evaluations ce
SET workspace_id = rc.workspace_id
FROM run_candidates rc
WHERE ce.candidate_id = rc.id AND ce.workspace_id IS NULL;

CREATE OR REPLACE FUNCTION job_criteria_inherit_workspace() RETURNS trigger AS $$
BEGIN
  SELECT jp.workspace_id INTO NEW.workspace_id FROM job_profiles jp WHERE jp.id = NEW.job_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_job_criteria_workspace ON job_criteria;
CREATE TRIGGER trg_job_criteria_workspace
  BEFORE INSERT OR UPDATE OF job_id ON job_criteria
  FOR EACH ROW EXECUTE PROCEDURE job_criteria_inherit_workspace();

CREATE OR REPLACE FUNCTION run_child_inherit_workspace() RETURNS trigger AS $$
BEGIN
  SELECT sr.workspace_id INTO NEW.workspace_id FROM screening_runs sr WHERE sr.id = NEW.run_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_run_shares_workspace ON run_shares;
CREATE TRIGGER trg_run_shares_workspace
  BEFORE INSERT OR UPDATE OF run_id ON run_shares
  FOR EACH ROW EXECUTE PROCEDURE run_child_inherit_workspace();

DROP TRIGGER IF EXISTS trg_run_candidates_workspace ON run_candidates;
CREATE TRIGGER trg_run_candidates_workspace
  BEFORE INSERT OR UPDATE OF run_id ON run_candidates
  FOR EACH ROW EXECUTE PROCEDURE run_child_inherit_workspace();

CREATE OR REPLACE FUNCTION evaluation_inherit_workspace() RETURNS trigger AS $$
BEGIN
  SELECT rc.workspace_id INTO NEW.workspace_id FROM run_candidates rc WHERE rc.id = NEW.candidate_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_candidate_evaluations_workspace ON candidate_evaluations;
CREATE TRIGGER trg_candidate_evaluations_workspace
  BEFORE INSERT OR UPDATE OF candidate_id ON candidate_evaluations
  FOR EACH ROW EXECUTE PROCEDURE evaluation_inherit_workspace();

CREATE OR REPLACE FUNCTION app_shared_run(run_id text) RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM run_shares rs
    WHERE rs.run_id = app_shared_run.run_id AND rs.user_id = app_user_id()
  );
$$ LANGUAGE sql STABLE;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users',
    'workspaces',
    'user_roles',
    'workspace_invites',
    'workspace_settings',
    'job_profiles',
    'job_criteria',
    'screening_runs',
    'run_shares',
    'run_candidates',
    'candidate_evaluations',
    'audit_log',
    'related_profile_discoveries',
    'related_profiles',
    'notifications',
    'ai_usage_events'
  ]
  LOOP
    IF to_regclass(tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    END IF;
  END LOOP;

  IF to_regclass('cv_embeddings') IS NOT NULL THEN
    ALTER TABLE cv_embeddings ENABLE ROW LEVEL SECURITY;
    ALTER TABLE cv_embeddings FORCE ROW LEVEL SECURITY;
  END IF;
END $$;

DROP POLICY IF EXISTS users_isolation ON users;
CREATE POLICY users_isolation ON users
  USING (
    app_rls_bypass()
    OR sub = app_user_id()
    OR lower(email) = app_user_email()
    OR EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id = users.sub AND ur.workspace_id = app_workspace_id()
    )
  )
  WITH CHECK (app_rls_bypass() OR sub = app_user_id());

DROP POLICY IF EXISTS workspaces_isolation ON workspaces;
CREATE POLICY workspaces_isolation ON workspaces
  USING (
    app_rls_bypass()
    OR id = app_workspace_id()
    OR EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.workspace_id = workspaces.id AND ur.user_id = app_user_id()
    )
    OR EXISTS (
      SELECT 1 FROM workspace_invites i
      WHERE i.workspace_id = workspaces.id
        AND lower(i.email) = app_user_email()
        AND i.accepted_at IS NULL
        AND i.revoked_at IS NULL
    )
  )
  WITH CHECK (app_rls_bypass() OR id = app_workspace_id());

DROP POLICY IF EXISTS user_roles_isolation ON user_roles;
CREATE POLICY user_roles_isolation ON user_roles
  USING (
    app_rls_bypass()
    OR workspace_id = app_workspace_id()
    OR user_id = app_user_id()
  )
  WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id());

DROP POLICY IF EXISTS workspace_invites_isolation ON workspace_invites;
CREATE POLICY workspace_invites_isolation ON workspace_invites
  USING (
    app_rls_bypass()
    OR workspace_id = app_workspace_id()
    OR lower(email) = app_user_email()
  )
  WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id());

DROP POLICY IF EXISTS workspace_settings_isolation ON workspace_settings;
CREATE POLICY workspace_settings_isolation ON workspace_settings
  USING (app_rls_bypass() OR workspace_id = app_workspace_id())
  WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id());

DROP POLICY IF EXISTS job_profiles_isolation ON job_profiles;
CREATE POLICY job_profiles_isolation ON job_profiles
  USING (app_rls_bypass() OR workspace_id = app_workspace_id())
  WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id());

DROP POLICY IF EXISTS job_criteria_isolation ON job_criteria;
CREATE POLICY job_criteria_isolation ON job_criteria
  USING (app_rls_bypass() OR workspace_id = app_workspace_id())
  WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id());

DROP POLICY IF EXISTS screening_runs_isolation ON screening_runs;
CREATE POLICY screening_runs_isolation ON screening_runs
  USING (
    app_rls_bypass()
    OR workspace_id = app_workspace_id()
    OR app_shared_run(id)
  )
  WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id());

DROP POLICY IF EXISTS run_shares_isolation ON run_shares;
CREATE POLICY run_shares_isolation ON run_shares
  USING (
    app_rls_bypass()
    OR workspace_id = app_workspace_id()
    OR user_id = app_user_id()
    OR shared_by = app_user_id()
  )
  WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id());

DROP POLICY IF EXISTS run_candidates_isolation ON run_candidates;
CREATE POLICY run_candidates_isolation ON run_candidates
  USING (
    app_rls_bypass()
    OR workspace_id = app_workspace_id()
    OR app_shared_run(run_id)
  )
  WITH CHECK (
    app_rls_bypass()
    OR workspace_id = app_workspace_id()
    OR app_shared_run(run_id)
  );

DROP POLICY IF EXISTS candidate_evaluations_isolation ON candidate_evaluations;
CREATE POLICY candidate_evaluations_isolation ON candidate_evaluations
  USING (
    app_rls_bypass()
    OR workspace_id = app_workspace_id()
    OR EXISTS (
      SELECT 1 FROM run_candidates rc
      WHERE rc.id = candidate_evaluations.candidate_id AND app_shared_run(rc.run_id)
    )
  )
  WITH CHECK (
    app_rls_bypass()
    OR workspace_id = app_workspace_id()
    OR EXISTS (
      SELECT 1 FROM run_candidates rc
      WHERE rc.id = candidate_evaluations.candidate_id AND app_shared_run(rc.run_id)
    )
  );

DROP POLICY IF EXISTS audit_log_isolation ON audit_log;
CREATE POLICY audit_log_isolation ON audit_log
  USING (app_rls_bypass() OR workspace_id = app_workspace_id())
  WITH CHECK (app_rls_bypass() OR workspace_id IS NULL OR workspace_id = app_workspace_id());

DROP POLICY IF EXISTS related_discoveries_isolation ON related_profile_discoveries;
CREATE POLICY related_discoveries_isolation ON related_profile_discoveries
  USING (app_rls_bypass() OR workspace_id = app_workspace_id())
  WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id());

DROP POLICY IF EXISTS related_profiles_isolation ON related_profiles;
CREATE POLICY related_profiles_isolation ON related_profiles
  USING (app_rls_bypass() OR workspace_id = app_workspace_id())
  WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id());

DROP POLICY IF EXISTS notifications_isolation ON notifications;
CREATE POLICY notifications_isolation ON notifications
  USING (
    app_rls_bypass()
    OR (workspace_id = app_workspace_id() AND user_id = app_user_id())
  )
  WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id());

DROP POLICY IF EXISTS ai_usage_isolation ON ai_usage_events;
CREATE POLICY ai_usage_isolation ON ai_usage_events
  USING (app_rls_bypass() OR workspace_id = app_workspace_id())
  WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id());

DO $$
BEGIN
  IF to_regclass('cv_embeddings') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS cv_embeddings_isolation ON cv_embeddings';
    EXECUTE $p$
      CREATE POLICY cv_embeddings_isolation ON cv_embeddings
        USING (app_rls_bypass() OR workspace_id = app_workspace_id())
        WITH CHECK (app_rls_bypass() OR workspace_id = app_workspace_id())
    $p$;
  END IF;
END $$;
