CREATE TABLE community_works (
	id TEXT PRIMARY KEY NOT NULL,
	owner_id TEXT NOT NULL REFERENCES accounts(id),
	title TEXT NOT NULL,
	note TEXT NOT NULL,
	font_id TEXT,
	kind TEXT NOT NULL,
	image_key TEXT NOT NULL,
	image_type TEXT NOT NULL,
	marker_x REAL NOT NULL CHECK (marker_x BETWEEN 0 AND 100),
	marker_y REAL NOT NULL CHECK (marker_y BETWEEN 0 AND 100),
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	content_revision INTEGER NOT NULL DEFAULT 1,
	review TEXT NOT NULL DEFAULT 'pending' CHECK (review IN ('pending', 'approved', 'revision_requested', 'hidden')),
	review_note TEXT
);
CREATE INDEX community_feed_idx ON community_works(created_at DESC, id DESC) WHERE review != 'hidden';
CREATE INDEX community_font_idx ON community_works(font_id, created_at DESC, id DESC) WHERE review != 'hidden';
CREATE INDEX community_owner_idx ON community_works(owner_id, created_at DESC, id DESC);
CREATE INDEX community_review_idx ON community_works(review, created_at DESC);

CREATE TABLE community_comments (
	id TEXT PRIMARY KEY NOT NULL,
	owner_id TEXT NOT NULL REFERENCES accounts(id),
	target_kind TEXT NOT NULL CHECK (target_kind IN ('work', 'font')),
	target_id TEXT NOT NULL,
	body TEXT NOT NULL,
	created_at TEXT NOT NULL
);
CREATE INDEX community_thread_idx ON community_comments(target_kind, target_id, created_at DESC, id DESC);
