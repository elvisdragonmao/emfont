import { css, family, font, published, useDemo, weights, type Font } from "@emfont/catalog";
import { CopyButton, Go } from "@emfont/ui";
import { ArrowDown, Circle, DownloadSimple, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "react-router";
import { Author, Gallery } from "../community/gallery";
import { Tree } from "../community/tree";
import Missing from "../not-found";
import { notify, trial } from "../state";
import { Actions, Sample, Share, TrialBar, Weight, hex, missing, useMap } from "./common";
import { Coverage } from "./coverage";
import dates from "./dates.json";
import "./type.css";
export function loader({ params }: { params: { id?: string } }) {
	if (!font(params.id)) throw new Response(null, { status: 404 });
	return null;
}
export function ErrorBoundary() {
	return <Missing />;
}
export default function Detail() {
	const { id } = useParams(),
		f = font(id)!;
	return useLocation().pathname.endsWith("/glyphs") ? <Glyphs f={f} key={id} /> : <Book key={id} f={f} />;
}
const sections = [
	["try", "試排"],

	["use", "取得字型"],
	["license", "授權"],
	["coverage", "語言"],
	["family", "族譜"],

	["versions", "詳細資訊"],
	["designer", "作者"],
	["examples", "作品"]
];
function Book({ f }: { f: Font }) {
	const { text, size, set, compare } = trial(),
		[w, weigh] = useState(f.available.includes(400) ? 400 : f.min),
		[html, toggle] = useState(true),
		{ posts, edits, reports, save } = useDemo(),
		{ data, isError, refetch } = useMap(f),
		lost = missing(data, text);
	const [expanded, expand] = useState(false),
		all = published(posts),
		examples = all.filter(p => p.font === f.id || p.images?.some(i => i.tag === f.id)),
		versions = posts.filter(p => p.type === "版本" && p.target === f.id && p.state === "已公開");
	const url = "https://font.emtech.cc/css/" + f.id + "/" + w + ".css";
	const code = html
		? `<link rel="stylesheet" href="${url}"
      media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="${url}"></noscript>
<style>
  body { font-family: "${f.id}", sans-serif; font-weight: ${w}; }
</style>`
		: css(f, w);
	const license = "/type/" + f.id + "-OFL.txt";
	return (
		<div className="bookPage">
			<div className="spread mt-7">
				<Go to="/fonts">← 瀏覽字型</Go>
				<div className="line">
					<Actions f={f} />
					<Go className="pill" to="/tools/compare">
						比較 {compare.length}
					</Go>
				</div>
			</div>
			<div className="jacket">
				<div className="stack">
					<div className="line">
						{f.author.split(/\s*[×、]\s*/).map(a => (
							<Go key={a} to={"/designer/" + f.slug}>
								{a} ↗
							</Go>
						))}
					</div>
					<h1 style={{ fontFamily: family(f) }}>{f.name}</h1>
					<small>
						{f.id}　／　{f.kind}　／　{f.available.length} 種字重
					</small>
					<p>{edits[f.id] || f.note}</p>
					<div className="line">
						<a className="pill ink" href="#use">
							取得字型
						</a>
					</div>
				</div>
				<Go to={"/fonts/" + f.id + "/glyphs"} className="typeWall" style={{ fontFamily: family(f), fontWeight: w }} aria-label="瀏覽字符表">
					{Array.from("南去經三國東來過五湖").map(c => (
						<span key={c}>{c}</span>
					))}
				</Go>
			</div>
			<section id="try" className="surface stack">
				<div className="flex justify-end">
					<div className="line">
						<label className="line">
							<input aria-label="字級" type="range" min="20" max="140" value={size} onChange={e => set({ size: +e.target.value })} />
							{size} px
						</label>
						<Weight f={f} w={w} set={weigh} />
					</div>
				</div>
				<textarea
					id="demo"
					aria-label="試排文字"
					className="tryField"
					placeholder="在這裡寫下一句話。"
					style={{ fontFamily: family(f), fontSize: "min(" + size + "px,18vw)", fontWeight: w }}
					value={text}
					maxLength={1000}
					onChange={e => set({ text: e.target.value })}
				/>
				<div id="check" className="spread">
					<div className="line">
						{isError ? (
							<button onClick={() => refetch()}>重新讀取字表</button>
						) : !text ? (
							<button onClick={() => set({ text: "臺灣的鬱金香，𠮷。" })}>試試罕用字 ↗</button>
						) : !lost ? (
							"正在比對…"
						) : lost.length ? (
							<>
								<span>
									缺 {lost.length} 字　{lost.map(c => c + " " + hex(c)).join("、")}
								</span>
								<button
									className="pill"
									onClick={() => {
										save({ reports: [...new Set([...reports, ...lost.map(c => f.id + " · " + c + " " + hex(c))])] });
										notify("已加入本機缺字需求");
									}}
								>
									回報缺字
								</button>
							</>
						) : (
							<span>全數收錄</span>
						)}
						{text && <button onClick={() => set({ text: "" })}>清除</button>}
					</div>
					<Share />
				</div>
				<div className="allWeights">
					{f.available.map(v => (
						<button key={v} aria-pressed={w === v} onClick={() => weigh(v)}>
							<span style={{ fontFamily: family(f), fontWeight: v }}>永</span>
							{v}
						</button>
					))}
				</div>
				{Object.entries({ 繁體中文: "從山裡寄來的一封信。", 简体中文: "从山里寄来的一封信。", 日本語: "山から届いた手紙。", 한국어: "산에서 온 편지.", English: "A letter from the hills." }).map(
					([label, copy]) => (
						<div className="language" key={label}>
							<small>{label}</small>
							<Sample f={f} w={w} text={copy} size={34} />
						</div>
					)
				)}
				<small>斜線方框表示這套字型未收錄該字元。</small>
			</section>
			<section id="use" className="surface">
				<div className="spread">
					<h2>取得字型</h2>
					<Weight f={f} w={w} set={weigh} />
				</div>
				<div className="spread my-5">
					<div className="line">
						{["HTML", "CSS"].map(t => (
							<button key={t} className="pill" aria-pressed={html === (t === "HTML")} onClick={() => toggle(t === "HTML")}>
								{t}
							</button>
						))}
					</div>
					<CopyButton label={html ? "複製 HTML" : "複製 CSS"} value={code} />
				</div>
				<pre>{code}</pre>
				<p className="muted my-5">{html ? "貼在網頁的 <head> 裡，先顯示原本的文字，樣式載入後再換字型。" : "把 @import 放在樣式表最前面，再將字型套用至指定元素。"}</p>
				<div className="line">
					<a download href={"/type/" + f.id + ".woff2"} className="pill ink">
						<DownloadSimple />
						下載 WOFF2 · {weights(f)}
					</a>
					<a download href={license}>
						下載授權條款 ↓
					</a>
					<Go to="/docs/start">使用文件 ↗</Go>
				</div>
			</section>
			<section id="license">
				<div className="spread mb-6">
					<h2>授權</h2>
					<a href={license}>SIL Open Font License 1.1　查看原文 ↗</a>
				</div>
				<div className="rights">
					{["商用", "印刷", "標誌", "教學", "嵌入", "修改", "散布", "單售", "改授權"].map((t, i) => (
						<div key={t}>
							{t}
							{i < 7 ? <Circle aria-label="允許" color="#45835b" weight="bold" /> : <X aria-label="禁止" color="#bd584b" weight="bold" />}
						</div>
					))}
				</div>
				<p className="muted mt-5">
					散布字檔（含嵌入與修改版）請保留版權聲明、附上 OFL 原文並沿用相同授權。修改版如要使用原作者指定的保留字型名稱，須另取得書面同意。字檔不可單獨販售。標誌設計的使用許可不保證商標註冊。
					<a className="underline" href="https://openfontlicense.org/ofl-faq/">
						授權常見問題 ↗
					</a>
				</p>
			</section>
			<section id="coverage" className="surface">
				<h2>語言涵蓋率</h2>
				<Coverage f={f} />
			</section>
			<section id="family">
				<h2>字型關係樹</h2>
				<Tree f={f} />
			</section>
			<section id="versions">
				<h2>詳細資訊</h2>
				<ul className="facts">
					<li>
						<span>版本</span>
						<b>v{f.version}</b>
					</li>
					<li>
						<span>字檔最後更新</span>
						<time>{dates[f.id]}</time>
					</li>
					<li>
						<span>字重</span>
						{weights(f)}
					</li>
					<li>
						<span>收錄字元</span>
						{f.count.toLocaleString("en-US")}
					</li>
					<li>
						<span>檔案</span>WOFF2　{(f.size / 1e6).toFixed(2)} MB
					</li>
					<li>
						<span>專案來源</span>
						<a href={f.repo}>GitHub ↗</a>
					</li>
					{versions.map(v => (
						<li key={v.id}>
							<span>{v.title}</span>
							{v.note}
						</li>
					))}
				</ul>
			</section>
			<section id="designer" className="surface">
				<h2>字型作者</h2>
				<Author f={f} />
			</section>
			<section id="examples">
				<div className="spread mb-8">
					<h2>設計作品</h2>
					<Go className="pill ink" to={"/explore/submit?font=" + f.id}>
						投稿作品 ↗
					</Go>
				</div>
				<Gallery items={examples.slice(0, expanded ? undefined : 3)} />
				{expanded && (
					<div className="localChange">
						<h3 className="mb-6">其他字型的作品</h3>
						<Gallery items={all.filter(x => !examples.includes(x)).slice(0, 8)} />
					</div>
				)}
				<button className="pill mx-auto" onClick={() => expand(!expanded)} aria-expanded={expanded}>
					{expanded ? "收起" : "顯示更多"} <ArrowDown className={expanded ? "rotate-180" : ""} />
				</button>
			</section>
			<SectionNav />
		</div>
	);
}

function Glyphs({ f }: { f: Font }) {
	const { data, isError, refetch } = useMap(f),
		{ text, set } = trial(),
		[n, more] = useState(100),
		[c, choose] = useState("永");
	const letters = text
		? [...new Set(text)]
		: Array.from(data ?? [])
				.filter(x => x.trim())
				.sort((a, b) => Number(b >= "一") - Number(a >= "一"));
	return (
		<div className="stack my-12">
			<Go to={"/fonts/" + f.id}>← {f.name}</Go>
			<h1>字符表</h1>
			<TrialBar />
			<div className="spread">
				<span>
					{c}　{hex(c)}　{data ? (data.has(c) ? "已收錄" : "缺字") : "尚未檢測"}
				</span>
				<CopyButton value={c} />
				{text && <button onClick={() => set({ text: "" })}>全部字元</button>}
				<Go to={"/fonts/" + f.id + "#check"}>缺字反查 ↗</Go>
			</div>
			{isError ? (
				<button onClick={() => refetch()}>載入失敗，重試</button>
			) : (
				<div className="letters">
					{letters.slice(0, n).map(v => (
						<button key={v} onClick={() => choose(v)} title={v + " " + hex(v)}>
							<Sample f={f} text={v} size={36} />
							<small>{hex(v)}</small>
						</button>
					))}
				</div>
			)}
			{letters.length > n && (
				<button className="pill" onClick={() => more(n + 100)}>
					再看 100 字
				</button>
			)}
		</div>
	);
}

function SectionNav() {
	const [active, set] = useState(""),
		bar = useRef<HTMLElement>(null);
	useEffect(() => {
		const nodes = sections.map(([id]) => document.getElementById(id)!);
		function update() {
			let current = "";
			for (const node of nodes) {
				if (node.getBoundingClientRect().top > innerHeight * 0.33) break;
				current = node.id;
			}
			set(current);
		}
		update();
		window.addEventListener("scroll", update, { passive: true });
		return () => window.removeEventListener("scroll", update);
	}, []);
	useEffect(() => {
		const el = bar.current,
			tab = el?.querySelector<HTMLElement>("[aria-current]");
		if (el && tab) el.scrollTo({ left: tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
	}, [active]);
	return (
		<nav ref={bar} className="bookNav" aria-label="字型內容">
			{sections.map(([id, label]) => (
				<a aria-current={active === id ? "location" : undefined} key={id} href={"#" + id}>
					{label}
				</a>
			))}
		</nav>
	);
}
