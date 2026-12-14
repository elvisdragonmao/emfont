ALTER TABLE font_submissions ADD COLUMN github_repo_id INTEGER;
ALTER TABLE font_submissions ADD COLUMN github_installation_id INTEGER;
ALTER TABLE font_submissions ADD COLUMN github_release_id INTEGER;
ALTER TABLE font_submissions ADD COLUMN github_asset_id INTEGER;
ALTER TABLE font_submissions ADD COLUMN github_published_at INTEGER;
ALTER TABLE font_submissions ADD COLUMN github_asset_name TEXT;
ALTER TABLE font_submissions ADD COLUMN github_zip_path TEXT;
ALTER TABLE font_submissions ADD COLUMN github_next_check INTEGER NOT NULL DEFAULT 0;
ALTER TABLE font_submissions ADD COLUMN github_failures INTEGER NOT NULL DEFAULT 0;
ALTER TABLE font_submissions ADD COLUMN sync_status TEXT;
ALTER TABLE font_submissions ADD COLUMN auto_update INTEGER NOT NULL DEFAULT 0 CHECK(auto_update IN (0,1));
ALTER TABLE font_submissions ADD COLUMN github_current INTEGER NOT NULL DEFAULT 0 CHECK(github_current IN (0,1));

CREATE INDEX github_repository_bindings ON font_submissions(github_installation_id, github_repo_id);
CREATE INDEX github_poll_queue ON font_submissions(github_next_check) WHERE auto_update=1 AND state='approved';
CREATE UNIQUE INDEX github_current_source ON font_submissions(family_id) WHERE github_current=1;

-- A newly approved manual upload also supersedes a previously tracked source.
CREATE TRIGGER github_approve_source AFTER UPDATE OF state ON font_submissions
WHEN NEW.state='approved' AND OLD.state!='approved'
BEGIN
    UPDATE font_submissions SET auto_update=0, github_current=0, sync_status=NULL, revision=revision+1
    WHERE family_id=NEW.family_id AND github_current=1 AND id!=NEW.id;
    UPDATE font_submissions SET github_current=1 WHERE id=NEW.id AND method='github' AND github_repo_id IS NOT NULL;
END;

CREATE TRIGGER github_insert_source AFTER INSERT ON font_submissions
WHEN NEW.state='approved'
BEGIN
    UPDATE font_submissions SET auto_update=0, github_current=0, sync_status=NULL, revision=revision+1
    WHERE family_id=NEW.family_id AND github_current=1 AND id!=NEW.id;
    UPDATE font_submissions SET github_current=1 WHERE id=NEW.id AND method='github' AND github_repo_id IS NOT NULL;
END;

CREATE TRIGGER github_unlink_source AFTER UPDATE OF github_id, active ON accounts
WHEN OLD.github_id IS NOT NULL AND (NEW.github_id IS NOT OLD.github_id OR NEW.active=0)
BEGIN
    UPDATE font_submissions SET auto_update=0, sync_status='帳號連結已停用，重新連結後可再開啟自動更新。', revision=revision+1
    WHERE account_id=NEW.id AND auto_update=1;
END;

CREATE TRIGGER github_suspend_source AFTER UPDATE OF active, installation_id ON github_installations
WHEN NEW.active=0 OR NEW.installation_id!=OLD.installation_id
BEGIN
    UPDATE font_submissions SET auto_update=0, sync_status='GitHub App 授權已變更，重新授權後可再開啟自動更新。', revision=revision+1
    WHERE github_installation_id=OLD.installation_id AND auto_update=1;
END;

CREATE TRIGGER github_remove_source AFTER DELETE ON github_installations
BEGIN
    UPDATE font_submissions SET auto_update=0, sync_status='GitHub App 已移除，重新安裝後可再開啟自動更新。', revision=revision+1
    WHERE github_installation_id=OLD.installation_id AND auto_update=1;
END;
