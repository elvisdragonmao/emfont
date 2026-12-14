import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getUser } from "../account";
import { scheduleDiscord } from "../admin/notifications";
import type { Bindings } from "../bindings";

const fontIds = new Set(["GenYoGothicTW", "ChenYuLuoYan"]);
const workKinds = new Set(["海報", "包裝與品牌", "出版與攝影", "平面設計", "唱片封面", "手寫菜單", "店內公告", "讀者投稿"]);
const imageTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const maxImageBytes = 5 * 1024 * 1024;
const uploadLimit = bodyLimit({ maxSize: maxImageBytes + 32 * 1024, onError: c => c.json({ message: "圖片須小於 5 MB。" }, 413) });

type Review = "pending" | "approved" | "revision_requested" | "hidden";
type WorkRow = {
	id: string;
	owner_id: string;
	title: string;
	note: string;
	font_id: string | null;
	kind: string;
	image_key: string;
	image_type: string;
	marker_x: number;
	marker_y: number;
	created_at: string;
	content_revision: number;
	review: Review;
	review_note: string | null;
	author: string;
};

const selectWorks = "SELECT w.*, a.name AS author FROM community_works w JOIN accounts a ON a.id = w.owner_id";

function present(row: WorkRow, owner = false) {
	return {
		id: row.id,
		title: row.title,
		note: row.note,
		kind: row.kind,
		font: row.font_id ?? "",
		author: row.author,
		createdAt: row.created_at,
		photo: { src: `/api/works/${row.id}/image?v=${row.content_revision}`, x: row.marker_x, y: row.marker_y },
		...(owner && { review: row.review, reviewNote: row.review_note ?? "" })
	};
}

export async function getPublicWork(db: D1Database, id: string) {
	const row = await db
		.prepare(selectWorks + " WHERE w.id = ? AND w.review != 'hidden'")
		.bind(id)
		.first<WorkRow>();
	return row ? present(row) : null;
}

async function workInput(req: Request) {
	if (!req.headers.get("content-type")?.startsWith("multipart/form-data;")) return null;
	const form = await req.formData().catch(() => null);
	if (!form) return null;

	const str = (key: string) => {
		const value = form.get(key);
		return typeof value === "string" ? value.trim() : "";
	};
	const title = str("title");
	const note = str("note");
	const kind = str("kind");
	const font = str("font");
	const x = Number(str("x") || NaN);
	const y = Number(str("y") || NaN);

	if (!title || title.length > 80 || !note || note.length > 2000 || !workKinds.has(kind) || (font && !fontIds.has(font))) return null;
	if (!Number.isFinite(x) || x < 0 || x > 100 || !Number.isFinite(y) || y < 0 || y > 100) return null;

	const image = form.get("image");
	if (image === null) return { title, note, kind, font, x, y, image: null };
	if (typeof image === "string" || !imageTypes.has(image.type) || !image.size || image.size > maxImageBytes) return null;

	const bytes = new Uint8Array(await image.slice(0, 16).arrayBuffer());
	const startsWith = (sig: number[]) => sig.every((v, i) => bytes[i] === v);
	const valid =
		(image.type === "image/png" && startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ||
		(image.type === "image/jpeg" && startsWith([0xff, 0xd8, 0xff])) ||
		(image.type === "image/webp" && startsWith([0x52, 0x49, 0x46, 0x46]) && String.fromCharCode(...bytes.slice(8, 15)) === "WEBPVP8");
	return valid ? { title, note, kind, font, x, y, image } : null;
}

function storeImage(bucket: R2Bucket, key: string, image: File) {
	return bucket.put(key, image, { httpMetadata: { contentType: image.type } });
}

async function imageDigest(image: File) {
	const hash = await crypto.subtle.digest("SHA-256", await image.arrayBuffer());
	return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

function imageKey(id: string, digest: string) {
	return "community/works/" + id + "/" + crypto.randomUUID() + "/" + digest;
}

async function deleteWorkImage(env: Pick<Bindings, "DB" | "FILES">, workId: string, key: string) {
	await env.FILES.delete(key);
	await env.DB.prepare("DELETE FROM community_image_cleanup WHERE work_id = ?").bind(workId).run();
}

export async function drainCommunityImages(env: Pick<Bindings, "DB" | "FILES">) {
	const { results } = await env.DB.prepare("SELECT work_id, image_key FROM community_image_cleanup ORDER BY queued_at, work_id LIMIT 25").all<{ work_id: string; image_key: string }>();
	for (const { work_id, image_key } of results) {
		try {
			await deleteWorkImage(env, work_id, image_key);
		} catch {
			console.error("Community image cleanup could not be completed");
		}
	}
}

const invalidWork = "請檢查作品欄位、字型標記及圖片格式。";
const missingWork = "找不到這件作品。";
const authRequired = "請先登入。";
const missingThread = "找不到留言的對象。";

async function targetExists(db: D1Database, kind: string, id: string) {
	if (kind === "font") return fontIds.has(id);
	return kind === "work" && !!(await db.prepare("SELECT id FROM community_works WHERE id = ? AND review != 'hidden'").bind(id).first());
}

const selectComments = "SELECT c.id, a.name, c.body, c.created_at AS createdAt FROM community_comments c JOIN accounts a ON a.id = c.owner_id";

export function registerCommunity(app: Hono<{ Bindings: Bindings }>) {
	app.get("/api/works", async c => {
		const font = c.req.query("font");
		if (font && !fontIds.has(font)) return c.json({ works: [] });
		const statement = c.env.DB.prepare(selectWorks + " WHERE w.review != 'hidden'" + (font ? " AND w.font_id = ?" : "") + " ORDER BY w.created_at DESC, w.id DESC");
		const { results } = await (font ? statement.bind(font) : statement).all<WorkRow>();
		return c.json({ works: results.map(row => present(row)) });
	});

	app.get("/api/works/mine", async c => {
		const user = await getUser(c);
		if (!user) return c.json({ message: authRequired }, 401);
		c.header("Cache-Control", "private, no-store");
		const { results } = await c.env.DB.prepare(selectWorks + " WHERE w.owner_id = ? ORDER BY w.created_at DESC, w.id DESC")
			.bind(user.id)
			.all<WorkRow>();
		return c.json({ works: results.map(row => present(row, true)) });
	});

	app.get("/api/works/:id", async c => {
		const work = await getPublicWork(c.env.DB, c.req.param("id"));
		return work ? c.json({ work }) : c.json({ message: missingWork }, 404);
	});

	app.get("/api/works/:id/image", async c => {
		const row = await c.env.DB.prepare("SELECT owner_id, image_key, image_type, review FROM community_works WHERE id = ?")
			.bind(c.req.param("id"))
			.first<Pick<WorkRow, "owner_id" | "image_key" | "image_type" | "review">>();
		if (!row) return c.notFound();
		if (row.review === "hidden") {
			const user = await getUser(c);
			if (!user || (user.id !== row.owner_id && user.role !== "admin")) return c.notFound();
		}
		const image = await c.env.FILES.get(row.image_key);
		if (!image) return c.notFound();
		return new Response(image.body, {
			headers: {
				"Content-Type": row.image_type,
				"Content-Length": String(image.size),
				"Cache-Control": "private, no-store",
				"X-Content-Type-Options": "nosniff"
			}
		});
	});

	app.post("/api/works", uploadLimit, async c => {
		const user = await getUser(c);
		if (!user) return c.json({ message: authRequired }, 401);
		const input = await workInput(c.req.raw);
		if (!input?.image) return c.json({ message: invalidWork }, 400);

		const { title, note, kind, font, x, y, image } = input;
		const id = crypto.randomUUID();
		const key = imageKey(id, await imageDigest(image));
		const now = new Date().toISOString();
		await storeImage(c.env.FILES, key, image);
		try {
			await c.env.DB.prepare(
				"INSERT INTO community_works (id, owner_id, title, note, kind, font_id, image_key, image_type, marker_x, marker_y, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
			)
				.bind(id, user.id, title, note, kind, font || null, key, image.type, x, y, now, now)
				.run();
		} catch (error) {
			await c.env.FILES.delete(key).catch(() => undefined);
			throw error;
		}
		scheduleDiscord(c, { id: crypto.randomUUID(), kind: "work", title, workId: id, fontId: font || undefined });
		return c.json({ id }, 201);
	});

	app.patch("/api/works/:id", uploadLimit, async c => {
		const user = await getUser(c);
		if (!user) return c.json({ message: authRequired }, 401);

		const id = c.req.param("id");
		const prior = await c.env.DB.prepare("SELECT * FROM community_works WHERE id = ? AND owner_id = ?").bind(id, user.id).first<WorkRow>();
		if (!prior) return c.json({ message: missingWork }, 404);
		const input = await workInput(c.req.raw);
		if (!input) return c.json({ message: invalidWork }, 400);

		const { title, note, kind, font, x, y, image } = input;
		const digest = image && (await imageDigest(image));
		const replacement = digest && !prior.image_key.endsWith("/" + digest) ? image : null;
		const changed = replacement || title !== prior.title || note !== prior.note || kind !== prior.kind || font !== (prior.font_id ?? "") || x !== prior.marker_x || y !== prior.marker_y;
		if (!changed) return c.json({ id });

		const key = replacement && digest ? imageKey(id, digest) : prior.image_key;
		if (replacement) await storeImage(c.env.FILES, key, replacement);
		let updated;
		try {
			updated = await c.env.DB.prepare(
				"UPDATE community_works SET title = ?, note = ?, kind = ?, font_id = ?, image_key = ?, image_type = ?, marker_x = ?, marker_y = ?, updated_at = ?, content_revision = content_revision + 1, review = CASE WHEN review = 'hidden' THEN review ELSE 'pending' END, review_note = CASE WHEN review = 'hidden' THEN review_note ELSE NULL END WHERE id = ? AND owner_id = ? AND content_revision = ?"
			)
				.bind(title, note, kind, font || null, key, replacement?.type ?? prior.image_type, x, y, new Date().toISOString(), id, user.id, prior.content_revision)
				.run();
		} catch (error) {
			if (replacement) await c.env.FILES.delete(key).catch(() => undefined);
			throw error;
		}
		if (!updated.meta.changes) {
			if (replacement) await c.env.FILES.delete(key).catch(() => undefined);
			return c.json({ message: "作品剛剛已更新。請重新開啟編輯頁。" }, 409);
		}
		if (replacement) {
			await c.env.FILES.delete(prior.image_key).catch(() => undefined);
			scheduleDiscord(c, { id: crypto.randomUUID(), kind: "work", title, workId: id, fontId: font || undefined });
		}
		return c.json({ id });
	});

	app.delete("/api/works/:id", async c => {
		const user = await getUser(c);
		if (!user) return c.json({ message: authRequired }, 401);

		const id = c.req.param("id");
		const key = await c.env.DB.prepare("DELETE FROM community_works WHERE id = ? AND owner_id = ? RETURNING image_key").bind(id, user.id).first<string>("image_key");
		if (!key) return c.json({ message: missingWork }, 404);

		try {
			await deleteWorkImage(c.env, id, key);
		} catch {
			console.error("Community image cleanup will be retried");
		}
		return c.json({ id });
	});

	app.get("/api/comments/:kind/:id", async c => {
		const { kind, id } = c.req.param();
		if (!(await targetExists(c.env.DB, kind, id))) return c.json({ message: missingThread }, 404);
		const { results } = await c.env.DB.prepare(selectComments + " WHERE c.target_kind = ? AND c.target_id = ? ORDER BY c.created_at DESC, c.id DESC")
			.bind(kind, id)
			.all();
		return c.json({ comments: results });
	});

	app.post("/api/comments/:kind/:id", bodyLimit({ maxSize: 4096, onError: c => c.json({ message: "留言內容過長。" }, 413) }), async c => {
		const user = await getUser(c);
		if (!user) return c.json({ message: authRequired }, 401);
		const { kind, id } = c.req.param();
		if (!(await targetExists(c.env.DB, kind, id))) return c.json({ message: missingThread }, 404);
		const parsed = await c.req.json<{ body?: unknown }>().catch(() => null);
		const body = typeof parsed?.body === "string" ? parsed.body.trim() : "";
		if (!body || body.length > 400) return c.json({ message: "請輸入 1 至 400 字的留言。" }, 400);
		const commentId = crypto.randomUUID();
		const createdAt = new Date().toISOString();
		const condition = kind === "work" ? " WHERE EXISTS (SELECT 1 FROM community_works WHERE id = ? AND review != 'hidden')" : "";
		const insert = c.env.DB.prepare("INSERT INTO community_comments (id, owner_id, target_kind, target_id, body, created_at) SELECT ?, ?, ?, ?, ?, ?" + condition);
		const values = [commentId, user.id, kind, id, body, createdAt];
		const result = await insert.bind(...values, ...(condition ? [id] : [])).run();
		if (!result.meta.changes) return c.json({ message: missingThread }, 404);
		return c.json({ comment: { id: commentId, name: user.name, body, createdAt } }, 201);
	});
}
