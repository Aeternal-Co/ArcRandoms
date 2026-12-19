ALTER TABLE kit_pools
  DROP CONSTRAINT kit_pools_category_check;

ALTER TABLE kit_pools
  ADD CONSTRAINT kit_pools_category_check
  CHECK (category IN ('weapon','augment','shield','ammo','medical','grenade','utility','attachment','random'));

COMMENT ON COLUMN kit_pools.category IS 'Selection category; random mixes eligible medical, grenade and utility supplies.';
