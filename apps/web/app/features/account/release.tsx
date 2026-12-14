import { Dropdown, Field, Go } from "@emfont/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { GithubAccess, useGithubApp } from "./github";

type Asset = { id: number; name: string; size: number };
type Release = { repository: string; tag: string; version: string; assets: Asset[] };
type Archive = { files: { path: string; size: number }[] };

function useSource<T>(path: string, params: Record<string, string>, enabled: boolean) {
	const url = "/api/me/" + path + "?" + new URLSearchParams(params);
	return useQuery<T>({
		queryKey: ["github", url],
		queryFn: async ({ signal }) => {
			const response = await fetch(url, { signal, cache: "no-store" });
			const data = await response.json().catch(() => null);
			if (!response.ok || !data) throw new Error(data?.message ?? "暫時無法取得 GitHub 字檔。");
			return data;
		},
		enabled,
		gcTime: 0,
		retry: false,
		refetchOnWindowFocus: false
	});
}

function SourceError({ message, retry }: { message: string; retry: () => void }) {
	return (
		<div className="spread">
			<p role="alert">{message}</p>
			<button type="button" className="pill" onClick={retry}>
				重新查詢
			</button>
		</div>
	);
}

const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? Math.ceil(bytes / 1024) + " KiB" : (bytes / (1024 * 1024)).toFixed(1) + " MiB");

function ArchiveFiles({ release, assetId }: { release: Release; assetId: string }) {
	const [path, select] = useState("");
	const { data, error, refetch } = useSource<Archive>("font-archive", { repository: release.repository, releaseTag: release.tag, assetId }, true);
	if (error) return <SourceError message={error.message} retry={() => void refetch()} />;
	if (!data) return <p role="status">正在讀取壓縮檔…</p>;
	if (!data.files.length) return <p role="alert">這個壓縮檔裡沒有可用的 TTF 或 OTF 字檔。</p>;
	const selected = data.files.length === 1 ? data.files[0].path : path;
	return (
		<Field label="壓縮檔內的字檔">
			<Dropdown
				label="壓縮檔內的字檔"
				searchable
				placeholder="選擇一個 TTF 或 OTF 字檔"
				value={selected}
				options={data.files.map(file => ({ value: file.path, label: file.path, detail: fileSize(file.size) }))}
				onChange={select}
			/>
			{data.files.some(file => file.path === selected) && <input type="hidden" name="zipPath" value={selected} />}
		</Field>
	);
}

function ReleaseFiles({ release }: { release: Release }) {
	const [choice, select] = useState("");
	const asset = release.assets.length === 1 ? release.assets[0] : release.assets.find(a => String(a.id) === choice);
	const archive = asset && /\.zip$/i.test(asset.name);
	return (
		<>
			<input type="hidden" name="repository" value={release.repository} />
			<input type="hidden" name="releaseTag" value={release.tag} />
			{asset && <input type="hidden" name="assetId" value={asset.id} />}
			{archive && <input type="hidden" name="archive" value="1" />}
			{release.assets.length ? (
				<Field label={"最新正式版 " + release.tag + " · 發行附件"}>
					<Dropdown
						label="發行附件"
						searchable
						placeholder="選擇 TTF、OTF 或 ZIP"
						value={asset ? String(asset.id) : ""}
						options={release.assets.map(a => ({ value: String(a.id), label: a.name, detail: fileSize(a.size) }))}
						onChange={select}
					/>
				</Field>
			) : (
				<p role="status">{release.tag} 沒有可用的附件。請提供 32 MiB 以下的 TTF、OTF 或 ZIP。</p>
			)}
			{asset && archive && <ArchiveFiles key={asset.id} release={release} assetId={String(asset.id)} />}
		</>
	);
}

export function GithubRelease({ initialRepository, onLeave }: { initialRepository?: string | null; onLeave: () => void }) {
	const { pathname, search } = useLocation();
	const [query] = useSearchParams();
	const access = useGithubApp();
	const [choice, select] = useState(initialRepository ?? "");
	const repos = access.data?.repositories ?? [];
	const repository = repos.find(repo => repo.fullName === choice)?.fullName ?? "";
	const { data, error, refetch } = useSource<Release>("font-release", { repository }, !!repository);
	if (!access.login)
		return (
			<div className="bindPrompt">
				<p>請先在帳號設定連結 GitHub。</p>
				<Go className="pill" to="/settings#github" state={{ fromProject: pathname + search }} onClick={onLeave}>
					前往設定 ↗
				</Go>
			</div>
		);
	return (
		<>
			{query.get("github") === "failed" && <p role="alert">未能確認安裝。請確認使用的是已綁定的 GitHub 帳號。</p>}
			<GithubAccess access={access} onLeave={onLeave} />
			{repos.length > 0 && (
				<Field label="GitHub 儲存庫">
					<Dropdown label="GitHub 儲存庫" searchable placeholder="選擇已授權的公開儲存庫" value={repository} options={repos.map(repo => repo.fullName)} onChange={select} />
				</Field>
			)}
			{repository &&
				(error ? (
					<SourceError message={error.message} retry={() => void refetch()} />
				) : data ? (
					<ReleaseFiles release={data} key={data.repository + "@" + data.tag} />
				) : (
					<p role="status">正在查詢最新正式版…</p>
				))}
		</>
	);
}
