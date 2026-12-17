import { css, family, font, regularWeight, type Font } from "@emfont/catalog";
import { Go } from "@emfont/ui";
import { X } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CodeCopy } from "../code-block";
import { Sample, Share, Weight } from "../fonts/common";
import { SelectFont } from "../fonts/select";
import { compare, defaultComparison, trial } from "../state";

const palette = ["#a84f3b", "#357f8b", "#8666ae", "#ad8035", "#4d9066", "#b35884", "#526eb8", "#747b38", "#944967", "#258473", "#b26b43", "#6d628c", "#507997", "#896343", "#9b6d99", "#577550"];
function Overlay({ layers, text }: { layers: { f: Font; weight: number; color: string }[]; text: string }) {
	const ref = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const box = ref.current!;
		const samples = Array.from(box.querySelectorAll("span"));
		// Measure all layers at a common reference size, including fallback and variable fonts.
		function fit() {
			const width = Math.max(1, ...samples.map(el => el.offsetWidth));
			const height = Math.max(1, ...samples.map(el => el.offsetHeight));
			box.style.setProperty("--scale", String(0.88 * Math.min(box.clientWidth / width, box.clientHeight / height)));
		}
		const observer = new ResizeObserver(fit);
		observer.observe(box);
		samples.forEach(el => observer.observe(el));
		fit();
		return () => observer.disconnect();
	}, [layers, text]);
	return (
		<div ref={ref} className="overlayType" aria-label={"疊印　" + text}>
			{layers.map(({ f, weight, color }) => (
				<span aria-hidden key={f.id} style={{ fontFamily: family(f), fontWeight: weight, color, opacity: layers.length === 1 ? 1 : Math.max(0.16, 0.82 / Math.sqrt(layers.length)) }}>
					{text}
				</span>
			))}
			{!layers.length && (
				<button className="pill" onClick={() => trial.setState({ compare: defaultComparison })}>
					比較
					{defaultComparison
						.map(id => font(id)?.name)
						.filter(Boolean)
						.join("與")}
				</button>
			)}
		</div>
	);
}
export function Compare() {
	const { compare: ids, text, set } = trial(),
		[weights, choose] = useState<Record<string, number>>({}),
		[colors, paint] = useState<Record<string, string>>({});
	const resolved = { ...colors };
	for (const id of ids) if (!resolved[id]) resolved[id] = palette.find(c => !ids.some(key => resolved[key] === c)) ?? palette[ids.indexOf(id) % palette.length];
	useEffect(() => {
		if (ids.some(id => !colors[id])) paint(resolved);
	}, [ids, colors]);
	const layers = ids.flatMap(id => {
		const f = font(id);
		return f ? [{ f, color: resolved[id], weight: weights[id] ?? regularWeight(f) }] : [];
	});
	const copy = text.trim() || "永";
	return (
		<div className="stack">
			<div className="compareDesk">
				<div className="stack">
					<label className="compareText">
						試排文字
						<input aria-label="試排文字" value={text} placeholder="永" maxLength={1000} onChange={e => set({ text: e.target.value })} />
					</label>
					<SelectFont label="搜尋字型或作者" value="" omit={ids} change={compare} />
					<div>
						{layers.map(({ f, weight, color }) => (
							<div key={f.id} className="compareChoice">
								<label className="colourDot" style={{ background: color }} title={"選擇" + f.name + "的顏色"}>
									<input type="color" aria-label={f.name + "顏色"} value={color} onChange={e => paint({ ...resolved, [f.id]: e.target.value })} />
								</label>
								<strong>{f.name}</strong>
								<Weight f={f} w={weight} set={v => choose({ ...weights, [f.id]: v })} />
								<button aria-label={"移除" + f.name} onClick={() => compare(f.id)}>
									<X />
								</button>
							</div>
						))}
					</div>
					<Share ids={ids} />
				</div>
				<Overlay layers={layers} text={copy} />
			</div>
			{layers.map(({ f, weight, color }) => (
				<section className="surface stack singleSample" key={f.id}>
					<div className="spread">
						<Go to={"/fonts/" + f.id}>
							{f.name}　{weight} ↗
						</Go>
						<CodeCopy key={weight} label={"複製 " + f.name + " CSS"} code={css(f, weight)} />
					</div>
					<div style={{ color }}>
						<Sample f={f} text={copy} w={weight} size={Math.max(28, Math.min(72, 720 / Array.from(copy).length))} substitute />
					</div>
				</section>
			))}
		</div>
	);
}
