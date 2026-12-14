import { Hono } from "hono";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

const source = new URL("../", import.meta.url).href;
const hook = registerHooks({
	resolve(specifier, context, next) {
		if (specifier.startsWith(".") && context.parentURL?.startsWith(source) && !specifier.endsWith(".ts")) {
			const target = new URL(specifier, context.parentURL);
			specifier += existsSync(new URL(target.href + ".ts")) ? ".ts" : "/index.ts";
		}
		return next(specifier, context);
	}
});
const { drainCommunityImages, registerCommunity } = await import("./index.ts");
const { registerAccount } = await import("../account/index.ts");
const { digest } = await import("../account/session.ts");
hook.deregister();

test("owners can delete works, related records, and private R2 images", async () => {
	const app = new Hono();
	registerCommunity(app);
	registerAccount(app);
	const sqlite = new DatabaseSync(":memory:");
	const migrations = new URL("../../../../packages/db/migrations/", import.meta.url);
	for (const name of ["0002_accounts", "0003_community", "0009_community_cleanup"]) {
		sqlite.exec(readFileSync(new URL(name + ".sql", migrations), "utf8"));
	}
	const DB = {
		prepare(sql) {
			const statement = sqlite.prepare(sql);
			let values = [];
			return {
				bind(...params) {
					values = params;
					return this;
				},
				async first(column) {
					const row = statement.get(...values);
					return column ? (row?.[column] ?? null) : (row ?? null);
				},
				async all() {
					return { results: statement.all(...values) };
				},
				async run() {
					return { meta: statement.run(...values) };
				}
			};
		}
	};
	const objects = new Map();
	let unavailable = false;
	const FILES = {
		async get(key) {
			return objects.get(key) ?? null;
		},
		async delete(key) {
			if (unavailable) throw new Error("simulated R2 failure");
			objects.delete(key);
		}
	};
	const env = { DB, FILES };
	for (const [name, role] of [
		["owner", "member"],
		["member", "member"],
		["admin", "admin"]
	]) {
		sqlite.prepare("INSERT INTO accounts (id, email, name, role) VALUES (?, ?, ?, ?)").run(name, name + "@example.test", name, role);
		sqlite.prepare("INSERT INTO account_sessions (digest, account_id, expires_at) VALUES (?, ?, unixepoch() + 300)").run(await digest(name), name);
	}
	for (const [id, review] of [
		["public", "pending"],
		["private", "hidden"]
	]) {
		sqlite
			.prepare(
				"INSERT INTO community_works (id, owner_id, title, note, kind, image_key, image_type, marker_x, marker_y, created_at, updated_at, review) VALUES (?, 'owner', ?, 'description', '海報', ?, 'image/png', 50, 50, datetime('now'), datetime('now'), ?)"
			)
			.run(id, id, id, review);
		sqlite.prepare("INSERT INTO community_comments VALUES (?, 'member', 'work', ?, 'comment', datetime('now'))").run(id, id);
		objects.set(id, { body: new Uint8Array([137, 80, 78, 71]), size: 4 });
	}
	sqlite.prepare("INSERT INTO account_favorites VALUES ('member', 'work', 'private')").run();

	async function request(path, status, method = "GET", session, body) {
		const headers = new Headers();
		if (session) headers.set("Cookie", "__Host-emfont=" + session);
		if (body) headers.set("Content-Type", "application/json");
		const response = await app.request(path, { method, headers, body: body && JSON.stringify(body) }, env);
		assert.equal(response.status, status, method + " " + path);
		return response;
	}
	const count = (table, column, id) => sqlite.prepare("SELECT count(*) AS total FROM " + table + " WHERE " + column + " = ?").get(id).total;

	await request("/api/works/public", 401, "DELETE");
	await request("/api/works/public", 404, "DELETE", "member");
	await request("/api/works/public", 404, "DELETE", "admin");
	await request("/api/works/public", 200);
	const favorite = { kind: "work", item: "public", saved: true };
	await request("/api/account/favorites", 200, "PUT", "member", favorite);
	assert.equal(count("community_comments", "target_id", "public"), 1);
	assert.equal(count("account_favorites", "item", "public"), 1);

	await request("/api/works/public", 200, "DELETE", "owner");
	await request("/api/works/public", 404);
	await request("/api/works/public/image", 404, "GET", "owner");
	await request("/api/comments/work/public", 404);
	await request("/api/account/favorites", 404, "PUT", "member", favorite);
	assert.equal(count("community_comments", "target_id", "public"), 0);
	assert.equal(count("account_favorites", "item", "public"), 0);
	assert.equal(objects.has("public"), false);

	await request("/api/works/private/image", 404);
	await request("/api/works/private/image", 200, "GET", "owner");
	unavailable = true;
	await request("/api/works/private", 200, "DELETE", "owner");
	await request("/api/works/private/image", 404, "GET", "owner");
	assert.equal(count("community_image_cleanup", "work_id", "private"), 1);
	assert.equal(objects.has("private"), true);
	assert.equal(count("community_comments", "target_id", "private"), 0);
	assert.equal(count("account_favorites", "item", "private"), 0);

	unavailable = false;
	await drainCommunityImages(env);
	await drainCommunityImages(env);
	assert.equal(count("community_image_cleanup", "work_id", "private"), 0);
	assert.equal(objects.has("private"), false);
	sqlite.close();
});
