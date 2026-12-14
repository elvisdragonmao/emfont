import { HTTPException } from "hono/http-exception";
import { PACK_PLAN_HASH } from "../../../../packages/font-packs/src/index";
import { discordEndpoint, queueDiscord } from "../admin/notifications";
import type { Bindings } from "../bindings";
import { queueFont } from "../fonts/queue";
import { latestFontRelease, resolveUpdate } from "../submission/github";
import { checkUpdate } from "./quality";

type Source = {
	id: string;
	family_id: string;
	account_id: string;
	weight: number;
	version: string;
	job_id: string;
	github_repo_id: number;
	github_installation_id: number;
	github_release_id: number;
	github_asset_id: number;
	github_published_at: number;
	github_asset_name: string | null;
	github_zip_path: string | null;
	repository: string;
	release_tag: string;
	filename: string;
	github_lease: string;
	revision: number;
	github_failures: number;
};
const current = "id=? AND github_lease=? AND revision=? AND github_current=1 AND state='approved' AND auto_update=1";
const lock = (s: Source) => [s.id, s.github_lease, s.revision] as const;
const interval = 43200;

async function settle(env: Bindings, s: Source, message: string | null, delay = interval, failures = 0, stop = false) {
	const changed = await env.DB.prepare(
		`UPDATE font_submissions SET github_next_check=unixepoch()+?,github_lease=NULL,
 github_failures=?,sync_status=?,auto_update=?,revision=revision+? WHERE ${current}`
	)
		.bind(delay, failures, message, stop ? 0 : 1, stop ? 1 : 0, ...lock(s))
		.run();
	if (changed.meta.changes && message && (stop || failures === 3) && discordEndpoint(env.DISCORD_WEBHOOK_URL)) {
		await queueDiscord(env, { id: "github-" + s.id + "-" + s.revision, kind: "error", source: "worker", summary: "GitHub 字型同步 " + s.family_id + " · " + message }).catch(() =>
			console.error("Unable to queue GitHub error")
		);
	}
}

async function update(env: Bindings, s: Source) {
	const db = env.DB;
	const pause = (reason: string) => settle(env, s, reason, interval, 0, true);
	const binding = await db
		.prepare(
			`SELECT a.github_id,j.state,f.publishedVersion FROM accounts a
 JOIN github_installations g ON g.github_id=a.github_id AND g.active=1
 JOIN conversion_jobs j ON j.id=? JOIN families f ON f.id=j.family
 WHERE a.id=? AND a.active=1 AND g.installation_id=?`
		)
		.bind(s.job_id, s.account_id, s.github_installation_id)
		.first<{ github_id: string; state: string; publishedVersion: string }>();
	if (!binding) return pause("GitHub 連結已停用，請重新確認授權。");
	if (binding.state === "queued" || binding.state === "working") return settle(env, s, null, 300);
	if (binding.state !== "ready" || binding.publishedVersion !== s.version) return pause("目前版本尚未成功發布，請先確認轉檔狀態。");
	const release = await latestFontRelease(env, s.repository, binding.github_id);
	if (release.repoId !== s.github_repo_id || release.installationId !== s.github_installation_id) return pause("專案或安裝來源已變更，請重新選擇。");
	if (release.releaseId === s.github_release_id) {
		if (release.tag !== s.release_tag || !release.assets.some(a => a.id === s.github_asset_id)) return pause("原版標籤或字型附件已變更，請重新確認。");
		return settle(env, s, null);
	}
	if (release.publishedAt <= s.github_published_at || release.version === s.version) return pause("上游最新版本早於或等於目前版本，請重新確認。");
	const conflict = await db
		.prepare(
			`SELECT id FROM conversion_jobs WHERE family=? AND version=?
 UNION ALL SELECT id FROM font_submissions WHERE family_id=? AND (version=? OR state IN ('pending','changes_requested')) LIMIT 1`
		)
		.bind(s.family_id, release.version, s.family_id, release.version)
		.first();
	if (conflict) return settle(env, s, "已有同版紀錄或待審投稿，暫不自動送件。");
	const next = await resolveUpdate(release, s);
	if (!next) throw new HTTPException(409, { message: "找不到唯一對應的 Release 字型檔，請確認附件。" });
	const reason = await checkUpdate(env, s.job_id, next.source);
	const id = crypto.randomUUID(),
		now = Date.now(),
		sourceKey = "submissions/" + id + "/" + crypto.randomUUID();
	// A fresh webhook or a user edit invalidates the lease. Never approve a stale download.
	const insert = db
		.prepare(
			`INSERT INTO font_submissions (
 id, account_id,family_id,name,version,weight,description,license_url,method,repository,release_tag,filename,source_key,state,review_note,job_id,
 created_at,updated_at,github_repo_id,github_installation_id,github_release_id,github_asset_id,github_asset_name,github_zip_path,github_published_at,
 auto_update,github_parent_id,github_next_check,sync_status)
 SELECT ?,account_id,family_id,name,?,weight,description,license_url,'github',?,?,?, ?,?,?,?, ?,?,github_repo_id,github_installation_id,?,?,?,?,?,
 1,id,unixepoch()+300,? FROM font_submissions WHERE ${current}
 AND EXISTS (SELECT 1 FROM families f WHERE f.id=font_submissions.family_id AND f.publishedVersion=font_submissions.version)
 AND NOT EXISTS (SELECT 1 FROM conversion_jobs WHERE family=? AND version=?)
 AND NOT EXISTS (SELECT 1 FROM font_submissions pending WHERE pending.family_id=? AND (pending.version=? OR pending.state IN ('pending','changes_requested')))`
		)
		.bind(
			id,
			release.version,
			release.repository,
			release.tag,
			next.filename,
			sourceKey,
			reason ? "pending" : "approved",
			reason ?? "已通過自動更新檢查。",
			reason ? null : id,
			now,
			now,
			release.releaseId,
			next.asset.id,
			next.asset.name,
			next.zipPath,
			release.publishedAt,
			reason,
			...lock(s),
			s.family_id,
			release.version,
			s.family_id,
			release.version
		);
	await env.FILES.put(sourceKey, next.source, { httpMetadata: { contentType: "application/octet-stream" } });
	try {
		if (reason) {
			await db.batch([
				insert,
				db
					.prepare(
						`UPDATE font_submissions SET auto_update=0,revision=revision+1,github_lease=NULL,sync_status=?
     WHERE ${current} AND EXISTS(SELECT 1 FROM font_submissions WHERE id=?)`
					)
					.bind("新版已送人工審核。" + reason, ...lock(s), id)
			]);
		} else {
			await queueFont(env, { family: s.family_id, version: release.version, source: next.source, weight: s.weight, planHash: PACK_PLAN_HASH }, { statement: insert, submissionId: id });
		}
	} finally {
		// A lost D1 response is ambiguous; only remove confirmed orphaned copies.
		const committed = await db.prepare("SELECT id FROM font_submissions WHERE id=?").bind(id).first();
		if (!committed) await env.FILES.delete(sourceKey);
	}
}

export async function syncGithub(env: Bindings, repoId?: number) {
	const db = env.DB;
	if (!repoId) await db.prepare("DELETE FROM github_deliveries WHERE received_at<unixepoch()-2592000").run();
	// One font at a time bounds memory. Cron also picks up missed deliveries and abandoned leases.
	const claim = db.prepare(`UPDATE font_submissions SET github_lease=?,github_next_check=unixepoch()+180
  WHERE id=(SELECT id FROM font_submissions WHERE auto_update=1 AND state='approved' AND github_current=1
  AND github_next_check<=unixepoch() ${repoId ? "AND github_repo_id=?" : ""} ORDER BY github_next_check,rowid LIMIT 1) RETURNING *`);
	const s = await claim.bind(crypto.randomUUID(), ...(repoId ? [repoId] : [])).first<Source>();
	if (!s) return;
	try {
		await update(env, s);
	} catch (err) {
		const attempts = s.github_failures + 1;
		const message = err instanceof HTTPException && err.status < 500 ? err.message : "無法完成 GitHub 同步，稍後重試。";
		const stop = err instanceof HTTPException && (err.status === 403 || err.status === 400 || ([404, 409].includes(err.status) && attempts >= 3));
		await settle(env, s, message, Math.min(interval, 300 * 2 ** Math.min(8, attempts - 1)), attempts, stop);
	}
}
