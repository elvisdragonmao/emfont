// Start a disposable local Worker and use an actual Rust build as the fixture.
// No production bindings, credentials or writes outside the temp directory.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const [sourcePath, artifactDir] = process.argv.slice(2);
if (!artifactDir) throw new Error("Pass the source font and its converter output directory");
const root = fileURLToPath(new URL("../../", import.meta.url));
const api = join(root, "apps/api");
const cli = join(api, "node_modules/.bin/wrangler");
const plan = await readFile(join(root, "packages/font-packs/generated/zh-Hant.bin"));
const source = await readFile(sourcePath);
const artifact = name => readFile(join(artifactDir, name));
const meta = JSON.parse(await artifact("manifest.json"));
const family = meta.family === "EmfontInkThin" ? "ChenYuLuoYan" : meta.family;
const hash = buf => createHash("sha256").update(buf).digest("hex");
assert.equal(hash(source), meta.sourceHash);
assert.equal(hash(plan), meta.planHash);
const token = randomUUID();
const dir = await mkdtemp(join(tmpdir(), "emfont-test-"));
const server = createServer().listen(0, "127.0.0.1");
await once(server, "listening");
const port = server.address().port;
server.close();
const origin = "http://127.0.0.1:" + port;
const auth = { Authorization: "Bearer " + token };
async function check(path, status = 200, body, lease) {
	const headers = path.startsWith("/api/runner/") ? { ...auth } : {};
	if (lease) headers["X-Job-Lease"] = lease;
	const res = await fetch(origin + path, { method: body !== undefined ? "POST" : "GET", body, headers });
	assert.equal(res.status, status, path + " returned " + res.status);
	return res;
}

const runner = (path, body, status = 200) => check("/api/runner/" + path, status, body);
const queue = (version, weight = meta.weight, status) => runner("jobs?" + new URLSearchParams({ family, version, weight, planHash: meta.planHash }), source, status);
const claim = async () => (await runner("claim", "")).json();
const write = (job, path, body, status) => check("/api/runner/jobs/" + job.id + "/" + path, status, body, job.leaseToken);

async function upload(job) {
	for (let i = 0; i < meta.packs.length; i += 16) {
		const form = new FormData();
		for (const pack of meta.packs.slice(i, i + 16)) {
			const name = pack.hash + ".woff2";
			form.append("pack", new Blob([await artifact(name)]), name);
		}
		await write(job, "packs", form, 204);
	}
}

async function test() {
	assert.equal((await fetch(origin + "/api/runner/claim", { method: "POST" })).status, 401);
	await runner("plans", plan);
	await queue("bad/name", 400, 400);
	const first = await (await queue("v1")).json();
	assert.deepEqual(await (await queue("v1")).json(), first);
	await queue("v1", meta.weight === 100 ? 400 : 100, 409);
	const original = await claim();
	await runner("claim", "", 204);
	await write(original, "fail", "test failure");
	const older = await claim();
	assert.equal(older.id, original.id);
	await write(original, "heartbeat", "", 409);
	await write(older, "heartbeat", "", 204);
	await queue("v2");
	const newer = await claim();
	const form = new FormData();
	for (const key of ["manifest.json", "font.css", "index.bin"]) form.append(key, new Blob([await artifact(key)]), key);
	await write(newer, "publish", form, 400);
	await upload(newer);
	const font = "/fonts/" + meta.packs[0].hash + ".woff2";
	await check(font, 404);
	await check("/download/" + family, 404);
	const index = await artifact("index.bin");
	form.set("index.bin", new Blob([index.subarray(1)]), "index.bin");
	await write(newer, "publish", form, 400);
	form.set("index.bin", new Blob([index]), "index.bin");
	await write(newer, "publish", form);
	await upload(older);
	await write(older, "publish", form);
	const published = await (await check("/api/fonts/" + family)).json();
	assert.equal(published.version, "v2");
	assert.equal(published.cssFamily, meta.family);
	const prior = await (await check("/api/fonts/" + family + "?version=v1")).json();
	assert.equal(prior.version, "v1");
	await check("/css/" + family + ".css?weight=0", 404);
	for (const [path, digest] of [
		["/css/" + family + ".css?weight=" + meta.weight, meta.cssHash],
		["/css/" + family + "/" + meta.weight, meta.cssHash],
		["/css/" + family + "/" + meta.weight + ".css", meta.cssHash],
		[published.index, meta.indexHash],
		[published.css, meta.cssHash],
		[published.manifest, hash(await artifact("manifest.json"))],
		[published.download, meta.sourceHash],
		[font, meta.packs[0].hash]
	]) {
		const res = await check(path);
		assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
		if (!path.startsWith("/css/")) assert.match(res.headers.get("Cache-Control"), /immutable/);
		assert.equal(hash(Buffer.from(await res.arrayBuffer())), digest);
	}
	await queue("v3");
	for (let attempt = 1; attempt <= 3; attempt++) {
		const failed = await claim();
		const state = await (await write(failed, "fail", "fixture")).json();
		assert.equal(state.state, attempt === 3 ? "failed" : "queued");
	}
	await runner("claim", "", 204);
	assert.equal((await (await check("/api/fonts/" + family)).json()).version, "v2");
	console.log("Verified", family, meta.packs.length, "packs, retry, stale lease, rejected artifacts, out-of-order publication and versioned delivery.");
}

let worker;
try {
	const migrations = join(root, "packages/db/migrations");
	const sql = await Promise.all(
		(await readdir(migrations))
			.filter(name => /^000[01]_.*\.sql$/.test(name))
			.sort()
			.map(name => readFile(join(migrations, name), "utf8"))
	);
	await writeFile(join(dir, "db.sql"), sql.join("\n"));
	await writeFile(
		join(dir, "main.ts"),
		`import { Hono } from ${JSON.stringify(join(api, "node_modules/hono"))};
	import { registerFonts } from ${JSON.stringify(join(api, "src/fonts/index.ts"))};
	const app=new Hono(); registerFonts(app); export default app;`
	);
	await writeFile(
		join(dir, "wrangler.jsonc"),
		JSON.stringify({
			name: "emfont-transport-test",
			main: "main.ts",
			compatibility_date: "2026-09-01",
			compatibility_flags: ["nodejs_compat"],
			vars: { RUNNER_TOKEN: token },
			d1_databases: [{ binding: "DB", database_name: "test", database_id: randomUUID() }],
			r2_buckets: [{ binding: "FILES", bucket_name: "test" }]
		})
	);
	const opts = { cwd: dir, env: { PATH: process.env.PATH, HOME: dir, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" } };
	execFileSync(cli, ["d1", "execute", "DB", "--local", "--file=db.sql"], opts);
	worker = spawn(cli, ["dev", "--local", "--port", String(port), "--show-interactive-dev-session=false", "--log-level=error"], { ...opts, stdio: "inherit", detached: true });
	for (let i = 0; i < 100; i++) {
		if (worker.exitCode !== null) throw new Error("Local Worker failed");
		if (await fetch(origin).catch(() => null)) break;
		await wait(100);
	}
	await test();
} finally {
	if (worker?.exitCode === null) {
		process.kill(-worker.pid, "SIGTERM");
		await once(worker, "exit");
	}
	await rm(dir, { recursive: true, force: true });
}
