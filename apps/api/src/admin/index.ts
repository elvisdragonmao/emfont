import type { Hono } from "hono";
import { getUser } from "../account";
import type { Bindings } from "../bindings";
import { discordEndpoint, scheduleDiscord } from "./notifications";

type App = Hono<{ Bindings: Bindings }>;
const workActions = { approve: "approved", revise: "revision_requested", reopen: "pending", hide: "hidden" } as const;
const familyId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;
const reportCodes = { runtime: "頁面執行失敗", promise: "非同步工作失敗", render: "頁面載入或顯示失敗", font: "字型載入測試失敗" };
const pageSize = 50;

function pageOffset(value: string | undefined) {
	const offset = Number(value);
	return Number.isSafeInteger(offset) && offset > 0 ? offset : 0;
}

function audit(db: D1Database, actor: string, action: string, target: string, detail: string | null) {
	return db.prepare("INSERT INTO admin_audit (id,actor_id,action,target_id,detail) SELECT ?,?,?,?,? WHERE changes() > 0").bind(crypto.randomUUID(), actor, action, target, detail);
}

function httpsUrl(value: unknown) {
	if (typeof value !== "string" || value.length > 1000) return false;
	try {
		const url = new URL(value);
		return url.protocol === "https:" && !url.username && !url.password;
	} catch {
		return false;
	}
}

function parseMetadata(value: unknown) {
	if (!value || typeof value !== "object") return null;
	const { note, version, updated, repo, category, kind, feature, lang } = value as Record<string, unknown>;
	const tags = (v: unknown, min: number) => Array.isArray(v) && v.length >= min && v.length <= 20 && v.every(t => typeof t === "string" && t.trim() && t.length <= 60);
	if (
		typeof note !== "string" ||
		!note.trim() ||
		note.length > 4000 ||
		typeof version !== "string" ||
		!version.trim() ||
		version.length > 80 ||
		typeof updated !== "string" ||
		!/^\d{4}-\d{2}-\d{2}$/.test(updated) ||
		!Number.isFinite(Date.parse(updated)) ||
		!httpsUrl(repo) ||
		!tags(category, 1) ||
		!tags(kind, 1) ||
		!tags(feature, 0) ||
		!tags(lang, 1)
	)
		return null;
	return { note: note.trim(), version: version.trim(), updated, repo, category, kind, feature, lang };
}

export function registerAdmin(app: App) {
	app.use("/api/admin/*", async (c, next) => {
		const user = await getUser(c);
		if (!user) return c.json({ message: "請先登入" }, 401);
		if (user.role !== "admin") return c.json({ message: "需要管理員權限" }, 403);
		await next();
		c.header("Cache-Control", "no-store");
	});

	app.get("/api/admin/works", async c => {
		const state = c.req.query("state") ?? "pending";
		if (!["pending", "approved", "revision_requested", "hidden"].includes(state)) return c.json({ message: "審查狀態無效" }, 400);
		const { results } = await c.env.DB.prepare(
			`SELECT w.id,w.title,w.note,w.font_id,w.content_revision AS revision,w.marker_x,w.marker_y,w.review,w.review_note,w.updated_at,a.name AS owner_name
				 FROM community_works w JOIN accounts a ON a.id = w.owner_id WHERE w.review = ? ORDER BY w.updated_at DESC, w.id LIMIT ? OFFSET ?`
		)
			.bind(state, pageSize + 1, pageOffset(c.req.query("offset")))
			.all();
		return c.json({ works: results.slice(0, pageSize), more: results.length > pageSize });
	});

	app.patch("/api/admin/works/:id", async c => {
		const admin = await getUser(c);
		if (!admin || admin.role !== "admin") return c.json({ message: "需要管理員權限" }, 403);
		const body = await c.req.json<{ action?: unknown; note?: unknown; revision?: unknown; state?: unknown }>().catch(() => null);
		if (
			!body ||
			typeof body.action !== "string" ||
			!Object.hasOwn(workActions, body.action) ||
			typeof body.revision !== "number" ||
			!Number.isSafeInteger(body.revision) ||
			typeof body.state !== "string"
		) {
			return c.json({ message: "審查動作無效" }, 400);
		}
		const note = typeof body.note === "string" ? body.note.trim() : "";
		if ((body.action === "revise" || body.action === "hide") && (!note || note.length > 500)) return c.json({ message: "請填寫 500 字內的審查原因" }, 400);
		const state = workActions[body.action as keyof typeof workActions];
		const reviewNote = state === "revision_requested" || state === "hidden" ? note : null;
		const id = c.req.param("id");
		const [update] = await c.env.DB.batch([
			c.env.DB.prepare(
				`UPDATE community_works SET review = ?, review_note = ? WHERE id = ? AND content_revision = ? AND review = ? AND review <> ?
				 AND EXISTS (SELECT 1 FROM accounts WHERE id = ? AND active = 1 AND role = 'admin')`
			).bind(state, reviewNote, id, body.revision, body.state, state, admin.id),
			audit(c.env.DB, admin.id, `work.${body.action}`, id, reviewNote)
		]);
		if (!update.meta.changes) return c.json({ message: "作品狀態已變更，請重新整理" }, 409);
		return c.json({ id, state });
	});

	app.get("/api/admin/users", async c => {
		const q = (c.req.query("q") ?? "").trim().slice(0, 120);
		const role = c.req.query("role") ?? "";
		if (role && role !== "admin" && role !== "member") return c.json({ message: "角色無效" }, 400);
		const { results } = await c.env.DB.prepare(
			`SELECT id,name,email,role,active,created_at FROM accounts
			 WHERE (? = '' OR role = ?) AND (instr(lower(name),lower(?)) > 0 OR instr(lower(email),lower(?)) > 0)
			 ORDER BY created_at DESC, id LIMIT ? OFFSET ?`
		)
			.bind(role, role, q, q, pageSize + 1, pageOffset(c.req.query("offset")))
			.all();
		return c.json({ users: results.slice(0, pageSize), more: results.length > pageSize });
	});

	app.patch("/api/admin/users/:id", async c => {
		const admin = await getUser(c);
		if (!admin || admin.role !== "admin") return c.json({ message: "需要管理員權限" }, 403);
		const id = c.req.param("id");
		if (id === admin.id) return c.json({ message: "無法調整自己的角色或狀態" }, 409);
		const body = await c.req.json<{ role?: unknown; active?: unknown }>().catch(() => null);
		if (!body || (body.role !== undefined && body.role !== "admin" && body.role !== "member") || (body.active !== undefined && typeof body.active !== "boolean")) {
			return c.json({ message: "帳號設定無效" }, 400);
		}
		const role = body.role ?? null;
		const active = typeof body.active === "boolean" ? Number(body.active) : null;
		if (role === null && active === null) return c.json({ message: "請提供帳號角色或狀態" }, 400);
		const [update] = await c.env.DB.batch([
			c.env.DB.prepare(
				`UPDATE accounts SET role = coalesce(?, role), active = coalesce(?, active) WHERE id = ?
				 AND EXISTS (SELECT 1 FROM accounts WHERE id = ? AND active = 1 AND role = 'admin')`
			).bind(role, active, id, admin.id),
			audit(c.env.DB, admin.id, "account.update", id, JSON.stringify({ role, active }))
		]);
		if (!update.meta.changes) return c.json({ message: "找不到可調整的帳號" }, 404);
		return c.json({ id });
	});

	app.get("/api/font-metadata", async c => {
		const { results } = await c.env.DB.prepare("SELECT family, metadata FROM font_metadata").all<{ family: string; metadata: string }>();
		return c.json({ metadata: Object.fromEntries(results.map(row => [row.family, JSON.parse(row.metadata)])) });
	});

	app.get("/api/admin/fonts", async c => {
		const { results } = await c.env.DB.prepare("SELECT id, name, publishedVersion FROM families ORDER BY name, id LIMIT ? OFFSET ?")
			.bind(pageSize + 1, pageOffset(c.req.query("offset")))
			.all();
		return c.json({ families: results.slice(0, pageSize), more: results.length > pageSize });
	});

	app.put("/api/admin/fonts/:id", async c => {
		const admin = await getUser(c);
		if (!admin || admin.role !== "admin") return c.json({ message: "需要管理員權限" }, 403);
		const id = c.req.param("id");
		const metadata = parseMetadata(await c.req.json().catch(() => null));
		if (!familyId.test(id) || !metadata) return c.json({ message: "請確認字型資料與 HTTPS 專案網址" }, 400);
		const [update] = await c.env.DB.batch([
			c.env.DB.prepare(
				`INSERT INTO font_metadata (family,metadata)
				 SELECT ?,? WHERE EXISTS (SELECT 1 FROM accounts WHERE id = ? AND active = 1 AND role = 'admin')
				 ON CONFLICT(family) DO UPDATE SET metadata = excluded.metadata, updated_at = unixepoch()`
			).bind(id, JSON.stringify(metadata), admin.id),
			audit(c.env.DB, admin.id, "font.update", id, null)
		]);
		if (!update.meta.changes) return c.json({ message: "需要管理員權限" }, 403);
		return c.json({ metadata });
	});

	app.post("/api/font-reports", async c => {
		const user = await getUser(c);
		if (!user) return c.json({ message: "請先登入" }, 401);
		const body = await c.req.json<{ family?: unknown; characters?: unknown }>().catch(() => null);
		if (!body || typeof body.family !== "string" || !familyId.test(body.family) || typeof body.characters !== "string" || body.characters.length > 200) {
			return c.json({ message: "回報格式無效" }, 400);
		}
		const characters = [...new Set(body.characters)].filter(character => !/^[\s\p{C}]$/u.test(character));
		if (!characters.length || characters.length > 100) return c.json({ message: "請提供 1 至 100 個缺字" }, 400);
		const save = c.env.DB.prepare("INSERT OR IGNORE INTO font_reports (family,character,account_id) VALUES (?,?,?)");
		await c.env.DB.batch(characters.map(character => save.bind(body.family, character, user.id)));
		return c.json({ received: characters.length }, 201);
	});

	app.get("/api/admin/dashboard", async c => {
		const [stats, jobs, heartbeat, reports, deliveries] = await c.env.DB.batch([
			c.env.DB.prepare(
				`SELECT (SELECT count(*) FROM accounts) AS users, (SELECT count(*) FROM community_works WHERE review <> 'hidden') AS works,
				 (SELECT count(*) FROM community_works WHERE review = 'pending') + (SELECT count(*) FROM font_submissions WHERE state = 'pending')
				 + (SELECT count(*) FROM author_claims WHERE state = 'pending') AS pending, (SELECT count(*) FROM font_reports) AS reports`
			),
			c.env.DB.prepare("SELECT id,family,version,state,attempts,createdAt,leaseUntil,lastError,weight FROM conversion_jobs ORDER BY rowid DESC LIMIT 50"),
			c.env.DB.prepare("SELECT seenAt FROM runner_heartbeat WHERE id = 1"),
			c.env.DB.prepare("SELECT family,character,count(*) AS count, max(created_at) AS latest FROM font_reports GROUP BY family,character ORDER BY latest DESC LIMIT 50"),
			c.env.DB.prepare("SELECT id,kind,state,attempts,last_result,updated_at FROM discord_notifications ORDER BY created_at DESC LIMIT 12")
		]);
		return c.json({
			stats: stats.results[0],
			jobs: jobs.results,
			runner: heartbeat.results[0] ?? null,
			reports: reports.results,
			discord: { enabled: !!discordEndpoint(c.env.DISCORD_WEBHOOK_URL), deliveries: deliveries.results }
		});
	});

	app.post("/api/admin/jobs/:id/retry", async c => {
		const admin = await getUser(c);
		if (!admin || admin.role !== "admin") return c.json({ message: "需要管理員權限" }, 403);
		const id = c.req.param("id");
		const [update] = await c.env.DB.batch([
			c.env.DB.prepare(
				`UPDATE conversion_jobs SET state='queued', attempts=0,lastError=NULL WHERE id=? AND state='failed' AND planHash IS NOT NULL
				 AND EXISTS (SELECT 1 FROM accounts WHERE id = ? AND active = 1 AND role = 'admin')`
			).bind(id, admin.id),
			audit(c.env.DB, admin.id, "job.retry", id, null)
		]);
		if (!update.meta.changes) return c.json({ message: "目前無法重試這筆任務" }, 409);
		return c.json({ id, state: "queued" });
	});

	app.post("/api/client-errors", async c => {
		const body = await c.req.json<{ source?: unknown; code?: unknown }>().catch(() => null);
		if (!body || (body.source !== "site" && body.source !== "admin") || typeof body.code !== "string" || !Object.hasOwn(reportCodes, body.code)) {
			return c.json({ message: "錯誤來源無效" }, 400);
		}
		if (body.source === "admin" && (await getUser(c))?.role !== "admin") return c.json({ message: "需要管理員權限" }, 403);
		scheduleDiscord(c, {
			id: `client:${body.source}:${body.code}:${Math.floor(Date.now() / 300_000)}`,
			kind: "error",
			source: body.source,
			summary: reportCodes[body.code as keyof typeof reportCodes]
		});
		return c.body(null, 202);
	});
}
