import { reportSystemError } from "@emfont/catalog";
import { Head } from "@emfont/ui";
import { ArrowClockwise, CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import "./status.css";

const host = "https://font.emtech.cc";
const tests = [
	{ mode: "靜態載入", label: "CSS 分包", id: "Iansui", name: "芫荽", text: "山海之間", weight: 400 },
	{ mode: "靜態載入", label: "指定字重", id: "NotoSansTC", name: "思源黑體", text: "城市日常", weight: 700 },
	{ mode: "動態載入", label: "按需載入", id: "jfOpenHuninn", name: "粉圓", text: "一杯咖啡", weight: 400 },
	{ mode: "動態載入", label: "指定文字切字", id: "NotoSerifTC", name: "思源宋體", text: "月光如水", weight: 400, subset: true }
];
type Result = { state: "測試中" | "通過" | "失敗" | "逾時"; ms?: number; family?: string };
async function measure(n: number, signal: AbortSignal, faces: FontFace[]) {
	const { id, text, weight, mode } = tests[n],
		family = "EmCheck" + n;
	const add = (src: string, unicodeRange?: string) => {
		const face = new FontFace(family, src, { weight: String(weight), unicodeRange });
		faces.push(face);
		document.fonts.add(face);
		return face;
	};
	if (mode === "靜態載入") {
		const res = await fetch(host + "/css/" + id + "/" + weight + ".css", { signal });
		if (!res.ok) throw Error();
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(await res.text());
		signal.throwIfAborted();
		for (const rule of sheet.cssRules)
			if (rule instanceof CSSFontFaceRule) {
				const style = rule.style;
				if (style.fontWeight === String(weight)) add(style.getPropertyValue("src"), style.getPropertyValue("unicode-range"));
			}
		const loaded = await document.fonts.load(weight + " 40px " + family, text);
		if (!loaded.length) throw Error();
	} else {
		const res = await fetch(host + "/g/" + id, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ words: text + " ", min: !!tests[n].subset, weight: String(weight), format: "woff2" }),
			signal
		});
		if (!res.ok) throw Error();
		const data = await res.json();
		signal.throwIfAborted();
		if (data.status !== "success" || !data.location?.length) throw Error();
		await Promise.all(data.location.map((url: string) => add("url(" + JSON.stringify(url) + ")").load()));
	}
	return family;
}
export function Status() {
	const [results, set] = useState<Record<number, Result>>({});
	const running = useRef(new Map<number, { controller: AbortController; faces: FontFace[] }>());
	function clear(n: number) {
		const prior = running.current.get(n);
		prior?.controller.abort();
		prior?.faces.forEach(face => document.fonts.delete(face));
		running.current.delete(n);
	}
	useEffect(
		() => () => {
			for (const n of running.current.keys()) clear(n);
		},
		[]
	);
	async function run(n: number) {
		clear(n);
		const controller = new AbortController(),
			faces: FontFace[] = [];
		running.current.set(n, { controller, faces });
		const start = performance.now();
		const update = (result: Result) => set(prev => ({ ...prev, [n]: result }));
		update({ state: "測試中" });
		const timer = setTimeout(() => controller.abort("timeout"), 12000);
		try {
			const cancelled = new Promise<never>((_, reject) => controller.signal.addEventListener("abort", () => reject(controller.signal.reason), { once: true }));
			const family = await Promise.race([measure(n, controller.signal, faces), cancelled]);
			update({ state: "通過", family, ms: Math.round(performance.now() - start) });
		} catch {
			if (running.current.get(n)?.controller === controller) {
				const state = controller.signal.reason === "timeout" ? "逾時" : "失敗";
				update({ state });
				const test = tests[n];
				reportSystemError("字型載入測試", test.label + " · " + test.name + " " + test.weight + " · " + state);
				clear(n);
			}
		} finally {
			clearTimeout(timer);
		}
	}
	const busy = Object.values(results).some(r => r.state === "測試中");
	return (
		<div className="serviceTests" id="selftest">
			<Head title="服務狀態">
				<button className="pill ink" disabled={busy} onClick={() => tests.forEach((_, n) => run(n))}>
					<ArrowClockwise />
					{busy ? "測試中…" : Object.keys(results).length ? "重新測試全部" : "測試全部"}
				</button>
			</Head>
			{["靜態載入", "動態載入"].map(group => (
				<section key={group}>
					<h2>{group}</h2>
					{tests.map((t, n) => {
						if (t.mode !== group) return null;
						const result = results[n],
							ok = result?.state === "通過",
							failed = result?.state === "逾時" || result?.state === "失敗";
						return (
							<div className="testRow" key={t.id}>
								<div>
									<strong>{t.label}</strong>
									<small>
										{t.name}　{t.weight}
									</small>
								</div>
								<span className="testSample" style={{ fontFamily: result?.family, fontWeight: t.weight }}>
									{t.text}
								</span>
								<div role="status" className="testOutcome">
									{ok ? <CheckCircle size={20} /> : failed ? <WarningCircle size={20} /> : null}
									{result?.state || "未測試"}
									{ok && <small>{result.ms} ms</small>}
								</div>
								<button className="pill" disabled={result?.state === "測試中"} aria-label={t.label + "測試"} onClick={() => run(n)}>
									{failed ? "重試" : ok ? "重測" : "測試"}
								</button>
							</div>
						);
					})}
				</section>
			))}
			<small>測試結果僅反映目前瀏覽器與連線。</small>
		</div>
	);
}
