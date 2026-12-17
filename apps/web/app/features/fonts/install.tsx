import { font, fontCssFamily, fontDownload, fontEmbedUrl, fontLicense, pilotInfo, regularWeight, type Font } from "@emfont/catalog";
import { Go } from "@emfont/ui";
import { DownloadSimple, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { CodeBlock } from "../code-block";
import { compare, trial } from "../state";
import "./install.css";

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

export function Install({ faces, initialWeight, remove }: { faces: Font[]; initialWeight?: number; remove?: (id: string) => void }) {
	const [selected, pick] = useState<Record<string, number[]>>({}),
		[html, toggle] = useState(true);
	const items = faces.map(face => ({ face, weights: selected[face.id] ?? [initialWeight ?? regularWeight(face)] }));
	if (!items.length)
		return (
			<div className="install">
				<h2>取得字型</h2>
				<p className="muted">點選字型旁的「＋」後，就能在這裡下載或複製嵌入碼。</p>
			</div>
		);
	return (
		<div className="install">
			<h2>取得字型</h2>
			<ul className="installList">
				{items.map(({ face: f, weights }) => {
					const all = weights.length === f.available.length;
					const source = pilotInfo(f.id);
					const select = (values: number[]) => pick({ ...selected, [f.id]: f.available.filter(w => values.includes(w)) });
					return (
						<li key={f.id} className="installFace">
							<div className="spread">
								<strong>{f.name}</strong>
								<div className="line">
									<a download href={fontDownload(f)}>
										<DownloadSimple size={16} />
										下載 {source ? `原始 ${source.format}` : "WOFF2"}
									</a>
									<a download href={fontLicense(f)}>
										授權條款 ↓
									</a>
									{remove && (
										<button aria-label={"移除" + f.name} onClick={() => remove(f.id)}>
											<X size={16} />
										</button>
									)}
								</div>
							</div>
							<div className="installWeights" role="group" aria-label={f.name + " 網頁字重"}>
								<span>字重：</span>
								{f.available.length > 1 && (
									<button aria-pressed={all} onClick={() => select(all ? [regularWeight(f)] : f.available)}>
										全部
									</button>
								)}
								{f.available.map(w => {
									const active = weights.includes(w);
									return (
										<button key={w} aria-pressed={active} disabled={active && weights.length === 1} onClick={() => select(active ? weights.filter(n => n !== w) : [...weights, w])}>
											{w}
										</button>
									);
								})}
								{source && source.cssFamily !== f.id && <small>CSS 名稱 · {source.cssFamily}</small>}
							</div>
						</li>
					);
				})}
			</ul>
			<div className="spread">
				<div className="segmented" role="group" aria-label="嵌入格式">
					{["HTML", "CSS"].map((label, i) => (
						<button key={label} aria-pressed={html === (i === 0)} onClick={() => toggle(i === 0)}>
							{label}
						</button>
					))}
				</div>
				<Go to="/docs/start">使用文件 ↗</Go>
			</div>
			<CodeBlock code={embed(items, html)} language={html ? "html" : "css"} />
			<small>
				{html ? "貼到網頁的 <head> 裡。" : "把 @import 放在樣式表最前面。"}
				{items.length > 1 ? "將對應的 class 加到要套用字型的元素。" : "用 font-weight 指定已選取的字重。"}
			</small>
		</div>
	);
}
export function InstallDrawer({ close }: { close: () => void }) {
	const dialog = useRef<HTMLDialogElement>(null);
	const faces = trial(s => s.compare)
		.map(font)
		.filter((f): f is Font => !!f);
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
				<Install faces={faces} remove={compare} />
			</div>
		</dialog>
	);
}
