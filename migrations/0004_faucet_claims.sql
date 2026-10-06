-- Lifetime reservations. Changing a profile wallet or clearing cookies cannot
-- pay the same profile or wallet twice. Historical receipts remain in faucet_requests.
CREATE TABLE faucet_claims (
 id TEXT PRIMARY KEY,
 participant_id TEXT NOT NULL UNIQUE REFERENCES participants(id),
 wallet TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL CHECK(status IN ('pending','sent','failed')),
 message TEXT NOT NULL,
 digest TEXT,
 tx_bytes TEXT,
 signature TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- One persisted active transfer serializes the treasury's gas coin across workers.
-- Expiring worker leases do not clear the active transfer or its signed bytes.
CREATE TABLE faucet_dispatch (
 id INTEGER PRIMARY KEY CHECK(id=1),
 active_claim TEXT,
 lease_token TEXT,
 lease_until INTEGER NOT NULL DEFAULT 0
);
INSERT INTO faucet_dispatch(id) VALUES(1);
