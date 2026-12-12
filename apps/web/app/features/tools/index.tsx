import { css, family, font, fonts, useDemo, type Font } from "@emfont/catalog";
import { CopyButton, Go, Head, Row } from "@emfont/ui";
import { useState } from "react";
import { useParams } from "react-router";
import { Actions, CompareSelection, Sample, SelectFont, Share, TrialBar, Weight, codes, hex, missing, useMap } from "../fonts/common";
import "../fonts/type.css";
import { tools } from "../guide/content";
import Missing from "../not-found";
import { notify, trial } from "../state";
import { useViewParams } from "../useViewParams";
import { result, sentences } from "./size.json";
import "./tools.css";
export function loader({ params }: { params: { tool?: string } }) {
	if (params.tool && !tools.some(([key]) => key === params.tool)) throw new Response(null, { status: 404 });
	return null;
}
export function ErrorBoundary() {
	return <Missing />;
}
export default function Tools() {
	const { tool } = useParams(),
		info = tools.find(a => a[0] === tool);
	return (
		<>
			<Head title={info?.[1] || "字型工具"}>{info && <Go to="/tools">所有工具 ↗</Go>}</Head>
			{!info ? (
				tools.map(([slug, title, note], i) => (
					<Row key={slug} to={"/tools/" + slug} title={title} meta={note}>
						<small>0{i + 1}</small>
					</Row>
				))
			) : tool === "compare" ? (
				<Compare />
			) : tool === "check" ? (
				<Check />
			) : tool === "size" ? (
				<Measure />
			) : (
				<Pair page={tool === "preview"} />
			)}
		</>
	);
}
function Compare() {
	const { compare: ids, size, text, set } = trial(),
		[overlay, show] = useState(false),
		[opacity, fade] = useState(50),
		[weights, choose] = useState<Record<string, number>>({});
	const selected = ids.map(id => font(id)!),
		layer = selected.length === 2 && overlay;
	return (
		<div className="stack">
			<CompareSelection />
			<div className="spread">
				<div className="line">
					<button className="pill" aria-pressed={!layer} onClick={() => show(false)}>
						並排
					</button>
					<button className="pill" disabled={ids.length !== 2} aria-pressed={layer} onClick={() => show(true)}>
						疊印兩套
					</button>
					{ids.length > 1 && <button onClick={() => set({ compare: [...ids.slice(1), ids[0]] })}>交換順序</button>}
					{!!ids.length && <button onClick={() => set({ compare: [] })}>清空</button>}
				</div>
				<Share ids={ids} />
			</div>
			<TrialBar>
				<Go to="/fonts">再找字 ↗</Go>
			</TrialBar>
			{layer && (
				<>
					<div className="layer">
						{selected.map((f, i) => (
							<div key={f.id} style={{ opacity: i === 1 ? opacity / 100 : 1 - opacity / 100 }}>
								<Sample f={f} size={size * 2} text={Array.from(text || "永")[0]} w={weights[f.id]} />
							</div>
						))}
					</div>
					<label className="line">
						疊印比例 <input aria-label="疊印比例" type="range" value={opacity} onChange={e => fade(+e.target.value)} />
						{opacity}%
					</label>
				</>
			)}
			<div className="duo">
				{selected.map(f => (
					<section className="stack" key={f.id}>
						<div className="spread">
							<Go to={"/fonts/" + f.id}>
								<h2>{f.name} ↗</h2>
							</Go>
							<Actions f={f} />
						</div>
						<Weight f={f} w={weights[f.id] ?? 400} set={v => choose({ ...weights, [f.id]: v })} />
						{!layer && <Sample f={f} text={text || "永"} size={size} w={weights[f.id]} />}
						<small>
							{f.count} 碼位　·　{(f.size / 1e6).toFixed(2)} MB　·　OFL
						</small>
						<CopyButton label="複製 CSS" value={css(f, weights[f.id])} />
					</section>
				))}
			</div>
			{ids.length < 2 && (
				<div className="empty">
					<h2>{ids.length ? "再加一套字型。" : "從兩個「永」開始。"}</h2>
					<button className="pill" onClick={() => set({ compare: [...new Set([...ids, "Iansui", "NotoSerifTC"])].slice(0, 2) })}>
						加入範例
					</button>
				</div>
			)}
		</div>
	);
}
function Check() {
	const { text, set } = trial();
	return (
		<div className="stack">
			<textarea aria-label="要檢查的文字" placeholder="貼上要檢查的文字" maxLength={1000} value={text} onChange={e => set({ text: e.target.value })} />
			<div className="spread">
				<small>在本機比對 {codes(text).length} 個不同字元，不會傳送原文。</small>
				<button className="pill" onClick={() => set({ text: "臺灣的鬱金香，𠮷。" })}>
					試試罕用字
				</button>
			</div>
			{text && fonts.map(f => <Match key={f.id} f={f} text={text} />)}
		</div>
	);
}
function Match({ f, text }: { f: Font; text: string }) {
	const { data, isError, refetch } = useMap(f),
		lost = missing(data, text),
		{ reports, save } = useDemo();
	return (
		<div className="stack border-t border-stone-300 pt-6">
			<div className="spread">
				<Go to={"/fonts/" + f.id}>{f.name} ↗</Go>
				{isError ? <button onClick={() => refetch()}>載入失敗，重試</button> : <small>{lost ? (lost.length ? "缺 " + lost.length + " 字" : "全數收錄") : "尚未檢測"}</small>}
			</div>
			<Sample f={f} text={text} size={30} />
			{!!lost?.length && (
				<div className="spread">
					<small>{lost.map(c => c + " " + hex(c)).join("　")}</small>
					<button
						onClick={() => {
							save({ reports: [...new Set([...reports, ...lost.map(c => f.id + " · " + c + " " + hex(c))])] });
							notify("已加入本機缺字需求");
						}}
					>
						模擬回報缺字 ↗
					</button>
				</div>
			)}
		</div>
	);
}
function Pair({ page }: { page: boolean }) {
	const { heading, body, latin, draft, text, set } = trial(),
		[mobile, view] = useState(false),
		h = font(heading)!,
		b = font(body)!;
	const style = latin + ", " + family(h),
		content = "巷子轉角有一間小小的咖啡館。午後三點，陽光斜斜落在桌上。靠窗的座位還空著，來坐一會兒吧。";
	return (
		<div className="stack">
			<div className="line">
				<label>
					標題　
					<SelectFont value={heading} change={id => set({ heading: id })} />
				</label>
				<label>
					西文　
					<select value={latin} onChange={e => set({ latin: e.target.value })}>
						{["Georgia", "Arial", "Courier New"].map(x => (
							<option key={x}>{x}</option>
						))}
					</select>
				</label>
				{page && (
					<>
						<label>
							內文　
							<SelectFont label="內文字型" value={body} change={id => set({ body: id })} />
						</label>
						<button className="pill" onClick={() => view(!mobile)}>
							{mobile ? "桌機預覽" : "手機預覽"}
						</button>
					</>
				)}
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
				{page ? <p style={{ fontFamily: family(b) }}>{content}</p> : <p style={{ fontFamily: style }}>早上 10:30 開門，Open daily until 7 pm.</p>}
			</div>
			<div className="spread">
				<Go className="pill" to={page ? "/tools/pair" : "/tools/preview"}>
					{page ? "返回搭配" : "整頁預覽"} ↗
				</Go>
				<CopyButton label="複製搭配 CSS" value={'h1 { font-family: "' + latin + '", "' + heading + '", serif; }\np { font-family: "' + body + '", serif; }'} />
			</div>
		</div>
	);
}
function Measure() {
	const [q] = useViewParams(),
		[choice, select] = useState<Font["id"]>(),
		id = choice ?? font(q.get("font"))?.id ?? "NotoSerifTC",
		[example, demo] = useState<boolean>(),
		cafe = example ?? q.get("example") === "cafe",
		[text, change] = useState(sentences[2]),
		active = trial(s => s.text);
	const f = font(id)!,
		{ data, isError, refetch } = useMap(f),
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
				<SelectFont
					value={id}
					change={v => {
						select(v as Font["id"]);
						demo(false);
					}}
				/>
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
