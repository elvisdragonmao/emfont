import { css, font } from "@emfont/catalog";
import { CopyButton, Go, Head, Row } from "@emfont/ui";
import { useState } from "react";
import { useParams } from "react-router";
import { Actions, CompareSelection, Sample, Share, TrialBar, Weight } from "../fonts/common";
import "../fonts/type.css";
import { tools } from "../guide/content";
import Missing from "../not-found";
import { trial } from "../state";
import { Analyze } from "./analyze";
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
			) : (
				<Analyze />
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
						<Weight f={f} w={weights[f.id] ?? (f.available.includes(400) ? 400 : f.min)} set={v => choose({ ...weights, [f.id]: v })} />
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
