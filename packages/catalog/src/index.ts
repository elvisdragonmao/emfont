import { create } from "zustand";
import { persist } from "zustand/middleware";
import metrics from "./metrics.json";
function face(id: keyof typeof metrics, name: string, kind: string, author: string, slug: string, repo: string, note: string, min = 400, max = 400) {
	// Only offer weights present in both the specimen file and the CSS service.
	const { serviceWeights, ...info } = metrics[id];
	const available = serviceWeights.filter(w => w >= min && w <= max);
	return { id, name, kind, author, slug, repo: "https://github.com/" + repo, note, min: available[0], max: available[available.length - 1], available, ...info };
}
export const fonts = [
	face("Iansui", "芫荽", "楷體", "But Ko", "but-ko", "ButTaiwan/iansui", "收筆像寫在紙上的一個停頓。適合替手寫菜單留一點人的溫度。"),
	face("NotoSerifTC", "思源宋體", "宋體", "Adobe × Google", "noto", "notofonts/noto-cjk", "橫細豎厚，字面端正。試著把它放大成標題，再縮小讀一段散文。", 200, 900),
	face("jfOpenHuninn", "jf open 粉圓", "圓體", "justfont", "justfont", "justfont/Huninn", "筆畫的轉角輕輕收圓，小小的公告也能有親切的口吻。"),
	face("NotoSansTC", "思源黑體", "黑體", "Adobe × Google", "noto", "notofonts/noto-cjk", "飽滿的字面和均勻的線條，適合讓路過的人一眼看清方向。", 100, 900),
	face("LXGWWenKaiTC", "霞鶩文楷 TC", "楷體", "LXGW", "lxgw", "lxgw/LxgwWenKaiTC", "帶著鋼筆的起伏，讀起來像一封寫給朋友的信。"),
	face("ChironGoRoundTC", "昭源環方", "圓體", "Tamcy", "chiron", "chiron-fonts/chiron-go-round-tc", "微圓的端點配上方整的骨架，在標題和內文間保留輕快的節奏。", 200, 900),
	face("ChironHeiHK", "昭源黑體", "黑體", "Tamcy", "chiron", "chiron-fonts/chiron-hei-hk", "換一個地區看同一個字，留意香港字形裡微小的筆畫差異。", 200, 900),
	face("ChironSungHK", "昭源宋體", "宋體", "Tamcy", "chiron", "chiron-fonts/chiron-sung-hk", "由細到粗，觀察宋體的點、撇、捺如何改變版面的重心。", 200, 900)
];
export type Font = (typeof fonts)[number];
export const font = (id?: string | null) => fonts.find(f => f.id === id);
export const weights = (f: Font) => (f.min === f.max ? "400" : f.min + " – " + f.max);
export const family = (f: Font) => f.id + "_sample, " + f.id + ", serif";
export const css = (f: Font, w = 400) => '@import url("https://font.emtech.cc/css/' + f.id + "/" + w + '.css");\n\nbody {\n  font-family: "' + f.id + '", sans-serif;\n  font-weight: ' + w + ";\n}";
export const authors = fonts.filter((f, i) => fonts.findIndex(a => a.slug === f.slug) === i);
export const works = [
	{ id: "spring", title: "春日咖啡音樂會", kind: "活動海報", font: "NotoSerifTC", image: "ddetail0", note: "把活動名排成兩行，用空白留住音樂會開始前的寧靜。" },
	{ id: "menu", title: "咖啡與甜點", kind: "手寫菜單", font: "Iansui", image: "ddetail1", note: "把今日供應的甜點，寫在第一眼就能看見的黑板上。" },
	{ id: "note", title: "歡迎閱讀", kind: "店內公告", font: "LXGWWenKaiTC", image: "ddetail2", note: "短短三行字，讓一個小提醒也像來自店主的問候。" },
	{ id: "street", title: "街角的招牌", kind: "待辨識", font: "", image: "dart0", note: "轉角的直式招牌用了哪一套字？邀請你一起找線索。" }
];
export type Submission = {
	id: string;
	type: "案例" | "認領" | "版本";
	title: string;
	target: string;
	note: string;
	state: "待審" | "補件" | "已公開" | "失敗";
	reply?: string;
	images?: { src: string; tag: string; x: number; y: number }[];
};
export const seed: Submission[] = [
	{ id: "sample", type: "案例", title: "店內指標", target: "jfOpenHuninn", state: "待審", note: "字裡行間咖啡館", images: [{ src: "/cafe/preview/ddetail3.jpg", tag: "jfOpenHuninn", x: 50, y: 40 }] },
	{ id: "return", type: "認領", target: "but-ko", title: "But Ko", state: "補件", note: "", reply: "請附上專案維護者連結。" }
];
type Model = { member: string; favorites: string[]; list: string; shared: boolean; posts: Submission[]; edits: Record<string, string>; reports: string[] };
const blank: Model = { member: "", favorites: [], list: "我的選字", shared: false, posts: seed, edits: {}, reports: [] };
export const useDemo = create<Model & { save: (data: Partial<Model>) => void; submit: (p: Submission) => void; reset: () => void }>()(
	persist(set => ({ ...blank, save: data => set(data), reset: () => set(blank), submit: p => set(s => ({ posts: [p, ...s.posts.filter(x => x.id !== p.id)] })) }), {
		name: "emfont-demo-v1",
		skipHydration: true
	})
);
export const published = (posts: Submission[]) => [
	...posts
		.filter(p => p.type === "案例" && p.state === "已公開")
		.map(p => ({ id: p.id, title: p.title, kind: p.target ? "讀者投稿" : "待辨識", font: p.target, note: p.note, image: "", images: p.images })),
	...works.map(p => ({ ...p, images: undefined as Submission["images"] }))
];
