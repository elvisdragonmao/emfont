import { HTTPException } from "hono/http-exception";

export const fontLimit = 32 * 1024 * 1024;
export const fontExtension = /\.(ttf|otf)$/i;
const repositoryName = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/;
const apiHeaders = { "User-Agent": "emfont", Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
type Asset = { id: number; name: string; size: number; browser_download_url: string; state: string };

async function github<T>(path: string): Promise<T> {
	let response: Response;
	try {
		response = await fetch("https://api.github.com" + path, { headers: apiHeaders, redirect: "manual", signal: AbortSignal.timeout(10000) });
	} catch {
		throw new HTTPException(502, { message: "目前無法連線到 GitHub。" });
	}
	if (response.status === 404) throw new HTTPException(404, { message: "找不到這個公開儲存庫或正式發行版本。" });
	if (response.status === 429 || response.status === 403) throw new HTTPException(503, { message: "GitHub 暫時限制查詢，請稍後再試。" });
	if (!response.ok) throw new HTTPException(502, { message: "GitHub 無法提供發行資料。" });
	return response.json<T>();
}

export async function latestFontRelease(repository: string, githubId: string | null) {
	if (!githubId) throw new HTTPException(403, { message: "請先在帳號設定連結 GitHub。" });
	if (!repositoryName.test(repository) || [".", ".."].includes(repository.split("/")[1])) {
		throw new HTTPException(400, { message: "請選擇有效的 GitHub 儲存庫。" });
	}
	const repo = await github<{ private: boolean; full_name: string; owner: { id: number } }>("/repos/" + repository);
	if (repo.private || String(repo.owner.id) !== githubId || !repositoryName.test(repo.full_name)) {
		throw new HTTPException(403, { message: "請使用已連結 GitHub 帳號所擁有的公開儲存庫。" });
	}
	const release = await github<{ draft: boolean; prerelease: boolean; tag_name: string; assets: Asset[] }>("/repos/" + repo.full_name + "/releases/latest");
	if (release.draft || release.prerelease) throw new HTTPException(404, { message: "找不到正式發行版本。" });
	return {
		repository: repo.full_name,
		tag: release.tag_name,
		assets: release.assets.filter(asset => asset.state === "uploaded" && fontExtension.test(asset.name) && asset.name.length <= 200 && asset.size > 0 && asset.size <= fontLimit)
	};
}

export async function downloadFontAsset(repository: string, asset: Asset): Promise<ArrayBuffer> {
	let url = new URL(asset.browser_download_url);
	if (url.origin !== "https://github.com" || !url.pathname.toLowerCase().startsWith("/" + repository.toLowerCase() + "/releases/download/") || url.username || url.password) {
		throw new HTTPException(502, { message: "GitHub 回傳的字檔網址無效。" });
	}
	const signal = AbortSignal.timeout(30000);
	try {
		for (let i = 0; i < 3; i++) {
			const response = await fetch(url, { redirect: "manual", signal });
			if (response.status >= 300 && response.status < 400) {
				const location = response.headers.get("location");
				await response.body?.cancel();
				if (!location) break;
				url = new URL(location, url);
				if (!["https://release-assets.githubusercontent.com", "https://objects.githubusercontent.com"].includes(url.origin) || url.username || url.password) break;
				continue;
			}
			if (!response.ok || !response.body) break;
			const reader = response.body.getReader();
			const source = new Uint8Array(asset.size);
			let offset = 0;
			while (true) {
				const chunk = await reader.read();
				if (chunk.done) break;
				if (offset + chunk.value.byteLength > source.length) {
					await reader.cancel();
					throw new Error("Unexpected asset size");
				}
				source.set(chunk.value, offset);
				offset += chunk.value.byteLength;
			}
			if (offset === source.length) return source.buffer;
			break;
		}
	} catch {
		// An interrupted or mismatched download never becomes a submission.
	}
	throw new HTTPException(502, { message: "無法完整下載 GitHub 字檔，請重新載入發行版本後再試。" });
}
