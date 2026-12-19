ALTER TABLE users DROP CONSTRAINT users_provider_check;
ALTER TABLE users ADD CONSTRAINT users_provider_check CHECK (provider IN ('github', 'neon'));
ALTER TABLE users ADD COLUMN auth_issuer text NOT NULL DEFAULT '' CONSTRAINT users_auth_issuer_length_check CHECK (length(auth_issuer) <= 2048);
ALTER TABLE users ADD CONSTRAINT users_auth_issuer_check CHECK (
  (provider = 'github' AND auth_issuer = '') OR (provider = 'neon' AND length(auth_issuer) > 0)
);
ALTER TABLE users DROP CONSTRAINT users_provider_provider_account_id_key;
ALTER TABLE users ADD CONSTRAINT users_auth_identity_key UNIQUE (provider, auth_issuer, provider_account_id);
