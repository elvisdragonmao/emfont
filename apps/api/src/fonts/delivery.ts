import type { Context, Hono } from "hono";
import pilots from "../../../../packages/catalog/src/pilots.json";
import type { Bindings } from "../bindings";
import { digest, familyID, versionID } from "./validation";

export type Env = { Bindings: Bindings };
export const cssFamily = (family: string) => pilots.find(f => f.id === family)?.cssFamily ?? family;
type Published = { family: string; weight: number; version: string; sourceKey: string; outputKey: string };

async function response(c: Context<Env>, key: string, type: string, immutable: boolean, name?: string) {
	const object = await c.env.FILES.get(key);
	if (!object) return c.notFound();
	const headers = new Headers({
		"Access-Control-Allow-Origin": "*",
		"Cross-Origin-Resource-Policy": "cross-origin",
		"X-Content-Type-Options": "nosniff",
		"Content-Type": type,
		"Content-Length": String(object.size),
		"Cache-Control": immutable ? "public, max-age=31536000, immutable" : "public, max-age=60",
		ETag: object.httpEtag
	});
	if (name) headers.set("Content-Disposition", `attachment; filename="${name}"`);
	return new Response(object.body, { headers });
}

export async function published(c: Context<Env>, family: string, weight: string | null | undefined = c.req.query("weight")) {
	const version = c.req.query("version");
	if (!familyID.test(family) || (version !== undefined && !versionID.test(version))) return;
	const job = await c.env.DB.prepare(
		`SELECT family,version,sourceKey,outputKey,weight FROM conversion_jobs j JOIN families f ON f.id=j.family
	WHERE family=? AND version=coalesce(?,f.publishedVersion) AND state='ready' AND outputKey IS NOT NULL`
	)
		.bind(family, version ?? null)
		.first<Published>();
	if (job && (weight == null || weight === String(job.weight))) return job;
}

export function registerDelivery(app: Hono<Env>) {
	app.get("/api/fonts/:family", async c => {
		const job = await published(c, c.req.param("family"));
		if (!job) return c.notFound();
		const { family, weight, version, outputKey } = job;
		c.header("Access-Control-Allow-Origin", "*");
		c.header("Cache-Control", "public, max-age=60");
		return c.json({
			family,
			cssFamily: cssFamily(family),
			weight,
			version,
			manifest: `/${outputKey}/manifest.json`,
			index: `/${outputKey}/index.bin`,
			css: `/${outputKey}/font.css`,
			download: `/download/${family}?version=${version}`
		});
	});
	const css = async (c: Context<Env>, family: string, weight?: string) => {
		const job = await published(c, family, weight);
		return job ? response(c, job.outputKey + "/font.css", "text/css; charset=utf-8", !!c.req.query("version")) : c.notFound();
	};
	app.get("/css/:file", c => (c.req.param("file").endsWith(".css") ? css(c, c.req.param("file").slice(0, -4)) : c.notFound()));
	app.get("/css/:family/:file", c => css(c, c.req.param("family"), c.req.param("file").replace(/\.css$/, "")));
	app.get("/download/:family", async c => {
		const job = await published(c, c.req.param("family"));
		if (!job) return c.notFound();
		const ext = job.sourceKey.endsWith(".otf") ? "otf" : "ttf";
		return response(c, job.sourceKey, "font/" + ext, !!c.req.query("version"), `${job.family}-${job.version}.${ext}`);
	});
	app.get("/builds/:hash/:file", async c => {
		const { hash, file } = c.req.param();
		const types = new Map([
			["font.css", "text/css; charset=utf-8"],
			["manifest.json", "application/json"],
			["index.bin", "application/octet-stream"]
		]);
		const type = types.get(file);
		if (
			!type ||
			!digest.test(hash) ||
			!(await c.env.DB.prepare("SELECT 1 FROM conversion_jobs WHERE outputKey=? AND state='ready' LIMIT 1")
				.bind("builds/" + hash)
				.first())
		)
			return c.notFound();
		return response(c, `builds/${hash}/${file}`, type, true);
	});
	// Reserve just the WOFF2 suffix. /fonts/:family is a React Router page.
	app.get("/fonts/:file{[^/]+[.]woff2}", async c => {
		const file = c.req.param("file");
		const hash = file.slice(0, -6);
		if (!digest.test(hash)) return c.notFound();
		const key = new Request(new URL("/fonts/" + file, c.req.url));
		const cache = await caches.open("emfont-woff2");
		const hit = await cache.match(key);
		if (hit) return hit;
		const visible = await c.env.DB.prepare("SELECT 1 FROM uploaded_packs p JOIN conversion_jobs j ON p.jobId=j.id WHERE p.hash=? AND j.state='ready' LIMIT 1").bind(hash).first();
		if (!visible) return c.notFound();
		const res = await response(c, "fonts/" + file, "font/woff2", true);
		if (res.ok) c.executionCtx.waitUntil(cache.put(key, res.clone()));
		return res;
	});
}
