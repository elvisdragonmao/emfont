import { fonts, fontStylesheet, regularWeight } from "@emfont/catalog";
import { Head } from "@emfont/ui";
import { ArrowClockwise, CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import "./status.css";

type Result = { state: "測試中" | "通過" | "失敗" | "逾時"; ms?: number; family?: string };
type Test = {
	id: string;
	label: string;
	detail: string;
	group: string;
	text?: string;
	weight?: number;
	probe: (signal: AbortSignal, faces: FontFace[]) => Promise<string | undefined>;
};

async function checkReady(signal: AbortSignal) {
	const response = await fetch("/api/ready", { signal, cache: "no-store" });
	if (!response.ok || (await response.json()).ready !== true) throw new Error();
	return undefined;
}

async function checkFont(id: string, stylesheet: string, weight: number, sample: string, signal: AbortSignal, faces: FontFace[]) {
	const cssUrl = new URL(stylesheet, location.origin);
	const [metadata, response] = await Promise.all([fetch("/api/fonts/" + id, { signal, cache: "no-store" }), fetch(cssUrl, { signal })]);
	if (!metadata.ok || !response.ok) throw new Error();
	const published = await metadata.json();
	if (published.family !== id || published.weight !== weight) throw new Error();
	const family = "EmfontStatus" + id;
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(await response.text());
	signal.throwIfAborted();
	for (const rule of sheet.cssRules) {
		if (!(rule instanceof CSSFontFaceRule)) continue;
		const style = rule.style;
		if (Number(style.fontWeight) !== weight) continue;
		const url = style.getPropertyValue("src").match(/url\(\s*["']?(\/fonts\/[a-f0-9]{64}\.woff2)["']?\s*\)/i)?.[1];
		if (!url) continue;
		const face = new FontFace(family, "url(" + JSON.stringify(new URL(url, cssUrl).href) + ') format("woff2")', {
			weight: String(weight),
			unicodeRange: style.getPropertyValue("unicode-range") || undefined
		});
		faces.push(face);
		document.fonts.add(face);
	}
	const loaded = await document.fonts.load(weight + " 40px " + family, sample);
	if (!loaded.length) throw new Error();
	return family;
}

async function checkSelection(signal: AbortSignal, faces: FontFace[]) {
	const family = "EmfontSelected";
	const response = await fetch("/g/ChenYuLuoYan", { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ words: " 臺灣" }) });
	if (!response.ok) throw Error();
	const result = await response.json();
	if (!result.packs?.length || result.missing.length) throw Error();
	for (const pack of result.packs) {
		const url = new URL(pack.url);
		if (url.origin !== location.origin || !/^\/fonts\/[a-f0-9]{64}\.woff2$/.test(url.pathname)) throw Error();
		const face = new FontFace(family, "url(" + JSON.stringify(url.href) + ') format("woff2")', { unicodeRange: pack.unicodeRange, weight: "100" });
		signal.throwIfAborted();
		faces.push(face);
		document.fonts.add(face);
	}
	await Promise.all(faces.map(f => f.load()));
	return family;
}
const tests: Test[] = [
	{ id: "api", label: "服務連線", detail: "/api/ready", group: "網站服務", probe: checkReady },
	...fonts
		.filter(f => f.id === "GenYoGothicTW" || f.id === "ChenYuLuoYan")
		.map(f => {
			const sample = f.id === "GenYoGothicTW" ? "山海之間" : "月光如水";
			const weight = regularWeight(f);
			return {
				id: f.id,
				label: f.name,
				detail: "靜態 CSS · 字重 " + weight,
				group: "字型自我測試",
				text: sample,
				weight,
				probe: (signal: AbortSignal, faces: FontFace[]) => checkFont(f.id, fontStylesheet(f, weight), weight, sample, signal, faces)
			};
		}),
	{ id: "selection", label: "動態選包", detail: "依文字選取已發布的字型包", group: "字型自我測試", weight: 100, text: "臺灣", probe: checkSelection }
];

export function Status() {
	const [results, set] = useState<Record<string, Result>>({});
	const running = useRef(new Map<string, { controller: AbortController; faces: FontFace[] }>());
	function clear(id: string) {
		const prior = running.current.get(id);
		prior?.controller.abort();
		prior?.faces.forEach(face => document.fonts.delete(face));
		running.current.delete(id);
	}
	useEffect(() => {
		void run(tests[0]);
		return () => {
			for (const id of running.current.keys()) clear(id);
		};
	}, []);
	async function run(test: Test) {
		const { id } = test;
		clear(id);
		const controller = new AbortController();
		const faces: FontFace[] = [];
		running.current.set(id, { controller, faces });
		const start = performance.now();
		const update = (result: Result) => set(previous => ({ ...previous, [id]: result }));
		update({ state: "測試中" });
		const timer = setTimeout(() => controller.abort("timeout"), 12000);
		try {
			const cancelled = new Promise<never>((_, reject) => controller.signal.addEventListener("abort", () => reject(controller.signal.reason), { once: true }));
			const family = await Promise.race([test.probe(controller.signal, faces), cancelled]);
			if (running.current.get(id)?.controller === controller) update({ state: "通過", family, ms: Math.round(performance.now() - start) });
		} catch {
			if (running.current.get(id)?.controller === controller) {
				update({ state: controller.signal.reason === "timeout" ? "逾時" : "失敗" });
				clear(id);
			}
		} finally {
			clearTimeout(timer);
		}
	}
	const busy = Object.values(results).some(r => r.state === "測試中");
	const allTested = tests.every(test => results[test.id]);
	return (
		<div className="serviceTests">
			<Head title="服務狀態">
				<button className="pill ink" disabled={busy} onClick={() => tests.forEach(test => void run(test))}>
					<ArrowClockwise />
					{busy ? "測試中…" : allTested ? "重新測試全部" : "測試全部"}
				</button>
			</Head>
			{["網站服務", "字型自我測試"].map(group => (
				<section key={group} id={group === "字型自我測試" ? "selftest" : undefined}>
					<h2>{group}</h2>
					{tests
						.filter(test => test.group === group)
						.map(test => {
							const result = results[test.id];
							const ok = result?.state === "通過";
							const failed = result?.state === "逾時" || result?.state === "失敗";
							return (
								<div className="testRow" key={test.id}>
									<div>
										<strong>{test.label}</strong>
										<small>{test.detail}</small>
									</div>
									<span className="testSample" style={{ fontFamily: result?.family, fontWeight: test.weight }}>
										{test.text}
									</span>
									<div role="status" className="testOutcome">
										{ok ? <CheckCircle size={20} /> : failed ? <WarningCircle size={20} /> : null}
										{result?.state || "未測試"}
										{ok && <small>{result.ms} ms</small>}
									</div>
									<button className="pill" disabled={result?.state === "測試中"} aria-label={test.label + "測試"} onClick={() => void run(test)}>
										{failed ? "重試" : ok ? "重測" : "測試"}
									</button>
								</div>
							);
						})}
				</section>
			))}
			<small>字型自我測試會檢查正式字重的公開資料與 CSS，並實際下載範例文字用到的字型分包。結果反映目前瀏覽器與連線。</small>
		</div>
	);
}
