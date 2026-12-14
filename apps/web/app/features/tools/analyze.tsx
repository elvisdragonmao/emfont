import { font, fonts } from "@emfont/catalog";
import { useEffect, useRef, useState } from "react";
// Move page and stylesheet fetching behind the same Cloudflare Worker when the API lands.
export async function readPage(input: string) {
	const raw = input.trim().replace(/^\/\//, "");
	if (!raw) throw Error();
	const explicit = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw);
	const candidates = explicit ? [raw] : ["https://" + raw, "http://" + raw];
	for (const candidate of candidates) {
		const url = new URL(candidate);
		if (url.username || url.password || !["http:", "https:"].includes(url.protocol)) throw Error();
		try {
			return await read(url.href);
		} catch {
			if (candidate === candidates.at(-1)) throw Error();
		}
	}
	throw Error();
}
async function read(url: string) {
	const u = new URL(url);
	if (!["http:", "https:"].includes(u.protocol)) throw Error();
	const res = await fetch(u, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(9000) });
	if (!res.ok) throw Error();
	return res;
}
// Only reproduce text and layout in a scriptless frame. Never attach imported nodes to the parent.
async function page(html: string, base?: string) {
	const template = document.createElement("template");
	template.innerHTML = html;
	const body = template.content;
	const styles = Array.from(body.querySelectorAll('style,link[rel="stylesheet"]'));
	const sheets = await Promise.allSettled(
		styles.slice(0, 20).map(async node => {
			if (node.tagName === "STYLE") return node.textContent || "";
			if (!base) throw Error();
			const res = await read(new URL(node.getAttribute("href") || "", base).href);
			if (!res.headers.get("content-type")?.includes("text/css")) throw Error();
			return res.text();
		})
	);
	body.querySelectorAll("[hidden],[inert],script,noscript,iframe,svg,object,embed,canvas,meta,base,link,style,title,template,video,audio,source,input,button,textarea,select").forEach(x => x.remove());
	body.querySelectorAll("*").forEach(el => {
		for (const a of Array.from(el.attributes)) if (!["class", "id", "style", "lang", "dir", "role", "alt"].includes(a.name)) el.removeAttribute(a.name);
	});
	const css = sheets
		.map(s => (s.status === "fulfilled" ? s.value : ""))
		.join("\n")
		.replace(/<\/style/gi, "")
		.replace(/@font-face\s*\{[^}]*\}/gi, "");
	return {
		html: `<!DOCTYPE html><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; base-uri 'none'; form-action 'none'"><style>${css}\n*{animation:none!important;transition:none!important}body{pointer-events:none;overflow-wrap:anywhere}img{visibility:hidden}</style><body>${template.innerHTML}</body>`,
		partial: styles.length > 20 || sheets.some(s => s.status === "rejected")
	};
}
export function Analyze() {
	const [url, write] = useState(""),
		[picked, pick] = useState(""),
		[label, set] = useState(""),
		[html, show] = useState(""),
		[names, list] = useState<string[]>([]),
		[message, tell] = useState(""),
		[busy, wait] = useState(false);
	const frame = useRef<HTMLIFrameElement>(null);
	function inspect() {
		const doc = frame.current?.contentDocument;
		if (doc?.body)
			list([
				...new Set(
					Array.from(doc.body.querySelectorAll("*"))
						.concat(doc.body)
						.filter(el => Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent?.trim()))
						.map(el => doc.defaultView!.getComputedStyle(el).fontFamily)
				)
			]);
	}
	useEffect(inspect, []);
	async function load() {
		wait(true);
		tell("");
		try {
			const res = await readPage(url);
			if (!res.headers.get("content-type")?.includes("text/html")) throw Error();
			const content = await res.text(),
				result = await page(content, res?.url);
			change("");
			show(result.html);
			set(res.url);
			if (result.partial) tell("部分外部樣式無法讀取，僅顯示可用的排版。");
		} catch {
			tell("無法讀取此頁。請確認網址與跨站讀取權限。");
		} finally {
			wait(false);
		}
	}
	function change(id: string) {
		pick(id);
		const doc = frame.current?.contentDocument,
			f = font(id);
		if (!doc) return;
		doc.querySelector("[data-type-override]")?.remove();
		if (!f) return;
		const style = doc.createElement("style");
		style.dataset.typeOverride = "true";
		style.textContent =
			'@font-face{font-family:Specimen;src:url("' + location.origin + "/type/" + f.id + '.woff2") format("woff2");font-display:swap}body,body *{font-family:Specimen,serif!important}';
		doc.head.append(style);
	}
	return (
		<div className="stack">
			<form
				className={"urlForm stack" + (html ? " analyzed" : "")}
				onSubmit={e => {
					e.preventDefault();
					load();
				}}
			>
				<div className="line">
					<input className="flex-1" aria-label="網頁網址" placeholder="example.com" type="text" inputMode="url" autoComplete="url" required value={url} onChange={e => write(e.target.value)} />
					<button className="pill ink" disabled={busy}>
						{busy ? "讀取中…" : "分析"}
					</button>
				</div>
				{message && <p role="status">{message}</p>}
			</form>
			{html && (
				<>
					<div className="spread">
						<div className="flex-1 min-w-0 break-all">
							<small>{label}</small>
							<p>{names.join("　／　") || "沒有找到文字"}</p>
						</div>
						<label>
							整頁換字　
							<select value={picked} onChange={e => change(e.target.value)}>
								<option value="">原始設定</option>
								{fonts.map(f => (
									<option value={f.id} key={f.id}>
										{f.name}
									</option>
								))}
							</select>
						</label>
					</div>
					<iframe ref={frame} title="排版預覽" sandbox="allow-same-origin" className="w-full rounded-2xl bg-white h-[68vh]" srcDoc={html} onLoad={inspect} />
				</>
			)}
		</div>
	);
}
