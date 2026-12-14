import { marked } from "marked";

// Only reviewed posts in this repository may contain embedded HTML.
const posts = import.meta.glob<string>("./posts/*.md", { query: "?raw", import: "default" });

export async function renderStory(slug: string) {
	const read = posts[`./posts/${slug}.md`];
	if (!read) throw new Error(`Missing Markdown for blog post ${slug}`);
	return marked.parse(await read(), { async: false });
}
