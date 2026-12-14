import { authors, family, font, fonts, published, useDemo } from "@emfont/catalog";
import { Go, Head } from "@emfont/ui";
import { Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { useLocation, useParams } from "react-router";
import { GithubLink } from "../github";
import Missing from "../not-found";
import { useViewParams } from "../useViewParams";
import { Author, bio, conversations, Gallery, Print, Save, type Work } from "./gallery";
// Editorial fixtures only. Replace with the published project creator ID.
const designerCredits: Record<string, string[]> = {
	"but-ko": ["oolong", "river", "rain", "ridge", "dawn"],
	noto: ["forest", "tide", "salt", "press"],
	chiron: ["swing", "autumn", "picnic"],
	justfont: ["drop", "light"],
	lxgw: ["paperback", "stone"],
	chenyu: ["noon", "letters"],
	ibm: ["kyoto"],
	boutique: ["grid"],
	fusion: ["pulse"]
};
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
		const a = authors.find(x => x.slug === slug);
		if (!a)
			return (
				<>
					<Head title="設計師" />
					<div className="designers peopleGrid">
						{authors.map(person => {
							const list = fonts
								.filter(x => x.slug === person.slug)
								.map(x => x.name)
								.join("、");
							return (
								<Go key={person.slug} to={"/designer/" + person.slug} style={{ fontFamily: family(person) }}>
									<span className="seal">{person.author[0]}</span>
									<b>{person.author}</b>
									<small title={list}>{list}</small>
								</Go>
							);
						})}
					</div>
				</>
			);
		const made = fonts.filter(f => f.slug === slug);
		// A design credit is independent of the font used by the work.
		const workIds = designerCredits[a.slug] ?? [];
		const portfolio = all.filter(x => workIds.includes(x.id));
		return (
			<>
				<div className="designerHero">
					<div className="seal" style={{ fontFamily: family(a) }}>
						{a.author[0]}
					</div>
					<div>
						<h1 style={{ fontFamily: family(a) }}>{a.author}</h1>
						<p>{bio[a.slug] || a.note}</p>
						<div className="line">
							<GithubLink href={a.repo} />
							<Go to={path + "/claim"}>認領作者頁 ↗</Go>
						</div>
					</div>
				</div>
				<h2>字型作品</h2>
				<div className="designers fontPortfolio">
					{made.map(f => (
						<Go key={f.id} to={"/fonts/" + f.id}>
							<span style={{ fontFamily: family(f) }}>山海</span>
							<b>{f.name}</b>
							<small>{f.kind}</small>
						</Go>
					))}
				</div>
				<h2 className="mb-8">設計作品</h2>
				{portfolio.length ? <Gallery items={portfolio} /> : <p>尚無設計作品。</p>}
			</>
		);
	}
	if (id) {
		const x = all.find(w => w.id === id);
		return x ? <Post key={id} x={x} all={all} /> : <Missing />;
	}
	const filter = q.get("filter") || (q.has("unknown") ? "待辨識" : ""),
		kind = q.get("kind") || "",
		query = q.get("q") || "";
	const items = all.filter(x => {
		const faces = [x.font, ...(x.images?.map(im => im.tag) ?? [])].map(id => font(id));
		if (kind && !faces.some(f => f?.kind === kind)) return false;
		if (![x.title, x.note, x.kind, ...faces.map(f => f?.name)].join(" ").toLowerCase().includes(query.trim().toLowerCase())) return false;
		if (filter === "已收藏") return bookmarks.includes(x.id);
		if (filter === "待辨識") return faces.some(f => !f);
		if (filter === "包裝與品牌") return /包裝|識別|招牌/.test(x.kind);
		if (filter === "海報") return x.kind.includes("海報");
		if (filter === "出版與攝影") return /書籍|攝影|指南|明信片/.test(x.kind);
		return !filter || x.kind === filter;
	});
	function change(key: string, value: string) {
		const next = new URLSearchParams(q);
		if (key === "filter") next.delete("unknown");
		if (value) next.set(key, value);
		else next.delete(key);
		set(next, { preventScrollReset: true, replace: key === "q" });
	}
	return (
		<div className="gallery-head">
			<Head title="設計作品">
				<Go className="pill ink" to="/explore/submit">
					<Plus />
					投稿作品
				</Go>
			</Head>
			<div className="galleryFilters">
				<input type="search" aria-label="搜尋作品" placeholder="搜尋作品或字型" value={query} onChange={e => change("q", e.target.value)} />
				<select aria-label="字型類型" value={kind} onChange={e => change("kind", e.target.value)}>
					<option value="">所有字型類型</option>
					{[...new Set(fonts.map(f => f.kind))].map(k => (
						<option key={k}>{k}</option>
					))}
				</select>
				<select aria-label="作品類型" value={filter} onChange={e => change("filter", e.target.value)}>
					<option value="">所有作品類型</option>
					{["海報", "包裝與品牌", "出版與攝影", "平面設計", "唱片封面", "手寫菜單", "店內公告", "讀者投稿", "待辨識", "已收藏"].map(k => (
						<option key={k}>{k}</option>
					))}
				</select>
			</div>
			<div key={q.toString()} className="localChange">
				{items.length ? (
					<Gallery items={items} />
				) : (
					<div className="empty">
						沒有符合條件的作品
						<button className="pill" onClick={() => set({}, { preventScrollReset: true })}>
							清除篩選
						</button>
					</div>
				)}
			</div>
		</div>
	);
}
function Post({ x, all }: { x: Work; all: Work[] }) {
	const { comments, member, avatar, hash, save } = useDemo(),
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
						<small>{x.kind}</small>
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
					<form
						className="line"
						onSubmit={e => {
							e.preventDefault();
							if (!msg.trim()) return;
							save({
								comments: {
									...comments,
									[x.id]: [...thread, { name: member || "訪客", body: msg.trim(), avatar: member ? avatar || (hash ? "https://gravatar.com/avatar/" + hash + "?s=64&d=mp" : "") : "" }]
								}
							});
							write("");
						}}
					>
						<input className="flex-1" maxLength={400} placeholder="分享你的想法…" aria-label="留言" value={msg} onChange={e => write(e.target.value)} />
						<button disabled={!msg.trim()} className="pill ink">
							送出
						</button>
					</form>
					<div className="thread" key={thread.length}>
						{[...thread].reverse().map((m, i) => (
							<div className="comment" key={i}>
								{m.avatar ? <img className="size-8 rounded-full" src={m.avatar} alt="" /> : <span className="commentAvatar">{m.name[0]}</span>}
								<b>{m.name}</b>
								<span>{m.body}</span>
							</div>
						))}
					</div>
				</div>
			</div>
			<h2 className="mt-16 mb-8">更多靈感</h2>
			<Gallery items={all.filter(a => a.id !== x.id).slice(0, 8)} />
		</>
	);
}
