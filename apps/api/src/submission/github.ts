import { HTTPException } from "hono/http-exception";
import type { Bindings } from "../bindings";
import { sha256, validateSource, versionID } from "../fonts/validation";
import { githubGet, resolveRepository } from "../github/client";
import { extractFont, fontExtension, fontLimit, listFonts } from "./zip";

export type Asset = { id: number; name: string; size: number; browser_download_url: string; state: string; digest?: string | null };
type Release = { id: number; published_at: string; draft: boolean; prerelease: boolean; tag_name: string; assets: Asset[] };
export const isArchive = (asset: Asset) => /\.zip$/i.test(asset.name);

export function releaseVersion(tag: string) {
	if (!versionID.test(tag)) throw new HTTPException(400, { message: "Release 標籤須以英數字起首，限用英數字、句點、連字號及底線，最多 80 字元。" });
	return tag;
}

export async function latestFontRelease(env: Bindings, repository: string, githubId: string | null) {
	if (!githubId) throw new HTTPException(403, { message: "請先在帳號設定連結 GitHub。" });
	const repo = await resolveRepository(env, githubId, repository);
	const release = await githubGet<Release>("/repos/" + repo.full_name + "/releases/latest", repo.token);
	const publishedAt = Date.parse(release.published_at);
	if (release.draft || release.prerelease || !Number.isSafeInteger(release.id) || !Number.isFinite(publishedAt)) throw new HTTPException(404, { message: "找不到正式發行版本。" });
	return {
		repository: repo.full_name,
		repoId: repo.id,
		installationId: repo.installationId,
		releaseId: release.id,
		publishedAt,
		tag: release.tag_name,
		version: releaseVersion(release.tag_name),
		assets: release.assets.filter(
			asset =>
				Number.isSafeInteger(asset.id) && asset.state === "uploaded" && (fontExtension.test(asset.name) || isArchive(asset)) && asset.name.length <= 200 && asset.size > 0 && asset.size <= fontLimit
		)
	};
}

function match<T>(items: T[], name: (item: T) => string, previous: string, previousTag: string, newTag: string) {
	const exact = items.find(item => name(item) === previous);
	if (exact) return exact;
	if (!versionID.test(previousTag) || !versionID.test(newTag)) return;
	const candidates = new Set<string>();
	for (const [from, to] of [
		[previousTag, newTag],
		[previousTag.replace(/^v/i, ""), newTag.replace(/^v/i, "")]
	]) {
		if (!from || !/^\d/.test(from.replace(/^v/i, ""))) continue;
		const pattern = new RegExp("(?<![0-9])" + from.replaceAll(".", "\\.") + "(?![0-9])", "g");
		candidates.add(previous.replace(pattern, to));
	}
	const possible = items.filter(item => candidates.has(name(item)));
	return possible.length === 1 ? possible[0] : undefined;
}
export function matchingAsset(assets: Asset[], filename: string, previousTag: string, newTag: string) {
	return match(assets, a => a.name, filename, previousTag, newTag);
}
export function validateFile(source: ArrayBuffer, filename: string) {
	let format: string;
	try {
		format = validateSource(source);
	} catch {
		throw new HTTPException(400, { message: "字檔格式不完整，請確認原始的 TTF 或 OTF 檔案可以正常開啟。" });
	}
	if (!filename.toLowerCase().endsWith("." + format)) throw new HTTPException(400, { message: "字檔的副檔名與實際格式不同。" });
}

export async function archiveFonts(repository: string, asset: Asset) {
	if (!isArchive(asset)) throw new HTTPException(400, { message: "請選擇 ZIP 檔案。" });
	return listFonts(await fetchAsset(repository, asset));
}

export async function downloadFontAsset(repository: string, asset: Asset, zipPath?: string | null) {
	if (isArchive(asset) !== Boolean(zipPath)) throw new HTTPException(400, { message: "請選擇正確的字檔。" });
	const bytes = await fetchAsset(repository, asset);
	const source = zipPath ? await extractFont(bytes, zipPath) : bytes;
	validateFile(source, zipPath || asset.name);
	return source;
}

export async function resolveUpdate(
	release: Awaited<ReturnType<typeof latestFontRelease>>,
	prior: { github_asset_name: string | null; github_zip_path: string | null; filename: string; release_tag: string }
) {
	const asset = matchingAsset(release.assets, prior.github_asset_name ?? prior.filename, prior.release_tag, release.tag);
	if (!asset || isArchive(asset) !== Boolean(prior.github_zip_path)) return null;
	if (!prior.github_zip_path) return { asset, zipPath: null, filename: asset.name, source: await downloadFontAsset(release.repository, asset) };
	const bytes = await fetchAsset(release.repository, asset);
	const file = match(listFonts(bytes), item => item.path, prior.github_zip_path, prior.release_tag, release.tag);
	if (!file) return null;
	const source = await extractFont(bytes, file.path);
	validateFile(source, file.path);
	return { asset, zipPath: file.path, filename: file.path.split("/").at(-1)!, source };
}

async function fetchAsset(repository: string, asset: Asset): Promise<ArrayBuffer> {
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
			if (offset === source.length) {
				if (asset.digest?.startsWith("sha256:") && asset.digest !== "sha256:" + (await sha256(source.buffer))) break;
				return source.buffer;
			}
			break;
		}
	} catch {
		// An interrupted or mismatched download never becomes a submission.
	}
	throw new HTTPException(502, { message: "無法完整下載 GitHub 字檔，請重新載入發行版本後再試。" });
}
