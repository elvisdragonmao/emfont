import { css, family, font, fonts, type Font } from "@emfont/catalog";
import { CopyButton, Go } from "@emfont/ui";
import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { useLayoutEffect, useRef, useState } from "react";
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
function Overlay({ layers, text }: { layers: { f: Font; weight: number }[]; text: string }) {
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
			{layers.map(({ f, weight }) => (
				<span aria-hidden key={f.id} style={{ fontFamily: family(f), fontWeight: weight, opacity: Math.max(0.13, 1 / layers.length) }}>
					{text}
				</span>
			))}
			{!layers.length && (
				<button className="pill" onClick={() => trial.setState({ compare: ["Iansui", "NotoSerifTC"] })}>
					加入芫荽與思源宋體
				</button>
			)}
		</div>
	);
}
export function Compare() {
	const { compare: ids, text, set } = trial(),
		[weights, choose] = useState<Record<string, number>>({});
	const layers = ids.flatMap(id => {
		const f = font(id);
		return f ? [{ f, weight: weights[id] ?? (f.available.includes(400) ? 400 : f.min) }] : [];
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
						{layers.map(({ f, weight }) => (
							<div key={f.id} className="compareChoice">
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
			{layers.map(({ f, weight }) => (
				<section className="surface stack" key={f.id}>
					<div className="spread">
						<Go to={"/fonts/" + f.id}>
							{f.name}　{weight} ↗
						</Go>
						<CopyButton label="複製 CSS" value={css(f, weight)} />
					</div>
					<Sample f={f} text={copy} w={weight} size={Math.max(28, Math.min(116, 720 / Array.from(copy).length))} substitute />
				</section>
			))}
		</div>
	);
}
