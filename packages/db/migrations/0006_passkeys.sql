CREATE TABLE account_webauthn (
    digest TEXT PRIMARY KEY NOT NULL,
    challenge TEXT NOT NULL,
    account_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
);
CREATE INDEX account_webauthn_expiry ON account_webauthn(expires_at);

CREATE TABLE account_passkeys (
    id TEXT PRIMARY KEY NOT NULL,
    account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    public_key BLOB NOT NULL,
    counter INTEGER NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    last_used INTEGER
);
CREATE INDEX account_passkeys_owner ON account_passkeys(account_id);
