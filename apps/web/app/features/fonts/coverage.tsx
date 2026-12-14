import { productionSite, type Font } from "@emfont/catalog";
import { Go } from "@emfont/ui";
import { useMemo } from "react";
import { useMap } from "./common";
import sets from "./sets.json";
const points = (start: number, end: number) => Array.from({ length: end - start + 1 }, (_, i) => String.fromCodePoint(i + start)).join("");
const groups = {
	...sets,
	日文假名: points(0x3041, 0x3096) + points(0x30a1, 0x30fa),
	韓文音節: points(0xac00, 0xd7a3),
	基本拉丁字母: points(65, 90) + points(97, 122),
	中日韓統一表意文字: points(0x4e00, 0x9fff),
	中日韓符號和標點: points(0x3000, 0x303f),
	阿拉伯數字: points(48, 57),
	西里爾字母: points(0x400, 0x4ff),
	"擴充 A 區": points(0x3400, 0x4dbf),
	"擴充 B 區": points(0x20000, 0x2a6df)
};
export function Coverage({ f, w }: { f: Font; w?: number }) {
	const { data, refetch, isError } = useMap(f, w);
	const count = productionSite ? data?.size : f.count;
	const rows = useMemo(
		() =>
			Object.entries(groups).map(([label, set]) => {
				const chars = [...set],
					n = chars.filter(c => data?.has(c)).length;
				return (
					<div key={label}>
						<div className="spread">
							<span>{label}</span>
							<small>
								{n} / {chars.length}　{((n / chars.length) * 100).toFixed(1)}%
							</small>
						</div>
						<meter min={0} max={chars.length} value={n} aria-label={label} />
					</div>
				);
			}),
		[data]
	);
	return (
		<div className="stack">
			<div className="spread">
				{count !== undefined && <b>收錄 {count.toLocaleString("en-US")} 個碼位</b>}
				<Go className="pill" to={"/fonts/" + f.id + "/glyphs"}>
					查看字符表 ↗
				</Go>
			</div>
			{isError ? (
				<button onClick={() => refetch()}>重新載入字表</button>
			) : !data ? (
				"讀取字表…"
			) : (
				<>
					<div className="coverage">{rows.slice(0, 6)}</div>
					<details>
						<summary>更多 Unicode 區段</summary>
						<div className="coverage mt-6">{rows.slice(6)}</div>
					</details>
				</>
			)}
			<small>依本站字檔的 Unicode 對照表計算，各組可能重疊。字元收錄率不代表符合當地的慣用字形。</small>
		</div>
	);
}
