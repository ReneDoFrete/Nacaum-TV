CREATE TABLE IF NOT EXISTS vod_identity_state (id INTEGER PRIMARY KEY CHECK(id=1), version TEXT NOT NULL, chunks INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS vod_identity_chunks (version TEXT NOT NULL, part INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(version,part));
