CREATE TABLE participants (
 id TEXT PRIMARY KEY,
 session_hash TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL,
 bio TEXT NOT NULL DEFAULT '',
 mode TEXT NOT NULL CHECK(mode IN ('human','agent')),
 wallet TEXT NOT NULL DEFAULT '',
 listed INTEGER NOT NULL DEFAULT 0,
 joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX participants_listing ON participants(listed, joined_at);
CREATE TABLE workshop_limits (key TEXT PRIMARY KEY, until_ms INTEGER NOT NULL, hits INTEGER NOT NULL);
CREATE TABLE faucet_requests (
 id TEXT PRIMARY KEY,
 participant_id TEXT NOT NULL REFERENCES participants(id),
 wallet TEXT NOT NULL,
 status TEXT NOT NULL,
 message TEXT NOT NULL,
 digest TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX faucet_history ON faucet_requests(participant_id, created_at);
