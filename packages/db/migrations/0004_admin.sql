CREATE TABLE admin_audit (
	id TEXT PRIMARY KEY,
	actor_id TEXT NOT NULL REFERENCES accounts(id),
	action TEXT NOT NULL,
	target_id TEXT NOT NULL,
	detail TEXT,
	created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE font_metadata (
	family TEXT PRIMARY KEY,
	metadata TEXT NOT NULL CHECK (json_valid(metadata)),
	updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE font_reports (
	family TEXT NOT NULL,
	character TEXT NOT NULL,
	account_id TEXT NOT NULL REFERENCES accounts(id),
	created_at INTEGER NOT NULL DEFAULT (unixepoch()),
	PRIMARY KEY (family, character, account_id)
);

CREATE TABLE discord_notifications (
	id TEXT PRIMARY KEY,
	kind TEXT NOT NULL CHECK (kind IN ('work', 'error')),
	payload TEXT NOT NULL CHECK (json_valid(payload)),
	state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sent', 'failed')),
	attempts INTEGER NOT NULL DEFAULT 0,
	next_at INTEGER NOT NULL DEFAULT (unixepoch()),
	lease_until INTEGER,
	last_result TEXT,
	created_at INTEGER NOT NULL DEFAULT (unixepoch()),
	updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX discord_due ON discord_notifications (state, next_at);

CREATE TRIGGER revoke_disabled_account_sessions AFTER UPDATE OF active ON accounts
WHEN OLD.active = 1 AND NEW.active = 0
BEGIN
	DELETE FROM account_sessions WHERE account_id = NEW.id;
END;
