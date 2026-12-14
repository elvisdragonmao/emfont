CREATE TABLE community_image_cleanup (
	work_id TEXT PRIMARY KEY NOT NULL,
	image_key TEXT NOT NULL,
	queued_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX community_image_cleanup_queue ON community_image_cleanup(queued_at, work_id);
CREATE INDEX account_favorites_work_item ON account_favorites(item) WHERE kind = 'work';

CREATE TRIGGER community_work_cleanup
AFTER DELETE ON community_works
BEGIN
	DELETE FROM community_comments WHERE target_kind = 'work' AND target_id = OLD.id;
	DELETE FROM account_favorites WHERE kind = 'work' AND item = OLD.id;
	INSERT INTO community_image_cleanup (work_id, image_key) VALUES (OLD.id, OLD.image_key);
END;
