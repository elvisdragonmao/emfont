import { font, fonts, type Font } from "@emfont/catalog";
import { CopyButton, Go } from "@emfont/ui";
import { DownloadSimple, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { trial } from "../state";
import "./install.css";

type Selection = { face: Font; weights: number[] };
const regular = (f: Font) => (f.available.includes(400) ? 400 : f.min);

export function embed(items: Selection[], html: boolean) {
	const urls = items.flatMap(({ face, weights }) => weights.map(w => "https://font.emtech.cc/css/" + face.id + "/" + w + ".css"));
	const rules = items
		.map(({ face, weights }) => {
			const selector = items.length === 1 ? "body" : "." + face.id;
			return selector + ' {\n  font-family: "' + face.id + '", sans-serif;\n  font-weight: ' + (weights.includes(400) ? 400 : weights[0]) + ";\n}";
		})
		.join("\n\n");
	if (!html) return urls.map(url => '@import url("' + url + '");').join("\n") + "\n\n" + rules;
	const links = urls.map(url => '<link rel="stylesheet" href="' + url + '" media="print" onload="this.media=\'all\'">\n<noscript><link rel="stylesheet" href="' + url + '"></noscript>');
	return links.join("\n") + "\n<style>\n" + rules + "\n</style>";
}

export function Install({ faces, initialWeight, onFaces }: { faces: Font[]; initialWeight?: number; onFaces?: (f: Font[]) => void }) {
	const [selected, pick] = useState<Record<string, number[]>>({}),
		[html, toggle] = useState(true);
	const items = faces.map(face => ({ face, weights: selected[face.id] ?? [initialWeight ?? regular(face)] }));
	const code = embed(items, html);
	return (
		<div className="install">
			<div className="spread">
				<h2>取得字型</h2>
				{onFaces && faces.length < fonts.length && (
					<select
						value=""
						aria-label="加入字型"
						onChange={e => {
							const f = font(e.target.value);
							if (f) onFaces([...faces, f]);
						}}
					>
						<option value="">＋ 加入字型</option>
						{fonts
							.filter(f => !faces.includes(f))
							.map(f => (
								<option key={f.id} value={f.id}>
									{f.name}
								</option>
							))}
					</select>
				)}
			</div>
			{items.map(({ face: f, weights }) => {
				const all = weights.length === f.available.length;
				const select = (values: number[]) => pick({ ...selected, [f.id]: f.available.filter(w => values.includes(w)) });
				return (
					<div key={f.id} className="installFace">
						<div className="spread">
							{onFaces && faces.length === 1 ? (
								<select aria-label="目前字型" value={f.id} onChange={e => onFaces([font(e.target.value)!])}>
									{fonts.map(x => (
										<option key={x.id} value={x.id}>
											{x.name}
										</option>
									))}
								</select>
							) : (
								<strong>{f.name}</strong>
							)}
							<div className="line">
								<a className="line" download href={"/type/" + f.id + ".woff2"}>
									<DownloadSimple />
									下載 WOFF2
								</a>
								<a download href={"/type/" + f.id + "-OFL.txt"}>
									授權條款 ↓
								</a>
								{onFaces && faces.length > 1 && (
									<button aria-label={"移除" + f.name} onClick={() => onFaces(faces.filter(x => x !== f))}>
										<X />
									</button>
								)}
							</div>
						</div>
						<fieldset className="installWeights">
							<legend>網頁字重</legend>
							{f.available.length > 1 && (
								<label>
									<input type="checkbox" checked={all} onChange={() => select(all ? [regular(f)] : f.available)} />
									全部
								</label>
							)}
							{f.available.map(w => (
								<label key={w}>
									<input
										type="checkbox"
										checked={weights.includes(w)}
										disabled={weights.length === 1 && weights[0] === w}
										onChange={e => select(e.target.checked ? [...weights, w] : weights.filter(n => n !== w))}
									/>
									{w}
								</label>
							))}
						</fieldset>
					</div>
				);
			})}
			<div className="spread">
				<div className="segmented">
					{["HTML", "CSS"].map((label, i) => (
						<button key={label} aria-pressed={html === (i === 0)} onClick={() => toggle(i === 0)}>
							{label}
						</button>
					))}
				</div>
				<CopyButton label={html ? "複製 HTML" : "複製 CSS"} value={code} />
			</div>
			<pre>{code}</pre>
			<div className="spread">
				<small>
					{html ? "貼到網頁的 <head> 裡。" : "把 @import 放在樣式表最前面。"}
					{items.length > 1 ? "將對應的 class 加到要套用字型的元素。" : "用 font-weight 指定已選取的字重。"}
				</small>
				<Go to="/docs/start">使用文件 ↗</Go>
			</div>
		</div>
	);
}
export function InstallDrawer({ first, close }: { first: Font; close: () => void }) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [faces, set] = useState(() => {
		const selected = trial
			.getState()
			.compare.map(font)
			.filter((f): f is Font => !!f);
		return selected.length ? selected : [first];
	});
	useEffect(() => {
		const el = dialog.current!;
		el.showModal();
		return () => el.close();
	}, []);
	function dismiss() {
		const el = dialog.current!;
		if (el.dataset.closing) return;
		el.dataset.closing = "true";
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) return close();
		el.animate([{ transform: "translateX(0)" }, { transform: "translateX(100%)" }], { duration: 200, easing: "ease-in", fill: "forwards" }).onfinish = close;
	}
	return (
		<dialog
			className="installDrawer"
			aria-label="取得字型"
			ref={dialog}
			onCancel={e => {
				e.preventDefault();
				dismiss();
			}}
			onClick={e => {
				if (e.target === e.currentTarget && e.clientX < e.currentTarget.getBoundingClientRect().left) dismiss();
			}}
		>
			<div className="drawerBody">
				<button className="closeDrawer" aria-label="關閉" onClick={dismiss}>
					<X size={23} />
				</button>
				<Install faces={faces} onFaces={set} />
			</div>
		</dialog>
	);
}
