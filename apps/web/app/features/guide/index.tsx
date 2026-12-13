import { css, family, font, fonts } from "@emfont/catalog";
import { CopyButton, Go, Head, Row } from "@emfont/ui";
import { useState } from "react";
import { useLocation, useParams } from "react-router";
import Missing from "../not-found";
import { useViewParams } from "../useViewParams";
import { guides, stories } from "./content";
export function loader({ params, request }: { params: { slug?: string }; request: Request }) {
	if (params.slug && !(new URL(request.url).pathname.startsWith("/docs") ? guides : stories).some(e => e[0] === params.slug)) throw new Response(null, { status: 404 });
	return null;
}
export function ErrorBoundary() {
	return <Missing />;
}
export default function Guide() {
	const { pathname } = useLocation(),
		{ slug } = useParams(),
		[q] = useViewParams(),
		[vertical, set] = useState(false),
		docs = pathname.startsWith("/docs");
	const f = font(q.get("font")) ?? font("jfOpenHuninn")!,
		w = f.available.find(v => v === Number(q.get("weight"))) ?? (f.available.includes(400) ? 400 : f.min);
	if (pathname === "/about")
		return (
			<>
				<Head title="關於 emfont" />
				<div className="chapter">
					<h2>讓好字型，走進更多人的故事。</h2>
					<div className="stack">
						<p>emfont 是免費的中日韓網頁字體服務，也是一個開源字體社群。從一間小店的招牌到獨立刊物的內文，我們想讓更多人找得到、也用得起合適的字。</p>
						<p>想讓作品被看見，從一張使用案例開始。若你正在造字，也歡迎認領作者頁，看看大家把你的字帶去了哪裡。</p>
						<Go to="/explore">看使用案例 ↗</Go>
					</div>
				</div>
				<div className="chapter" id="contact">
					<h2>一起參與</h2>
					<div className="stack">
						<a href="https://t.me/emfont">聯絡與社群 ↗</a>
						<a href="https://github.com/elvisdragonmao/emfont">參與開源 ↗</a>
						<a href="https://www.buymeacoffee.com/elvismao">贊助一杯咖啡 ↗</a>
						<Go to="/docs/privacy">資料與隱私 ↗</Go>
					</div>
				</div>
			</>
		);
	if (pathname === "/status") return <Status />;
	if (docs) return <Documentation slug={slug} f={f} w={w} />;
	if (!slug)
		return (
			<>
				<Head title="部落格">
					<div className="line">
						{["全部文章", "選字筆記", "更新公告"].map(c => (
							<Go key={c} className={"pill " + ((q.get("category") || "全部文章") === c ? "ink" : "")} to={c === "全部文章" ? "/blog" : "/blog?category=" + c}>
								{c}
							</Go>
						))}
					</div>
				</Head>
				<div className="stories">
					{stories
						.filter(s => !q.has("category") || s[2] === q.get("category"))
						.map(([id, title, sub, p1], i) => (
							<Go className="surface stack" to={"/blog/" + id} key={id}>
								<small>{sub}</small>
								<h2>{title}</h2>
								<p>{p1}</p>
								<span>閱讀文章 ↗</span>
							</Go>
						))}
				</div>
			</>
		);
	const [, title, sub, p1, p2] = stories.find(a => a[0] === slug)!;

	return (
		<article className="prose stack">
			<div className="spread">
				<Go to="/blog">← 部落格</Go>
				<small>{sub}</small>
			</div>
			<h1>{title}</h1>
			{
				<button className="pill self-start" onClick={() => set(!vertical)}>
					{vertical ? "橫排" : "直排"}閱讀
				</button>
			}
			<div className="stack" style={vertical ? { writingMode: "vertical-rl", maxHeight: "62vh", overflow: "auto", display: "block" } : {}}>
				<p>{p1}</p>
				{slug === "cafe" && (
					<div className="py-10">
						{fonts.slice(0, 2).map(item => (
							<Go key={item.id} className="block text-5xl my-6" style={{ fontFamily: family(item) }} to={"/fonts/" + item.id}>
								字裡行間 <small>{item.name} ↗</small>
							</Go>
						))}
					</div>
				)}
				<p>{p2}</p>
			</div>
			<div className="line mt-8">
				<CopyButton label="複製文字版" value={"# " + title + "\n\n" + p1 + "\n\n" + p2} />
				<Go to="/fonts">試排字型 ↗</Go>
			</div>
		</article>
	);
}
function Status() {
	const [state, set] = useState("未測試"),
		[timeout, toggle] = useState(false);
	async function run() {
		set("載入中…");
		try {
			const loaded = await document.fonts.load("400 32px Iansui_sample", "永");
			set(loaded.length ? "芫荽樣張已成功載入" : "找不到樣張");
		} catch {
			set("載入失敗，請重試");
		}
	}
	return (
		<>
			<Head title="服務狀態" />
			<div className="chapter">
				<h2>服務監測</h2>
				<div className="stack">
					<p>{timeout ? "監測逾時，無法取得最新狀態。" : "原型尚未連線至正式監測服務，目前狀態未知。"}</p>
					<button className="pill self-start" onClick={() => toggle(!timeout)}>
						{timeout ? "重試" : "模擬逾時"}
					</button>
				</div>
			</div>
			<div className="chapter" id="selftest">
				<h2>字型自我測試</h2>
				<div className="stack">
					<p style={{ fontFamily: family(fonts[0]), fontSize: 48 }}>永，字裡行間。</p>
					<button onClick={run} className="pill ink">
						開始測試
					</button>
					<div role="status">{state}</div>
					<small>只檢查此瀏覽器能否載入展示站樣張。</small>
				</div>
			</div>
		</>
	);
}
function Documentation({ slug, f, w }: { slug?: string; f: (typeof fonts)[number]; w: number }) {
	const i = guides.findIndex(x => x[0] === slug);
	const [, title, sub, p1, p2] = guides[i] || [];
	const example = ["start", "api", "react"].includes(slug || "");
	const code = example ? (slug === "react" ? css(f, w).replace("body {", ".title {") : css(f, w)) : "";
	const groups = [
		["開始使用", 0, 2],
		["開發指南", 2, 4],
		["資料與隱私", 4, 5]
	] as const;
	const headings: Record<string, string[]> = {
		start: ["套用網頁字型", "確認載入"],
		loading: ["字型子集", "分包與快取"],
		react: ["設定樣式", "套用元件"],
		api: ["樣式網址", "服務範圍"],
		privacy: ["試排與分享", "示範帳號"]
	};
	const [a, b] = headings[slug || ""] || [];
	const contents = (
		<>
			{groups.map(([name, start, end]) => (
				<div key={name}>
					<b>{name}</b>
					{guides.slice(start, end).map(([key, label]) => (
						<Go key={key} to={"/docs/" + key} aria-current={key === slug ? "page" : undefined}>
							{label}
						</Go>
					))}
				</div>
			))}
		</>
	);
	return (
		<div className="docGrid">
			<aside>
				<Go className="text-xl" to="/docs">
					使用文件
				</Go>
				{contents}
			</aside>
			<details className="docMobile">
				<summary>文件目錄</summary>
				{contents}
			</details>
			<article className="stack">
				{!slug ? (
					<>
						<h1>使用文件</h1>
						<p>選好字型後，從一行 CSS 開始。</p>
						{groups.map(([name, start, end]) => (
							<div key={name}>
								<h2>{name}</h2>
								{guides.slice(start, end).map(([id, title, sub]) => (
									<Row key={id} title={title} meta={sub} to={"/docs/" + id} />
								))}
							</div>
						))}
					</>
				) : (
					<>
						<small>使用文件　／　{groups.find(([, start, end]) => i >= start && i < end)?.[0]}</small>
						<h1>{title}</h1>
						<p>{sub}</p>
						<h2 id="intro">{a}</h2>
						<p>{p1}</p>
						{code && (
							<>
								<div className="spread">
									<Go to={"/fonts/" + f.id + "#use"}>
										{f.name} · {w} ↗
									</Go>
									<CopyButton label="複製 CSS" value={code} />
								</div>
								<pre>{code}</pre>
							</>
						)}
						<h2 id="next">{b}</h2>
						{slug === "react" && <pre>{'import "./style.css"\n\nexport function Title() {\n  return <h1 className="title">字裡行間</h1>\n}'}</pre>}
						<p>{p2}</p>
						<div className="spread">
							<CopyButton label="複製文字版" value={[title, sub, a, p1, code, b, p2].join("\n\n")} />
							<Go to="/status#selftest">字型自我測試 ↗</Go>
						</div>
						<div className="spread mt-10">
							{i > 0 ? (
								<Go className="surface" to={"/docs/" + guides[i - 1][0]}>
									← {guides[i - 1][1]}
								</Go>
							) : (
								<Go to="/docs">← 文件首頁</Go>
							)}
							{guides[i + 1] && (
								<Go className="surface" to={"/docs/" + guides[i + 1][0]}>
									{guides[i + 1][1]} →
								</Go>
							)}
						</div>
					</>
				)}
			</article>
			<aside>
				{slug && (
					<div>
						<b>本頁內容</b>
						<a href="#intro">{a}</a>
						<a href="#next">{b}</a>
					</div>
				)}
				<div>
					<Go to="/status#selftest">字型自我測試 ↗</Go>
				</div>
			</aside>
		</div>
	);
}
