import { Hono } from "hono";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { extractFont, listFonts } from "./zip.ts";

const source = new URL("../", import.meta.url).href;
const hook = registerHooks({
	resolve(specifier, context, next) {
		if (specifier.startsWith(".") && context.parentURL?.startsWith(source)) {
			if (specifier.endsWith(".json")) return { ...next(specifier, context), importAttributes: { type: "json" } };
			else if (!specifier.endsWith(".ts")) specifier += existsSync(new URL(specifier + ".ts", context.parentURL)) ? ".ts" : "/index.ts";
		}
		return next(specifier, context);
	}
});
const { resolveUpdate, matchingAsset } = await import("./github.ts");
const { registerSubmission } = await import("./index.ts");
const { digest } = await import("../account/session.ts");
hook.deregister();

function archive(path, bytes, { stored = false, size = bytes.length, crc = crc32(bytes) } = {}) {
	const data = stored ? bytes : deflateRawSync(bytes),
		name = Buffer.from(path);
	const local = Buffer.alloc(30),
		central = Buffer.alloc(46),
		end = Buffer.alloc(22);
	local.writeUInt32LE(0x04034b50);
	local.writeUInt16LE(stored ? 0 : 8, 8);
	local.writeUInt32LE(crc, 14);
	local.writeUInt32LE(data.length, 18);
	local.writeUInt32LE(size, 22);
	local.writeUInt16LE(name.length, 26);
	central.writeUInt32LE(0x02014b50);
	local.copy(central, 6, 4, 30);
	end.writeUInt32LE(0x06054b50);
	end.writeUInt16LE(1, 8);
	end.writeUInt16LE(1, 10);
	end.writeUInt32LE(central.length + name.length, 12);
	end.writeUInt32LE(local.length + name.length + data.length, 16);
	return Uint8Array.from(Buffer.concat([local, name, data, central, name, end])).buffer;
}
const font = Buffer.alloc(60);
font.writeUInt32BE(0x10000);
font.writeUInt16BE(3, 4);
["head", "cmap", "maxp"].forEach((tag, i) => font.write(tag, 12 + i * 16));
const path = "fonts-2.0/標準.ttf";
const zip = archive(path, font);
const asset = { name: "release-v2.0.zip", id: 423, state: "uploaded", size: zip.byteLength, browser_download_url: "https://github.com/mimi/test/releases/download/v2.0/release-v2.0.zip" };
test("ZIP selection validates stored and deflated entries and bounds output", async () => {
	assert.deepEqual(listFonts(zip), [{ path, size: font.length }]);
	for (const data of [zip, archive(path, font, { stored: true })]) assert.deepEqual(Buffer.from(await extractFont(data, path)), font);
	for (const excluded of ["../font.ttf", "/font.ttf", "font.zip", "__MACOSX/font.ttf", "fonts/.hidden.ttf"]) assert.deepEqual(listFonts(archive(excluded, font)), []);
	for (const data of [new ArrayBuffer(1), archive(path, font, { size: 1 }), archive(path, font, { crc: 42 }), archive(path, font, { size: 33554433 })]) await assert.rejects(extractFont(data, path));
});
test("a release must preserve the reviewed asset and member name or version pattern", async t => {
	t.mock.method(globalThis, "fetch", async url => {
		assert.equal(url.href, asset.browser_download_url);
		return new Response(zip);
	});
	const prior = { github_asset_name: "release-v1.0.zip", github_zip_path: "fonts-1.0/標準.ttf", filename: "標準.ttf", release_tag: "v1.0" };
	const release = { repository: "mimi/test", assets: [asset], tag: "v2.0" };
	const result = await resolveUpdate(release, prior);
	assert.equal(result.zipPath, path);
	assert.deepEqual(Buffer.from(result.source), font);
	assert.equal(await resolveUpdate(release, { ...prior, github_zip_path: "other.ttf" }), null);
	assert.equal(matchingAsset([{ name: "Regular-500.ttf" }], "Regular-400.ttf", "v4", "v5"), undefined);
});

test("GitHub submission is pinned to the installation and approved version; reapproval and disconnect invalidate old sync settings", async t => {
	const sqlite = new DatabaseSync(":memory:");
	t.after(() => sqlite.close());
	const dir = new URL("../../../../packages/db/migrations/", import.meta.url);
	for (const file of readdirSync(dir)
		.filter(x => /^\d+.*\.sql$/.test(x))
		.sort())
		sqlite.exec(readFileSync(new URL(file, dir), "utf8"));
	const DB = {
		prepare(sql) {
			const stmt = sqlite.prepare(sql);
			let values = [];
			return {
				bind(...params) {
					values = params;
					return this;
				},
				async first() {
					return stmt.get(...values) ?? null;
				},
				async run() {
					return { meta: stmt.run(...values) };
				},
				async execute() {
					return sql.startsWith("SELECT ") ? { results: stmt.all(...values) } : this.run();
				}
			};
		},
		async batch(stmts) {
			return Promise.all(stmts.map(s => s.execute()));
		}
	};
	const files = new Map();
	const env = {
		DB,
		FILES: { put: (k, v) => files.set(k, v), head: () => true, get: k => new Response(files.get(k)) },
		GITHUB_APP_CLIENT_ID: "test",
		GITHUB_APP_ID: "20",
		GITHUB_APP_PRIVATE_KEY: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" })
	};
	sqlite.exec(
		"INSERT INTO accounts(id,email,name,github_id,role) VALUES('me','demo@example.com','Demo','99','admin');INSERT INTO github_installations(installation_id,github_id,login) VALUES(30,'99','mimi');"
	);
	sqlite.prepare("INSERT INTO account_sessions(digest,account_id,expires_at) VALUES(?,'me',unixepoch()+900)").run(await digest("member"));
	const app = new Hono();
	registerSubmission(app);
	t.mock.method(globalThis, "fetch", async url => {
		if (url.href === asset.browser_download_url) return new Response(zip);
		if (url === "https://api.github.com/repos/mimi/test/installation") return Response.json({ id: 30, app_id: 20, account: { id: 99, type: "User", login: "mimi" }, suspended_at: null });
		if (url === "https://api.github.com/app/installations/30/access_tokens") return Response.json({ token: "test" });
		if (url === "https://api.github.com/repos/mimi/test") return Response.json({ id: 222, full_name: "mimi/test", private: false, owner: { id: 99 } });
		if (url === "https://api.github.com/repos/mimi/test/releases/latest") return Response.json({ id: 123, published_at: "2026-01-01T00:00:00Z", tag_name: "v2.0", assets: [asset] });
		throw Error("Unknown mock");
	});
	async function api(route, body, status = 200, method = body ? "POST" : "GET") {
		const res = await app.request("https://example.org/api/" + route, { method, headers: { cookie: "__Host-emfont=member" }, body: body instanceof FormData ? body : JSON.stringify(body) }, env);
		const raw = await res.text();
		assert.equal(res.status, status, route + " " + raw);
		return res.ok ? JSON.parse(raw) : null;
	}
	const result = await api("me/font-archive?repository=mimi/test&releaseTag=v2.0&assetId=423");
	assert.equal(result.files[0].path, path);
	const form = new FormData();
	for (const [key, value] of Object.entries({
		name: "Demo",
		description: "Test",
		licenseUrl: "https://example.org/",
		family: "Demo",
		method: "github",
		rightsConfirmed: "yes",
		autoUpdate: "1",
		weight: "400",
		assetId: "423",
		releaseTag: "v2.0",
		repository: "mimi/test",
		zipPath: path
	}))
		form.set(key, value);
	form.set("version", "ignored");
	const { id } = await api("me/font-submissions", form, 201);
	form.set("reuseSource", "yes");
	form.set("revision", "0");
	form.set("autoUpdate", "0");
	await api("me/font-submissions/" + id, form, 200, "PUT");
	await api("me/font-submissions/" + id, form, 409, "PUT");
	const submitted = sqlite.prepare("SELECT * FROM font_submissions WHERE id=?").get(id);
	assert.equal(submitted.auto_update, 0);
	assert.equal(submitted.github_zip_path, path);
	form.set("revision", "1");
	form.set("autoUpdate", "1");
	await api("me/font-submissions/" + id, form, 200, "PUT");
	const toggle = "me/font-submissions/" + id + "/auto-update";
	const read = () => sqlite.prepare("SELECT * FROM font_submissions WHERE id=?").get(id);
	assert.equal(read().github_current, 0);
	assert.equal(read().github_asset_id, 423);
	assert.equal(read().version, "v2.0");
	await api(toggle, { autoUpdate: false, revision: 2 }, 409);
	await api("admin/submissions/" + id + "/review", { action: "approve", revision: 2 });
	assert.equal((await api("me/submissions")).fonts[0].can_toggle_sync, 1);
	await api(toggle, { autoUpdate: false, revision: 2 });
	await api(toggle, { autoUpdate: true, revision: 2 }, 409);
	await api(toggle, { autoUpdate: true, revision: 3 });
	sqlite.exec("UPDATE github_installations SET active=0");
	assert.equal(read().auto_update, 0);
	sqlite.exec("UPDATE github_installations SET active=1");
	await api(toggle, { autoUpdate: true, revision: 5 });
	sqlite.exec("UPDATE accounts SET github_id=NULL");
	assert.equal(read().auto_update, 0);
	sqlite.exec(
		"INSERT INTO font_submissions(id,account_id,family_id,name,version,weight,description,license_url,method,filename,source_key,state,created_at,updated_at) VALUES ('new','me','Demo','Demo','v3',400,'','','manual','Demo.ttf','demo','approved',1,1)"
	);
	assert.equal(read().github_current, 0);
});
