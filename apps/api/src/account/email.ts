import { getCookie } from "hono/cookie";
import { type AccountContext, clearCookie, clientIp, digest, getUser, nonce, providers, sessionDigest, shortCookie, snapshot, startSession, validEmail } from "./session";
import { verificationEmail } from "./template";

const changeKey = "__Host-emfont-email-change";
const key = "__Host-emfont-code";
function randomCode() {
	const bytes = new Uint32Array(1);
	do {
		crypto.getRandomValues(bytes);
	} while (bytes[0] >= 4294000000);
	return String(bytes[0] % 1000000).padStart(6, "0");
}
export const sendCode = (c: AccountContext) => send(c, false);
export const sendEmailChange = (c: AccountContext) => send(c, true);

async function send(c: AccountContext, change: boolean) {
	const user = change ? await getUser(c) : null;
	if (change && !user) return c.json({ message: "請先登入。" }, 401);
	if (!providers(c).email) return c.json({ message: "Email 登入暫時無法使用。" }, 503);
	const input = await c.req.json().catch(() => null);
	const email = String(input?.email ?? "")
		.trim()
		.toLowerCase();
	if (!validEmail(email)) return c.json({ message: "請填寫有效的 Email。" }, 400);
	const db = c.env.DB;
	if (user) {
		if (user.email === email) return c.json({ message: "請輸入不同的信箱。" }, 400);
		if (await db.prepare("SELECT id FROM accounts WHERE email=?").bind(email).first()) return c.json({ message: "這個信箱已用於其他帳號。" }, 409);
	}
	const ip = await clientIp(c);
	const code = randomCode(),
		browser = nonce();
	const hash = await digest(browser + ":" + email + ":" + code);
	const limited = () => c.json({ message: "寄送次數過多，請稍後再試。" }, 429);
	// Bound hourly sends across addresses and independently per address.
	// 一個二維陣列，限制每個 IP 每小時最多寄送 20 封信，每個 Email 每小時最多寄送 6 封信，若使用者已登入，則限制每個使用者每小時最多寄送 6 封信。
	const quotas = [["ip:" + ip, 20], ["email:" + (await digest(email)), 6], ...(user ? [["change:" + user.id, 6] as const] : [])] as const;
	const rates = await db.batch([
		db.prepare("DELETE FROM account_rate WHERE expires_at<=unixepoch()"),
		db.prepare("DELETE FROM account_codes WHERE issued_at<=unixepoch()-600"),
		db.prepare("DELETE FROM account_email_changes WHERE issued_at<=unixepoch()-600"),
		//上面三行清理三張資料表中的過期紀錄
		...quotas.map(([bucket, limit]) =>
			//quotas 這個二維陣列展開進來變成兩條 SQL 語句
			db
				.prepare(
					`INSERT INTO account_rate(bucket,requests,expires_at) VALUES (?,1,unixepoch()+3600)
 ON CONFLICT(bucket) DO UPDATE SET requests=requests+1 WHERE requests<?`
				)
				.bind(bucket, limit)
		)
	]);
	if (rates.slice(3).some(r => !r.meta.changes)) return limited();
	const result = user
		? await db
				.prepare(
					`INSERT INTO account_email_changes(account_id,session_digest,email,digest)
 SELECT account_id,digest,?,? FROM account_sessions WHERE digest=? AND account_id=? AND expires_at>unixepoch()
 ON CONFLICT(account_id) DO UPDATE SET session_digest=excluded.session_digest,email=excluded.email,digest=excluded.digest,
 issued_at=unixepoch(),attempts=0 WHERE issued_at<=unixepoch()-60`
				)
				.bind(email, hash, await sessionDigest(c), user.id)
				.run()
		: await db
				.prepare(
					`INSERT INTO account_codes(email,digest) VALUES(?,?)
 ON CONFLICT(email) DO UPDATE SET digest=excluded.digest,issued_at=unixepoch(),attempts=0,consumed=0 WHERE issued_at<=unixepoch()-60`
				)
				.bind(email, hash)
				.run();
	if (!result.meta.changes) return c.json({ message: "請在上次寄送一分鐘後再試。" }, 429);
	try {
		const response = await fetch("https://send.api.mailtrap.io/api/send", {
			method: "POST",
			headers: { Authorization: "Bearer " + c.env.MAILTRAP_API_TOKEN, "Content-Type": "application/json" },
			body: JSON.stringify({
				from: { email: c.env.MAILTRAP_FROM_EMAIL, name: "emfont" },
				to: [{ email }],
				...verificationEmail(code, change)
			}),
			signal: AbortSignal.timeout(10000)
		});
		if (!response.ok || !(await response.json<{ success?: boolean }>()).success) throw Error();
	} catch {
		if (user) await db.prepare("DELETE FROM account_email_changes WHERE account_id=? AND digest=?").bind(user.id, hash).run();
		else await db.prepare("DELETE FROM account_codes WHERE email=? AND digest=?").bind(email, hash).run();
		return c.json({ message: "驗證信寄送失敗，請稍後再試。" }, 502);
	}
	shortCookie(c, change ? changeKey : key, browser);
	return c.json({ sent: true });
}

export async function verifyCode(c: AccountContext) {
	const input = await c.req.json().catch(() => null);
	const email = String(input?.email ?? "")
			.trim()
			.toLowerCase(),
		code = String(input?.code ?? ""),
		browser = getCookie(c, key);
	const invalid = () => c.json({ message: "驗證碼錯誤或已失效，請在原瀏覽器重試或重新寄送。" }, 400);
	if (!providers(c).email || !browser || !validEmail(email) || !/^\d{6}$/.test(code)) return invalid();
	const db = c.env.DB;
	// Consume in the same statement as comparison, including concurrent submissions.
	const match = await db
		.prepare(
			`UPDATE account_codes SET attempts=attempts+1, consumed=(digest=?)
 WHERE email=? AND attempts<5 AND consumed=0 AND issued_at>unixepoch()-600 RETURNING consumed`
		)
		.bind(await digest(browser + ":" + email + ":" + code), email)
		.first<{ consumed: number }>();
	if (!match?.consumed) return invalid();
	clearCookie(c, key);
	const account = await db
		.prepare(`INSERT INTO accounts(id,email,name) VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id`)
		.bind(crypto.randomUUID(), email, email.split("@")[0].slice(0, 24))
		.first<{ id: string }>();
	if (!account || !(await startSession(c, account.id))) return c.json({ message: "帳號已停用，請聯絡管理員。" }, 403);
	return c.json({ authenticated: true });
}

export async function verifyEmailChange(c: AccountContext) {
	const user = await getUser(c);
	if (!user) return c.json({ message: "請先登入。" }, 401);
	const input = await c.req.json().catch(() => null);
	const email = String(input?.email ?? "")
			.trim()
			.toLowerCase(),
		code = String(input?.code ?? ""),
		browser = getCookie(c, changeKey);
	const invalid = () => c.json({ message: "驗證碼錯誤或已失效，請在原瀏覽器重試或重新寄送。" }, 400);
	if (!providers(c).email || !browser || !validEmail(email) || email === user.email || !/^\d{6}$/.test(code)) return invalid();

	const db = c.env.DB;
	const challenge = [user.id, await sessionDigest(c), email, await digest(browser + ":" + email + ":" + code)] as const;
	const valid = "account_id=? AND session_digest=? AND email=? AND attempts<5 AND issued_at>unixepoch()-600";
	const [, updated, taken] = await db.batch([
		db.prepare(`UPDATE account_email_changes SET attempts=attempts+1 WHERE ${valid} AND digest<>?`).bind(...challenge),
		db
			.prepare(
				`UPDATE OR IGNORE accounts SET email=? WHERE id=? AND email=? AND active=1
		AND EXISTS (SELECT 1 FROM account_email_changes WHERE ${valid} AND digest=?
		AND EXISTS (SELECT 1 FROM account_sessions s WHERE s.digest=session_digest AND s.account_id=accounts.id AND s.expires_at>unixepoch()))`
			)
			.bind(email, user.id, user.email, ...challenge),
		db.prepare("SELECT id FROM accounts WHERE email=? AND id<>?").bind(email, user.id)
	]);
	if (taken.results.length) return c.json({ message: "這個信箱已用於其他帳號。" }, 409);
	if (!updated.meta.changes) return invalid();
	clearCookie(c, changeKey);
	return snapshot(c);
}
