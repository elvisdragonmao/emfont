import { fonts, useDemo, weights } from "@emfont/catalog";
import { Go, Head } from "@emfont/ui";
import { MagnifyingGlass, Rows, SquaresFour, Table, X } from "@phosphor-icons/react";
import { useSearchParams } from "react-router";
import { trial } from "../state";
import { Actions, Sample, Share, TrialBar } from "./common";
import "./type.css";
export default function Explore() {
	const [q, update] = useSearchParams(),
		{ text, size } = trial(),
		name = q.get("q") || "",
		kind = q.get("kind"),
		variable = q.get("variable"),
		sort = q.get("sort"),
		chosen = q.get("view"),
		view = chosen === "table" ? "table" : chosen || ([...text].length > 1 ? "list" : "grid"),
		edits = useDemo(s => s.edits);
	function filter(key: string, value: string, replace = false) {
		const next = new URLSearchParams(q);
		if (value) next.set(key, value);
		else next.delete(key);
		update(next, { preventScrollReset: true, replace, viewTransition: !replace });
	}
	const selection = fonts.filter(f => (!kind || kind === f.kind) && (!variable || f.min !== f.max) && (f.name + f.id + f.author).toLowerCase().includes(name.trim().toLowerCase()));
	if (sort === "name") selection.sort((a, b) => a.name.localeCompare(b.name, "zh-TW"));
	if (sort === "count") selection.sort((a, b) => b.count - a.count);
	return (
		<>
			<Head title="探索字型">
				<label className="line">
					<MagnifyingGlass size={18} />
					<input type="search" placeholder="搜尋名稱或作者" value={name} aria-label="搜尋名稱或作者" onChange={e => filter("q", e.target.value, true)} />
				</label>
			</Head>
			<div className="spread filters">
				<div className="line">
					{["", "黑體", "宋體", "楷體", "圓體"].map(k => (
						<button key={k} aria-pressed={k === (kind || "")} onClick={() => filter("kind", k)}>
							{k || "全部"}
							{!k && <sup> {selection.length}</sup>}
						</button>
					))}
					<button aria-pressed={!!variable} onClick={() => filter("variable", variable ? "" : "1")}>
						可變
					</button>
				</div>
				<div className="line">
					<select aria-label="排序" value={sort || ""} onChange={e => filter("sort", e.target.value)}>
						<option value="">精選順序</option>
						<option value="name">依名稱</option>
						<option value="count">字數多至少</option>
					</select>
					{[SquaresFour, Rows, Table].map((Icon, i) => (
						<button
							key={i}
							title={["只看首字", "樣張", "規格"][i]}
							aria-label={["只看首字", "樣張", "規格"][i]}
							aria-pressed={view === ["grid", "list", "table"][i]}
							onClick={() => filter("view", ["grid", "list", "table"][i])}
						>
							<Icon size={22} />
						</button>
					))}
				</div>
			</div>
			<TrialBar />
			<div className={"atlas " + view}>
				{selection.map(f => (
					<div key={f.id} className="cell">
						<Go to={"/fonts/" + f.id} aria-label={f.name} className="specLink">
							<div style={{ viewTransitionName: "type-" + f.id }}>
								<Sample f={f} size={view === "table" ? 32 : view === "grid" ? Math.min(144, size * 1.5) : size} text={view === "grid" ? Array.from(text || "永")[0] : text || "今天也要好好吃飯。"} />
							</div>
							<div className="caption">
								<strong>{f.name}</strong>
								<small>{f.author}</small>
							</div>
							{view === "table" && (
								<small>
									{f.kind}　{weights(f)}　{f.count} 字　OFL
								</small>
							)}
						</Go>
						<Actions f={f} />
						<small className="hint">
							{edits[f.id] || f.kind}　{weights(f)}　OFL
						</small>
					</div>
				))}
			</div>
			{!selection.length && (
				<div className="empty">
					<h2>沒有符合條件的字型。</h2>
					<button className="pill" onClick={() => update({})}>
						<X />
						清除條件
					</button>
				</div>
			)}
			<div className="spread my-10">
				<Share />
				<Go to="/authors">瀏覽字型作者 ↗</Go>
			</div>
		</>
	);
}
