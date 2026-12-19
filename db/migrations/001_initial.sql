CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (provider IN ('github')),
  provider_account_id text NOT NULL,
  name text CHECK (length(name) <= 200),
  email text CHECK (length(email) <= 320),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_account_id)
);

CREATE TABLE items (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('weapon','augment','shield','ammo','medical','grenade','utility','attachment')),
  rarity text NOT NULL CHECK (rarity IN ('common','green','blue','pink','legendary')),
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  source_url text NOT NULL,
  source_updated_at timestamptz NOT NULL,
  cached_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX items_category_rarity_idx ON items (category, rarity);
CREATE INDEX items_source_updated_idx ON items (source_updated_at);

CREATE TABLE variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id text NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  upgrade_level smallint NOT NULL CHECK (upgrade_level BETWEEN 1 AND 4),
  data jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(data) = 'object'),
  UNIQUE (item_id, upgrade_level)
);
CREATE INDEX variants_item_idx ON variants (item_id);

CREATE TABLE compatibility_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id text NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  compatible_item_id text REFERENCES items(id) ON DELETE CASCADE,
  rule_type text NOT NULL CHECK (rule_type IN ('shield','ammo','attachment','capacity')),
  data jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(data) = 'object'),
  UNIQUE (item_id, compatible_item_id, rule_type)
);
CREATE INDEX compatibility_rules_item_idx ON compatibility_rules (item_id, rule_type);
CREATE INDEX compatibility_rules_target_idx ON compatibility_rules (compatible_item_id);

CREATE TABLE kit_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tier text NOT NULL UNIQUE CHECK (tier IN ('green','blue','pink')),
  name text NOT NULL,
  description text NOT NULL,
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE kit_pools (
  kit_definition_id uuid NOT NULL REFERENCES kit_definitions(id) ON DELETE CASCADE,
  pool_index integer NOT NULL CHECK (pool_index >= 0),
  category text NOT NULL CHECK (category IN ('weapon','augment','shield','ammo','medical','grenade','utility','attachment')),
  item_id text NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
  minimum_quantity integer NOT NULL CHECK (minimum_quantity > 0),
  maximum_quantity integer NOT NULL CHECK (maximum_quantity >= minimum_quantity AND maximum_quantity <= 999),
  PRIMARY KEY (kit_definition_id, pool_index, item_id)
);
CREATE INDEX kit_pools_item_idx ON kit_pools(item_id);

CREATE TABLE saved_loadouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object' AND jsonb_typeof(data->'entries') = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX saved_loadouts_owner_updated_idx ON saved_loadouts(user_id, updated_at DESC);
CREATE TABLE randomizer_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object' AND jsonb_typeof(data->'slots') = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX randomizer_presets_owner_updated_idx ON randomizer_presets(user_id, updated_at DESC);

CREATE TABLE account_write_limits (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  window_started_at timestamptz NOT NULL,
  count integer NOT NULL CHECK (count > 0)
);
CREATE TABLE upstream_item_cache (
  id text PRIMARY KEY,
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  source_url text NOT NULL,
  source_updated_at timestamptz,
  cached_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE catalog_syncs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_url text NOT NULL,
  item_count integer NOT NULL CHECK (item_count >= 0),
  completed_at timestamptz NOT NULL DEFAULT now()
);
