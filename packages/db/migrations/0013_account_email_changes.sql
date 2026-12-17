CREATE TABLE account_email_changes (
    account_id TEXT PRIMARY KEY NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    session_digest TEXT NOT NULL REFERENCES account_sessions(digest) ON DELETE CASCADE,
    email TEXT NOT NULL COLLATE NOCASE,
    digest TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    issued_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX email_change_expiry ON account_email_changes(issued_at);
CREATE INDEX email_change_session ON account_email_changes(session_digest);

-- Invalidate both addresses and other sessions in the same write as the change.
CREATE TRIGGER account_email_changed AFTER UPDATE OF email ON accounts
WHEN OLD.email <> NEW.email
BEGIN
    DELETE FROM account_codes WHERE email IN (OLD.email, NEW.email);
    DELETE FROM account_sessions
      WHERE account_id = NEW.id AND digest IS NOT (
        SELECT session_digest FROM account_email_changes WHERE account_id = NEW.id AND email = NEW.email
      );
    DELETE FROM account_email_changes WHERE account_id = NEW.id;
END;
