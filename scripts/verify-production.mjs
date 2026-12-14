import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const base = new URL(process.argv[2] || "https://emfont.com");
const pilots = JSON.parse(await readFile(new URL("../packages/catalog/src/pilots.json", import.meta.url)));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
let checked = 0;
async function get(path, status = 200, options = {}) {
	const url = new URL(path, base);
	assert.equal(url.origin, base.origin);
	const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(30000), ...options });
	assert.equal(res.status, status, path + " returned " + res.status);
	checked++;
	return res;
}
const json = async path => (await get(path)).json();
const bytes = async path => Buffer.from(await (await get(path)).arrayBuffer());
assert.equal((await json("/api/health")).mode, "production");
assert.equal((await json("/api/ready")).ready, true);
for (const path of ["/", "/fonts", "/tree", "/designer", "/explore", "/tools/compare", "/tools/analyze", "/docs/loading", "/docs/api", "/blog/font-subsetting", "/status", "/about"]) {
	const html = await (await get(path)).text();
	assert.ok(html.includes('rel="canonical" href="https://emfont.com' + path + '"'), path);
	assert.doesNotMatch(html, /name="robots" content="noindex|emfont-prototype\.elvismao\.workers\.dev/);
}
for (const path of ["/admin", "/admin/users", "/admin/fonts", "/admin/console", "/login", "/dashboard", "/settings", "/sitemap.xml", "/robots.txt", "/emfont.js"]) (await get(path)).body?.cancel();
for (const path of ["/api/admin/dashboard", "/api/account/export", "/api/runner/jobs/no-job"]) (await get(path, 401)).body?.cancel();
for (const path of ["/fonts/no-such-family", "/css/no-such-family.css", "/api/missing", "/explore/no-such-id", "/type/NotoSansTC.woff2"]) (await get(path, 404)).body?.cancel();
assert.equal((await json("/api/account")).user, null);
const empty = process.argv.includes("--empty-local");
if (empty) assert.equal(base.hostname, "127.0.0.1");
for (const { id, cssFamily, weight, sourceBytes } of pilots) {
	for (const suffix of ["", "/glyphs"]) (await get("/fonts/" + id + suffix)).body?.cancel();
	(await get("/css/" + id + ".css?weight=999", 404)).body?.cancel();
	if (empty) {
		(await get("/api/fonts/" + id, 404)).body?.cancel();
		continue;
	}
	const meta = await json("/api/fonts/" + id);
	assert.equal(meta.cssFamily, cssFamily);
	assert.equal(meta.weight, weight);
	const manifest = await json(meta.manifest);
	const css = await get("/css/" + id + ".css?weight=" + weight);
	assert.equal(css.headers.get("access-control-allow-origin"), "*");
	assert.equal(digest(Buffer.from(await css.arrayBuffer())), manifest.cssHash);
	assert.equal(digest(await bytes(meta.index)), manifest.indexHash);
	const source = await bytes(meta.download);
	assert.equal(source.length, sourceBytes);
	assert.equal(digest(source), manifest.sourceHash);
	const expectedChars = await (await get("/type/" + id + ".txt")).text();
	assert.equal(new Set(expectedChars).size, manifest.codepoints);
	const api = await get("/g/" + id, 200, { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://example.org" }, body: JSON.stringify({ words: " 臺灣臺灣🦄" }) });
	assert.equal(api.headers.get("access-control-allow-origin"), "*");
	const selected = await api.json();
	assert.equal(selected.version, meta.version);
	assert.equal(selected.cssFamily, cssFamily);
	assert.deepEqual(selected.missing, ["🦄"]);
	assert.ok(selected.packs.length > 0);
	const selectedIds = new Set(selected.packs.map(p => p.id));
	assert.equal(selected.packs.length, selectedIds.size);
	const queue = manifest.packs.filter(p => process.argv.includes("--all") || selectedIds.has(p.id));
	assert.ok(queue.length >= selectedIds.size);
	await Promise.all(
		Array.from({ length: 4 }, async () => {
			for (let pack; (pack = queue.shift());) {
				const r = await get("/fonts/" + pack.hash + ".woff2");
				assert.equal(r.headers.get("content-type"), "font/woff2");
				assert.equal(r.headers.get("access-control-allow-origin"), "*");
				assert.match(r.headers.get("cache-control"), /immutable/);
				const data = Buffer.from(await r.arrayBuffer());
				assert.equal(data.length, pack.bytes);
				assert.equal(digest(data), pack.hash);
			}
		})
	);
	console.log(id, meta.version, manifest.codepoints, "codepoints", manifest.packs.length, "packs");
}
console.log("Verified", checked, "responses from", base.origin);
