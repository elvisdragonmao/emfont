import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import type { Bindings } from "../bindings";
import { cssFamily, published } from "../fonts/delivery";
import { familyID } from "../fonts/validation";
import sdk from "./emfont.js.txt";
import { selectPacks, type Manifest, type Pack } from "./packs";

type Build = { packs: Map<number, Pack>; index: DataView };
const buildCache = new Map<string, Promise<Build>>();
const BUILD_CACHE_SIZE = 8;
const responseHeaders = { "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin", "X-Content-Type-Options": "nosniff" };

async function readBuild(bucket: R2Bucket, key: string): Promise<Build> {
	const [manifest, index] = await Promise.all([bucket.get(`${key}/manifest.json`), bucket.get(`${key}/index.bin`)]);
	if (!manifest || !index) throw new Error("Missing published font index");
	const [metadata, bytes] = await Promise.all([manifest.json<Manifest>(), index.arrayBuffer()]);
	if (metadata.version !== 1 || bytes.byteLength % 514 !== 0) throw new Error("Invalid published font index");
	return { packs: new Map(metadata.packs.map(pack => [pack.id, pack])), index: new DataView(bytes) };
}

function getBuild(bucket: R2Bucket, key: string) {
	const cached = buildCache.get(key);
	if (cached) buildCache.delete(key);
	const pending = cached ?? readBuild(bucket, key);
	buildCache.set(key, pending);
	if (buildCache.size > BUILD_CACHE_SIZE) buildCache.delete(buildCache.keys().next().value!);
	if (!cached)
		void pending.catch(() => {
			if (buildCache.get(key) === pending) buildCache.delete(key);
		});
	return pending;
}

function requestWords(value: unknown): string {
	if (!value || typeof value !== "object" || !("words" in value)) return "";
	const { words } = value;
	if (typeof words === "string") return words;
	if (Array.isArray(words) && words.every(word => typeof word === "string")) return words.join("");
	return "";
}

function failure<T extends 400 | 404 | 413 | 503>(code: T, message: string) {
	return { code, status: "failed", message };
}

export function registerSelection(app: Hono<{ Bindings: Bindings }>) {
	app.use("/g/:id", cors({ origin: "*", allowMethods: ["POST", "GET", "OPTIONS"], allowHeaders: ["Content-Type"] }));
	app.get("/g/:id", c => c.text("You can only use POST method to request font in JSON format", 405, { Allow: "POST, OPTIONS" }));
	app.post("/g/:id", bodyLimit({ maxSize: 1024 * 1024, onError: c => c.json(failure(413, "Font request is too large"), 413) }), async c => {
		c.header("Cache-Control", "private, no-store");
		const payload = await c.req.json<unknown>().catch(() => null);
		const words = requestWords(payload);
		if (!words) return c.json(failure(400, "Missing words parameter"), 400);
		const family = c.req.param("id");
		if (!familyID.test(family)) return c.json(failure(404, `${family} doesn't exist`), 404);
		const job = await published(c, family, null);
		if (!job) return c.json(failure(404, `${family} doesn't exist`), 404);
		const build = await getBuild(c.env.FILES, job.outputKey).catch(() => null);
		if (!build) return c.json(failure(503, "Font index is temporarily unavailable"), 503);
		const selected = selectPacks(build.index, build.packs, words);
		const packs = selected.packs.map(pack => ({ id: pack.id, url: new URL(`/fonts/${pack.hash}.woff2`, c.req.url).href, unicodeRange: pack.range }));
		return c.json({
			code: 200,
			status: "success",
			message: "",
			name: family,
			cssFamily: cssFamily(family),
			location: packs.map(pack => pack.url),
			packs,
			missing: selected.missing,
			weight: job.weight,
			version: job.version
		});
	});
	app.get("/emfont.js", c => c.body(`(${sdk.trim()})(${JSON.stringify(new URL(c.req.url).origin)});\n`, 200, { ...responseHeaders, "Content-Type": "text/javascript; charset=utf-8" }));
	app.get("/emfont.min.js", c => {
		for (const [name, value] of Object.entries(responseHeaders)) c.header(name, value);
		return c.redirect("/emfont.js");
	});
}
