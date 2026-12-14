import { getCookie } from "hono/cookie";
import { HTTPException } from "hono/http-exception";
import { appRequest, githubGet, installedRepositories, verifyInstallation, type Installation } from "../github/client";
import { clearCookie, digest, getUser, nonce, providers, shortCookie, type AccountContext } from "./session";

const key = "__Host-emfont-github";
const callback = (c: AccountContext) => new URL("/api/account/github/callback", c.env.SITE_URL).href;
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
	const params = new URLSearchParams({ client_id: c.env.GITHUB_APP_CLIENT_ID!, redirect_uri: callback(c), state, code_challenge: await digest(verifier), code_challenge_method: "S256" });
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
			body: JSON.stringify({ client_id: c.env.GITHUB_APP_CLIENT_ID, client_secret: c.env.GITHUB_APP_CLIENT_SECRET, code, redirect_uri: callback(c), code_verifier: verifier }),
			redirect: "manual",
			signal: AbortSignal.timeout(10000)
		});
		const token = (await response.json<{ access_token?: string }>()).access_token;
		if (!response.ok || !token) return redirect("failed");
		const profile = await githubGet<{ login: string; id: number }>("/user", token);
		if (!profile.login || !Number.isSafeInteger(profile.id)) return redirect("failed");
		const id = String(profile.id),
			login = profile.login;
		const result = await db.prepare("UPDATE OR IGNORE accounts SET github_id=?,github_login=? WHERE id=? AND active=1 AND github_id IS NULL").bind(id, login, user.id).run();
		return redirect(result.meta.changes ? "linked" : "conflict");
	} catch {
		return redirect("failed");
	}
}

async function saveInstallation(c: AccountContext, githubId: string, install: Installation) {
	verifyInstallation(c.env, install, githubId);
	const { id, account } = install;
	await c.env.DB.batch([
		c.env.DB.prepare(
			`INSERT INTO github_installations(installation_id,github_id,login,active) VALUES(?,?,?,1)
		ON CONFLICT(github_id) DO UPDATE SET installation_id=excluded.installation_id,login=excluded.login,active=1
WHERE installation_id<>excluded.installation_id OR login<>excluded.login OR active<>1`
		).bind(id, githubId, account.login),
		c.env.DB.prepare("UPDATE accounts SET github_login=? WHERE github_id=? AND github_login<>?").bind(account.login, githubId, account.login)
	]);
}

export async function finishSetup(c: AccountContext) {
	const user = await getUser(c);
	if (!user) return c.redirect("/login");
	if (!user.githubId) return c.redirect("/settings#github");
	const failed = "/dashboard/fonts/new?github=failed";
	const id = Number(c.req.query("installation_id"));
	if (!providers(c).github || !Number.isSafeInteger(id) || id <= 0) return c.redirect(failed);
	try {
		const install = await appRequest<Installation>(c.env, "/app/installations/" + id);
		if (install.id !== id) return c.redirect(failed);
		await saveInstallation(c, user.githubId, install);
		return c.redirect("/dashboard/fonts/new?github=installed");
	} catch {
		return c.redirect(failed);
	}
}

export async function repositories(c: AccountContext) {
	const user = await getUser(c);
	if (!user?.githubId || !user.githubLogin) return c.json({ message: "請先綁定 GitHub。" }, 403);
	if (!providers(c).github) return c.json({ message: "GitHub 連結暫時無法使用。" }, 503);
	const { githubId, githubLogin } = user;
	const stored = await c.env.DB.prepare("SELECT installation_id FROM github_installations WHERE github_id=? AND active=1").bind(githubId).first<{ installation_id: number }>();
	let install: Installation | undefined;
	try {
		install = await appRequest<Installation>(c.env, stored ? "/app/installations/" + stored.installation_id : "/users/" + encodeURIComponent(githubLogin) + "/installation");
	} catch (error) {
		if (!(error instanceof HTTPException) || error.status !== 404) throw error;
	}
	if (!install || install.suspended_at) {
		const app = await appRequest<{ slug: string }>(c.env, "/app");
		if (stored) await c.env.DB.prepare("UPDATE github_installations SET active=0 WHERE github_id=? AND installation_id=?").bind(githubId, stored.installation_id).run();
		return c.json({ installed: false, repositories: [], installUrl: "https://github.com/apps/" + encodeURIComponent(app.slug) + "/installations/new" });
	}
	await saveInstallation(c, githubId, install);
	return c.json({ installed: true, installUrl: "https://github.com/settings/installations/" + install.id, repositories: await installedRepositories(c.env, install) });
}
