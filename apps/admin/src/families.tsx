import { filters, font, fontInfo, fonts, useDemo, weights, type Facet, type Font, type FontInfo } from "@emfont/catalog";
import { Field, Go } from "@emfont/ui";
import { ArrowUpRight, CaretRight } from "@phosphor-icons/react";
import { useState } from "react";
import { useSearchParams } from "react-router";
export function Families() {
	const { metadata, edits } = useDemo();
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
		.map(f => ({ f, info: fontInfo(f, metadata[f.id], edits[f.id]) }))
		.filter(
			({ f, info }) =>
				(!category || info.category.includes(category)) && [f.id, f.name, f.author, ...info.kind, ...info.lang, ...info.feature].join(" ").toLowerCase().includes(query.trim().toLowerCase())
		);
	return (
		<>
			<div className="line toolbar">
				<input type="search" aria-label="搜尋字型" placeholder="搜尋字型名稱、ID、作者或標籤" value={query} onChange={e => change("q", e.target.value)} />
				<select aria-label="分類" value={category} onChange={e => change("category", e.target.value)}>
					<option value="">全部分類</option>
					{filters[0].slice(2).map(k => (
						<option key={k}>{k}</option>
					))}
				</select>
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
		</>
	);
}
export function Edit() {
	const [q] = useSearchParams(),
		f = font(q.get("id")) ?? fonts[0];
	const back = new URLSearchParams(q);
	back.delete("id");
	return <Editor key={f.id} f={f} back={"/fonts" + (back.size ? "?" + back : "")} />;
}
function Editor({ f, back }: { f: Font; back: string }) {
	const { metadata, edits, save } = useDemo();
	const [info, set] = useState(() => fontInfo(f, metadata[f.id], edits[f.id])),
		[message, report] = useState("");
	function update(data: Partial<FontInfo>) {
		set({ ...info, ...data });
		report("");
	}
	function toggle(key: Facet, t: string) {
		const active = info[key];
		update({ [key]: active.includes(t) ? active.filter(x => x !== t) : [...active, t] });
	}
	return (
		<>
			<div className="spread">
				<Go to={back}>← 收錄字型</Go>
				<a className="back" href={"/fonts/" + f.id} target="_blank" rel="noreferrer">
					查看字型詳情 <ArrowUpRight />
				</a>
			</div>
			<form
				className="editor"
				onSubmit={e => {
					e.preventDefault();
					if (!info.kind.length || !info.category.length || !info.lang.length) return report("請至少選擇一個分類、標籤和語言。");
					if (!info.note.trim() || !info.version.trim() || !info.repo.startsWith("https://")) return report("請填寫介紹、版本與 HTTPS 專案網址。");
					save({ metadata: { ...metadata, [f.id]: info } });
					report("已儲存變更");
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
						<textarea value={info.note} required rows={4} onChange={e => update({ note: e.target.value })} />
					</Field>
					<div className="pair">
						<Field label="版本">
							<input required value={info.version} onChange={e => update({ version: e.target.value })} />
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
						<small role="status">{message}</small>
						<button className="pill ink">儲存變更</button>
					</div>
				</section>
			</form>
		</>
	);
}
