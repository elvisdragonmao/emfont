import { family, font, fonts, useDemo, type Font } from "@emfont/catalog";
import { CopyButton, Go } from "@emfont/ui";
import { ArrowsLeftRight, Check, Heart, Moon, Plus, Sun, TextAa, X } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useLocation } from "react-router";
import { compare, saveFont, trial } from "../state";
export const codes = (s: string) => [...new Set(Array.from(s).filter(c => !/[\r\n\t]/.test(c)))];
export const hex = (s: string) => "U+" + s.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
export function useMap(f: Font) {
	return useQuery({
		queryKey: ["coverage", f.id],
		queryFn: async () => {
			const res = await fetch("/type/" + f.id + ".txt");
			if (!res.ok) throw Error();
			return new Set(await res.text());
		}
	});
}
export const missing = (set: Set<string> | undefined, text: string) => (set ? codes(text).filter(c => !set.has(c)) : undefined);
export function Sample({ f, text, w = f.available.includes(400) ? 400 : f.min, size, substitute = false }: { f: Font; text: string; w?: number; size?: number; substitute?: boolean }) {
	const { data, isError, refetch } = useMap(f),
		{ dark, vertical } = trial();
	return (
		<div className={"specimen" + (dark ? " night" : "") + (vertical ? " upright" : "")} style={{ fontFamily: family(f), "--type-size": size + "px", fontWeight: w } as React.CSSProperties}>
			{Array.from(text).map((c, i) =>
				!data || data.has(c) || /[\r\n\t]/.test(c) ? (
					c
				) : (
					<span key={i} className="absent" title={c + " " + hex(c)} aria-label={"缺字 " + c}>
						{substitute ? c : "　"}
					</span>
				)
			)}
			{isError && <small onClick={() => refetch()}>字表載入失敗，重試</small>}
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
				{selected ? <Check /> : <Plus />}
			</button>
		</div>
	);
}
export function TrialBar({ children }: { children?: React.ReactNode }) {
	const { size, text, compare: ids, vertical, dark, set } = trial();
	return (
		<div className="trial">
			<div className="trialText">
				<TextAa size={21} />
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
				<button onClick={() => set({ vertical: !vertical })} aria-label="切換直排" aria-pressed={vertical}>
					{vertical ? "直排" : "橫排"}
				</button>
				<button aria-label="樣張明暗" onClick={() => set({ dark: !dark })}>
					{dark ? <Sun /> : <Moon />}
				</button>
				{children ?? (
					<Go className={"pill " + (ids.length ? "ink" : "")} to="/tools/compare">
						<ArrowsLeftRight />
						比較 {ids.length}
					</Go>
				)}
			</div>
		</div>
	);
}
export function SelectFont({ value, change, label = "選擇字型", omit = [] }: { value: string; change: (id: string) => void; label?: string; omit?: string[] }) {
	return (
		<select aria-label={label} value={value} onChange={e => change(e.target.value)}>
			{!value && <option value="">＋ {label}</option>}
			{fonts
				.filter(f => !omit.includes(f.id))
				.map(f => (
					<option key={f.id} value={f.id}>
						{f.name}
					</option>
				))}
		</select>
	);
}
export function Weight({ f, w, set }: { f: Font; w: number; set: (n: number) => void }) {
	return (
		<label className="line">
			字重{" "}
			<select aria-label={f.name + "字重"} value={w} onChange={e => set(+e.target.value)}>
				{f.available.map(weight => (
					<option key={weight}>{weight}</option>
				))}
			</select>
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
export function CompareSelection() {
	const ids = trial(s => s.compare);
	return (
		<div className="line">
			{ids.map(id => (
				<button className="pill" key={id} onClick={() => compare(id)}>
					{font(id)?.name} <X />
				</button>
			))}
			{ids.length < 4 && <SelectFont value="" change={compare} omit={ids} />}
		</div>
	);
}
