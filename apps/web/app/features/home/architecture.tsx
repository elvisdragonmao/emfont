import { ArrowUpRight, CaretDown, DownloadSimple } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

const dimensions = [
	[1360, 767],
	[1358, 925],
	[1659, 1275],
	[1044, 1086],
	[1197, 716],
	[1725, 356]
];
const diagrams = ["服務總覽", "帳號與權限", "字型轉檔", "字型載入", "作品與通知", "工具與維運"];
export function Architecture() {
	const [index, set] = useState(0);
	const details = useRef<HTMLDetailsElement>(null);
	useEffect(() => {
		function reveal() {
			if (location.hash === "#architecture" && details.current) {
				details.current.open = true;
				details.current.scrollIntoView({ block: "start" });
			}
		}
		reveal();
		window.addEventListener("hashchange", reveal);
		return () => window.removeEventListener("hashchange", reveal);
	}, []);
	const url = "/architecture/" + (index + 1) + ".svg";
	return (
		<details
			className="architecture"
			ref={details}
			id="architecture"
			onToggle={event => {
				if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
			}}
		>
			<summary>
				系統架構 <CaretDown aria-hidden="true" />
			</summary>
			<div className="stack">
				<div className="spread">
					<h2>emfont 服務與資料流</h2>
					<a className="pill" href="/architecture.md" download="emfont-architecture.md">
						<DownloadSimple />
						Mermaid Markdown
					</a>
				</div>
				<div className="line">
					{diagrams.map((label, i) => (
						<button key={label} className="pill" aria-pressed={index === i} onClick={() => set(i)}>
							{label}
						</button>
					))}
				</div>
				<a key={index} className="diagram" href={url} target="_blank" rel="noreferrer">
					<img loading="lazy" width={dimensions[index][0]} height={dimensions[index][1]} src={url} alt={diagrams[index] + "流程圖，開啟原圖"} />
					<ArrowUpRight aria-hidden="true" />
				</a>
				<small>上線規劃，含尚未串接的服務。點圖可放大，Markdown 末尾列有目前實作範圍。</small>
			</div>
		</details>
	);
}
