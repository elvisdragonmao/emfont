import { Hono } from "hono";
import assert from "node:assert/strict";
import { createHmac, generateKeyPairSync } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { font } from "./font-fixture.mjs";

const hook = registerHooks({
	resolve(specifier, context, next) {
		return next(specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier) ? specifier + ".ts" : specifier, context);
	}
});
const { registerGithub, acceptDelivery } = await import("./webhook.ts");
const { syncGithub } = await import("./sync.ts");
hook.deregister();

const privateKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
const release = { installation: { id: 3 }, repository: { id: 10 }, action: "published", release: { id: 30 } };
function setup(t, options = {}) {
	const sqlite = new DatabaseSync(":memory:");
	t.after(() => sqlite.close());
	const migrations = new URL("../../../../packages/db/migrations/", import.meta.url);
	for (const name of readdirSync(migrations)
		.filter(x => x.endsWith(".sql"))
		.sort())
		sqlite.exec(readFileSync(new URL(name, migrations), "utf8"));
	sqlite.exec(`
 INSERT INTO accounts (id,email,name,github_id,github_login) VALUES ('user','test@example.org','author','2','owner');
 INSERT INTO github_installations VALUES(3,'2','owner',1);
 INSERT INTO families VALUES('Test','Test','v1');
 INSERT INTO conversion_jobs (id,family,version,sourceKey,state,weight) VALUES ('old','Test','v1','old.ttf','ready',400);
 INSERT INTO font_submissions (id,account_id,family_id,name,version,weight,description,license_url,method,repository,release_tag,filename,source_key,state,job_id,created_at,updated_at,github_repo_id,github_installation_id,github_release_id,github_asset_id,github_published_at,auto_update,github_next_check)
 VALUES('old','user','Test','Test','v1',400,'A','https://example.org/license','github','owner/font','v1','font-v1.ttf','old.ttf','approved','old',0,0,10,3,20,21,1,1,unixepoch()+7200);`);
	const DB = {
		prepare(sql) {
			const st = sqlite.prepare(sql);
			let args = [];
			return {
				bind(...values) {
					args = values;
					return this;
				},
				run() {
					return { meta: st.run(...args) };
				},
				all() {
					return { results: st.all(...args) };
				},
				first() {
					return st.get(...args) ?? null;
				},
				execute() {
					return st.columns().length ? this.all() : this.run();
				}
			};
		},
		async batch(ops) {
			sqlite.exec("BEGIN");
			try {
				const res = ops.map(op => op.execute());
				sqlite.exec("COMMIT");
				return res;
			} catch (err) {
				sqlite.exec("ROLLBACK");
				throw err;
			}
		}
	};
	const store = new Map([["old.ttf", font()]]);
	const FILES = {
		head: key => ({ size: store.get(key)?.byteLength ?? 1 }),
		get: (key, { range }) => ({ arrayBuffer: async () => store.get(key).slice(range.offset, range.offset + range.length) }),
		put: (key, data) => store.set(key, data),
		delete: key => store.delete(key)
	};
	const env = { DB, FILES, GITHUB_APP_ID: "1", GITHUB_APP_CLIENT_ID: "test", GITHUB_APP_WEBHOOK_SECRET: "test", GITHUB_APP_PRIVATE_KEY: privateKey };
	const app = new Hono();
	registerGithub(app);
	const send = async (id, event, data, secret = "test") => {
		const body = JSON.stringify(data),
			wait = [];
		const res = await app.request(
			"/api/github/webhook",
			{ method: "POST", headers: { "X-GitHub-Event": event, "X-GitHub-Delivery": id, "X-Hub-Signature-256": "sha256=" + createHmac("sha256", secret).update(body).digest("hex") }, body },
			env,
			{ waitUntil: p => wait.push(p) }
		);
		await Promise.all(wait);
		return res;
	};
	const repo = { id: 10, owner: { id: 2 }, full_name: "owner/font", private: false, archived: false, disabled: false };
	const source = font({ version: "2", ...options });
	const asset = { state: "uploaded", id: 31, name: "font-v2.ttf", browser_download_url: "https://github.com/owner/font/releases/download/v2/font-v2.ttf", size: source.byteLength };
	const latest = { id: 30, draft: false, prerelease: false, published_at: "2026-10-02T00:00:00Z", tag_name: "v2", assets: [asset] };
	const paths = [];
	t.mock.method(globalThis, "fetch", async url => {
		const { pathname: path } = new URL(url);
		paths.push(path);
		if (path === "/repos/owner/font/installation") return Response.json({ id: 3, app_id: 1, account: { id: 2, type: "User", login: "owner" }, suspended_at: null });
		if (path === "/app/installations/3/access_tokens") return Response.json({ token: "mock" });
		if (path === "/repos/owner/font") return Response.json(repo);
		if (path === "/repos/owner/font/releases/latest") return Response.json(latest);
		if (String(url) === asset.browser_download_url) return new Response(source);
		throw Error("Unexpected request");
	});
	return { sqlite, env, send, paths, latest, repo, store, row: () => sqlite.prepare("SELECT * FROM font_submissions WHERE id='old'").get() };
}
test("signed published release queues exactly one job and retains the old public version until conversion", async t => {
	const { send, sqlite, paths, row } = setup(t);
	assert.equal((await send("a", "release", release, "wrong")).status, 401);
	assert.equal((await send("a", "release", { ...release, release: { id: 30, prerelease: true } })).status, 200);
	assert.equal(paths.length, 0);
	assert.equal((await send("b", "release", release)).status, 200);
	assert.equal((await (await send("b", "release", release)).json()).duplicate, true);
	const rows = sqlite.prepare("SELECT version,state FROM conversion_jobs ORDER BY rowid").all();
	assert.deepEqual(
		rows.map(r => [r.version, r.state]),
		[
			["v1", "ready"],
			["v2", "queued"]
		],
		JSON.stringify({ paths, status: row().sync_status })
	);
	assert.equal(row().auto_update, 0);
	assert.equal(sqlite.prepare("SELECT publishedVersion FROM families").get().publishedVersion, "v1");
	await send("c", "release", release);
	assert.equal(sqlite.prepare("SELECT count(*) AS n FROM conversion_jobs").get().n, 2);
});
test("scheduled reconciliation sends a licensing change to review and never queues the font", async t => {
	const { env, sqlite, row } = setup(t, { license: "changed" });
	sqlite.exec("UPDATE font_submissions SET github_next_check=0");
	await Promise.all([syncGithub(env), syncGithub(env)]);
	assert.match(row().sync_status, /授權/);
	assert.equal(row().auto_update, 0);
	assert.equal(sqlite.prepare("SELECT state FROM font_submissions WHERE version='v2'").get().state, "pending");
	assert.equal(sqlite.prepare("SELECT count(*) AS n FROM conversion_jobs").get().n, 1);
});
test("installation removal, repository removal and suspension pause affected sources", async t => {
	const { env, row, paths, sqlite } = setup(t);
	await acceptDelivery(env.DB, "installation_repositories", "foo", { installation: { id: 3 }, action: "removed", repositories_removed: [{ id: 8 }] });
	assert.equal(row().auto_update, 1);
	await acceptDelivery(env.DB, "installation_repositories", "bar", { installation: { id: 3 }, action: "removed", repositories_removed: [{ id: 10 }] });
	assert.equal(row().auto_update, 0);
	sqlite.exec("UPDATE font_submissions SET auto_update=1");
	await acceptDelivery(env.DB, "installation", "foo2", { installation: { id: 3 }, action: "suspend" });
	assert.equal(row().auto_update, 0);
	assert.equal(paths.length, 0);
});
test("missing assets back off, then pause without a bogus version", async t => {
	const { send, row, latest, sqlite, env } = setup(t);
	latest.assets = [];
	await send("missing-0", "release", release);
	for (let i = 1; i < 3; i++) {
		sqlite.exec("UPDATE font_submissions SET github_next_check=0");
		await syncGithub(env);
	}
	assert.equal(row().github_failures, 3);
	assert.equal(row().auto_update, 0);
	assert.equal(sqlite.prepare("SELECT count(*) AS n FROM font_submissions").get().n, 1);
});

test("a renamed source follows its repository ID and earlier deliveries cannot undo a later rename", async t => {
	const { send, row } = setup(t);
	const rename = name => ({ ...release, action: "renamed", repository: { id: 10, full_name: "owner/" + name } });
	await send("rename-a", "repository", rename("old"));
	await send("rename-b", "repository", rename("new"));
	await send("rename-a", "repository", rename("old"));
	assert.equal(row().repository, "owner/new");
	await send("private", "repository", { ...release, action: "privatized" });
	assert.equal(row().auto_update, 0);
});
test("unlinked accounts and changed ownership cannot continue background publication", async t => {
	const { send, repo, sqlite, row } = setup(t);
	repo.owner.id = 99;
	await send("changed", "release", release);
	assert.equal(row().auto_update, 0);
	assert.equal(sqlite.prepare("SELECT count(*) AS n FROM conversion_jobs").get().n, 1);
	await send("revoked", "github_app_authorization", { action: "revoked", sender: { id: 2 } });
	assert.equal(sqlite.prepare("SELECT github_id FROM accounts").get().github_id, null);
	assert.equal(sqlite.prepare("SELECT active FROM github_installations").get().active, 0);
});
