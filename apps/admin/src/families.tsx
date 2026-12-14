import { filters, font, fontInfo, fonts, weights, type Facet, type Font, type FontInfo } from "@emfont/catalog";
import { Dropdown, Field, Go } from "@emfont/ui";
import { ArrowUpRight, CaretRight } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { api, publicUrl } from "./api";

function useMetadata() {
	return useQuery({ queryKey: ["font-metadata"], queryFn: () => api<{ metadata: Record<string, FontInfo> }>("/api/font-metadata") });
}
export function Families() {
	const metadata = useMetadata();
	const [params, set] = useSearchParams();
	const query = params.get("q") ?? "",
		category = params.get("category") ?? "";
	function change(key: string, value: string) {
		const next = new URLSearchParams(params);
		if (value) next.set(key, value);
		else next.delete(key);
		set(next, { replace: true });
	}
	const rows = fonts
		.map(f => ({ f, info: fontInfo(f, metadata.data?.metadata[f.id]) }))
		.filter(
			({ f, info }) =>
				(!category || info.category.includes(category)) && [f.id, f.name, f.author, ...info.kind, ...info.lang, ...info.feature].join(" ").toLowerCase().includes(query.trim().toLowerCase())
		);
	return (
		<>
			{metadata.error && <p role="alert">{metadata.error.message}</p>}
			<div className="line toolbar">
				<input type="search" aria-label="搜尋字型" placeholder="搜尋字型名稱、ID、作者或標籤" value={query} onChange={e => change("q", e.target.value)} />
				<Dropdown label="分類" value={category} onChange={v => change("category", v)} options={[{ value: "", label: "全部分類" }, ...filters[0].slice(2)]} />
				<small>{rows.length} 套字型</small>
			</div>
			<div className="tableWrap">
				<table className="families">
					<thead>
						<tr>
							{["字型 / ID", "作者", "分類", "標籤", "寄物室", "語言", "字重", "版本", "字元數", "檔案", "最後更新", ""].map(t => (
								<th key={t}>{t}</th>
							))}
						</tr>
					</thead>
					<tbody>
						{rows.map(({ f, info }) => {
							const next = new URLSearchParams(params);
							next.set("id", f.id);
							return (
								<tr
									key={f.id}
									onClick={e => {
										if (!(e.target as Element).closest("a")) e.currentTarget.querySelector("a")?.click();
									}}
								>
									<td>
										<Go to={"/fonts/edit?" + next}>
											<b>{f.name}</b>
											<small>{f.id}</small>
										</Go>
									</td>
									<td>{f.author}</td>
									<td>{info.category.join(" · ")}</td>
									<td>{info.kind.join("、")}</td>
									<td>{info.feature.join("、") || "—"}</td>
									<td>{info.lang.join("、")}</td>
									<td>{weights(f)}</td>
									<td>{info.version}</td>
									<td>{f.count.toLocaleString("en-US")}</td>
									<td>{(f.size / 1e6).toFixed(2)} MB</td>
									<td>{info.updated}</td>
									<td>
										<CaretRight />
									</td>
								</tr>
							);
						})}
					</tbody>
				</table>
				{!rows.length && <div className="blank">沒有符合條件的字型</div>}
			</div>
			<RegisteredFamilies />
		</>
	);
}

function RegisteredFamilies() {
	const [offset, setOffset] = useState(0);
	const registry = useQuery({
		queryKey: ["font-registry", offset],
		queryFn: () => api<{ families: { id: string; name: string; publishedVersion: string | null }[]; more: boolean }>(`/api/admin/fonts?offset=${offset}`)
	});
	return (
		<section className="box stack">
			<h2>Worker 字型版本</h2>
			{registry.error && <small role="alert">{registry.error.message}</small>}
			{registry.isPending && <small role="status">正在載入 Worker 字型資料</small>}
			{registry.data?.families.length ? (
				<div className="jobs">
					{registry.data.families.map(family => (
						<div key={family.id}>
							<b>{family.name}</b>
							<small>{family.id}</small>
							<span>{family.publishedVersion ?? "尚未發佈"}</span>
						</div>
					))}
				</div>
			) : (
				registry.data && <small>尚無 Worker 字型</small>
			)}
			{(offset > 0 || registry.data?.more) && (
				<div className="line">
					<button className="pill" disabled={offset === 0} onClick={() => setOffset(offset - 50)}>
						上一頁
					</button>
					<button className="pill" disabled={!registry.data?.more} onClick={() => setOffset(offset + 50)}>
						下一頁
					</button>
				</div>
			)}
		</section>
	);
}
export function Edit() {
	const [q] = useSearchParams();
	const f = font(q.get("id"));
	const metadata = useMetadata();
	const back = new URLSearchParams(q);
	back.delete("id");
	const backLink = "/fonts" + (back.size ? "?" + back : "");
	if (!f)
		return (
			<p>
				找不到這套字型。<Go to={backLink}>返回收錄字型</Go>
			</p>
		);
	if (metadata.error) return <p role="alert">{metadata.error.message}</p>;
	if (!metadata.data) return <p role="status">正在載入字型資料</p>;
	return <Editor key={f.id} f={f} initial={fontInfo(f, metadata.data.metadata[f.id])} back={backLink} />;
}
function Editor({ f, initial, back }: { f: Font; initial: FontInfo; back: string }) {
	const cache = useQueryClient();
	const [info, set] = useState(initial),
		[message, report] = useState("");
	const save = useMutation({
		mutationFn: () => api(`/api/admin/fonts/${encodeURIComponent(f.id)}`, info, "PUT"),
		onSuccess: () => {
			report("已儲存變更");
			return cache.invalidateQueries({ queryKey: ["font-metadata"] });
		}
	});
	function update(data: Partial<FontInfo>) {
		set({ ...info, ...data });
		report("");
		save.reset();
	}
	function toggle(key: Facet, t: string) {
		const active = info[key];
		update({ [key]: active.includes(t) ? active.filter(x => x !== t) : [...active, t] });
	}
	return (
		<>
			<div className="spread">
				<Go to={back}>← 收錄字型</Go>
				<a className="back" href={publicUrl("/fonts/" + f.id)} target="_blank" rel="noreferrer">
					查看字型詳情 <ArrowUpRight />
				</a>
			</div>
			<form
				className="editor"
				onSubmit={e => {
					e.preventDefault();
					if (!info.kind.length || !info.category.length || !info.lang.length) return report("請至少選擇一個分類、標籤和語言。");
					if (!info.note.trim() || !info.version.trim() || !info.repo.startsWith("https://")) return report("請填寫介紹、版本與 HTTPS 專案網址。");
					save.mutate();
				}}
			>
				<section className="box stack">
					<div>
						<h2>{f.name}</h2>
						<small>
							{f.id}　／　{f.author}
						</small>
					</div>
					{filters.map(([label, key, ...values]) => (
						<fieldset key={key}>
							<legend>{label}</legend>
							<div className="choices">
								{values.map(t => (
									<button key={t} type="button" aria-pressed={info[key].includes(t)} onClick={() => toggle(key, t)}>
										{t}
									</button>
								))}
							</div>
						</fieldset>
					))}
				</section>
				<section className="box stack">
					<Field label="字型介紹">
						<textarea value={info.note} required rows={4} maxLength={4000} onChange={e => update({ note: e.target.value })} />
					</Field>
					<div className="pair">
						<Field label="版本">
							<input required value={info.version} maxLength={80} onChange={e => update({ version: e.target.value })} />
						</Field>
						<Field label="最後更新">
							<input type="date" required value={info.updated} onChange={e => update({ updated: e.target.value })} />
						</Field>
					</div>
					<Field label="專案網址">
						<input type="url" required value={info.repo} onChange={e => update({ repo: e.target.value })} />
					</Field>
					<dl>
						{[
							["字重", f.available.join("、")],
							["字元數", f.count.toLocaleString("en-US")],
							["檔案", "WOFF2 · " + (f.size / 1e6).toFixed(2) + " MB"],
							["授權", "SIL OFL 1.1"]
						].map(([k, v]) => (
							<div className="spread" key={k}>
								<dt>{k}</dt>
								<dd>{v}</dd>
							</div>
						))}
					</dl>
					<div className="spread">
						<small role={save.error ? "alert" : "status"}>{save.error?.message ?? message}</small>
						<button className="pill ink" disabled={save.isPending}>
							儲存變更
						</button>
					</div>
				</section>
			</form>
		</>
	);
}
