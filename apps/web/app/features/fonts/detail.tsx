import { css, family, font, published, useDemo, weights, type Font } from "@emfont/catalog";
import { CopyButton, Go, Row } from "@emfont/ui";
import { useState } from "react";
import { useLocation, useParams } from "react-router";
import Missing from "../not-found";
import { trial } from "../state";
import { Actions, Sample, Share, TrialBar, Weight, hex, missing, useMap } from "./common";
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
function Book({ f }: { f: Font }) {
	const { text, size } = trial(),
		[w, set] = useState(400),
		[fallback, toggle] = useState(false),
		{ data, isError } = useMap(f),
		lost = missing(data, text);
	const { posts, edits } = useDemo(),
		examples = published(posts).filter(p => p.font === f.id || p.images?.some(img => img.tag === f.id));
	const versions = posts.filter(p => p.type === "版本" && p.target === f.id && p.state === "已公開");
	return (
		<>
			<div className="spread mt-12">
				<Go to="/fonts">← 探索字型</Go>
				<Actions f={f} />
			</div>
			<div className="book">
				<div className="stack">
					<small>
						{f.id}　／　{f.kind}
					</small>
					<h1 style={{ fontFamily: family(f) }}>{f.name}</h1>
					<Go to={"/authors/" + f.slug}>{f.author} ↗</Go>
					<p>{edits[f.id] || f.note}</p>
					<div className="line">
						<a className="pill ink" href={f.repo}>
							取得字型 ↗
						</a>
						<Go to={"/fonts/" + f.id + "/glyphs"}>字符表 ↗</Go>
					</div>
				</div>
				<div className="wall" style={{ fontFamily: family(f), fontWeight: w, viewTransitionName: "type-" + f.id }}>
					{[..."字裡行間春日永臺"].map(c => (
						<span key={c}>{c}</span>
					))}
				</div>
			</div>
			<div className="stickyNav spread">
				<div className="line">
					{["試排", "授權", "怎麼用", "版本"].map((name, i) => (
						<a key={name} href={"#" + ["try", "license", "use", "versions"][i]}>
							{name}
						</a>
					))}
				</div>
				<CopyButton label="複製 CSS" value={css(f, w)} />
			</div>
			<section id="try" className="stack py-14">
				<div className="spread">
					<h2>試排</h2>
					<Weight f={f} w={w} set={set} />
				</div>
				<TrialBar />
				<Sample f={f} w={w} size={size} text={text || "字裡行間，今天也要好好吃飯。"} substitute={fallback} />
				<div className="line">
					{lost?.length ? (
						<>
							<span>缺字　{lost.map(c => c + " " + hex(c)).join("、")}</span>
							<button onClick={() => toggle(!fallback)}>{fallback ? "標出缺字" : "切換補字"}</button>
						</>
					) : (
						<small>{isError ? "字表載入失敗" : !data ? "尚未檢測" : text ? "本段沒有缺字" : f.count + " 個碼位"}</small>
					)}
					<Go to="/tools/check">缺字反查 ↗</Go>
					<Go to={"/tools/size?font=" + f.id}>測量大小 ↗</Go>
					<Share />
				</div>
			</section>
			<section className="chapter" id="license">
				<h2>授權</h2>
				<div className="stack">
					<p>
						{f.name}　v{f.version}
						<br />
						SIL Open Font License 1.1
					</p>
					<div className="line">
						<a href={"/type/" + f.id + "-OFL.txt"} target="_blank" rel="noreferrer">
							閱讀授權原文 ↗
						</a>
						<a href={f.repo}>原始專案 ↗</a>
						<CopyButton label="複製授權連結" value={(typeof window === "undefined" ? "" : location.href.split(/[?#]/)[0]) + "#license"} />
					</div>
				</div>
			</section>
			<section className="chapter" id="use">
				<h2>怎麼用</h2>
				<div className="stack">
					<Weight f={f} w={w} set={set} />
					<pre>{css(f, w)}</pre>
					<Go to={"/docs/react?font=" + f.id + "&weight=" + w}>在 React 中使用 ↗</Go>
				</div>
			</section>
			<section className="chapter" id="versions">
				<h2>版本紀錄</h2>
				<div>
					{versions.map(v => (
						<p key={v.id}>{v.title} · 模擬發布</p>
					))}
					<p>
						v{f.version}　／　{weights(f)}　／　{(f.size / 1e6).toFixed(2)} MB
					</p>
					<small>本機展示版本，字表以本次 WOFF2 為準。</small>
				</div>
			</section>
			<section className="chapter">
				<h2>使用案例</h2>
				<div className="stack">
					{examples.map(x => (
						<Row key={x.id} title={x.title} to={"/in-use/" + x.id} />
					))}
					<Go to={"/in-use/submit?font=" + f.id}>投稿使用案例 ↗</Go>
				</div>
			</section>
		</>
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
				<Go to="/tools/check">缺字反查 ↗</Go>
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
