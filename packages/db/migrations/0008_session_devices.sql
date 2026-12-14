-- Use an independent, public handle for management. Never expose the cookie digest.
ALTER TABLE account_sessions ADD COLUMN device_id TEXT;
ALTER TABLE account_sessions ADD COLUMN device TEXT NOT NULL DEFAULT '未識別的裝置';
ALTER TABLE account_sessions ADD COLUMN issued_at INTEGER;

-- Existing sessions have always had a fixed thirty-day lifetime.
UPDATE account_sessions
SET device_id = lower(hex(randomblob(16))), issued_at = expires_at - 2592000;

CREATE UNIQUE INDEX account_sessions_device ON account_sessions(device_id);
CREATE INDEX community_comments_owner ON community_comments(owner_id, created_at);
CREATE INDEX font_reports_owner ON font_reports(account_id, created_at);

-- Keep sessions created by an older Worker during rollout individually revocable.
CREATE TRIGGER account_sessions_fill_device AFTER INSERT ON account_sessions
WHEN NEW.device_id IS NULL
BEGIN
    UPDATE account_sessions
    SET device_id = lower(hex(randomblob(16))), issued_at = unixepoch()
    WHERE digest = NEW.digest;
END;
