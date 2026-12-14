import dates from "./dates.json";
import type { Font } from "./index";
import languages from "./languages.json";
import { pilotInfo } from "./site";
export type Facet = "category" | "kind" | "feature" | "lang";
export const filters: [string, Facet, ...string[]][] = [
	["分類", "category", "sans-serif", "serif", "cursive", "fantasy", "monospace"],
	["標籤", "kind", "黑體", "像素", "楷體", "明體", "調和字", "手寫", "圓體", "宋體", "等寬", "復古", "印刷", "icon"],
	["寄物室", "feature", "可變字型", "彩色字體"],
	["語言", "lang", "繁中", "簡中", "日文", "韓文", "西文"]
];
export type FontInfo = Record<Facet, string[]> & { note: string; version: string; updated: string; repo: string };
export function fontInfo(f: Font, override?: FontInfo, legacyNote?: string): FontInfo {
	const pilot = pilotInfo(f.id);
	if (override) return override;
	const mono = f.id.includes("Mono"),
		k = f.kind,
		serif = ["宋體", "明體"].includes(k),
		hand = ["手寫", "楷體"].includes(k);
	return {
		category: [serif ? "serif" : hand ? "cursive" : k === "像素" ? "fantasy" : "sans-serif", mono ? "monospace" : ""].filter(Boolean),
		kind: [k, mono && "等寬", serif && "印刷", (k === "像素" || k === "明體") && "復古", f.id === "ChironGoRoundTC" && "調和字"].filter((x): x is string => !!x),
		feature: [f.variable ? "可變字型" : "", f.color ? "彩色字體" : ""].filter(Boolean),
		lang: languages[f.id],
		note: (!pilot && legacyNote) || f.note,
		updated: pilot?.releaseDate ?? dates[f.id],
		version: f.version,
		repo: f.repo
	};
}
