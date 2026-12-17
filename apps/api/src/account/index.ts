import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Bindings } from "../bindings";
import { sendCode, sendEmailChange, verifyCode, verifyEmailChange } from "./email";
import { exportAccount } from "./export";
import { beginGithub, finishGithub, finishSetup, repositories } from "./github";
import { registerPasskeys } from "./passkey";
import { endSession, getUser, listSessions, providers, revokeSession, snapshot } from "./session";
export { getUser, type User } from "./session";

export function registerAccount(app: Hono<{ Bindings: Bindings }>) {
	app.use("/api/account/*", async (c, next) => {
		c.header("Cache-Control", "private, no-store");
		await next();
	});
	app.use("/api/account/*", bodyLimit({ maxSize: 512000, onError: c => c.json({ message: "資料過大。" }, 413) }));
	registerPasskeys(app);
	app.get("/api/account", snapshot);
	app.get("/api/account/sessions", listSessions);
	app.delete("/api/account/sessions/:id", revokeSession);
	app.get("/api/account/export", exportAccount);
	app.post("/api/account/code", sendCode);
	app.post("/api/account/verify", verifyCode);
	app.post("/api/account/email/code", sendEmailChange);
	app.post("/api/account/email/verify", verifyEmailChange);
	app.post("/api/account/github", beginGithub);
	app.get("/api/account/github/callback", finishGithub);
	app.get("/api/account/github/repos", repositories);
	app.get("/api/github/setup", finishSetup);
	app.post("/api/account/logout", async c => {
		await endSession(c);
		return c.json({ user: null, providers: providers(c) });
	});
	app.delete("/api/account/github", async c => {
		const user = await getUser(c);
		if (!user) return c.json({ message: "請先登入。" }, 401);

		await c.env.DB.batch([
			c.env.DB.prepare("UPDATE github_installations SET active=0 WHERE github_id=?").bind(user.githubId),
			c.env.DB.prepare("UPDATE accounts SET github_login=NULL,github_id=NULL WHERE id=?").bind(user.id)
		]);
		return snapshot(c);
	});
	app.patch("/api/account/profile", async c => {
		const user = await getUser(c);
		if (!user) return c.json({ message: "請先登入。" }, 401);
		const input = await c.req.json().catch(() => null);
		const name = typeof input?.name === "string" ? input.name.trim() : "";
		if (!name || name.length > 24) return c.json({ message: "顯示名稱限 1 至 24 字。" }, 400);
		await c.env.DB.prepare("UPDATE accounts SET name=? WHERE id=?").bind(name, user.id).run();
		return snapshot(c);
	});
	app.get("/api/account/avatar/:key", async c => {
		const key = c.req.param("key");
		if (!/^[0-9a-f-]{36}$/.test(key)) return c.notFound();
		const object = await c.env.FILES.get("avatars/" + key);
		if (!object) return c.notFound();
		return new Response(object.body, { headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "public,max-age=3600" } });
	});
	app.on(["PUT", "DELETE"], "/api/account/avatar", async c => {
		const user = await getUser(c);
		if (!user) return c.json({ message: "請先登入。" }, 401);
		const prefix = "/api/account/avatar/";
		let avatar = "";
		if (c.req.method === "PUT") {
			const raw = await c.req.arrayBuffer();
			const signature = String.fromCharCode(...new Uint8Array(raw.slice(0, 16)));
			if (!/^RIFF[\s\S]{4}WEBPVP8[ LX]$/.test(signature)) return c.json({ message: "頭像格式錯誤。" }, 400);
			const key = crypto.randomUUID();
			await c.env.FILES.put("avatars/" + key, raw, { httpMetadata: { contentType: "image/webp" } });
			avatar = prefix + key;
		}
		await c.env.DB.prepare("UPDATE accounts SET avatar=? WHERE id=?").bind(avatar, user.id).run();
		if (user.avatar.startsWith(prefix)) await c.env.FILES.delete("avatars/" + user.avatar.slice(prefix.length));
		return snapshot(c);
	});
	app.put("/api/account/favorites", async c => {
		const user = await getUser(c);
		if (!user) return c.json({ message: "請先登入。" }, 401);
		const input = await c.req.json().catch(() => null);
		if (!["font", "work"].includes(input?.kind) || typeof input?.item !== "string" || !input.item.trim() || input.item.length > 128 || typeof input?.saved !== "boolean")
			return c.json({ message: "收藏項目錯誤。" }, 400);
		if (input.kind === "work" && input.saved) {
			// Check visibility in the write so a concurrent deletion cannot leave an orphaned bookmark.
			const result = await c.env.DB.prepare(
				`INSERT INTO account_favorites(account_id,kind,item) SELECT ?, 'work', id FROM community_works
 WHERE id=? AND review!='hidden' ON CONFLICT DO UPDATE SET item=excluded.item`
			)
				.bind(user.id, input.item)
				.run();
			if (!result.meta.changes) return c.json({ message: "作品已下架或無法查看。" }, 404);
			return c.json({ saved: true });
		}
		const sql = input.saved ? "INSERT OR IGNORE INTO account_favorites(account_id,kind,item) VALUES(?,?,?)" : "DELETE FROM account_favorites WHERE account_id=? AND kind=? AND item=?";
		await c.env.DB.prepare(sql).bind(user.id, input.kind, input.item).run();
		return c.json({ saved: input.saved });
	});
	app.put("/api/account/list", async c => {
		const user = await getUser(c);
		if (!user) return c.json({ message: "請先登入。" }, 401);
		const data = await c.req.json().catch(() => null);
		if (typeof data?.list !== "string" || !data.list.trim() || data.list.length > 64 || typeof data.shared !== "boolean") return c.json({ message: "請輸入清單名稱，最多 64 字。" }, 400);
		await c.env.DB.prepare("UPDATE accounts SET list_name=?, share_id=CASE WHEN ? THEN coalesce(share_id,?) ELSE NULL END WHERE id=?")
			.bind(data.list.trim(), Number(data.shared), crypto.randomUUID(), user.id)
			.run();
		return snapshot(c);
	});
	app.get("/api/account/list/:id", async c => {
		const data = await c.env.DB.prepare(
			`SELECT a.list_name AS list, f.item FROM accounts a LEFT JOIN account_favorites f ON a.id=f.account_id AND f.kind='font'
 WHERE a.share_id=? AND a.active=1 ORDER BY f.rowid`
		)
			.bind(c.req.param("id"))
			.all<{ list: string; item: string | null }>();
		if (!data.results.length) return c.json({ message: "這份清單尚未公開或已停止分享。" }, 404);
		return c.json({ list: data.results[0].list, favorites: data.results.map(x => x.item).filter(Boolean) });
	});
}
