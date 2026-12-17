import { marked } from "marked";

// Only reviewed posts in this repository may contain embedded HTML.
const posts = import.meta.glob<string>("./posts/*.md", { query: "?raw", import: "default" });
export type StoryBlock = { html: string } | { code: string; language: string };

export async function renderStory(slug: string) {
	const read = posts[`./posts/${slug}.md`];
	if (!read) throw new Error(`Missing Markdown for blog post ${slug}`);
	const tokens = marked.lexer(await read());
	const blocks: StoryBlock[] = [];
	let start = 0;
	for (const [index, token] of tokens.entries()) {
		if (token.type !== "code") continue;
		if (index > start) blocks.push({ html: marked.parser(tokens.slice(start, index)) });
		blocks.push({ code: token.text, language: token.lang?.split(/\s+/)[0] ?? "" });
		start = index + 1;
	}
	if (start < tokens.length) blocks.push({ html: marked.parser(tokens.slice(start)) });
	return blocks;
}
