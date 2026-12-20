import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import type { Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { Bindings } from "../bindings";
import { clearCookie, clientIp, digest, getUser, nonce, shortCookie, startSession, type AccountContext } from "./session";

const key = "__Host-emfont-passkey";
const site = (c: AccountContext) => new URL(c.env.SITE_URL);
async function issue(c: AccountContext, challenge: string, owner: string | null) {
	const token = nonce(),
		db = c.env.DB;
	await db.batch([
		db.prepare("DELETE FROM account_webauthn WHERE expires_at<=unixepoch()"),
		db.prepare("INSERT INTO account_webauthn(digest,challenge,account_id,expires_at) VALUES(?,?,?,unixepoch()+300)").bind(await digest(token), challenge, owner)
	]);
	shortCookie(c, key, token);
}
async function consume(c: AccountContext, owner: string | null) {
	const token = getCookie(c, key);
	if (!token) return;
	clearCookie(c, key);
	const flow = await c.env.DB.prepare("DELETE FROM account_webauthn WHERE digest=? AND account_id IS ? AND expires_at>unixepoch() RETURNING challenge")
		.bind(await digest(token), owner)
		.first<{ challenge: string }>();
	if (flow) return { expectedChallenge: flow.challenge, expectedOrigin: site(c).origin, expectedRPID: site(c).hostname, requireUserVerification: true };
}
function missing(c: AccountContext) {
	return c.json({ message: "請先登入。" }, 401);
}
function invalid(c: AccountContext) {
	return c.json({ message: "Passkey 驗證未完成，請重新操作。" }, 400);
}
export function registerPasskeys(app: Hono<{ Bindings: Bindings }>) {
	//負責向 Hono 註冊 API 路由
	app.get("/api/account/passkeys", async c => {
		const user = await getUser(c);
		if (!user) return missing(c);
		const result = await c.env.DB.prepare("SELECT id,name,created_at AS createdAt,last_used AS lastUsed FROM account_passkeys WHERE account_id=? ORDER BY created_at").bind(user.id).all();
		return c.json({ keys: result.results });
	});
	app.post("/api/account/passkeys/register/options", async c => {
		const user = await getUser(c);
		if (!user) return missing(c);
		const keys = await c.env.DB.prepare("SELECT id FROM account_passkeys WHERE account_id=?").bind(user.id).all<{ id: string }>();
		if (keys.results.length >= 20) return c.json({ message: "每個帳號最多可建立 20 組 Passkey。" }, 409);
		const options = await generateRegistrationOptions({
			rpName: "emfont",
			rpID: site(c).hostname,
			userID: new TextEncoder().encode(user.id),
			userName: user.email,
			userDisplayName: user.name,
			excludeCredentials: keys.results,
			authenticatorSelection: { residentKey: "required", userVerification: "required" }
		});
		await issue(c, options.challenge, user.id);
		return c.json(options);
	});
	app.post("/api/account/passkeys/register", async c => {
		const user = await getUser(c);
		if (!user) return missing(c);
		const opts = await consume(c, user.id);
		if (!opts) return invalid(c);
		const response = await c.req.json().catch(() => null);
		const result = await verifyRegistrationResponse({ ...opts, response }).catch(() => null);
		if (!result?.verified || !result.registrationInfo) return invalid(c);
		const { id, publicKey, counter } = result.registrationInfo.credential;
		const created = await c.env.DB.prepare("INSERT OR IGNORE INTO account_passkeys(id,account_id,name,public_key,counter) VALUES(?,?,?,?,?)").bind(id, user.id, "Passkey", publicKey, counter).run();
		if (!created.meta.changes) return invalid(c);
		return c.json({ registered: true });
	});
	app.post("/api/account/passkeys/login/options", async c => {
		//與 email.ts 的 ip bucket 同做法：一小時 20 次，超過後 upsert 不改動，靠 meta.changes 判斷
		const db = c.env.DB,
			bucket = "passkey-login:" + (await clientIp(c));
		console.log("bucket", bucket);
		const [, rate] = await db.batch([
			db.prepare("DELETE FROM account_rate WHERE expires_at<=unixepoch()"),
			db
				.prepare(
					`INSERT INTO account_rate(bucket,requests,expires_at) VALUES (?,1,unixepoch()+3600)
 ON CONFLICT(bucket) DO UPDATE SET requests=requests+1 WHERE requests<20`
				)
				.bind(bucket)
		]);
		if (!rate.meta.changes) return c.json({ message: "要求次數過多，請一小時後再試。" }, 429);
		const options = await generateAuthenticationOptions({ rpID: site(c).hostname, userVerification: "required" });
		await issue(c, options.challenge, null);
		return c.json(options);
	});
	app.post("/api/account/passkeys/login", async c => {
		const opts = await consume(c, null),
			response = await c.req.json().catch(() => null);
		if (!opts || typeof response?.id !== "string") return invalid(c);
		const device = await c.env.DB.prepare("SELECT account_id,public_key,counter FROM account_passkeys WHERE id=?")
			.bind(response.id)
			.first<{ account_id: string; public_key: number[]; counter: number }>();
		if (!device) return invalid(c);
		const result = await verifyAuthenticationResponse({ ...opts, response, credential: { id: response.id, publicKey: new Uint8Array(device.public_key), counter: device.counter } }).catch(() => null);
		if (!result?.verified) return invalid(c);
		const changed = await c.env.DB.prepare("UPDATE account_passkeys SET counter=?,last_used=unixepoch() WHERE id=? AND counter=?")
			.bind(result.authenticationInfo.newCounter, response.id, device.counter)
			.run();
		if (!changed.meta.changes || !(await startSession(c, device.account_id))) return invalid(c);
		return c.json({ authenticated: true });
	});
	app.on(["PATCH", "DELETE"], "/api/account/passkeys/:id", async c => {
		const user = await getUser(c);
		if (!user) return missing(c);
		const id = c.req.param("id"),
			db = c.env.DB;
		if (c.req.method === "DELETE") {
			await db.prepare("DELETE FROM account_passkeys WHERE id=? AND account_id=?").bind(id, user.id).run();
		} else {
			const data = await c.req.json().catch(() => null);
			if (typeof data?.name !== "string" || !data.name.trim() || data.name.length > 40) return c.json({ message: "請填寫 1 至 40 字的名稱。" }, 400);
			await db.prepare("UPDATE account_passkeys SET name=? WHERE id=? AND account_id=?").bind(data.name.trim(), id, user.id).run();
		}
		return c.json({ updated: true });
	});
}
