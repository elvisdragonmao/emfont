import { css, font, fonts, regularWeight } from "@emfont/catalog";
import { CopyButton, Go, Head, Row } from "@emfont/ui";
import { useLoaderData, useLocation, useParams } from "react-router";
import Missing from "../not-found";
import { useViewParams } from "../useViewParams";
import { Article, StoryIndex } from "./article";
import { guides, privacySections, stories } from "./content";
import { PageCopy } from "./copy";
import { renderStory } from "./posts.server";
import { Status } from "./status";
export async function loader({ params, request }: { params: { slug?: string }; request: Request }) {
	if (!params.slug) return null;
	if (new URL(request.url).pathname.startsWith("/docs")) {
		if (!guides.some(g => g[0] === params.slug)) throw new Response(null, { status: 404 });
		return null;
	}
	const story = stories.find(s => s.slug === params.slug);
	if (!story) throw new Response(null, { status: 404 });
	return { story, html: await renderStory(story.slug) };
}
export function ErrorBoundary() {
	return <Missing />;
}
export default function Guide() {
	const post = useLoaderData<typeof loader>();
	const { pathname } = useLocation(),
		{ slug } = useParams(),
		[q] = useViewParams(),
		docs = pathname.startsWith("/docs");
	const f = font(q.get("font")) ?? font("GenYoGothicTW") ?? fonts[0],
		w = f.available.find(v => v === Number(q.get("weight"))) ?? regularWeight(f);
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
	if (!slug) {
		const filter = q.get("category");
		const category = filter === "更新公告" ? filter : filter === "字裡行間" || filter === "選字筆記" ? "字裡行間" : null;
		return (
			<>
				<Head title="部落格">
					<div className="line">
						{["全部文章", "字裡行間", "更新公告"].map(c => (
							<Go key={c} className={"pill " + ((category || "全部文章") === c ? "ink" : "")} to={c === "全部文章" ? "/blog" : "/blog?category=" + c}>
								{c}
							</Go>
						))}
					</div>
				</Head>
				<StoryIndex category={category} />
			</>
		);
	}
	return post ? <Article {...post} /> : <Missing />;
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
		loading: ["預先分包", "下載與快取"],
		react: ["設定樣式", "套用元件"],
		api: ["CSS 樣式網址", "公開資料與下載"],
		privacy: ["試排與分享", "帳號資料"]
	};
	const [a, b] = headings[slug || ""] || [];
	const reactExample = 'import "./style.css"\n\nexport function Title() {\n  return <h1 className="title">字裡行間</h1>\n}';
	const extra = slug === "privacy" ? privacySections : [];
	const apiExample = `curl --fail https://emfont.com/api/fonts/${f.id}
curl --fail --location --remote-name --remote-header-name https://emfont.com/download/${f.id}`;
	const markdown = slug
		? [
				"# " + title,
				sub,
				"## " + a,
				p1,
				code && "~~~css\n" + code + "\n~~~",
				"## " + b,
				slug === "react" && "~~~tsx\n" + reactExample + "\n~~~",
				p2,
				slug === "api" && "~~~sh\n" + apiExample + "\n~~~",
				...extra.map(([, title, body]) => "## " + title + "\n\n" + body)
			]
				.filter(Boolean)
				.join("\n\n")
		: [
				"# 使用文件",
				"選好字型後，從一行 CSS 開始。",
				...groups.map(
					([group, start, end]) =>
						"## " +
						group +
						"\n\n" +
						guides
							.slice(start, end)
							.map(([key, title, sub]) => "- [" + title + "](/docs/" + key + ")　" + sub)
							.join("\n")
				)
			].join("\n\n");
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
			<details key={"toc-" + slug} className="docMobile">
				<summary>文件目錄</summary>
				{contents}
			</details>
			<article key={slug} className="stack localChange">
				<div className="spread">
					<small>{slug ? "使用文件　／　" + groups.find(([, start, end]) => i >= start && i < end)?.[0] : "文件目錄"}</small>
					<PageCopy markdown={markdown} />
				</div>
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
						{slug === "react" && <pre>{reactExample}</pre>}
						<p>{p2}</p>
						{slug === "api" && (
							<>
								<CopyButton label="複製指令" value={apiExample} />
								<pre>{apiExample}</pre>
							</>
						)}
						{extra.map(([id, title, body]) => (
							<section key={id} className="stack">
								<h2 id={id}>{title}</h2>
								<p>{body}</p>
								{id === "storage" && <Go to="/settings">帳號設定 ↗</Go>}
								{id === "contact" && <Go to="/about#contact">聯絡團隊 ↗</Go>}
							</section>
						))}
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
				<a className="pill self-start mt-6" href="https://github.com/elvisdragonmao/emfont/edit/refactor/cloudflare/apps/web/app/features/guide/content.ts" target="_blank" rel="noreferrer">
					在 GitHub 編輯 ↗
				</a>
			</article>
			<aside>
				{slug && (
					<div>
						<b>本頁內容</b>
						<a href="#intro">{a}</a>
						<a href="#next">{b}</a>
						{extra.map(([id, title]) => (
							<a key={id} href={"#" + id}>
								{title}
							</a>
						))}
					</div>
				)}
				<div>
					<Go to="/status#selftest">字型自我測試 ↗</Go>
				</div>
			</aside>
		</div>
	);
}
