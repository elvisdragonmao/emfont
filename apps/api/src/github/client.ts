import { HTTPException } from "hono/http-exception";
import type { Bindings } from "../bindings";

const encoder = new TextEncoder();
const base64url = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "");
const encode = (value: unknown) => base64url(encoder.encode(JSON.stringify(value)));

async function appJWT(env: Bindings) {
	const pem = env.GITHUB_APP_PRIVATE_KEY;
	if (!pem || !env.GITHUB_APP_CLIENT_ID || !env.GITHUB_APP_ID) throw new HTTPException(503, { message: "GitHub App 尚未啟用。" });
	const der = Uint8Array.from(atob(pem.replace(/-----[A-Z ]+-----|\s/g, "")), char => char.charCodeAt(0));
	const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
	const now = Math.floor(Date.now() / 1000);
	const input = encode({ alg: "RS256", typ: "JWT" }) + "." + encode({ iat: now - 60, exp: now + 540, iss: env.GITHUB_APP_CLIENT_ID });
	const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(input));
	return input + "." + base64url(new Uint8Array(sig));
}

async function request<T>(path: string, token: string, payload?: unknown): Promise<T> {
	if (!path.startsWith("/")) throw new Error("Invalid GitHub path");
	let response;
	try {
		response = await fetch("https://api.github.com" + path, {
			method: payload ? "POST" : "GET",
			headers: { Accept: "application/vnd.github+json", "User-Agent": "emfont", "X-GitHub-Api-Version": "2026-03-10", Authorization: "Bearer " + token, "Content-Type": "application/json" },
			body: payload ? JSON.stringify(payload) : undefined,
			redirect: "manual",
			signal: AbortSignal.timeout(10000)
		});
	} catch {
		throw new HTTPException(502, { message: "目前無法連線到 GitHub。" });
	}
	if (response.status === 404) throw new HTTPException(404, { message: "找不到 GitHub App 安裝紀錄、儲存庫或發行版本。" });
	if (response.status === 429 || (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0")) throw new HTTPException(503, { message: "GitHub 暫時限制查詢，請稍後再試。" });
	if (response.status === 403) throw new HTTPException(403, { message: "GitHub 未授予此操作的權限。" });
	if (!response.ok) throw new HTTPException(502, { message: "GitHub 目前無法提供資料。" });
	return response.json<T>();
}

export const githubGet = <T>(path: string, token: string) => request<T>(path, token);
export async function appRequest<T>(env: Bindings, path: string) {
	return githubGet<T>(path, await appJWT(env));
}

export async function installationToken(env: Bindings, installationId: number, repositoryName?: string) {
	if (!Number.isSafeInteger(installationId) || installationId <= 0) throw denied();
	const scope = repositoryName ? { repositories: [repositoryName], permissions: { contents: "read", metadata: "read" } } : { permissions: { metadata: "read" } };
	const { token } = await request<{ token: string }>("/app/installations/" + installationId + "/access_tokens", await appJWT(env), scope);
	if (!token) throw new HTTPException(502, { message: "GitHub 無法提供安裝授權。" });
	return token;
}

export type Installation = { id: number; app_id: number; account: { id: number; login: string; type: string }; suspended_at: string | null };
type Repository = { id: number; private: boolean; archived: boolean; disabled: boolean; full_name: string; name: string; owner: { id: number }; html_url: string };
const denied = () => new HTTPException(403, { message: "請使用已授權給 emfont 且由本人擁有的公開儲存庫。" });
export function verifyInstallation(env: Bindings, installation: Installation, githubId: string) {
	if (
		!Number.isSafeInteger(installation.id) ||
		installation.id <= 0 ||
		String(installation.app_id) !== env.GITHUB_APP_ID ||
		installation.suspended_at !== null ||
		installation.account?.type !== "User" ||
		String(installation.account.id) !== githubId
	)
		throw denied();
}

export async function resolveRepository(env: Bindings, githubId: string, repository: string) {
	if (!/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(repository) || [".", ".."].includes(repository.split("/")[1])) {
		throw new HTTPException(400, { message: "請選擇有效的 GitHub 儲存庫。" });
	}
	const linked = await env.DB.prepare("SELECT installation_id FROM github_installations WHERE github_id=? AND active=1").bind(githubId).first<{ installation_id: number }>();
	if (!linked) throw denied();
	// Public metadata alone does not prove the installation has access to this repository.
	const install = await appRequest<Installation>(env, "/repos/" + repository + "/installation");
	verifyInstallation(env, install, githubId);
	if (install.id !== linked.installation_id) throw denied();
	const token = await installationToken(env, install.id, repository.split("/")[1]);
	const repo = await githubGet<Repository>("/repos/" + repository, token);
	if (
		!Number.isSafeInteger(repo.id) ||
		repo.id <= 0 ||
		repo.private !== false ||
		repo.archived ||
		repo.disabled ||
		String(repo.owner.id) !== githubId ||
		repo.full_name.toLowerCase() !== repository.toLowerCase()
	)
		throw denied();
	return { id: repo.id, full_name: repo.full_name, installationId: install.id, token };
}

export async function installedRepositories(env: Bindings, installation: Installation) {
	const token = await installationToken(env, installation.id),
		repositories = [];
	for (let page = 1; page <= 40; page++) {
		const result = await githubGet<{ total_count: number; repositories: Repository[] }>("/installation/repositories?per_page=100&page=" + page, token);
		for (const repo of result.repositories) {
			if (repo.private === false && !repo.archived && !repo.disabled && repo.owner.id === installation.account.id)
				repositories.push({ name: repo.name, fullName: repo.full_name, url: repo.html_url, tag: "" });
		}
		if (result.repositories.length < 100 || result.total_count <= 100 * page) return repositories;
	}
	throw new HTTPException(400, { message: "授權的儲存庫過多，請只選取需要同步的專案。" });
}
