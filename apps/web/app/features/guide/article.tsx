import { Go } from "@emfont/ui";
import { CodeBlock } from "../code-block";
import { stories, type Story } from "./content";
import type { StoryBlock } from "./posts.server";
import "./reading.css";

export function StoryIndex({ category }: { category: Story["category"] | null }) {
	const entries = stories.filter(s => !category || s.category === category);
	if (!entries.length)
		return (
			<p className="blogEmpty">
				目前還沒有{category}。
				<Go className="underline" to="/blog">
					看所有文章 ↗
				</Go>
			</p>
		);
	const updates = category === "更新公告";
	return (
		<div className={updates ? "updates localChange" : "stories localChange"} key={category}>
			{entries.map(({ slug, title, lead, category, date, cover }) => (
				<Go key={slug} className={updates ? "updateRow" : "storyCard"} to={"/blog/" + slug}>
					<div className="cover">
						<img src={cover} alt="" />
					</div>
					<div>
						<small>
							{category}　<time dateTime={date}>{date.replaceAll("-", ".")}</time>
						</small>
						<h2>{title}</h2>
						<p>{lead}</p>
						{!updates && <b>閱讀文章 ↗</b>}
					</div>
					{updates && <span aria-hidden>↗</span>}
				</Go>
			))}
		</div>
	);
}
export function Article({ story, blocks }: { story: Story; blocks: StoryBlock[] }) {
	const updates = story.category === "更新公告";
	const related = stories.filter(s => s.slug !== story.slug).slice(0, 2);
	return (
		<article className="journal">
			<div className="spread">
				<Go to={updates ? "/blog?category=更新公告" : "/blog"}>← {updates ? "更新公告" : "部落格"}</Go>
				<small>
					{story.category}　<time dateTime={story.date}>{story.date.replaceAll("-", ".")}</time>
				</small>
			</div>
			<h1>{story.title}</h1>
			<p className="lede">{story.lead}</p>
			{blocks.map((block, i) =>
				"html" in block ? <div key={i} className="reading" dangerouslySetInnerHTML={{ __html: block.html }} /> : <CodeBlock key={i} code={block.code} language={block.language} />
			)}
			<div className="nextReads">
				<h2>延伸閱讀</h2>
				{related.map(s => (
					<Go className="spread" key={s.slug} to={"/blog/" + s.slug}>
						{s.title}
						<span>↗</span>
					</Go>
				))}
				<Go className="spread" to="/docs/loading">
					字型如何載入<span>↗</span>
				</Go>
				<Go className="pill" to="/blog">
					所有文章 →
				</Go>
			</div>
		</article>
	);
}
