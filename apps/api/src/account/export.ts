import { getUser, type AccountContext } from "./session";

// Each query selects only the owner's portable fields. Exclude credentials,
// session handles, storage keys, reviewer identities and admin-only history.
const sections = {
	profile: `SELECT id, email, name, avatar, role, github_id, github_login,
 strftime('%Y-%m-%dT%H:%M:%SZ',created_at,'unixepoch') AS created_at FROM accounts WHERE id=?`,
	list: "SELECT list_name AS name, share_id IS NOT NULL AS shared FROM accounts WHERE id=?",
	favorites: "SELECT kind,item FROM account_favorites WHERE account_id=? ORDER BY rowid",
	passkeys: `SELECT name, strftime('%Y-%m-%dT%H:%M:%SZ',created_at,'unixepoch') AS created_at,
 strftime('%Y-%m-%dT%H:%M:%SZ',last_used,'unixepoch') AS last_used FROM account_passkeys WHERE account_id=? ORDER BY created_at`,
	sessions: `SELECT device, strftime('%Y-%m-%dT%H:%M:%SZ',issued_at,'unixepoch') AS issued_at,
 strftime('%Y-%m-%dT%H:%M:%SZ',expires_at,'unixepoch') AS expires_at
 FROM account_sessions WHERE account_id=? AND expires_at>unixepoch() ORDER BY issued_at`,
	works: `SELECT id,title,note,font_id,kind,marker_x,marker_y,created_at,updated_at,review,review_note
 FROM community_works WHERE owner_id=? ORDER BY created_at`,
	comments: "SELECT id,target_kind,target_id,body,created_at FROM community_comments WHERE owner_id=? ORDER BY created_at",
	claims: `SELECT id,author_slug,author_name,note,state,review_note,
 strftime('%Y-%m-%dT%H:%M:%fZ',created_at/1000.0,'unixepoch') AS created_at,
 strftime('%Y-%m-%dT%H:%M:%fZ',updated_at/1000.0,'unixepoch') AS updated_at
 FROM author_claims WHERE account_id=? ORDER BY created_at`,
	font_submissions: `SELECT id,family_id,name,version,weight,description,license_url,method,repository,release_tag,filename,state,review_note,
 strftime('%Y-%m-%dT%H:%M:%fZ',created_at/1000.0,'unixepoch') AS created_at,
 strftime('%Y-%m-%dT%H:%M:%fZ',updated_at/1000.0,'unixepoch') AS updated_at
 FROM font_submissions WHERE account_id=? ORDER BY created_at`,
	font_reports: `SELECT family,character,strftime('%Y-%m-%dT%H:%M:%SZ',created_at,'unixepoch') AS created_at
 FROM font_reports WHERE account_id=? ORDER BY created_at`
};
export async function exportAccount(c: AccountContext) {
	const user = await getUser(c);
	if (!user) return c.json({ message: "請先登入。" }, 401);
	const entries = Object.entries(sections);
	const results = await c.env.DB.batch(entries.map(([, sql]) => c.env.DB.prepare(sql).bind(user.id)));
	const records = Object.fromEntries(entries.map(([key], i) => [key, key === "profile" || key === "list" ? results[i].results[0] : results[i].results]));
	const exported_at = new Date().toISOString();
	c.header("Content-Disposition", 'attachment; filename="emfont-' + exported_at.slice(0, 10) + '.json"');
	return c.json({ format_version: 1, exported_at, ...records });
}
