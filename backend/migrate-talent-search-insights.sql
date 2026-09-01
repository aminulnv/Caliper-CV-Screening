-- Talent Search insights: attribute internet discoveries to a user, and
-- speed up Profile aggregations over search audit events.

ALTER TABLE related_profile_discoveries
  ADD COLUMN IF NOT EXISTS initiated_by text REFERENCES users(sub) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_related_discoveries_initiator
  ON related_profile_discoveries (workspace_id, initiated_by, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_user_action
  ON audit_log (workspace_id, user_id, action, created_at DESC);

-- Backfill from completed discovery audits when the payload carries discovery_id.
UPDATE related_profile_discoveries d
SET initiated_by = al.user_id
FROM audit_log al
WHERE d.initiated_by IS NULL
  AND al.action = 'related_profiles.discover'
  AND al.user_id IS NOT NULL
  AND al.payload->>'discovery_id' = d.id::text;
