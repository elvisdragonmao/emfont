import { authors, family, font, fonts, published, useDemo } from "@emfont/catalog";
import { Go, Head, Row } from "@emfont/ui";
import { List, Plus, SquaresFour } from "@phosphor-icons/react";
import { useState } from "react";
import { useLocation, useParams } from "react-router";
import Missing from "../not-found";
import { useViewParams } from "../useViewParams";
import { Author, conversations, ExploreNav, Gallery, Print, Save, type Work } from "./gallery";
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
		{ posts, bookmarks } = useDemo(),
		all = published(posts);
	if (path.startsWith("/designer")) {
		const a = authors.find(x => x.slug === slug),
			set = a ? fonts.filter(f => f.slug === slug) : authors;
		return (
			<>
				<Head title={a?.author || "設計師"}>
					{a ? (
						<Go to={path + "/claim"} className="pill">
							認領作者頁 ↗
						</Go>
					) : (
						<ExploreNav current="/designer" />
					)}
				</Head>
				{a && <Author f={a} />}
				<div className="designers">
					{set.map((f, i) => (
						<Go key={f.id} to={a ? "/fonts/" + f.id : "/designer/" + f.slug}>
							<span style={{ fontFamily: family(f) }}>{Array.from("風光林水日和春雨山")[i]}永</span>
							<b>{a ? f.name : f.author}</b>
							<small>
								{a
									? f.kind
									: fonts
											.filter(x => x.slug === f.slug)
											.map(x => x.name)
											.join("、")}
							</small>
						</Go>
					))}
				</div>
				{a && (
					<>
						<h2 className="mb-8">相關作品</h2>
						<Gallery items={all.filter(x => set.some(f => x.font === f.id || x.images?.some(im => im.tag === f.id)))} />
					</>
				)}
			</>
		);
	}
	if (id) {
		const x = all.find(w => w.id === id);
		return x ? <Post key={id} x={x} all={all} /> : <Missing />;
	}
	const filter = q.get("filter") || (q.has("unknown") ? "待辨識" : "全部"),
		list = q.has("list");
	const items = all.filter(
		x =>
			filter === "全部" ||
			(filter === "已收藏"
				? bookmarks.includes(x.id)
				: filter === "待辨識"
					? !x.font || x.images?.some(i => !i.tag)
					: filter === "包裝與品牌"
						? /包裝|識別|招牌/.test(x.kind)
						: filter === "海報"
							? x.kind.includes("海報")
							: /書籍|攝影|指南|明信片/.test(x.kind))
	);
	function view(tag: string, index: boolean) {
		set({ ...(tag === "全部" ? {} : { filter: tag }), ...(index ? { list: "1" } : {}) }, { preventScrollReset: true, viewTransition: true });
	}
	return (
		<>
			<h1 className="sr-only">設計作品</h1>
			<div className="spread gallery-head">
				<ExploreNav current="/explore" />
				<Go className="pill ink" to="/explore/submit">
					<Plus />
					投稿作品
				</Go>
			</div>
			<div className="spread pin-tabs">
				<div>
					{["全部", "海報", "包裝與品牌", "出版與攝影", "待辨識", "已收藏"].map(t => (
						<button key={t} aria-pressed={filter === t} onClick={() => view(t, list)}>
							{t}
						</button>
					))}
				</div>
				<button onClick={() => view(filter, !list)} aria-label={list ? "作品網格" : "文字索引"}>
					{list ? <SquaresFour size={23} /> : <List size={23} />}
				</button>
			</div>
			{items.length === 0 ? (
				<p className="surface">還沒有收藏。點作品旁的書籤，把喜歡的靈感留在這裡。</p>
			) : list ? (
				items.map(x => <Row to={"/explore/" + x.id} key={x.id} title={x.title} meta={font(x.font)?.name || "待辨識"} />)
			) : (
				<Gallery items={items} />
			)}
			<p className="muted my-10">原型作品採用 AI 情境圖、字型排版與咖啡館插畫。收藏及留言儲存在這台裝置。</p>
		</>
	);
}
function Post({ x, all }: { x: Work; all: Work[] }) {
	const { comments, member, avatar, save } = useDemo(),
		[msg, write] = useState(""),
		thread = comments[x.id] || conversations[x.id] || [],
		tags = [...new Set(x.images?.map(i => i.tag) || [x.font])];
	return (
		<>
			<Go className="block my-6" to="/explore">
				← 設計作品
			</Go>
			<div className="works-detail">
				<div className="stack" style={{ viewTransitionName: "work-" + x.id }}>
					{x.images?.map((im, i) => (
						<figure key={i} className="relative">
							<img className="w-full" src={im.src} alt={x.title + " 圖 " + (i + 1)} />
							<span className="tag" style={{ left: im.x + "%", top: im.y + "%" }}>
								{font(im.tag)?.name || "待辨識"}
							</span>
						</figure>
					)) ?? <Print x={x} />}
				</div>
				<div className="stack surface">
					<div className="spread">
						<small>
							{x.kind}
							{x.image && " · 示意作品"}
						</small>
						<Save id={x.id} />
					</div>
					<h1>{x.title}</h1>
					<p>{x.note}</p>
					{tags.map(id => {
						const f = font(id);
						return f ? (
							<div key={id} className="stack">
								<Go style={{ fontFamily: family(f) }} className="text-3xl" to={"/fonts/" + id}>
									{f.name} ↗
								</Go>
								<Author f={f} />
							</div>
						) : (
							<select key={id} aria-label="建議字型" value="" onChange={e => write("我覺得這套字可能是「" + e.target.value + "」。")}>
								<option value="">你認得這套字嗎？</option>
								{fonts.map(a => (
									<option key={a.id}>{a.name}</option>
								))}
							</select>
						);
					})}
					<h3 id="comments">留言 · {thread.length}</h3>
					{thread.map((m, i) => (
						<div className="comment" key={i}>
							{m.avatar ? <img className="size-8 rounded-full" src={m.avatar} alt="" /> : <span className="commentAvatar">{m.name[0]}</span>}
							<b>{m.name}</b>
							<span>{m.body}</span>
						</div>
					))}
					<form
						className="line"
						onSubmit={e => {
							e.preventDefault();
							if (!msg.trim()) return;
							save({ comments: { ...comments, [x.id]: [...thread, { name: member || "訪客", body: msg.trim(), avatar }] } });
							write("");
						}}
					>
						<input className="flex-1" maxLength={400} placeholder="分享你的想法…" aria-label="留言" value={msg} onChange={e => write(e.target.value)} />
						<button disabled={!msg.trim()} className="pill ink">
							送出
						</button>
					</form>
					<small>示範留言只在這台裝置上顯示。</small>
				</div>
			</div>
			<h2 className="mt-16 mb-8">更多靈感</h2>
			<Gallery items={all.filter(a => a.id !== x.id).slice(0, 8)} />
		</>
	);
}
