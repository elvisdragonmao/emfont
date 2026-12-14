import { family, font, fonts, published, useDemo, type Font } from "@emfont/catalog";
import { Go } from "@emfont/ui";
import { BookmarkSimple, ChatCircle } from "@phosphor-icons/react";
import { GithubLink } from "../github";
import { notify } from "../state";
import "./community.css";
export type Work = ReturnType<typeof published>[number];
const layouts: Record<string, [number, string, number?]> = {
	rain: [0.77, "RAIN    /    NO. 08"],
	stone: [1.1, "STILL     LIFE"],
	dawn: [0.8, "DAYBREAK  05:12"],
	salt: [0.92, "SEA SALT  ·  120g"],
	river: [0.84, "RIVER JOURNAL"],
	letterpress: [1.12, "LETTERPRESS"],
	clouds: [0.73, "A     CLOUD     ATLAS"],
	autumn: [0.92, "THE AUTUMN ISSUE"],
	forest: [0.8, "FOREST   /   05:40", 2],
	paperback: [0.95, "LETTERS   FROM   TAIWAN", 0],
	sheet: [0.79, "TIDAL   —   06.18", 0],
	tea: [0.81, "OOLONG", 1],
	mountain: [1.22, "BEYOND   THE   RIDGE", 2],
	book: [0.87, "ISLANDS     Nº 05", 3],
	pot: [1, "16:00    /    TEA TIME", 4],
	sign: [1.16, "SUNNY BOOKS", 5],
	moon: [0.73, "PHASES OF THE MOON"],
	record: [1, "SIDE A     33 ⅓ RPM"],
	bits: [0.85, "CITY   ×   8 BIT"],
	dot: [1.1, "TAKE IT SLOW"],
	japan: [0.75, "KYOTO   /   MAP"],
	pulse: [1.32, "FM   88.6"],
	letter: [1.42, "DEAR SPRING"],
	picnic: [0.78, "SUNDAY  PICNIC"]
};
export function Print({ x }: { x: Work }) {
	const f = font(x.font),
		layout = layouts[x.image];
	if (!layout) return <img className="w-full" loading="lazy" src={x.images?.[0]?.src || "/cafe/preview/" + x.image + ".jpg"} alt={x.title} />;
	const [ratio, tag, n] = layout;
	return (
		<div className={"print p-" + x.image} style={{ aspectRatio: String(ratio), "--art-ratio": ratio } as React.CSSProperties} role="img" aria-label={x.title + " · " + x.kind}>
			<div
				className="art"
				style={n === undefined ? {} : { backgroundImage: "url(/studio.webp)", backgroundPosition: (n % 3) * 50 + "% " + (n > 2 ? 100 : 0) + "%", width: Math.max(100, 100 / ratio) + "%" }}
			>
				<span style={{ fontFamily: f ? family(f) : undefined }}>{x.title}</span>
				<em>{tag}</em>
			</div>
		</div>
	);
}
export const conversations: Record<string, { name: string; body: string; avatar?: string }[]> = {
	tide: [{ name: "小汀", body: "看到「汐」旁邊那顆太陽，想到退潮時的淡水河。" }],
	oolong: [{ name: "阿青", body: "很喜歡瓶身的直排，芫荽的捺筆剛好有茶葉的形狀。" }],
	moon: [{ name: "立夏", body: "把字留在暗面，好像也跟著安靜下來了。" }],
	swing: [{ name: "小汀", body: "如果翻到 B 面，唱片也會換到另一邊嗎？" }],
	light: [{ name: "冬日", body: "喜歡圓圓的轉角，想拿來試排店裡的營業時間。" }],
	grid: [{ name: "子安", body: "這種點陣字讓我想到小時候的掌上遊戲機。" }]
};
export function Save({ id }: { id: string }) {
	const { save, bookmarks } = useDemo(),
		on = bookmarks.includes(id);
	return (
		<button
			className="pin-save"
			aria-label={on ? "取消收藏作品" : "收藏作品"}
			aria-pressed={on}
			onClick={() => {
				save({ bookmarks: on ? bookmarks.filter(k => k !== id) : [id, ...bookmarks] });
				notify(on ? "已移除作品" : "已收藏作品");
			}}
		>
			<BookmarkSimple weight={on ? "fill" : "regular"} size={20} />
		</button>
	);
}
export function Gallery({ items }: { items: Work[] }) {
	const comments = useDemo(s => s.comments);
	return (
		<div className="pins">
			{items.map(x => {
				const f = font(x.font),
					to = "/explore/" + x.id;
				return (
					<article key={x.id}>
						<Go className="artlink" to={to} style={{ viewTransitionName: "work-" + x.id }}>
							<Print x={x} />
						</Go>
						<div className="spread">
							<Go to={to}>
								<strong>{x.title}</strong>
							</Go>
							<Save id={x.id} />
						</div>
						<div className="spread">
							<Go to={f ? "/fonts/" + f.id : to}>{f?.name || "待辨識"}</Go>
							<Go className="flex items-center gap-1" to={to + "#comments"}>
								<ChatCircle size={15} />
								{comments[x.id]?.length ?? conversations[x.id]?.length ?? ""}
							</Go>
						</div>
					</article>
				);
			})}
		</div>
	);
}
export const bio: Record<string, string> = {
	"but-ko": "從臺灣常用的字形出發，調整標點、筆畫和字面比例。",
	noto: "Adobe 與 Google 共同開發泛中日韓字型，涵蓋黑體和宋體。",
	chiron: "昭源字型計畫以香港慣用字形為出發點，延伸到不同地區與排印需求。",
	justfont: "臺灣字型設計團隊，從日常文字、字體教育到開源字型。",
	lxgw: "霞鶩文楷系列的開源字型維護者。",
	chenyu: "把真實手寫的節奏，帶進螢幕上的每一行字。",
	ibm: "Plex 系列將品牌識別延伸到跨語言的數位介面。",
	boutique: "用七乘七的有限格點，保留小字的辨識度。",
	fusion: "縫合像素字型計畫，整合多語言點陣字形。"
};
export function Author({ f }: { f: Font }) {
	return (
		<div className="stack">
			{f.author.split(/\s*[×、]\s*/).map(name => (
				<Credit key={name} f={f} name={name} />
			))}
		</div>
	);
}
function Credit({ f, name }: { f: Font; name: string }) {
	const url = "/designer/" + f.slug;
	return (
		<div className="line byline">
			<Go className="seal" style={{ fontFamily: family(f) }} to={url}>
				{name[0]}
			</Go>
			<div>
				<Go to={url}>
					<b>{name} ↗</b>
				</Go>
				<p>{name === "Adobe" ? "思源系列的字形設計與製作團隊。" : name === "Google" ? "與 Adobe 合作開發 Noto CJK 系列。" : bio[f.slug] || f.note}</p>
				<div className="line">
					<GithubLink href={f.repo} />
					{f.slug === "justfont" && <a href="https://justfont.com/">justfont ↗</a>}
					<Go to={url}>{fonts.filter(a => a.slug === f.slug).length} 套字型</Go>
				</div>
			</div>
		</div>
	);
}
