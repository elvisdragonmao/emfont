import { family, font, type Font } from "@emfont/catalog";
import { CopyButton, Go } from "@emfont/ui";
import { useState } from "react";
import { SelectFont, codes, missing, useMap } from "../fonts/common";
import "../fonts/type.css";
import { trial } from "../state";
import { result, sentences } from "../tools/size.json";
import "../tools/tools.css";
import { useViewParams } from "../useViewParams";
export function Pair({ h }: { h: Font }) {
	const heading = h.id,
		{ body, latin, draft, text, set } = trial(),
		[mobile, view] = useState(false),
		b = font(body)!;
	const style = latin + ", " + family(h),
		content = "巷子轉角有一間小小的咖啡館。午後三點，陽光斜斜落在桌上。靠窗的座位還空著，來坐一會兒吧。";
	return (
		<div className="stack">
			<div className="line">
				<span>標題　{h.name}</span>
				<label>
					西文　
					<select value={latin} onChange={e => set({ latin: e.target.value })}>
						{["Georgia", "Arial", "Courier New"].map(x => (
							<option key={x}>{x}</option>
						))}
					</select>
				</label>
				{
					<>
						<label>
							內文　
							<SelectFont label="內文字型" value={body} change={id => set({ body: id })} />
						</label>
						<button className="pill" onClick={() => view(!mobile)}>
							{mobile ? "桌機預覽" : "手機預覽"}
						</button>
					</>
				}
			</div>
			<div className="line">
				<input aria-label="標題" value={draft} onChange={e => set({ draft: e.target.value })} />
				<button disabled={!text} onClick={() => set({ draft: text })}>
					帶入目前文字
				</button>
			</div>
			<div className={"paper " + (mobile ? "narrow" : "")}>
				<small>字裡行間　／　Issue 01</small>
				<div style={{ fontFamily: style }}>{draft || "字裡行間 Café"}</div>
				<p style={{ fontFamily: family(b) }}>{content}</p>
			</div>
			<div className="spread">
				<CopyButton label="複製搭配 CSS" value={'h1 { font-family: "' + latin + '", "' + heading + '", serif; }\np { font-family: "' + body + '", serif; }'} />
			</div>
		</div>
	);
}
export function Measure({ f }: { f: Font }) {
	const [q] = useViewParams(),
		id = f.id,
		[example, demo] = useState<boolean>(),
		cafe = example ?? q.get("example") === "cafe",
		[text, change] = useState(sentences[2]),
		active = trial(s => s.text);
	const { data, isError, refetch } = useMap(f),
		lost = missing(data, text),
		count = codes(text).length - (lost?.length || 0),
		index = sentences.indexOf(text),
		sizes = result[f.id];
	const full = cafe ? 30000000 : f.size,
		subset = cafe ? 270000 : index >= 0 ? sizes[index] : Math.round(Math.min(full, sizes[0] + ((count - 1) * (sizes[3] - sizes[0])) / (codes(sentences[3]).length - 1)));
	function update(s: string) {
		change(s);
		demo(false);
	}
	return (
		<div className="stack">
			<div className="line">
				{["單字", "短句", "首頁文案", "長文"].map((v, i) => (
					<button className="pill" aria-pressed={!cafe && index === i} key={v} onClick={() => update(sentences[i])}>
						{v}
					</button>
				))}
				<button disabled={!active} onClick={() => update(active)}>
					帶入目前文字
				</button>
			</div>
			<textarea value={text} aria-label="測量文字" style={{ fontFamily: family(f), fontSize: 24 }} onChange={e => update(e.target.value)} maxLength={1000} />
			{isError ? (
				<button onClick={() => refetch()}>載入失敗，重試</button>
			) : !data ? (
				"正在讀取字表…"
			) : count <= 0 ? (
				"請輸入至少一個收錄的字元。"
			) : (
				<>
					<div className="spread">
						<h2>少了 {((1 - subset / full) * 100).toFixed(2)}%</h2>
						<span>
							{cafe ? "咖啡機示意" : index >= 0 ? "預先測量" : "自訂文字估算"}　節省 {((full - subset) / 1e6).toFixed(3)} MB
						</span>
					</div>
					{[full, subset].map((n, i) => (
						<div key={i}>
							<div className="spread">
								<span>{i ? "子集" : "完整"} WOFF2</span>
								<span>{(n / 1e6).toFixed(4)} MB</span>
							</div>
							<div className="meter">
								<div style={{ width: (n / full) * 100 + "%" }} />
							</div>
						</div>
					))}
					<p>
						{cafe ? "沿用首頁 30 MB → 0.27 MB 的示意數字。更改文字或選取樣本即可換成字檔比較。" : f.name + " v" + f.version + "　" + [...text].length + " 字元，去重後收錄 " + count + " 字。"}
						{lost?.length ? "排除缺字 " + lost.join("、") : ""}
					</p>
				</>
			)}
			<small>四組固定文字以展示字檔離線產生子集。自訂內容按單字與長文樣本的平均每字增量估算。可變字型保留所有字重。1 MB = 1,000,000 bytes。瀏覽器實際傳輸另受分包與快取影響。</small>
			<div className="line">
				<Go to={"/fonts/" + id + "#use"}>這套字怎麼用 ↗</Go>
				<Go to="/docs/loading">載入原理 ↗</Go>
			</div>
		</div>
	);
}
