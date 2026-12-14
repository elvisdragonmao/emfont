import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { FontInfo } from "./metadata";
import metrics from "./metrics.json";
import pilots from "./pilots.json";
import { pilotInfo, productionSite, siteUrl } from "./site";
import { deliver, type Notification } from "./webhook";
export * from "./metadata";
export { pilotInfo, productionSite } from "./site";
export { endpoint } from "./webhook";

export const pilotFontIds = pilots.map(p => p.id);

function face(id: keyof typeof metrics, name: string, kind: string, author: string, slug: string, repo: string, note: string, min = 400, max = 400) {
	// Only offer weights present in both the specimen file and the CSS service.
	const { serviceWeights, ...info } = metrics[id];
	const available = serviceWeights.filter(w => w >= min && w <= max);
	return { id, name, kind, author, slug, repo: "https://github.com/" + repo, note, min: available[0], max: available[available.length - 1], available, variable: false, color: false, ...info };
}
const prototypeFonts = [
	face("Iansui", "芫荽", "楷體", "But Ko", "but-ko", "ButTaiwan/iansui", "收筆像寫在紙上的一個停頓。適合替手寫菜單留一點人的溫度。"),
	face("NotoSerifTC", "思源宋體", "宋體", "Adobe × Google", "noto", "notofonts/noto-cjk", "橫細豎厚，字面端正。試著把它放大成標題，再縮小讀一段散文。", 200, 900),
	face("jfOpenHuninn", "jf open 粉圓", "圓體", "justfont", "justfont", "justfont/Huninn", "筆畫的轉角輕輕收圓，小小的公告也能有親切的口吻。"),
	face("NotoSansTC", "思源黑體", "黑體", "Adobe × Google", "noto", "notofonts/noto-cjk", "飽滿的字面和均勻的線條，適合讓路過的人一眼看清方向。", 100, 900),
	face("LXGWWenKaiTC", "霞鶩文楷 TC", "楷體", "LXGW", "lxgw", "lxgw/LxgwWenKaiTC", "帶著鋼筆的起伏，讀起來像一封寫給朋友的信。"),
	face("ChironGoRoundTC", "昭源環方", "圓體", "Tamcy", "chiron", "chiron-fonts/chiron-go-round-tc", "微圓的端點配上方整的骨架，在標題和內文間保留輕快的節奏。", 200, 900),
	face("ChironHeiHK", "昭源黑體", "黑體", "Tamcy", "chiron", "chiron-fonts/chiron-hei-hk", "換一個地區看同一個字，留意香港字形裡微小的筆畫差異。", 200, 900),
	face("ChironSungHK", "昭源宋體", "宋體", "Tamcy", "chiron", "chiron-fonts/chiron-sung-hk", "由細到粗，觀察宋體的點、撇、捺如何改變版面的重心。", 200, 900),
	face("ChenYuLuoYan", "辰宇落雁體", "手寫", "劉韋辰、王令裕", "chenyu", "Chenyu-otf/chenyuluoyan_thin", "像在筆記本上輕快地寫字，字與字的距離隨筆勢收放。", 100, 100),
	face("GenYoMinTW", "源樣明體", "明體", "But Ko", "but-ko", "ButTaiwan/genyo-font", "用端正的橫豎和帶有書卷氣的轉折，排一頁安靜的內文。"),
	face("BoutiqueBitmap7x7", "精品點陣體", "像素", "Luke036", "boutique", "scott0107000/BoutiqueBitmap7x7", "在七乘七的格子裡辨認筆畫，用簡潔的點陣排出復古標題。"),
	face("GenSenRoundedTW", "源泉圓體", "圓體", "But Ko", "but-ko", "ButTaiwan/gensen-font", "讓筆畫的邊緣柔和一點，店名和指標也有了不同的表情。"),
	face("ChenYuLuoYanMono", "辰宇落雁等寬", "手寫", "劉韋辰、王令裕", "chenyu", "Chenyu-otf/chenyuluoyan_thin", "將手寫的線條排進規整的格子，讓每一行的節奏一致。", 100, 100),
	face("IBMPlexSansJP", "IBM Plex Sans JP", "黑體", "IBM", "ibm", "IBM/plex", "在日文假名、漢字與拉丁字母之間，觀察字面的疏密。"),
	face("FusionPixelFont12pxMono", "縫合像素等寬", "像素", "TakWolf", "fusion", "TakWolf/fusion-pixel-font", "用等寬點陣讓中日韓文字在小尺寸顯示器上排得整齊。"),
	face("GenRyuMinTW", "源流明體", "明體", "But Ko", "but-ko", "ButTaiwan/genryu-font", "稍窄的字面配上明體的細橫畫，適合排成緊湊而清晰的直行。"),
	face("GenYoGothicTW", "源樣黑體", "黑體", "But Ko", "but-ko", "ButTaiwan/genyog-font", "沿用思源黑體的骨架，將筆畫調整成台灣印刷品裡常見的字形。")
];
export type Font = (typeof prototypeFonts)[number];
export const fonts: Font[] = productionSite
	? pilots.map(p => ({ ...prototypeFonts.find(f => f.id === p.id)!, author: p.author, size: p.sourceBytes, min: p.weight, max: p.weight, available: [p.weight] }))
	: prototypeFonts;
export const font = (id?: string | null) => fonts.find(f => f.id === id);
export const weights = (f: Font) => (f.min === f.max ? String(f.min) : f.min + " – " + f.max);
export const regularWeight = (f: Font) => (f.available.includes(400) ? 400 : f.min);
export const fontCssFamily = (f: Font) => pilotInfo(f.id)?.cssFamily ?? f.id;
export const family = (f: Font) => (productionSite ? `"${fontCssFamily(f)}", ${f.kind === "黑體" ? "sans-serif" : "cursive"}` : f.id + "_sample, " + f.id + ", serif");
export const fontStylesheet = (f: Font, w = regularWeight(f)) => `/css/${f.id}.css?weight=${w}`;
export const fontEmbedUrl = (f: Font, w = regularWeight(f)) => (productionSite ? siteUrl + fontStylesheet(f, w) : `https://font.emtech.cc/css/${f.id}/${w}.css`);
export const fontDownload = (f: Font) => (productionSite ? `/download/${f.id}` : `/type/${f.id}.woff2`);
export const fontLicense = (f: Font) => `/type/${f.id}-OFL.txt`;
export const css = (f: Font, w = regularWeight(f)) => `@import url("${fontEmbedUrl(f, w)}");\n\nbody {\n  font-family: "${fontCssFamily(f)}", sans-serif;\n  font-weight: ${w};\n}`;
export const authors = fonts.filter((f, i) => fonts.findIndex(a => a.slug === f.slug) === i);
// Each design is paired with an actual local type specimen.
const prints = [
	["tide", "潮汐之間", "展覽海報", "NotoSerifTC", "sheet", "用豎排和大片空白，留下海潮退去的痕跡。"],
	["moon", "月相練習", "平面設計", "GenYoMinTW", "moon", "從圓到缺，一張海報記錄月亮的形狀。"],
	["oolong", "山霧烏龍", "飲品包裝", "Iansui", "tea", "在瓶身留一條細長的路，讓手寫字從山裡走下來。"],
	["ridge", "山的背面", "攝影集", "ChironSungHK", "mountain", "把山稜線當成分隔，字從霧裡浮出來。"],
	["isle", "島嶼誌", "書籍裝幀", "GenRyuMinTW", "book", "以布紋襯出明體的筆鋒，留下一行小小的卷期。"],
	["light", "日光書店", "街邊招牌", "GenSenRoundedTW", "sign", "暖色的招牌亮起時，圓體把光聚在店名周圍。"],
	["grid", "格子裡的城", "活動海報", "BoutiqueBitmap7x7", "bits", "將點陣字拆成小方塊，想像一座會呼吸的城。"],
	["noon", "午後四時", "日常攝影", "ChenYuLuoYan", "pot", "留一點光給窗邊的茶，一點字給下午四時。"],
	["swing", "聲音散步", "唱片封面", "ChironHeiHK", "record", "讓唱片的溝槽和黑體的直線形成對比。"],
	["drop", "慢慢來", "品牌識別", "jfOpenHuninn", "dot", "用飽滿的圓和短短一句話，提醒自己放慢腳步。"],
	["letters", "寫給春天", "明信片", "ChenYuLuoYanMono", "letter", "用一行等寬的字，寫給遠方的春天。"],
	["kyoto", "京都散步", "城市指南", "IBMPlexSansJP", "japan", "看京都的直巷和橫街，順著字走一趟。"],
	["forest", "山之日", "活動海報", "NotoSansTC", "forest", "把集合的時間壓在山腳下，從霧裡讀出登山日的名字。"],
	["paperback", "春日來信", "書籍裝幀", "LXGWWenKaiTC", "paperback", "在有摺痕的紙上，文楷的筆跡像從遠方寄來的信。"],
	["picnic", "島上野餐", "活動海報", "ChironGoRoundTC", "picnic", "圓角的字和棋盤格，讓人想到野餐布。"],
	["pulse", "夜間電波", "節目識別", "FusionPixelFont12pxMono", "pulse", "午夜的訊號化成一顆顆像素，從收音機流出來。"],
	["rain", "雨季", "展覽海報", "Iansui", "rain", "把筆畫末端的停頓留給雨水。"],
	["stone", "石與光", "攝影集", "Iansui", "stone", "沿著斜落的光，排下攝影集的名字。"],
	["dawn", "破曉", "活動海報", "Iansui", "dawn", "晨跑集合前，在紙上留一個太陽。"],
	["salt", "海鹽", "飲品包裝", "Iansui", "salt", "把小島的鹹味裝進一小包手寫的字。"],
	["river", "河流通信", "書籍裝幀", "NotoSerifTC", "river", "沿著河的彎折，讀一封寫給城市的信。"],
	["press", "活版日", "活動海報", "NotoSerifTC", "letterpress", "用宋體的撇捺試印第一張邀請卡。"],
	["clouds", "觀雲圖誌", "書籍裝幀", "NotoSerifTC", "clouds", "把天空分成十三個段落。"],
	["autumn", "深秋", "書籍裝幀", "NotoSerifTC", "autumn", "為散步雜誌的秋季號留下清瘦的書名。"]
].map(([id, title, kind, font, image, note]) => ({ id, title, kind, font, image, note }));
export const works = productionSite
	? []
	: [
			...prints,
			{ id: "spring", title: "春日咖啡音樂會", kind: "活動海報", font: "NotoSerifTC", image: "ddetail0", note: "把活動名排成兩行，用空白留住音樂會開始前的寧靜。" },
			{ id: "menu", title: "咖啡與甜點", kind: "手寫菜單", font: "Iansui", image: "ddetail1", note: "把今日供應的甜點，寫在第一眼就能看見的黑板上。" },
			{ id: "note", title: "歡迎閱讀", kind: "店內公告", font: "LXGWWenKaiTC", image: "ddetail2", note: "短短三行字，讓一個小提醒也像來自店主的問候。" },
			{ id: "street", title: "街角的招牌", kind: "待辨識", font: "", image: "dart0", note: "轉角的直式招牌用了哪一套字？邀請你一起找線索。" }
		];
export type Submission = {
	owner?: string;
	id: string;
	type: "案例" | "認領" | "版本";
	title: string;
	target: string;
	note: string;
	state: "待審" | "補件" | "已公開" | "失敗";
	reply?: string;
	review?: "待審" | "已審查" | "補件";
	images?: [{ src: string; x: number; y: number }];
};
export function reviewState(p: Submission) {
	if (p.type === "案例" && p.review) return p.review;
	return p.state === "已公開" ? "已審查" : p.state;
}
export const roles = ["會員", "管理員"] as const;
export type Member = { id: string; name: string; role: (typeof roles)[number]; active: boolean };
// Local fixture for admin@example.com. Same SHA-256 identifier as the login form.
const demoAdmin: Member = { id: "258d8dc916db8cea2cafb6c3cd0cb0246efe061421dbd83ec3a350428cabda4f", name: "admin", role: "管理員", active: true };
export function isAdmin({ members, hash, member }: Model) {
	return !!member && members.some(m => m.id === (hash || "guest") && m.active && m.role === "管理員");
}
export const seed: Submission[] = productionSite
	? []
	: [
			{
				id: "avenue",
				owner: "yu",
				type: "案例",
				title: "午後的街道",
				target: "NotoSansTC",
				state: "已公開",
				review: "待審",
				note: "把黑體排進騎樓，從對街看招牌的距離。",
				images: [{ src: "/cafe/preview/dart0.jpg", x: 71, y: 46 }]
			},
			{
				id: "chalkboard",
				owner: "lin",
				type: "案例",
				title: "今天喝什麼",
				target: "Iansui",
				state: "已公開",
				review: "待審",
				note: "用手寫字排出櫃檯後方的每日菜單。",
				images: [{ src: "/cafe/preview/dart1.jpg", x: 58, y: 36 }]
			},
			{
				id: "brew",
				owner: "ning",
				type: "案例",
				title: "一杯的刻度",
				target: "NotoSerifTC",
				state: "已公開",
				review: "已審查",
				note: "讓機器旁的一行宋體，記下今天的配方。",
				images: [{ src: "/cafe/preview/dart2.jpg", x: 66, y: 64 }]
			},

			{ id: "sample", type: "案例", title: "店內指標", target: "jfOpenHuninn", state: "已公開", review: "待審", note: "字裡行間咖啡館", images: [{ src: "/cafe/preview/ddetail3.jpg", x: 50, y: 40 }] },
			{ id: "return", type: "認領", target: "but-ko", title: "But Ko", state: "補件", note: "", reply: "請附上專案維護者連結。" }
		];
export type Project = {
	history?: { version: string; file: string }[];
	id: string;
	name: string;
	version: string;
	method: "manual" | "github";
	repo: string;
	file: string;
	description: string;
	owner?: string;
};
type Model = {
	members: Member[];
	metadata: Record<string, FontInfo>;
	webhook: string;
	deliveries: { time: string; kind: string; result: string }[];

	connections: Record<string, string>;
	projects: Project[];
	hash: string;
	displayName: string;
	avatar: string;
	repo: string;
	bookmarks: string[];
	comments: Record<string, { name: string; body: string; avatar?: string }[]>;
	member: string;
	favorites: string[];
	list: string;
	shared: boolean;
	posts: Submission[];
	edits: Record<string, string>;
	reports: string[];
};
const blank: Model = {
	metadata: {},
	webhook: "",
	deliveries: [],
	members: productionSite
		? []
		: [
				demoAdmin,
				{ id: "yu", name: "周禾宇", role: "會員", active: true },
				{ id: "lin", name: "林沐", role: "會員", active: true },
				{ id: "ning", name: "安寧", role: "管理員", active: true },
				{ id: "sen", name: "森一", role: "會員", active: true },
				{ id: "koi", name: "小鯉", role: "會員", active: false }
			],

	connections: {},
	hash: "",
	displayName: "",
	projects: productionSite
		? []
		: [
				{ id: "island", name: "島嶼明朝", version: "1.02", method: "manual", repo: "", file: "IslandMincho-Regular.otf", description: "為小開本刊物製作的正文用字，保留細橫畫和寬鬆的字距。" },
				{ id: "alley", name: "巷口手寫", version: "0.9", method: "manual", repo: "", file: "Alley-Regular.ttf", description: "收集街邊小店的手寫筆跡，適合菜單和明信片。" }
			],
	avatar: "",
	repo: "",
	bookmarks: [],
	comments: {},
	member: "",
	favorites: [],
	list: "我的選字",
	shared: false,
	posts: seed,
	edits: {},
	reports: []
};
export const useDemo = create<Model & { save: (data: Partial<Model>) => void; submit: (p: Submission) => void; reset: () => void }>()(
	persist(set => ({ ...blank, save: data => set(data), reset: () => set(blank), submit: p => set(s => ({ posts: [p, ...s.posts.filter(x => x.id !== p.id)] })) }), {
		name: "emfont-demo-v1",
		...(productionSite && { storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } }),
		skipHydration: true,
		version: 1,
		migrate: raw => {
			const data = raw as Partial<Model>;
			const members = (data.members ?? blank.members).map((m): Member => ({ ...m, role: m.role === "管理員" ? "管理員" : "會員" }));
			if (!productionSite && !members.some(m => m.id === demoAdmin.id)) members.unshift(demoAdmin);
			// A generic webhook was never opted into Discord events.
			return { ...blank, ...data, members, webhook: "", deliveries: [] };
		}
	})
);
export const published = (posts: Submission[]) =>
	productionSite
		? []
		: [
				...posts
					.filter(p => p.type === "案例" && !!p.images?.[0])
					.map(p => ({ id: p.id, title: p.title, kind: p.target ? "讀者投稿" : "待辨識", font: p.target, note: p.note, image: "", photo: p.images?.[0] })),
				...works.map(p => ({ ...p, photo: undefined }))
			];

export async function dispatchNotification(event: Notification) {
	const { webhook } = useDemo.getState();
	if (!webhook) return;
	let result: string;
	try {
		result = "已送達 · " + (await deliver(webhook, event));
	} catch (error) {
		result = error instanceof Error && error.message.startsWith("HTTP") ? error.message : "未確認送達";
	}
	const current = useDemo.getState();
	if (current.webhook !== webhook) return;
	const entry = { time: new Date().toISOString(), kind: { test: "測試", error: "系統錯誤", work: "新作品審核" }[event.kind], result };
	try {
		current.save({ deliveries: [entry, ...current.deliveries].slice(0, 8) });
	} catch {
		// Local storage may be full. Logging failures must never trigger another alert.
	}
	return result;
}

// Only send predefined summaries. Raw exceptions can contain personal data or URLs.
const recentErrors = new Map<string, number>();
export function reportSystemError(source: string, summary: string) {
	if (!useDemo.getState().webhook) return;
	const key = source + " " + summary;
	const now = Date.now();
	if (now - (recentErrors.get(key) ?? 0) < 60000) return;
	recentErrors.set(key, now);
	void dispatchNotification({ kind: "error", source, summary });
}
export function watchErrors(source: string) {
	const runtime = (e: ErrorEvent) => {
		if (e.error) reportSystemError(source, "頁面執行失敗");
	};
	const promise = (e: PromiseRejectionEvent) => {
		if (e.reason?.name !== "AbortError") reportSystemError(source, "非同步工作失敗");
	};
	window.addEventListener("error", runtime);
	window.addEventListener("unhandledrejection", promise);
	return () => {
		window.removeEventListener("error", runtime);
		window.removeEventListener("unhandledrejection", promise);
	};
}
