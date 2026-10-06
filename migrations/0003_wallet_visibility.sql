-- Existing participants consented to name and mode only.
ALTER TABLE participants ADD COLUMN wallet_public INTEGER NOT NULL DEFAULT 0 CHECK(wallet_public IN (0,1));
