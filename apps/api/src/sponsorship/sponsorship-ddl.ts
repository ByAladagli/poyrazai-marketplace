export const sponsorshipDdl = [
  `CREATE TABLE IF NOT EXISTS sponsor_placements (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    request_id UUID NOT NULL,
    mode VARCHAR(8) NOT NULL CHECK (mode IN ('LIVE','SANDBOX')),
    phase VARCHAR(16) NOT NULL CHECK (phase IN ('STARTING','OPEN','FAILED','PAID')),
    price_kurus INTEGER NOT NULL CHECK (price_kurus > 0),
    duration_days INTEGER NOT NULL CHECK (duration_days BETWEEN 1 AND 365),
    token_digest VARCHAR(64),
    checkout_url VARCHAR(1500),
    payment_id VARCHAR(120),
    transaction_id VARCHAR(120),
    expires_at TIMESTAMPTZ NOT NULL,
    paid_at TIMESTAMPTZ,
    starts_at TIMESTAMPTZ,
    ends_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, mode, request_id), UNIQUE (mode, payment_id), UNIQUE (mode, transaction_id),
    CHECK (phase <> 'PAID' OR (payment_id IS NOT NULL AND transaction_id IS NOT NULL AND
      paid_at IS NOT NULL AND starts_at IS NOT NULL AND ends_at > starts_at))
  );`,
  `ALTER TABLE sponsor_placements ADD COLUMN IF NOT EXISTS last_browser_check_at TIMESTAMPTZ;`,
  `CREATE INDEX IF NOT EXISTS sponsor_placements_public_idx ON sponsor_placements(mode, starts_at, ends_at) WHERE phase = 'PAID';`,
];
