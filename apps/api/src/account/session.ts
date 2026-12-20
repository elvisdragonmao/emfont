import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Bindings } from "../bindings";

export type AccountContext = Context<{ Bindings: Bindings }>;
export type User = {
	id: string;
	email: string;
	name: string;
	role: "member" | "admin";
	avatar: string;
	githubId: string | null;
	githubLogin: string | null;
};
const sessionName = "__Host-emfont";
const cookie = { httpOnly: true, secure: true, sameSite: "Lax", path: "/" } as const;
const encode = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "");
export const nonce = () => encode(crypto.getRandomValues(new Uint8Array(32)));
const sha = async (value: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
export const digest = async (value: string) => encode(await sha(value));
export const clientIp = (c: AccountContext) => digest(c.req.header("cf-connecting-ip") || "local");
export const validEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export const shortCookie = (c: AccountContext, key: string, value: string) => setCookie(c, key, value, { ...cookie, maxAge: 600 });
export const clearCookie = (c: AccountContext, key: string) => deleteCookie(c, key, cookie);

export async function sessionDigest(c: AccountContext) {
	const value = getCookie(c, sessionName);
	return value ? digest(value) : null;
}

export async function getUser(c: AccountContext): Promise<User | null> {
	const session = await sessionDigest(c);
	if (!session) return null;
	return c.env.DB.prepare(
		`SELECT a.id, a.name, a.email, a.role, a.avatar, a.github_id AS githubId, a.github_login AS githubLogin
 FROM account_sessions s JOIN accounts a ON s.account_id=a.id WHERE s.digest=? AND s.expires_at>unixepoch() AND a.active=1`
	)
		.bind(session)
		.first<User>();
}

export async function endSession(c: AccountContext) {
	const session = getCookie(c, sessionName);
	if (session)
		await c.env.DB.prepare("DELETE FROM account_sessions WHERE digest=?")
			.bind(await digest(session))
			.run();
	clearCookie(c, sessionName);
}
// Store only coarse, user-facing hints. Two browsers on the same device are separate sessions.
function deviceName(agent: string) {
	const browsers: [RegExp, string][] = [
		[/Edg(?:e|A|iOS)?\//, "Edge"],
		[/Firefox\/|FxiOS\//, "Firefox"],
		[/OPR\//, "Opera"],
		[/Chrome\/|CriOS\//, "Chrome"],
		[/Safari\//, "Safari"]
	];
	const platforms: [RegExp, string][] = [
		[/iPhone|iPod/, "iPhone"],
		[/iPad/, "iPad"],
		[/Android/, "Android"],
		[/Windows/, "Windows"],
		[/Macintosh/, "macOS"],
		[/CrOS/, "ChromeOS"],
		[/Linux/, "Linux"]
	];
	const label = (rules: [RegExp, string][]) => rules.find(([pattern]) => pattern.test(agent))?.[1];
	return [label(browsers), label(platforms)].filter(Boolean).join(" · ") || "未識別的裝置";
}
export async function listSessions(c: AccountContext) {
	const user = await getUser(c);
	if (!user) return c.json({ message: "請先登入。" }, 401);
	const { results } = await c.env.DB.prepare(
		`SELECT device_id AS id, device, issued_at AS issuedAt, expires_at AS expiresAt, digest=? AS isCurrent
 FROM account_sessions WHERE account_id=? AND expires_at>unixepoch() ORDER BY isCurrent DESC,issued_at DESC`
	)
		.bind(await digest(getCookie(c, sessionName)!), user.id)
		.all<{ id: string; device: string; issuedAt: number; expiresAt: number; isCurrent: number }>();
	return c.json({ sessions: results.map(row => ({ ...row, isCurrent: !!row.isCurrent })) });
}
export async function revokeSession(c: AccountContext) {
	const user = await getUser(c);
	if (!user) return c.json({ message: "請先登入。" }, 401);
	const session = await c.env.DB.prepare("DELETE FROM account_sessions WHERE account_id=? AND device_id=? RETURNING digest").bind(user.id, c.req.param("id")).first<{ digest: string }>();
	const current = session?.digest === (await digest(getCookie(c, sessionName)!));
	if (current) clearCookie(c, sessionName);
	return c.json({ current });
}
export async function startSession(c: AccountContext, id: string) {
	const token = nonce(),
		ttl = 30 * 86400;
	const previous = getCookie(c, sessionName);
	const db = c.env.DB;
	const [, created] = await db.batch([
		db.prepare("DELETE FROM account_sessions WHERE expires_at<=unixepoch() OR digest=?").bind(previous ? await digest(previous) : ""),
		db
			.prepare(
				`INSERT INTO account_sessions(digest,account_id,expires_at,device_id,device,issued_at)
 SELECT ?,id,unixepoch()+?,lower(hex(randomblob(16))),?,unixepoch() FROM accounts WHERE id=? AND active=1`
			)
			.bind(await digest(token), ttl, deviceName(c.req.header("user-agent") || ""), id)
	]);
	if (!created.meta.changes) return false;
	setCookie(c, sessionName, token, { ...cookie, maxAge: ttl });
	return true;
}
export function providers(c: AccountContext) {
	return {
		email: Boolean(c.env.MAILTRAP_API_TOKEN && c.env.MAILTRAP_FROM_EMAIL),
		github: Boolean(c.env.GITHUB_APP_CLIENT_ID && c.env.GITHUB_APP_CLIENT_SECRET && c.env.GITHUB_APP_ID && c.env.GITHUB_APP_PRIVATE_KEY)
	};
}

export async function snapshot(c: AccountContext) {
	const user = await getUser(c),
		available = providers(c);
	if (!user) return c.json({ user: null, providers: available });
	const db = c.env.DB;
	const [list, items] = await Promise.all([
		db.prepare("SELECT list_name AS list,share_id AS shareId FROM accounts WHERE id=?").bind(user.id).first(),
		db.prepare("SELECT kind,item FROM account_favorites WHERE account_id=? ORDER BY rowid").bind(user.id).all<{ kind: string; item: string }>()
	]);
	const values = (kind: string) => items.results.filter(i => i.kind === kind).map(i => i.item);
	if (!user.avatar) {
		const hash = Array.from(await sha(user.email), n => n.toString(16).padStart(2, "0")).join("");
		user.avatar = "https://gravatar.com/avatar/" + hash + "?s=224&d=mp";
	}
	return c.json({ user, providers: available, ...list, favorites: values("font"), bookmarks: values("work") });
}
