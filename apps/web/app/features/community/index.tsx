import { authors, family, font, fonts, productionSite, useDemo } from "@emfont/catalog";
import { Dropdown, Go, Head } from "@emfont/ui";
import { Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { useLoaderData, useLocation, useParams, type AppLoadContext, type LoaderFunctionArgs } from "react-router";
import { SelectFont } from "../fonts/select";
import { GithubLink } from "../github";
import Missing from "../not-found";
import { useViewParams } from "../useViewParams";
import { useWork, useWorks, type Work } from "./client";
import { CommentThread } from "./comments";
import { Author, bio, Gallery, Print, Save } from "./gallery";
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
type CommunityContext = AppLoadContext & { community?: { getWork(id: string): Promise<Work | null> } };

export async function loader({ params, context }: LoaderFunctionArgs) {
	if (params.slug && !authors.some(a => a.slug === params.slug)) throw new Response(null, { status: 404 });
	const getWork = (context as CommunityContext).community?.getWork;
	if (!productionSite || !params.id || !getWork) return null;
	const work = await getWork(params.id);
	if (!work) throw new Response(null, { status: 404 });
	return work;
}

export function ErrorBoundary() {
	return <Missing />;
}
export default function Community() {
	const { slug, id } = useParams(),
		path = useLocation().pathname,
		[q, set] = useViewParams(),
		{ bookmarks } = useDemo();
	const initial = useLoaderData<typeof loader>();
	const { works: all, loading, error } = useWorks(undefined, !path.startsWith("/designer") || !productionSite);
	const detail = useWork(id, initial ?? undefined);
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
		const workIds = productionSite ? [] : (designerCredits[a.slug] ?? []);
		const portfolio = all.filter(x => workIds.includes(x.id));
		return (
			<>
				<div className="designerHero">
					<div className="seal" style={{ fontFamily: family(a) }}>
						{a.author[0]}
					</div>
					<div>
						<h1 style={{ fontFamily: family(a) }}>{a.author}</h1>
						<p>{productionSite ? a.note : bio[a.slug] || a.note}</p>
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
							<span style={{ fontFamily: family(f) }}>{f.name}</span>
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
		if (detail.loading)
			return (
				<div className="empty" role="status">
					載入作品中…
				</div>
			);
		if (detail.error)
			return (
				<div className="empty" role="alert">
					{detail.error.message}
				</div>
			);
		const x = productionSite ? detail.work : all.find(w => w.id === id);
		return x ? <Post key={id} x={x} all={all} /> : <Missing />;
	}
	const filter = q.get("filter") || (q.has("unknown") ? "待辨識" : ""),
		kind = q.get("kind") || "",
		query = q.get("q") || "";
	const items = all.filter(x => {
		const face = font(x.font);
		if (kind && face?.kind !== kind) return false;
		if (![x.title, x.note, x.kind, face?.name].join(" ").toLowerCase().includes(query.trim().toLowerCase())) return false;
		if (filter === "已收藏") return bookmarks.includes(x.id);
		if (filter === "待辨識") return !face;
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
				<Dropdown label="字型類型" value={kind} onChange={v => change("kind", v)} options={[{ value: "", label: "所有字型類型" }, ...new Set(fonts.map(f => f.kind))]} />
				<Dropdown
					label="作品類型"
					value={filter}
					onChange={v => change("filter", v)}
					options={[{ value: "", label: "所有作品類型" }, "海報", "包裝與品牌", "出版與攝影", "平面設計", "唱片封面", "手寫菜單", "店內公告", "讀者投稿", "待辨識", "已收藏"]}
				/>
			</div>
			<div key={q.toString()} className="localChange">
				{error ? (
					<div className="empty" role="alert">
						{error.message}
					</div>
				) : loading ? (
					<div className="empty" role="status">
						載入作品中…
					</div>
				) : items.length ? (
					<Gallery items={items} />
				) : !all.length && !filter && !kind && !query ? (
					<div className="empty">
						<p>還沒有公開的設計作品。</p>
						<Go to="/explore/submit" className="pill">
							投稿作品
						</Go>
					</div>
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
	const [suggestion, suggest] = useState<{ body: string }>();
	const f = font(x.font);
	const related = all.filter(a => a.id !== x.id).slice(0, 8);
	return (
		<>
			<Go className="block my-6" to="/explore">
				← 設計作品
			</Go>
			<div className="works-detail">
				<div className="stack" style={{ viewTransitionName: "work-" + x.id }}>
					{x.photo ? (
						<figure className="relative">
							<img className="w-full" src={x.photo.src} alt={x.title} />
							<span className="tag" style={{ left: x.photo.x + "%", top: x.photo.y + "%" }}>
								{f?.name || "待辨識"}
							</span>
						</figure>
					) : (
						<Print x={x} />
					)}
				</div>
				<div className="stack surface">
					<div className="spread">
						<small>{x.kind}</small>
						<Save id={x.id} />
					</div>
					<h1>{x.title}</h1>
					<p className="whitespace-pre-wrap">{x.note}</p>
					{x.author && <p className="muted">投稿者　{x.author}</p>}
					{f ? (
						<div className="stack">
							<Go style={{ fontFamily: family(f) }} className="text-3xl" to={"/fonts/" + f.id}>
								{f.name} ↗
							</Go>
							<Author f={f} />
						</div>
					) : (
						<SelectFont
							label="建議字型"
							placeholder="你認得這套字嗎？"
							value=""
							change={id => {
								const face = font(id);
								if (face) suggest({ body: "我覺得這套字可能是「" + face.name + "」。" });
							}}
						/>
					)}
					<CommentThread kind="work" id={x.id} suggestion={suggestion} />
				</div>
			</div>
			{!!related.length && (
				<>
					<h2 className="mt-16 mb-8">更多靈感</h2>
					<Gallery items={related} />
				</>
			)}
		</>
	);
}
