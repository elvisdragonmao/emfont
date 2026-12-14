import { css, family, font, fonts, type Font } from "@emfont/catalog";
import { CopyButton, Go } from "@emfont/ui";
import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Sample, Share, Weight } from "../fonts/common";
import { compare, trial } from "../state";

function Picker({ ids }: { ids: string[] }) {
	const [query, search] = useState(""),
		[open, show] = useState(false),
		[cursor, select] = useState(0);
	const options = fonts.filter(f => !ids.includes(f.id) && [f.name, f.id, f.author, f.kind].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
	const index = Math.min(cursor, options.length - 1);
	function add(f: Font) {
		compare(f.id);
		search("");
		select(0);
		show(false);
	}
	return (
		<div
			className="picker"
			onBlur={e => {
				if (!e.currentTarget.contains(e.relatedTarget)) show(false);
			}}
		>
			<div className="line">
				<MagnifyingGlass />
				<input
					role="combobox"
					aria-autocomplete="list"
					aria-expanded={open}
					aria-controls="fontChoices"
					aria-activedescendant={open && index >= 0 ? "option-" + index : undefined}
					value={query}
					placeholder="搜尋字型或作者"
					aria-label="搜尋字型或作者"
					onChange={e => {
						search(e.target.value);
						select(0);
						show(true);
					}}
					onFocus={() => show(true)}
					onClick={() => show(true)}
					onKeyDown={e => {
						if (e.nativeEvent.isComposing) return;
						if (e.key === "Escape") show(false);
						if (e.key === "ArrowDown" || e.key === "ArrowUp") {
							e.preventDefault();
							show(true);
							const next = Math.max(0, Math.min(options.length - 1, index + (e.key === "ArrowDown" ? 1 : -1)));
							select(next);
							requestAnimationFrame(() => document.getElementById("option-" + next)?.scrollIntoView({ block: "nearest" }));
						}
						if (e.key === "Enter" && open && options[index]) add(options[index]);
					}}
				/>
			</div>
			{open && (
				<div id="fontChoices" role="listbox">
					{options.map((f, i) => (
						<button
							key={f.id}
							type="button"
							tabIndex={-1}
							role="option"
							id={"option-" + i}
							aria-selected={index === i}
							onMouseDown={e => e.preventDefault()}
							onMouseMove={() => select(i)}
							onClick={() => add(f)}
						>
							<span style={{ fontFamily: family(f) }}>{f.name}</span>
							<small>{f.author}</small>
						</button>
					))}
					{!options.length && <p className="p-3">沒有其他符合的字型</p>}
				</div>
			)}
		</div>
	);
}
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
				<button className="pill" onClick={() => trial.setState({ compare: ["Iansui", "NotoSerifTC", "NotoSansTC"] })}>
					比較芫荽、思源宋體與思源黑體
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
		return f ? [{ f, color: resolved[id], weight: weights[id] ?? (f.available.includes(400) ? 400 : f.min) }] : [];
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
					<Picker ids={ids} />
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
						<CopyButton label="複製 CSS" value={css(f, weight)} />
					</div>
					<div style={{ color }}>
						<Sample f={f} text={copy} w={weight} size={Math.max(28, Math.min(72, 720 / Array.from(copy).length))} substitute />
					</div>
				</section>
			))}
		</div>
	);
}
