import { CopyButton, Dialog } from "@emfont/ui";
import { CaretDown, MarkdownLogo } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
const targets = [
	["v0", "v0.svg", "https://v0.dev/?q="],
	["ChatGPT", "openai.svg", "https://chatgpt.com/?q="],
	["Claude", "claude.svg", "https://claude.ai/new?q="],
	["Scira", "scira.png", "https://scira.ai/?q="]
];
export function PageCopy({ markdown }: { markdown: string }) {
	const [open, show] = useState(false),
		[view, read] = useState(false);
	const root = useRef<HTMLDivElement>(null),
		toggle = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (!open) return;
		const close = (e: Event) => {
			if (!root.current?.contains(e.target as Node)) show(false);
		};
		document.addEventListener("pointerdown", close);
		document.addEventListener("focusin", close);
		return () => {
			document.removeEventListener("pointerdown", close);
			document.removeEventListener("focusin", close);
		};
	}, [open]);
	return (
		<div
			ref={root}
			className="pageCopy"
			onKeyDown={e => {
				if (e.key === "Escape") {
					show(false);
					toggle.current?.focus();
				}
			}}
		>
			<CopyButton label="複製頁面" value={markdown} />
			<button ref={toggle} aria-label="更多複製方式" aria-expanded={open} onClick={() => show(!open)}>
				<CaretDown />
			</button>
			{open && (
				<div className="copyOptions localChange">
					<button
						onClick={() => {
							show(false);
							read(true);
						}}
					>
						<MarkdownLogo size={19} />
						查看 Markdown
					</button>
					{targets.map(([label, icon, url]) => (
						<a key={label} href={url + encodeURIComponent(markdown)} target="_blank" rel="noopener noreferrer" onClick={() => show(false)}>
							<img width="18" height="18" src={"/ai/" + icon} alt="" />在 {label} 開啟
						</a>
					))}
				</div>
			)}
			{view && (
				<Dialog label="Markdown" close={() => read(false)}>
					<pre className="rawMarkdown">{markdown}</pre>
					<CopyButton label="複製 Markdown" value={markdown} />
				</Dialog>
			)}
		</div>
	);
}
