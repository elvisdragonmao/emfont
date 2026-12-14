import { getCookie } from "hono/cookie";
import { type AccountContext, clearCookie, digest, nonce, providers, shortCookie, startSession, validEmail } from "./session";

const key = "__Host-emfont-code";
function randomCode() {
	const bytes = new Uint32Array(1);
	do {
		crypto.getRandomValues(bytes);
	} while (bytes[0] >= 4294000000);
	return String(bytes[0] % 1000000).padStart(6, "0");
}
export async function sendCode(c: AccountContext) {
	if (!providers(c).email) return c.json({ message: "Email 登入暫時無法使用。" }, 503);
	const input = await c.req.json().catch(() => null);
	const email = String(input?.email ?? "")
		.trim()
		.toLowerCase();
	if (!validEmail(email)) return c.json({ message: "請填寫有效的 Email。" }, 400);
	const db = c.env.DB;
	const ip = await digest(c.req.header("cf-connecting-ip") || "local");
	const code = randomCode(),
		browser = nonce();
	const hash = await digest(browser + ":" + email + ":" + code);
	const limited = () => c.json({ message: "寄送次數過多，請稍後再試。" }, 429);
	// Bound hourly sends across addresses and independently per address.
	const quotas = [
		["ip:" + ip, 20],
		["email:" + (await digest(email)), 6]
	] as const;
	const rates = await db.batch([
		db.prepare("DELETE FROM account_rate WHERE expires_at<=unixepoch()"),
		db.prepare("DELETE FROM account_codes WHERE issued_at<=unixepoch()-600"),
		...quotas.map(([bucket, limit]) =>
			db
				.prepare(
					`INSERT INTO account_rate(bucket,requests,expires_at) VALUES (?,1,unixepoch()+3600)
 ON CONFLICT(bucket) DO UPDATE SET requests=requests+1 WHERE requests<?`
				)
				.bind(bucket, limit)
		)
	]);
	if (rates.slice(2).some(r => !r.meta.changes)) return limited();
	const result = await db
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
				subject: "emfont 登入驗證碼",
				text: `您的驗證碼為 ${code}，請在原瀏覽器於 10 分鐘內完成登入。若您沒有提出登入申請，請忽略此信。`
			}),
			signal: AbortSignal.timeout(10000)
		});
		if (!response.ok || !(await response.json<{ success?: boolean }>()).success) throw Error();
	} catch {
		await db.prepare("DELETE FROM account_codes WHERE email=? AND digest=?").bind(email, hash).run();
		return c.json({ message: "驗證信寄送失敗，請稍後再試。" }, 502);
	}
	shortCookie(c, key, browser);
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
