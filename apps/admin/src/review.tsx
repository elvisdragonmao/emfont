import { font, reviewState, useDemo, type Submission } from "@emfont/catalog";
import { ArrowUUpLeft, ArrowUpRight, Check } from "@phosphor-icons/react";
import { useState } from "react";
export function Review() {
	const posts = useDemo(s => s.posts);
	const [filter, set] = useState("待審"),
		[type, select] = useState("");
	const items = posts.filter(p => !type || type === p.type);
	const results = items.filter(p => reviewState(p) === filter);
	return (
		<>
			<div className="spread">
				<div className="switch">
					{["待審", "已審查", "補件", "失敗"].map(key => (
						<button aria-pressed={filter === key} key={key} onClick={() => set(key)}>
							{key} <span>{items.filter(p => reviewState(p) === key).length}</span>
						</button>
					))}
				</div>
				<select aria-label="投稿類型" value={type} onChange={e => select(e.target.value)}>
					<option value="">所有類型</option>
					<option value="案例">設計作品</option>
					<option>認領</option>
					<option>版本</option>
				</select>
			</div>
			<div className="reviewGrid localChange" key={filter + type}>
				{results.map(p => (
					<ReviewCard p={p} key={p.id} />
				))}
			</div>
			{!results.length && <p className="blank">這裡目前沒有項目</p>}
		</>
	);
}
function ReviewCard({ p }: { p: Submission }) {
	const save = useDemo(s => s.save),
		[returning, show] = useState(false),
		[reason, set] = useState(p.reply ?? "");
	const status = reviewState(p),
		image = p.images?.[0],
		work = p.type === "案例";
	const url = work ? "/explore/" + p.id : p.type === "版本" ? "/fonts/" + p.target : "/designer/" + p.target;
	function move(state: Submission["state"]) {
		const updated: Submission = { ...p, state: work ? "已公開" : state, reply: state === "補件" ? reason.trim() : "" };
		if (work) updated.review = state === "已公開" ? "已審查" : state === "補件" ? "補件" : "待審";
		save({ posts: useDemo.getState().posts.map(item => (item.id === p.id ? updated : item)) });
	}
	return (
		<article className="reviewCard">
			{image ? (
				<a className="reviewPhoto" href={url} target="_blank" rel="noreferrer">
					<img src={image.src} alt={p.title} />
					<i style={{ left: image.x + "%", top: image.y + "%" }} />
					<span style={{ left: "clamp(4.25rem," + image.x + "%,100% - 4.25rem)", top: image.y + "%" }} className={image.y < 26 ? "below" : ""}>
						{font(p.target)?.name || "待辨識"}
					</span>
				</a>
			) : (
				<div className="paperType">{p.title}</div>
			)}
			<div className="cardBody">
				<div className="spread">
					<small>{work ? "設計作品 · 已公開" : p.type === "認領" ? "作者認領" : "字型版本"}</small>
					<a href={url} target="_blank" rel="noreferrer" aria-label={"查看" + p.title}>
						<ArrowUpRight size={19} />
					</a>
				</div>
				<h2>{p.title}</h2>
				<p>{p.note}</p>
				{p.reply && <p className="notice">補件原因　{p.reply}</p>}
				{returning ? (
					<form
						onSubmit={e => {
							e.preventDefault();
							if (reason.trim()) move("補件");
						}}
					>
						<label>
							補件原因
							<textarea autoFocus value={reason} onChange={e => set(e.target.value)} placeholder="請說明需要調整的地方" required maxLength={500} />
						</label>
						<div className="pair">
							<button type="button" className="pill" onClick={() => show(false)}>
								取消
							</button>
							<button className="pill ink" disabled={!reason.trim()}>
								確認退回
							</button>
						</div>
					</form>
				) : status === "待審" ? (
					<>
						<div className="pair">
							<button className="pill" onClick={() => show(true)}>
								<ArrowUUpLeft />
								退回補件
							</button>
							<button className="pill ink" aria-label="Go 通過" onClick={() => move("已公開")}>
								<Check weight="bold" />
								Go
							</button>
						</div>
						{p.type === "版本" && <button onClick={() => move("失敗")}>標記轉檔失敗</button>}
					</>
				) : (
					<button className="pill" onClick={() => move("待審")}>
						{status === "失敗" ? "重試處理" : "移回待審"}
					</button>
				)}
			</div>
		</article>
	);
}
