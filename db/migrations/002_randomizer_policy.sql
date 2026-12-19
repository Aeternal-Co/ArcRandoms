ALTER TABLE kit_pools
  ADD COLUMN metadata jsonb NOT NULL DEFAULT '{}'::jsonb
  CHECK (jsonb_typeof(metadata) = 'object');

COMMENT ON COLUMN kit_pools.metadata IS 'Reviewed per-pool options, including item-specific quantity caps.';
COMMENT ON COLUMN kit_definitions.data IS 'Reviewed policy with revision and attachmentPolicy; older revisions use bundled defaults until reseeded.';
COMMENT ON TABLE saved_loadouts IS 'Historical exact-loadout records retained for compatibility. No current application API reads, writes, or deletes this table.';
