import { font, fontCssFamily, fontDownload, fontEmbedUrl, fontLicense, fonts, pilotInfo, regularWeight, type Font } from "@emfont/catalog";
import { CopyButton, Go } from "@emfont/ui";
import { DownloadSimple, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { trial } from "../state";
import "./install.css";
import { SelectFont } from "./select";

type Selection = { face: Font; weights: number[] };

export function embed(items: Selection[], html: boolean) {
	const urls = items.flatMap(({ face, weights }) => weights.map(w => fontEmbedUrl(face, w)));
	const rules = items
		.map(({ face, weights }) => {
			const selector = items.length === 1 ? "body" : "." + face.id;
			return selector + ' {\n  font-family: "' + fontCssFamily(face) + '", sans-serif;\n  font-weight: ' + (weights.includes(400) ? 400 : weights[0]) + ";\n}";
		})
		.join("\n\n");
	if (!html) return urls.map(url => '@import url("' + url + '");').join("\n") + "\n\n" + rules;
	const links = urls.map(url => '<link rel="stylesheet" href="' + url + '" media="print" onload="this.media=\'all\'">\n<noscript><link rel="stylesheet" href="' + url + '"></noscript>');
	return links.join("\n") + "\n<style>\n" + rules + "\n</style>";
}

export function Install({ faces, initialWeight, onFaces }: { faces: Font[]; initialWeight?: number; onFaces?: (f: Font[]) => void }) {
	const [selected, pick] = useState<Record<string, number[]>>({}),
		[html, toggle] = useState(true);
	const items = faces.map(face => ({ face, weights: selected[face.id] ?? [initialWeight ?? regularWeight(face)] }));
	const code = embed(items, html);
	return (
		<div className="install">
			<div className="spread">
				<h2>取得字型</h2>
				{onFaces && faces.length < fonts.length && <SelectFont label="加入字型" value="" omit={faces.map(f => f.id)} change={id => onFaces([...faces, font(id)!])} />}
			</div>
			{items.map(({ face: f, weights }) => {
				const all = weights.length === f.available.length;
				const source = pilotInfo(f.id);
				const select = (values: number[]) => pick({ ...selected, [f.id]: f.available.filter(w => values.includes(w)) });
				return (
					<div key={f.id} className="installFace">
						<div className="spread">
							{onFaces && faces.length === 1 ? <SelectFont label="目前字型" value={f.id} change={id => onFaces([font(id)!])} /> : <strong>{f.name}</strong>}
							<div className="line">
								<a className="line" download href={fontDownload(f)}>
									<DownloadSimple />
									下載 {source ? `原始 ${source.format}` : "WOFF2"}
								</a>
								<a download href={fontLicense(f)}>
									授權條款 ↓
								</a>
								{onFaces && faces.length > 1 && (
									<button aria-label={"移除" + f.name} onClick={() => onFaces(faces.filter(x => x !== f))}>
										<X />
									</button>
								)}
							</div>
						</div>
						{source && source.cssFamily !== f.id && <small>本站的網頁字型以 {source.cssFamily} 名稱提供。</small>}
						<fieldset className="installWeights">
							<legend>網頁字重</legend>
							{f.available.length > 1 && (
								<label>
									<input type="checkbox" checked={all} onChange={() => select(all ? [regularWeight(f)] : f.available)} />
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
