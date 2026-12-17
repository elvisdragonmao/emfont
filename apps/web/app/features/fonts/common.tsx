import { family, productionSite, regularWeight, useDemo, type Font } from "@emfont/catalog";
import { CopyButton, Dropdown, Go } from "@emfont/ui";
import { ArrowsLeftRight, Check, Heart, Plus, X } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useLocation } from "react-router";
import { compare, saveFont, trial } from "../state";
import { InstallDrawer } from "./install";
export const codes = (s: string) => [...new Set(Array.from(s).filter(c => !/[\r\n\t]/.test(c)))];
export const hex = (s: string) => "U+" + s.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
async function publishedCodepoints(id: string, weight: number) {
	const published = await fetch(`/api/fonts/${id}?weight=${weight}`);
	if (!published.ok) throw Error("字型未發佈");
	const { manifest }: { manifest: string } = await published.json();
	const version = await fetch(manifest);
	if (!version.ok) throw Error("無法載入字表");
	const { packs }: { packs: { range: string }[] } = await version.json();
	const characters = new Set<string>();
	for (const pack of packs) {
		for (const range of pack.range.split(",")) {
			const match = /^U\+([0-9a-f]{1,6})(?:-([0-9a-f]{1,6}))?$/i.exec(range.trim());
			if (!match) throw Error("字表格式錯誤");
			const start = Number.parseInt(match[1], 16),
				end = Number.parseInt(match[2] ?? match[1], 16);
			if (end < start || end > 0x10ffff) throw Error("字表超出 Unicode 範圍");
			for (let cp = start; cp <= end; cp++) characters.add(String.fromCodePoint(cp));
		}
	}
	return characters;
}
export function useMap(f?: Font, w = f ? regularWeight(f) : 400) {
	return useQuery({
		queryKey: ["coverage", f?.id, productionSite ? w : null],
		enabled: !!f,
		staleTime: productionSite ? 60_000 : Infinity,
		queryFn: async () => {
			if (productionSite) return publishedCodepoints(f!.id, w);
			const res = await fetch("/type/" + f!.id + ".txt");
			if (!res.ok) throw Error();
			return new Set(await res.text());
		}
	});
}
export const missing = (set: Set<string> | undefined, text: string) => (set ? codes(text).filter(c => !set.has(c)) : undefined);
export function Sample({ f, text, w = regularWeight(f), size, substitute = false }: { f: Font; text: string; w?: number; size?: number; substitute?: boolean }) {
	const { data, isError, refetch } = useMap(f, w);
	return (
		<div className="specimen" style={{ fontFamily: family(f), "--type-size": size + "px", fontWeight: w } as React.CSSProperties}>
			{Array.from(text).map((c, i) =>
				!data || data.has(c) || /[\r\n\t]/.test(c) ? (
					c
				) : (
					<span key={i} className="absent" title={c + " " + hex(c)} aria-label={"缺字 " + c}>
						{substitute ? c : "　"}
					</span>
				)
			)}
			{isError && !productionSite && <small onClick={() => refetch()}>字表載入失敗，重試</small>}
		</div>
	);
}
export function Actions({ f }: { f: Font }) {
	const { favorites, member } = useDemo(),
		selected = trial(s => s.compare.includes(f.id)),
		saved = !!member && favorites.includes(f.id);
	return (
		<div className="marks">
			<button aria-label={(saved ? "取消收藏" : "收藏") + f.name} title="收藏" aria-pressed={saved} onClick={() => saveFont(f.id)}>
				<Heart weight={saved ? "fill" : "regular"} />
			</button>
			<button aria-label={(selected ? "移出比較" : "加入比較") + f.name} aria-pressed={selected} title="比較" onClick={() => compare(f.id)}>
				{selected ? <Check weight="bold" stroke="currentColor" strokeWidth={16} strokeLinejoin="round" /> : <Plus />}
			</button>
		</div>
	);
}
export function TrialBar({ children, showInstall }: { children?: React.ReactNode; showInstall?: boolean }) {
	const [drawer, show] = useState(false);
	const { size, text, compare: ids, set } = trial();
	return (
		<div className="trial">
			<div className="trialText">
				<input value={text} maxLength={1000} placeholder="永　輸入想試排的文字" aria-label="試排文字" onChange={e => set({ text: e.target.value })} />
				{text && (
					<button aria-label="清除試排" onClick={() => set({ text: "" })}>
						<X />
					</button>
				)}
			</div>
			<div className="adjust">
				<input aria-label="字級" type="range" min={24} max={140} value={size} onChange={e => set({ size: +e.target.value })} />
				<small>{size} px</small>
				{children ?? (
					<Go className="pill compareButton" to="/tools/compare">
						<ArrowsLeftRight />
						比較 {ids.length}
					</Go>
				)}
				{showInstall && (
					<button className="pill ink getType" aria-haspopup="dialog" onClick={() => show(true)}>
						取得字型
					</button>
				)}
			</div>
			{drawer && <InstallDrawer close={() => show(false)} />}
		</div>
	);
}
export function Weight({ f, w, set }: { f: Font; w: number; set: (n: number) => void }) {
	return (
		<label className="line">
			字重 <Dropdown label={f.name + "字重"} value={String(w)} onChange={v => set(+v)} options={f.available.map(String)} />
		</label>
	);
}
export function Share({ ids }: { ids?: string[] }) {
	const loc = useLocation(),
		[include, set] = useState(false),
		text = trial(s => s.text);
	const search = new URLSearchParams(loc.search);
	search.delete("text");
	if (include && text) search.set("text", text);
	if (ids) search.set("ids", ids.join(","));
	return (
		<details>
			<summary>分享此檢視</summary>
			<div className="line">
				{text && (
					<label>
						<input type="checkbox" checked={include} onChange={e => set(e.target.checked)} /> 連同「{text}」分享
					</label>
				)}
				<CopyButton label="複製網址" value={(typeof window === "undefined" ? "" : location.origin) + loc.pathname + (search.size ? "?" + search : "")} />
			</div>
		</details>
	);
}
