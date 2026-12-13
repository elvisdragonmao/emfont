import { font, fonts } from "@emfont/catalog";
import { useEffect, useRef, useState } from "react";
const sample = `<!DOCTYPE html><style>body{background:#ede9e0;color:#312b24;margin:0;font-family:Arial,sans-serif}main{max-width:800px;padding:7%;margin:auto}h1{font:normal clamp(40px,7vw,90px)/1.3 Georgia,serif;margin:.65em 0}p{line-height:2;font-size:20px;max-width:29em}small{letter-spacing:.2em}</style><main><small>字裡行間　／　CAFÉ NOTES　　VOL. 01</small><h1>午後三時，<br>書店裡的咖啡香。</h1><p>我們在窗邊留了一張桌子。你可以帶一本書來，點一杯喜歡的茶，把今天還沒寫完的信寫完。</p><p>Open daily　10:00 — 19:00</p></main>`;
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
	body.querySelectorAll("script,noscript,iframe,svg,object,embed,canvas,meta,base,link,style,title,template,video,audio,source,input,button,textarea,select").forEach(x => x.remove());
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
		[label, set] = useState("咖啡館範例"),
		[html, show] = useState(sample),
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
	async function load(file?: File) {
		wait(true);
		tell("");
		try {
			const res = file ? null : await read(new URL(url, location.href).href);
			if (res && !res.headers.get("content-type")?.includes("text/html")) throw Error();
			const content = file ? await file.text() : await res!.text(),
				result = await page(content, res?.url);
			change("");
			show(result.html);
			set(file?.name || res!.url);
			if (result.partial) tell("部分外部樣式無法讀取，僅顯示可用的排版。");
		} catch {
			tell("無法讀取此頁。請確認網址與跨站讀取權限，或匯入已儲存的 HTML。下方保留原來的預覽。");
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
				className="surface stack"
				onSubmit={e => {
					e.preventDefault();
					load();
				}}
			>
				<div className="line">
					<input className="flex-1" aria-label="網頁網址" placeholder="https://…" type="url" required value={url} onChange={e => write(e.target.value)} />
					<button className="pill ink" disabled={busy}>
						{busy ? "讀取中…" : "分析網頁"}
					</button>
				</div>
				<div className="line">
					<label className="pill cursor-pointer">
						匯入 HTML
						<input
							type="file"
							className="sr-only"
							disabled={busy}
							accept=".html,.htm"
							onChange={e => {
								const file = e.target.files?.[0];
								if (file) load(file);
								e.target.value = "";
							}}
						/>
					</label>
					<button
						disabled={busy}
						type="button"
						onClick={() => {
							write("");
							tell("");
							set("咖啡館範例");
							show(sample);
							change("");
						}}
					>
						咖啡館範例
					</button>
				</div>
				<small>限允許瀏覽器讀取的公開頁面。只重建靜態文字與可讀樣式，不執行腳本或載入原站圖片與字檔。清單顯示 CSS 指定的字型順序。</small>
				{message && <p role="status">{message}</p>}
			</form>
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
		</div>
	);
}
