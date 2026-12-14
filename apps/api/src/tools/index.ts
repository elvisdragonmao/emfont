import type { Hono } from "hono";
import type { Bindings } from "../bindings";
import { InvalidDestination, publicWeb, readBytes, SizeLimit, validateURL } from "./network";

const MIB = 1024 * 1024;
const CSS_LIMIT = 192 * 1024;
const MAX_STYLES = 18;
const MAX_STYLESHEETS = 6;
const attributes = new Set(["class", "id", "style", "lang", "dir", "role", "alt", "width", "height", "colspan", "rowspan", "hidden", "open", "data-theme"]);
// Preserve layout elements. Active and custom elements are removed entirely.
const elements = new Set(
	"html head body main header nav article aside footer section address h1 h2 h3 h4 h5 h6 hgroup p div figure figcaption hr pre blockquote ol ul menu li dl dt dd a em strong small s cite q dfn abbr ruby rt rp data time code var samp kbd sub sup i b u mark bdi bdo span br wbr img table caption colgroup col tbody thead tfoot tr td th details summary form fieldset legend label".split(
		" "
	)
);

type Source = { text: string; media: string; href?: string };

async function preview(raw: string, signal: AbortSignal) {
	const read = publicWeb(signal);
	const input = raw.trim().replace(/^\/\//, "");
	if (!input) throw new InvalidDestination();
	const explicit = /^[a-z][a-z0-9+.-]*:\/\//i.test(input);
	const initial = validateURL(explicit ? input : "https://" + input);
	let page: Awaited<ReturnType<typeof read>>;
	try {
		page = await read(initial, "text/html", MIB, 5000);
	} catch (error) {
		if (explicit || error instanceof InvalidDestination || error instanceof SizeLimit || signal.aborted) throw error;
		const fallback = new URL(initial);
		fallback.protocol = "http:";
		page = await read(fallback, "text/html", MIB, 5000);
	}

	const sources: Source[] = [];
	let base: string | undefined;
	let style: Source | undefined;
	let partial = false;
	const response = new HTMLRewriter()
		.on("base[href]", {
			element: node => {
				base ??= node.getAttribute("href") ?? undefined;
			}
		})
		.on("link[rel][href]", {
			element(node) {
				if (!node.getAttribute("rel")?.toLowerCase().split(/\s+/).includes("stylesheet")) return;
				if (sources.length >= MAX_STYLES) {
					partial = true;
					return;
				}
				sources.push({ text: "", href: node.getAttribute("href")!, media: node.getAttribute("media") ?? "" });
			}
		})
		.on("style", {
			element(node) {
				if (sources.length >= MAX_STYLES) {
					partial = true;
					style = undefined;
				} else {
					style = { text: "", media: node.getAttribute("media") ?? "" };
					sources.push(style);
				}
			},
			text(chunk) {
				if (style && style.text.length < CSS_LIMIT) style.text += chunk.text.slice(0, CSS_LIMIT - style.text.length);
				if (style?.text.length === CSS_LIMIT) partial = true;
				if (chunk.lastInTextNode) style = undefined;
			}
		})
		.on("*", {
			element(node) {
				if (!elements.has(node.tagName)) {
					node.remove();
					return;
				}
				const entries = Array.from(node.attributes as unknown as Iterable<[string, string]>);
				for (const [name] of entries) if (!attributes.has(name)) node.removeAttribute(name);
			}
		})
		.transform(new Response(page.text, { headers: { "content-type": "text/html; charset=utf-8" } }));
	const html = await response.text();
	let styleBase = page.url;
	if (base) {
		try {
			styleBase = validateURL(base, page.url);
		} catch {
			partial = true;
		}
	}

	const fetched = new Map<string, Promise<string>>();
	for (const source of sources) {
		if (source.href === undefined) continue;
		try {
			const url = validateURL(source.href, styleBase);
			if (!fetched.has(url.href) && fetched.size < MAX_STYLESHEETS) {
				const task = read(url, "text/css", CSS_LIMIT, 4500)
					.then(result => result.text)
					.catch(() => {
						partial = true;
						return "";
					});
				fetched.set(url.href, task);
			}
			if (!fetched.has(url.href)) {
				partial = true;
				continue;
			}
			source.text = await fetched.get(url.href)!;
		} catch {
			partial = true;
		}
	}
	const styles = sources
		.filter(({ text }) => text)
		.map(({ text, media }) => {
			if (/@import\b/i.test(text)) partial = true;
			return { text, media };
		});
	return { url: page.url.href, html, styles, partial };
}

export function registerTools(app: Hono<{ Bindings: Bindings }>) {
	app.post("/api/tools/analyze", async c => {
		c.header("Cache-Control", "no-store");
		if (c.req.header("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
			return c.json({ message: "請提供要分析的網頁網址。" }, 415);
		}
		let url: string;
		try {
			const input = JSON.parse(new TextDecoder().decode(await readBytes(c.req.raw.body, 4096)));
			if (typeof input?.url !== "string" || input.url.length > 2048) throw new Error("Invalid URL");
			url = input.url;
		} catch {
			return c.json({ message: "請提供有效的網頁網址。" }, 400);
		}
		try {
			return c.json(await preview(url, AbortSignal.any([c.req.raw.signal, AbortSignal.timeout(14000)])));
		} catch (error) {
			if (error instanceof InvalidDestination) return c.json({ message: "請輸入可公開存取的 HTTP 或 HTTPS 網頁網址。" }, 400);
			if (error instanceof SizeLimit) return c.json({ message: "這個網頁超過 1 MB 的分析上限。" }, 413);
			return c.json({ message: "無法讀取這個網頁。請確認網址正確，並能公開開啟。" }, 422);
		}
	});
}
