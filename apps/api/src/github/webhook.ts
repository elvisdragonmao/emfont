import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Bindings } from "../bindings";
import { syncGithub } from "./sync";

type Payload = {
	action?: string;
	installation?: { id?: number; account?: { id: number; login: string } };
	repository?: { id: number; full_name: string; private: boolean; archived: boolean; owner: { id: number } };
	release?: { id: number; draft: boolean; prerelease: boolean };
	repositories_removed?: { id: number }[];
	sender?: { id: number };
	account?: { id: number; login: string };
};

const numberId = (value?: number): value is number => Number.isSafeInteger(value) && Number(value) > 0;

async function verified(secret: string, body: ArrayBuffer, signature: string) {
	if (!/^sha256=[0-9a-f]{64}$/.test(signature)) return false;
	const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
	const mac = Uint8Array.from(signature.slice(7).match(/../g)!, s => parseInt(s, 16));
	return crypto.subtle.verify("HMAC", key, mac, body);
}

export async function acceptDelivery(db: D1Database, event: string, delivery: string, data: Payload) {
	const receipt = crypto.randomUUID();
	const action = typeof data.action === "string" ? data.action.slice(0, 50) : "";
	const ops = [db.prepare("INSERT OR IGNORE INTO github_deliveries(delivery,event,action,receipt) VALUES(?,?,?,?)").bind(delivery, event, action, receipt)];
	// Gate every mutation on this receipt so a redelivery cannot reverse a later change.
	const apply = (sql: string, ...values: (string | number)[]) =>
		ops.push(db.prepare(sql + " AND EXISTS (SELECT 1 FROM github_deliveries WHERE delivery=? AND receipt=?)").bind(...values, delivery, receipt));
	const installation = data.installation?.id;
	const repo = data.repository;
	const update = "UPDATE font_submissions SET github_lease=NULL,github_next_check=0,github_failures=0";
	const pause = update + ", auto_update=0,sync_status=?,revision=revision+1 WHERE auto_update=1 AND github_installation_id=?";
	if (event === "github_app_authorization" && action === "revoked" && numberId(data.sender?.id)) {
		apply("UPDATE accounts SET github_id=NULL,github_login=NULL WHERE github_id=?", String(data.sender.id));
		apply("UPDATE github_installations SET active=0 WHERE github_id=?", String(data.sender.id));
	}
	if (numberId(installation)) {
		if (event === "installation" && ["deleted", "suspend"].includes(action)) {
			apply("UPDATE github_installations SET active=0 WHERE installation_id=?", installation);
		} else if (event === "installation_repositories" && action === "removed" && Array.isArray(data.repositories_removed)) {
			const ids = data.repositories_removed.map(item => item.id).filter(numberId);
			apply(pause + " AND github_repo_id IN (SELECT value FROM json_each(?))", "已移除此專案的存取權，自動更新已暫停。", installation, JSON.stringify(ids));
		} else if (event === "installation_target" && action === "renamed") {
			const account = data.account ?? data.installation?.account;
			if (numberId(account?.id) && account && /^[\w-]{1,100}$/.test(account.login)) {
				apply("UPDATE github_installations SET login=? WHERE installation_id=? AND github_id=?", account.login, installation, String(account.id));
				apply("UPDATE accounts SET github_login=? WHERE github_id=?", account.login, String(account.id));
				apply(update + ",repository=?||substr(repository,instr(repository,'/')) WHERE github_current=1 AND github_installation_id=?", account.login, installation);
			}
		} else if (repo && numberId(repo.id)) {
			const source = " WHERE github_current=1 AND github_installation_id=? AND github_repo_id=?";
			if (event === "repository") {
				if (["deleted", "transferred", "archived", "privatized"].includes(action) || repo.archived || repo.private) {
					apply(pause + " AND github_repo_id=?", "專案已移轉、封存、刪除或改為私人，請重新確認來源。", installation, repo.id);
				} else if (action === "renamed" && /^[a-z0-9-]+\/[a-z0-9._-]+$/i.test(repo.full_name)) {
					apply(update + ",repository=?" + source, repo.full_name, installation, repo.id);
				}
			} else if (event === "release" && numberId(data.release?.id)) {
				if (["deleted", "unpublished"].includes(action)) {
					apply(pause + " AND github_repo_id=? AND github_release_id=?", "目前的發行版本已撤回，請確認上游狀態。", installation, repo.id, data.release.id);
				} else if (!data.release?.draft && !data.release?.prerelease && ["published", "released", "created", "edited"].includes(action)) {
					apply(update + source + " AND auto_update=1", installation, repo.id);
				}
			}
		}
	}
	const [inserted, ...effects] = await db.batch(ops);
	return { duplicate: !inserted.meta.changes, changed: effects.some(op => op.meta.changes > 0) };
}

export function registerGithub(app: Hono<{ Bindings: Bindings }>) {
	app.post("/api/github/webhook", bodyLimit({ maxSize: 2 * 1024 * 1024 }), async c => {
		const secret = c.env.GITHUB_APP_WEBHOOK_SECRET;
		if (!secret) return c.json({ message: "GitHub App 尚未設定。" }, 503);
		const raw = await c.req.arrayBuffer();
		if (!(await verified(secret, raw, c.req.header("X-Hub-Signature-256") ?? ""))) return c.json({ message: "Invalid signature" }, 401);
		const event = c.req.header("X-GitHub-Event") ?? "",
			delivery = c.req.header("X-GitHub-Delivery") ?? "";
		if (!/^[a-z_]{1,64}$/.test(event) || !/^[a-zA-Z0-9-]{1,100}$/.test(delivery)) return c.body(null, 400);
		let data: Payload;
		try {
			data = JSON.parse(new TextDecoder().decode(raw));
		} catch {
			return c.body(null, 400);
		}
		if (!data || typeof data !== "object" || Array.isArray(data)) return c.body(null, 400);
		const outcome = await acceptDelivery(c.env.DB, event, delivery, data);
		if (event === "release" && outcome.changed) c.executionCtx.waitUntil(syncGithub(c.env, data.repository?.id));
		return c.json({ ok: true, duplicate: outcome.duplicate });
	});
}
