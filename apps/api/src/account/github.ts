import { getCookie } from "hono/cookie";
import { type AccountContext, clearCookie, digest, getUser, nonce, providers, shortCookie } from "./session";

const key = "__Host-emfont-github";
const callback = (c: AccountContext) => new URL("/api/account/github/callback", c.req.url).href;
const headers = { Accept: "application/vnd.github+json", "User-Agent": "emfont" };
async function github<T>(path: string, token?: string): Promise<T> {
	const response = await fetch("https://api.github.com" + path, { headers: token ? { ...headers, Authorization: "Bearer " + token } : headers, signal: AbortSignal.timeout(10000) });
	if (!response.ok) throw Error("GitHub unavailable");
	return response.json();
}

export async function beginGithub(c: AccountContext) {
	if (!providers(c).github) return c.json({ message: "GitHub 連結暫時無法使用。" }, 503);
	const user = await getUser(c);
	if (!user) return c.json({ message: "登入狀態已改變，請重新整理。" }, 409);
	const state = nonce(),
		verifier = nonce(),
		db = c.env.DB;
	await db.batch([
		db.prepare("DELETE FROM account_oauth WHERE expires_at<=unixepoch()"),
		db.prepare("INSERT INTO account_oauth(state_digest,browser_digest,account_id,expires_at) VALUES(?,?,?,unixepoch()+600)").bind(await digest(state), await digest(verifier), user.id)
	]);
	shortCookie(c, key, verifier);
	const params = new URLSearchParams({ client_id: c.env.GITHUB_CLIENT_ID!, redirect_uri: callback(c), scope: "", state, code_challenge: await digest(verifier), code_challenge_method: "S256" });
	return c.json({ url: "https://github.com/login/oauth/authorize?" + params });
}

export async function finishGithub(c: AccountContext) {
	const user = await getUser(c);
	if (!user) return c.redirect("/login");
	const redirect = (result: string) => c.redirect("/settings?github=" + result + "#github");
	const verifier = getCookie(c, key),
		state = c.req.query("state"),
		code = c.req.query("code");
	if (!providers(c).github || !verifier || !state) return redirect("failed");
	const db = c.env.DB;
	const flow = await db
		.prepare("DELETE FROM account_oauth WHERE state_digest=? AND browser_digest=? AND expires_at>unixepoch() RETURNING account_id")
		.bind(await digest(state), await digest(verifier))
		.first<{ account_id: string | null }>();
	if (!flow || flow.account_id !== user.id) return redirect("failed");
	clearCookie(c, key);
	if (!code) return redirect("cancelled");
	try {
		const response = await fetch("https://github.com/login/oauth/access_token", {
			method: "POST",
			headers: { Accept: "application/json", "Content-Type": "application/json" },
			body: JSON.stringify({ client_id: c.env.GITHUB_CLIENT_ID, client_secret: c.env.GITHUB_CLIENT_SECRET, code, redirect_uri: callback(c), code_verifier: verifier }),
			signal: AbortSignal.timeout(10000)
		});
		const token = (await response.json<{ access_token?: string }>()).access_token;
		if (!response.ok || !token) return redirect("failed");
		const profile = await github<{ login: string; id: number }>("/user", token);
		if (!profile.login || !Number.isSafeInteger(profile.id)) return redirect("failed");
		const id = String(profile.id),
			login = profile.login;
		const result = await db.prepare("UPDATE OR IGNORE accounts SET github_id=?,github_login=? WHERE id=? AND active=1 AND github_id IS NULL").bind(id, login, user.id).run();
		return redirect(result.meta.changes ? "linked" : "conflict");
	} catch {
		return redirect("failed");
	}
}

export async function repositories(c: AccountContext) {
	const user = await getUser(c);
	if (!user?.githubId || !user.githubLogin) return c.json({ message: "請先綁定 GitHub。" }, 403);
	const { githubId, githubLogin } = user;
	type Repository = { owner: { id: number }; name: string; full_name: string; html_url: string; private: boolean };
	try {
		const records = await github<Repository[]>("/users/" + encodeURIComponent(githubLogin) + "/repos?type=owner&per_page=100&sort=updated");
		return c.json({ repositories: records.filter(r => !r.private && String(r.owner.id) === githubId).map(r => ({ name: r.name, fullName: r.full_name, url: r.html_url, tag: "" })) });
	} catch {
		return c.json({ message: "無法讀取 GitHub 儲存庫，請稍後再試。" }, 502);
	}
}
