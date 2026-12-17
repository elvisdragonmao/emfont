import { Hono } from "hono";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

// Node's type stripping requires explicit extensions for the Worker's TS imports.
const hook = registerHooks({
	resolve(specifier, context, next) {
		return next(specifier.startsWith(".") && context.parentURL?.startsWith(new URL("../", import.meta.url).href) && !specifier.endsWith(".ts") ? specifier + ".ts" : specifier, context);
	}
});
const { registerAccount } = await import("./index.ts");
const { resolveRepository } = await import("../github/client.ts");
hook.deregister();
test("account creation, profile, sharing, GitHub binding and logout with local provider doubles", async t => {
	const app = new Hono();
	registerAccount(app);
	const sqlite = new DatabaseSync(":memory:");
	for (const migration of [
		"0002_accounts",
		"0003_community",
		"0004_admin",
		"0005_submission",
		"0006_passkeys",
		"0007_submission_revision",
		"0008_session_devices",
		"0010_github_installations",
		"0013_account_email_changes"
	])
		sqlite.exec(readFileSync(new URL("../../../../packages/db/migrations/" + migration + ".sql", import.meta.url), "utf8"));
	const DB = {
		prepare(sql) {
			const stmt = sqlite.prepare(sql);
			return {
				params: [],
				isSelect: /^SELECT /i.test(sql),
				bind(...args) {
					this.params = args;
					return this;
				},
				async run() {
					const meta = stmt.run(...this.params);
					return { meta };
				},
				async all() {
					return { results: stmt.all(...this.params) };
				},
				async first() {
					return stmt.get(...this.params) ?? null;
				}
			};
		},
		async batch(ss) {
			return Promise.all(ss.map(s => (s.isSelect ? s.all() : s.run())));
		}
	};
	const env = { DB, SITE_URL: "https://emfont.test" };
	const jar = new Map();
	async function request(path = "", method = "GET", body, status = 200) {
		const headers = { "content-type": "application/json", "user-agent": "Mozilla/5.0 (Macintosh; testUA) Firefox/150.0", cookie: Array.from(jar.values()).join("; ") };
		const r = await app.request(env.SITE_URL + (path.startsWith("/api/") ? "" : "/api/account") + path, { headers, method, body: body ? JSON.stringify(body) : undefined }, env);
		for (const data of r.headers.getSetCookie()) {
			const cookie = data.split(";")[0];
			jar.set(cookie.split("=")[0], cookie);
		}
		if (path === "/export" && status === 200) {
			assert.match(r.headers.get("content-disposition"), /attachment; filename="emfont-.+\.json"/);
			assert.match(r.headers.get("cache-control"), /no-store/);
		}
		const raw = await r.text();
		assert.equal(r.status, status, path + " " + raw.slice(0, 200));
		if (status === 302) return r.headers.get("location");
		return JSON.parse(raw);
	}
	assert.deepEqual(await request(), { user: null, providers: { email: false, github: false } });
	await request("/code", "POST", { email: "example@example.test" }, 503);
	await request("/favorites", "PUT", {}, 401);
	await request("/export", "GET", undefined, 401);
	await request("/sessions", "GET", undefined, 401);
	const email = "example@example.test";
	const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
	Object.assign(env, {
		MAILTRAP_API_TOKEN: "test",
		MAILTRAP_FROM_EMAIL: "login@example.test",
		GITHUB_APP_ID: "314",
		GITHUB_APP_CLIENT_ID: "local-app",
		GITHUB_APP_CLIENT_SECRET: "test",
		GITHUB_APP_PRIVATE_KEY: privateKey.export({ format: "pem", type: "pkcs8" })
	});
	const installation = { id: 70, app_id: 314, suspended_at: null, account: { id: 140, login: "test", type: "User" } };
	const repo = { id: 1234, name: "font", full_name: "test/font", owner: { id: 140 }, private: false, html_url: "https://github.com/test/font" };
	let code, mail;
	let mailFails = false;
	t.mock.method(globalThis, "fetch", async (url, options) => {
		if (url.startsWith("https://send.api.mailtrap.io/")) {
			mail = JSON.parse(options.body);
			code = mail.text.match(/\d{6}/)[0];
			if (mailFails) return Response.json({ success: false }, { status: 503 });
			return Response.json({ success: true });
		}
		if (url === "https://github.com/login/oauth/access_token") return Response.json({ access_token: "local-stub" });
		if (url === "https://api.github.com/user") return Response.json({ id: 140, login: "test" });
		if (url.startsWith("https://api.github.com/")) {
			const { pathname } = new URL(url);
			if (options.headers.Authorization === "Bearer local-installation") {
				if (pathname === "/installation/repositories") return Response.json({ total_count: 3, repositories: [repo, { ...repo, private: true }, { ...repo, owner: { id: 141 } }] });
				if (pathname === "/repos/test/font") return Response.json(repo);
			} else {
				const [header, claims, signature] = options.headers.Authorization.slice(7).split(".");
				assert.equal(verify("RSA-SHA256", Buffer.from(header + "." + claims), publicKey, Buffer.from(signature, "base64url")), true);
				assert.equal(JSON.parse(Buffer.from(claims, "base64url")).iss, "local-app");
				if (pathname === "/users/test/installation") return new Response(null, { status: 404 });
				if (pathname === "/app") return Response.json({ slug: "emfont-test" });
				if (pathname === "/app/installations/71") return Response.json({ ...installation, id: 71, account: { ...installation.account, id: 141 } });
				if (pathname === "/app/installations/70" || pathname === "/repos/test/font/installation") return Response.json(installation);
				if (pathname === "/app/installations/70/access_tokens") {
					const scope = JSON.parse(options.body);
					assert.deepEqual(scope, scope.repositories ? { repositories: ["font"], permissions: { contents: "read", metadata: "read" } } : { permissions: { metadata: "read" } });
					return Response.json({ token: "local-installation" });
				}
			}
		}
		throw Error("unhandled provider");
	});
	await request("/email/code", "POST", { email }, 401);
	await request("/email/verify", "POST", { email, code: "123456" }, 401);
	await request("/code", "POST", { email });
	assert.match(mail.subject, /登入驗證碼/);
	assert.ok(mail.html.includes(code));
	assert.ok(mail.html.includes('content="light only"'));
	await request("/code", "POST", { email }, 429);
	await request("/verify", "POST", { email, code });
	const { user } = await request();
	assert.equal(user.email, email);
	assert.equal(user.role, "member");
	await request("/profile", "PATCH", { name: "漢字" });
	assert.equal((await request()).user.name, "漢字");
	sqlite
		.prepare(
			`INSERT INTO community_works(id,owner_id,title,note,kind,image_key,image_type,marker_x,marker_y,created_at,updated_at)
 VALUES('work-1',?,'標題','稿件','海報','internal-key','image/png',0,0,'2026-01-01','2026-01-01')`
		)
		.run(user.id);
	await request("/favorites", "PUT", { kind: "work", item: "missing", saved: true }, 404);
	for (const kind of ["work", "work", "font", "font"]) await request("/favorites", "PUT", { kind, item: kind + "-1", saved: true });
	const list = await request("/list", "PUT", { list: "字型", shared: true });
	assert.deepEqual(list.bookmarks, ["work-1"]);
	assert.deepEqual(list.favorites, ["font-1"]);
	assert.deepEqual(await request("/list/" + list.shareId), { list: "字型", favorites: ["font-1"] });
	await request("/list", "PUT", { list: "字型", shared: false });
	await request("/list/" + list.shareId, "GET", null, 404);
	const { url } = await request("/github", "POST");
	const params = new URL(url).searchParams;
	assert.equal(params.get("client_id"), "local-app");
	assert.equal(params.get("code_challenge_method"), "S256");
	assert.equal(params.get("redirect_uri"), env.SITE_URL + "/api/account/github/callback");
	const state = params.get("state");
	assert.equal(await request("/github/callback?state=" + state + "&code=stub", "GET", null, 302), "/settings?github=linked#github");
	assert.equal((await request()).user.githubLogin, "test");
	assert.equal(await request("/github/callback?state=" + state + "&code=stub", "GET", null, 302), "/settings?github=failed#github");
	assert.deepEqual(await request("/github/repos"), { installed: false, installUrl: "https://github.com/apps/emfont-test/installations/new", repositories: [] });
	const setup = id => request("/api/github/setup?installation_id=" + id, "GET", null, 302);
	assert.equal(await setup(71), "/dashboard/fonts/new?github=failed");
	assert.equal(sqlite.prepare("SELECT count(*) AS n FROM github_installations").get().n, 0);
	assert.equal(await setup(70), "/dashboard/fonts/new?github=installed");
	assert.deepEqual(await request("/github/repos"), {
		installed: true,
		installUrl: "https://github.com/settings/installations/70",
		repositories: [{ name: "font", fullName: "test/font", url: repo.html_url, tag: "" }]
	});
	const resolved = await resolveRepository(env, "140", "test/font");
	assert.equal(resolved.id, 1234);
	assert.equal(resolved.installationId, 70);
	repo.private = true;
	await assert.rejects(resolveRepository(env, "140", "test/font"), { status: 403 });
	repo.private = false;
	await request("/github", "DELETE");
	await assert.rejects(resolveRepository(env, "140", "test/font"), { status: 403 });
	assert.equal((await request()).user.githubId, null);

	const options = await request("/passkeys/register/options", "POST");
	assert.equal(options.rp.id, "emfont.test");
	assert.equal(options.authenticatorSelection.userVerification, "required");
	assert.deepEqual((await request("/passkeys")).keys, []);
	// One additional browser for this account, an expired session, and a different owner's session.
	sqlite.exec("INSERT INTO accounts(id,name,email) VALUES('other','other','other@example.test')");
	const extra = sqlite.prepare("INSERT INTO account_sessions(digest,account_id,expires_at,device) VALUES(?,?,unixepoch()+?,?)");
	extra.run("local-secondary", user.id, 120, "Safari · iPhone");
	extra.run("local-expired", user.id, -100, "expired");
	extra.run("other-owner", "other", 120, "other-browser");
	sqlite.prepare("INSERT INTO community_comments(id,owner_id,target_kind,target_id,body,created_at) VALUES('post','other','font','font-1','other-private-comment','2026-01-01')").run();
	const { sessions } = await request("/sessions");
	assert.equal(sessions.length, 2);
	assert.equal(sessions[0].isCurrent, true);
	assert.equal(sessions[0].device, "Firefox · macOS");
	assert.equal(sessions[1].isCurrent, false);
	assert.equal(sessions[1].device, "Safari · iPhone");
	assert.ok(sessions[1].id);
	assert.equal(sessions[0].expiresAt - sessions[0].issuedAt, 2592000);
	const exported = await request("/export");
	assert.equal(exported.profile.email, email);
	assert.equal(exported.works[0].title, "標題");
	assert.equal(exported.comments.length, 0);
	assert.equal(exported.sessions.length, 2);
	assert.equal(exported.favorites.length, 2);
	assert.doesNotMatch(JSON.stringify(exported), /local-secondary|expired|other-browser|other-private-comment|internal-key|digest|public_key|testUA|device_id|source_key/);
	const another = sqlite.prepare("SELECT device_id FROM account_sessions WHERE account_id='other'").get();
	await request("/sessions/" + another.device_id, "DELETE");
	assert.equal(sqlite.prepare("SELECT count(*) AS n FROM account_sessions WHERE account_id='other'").get().n, 1);
	await request("/sessions/" + sessions[1].id, "DELETE");
	assert.deepEqual((await request("/sessions")).sessions, [sessions[0]]);
	assert.equal((await request()).user.id, user.id);
	await t.test("verified email changes preserve the account, revoke other sessions and clear login codes", async () => {
		const target = "updated@example.test";
		const send = (status = 200) => request("/email/code", "POST", { email: target }, status);
		const verify = (value, status = 200) => request("/email/verify", "POST", { email: target, code: value }, status);
		await request("/email/code", "POST", { email }, 400);
		await request("/email/code", "POST", { email: "OTHER@example.test" }, 409);
		await request("/email/code", "POST", { email: "malformed" }, 400);
		mailFails = true;
		await send(502);
		mailFails = false;
		assert.equal(sqlite.prepare("SELECT count(*) AS n FROM account_email_changes").get().n, 0);
		await send();
		await send(429);
		assert.equal(mail.to[0].email, target);
		assert.match(mail.subject, /更改登入信箱/);
		assert.ok(mail.html.includes(code));
		const wrong = code === "123456" ? "123457" : "123456";
		for (let i = 0; i < 5; i++) await verify(wrong, 400);
		await verify(code, 400);
		sqlite.exec("UPDATE account_email_changes SET issued_at=unixepoch()-61");
		await send();
		sqlite.exec("UPDATE account_email_changes SET issued_at=unixepoch()-601");
		await verify(code, 400);
		await send();
		const otp = code;
		const { digest } = await import("./session.ts");
		extra.run(await digest("second"), user.id, 120, "second");
		const first = jar.get("__Host-emfont");
		jar.set("__Host-emfont", "__Host-emfont=second");
		await verify(otp, 400);
		jar.set("__Host-emfont", first);
		sqlite.prepare("INSERT INTO accounts(id,email,name) VALUES('taken',?,'taken')").run(target);
		await verify(otp, 409);
		sqlite.exec("DELETE FROM accounts WHERE id='taken'");
		await request("/code", "POST", { email: target });
		const loginCode = code;
		const updated = await verify(otp);
		assert.equal(updated.user.email, target);
		assert.equal(updated.user.id, user.id);
		assert.equal(updated.user.name, "漢字");
		assert.deepEqual(updated.favorites, ["font-1"]);
		assert.notEqual(updated.user.avatar, user.avatar);
		assert.equal((await request("/sessions")).sessions.length, 1);
		assert.equal(sqlite.prepare("SELECT count(*) AS n FROM account_sessions WHERE account_id='other'").get().n, 1);
		assert.equal(sqlite.prepare("SELECT count(*) AS n FROM account_codes").get().n, 0);
		assert.equal(sqlite.prepare("SELECT count(*) AS n FROM account_email_changes").get().n, 0);
		await verify(otp, 400);
		await request("/verify", "POST", { email: target, code: loginCode }, 400);
	});
	await request("/logout", "POST");
	assert.equal((await request()).user, null);
	assert.equal(sqlite.prepare("SELECT count(*) AS remaining FROM account_sessions WHERE account_id=? AND expires_at>unixepoch()").get(user.id).remaining, 0);
	sqlite.close();
});
