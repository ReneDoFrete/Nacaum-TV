CREATE TABLE IF NOT EXISTS vod_video_health (source_hash TEXT NOT NULL, profile TEXT NOT NULL, generation TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(source_hash,profile));
CREATE INDEX IF NOT EXISTS vod_video_health_expiry ON vod_video_health(expires);
