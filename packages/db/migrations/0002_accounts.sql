CREATE TABLE accounts (
    id TEXT PRIMARY KEY NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    avatar TEXT NOT NULL DEFAULT '',
    github_id TEXT UNIQUE,
    github_login TEXT,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    list_name TEXT NOT NULL DEFAULT '我的選字',
    share_id TEXT UNIQUE,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE account_sessions (
    digest TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
);
CREATE INDEX account_sessions_owner ON account_sessions(account_id);
CREATE INDEX account_sessions_expiry ON account_sessions(expires_at);

CREATE TABLE account_codes (
    email TEXT PRIMARY KEY NOT NULL,
    digest TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    consumed INTEGER NOT NULL DEFAULT 0,
    issued_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX account_codes_issued ON account_codes(issued_at);

CREATE TABLE account_rate (
    bucket TEXT PRIMARY KEY NOT NULL,
    requests INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);
CREATE INDEX account_rate_expiry ON account_rate(expires_at);

CREATE TABLE account_oauth (
    state_digest TEXT PRIMARY KEY NOT NULL,
    browser_digest TEXT NOT NULL,
    account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
);
CREATE INDEX account_oauth_expiry ON account_oauth(expires_at);

CREATE TABLE account_favorites (
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('font', 'work')),
    item TEXT NOT NULL,
    PRIMARY KEY(account_id, kind, item)
);
