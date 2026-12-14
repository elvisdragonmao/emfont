import type { Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import pilots from "../../../../packages/catalog/src/pilots.json";
import { PACK_PLAN_HASH } from "../../../../packages/font-packs/src/index";
import { getUser } from "../account";
import type { Bindings } from "../bindings";
import { queueFont } from "../fonts";
import { familyID, validateSource, versionID } from "../fonts/validation";
import { downloadFontAsset, fontExtension, fontLimit, latestFontRelease } from "./github";

type Environment = { Bindings: Bindings };
type Member = NonNullable<Awaited<ReturnType<typeof getUser>>>;
type Status = "pending" | "approved" | "changes_requested" | "rejected";
type FontSubmission = {
	id: string;
	account_id: string;
	family_id: string;
	name: string;
	version: string;
	weight: number;
	description: string;
	license_url: string;
	method: "manual" | "github";
	repository: string | null;
	release_tag: string | null;
	filename: string;
	source_key: string;
	state: Status;
	revision: number;
	job_id: string | null;
};
type Claim = {
	id: string;
	account_id: string;
	author_slug: string;
	state: Status;
	revision: number;
};

const editableStates = ["pending", "changes_requested"];
const fontCatalogFields = `s.id, s.family_id, s.name, s.version, s.weight, s.description, s.license_url, s.method, s.repository, s.release_tag,
	s.filename, s.state, s.review_note, s.revision, s.job_id, s.created_at, s.updated_at,
	j.state AS job_state, f.publishedVersion AS published_version`;
const fontJoins = "LEFT JOIN conversion_jobs j ON j.id = s.job_id LEFT JOIN families f ON f.id = s.family_id";
const claimCatalogFields = "s.id, s.author_slug, s.author_name, s.note, s.state, s.review_note, s.revision, s.created_at, s.updated_at";
const states = { approve: "approved", revise: "changes_requested", reject: "rejected" } as const;

function memberOnly(handler: (c: Context<Environment>, account: Member) => Promise<Response>, admin = false) {
	return async (c: Context<Environment>) => {
		c.header("Cache-Control", "private, no-store");
		const account = await getUser(c);
		if (!account) throw new HTTPException(401, { message: "請先登入。" });
		if (admin && account.role !== "admin") throw new HTTPException(403, { message: "僅限管理員。" });
		return handler(c, account);
	};
}

function text(value: unknown, limit: number, label: string, required = true) {
	const field = typeof value === "string" ? value.trim() : "";
	if ((required && !field) || field.length > limit || field.includes("\0")) {
		throw new HTTPException(400, { message: label + "格式有誤。" });
	}
	return field;
}

function license(value: unknown) {
	const field = text(value, 2048, "授權來源");
	try {
		const url = new URL(field);
		if (url.protocol === "https:" && !url.username && !url.password) return url.href;
	} catch {
		// Report malformed and unsupported URLs in the same way.
	}
	throw new HTTPException(400, { message: "請填寫有效的 HTTPS 授權來源網址。" });
}

async function readJson(c: Context<Environment>) {
	const result = await c.req.json<Record<string, unknown>>().catch(() => null);
	if (!result || typeof result !== "object" || Array.isArray(result)) throw new HTTPException(400, { message: "請提供有效的資料。" });
	return result;
}

function revised() {
	return new HTTPException(409, { message: "這筆資料的狀態已更新，請重新整理後再試。" });
}

function authorFor(slug: string) {
	const author = pilots.find(item => item.slug === slug);
	if (!author) throw new HTTPException(404, { message: "找不到作者。" });
	return author;
}

async function familyFor(db: D1Database, rawId: string, accountId: string) {
	if (!familyID.test(rawId)) throw new HTTPException(400, { message: "字型識別碼只能使用英數字、連字號及底線，且須以英數字起首。" });
	const pilot = pilots.find(item => item.id.toLowerCase() === rawId.toLowerCase());
	if (pilot) {
		const claim = await db.prepare("SELECT id FROM author_claims WHERE author_slug = ? AND account_id = ? AND state = 'approved'").bind(pilot.slug, accountId).first();
		if (!claim) throw new HTTPException(403, { message: "請先完成此字型的作者認領，再送出新版。" });
		return { id: pilot.id, author: pilot.slug, weight: pilot.weight };
	}
	const [owner, family] = await db.batch<{ account_id: string; id: string }>([
		db.prepare("SELECT account_id, family_id AS id FROM font_submissions WHERE family_id = ? AND state = 'approved' LIMIT 1").bind(rawId),
		db.prepare("SELECT id FROM families WHERE id = ? COLLATE NOCASE LIMIT 1").bind(rawId)
	]);
	const prior = owner.results[0];
	if ((prior && prior.account_id !== accountId) || (family.results[0] && !prior)) {
		throw new HTTPException(403, { message: "這個字型識別碼已被使用。" });
	}
	return { id: prior?.id ?? rawId, author: null, weight: null };
}

async function createSubmission(c: Context<Environment>, account: Member) {
	const db = c.env.DB;
	const form = await c.req.formData().catch(() => null);
	if (!form) throw new HTTPException(400, { message: "無法讀取字型投稿資料。" });
	const edit = c.req.param("id");
	const prior = edit ? await db.prepare("SELECT * FROM font_submissions WHERE id = ? AND account_id = ?").bind(edit, account.id).first<FontSubmission>() : null;
	if (edit && !prior) throw new HTTPException(404, { message: "找不到字型投稿。" });
	if (prior && (!editableStates.includes(prior.state) || String(prior.revision) !== form.get("revision"))) throw revised();
	const family = await familyFor(db, text(form.get("family"), 80, "字型識別碼"), account.id);
	if (prior && family.id !== prior.family_id) throw new HTTPException(400, { message: "補件時須沿用原有的字型識別碼。" });
	const version = text(form.get("version"), 80, "版本");
	if (!versionID.test(version)) throw new HTTPException(400, { message: "版本只能使用英數字、句點、連字號及底線，且須以英數字起首。" });
	const duplicate = await db
		.prepare(
			`SELECT id FROM conversion_jobs WHERE family = ? AND version = ?
		UNION ALL SELECT id FROM font_submissions WHERE account_id = ? AND family_id = ? AND version = ? AND state != 'rejected' AND id != ? LIMIT 1`
		)
		.bind(family.id, version, account.id, family.id, version, edit ?? "")
		.first();
	if (duplicate) throw new HTTPException(409, { message: "這個版本號已經使用過了。" });
	const weight = Number(form.get("weight"));
	if (!Number.isInteger(weight) || weight < 1 || weight > 1000 || (family.weight !== null && family.weight !== weight)) {
		throw new HTTPException(400, { message: family.weight ? "本字型目前收錄的字重為 " + family.weight + "。" : "請填寫 1 到 1000 的整數字重。" });
	}
	const name = text(form.get("name"), 100, "字型名稱");
	const description = text(form.get("description"), 3000, "字型介紹");
	const licenseUrl = license(form.get("licenseUrl"));
	const method = form.get("method");
	if (method !== "manual" && method !== "github") throw new HTTPException(400, { message: "請選擇字檔來源。" });
	if (form.get("rightsConfirmed") !== "yes") throw new HTTPException(400, { message: "請確認字檔可依所附授權轉製及公開散布。" });

	let repository: string | null = null,
		releaseTag: string | null = null;
	let filename: string;
	let source: ArrayBuffer | undefined;
	if (form.get("reuseSource") === "yes" && prior?.method === method) {
		filename = prior.filename;
		repository = prior.repository;
		releaseTag = prior.release_tag;
	} else if (method === "github") {
		const release = await latestFontRelease(text(form.get("repository"), 140, "GitHub 儲存庫"), account.githubId);
		const asset = release.assets.find(item => String(item.id) === form.get("assetId"));
		if (release.tag !== form.get("releaseTag") || !asset) throw new HTTPException(409, { message: "發行版本已更新，請重新載入並選擇字檔。" });
		filename = asset.name;
		repository = release.repository;
		releaseTag = release.tag;
		source = await downloadFontAsset(release.repository, asset);
	} else {
		const file = form.get("file");
		if (!file || typeof file === "string" || !fontExtension.test(file.name) || file.name.length > 200 || !file.size || file.size > fontLimit) {
			throw new HTTPException(400, { message: "請選擇 32 MiB 以下的 TTF 或 OTF 字檔。" });
		}
		filename = file.name;
		source = await file.arrayBuffer();
	}
	if (source) {
		let format: string;
		try {
			format = validateSource(source);
		} catch {
			throw new HTTPException(400, { message: "字檔格式不完整，請確認原始的 TTF 或 OTF 檔案可以正常開啟。" });
		}
		if (!filename.toLowerCase().endsWith("." + format)) throw new HTTPException(400, { message: "字檔的副檔名與實際格式不同。" });
	}
	const id = prior ? prior.id : crypto.randomUUID();
	const sourceKey = source ? "submissions/" + id + "/" + crypto.randomUUID() : prior && prior.source_key;
	if (!sourceKey) throw new HTTPException(400, { message: "請選擇字檔。" });

	if (source) await c.env.FILES.put(sourceKey, source, { httpMetadata: { contentType: "application/octet-stream" } });
	const now = Date.now();
	const values = [name, version, weight, description, licenseUrl, method, repository, releaseTag, filename, sourceKey];
	const statement = prior
		? db
				.prepare(
					`UPDATE OR IGNORE font_submissions SET name = ?, version = ?, weight = ?, description = ?, license_url = ?, method = ?,
			repository = ?, release_tag = ?, filename = ?, source_key = ?, state = 'pending', review_note = '', reviewer_id = NULL, revision = revision + 1, updated_at = ?
			WHERE id = ? AND account_id = ? AND state IN ('pending', 'changes_requested') AND revision = ?`
				)
				.bind(...values, now, id, account.id, prior.revision)
		: db
				.prepare(
					`INSERT INTO font_submissions (name, version, weight, description, license_url, method, repository, release_tag, filename, source_key,
			id, account_id, family_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`
				)
				.bind(...values, id, account.id, family.id, now, now);

	let saved: boolean | undefined;
	try {
		saved = Boolean((await statement.run()).meta.changes);
	} catch (error) {
		// Check whether D1 committed before discarding the only copy of the source.
		saved = await db
			.prepare("SELECT source_key FROM font_submissions WHERE id = ?")
			.bind(id)
			.first<string>("source_key")
			.then(
				key => key === sourceKey,
				() => undefined
			);
		if (saved === undefined) throw error;
	}
	if (!saved) {
		if (source) await c.env.FILES.delete(sourceKey).catch(() => {});
		throw revised();
	}
	if (source && prior && prior.source_key !== sourceKey) c.executionCtx.waitUntil(c.env.FILES.delete(prior.source_key).catch(() => {}));
	return c.json({ id, state: "pending" }, prior ? 200 : 201);
}

async function createClaim(c: Context<Environment>, account: Member) {
	const db = c.env.DB;
	const author = authorFor(c.req.param("slug") ?? "");
	const body = await readJson(c);
	const note = text(body.note, 4000, "認領證明");
	const current = await db
		.prepare(
			"SELECT id, account_id, state, revision FROM author_claims WHERE author_slug = ? AND state != 'rejected' AND (account_id = ? OR state = 'approved') ORDER BY state = 'approved' DESC LIMIT 1"
		)
		.bind(author.slug, account.id)
		.first<Claim>();
	if (current?.state === "approved") throw new HTTPException(409, { message: "這位作者已經完成認領。" });
	if ((current?.revision ?? null) !== (body.revision ?? null)) throw revised();
	const id = current?.id ?? crypto.randomUUID();
	const now = Date.now();
	const available = "NOT EXISTS (SELECT 1 FROM author_claims WHERE author_slug = ? AND state = 'approved')";
	const result = current
		? await db
				.prepare(
					`UPDATE author_claims SET note = ?, state = 'pending', review_note = '', reviewer_id = NULL, revision = revision + 1, updated_at = ?
			WHERE id = ? AND account_id = ? AND revision = ? AND state IN ('pending', 'changes_requested') AND ${available}`
				)
				.bind(note, now, id, account.id, current.revision, author.slug)
				.run()
		: await db
				.prepare(
					`INSERT INTO author_claims (id, account_id, author_slug, author_name, note, created_at, updated_at)
			SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${available} ON CONFLICT DO NOTHING`
				)
				.bind(id, account.id, author.slug, author.author, note, now, now, author.slug)
				.run();
	if (!result.meta.changes) throw revised();
	return c.json({ id, state: "pending" }, current ? 200 : 201);
}

async function review(c: Context<Environment>, admin: Member) {
	const { DB: db, FILES: files } = c.env;
	const id = c.req.param("id");
	const { action, revision, ...body } = await readJson(c);
	if (action !== "approve" && action !== "revise" && action !== "reject") throw new HTTPException(400, { message: "審核決定有誤。" });
	if (!Number.isInteger(revision)) throw new HTTPException(400, { message: "請重新載入審核資料。" });
	const note = text(body.note, 3000, "審核說明", action !== "approve");
	const state = states[action];
	const now = Date.now();
	const submission = await db.prepare("SELECT * FROM font_submissions WHERE id = ?").bind(id).first<FontSubmission>();
	if (!submission) {
		const claim = await db.prepare("SELECT * FROM author_claims WHERE id = ?").bind(id).first<Claim>();
		if (!claim) throw new HTTPException(404, { message: "找不到投稿。" });
		if (claim.revision !== revision) throw revised();
		const result = await db
			.prepare(
				`UPDATE author_claims SET state = ?, review_note = ?, reviewer_id = ?, updated_at = ?
			WHERE id = ? AND state = 'pending' AND revision = ?
			AND (? != 'approved' OR NOT EXISTS (SELECT 1 FROM author_claims WHERE author_slug = ? AND state = 'approved'))
			AND (? != 'approved' OR EXISTS (SELECT 1 FROM accounts WHERE id = author_claims.account_id AND active = 1))`
			)
			.bind(state, note, admin.id, now, id, revision, state, claim.author_slug, state)
			.run();
		if (!result.meta.changes) throw revised();
		return c.json({ id, state });
	}
	if (submission.state !== "pending" || submission.revision !== revision) throw revised();
	if (action !== "approve") {
		const result = await db
			.prepare(
				`UPDATE font_submissions SET state = ?, review_note = ?, reviewer_id = ?, updated_at = ?
			WHERE id = ? AND state = 'pending' AND revision = ?`
			)
			.bind(state, note, admin.id, now, id, revision)
			.run();
		if (!result.meta.changes) throw revised();
		return c.json({ id, state });
	}
	const family = await familyFor(db, submission.family_id, submission.account_id);
	const file = await files.get(submission.source_key);
	if (!file) throw new HTTPException(409, { message: "找不到原始字檔，請退回補件。" });
	const statement = db
		.prepare(
			`UPDATE font_submissions SET state = 'approved', review_note = ?, reviewer_id = ?, updated_at = ?, job_id = id
		WHERE id = ? AND state = 'pending' AND revision = ?
		AND EXISTS (SELECT 1 FROM accounts WHERE id = font_submissions.account_id AND active = 1)
		AND NOT EXISTS (SELECT 1 FROM conversion_jobs WHERE family = font_submissions.family_id AND version = font_submissions.version)
		AND (CASE WHEN ? IS NOT NULL THEN
			EXISTS (SELECT 1 FROM author_claims WHERE author_slug = ? AND account_id = font_submissions.account_id AND state = 'approved')
		ELSE
			NOT EXISTS (SELECT 1 FROM font_submissions owner WHERE owner.family_id = font_submissions.family_id AND owner.account_id != font_submissions.account_id AND owner.state = 'approved')
			AND (
				NOT EXISTS (SELECT 1 FROM families WHERE id = font_submissions.family_id COLLATE NOCASE)
				OR EXISTS (SELECT 1 FROM font_submissions owner WHERE owner.family_id = font_submissions.family_id AND owner.account_id = font_submissions.account_id AND owner.state = 'approved')
			)
		END)`
		)
		.bind(note, admin.id, now, id, revision, family.author, family.author);
	const job = await queueFont(
		c.env,
		{
			family: family.id,
			version: submission.version,
			weight: submission.weight,
			source: await file.arrayBuffer(),
			planHash: PACK_PLAN_HASH,
			name: submission.name
		},
		{ statement, submissionId: submission.id }
	);
	return c.json({ id, state, jobId: job.id });
}

export function registerSubmission(app: Hono<Environment>) {
	const jsonLimit = bodyLimit({ maxSize: 20 * 1024 });
	const uploadLimit = bodyLimit({ maxSize: fontLimit + 64 * 1024 });
	app.get(
		"/api/me/submissions",
		memberOnly(async (c, account) => {
			const db = c.env.DB;
			const [fonts, claims] = await db.batch([
				db.prepare(`SELECT ${fontCatalogFields} FROM font_submissions s ${fontJoins} WHERE s.account_id = ? ORDER BY s.updated_at DESC`).bind(account.id),
				db.prepare(`SELECT ${claimCatalogFields} FROM author_claims s WHERE s.account_id = ? ORDER BY s.updated_at DESC`).bind(account.id)
			]);
			return c.json({ fonts: fonts.results, claims: claims.results, targets: pilots.filter(f => claims.results.some(s => (s as Claim).author_slug === f.slug && (s as Claim).state === "approved")) });
		})
	);
	app.get(
		"/api/me/font-release",
		memberOnly(async (c, account) => {
			const { repository, tag, assets } = await latestFontRelease(c.req.query("repository") ?? "", account.githubId);
			return c.json({ repository, tag, assets: assets.map(({ id, name, size }) => ({ id, name, size })) });
		})
	);
	app.post("/api/me/font-submissions", uploadLimit, memberOnly(createSubmission));
	app.put("/api/me/font-submissions/:id", uploadLimit, memberOnly(createSubmission));
	app.put("/api/me/author-claims/:slug", jsonLimit, memberOnly(createClaim));
	app.get("/api/author-claims/:slug", async c => {
		const author = authorFor(c.req.param("slug"));
		const claimed = await c.env.DB.prepare("SELECT id FROM author_claims WHERE author_slug = ? AND state = 'approved'").bind(author.slug).first();
		return c.json({ claimed: Boolean(claimed) });
	});
	app.get(
		"/api/admin/submissions",
		memberOnly(async c => {
			const sort = "ORDER BY s.state != 'pending', s.updated_at DESC LIMIT 300";
			const submitter = "JOIN accounts a ON a.id = s.account_id";
			const [fonts, claims] = await c.env.DB.batch([
				c.env.DB.prepare(`SELECT ${fontCatalogFields}, j.lastError AS job_error, a.name AS account_name, a.email AS account_email FROM font_submissions s ${fontJoins} ${submitter} ${sort}`),
				c.env.DB.prepare(`SELECT ${claimCatalogFields}, a.name AS account_name, a.email AS account_email FROM author_claims s ${submitter} ${sort}`)
			]);
			return c.json({ fonts: fonts.results, claims: claims.results });
		}, true)
	);
	app.post("/api/admin/submissions/:id/review", jsonLimit, memberOnly(review, true));
	app.get(
		"/api/admin/submissions/:id/source",
		memberOnly(async c => {
			const submission = await c.env.DB.prepare("SELECT filename, source_key FROM font_submissions WHERE id = ?").bind(c.req.param("id")).first<FontSubmission>();
			const file = submission && (await c.env.FILES.get(submission.source_key));
			if (!file || !submission) throw new HTTPException(404, { message: "找不到原始字檔。" });
			return c.body(file.body, 200, {
				"Content-Type": "application/octet-stream",
				"Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(submission.filename).replace(/['()*]/g, char => "%" + char.charCodeAt(0).toString(16).toUpperCase()),
				"X-Content-Type-Options": "nosniff"
			});
		}, true)
	);
}
