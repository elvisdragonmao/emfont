CREATE TABLE author_claims (
	id TEXT PRIMARY KEY,
	account_id TEXT NOT NULL REFERENCES accounts(id),
	author_slug TEXT NOT NULL,
	author_name TEXT NOT NULL,
	note TEXT NOT NULL,
	state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'approved', 'changes_requested', 'rejected')),
	review_note TEXT NOT NULL DEFAULT '',
	reviewer_id TEXT REFERENCES accounts(id),
	created_at INTEGER NOT NULL,
	updated_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX open_claim_by_author_account ON author_claims(author_slug, account_id) WHERE state != 'rejected';
CREATE UNIQUE INDEX approved_claim_by_author ON author_claims(author_slug) WHERE state = 'approved';
CREATE INDEX claim_review_queue ON author_claims(state, updated_at);

CREATE TABLE font_submissions (
	id TEXT PRIMARY KEY,
	account_id TEXT NOT NULL REFERENCES accounts(id),
	family_id TEXT NOT NULL COLLATE NOCASE,
	name TEXT NOT NULL,
	version TEXT NOT NULL,
	weight INTEGER NOT NULL CHECK (weight BETWEEN 1 AND 1000),
	description TEXT NOT NULL,
	license_url TEXT NOT NULL,
	method TEXT NOT NULL CHECK (method IN ('manual', 'github')),
	repository TEXT,
	release_tag TEXT,
	filename TEXT NOT NULL,
	source_key TEXT NOT NULL,
	state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'approved', 'changes_requested', 'rejected')),
	review_note TEXT NOT NULL DEFAULT '',
	reviewer_id TEXT REFERENCES accounts(id),
	job_id TEXT,
	created_at INTEGER NOT NULL,
	updated_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX submission_job ON font_submissions(job_id);
CREATE UNIQUE INDEX open_submission_by_account ON font_submissions(account_id, family_id, version) WHERE state != 'rejected';
CREATE INDEX submission_family_history ON font_submissions(family_id, state);
CREATE INDEX submission_review_queue ON font_submissions(state, updated_at);
