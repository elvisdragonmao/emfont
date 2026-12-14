import { filters, fontInfo, fonts, productionSite, useDemo } from "@emfont/catalog";
import { Dialog, Dropdown, Go } from "@emfont/ui";
import { MagnifyingGlass, Rows, SlidersHorizontal, SquaresFour } from "@phosphor-icons/react";
import { useLayoutEffect, useRef, useState } from "react";
import { useFontMetadata } from "../metadata";
import { trial } from "../state";
import { useViewParams } from "../useViewParams";
import { Actions, Sample, Share, TrialBar } from "./common";

import "./type.css";
export default function Explore() {
	const demoMetadata = useDemo(s => s.metadata),
		publicMetadata = useFontMetadata(),
		metadata = productionSite ? publicMetadata : demoMetadata;
	const [params, update] = useViewParams(),
		q = new URLSearchParams(params),
		{ text, size } = trial(),
		[open, toggle] = useState(false),
		name = q.get("q") || "",
		sort = q.get("sort"),
		view = q.get("view") === "list" ? "list" : "grid";
	// Keep older shared links to the variable-font filter working.
	if (q.has("variable")) {
		q.delete("variable");
		q.append("feature", "可變字型");
	}
	const results = useRef<HTMLDivElement>(null);
	const resetResults = useRef(false);
	useLayoutEffect(() => {
		if (!resetResults.current || !results.current) return;
		resetResults.current = false;
		// Keep the trial bar and filter panel pinned above the new first row.
		const bar = results.current.previousElementSibling;
		const offset = results.current.getBoundingClientRect().top - (bar?.clientHeight ?? 0) - 24;
		if (offset < 0) window.scrollBy({ top: offset, behavior: "instant" });
	}, [params]);
	function clear() {
		resetResults.current = true;
		update(view === "grid" ? {} : { view }, { preventScrollReset: true });
	}
	function filter(key: string, value: string, replace = false, multi = false) {
		const next = new URLSearchParams(q);
		next.delete("text");
		if (multi) {
			if (next.getAll(key).includes(value)) next.delete(key, value);
			else next.append(key, value);
		} else if (value) next.set(key, value);
		else next.delete(key);
		resetResults.current = true;
		update(next, { preventScrollReset: true, replace, viewTransition: false });
	}
	const selection = fonts.filter(
		f =>
			(f.name + f.id + f.author).toLowerCase().includes(name.trim().toLowerCase()) &&
			filters.every(([, key]) => {
				const tags = q.getAll(key);
				return !tags.length || tags.some(t => fontInfo(f, metadata[f.id])[key].includes(t));
			})
	);
	if (sort === "name") selection.sort((a, b) => a.name.localeCompare(b.name, "zh-TW"));
	if (sort === "count") selection.sort((a, b) => b.count - a.count);
	const features = q.getAll("feature");
	const noColorFonts = features.length === 1 && features[0] === "彩色字體" && !fonts.some(f => fontInfo(f, metadata[f.id]).feature.includes("彩色字體"));
	const rows = productionSite ? selection : Array.from({ length: 10 }, () => selection).flat();
	const sidebar = (
		<div className="sideControl">
			<div className="spread">
				<b>篩選</b>
				<button onClick={clear}>全部清除</button>
			</div>
			<label className="flex items-center gap-2">
				<MagnifyingGlass size={17} />
				<input className="w-full" type="search" placeholder="搜尋名稱或作者" value={name} aria-label="搜尋名稱或作者" onChange={e => filter("q", e.target.value, true)} />
			</label>
			{filters.map(([title, key, ...tags]) => (
				<fieldset key={key}>
					<legend>{title}</legend>
					{tags.map(t => (
						<button key={t} aria-pressed={q.getAll(key).includes(t)} onClick={() => filter(key, t, false, true)}>
							{t}
						</button>
					))}
				</fieldset>
			))}
			<details className="tagGuide">
				<summary>怎麼看字型標籤？</summary>
				<p>黑體、明體和圓體描述筆畫造形。看「永」的收筆，最容易分辨尖角與圓角。</p>
				<p>等寬表示字元佔用固定寬度。調和字則將不同來源的字形配成一套字型。</p>
				<p>寄物室裡的可變字型能沿著字重等軸線調整，彩色字體則能在一個字形裡呈現多種顏色。</p>
			</details>
		</div>
	);
	return (
		<div className={productionSite ? "catalogue pilotCatalogue" : "catalogue"}>
			<aside>{sidebar}</aside>
			{open && (
				<Dialog label="篩選字型" close={() => toggle(false)}>
					{sidebar}
					<button className="pill ink mt-6 w-full sticky bottom-2" onClick={() => toggle(false)}>
						查看 {rows.length} 套字型
					</button>
				</Dialog>
			)}
			<div>
				<div className="spread catalogTitle">
					<h1>
						瀏覽字型 <sup>{rows.length}</sup>
					</h1>
					<div className="line">
						<button className="onlysmall" onClick={() => toggle(true)} aria-label="篩選">
							<SlidersHorizontal size={21} />
						</button>
						<Dropdown
							label="排序"
							value={sort || ""}
							onChange={v => filter("sort", v)}
							options={[
								{ value: "", label: "精選順序" },
								{ value: "name", label: "依名稱" },
								{ value: "count", label: "依字數" }
							]}
						/>
						<div className="viewIcons">
							{[SquaresFour, Rows].map((Icon, i) => (
								<button key={i} aria-label={["網格", "列表"][i]} title={["網格", "列表"][i]} aria-pressed={view === ["grid", "list"][i]} onClick={() => filter("view", ["grid", "list"][i])}>
									<Icon size={20} />
								</button>
							))}
						</div>
					</div>
				</div>
				<TrialBar first={selection[0] ?? fonts[0]} />
				<div ref={results} key={q.toString()} className={"localChange faces mode-" + view} style={{ "--cell": Math.max(91, size + 32) + "px" } as React.CSSProperties}>
					{rows.map((f, i) => (
						<article key={i + "-" + f.id}>
							<Go to={"/fonts/" + f.id}>
								<div className="tile">
									<Sample f={f} text={view === "grid" ? Array.from(text.trim() || "永")[0] : text || "山海之間，有一間書店。"} size={size} />
								</div>
								<div className="caption">
									<strong title={f.name}>{f.name}</strong>
									{view !== "grid" && <small>{f.author}</small>}
								</div>
							</Go>
							<Actions f={f} />
						</article>
					))}
				</div>
				{!rows.length && (
					<div className="empty">
						<p>{noColorFonts ? "目前尚未收錄彩色字體" : "沒有符合條件的字型"}</p>
						<button className="pill" onClick={clear}>
							清除篩選
						</button>
					</div>
				)}
				<div className="spread mt-8">
					<small>{view === "grid" ? "網格顯示第一個字，切到列表看整句。" : "斜線方框代表缺字。"}</small>
					<Share />
				</div>
			</div>
		</div>
	);
}
