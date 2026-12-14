import { Hono } from "hono";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

// Node's type stripping requires explicit extensions for the Worker's TS imports.
const hook = registerHooks({
	resolve(specifier, context, next) {
		return next(specifier.startsWith("./") && context.parentURL?.startsWith(new URL(".", import.meta.url).href) && !specifier.endsWith(".ts") ? specifier + ".ts" : specifier, context);
	}
});
const { registerAccount } = await import("./index.ts");
hook.deregister();
test("account creation, profile, sharing, GitHub binding and logout with local provider doubles", async t => {
	const app = new Hono();
	registerAccount(app);
	const sqlite = new DatabaseSync(":memory:");
	for (const migration of ["0002_accounts", "0006_passkeys"]) sqlite.exec(readFileSync(new URL("../../../../packages/db/migrations/" + migration + ".sql", import.meta.url), "utf8"));
	const DB = {
		prepare(sql) {
			const stmt = sqlite.prepare(sql);
			return {
				params: [],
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
			return Promise.all(ss.map(s => s.run()));
		}
	};
	const env = { DB, SITE_URL: "https://emfont.test" };
	const jar = new Map();
	async function request(path = "", method = "GET", body, status = 200) {
		const headers = { "content-type": "application/json", cookie: Array.from(jar.values()).join("; ") };
		const r = await app.request(env.SITE_URL + "/api/account" + path, { headers, method, body: body ? JSON.stringify(body) : undefined }, env);
		for (const data of r.headers.getSetCookie()) {
			const cookie = data.split(";")[0];
			jar.set(cookie.split("=")[0], cookie);
		}
		const raw = await r.text();
		assert.equal(r.status, status, path + " " + raw.slice(0, 200));
		if (status === 302) return r.headers.get("location");
		return JSON.parse(raw);
	}
	assert.deepEqual(await request(), { user: null, providers: { email: false, github: false } });
	await request("/code", "POST", { email: "example@example.test" }, 503);
	await request("/favorites", "PUT", {}, 401);
	const email = "example@example.test";
	Object.assign(env, { MAILTRAP_API_TOKEN: "test", MAILTRAP_FROM_EMAIL: "login@example.test", GITHUB_CLIENT_ID: "test", GITHUB_CLIENT_SECRET: "test" });
	let code;
	t.mock.method(globalThis, "fetch", async (url, options) => {
		if (url.startsWith("https://send.api.mailtrap.io/")) {
			code = JSON.parse(options.body).text.match(/\d{6}/)[0];
			return Response.json({ success: true });
		}
		if (url === "https://github.com/login/oauth/access_token") return Response.json({ access_token: "local-stub" });
		if (url === "https://api.github.com/user") return Response.json({ id: 140, login: "test" });
		throw Error("unhandled provider");
	});
	await request("/code", "POST", { email });
	await request("/code", "POST", { email }, 429);
	await request("/verify", "POST", { email, code });
	const { user } = await request();
	assert.equal(user.email, email);
	assert.equal(user.role, "member");
	await request("/profile", "PATCH", { name: "漢字" });
	assert.equal((await request()).user.name, "漢字");
	for (const kind of ["work", "font", "font"]) await request("/favorites", "PUT", { kind, item: kind + "-1", saved: true });
	const list = await request("/list", "PUT", { list: "字型", shared: true });
	assert.deepEqual(list.bookmarks, ["work-1"]);
	assert.deepEqual(list.favorites, ["font-1"]);
	assert.deepEqual(await request("/list/" + list.shareId), { list: "字型", favorites: ["font-1"] });
	await request("/list", "PUT", { list: "字型", shared: false });
	await request("/list/" + list.shareId, "GET", null, 404);
	const { url } = await request("/github", "POST");
	const state = new URL(url).searchParams.get("state");
	assert.equal(await request("/github/callback?state=" + state + "&code=stub", "GET", null, 302), "/settings?github=linked#github");
	assert.equal((await request()).user.githubLogin, "test");
	await request("/github", "DELETE");
	assert.equal((await request()).user.githubId, null);

	const options = await request("/passkeys/register/options", "POST");
	assert.equal(options.rp.id, "emfont.test");
	assert.equal(options.authenticatorSelection.userVerification, "required");
	assert.deepEqual((await request("/passkeys")).keys, []);
	await request("/logout", "POST");
	assert.equal((await request()).user, null);
	assert.equal(sqlite.prepare("SELECT count(*) AS remaining FROM account_sessions").get().remaining, 0);
	sqlite.close();
});
