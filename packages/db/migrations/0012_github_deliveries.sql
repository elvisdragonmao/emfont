CREATE TABLE github_deliveries (
    delivery TEXT PRIMARY KEY,
    event TEXT NOT NULL,
    action TEXT NOT NULL,
    receipt TEXT NOT NULL,
    received_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX github_delivery_age ON github_deliveries(received_at);
ALTER TABLE font_submissions ADD COLUMN github_lease TEXT;
ALTER TABLE font_submissions ADD COLUMN github_parent_id TEXT REFERENCES font_submissions(id);
CREATE UNIQUE INDEX github_followup ON font_submissions(github_parent_id, github_release_id) WHERE github_parent_id IS NOT NULL;
