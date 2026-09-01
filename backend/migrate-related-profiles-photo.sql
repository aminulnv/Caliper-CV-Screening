-- Profile photo URL for suggested talent (from Nubela/Proxycurl enrichment)

ALTER TABLE related_profiles
  ADD COLUMN IF NOT EXISTS photo_url text;
