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
		docs = pathname.startsWith("/docs"),
		list = docs ? guides : stories;
	const f = font(q.get("font")) ?? font("jfOpenHuninn")!,
		w = f.available.find(v => v === Number(q.get("weight"))) ?? 400;
	if (pathname === "/about")
		return (
			<>
				<Head title="關於 emfont" />
				<div className="chapter">
					<h2>讓好字型，走進更多人的故事。</h2>
					<div className="stack">
						<p>emfont 是免費的中日韓網頁字體服務，也是一個開源字體社群。從一間小店的招牌到獨立刊物的內文，我們想讓更多人找得到、也用得起合適的字。</p>
						<p>想讓作品被看見，從一張使用案例開始。若你正在造字，也歡迎認領作者頁，看看大家把你的字帶去了哪裡。</p>
						<Go to="/in-use">看使用案例 ↗</Go>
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
	if (pathname.startsWith("/status")) return <Status test={pathname.endsWith("selftest")} />;
	if (!slug)
		return (
			<>
				<Head title={docs ? "使用文件" : "部落格"}>
					{docs && (
						<Go className="pill ink" to="/docs/start">
							快速開始 ↗
						</Go>
					)}
				</Head>
				{list.map(([id, title, sub], i) => (
					<Row key={id} to={pathname + "/" + id} title={title} meta={sub}>
						<small>0{i + 1}</small>
					</Row>
				))}
			</>
		);
	const [, title, sub, p1, p2] = list.find(a => a[0] === slug)!;
	const example = ["start", "api", "react"].includes(slug);
	return (
		<article className="prose stack">
			<div className="spread">
				<Go to={docs ? "/docs" : "/blog"}>← {docs ? "使用文件" : "部落格"}</Go>
				<small>{sub}</small>
			</div>
			<h1>{title}</h1>
			{!docs && (
				<button className="pill self-start" onClick={() => set(!vertical)}>
					{vertical ? "橫排" : "直排"}閱讀
				</button>
			)}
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
				{example && (
					<>
						<pre>{css(f, w)}</pre>
						<CopyButton value={css(f, w)} label="複製 CSS" />
					</>
				)}
				<p>{p2}</p>
			</div>
			<div className="line mt-8">
				<CopyButton label="複製文字版" value={"# " + title + "\n\n" + p1 + "\n\n" + (example ? css(f, w) + "\n\n" : "") + p2} />
				<Go to={docs ? "/status/selftest" : "/fonts"}>{docs ? "測試字型載入" : "試排字型"} ↗</Go>
			</div>
		</article>
	);
}
function Status({ test }: { test: boolean }) {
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
			<Head title={test ? "字型自我測試" : "服務狀態"} />
			{test ? (
				<div className="chapter">
					<h2>瀏覽器字型載入</h2>
					<div className="stack">
						<p style={{ fontFamily: family(fonts[0]), fontSize: 48 }}>永，字裡行間。</p>
						<button onClick={run} className="pill ink">
							開始測試
						</button>
						<div role="status">{state}</div>
						<small>只檢查此瀏覽器能否載入展示站樣張。</small>
					</div>
				</div>
			) : (
				<>
					<div className="chapter">
						<h2>服務監測</h2>
						<div className="stack">
							<p>{timeout ? "監測逾時，無法取得最新狀態。" : "原型尚未連線至正式監測服務，目前狀態未知。"}</p>
							<button className="pill self-start" onClick={() => toggle(!timeout)}>
								{timeout ? "重試" : "模擬逾時"}
							</button>
						</div>
					</div>
					<Row to="/status/selftest" title="字型自我測試" />
				</>
			)}
		</>
	);
}
