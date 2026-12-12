import { authors, family, font, fonts, published, useDemo } from "@emfont/catalog";
import { Go, Head, Row } from "@emfont/ui";
import { useState } from "react";
import { useLocation, useParams } from "react-router";
import Missing from "../not-found";
import { useViewParams } from "../useViewParams";
import "./community.css";
export function loader({ params }: { params: { slug?: string } }) {
	if (params.slug && !authors.some(a => a.slug === params.slug)) throw new Response(null, { status: 404 });
	return null;
}
export function ErrorBoundary() {
	return <Missing />;
}
export default function Community() {
	const { slug, id } = useParams(),
		path = useLocation().pathname,
		[q, set] = useViewParams(),
		{ posts } = useDemo(),
		[proposal, pick] = useState(""),
		[sent, confirm] = useState(false);
	const examples = published(posts);
	if (path.startsWith("/authors")) {
		if (!slug)
			return (
				<>
					<Head title="字型作者" />
					{authors.map(a => (
						<Row
							to={"/authors/" + a.slug}
							key={a.slug}
							title={a.author}
							meta={fonts
								.filter(f => f.slug === a.slug)
								.map(x => x.name)
								.join("、")}
						>
							<span className="text-5xl" style={{ fontFamily: family(a) }}>
								永
							</span>
						</Row>
					))}
				</>
			);
		const a = authors.find(a => a.slug === slug)!,
			set = fonts.filter(f => f.slug === slug),
			works = examples.filter(x => set.some(f => x.font === f.id || x.images?.some(im => im.tag === f.id)));
		return (
			<>
				<Head title={a.author} sub="字型作者">
					<Go to={path + "/claim"} className="pill">
						認領作者頁 ↗
					</Go>
				</Head>
				{set.map(f => (
					<Row to={"/fonts/" + f.id} title={f.name} meta={f.kind} key={f.id}>
						<span className="text-4xl" style={{ fontFamily: family(f) }}>
							字
						</span>
					</Row>
				))}
				<h2 className="mt-20 mb-10">使用案例</h2>
				{works.length ? works.map(x => <Row key={x.id} to={"/in-use/" + x.id} title={x.title} />) : <Go to="/in-use/submit">還沒有案例，投稿第一件 ↗</Go>}
			</>
		);
	}
	if (id) {
		const x = examples.find(p => p.id === id);
		if (!x) return <Missing />;
		const f = font(x.font);
		return (
			<>
				<Head title={x.title} sub={"字裡行間咖啡館 · " + x.kind + "示意"}>
					<Go to="/in-use">全部案例 ↗</Go>
				</Head>
				<div className="works-detail">
					<div className="stack">
						{x.images?.map((im, i) => (
							<figure key={i} className="relative">
								<img src={im.src} alt={x.title + " 圖 " + (i + 1)} />
								<span className="tag" style={{ left: im.x + "%", top: im.y + "%" }}>
									{font(im.tag)?.name || "待辨識"}
								</span>
							</figure>
						)) ?? <img src={"/cafe/preview/" + x.image + ".jpg"} alt={x.title} />}
					</div>
					<div className="stack">
						<p>{x.note}</p>
						{f ? (
							<>
								<Go style={{ fontFamily: family(f) }} className="text-4xl" to={"/fonts/" + f.id}>
									{f.name} ↗
								</Go>
								<Go to={"/authors/" + f.slug}>{f.author} ↗</Go>
							</>
						) : (
							<>
								<h2>你認得這套字嗎？</h2>
								<select
									value={proposal}
									onChange={e => {
										pick(e.target.value);
										confirm(false);
									}}
								>
									<option value="">選擇可能的字型</option>
									{fonts.map(a => (
										<option key={a.id}>{a.name}</option>
									))}
								</select>
								<button className="pill" disabled={!proposal || sent} onClick={() => confirm(true)}>
									{sent ? "已記下建議（示意）" : "提出建議"}
								</button>
							</>
						)}
						<Go to="/in-use/submit">分享你的作品 ↗</Go>
					</div>
				</div>
			</>
		);
	}
	const unknown = q.has("unknown"),
		list = q.has("list");
	const toggle = (key: string) => {
		const next = new URLSearchParams(q);
		if (next.has(key)) next.delete(key);
		else next.set(key, "1");
		set(next, { viewTransition: true, preventScrollReset: true });
	};
	return (
		<>
			<Head title="使用案例">
				<Go to="/in-use/submit" className="pill ink">
					投稿案例 ↗
				</Go>
			</Head>
			<div className="spread mb-8">
				<div className="line">
					<button className="pill" aria-pressed={!unknown} onClick={() => unknown && toggle("unknown")}>
						全部作品
					</button>
					<button className="pill" aria-pressed={unknown} onClick={() => toggle("unknown")}>
						待辨識
					</button>
				</div>
				<button onClick={() => toggle("list")}>{list ? "切換網格" : "切換索引"}</button>
			</div>
			<div className={list ? "" : "works"}>
				{examples
					.filter(x => !unknown || !x.font)
					.map((x, i) =>
						list ? (
							<Row key={x.id} to={"/in-use/" + x.id} title={x.title} meta={font(x.font)?.name || "待辨識"} />
						) : (
							<Go key={x.id} to={"/in-use/" + x.id}>
								<figure>
									<img src={x.images?.[0]?.src || "/cafe/preview/" + x.image + ".jpg"} alt={x.title} />
								</figure>
								<div className="spread mt-5">
									<h2>{x.title}</h2>
									<small>{font(x.font)?.name || "待辨識"}</small>
								</div>
							</Go>
						)
					)}
			</div>
			<p className="muted mt-12">字裡行間為虛構咖啡館，案例用於展示選字流程。</p>
		</>
	);
}
