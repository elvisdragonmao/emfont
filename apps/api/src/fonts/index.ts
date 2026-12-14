import type { Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { timingSafeEqual } from "node:crypto";
import { scheduleDiscord } from "../admin/notifications";
import type { Bindings } from "../bindings";
import { cssFamily, registerDelivery, type Env } from "./delivery";
import { queueFont } from "./queue";
import { requireValid, sha256, validateBuild, validatePlan, validateWoff2, type Job } from "./validation";
export { validateSource } from "./validation";
export { queueFont };

const alive = "id=? AND state='working' AND leaseToken=? AND leaseUntil>unixepoch()";
const heartbeat = "INSERT INTO runner_heartbeat(id,seenAt) VALUES(1,unixepoch()) ON CONFLICT(id) DO UPDATE SET seenAt=excluded.seenAt";
const expired = () => new HTTPException(409, { message: "Lease expired" });
function failed(c: Context<Env>, id: string) {
	scheduleDiscord(c, { kind: "error", source: "runner", id: "conversion-" + id, summary: "轉檔失敗，已達重試次數上限。任務 " + id });
}

async function leased(c: Context<Env>) {
	const id = c.req.param("id");
	const token = c.req.header("X-Job-Lease");
	if (!id || !token) throw expired();
	const job = await c.env.DB.prepare(`SELECT * FROM conversion_jobs WHERE ${alive}`).bind(id, token).first<Job>();
	if (!job) throw expired();
	return job;
}

async function part(form: FormData, name: string) {
	const file = form.get(name);
	requireValid(file && typeof file !== "string", "Missing " + name);
	return file.arrayBuffer();
}

export function registerFonts(app: Hono<{ Bindings: Bindings }>) {
	registerDelivery(app);
	app.use("/api/runner/*", async (c, next) => {
		const token = c.env.RUNNER_TOKEN;
		const encoder = new TextEncoder();
		const actual = encoder.encode(c.req.header("Authorization") ?? "");
		const expected = encoder.encode("Bearer " + token);
		c.header("Cache-Control", "no-store");
		if (!token || actual.length !== expected.length || !timingSafeEqual(actual, expected)) return c.json({ message: "Unauthorized" }, 401);

		await next();
	});
	app.use("/api/runner/*", bodyLimit({ maxSize: 32 * 1024 * 1024 }));
	app.post("/api/runner/plans", async c => {
		const plan = await c.req.arrayBuffer();
		validatePlan(plan);
		const planHash = await sha256(plan);
		await c.env.FILES.put(`plans/${planHash}/plan.bin`, plan, { onlyIf: { etagDoesNotMatch: "*" } });
		return c.json({ planHash });
	});
	app.post("/api/runner/jobs", async c => {
		const { family, version, weight, planHash } = c.req.query();
		requireValid(family && version && weight && planHash, "Missing job parameters");
		return c.json(await queueFont(c.env, { family, version, weight: Number(weight), planHash, source: await c.req.arrayBuffer() }));
	});
	app.get("/api/runner/jobs/:id", async c => {
		const job = await c.env.DB.prepare("SELECT id,family,version,weight,state,attempts,lastError,outputKey FROM conversion_jobs WHERE id=?").bind(c.req.param("id")).first();
		return job ? c.json(job) : c.notFound();
	});
	app.post("/api/runner/claim", async c => {
		const db = c.env.DB;
		const [, stale, claim] = await db.batch([
			db.prepare(heartbeat),
			db.prepare("UPDATE conversion_jobs SET state='failed',leaseToken=NULL,leaseUntil=NULL,lastError='Lease expired' WHERE state='working' AND attempts>=3 AND leaseUntil<=unixepoch() RETURNING id"),
			db
				.prepare(
					`UPDATE conversion_jobs SET leaseToken=?,leaseUntil=unixepoch()+180,state='working',attempts=attempts+1
				WHERE id=(SELECT id FROM conversion_jobs WHERE planHash IS NOT NULL AND attempts<3 AND (state='queued' OR (state='working' AND leaseUntil<=unixepoch())) ORDER BY rowid LIMIT 1)
				RETURNING id,family,sourceKey,weight,planHash,leaseToken`
				)
				.bind(crypto.randomUUID())
		]);
		for (const row of stale.results) failed(c, String((row as { id: string }).id));
		const job = claim.results[0] as Job | undefined;
		return job ? c.json({ ...job, family: cssFamily(job.family) }) : c.body(null, 204);
	});
	app.post("/api/runner/jobs/:id/heartbeat", async c => {
		const db = c.env.DB;
		const [result] = await db.batch([
			db.prepare(`UPDATE conversion_jobs SET leaseUntil=unixepoch()+180 WHERE ${alive}`).bind(c.req.param("id"), c.req.header("X-Job-Lease") ?? ""),
			db.prepare(heartbeat)
		]);
		if (!result.meta.changes) throw expired();
		return c.body(null, 204);
	});
	app.post("/api/runner/jobs/:id/fail", async c => {
		const id = c.req.param("id");
		const job = await c.env.DB.prepare(
			`UPDATE conversion_jobs SET leaseToken=NULL, leaseUntil=NULL,lastError=?,state=CASE WHEN attempts<3 THEN 'queued' ELSE 'failed' END WHERE ${alive} RETURNING state`
		)
			.bind((await c.req.text()).slice(0, 500), id, c.req.header("X-Job-Lease") ?? "")
			.first<{ state: string }>();
		if (!job) throw expired();
		if (job.state === "failed") failed(c, id);
		return c.json(job);
	});
	app.get("/api/runner/jobs/:id/:asset", async c => {
		const job = await leased(c);
		const asset = c.req.param("asset");
		if (asset !== "source" && asset !== "plan") return c.notFound();
		const file = await c.env.FILES.get(asset === "source" ? job.sourceKey : `plans/${job.planHash}/plan.bin`);
		return file ? c.body(file.body) : c.notFound();
	});
	app.post("/api/runner/jobs/:id/packs", async c => {
		const job = await leased(c);
		const files = (await c.req.formData()).getAll("pack");
		requireValid(files.length > 0 && files.length <= 24);
		const receipts = await Promise.all(
			files.map(async file => {
				requireValid(typeof file !== "string");
				const bytes = await file.arrayBuffer();
				validateWoff2(bytes);
				const hash = await sha256(bytes);
				requireValid(hash + ".woff2" === file.name, "Pack digest mismatch");
				await c.env.FILES.put("fonts/" + file.name, bytes, { onlyIf: { etagDoesNotMatch: "*" } });
				return { hash, bytes: bytes.byteLength };
			})
		);
		const result = await c.env.DB.prepare(
			`INSERT OR IGNORE INTO uploaded_packs(jobId,hash,bytes)
			SELECT ?, json_extract(value,'$.hash'), json_extract(value,'$.bytes') FROM json_each(?) WHERE EXISTS(SELECT 1 FROM conversion_jobs WHERE ${alive})`
		)
			.bind(job.id, JSON.stringify(receipts), job.id, job.leaseToken)
			.run();
		if (!result.meta.changes) await leased(c);
		return c.body(null, 204);
	});
	app.post("/api/runner/jobs/:id/publish", async c => {
		const job = await leased(c);
		const form = await c.req.formData();
		const [manifest, index, css, plan, receipts] = await Promise.all([
			part(form, "manifest.json"),
			part(form, "index.bin"),
			part(form, "font.css"),
			c.env.FILES.get(`plans/${job.planHash}/plan.bin`),
			c.env.DB.prepare("SELECT hash,bytes FROM uploaded_packs WHERE jobId=?").bind(job.id).all<{ hash: string; bytes: number }>()
		]);
		requireValid(plan && manifest.byteLength < 4 * 1024 * 1024 && index.byteLength <= 4352 * 514 && css.byteLength < 4 * 1024 * 1024);
		const uploaded = new Map(receipts.results.map(row => [row.hash, row.bytes]));
		const hashes = await validateBuild({ ...job, family: cssFamily(job.family) }, uploaded, manifest, index, css, await plan.arrayBuffer());
		const prefix = "builds/" + (await sha256(manifest));
		await Promise.all(
			[
				["manifest.json", manifest],
				["index.bin", index],
				["font.css", css]
			].map(([name, data]) => c.env.FILES.put(prefix + "/" + name, data, { onlyIf: { etagDoesNotMatch: "*" } }))
		);
		const db = c.env.DB;
		// One transaction prunes abandoned uploads, finalizes this exact lease and
		// selects the newest successful submission even if workers finish out of order.
		const [, updated] = await db.batch([
			db
				.prepare(`DELETE FROM uploaded_packs WHERE jobId=? AND hash NOT IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM conversion_jobs WHERE ${alive})`)
				.bind(job.id, JSON.stringify(hashes), job.id, job.leaseToken),
			db.prepare(`UPDATE conversion_jobs SET outputKey=?,state='ready',leaseToken=NULL,leaseUntil=NULL,lastError=NULL WHERE ${alive}`).bind(prefix, job.id, job.leaseToken),
			db
				.prepare(
					`UPDATE families SET publishedVersion=(SELECT version FROM conversion_jobs WHERE family=? AND state='ready' AND outputKey IS NOT NULL ORDER BY rowid DESC LIMIT 1)
				WHERE id=? AND EXISTS(SELECT 1 FROM conversion_jobs WHERE id=? AND outputKey=? AND state='ready')`
				)
				.bind(job.family, job.family, job.id, prefix)
		]);
		if (!updated.meta.changes) throw expired();
		return c.json({ outputKey: prefix, packs: hashes.length });
	});
}
