import { font, fontStylesheet, regularWeight } from "@emfont/catalog";
import { useEffect, useRef, useState } from "react";
import { SelectFont } from "../fonts/select";

type Preview = {
	url: string;
	html: string;
	styles: { text: string; media: string }[];
	partial: boolean;
};

function stripFontFaces(rules: CSSRuleList, remove: (index: number) => void) {
	for (let i = rules.length - 1; i >= 0; i--) {
		const rule = rules[i];
		if (rule instanceof CSSFontFaceRule) remove(i);
		else if (rule instanceof CSSGroupingRule) stripFontFaces(rule.cssRules, index => rule.deleteRule(index));
	}
}

function previewDocument(result: Preview) {
	const element = document.createElement("template");
	const policy = document.createElement("meta");
	policy.httpEquiv = "Content-Security-Policy";
	policy.content = ["default-src 'none'", "style-src 'unsafe-inline'", "font-src " + location.origin + "/fonts/", "base-uri 'none'", "form-action 'none'"].join("; ");
	element.content.append(policy);
	for (const { text, media } of result.styles) {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(text);
		stripFontFaces(sheet.cssRules, index => sheet.deleteRule(index));
		const style = document.createElement("style");
		style.media = media;
		style.textContent = Array.from(sheet.cssRules, rule => rule.cssText)
			.join("\n")
			.replace(/<\/style/gi, "\\3c /style");
		element.content.append(style);
	}
	const style = document.createElement("style");
	style.textContent = "*{animation:none!important;transition:none!important}body{pointer-events:none;overflow-wrap:anywhere}img{visibility:hidden}";
	element.content.append(style);
	return "<!doctype html><meta charset=utf-8>" + element.innerHTML + result.html;
}

function usedFamilies(doc: Document) {
	const view = doc.defaultView;
	if (!view) return [];
	const found = new Set<string>();
	for (const el of [doc.body, ...doc.body.querySelectorAll("*")]) {
		if (!Array.from(el.childNodes).some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) continue;
		const style = view.getComputedStyle(el);
		if (style.visibility !== "visible" || !el.getClientRects().length) continue;
		found.add(style.fontFamily);
		if (found.size === 30) break;
	}
	return [...found];
}

export function Analyze() {
	const [url, write] = useState("");
	const [picked, pick] = useState("");
	const [result, show] = useState<{ url: string; html: string } | null>(null);
	const [names, list] = useState<string[]>([]);
	const [message, tell] = useState("");
	const [fontMessage, tellFont] = useState("");
	const [busy, wait] = useState(false);
	const frame = useRef<HTMLIFrameElement>(null);
	const analysis = useRef<AbortController>(null);
	const previewFont = useRef<AbortController>(null);
	useEffect(
		() => () => {
			analysis.current?.abort();
			previewFont.current?.abort();
		},
		[]
	);

	async function load() {
		analysis.current?.abort();
		previewFont.current?.abort();
		const controller = new AbortController();
		analysis.current = controller;
		wait(true);
		tell("");
		tellFont("");
		show(null);
		pick("");
		list([]);
		try {
			const response = await fetch("/api/tools/analyze", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ url }),
				signal: controller.signal
			});
			if (!response.ok) {
				const failure = await response.json().catch(() => null);
				tell(typeof failure?.message === "string" && response.status < 500 ? failure.message : "目前無法分析網頁，請稍後再試。");
				return;
			}
			const data: Preview = await response.json();
			show({ url: data.url, html: previewDocument(data) });
			if (data.partial) tell("部分樣式超出分析範圍或無法讀取，已顯示可用的排版。");
		} catch {
			if (!controller.signal.aborted) tell("目前無法分析網頁，請稍後再試。");
		} finally {
			if (analysis.current === controller && !controller.signal.aborted) wait(false);
		}
	}

	async function change(id: string) {
		previewFont.current?.abort();
		pick(id);
		tellFont("");
		const doc = frame.current?.contentDocument;
		doc?.querySelector("[data-type-override]")?.remove();
		const selected = font(id);
		if (!doc || !selected) return;
		const controller = new AbortController();
		previewFont.current = controller;
		try {
			const weight = regularWeight(selected);
			const stylesheetUrl = new URL(fontStylesheet(selected, weight), location.origin);
			const response = await fetch(stylesheetUrl, { signal: controller.signal });
			if (!response.ok) throw new Error();
			const sheet = new CSSStyleSheet();
			sheet.replaceSync(await response.text());
			const rules = Array.from(sheet.cssRules).flatMap(rule => {
				if (!(rule instanceof CSSFontFaceRule)) return [];
				const value = rule.style.getPropertyValue("src").match(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/i);
				if (!value) return [];
				const source = new URL(value[1] ?? value[2] ?? value[3], stylesheetUrl);
				if (source.origin !== location.origin || !/^\/fonts\/[a-f0-9]{64}\.woff2$/.test(source.pathname)) return [];
				rule.style.setProperty("src", "url(" + JSON.stringify(source.href) + ') format("woff2")');
				rule.style.setProperty("font-family", "EmfontPreview");
				return [rule.cssText];
			});
			if (!rules.length) throw new Error();
			controller.signal.throwIfAborted();
			const style = doc.createElement("style");
			style.dataset.typeOverride = "true";
			style.textContent = rules.join("\n") + "\nbody,body *{font-family:EmfontPreview,serif!important;font-weight:" + weight + "!important}";
			doc.head.append(style);
			const sample = doc.body.innerText.trim().slice(0, 64);
			if (sample) await doc.fonts.load(weight + " 24px EmfontPreview", sample);
		} catch {
			if (!controller.signal.aborted) {
				doc.querySelector("[data-type-override]")?.remove();
				pick("");
				tellFont("這款字型暫時無法載入，請稍後再試。");
			}
		}
	}

	return (
		<div className="stack">
			<form
				className={"urlForm stack" + (result ? " analyzed" : "")}
				onSubmit={event => {
					event.preventDefault();
					void load();
				}}
			>
				<div className="line">
					<input
						className="flex-1"
						aria-label="網頁網址"
						placeholder="example.com"
						type="text"
						inputMode="url"
						autoComplete="url"
						maxLength={2048}
						required
						value={url}
						onChange={event => write(event.target.value)}
					/>
					<button className="pill ink" disabled={busy}>
						{busy ? "讀取中…" : "分析"}
					</button>
				</div>
				<p role="status" aria-live="polite">
					{message || "輸入公開網址，預覽靜態文字與版面。此預覽只載入 emfont 字型。"}
				</p>
			</form>
			{result && (
				<>
					<div className="previewControls">
						<div className="previewSource">
							<small>{result.url}</small>
							<p>{names.length ? "CSS 字型設定　" + names.join("　／　") : "沒有找到可分析的文字"}</p>
						</div>
						<div className="previewSelection">
							<span>整頁換字</span>
							<SelectFont label="整頁換字" value={picked} empty="原始設定" change={change} />
						</div>
					</div>
					{fontMessage && <p role="status">{fontMessage}</p>}
					<iframe
						ref={frame}
						title="排版預覽"
						sandbox="allow-same-origin"
						className="w-full rounded-2xl bg-white h-[68vh]"
						srcDoc={result.html}
						onLoad={() => {
							const doc = frame.current?.contentDocument;
							if (doc?.body) list(usedFamilies(doc));
						}}
					/>
				</>
			)}
		</div>
	);
}
