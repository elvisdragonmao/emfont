import { font, fonts, useDemo, type Submission } from "@emfont/catalog";
import { Go, Head, Row } from "@emfont/ui";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider, useLocation, useSearchParams } from "react-router";
import "./style.css";
const paths = [
	["/", "團隊審核"],
	["/fonts", "收錄字型"],
	["/console", "系統管理"]
];
function Admin() {
	const path = useLocation().pathname;
	return (
		<main className="wrap">
			<div className="spread py-10">
				<a href="/" className="line">
					<img width="108" src="/cafe/logo.svg" alt="emfont" />
					回到公開站 ↗
				</a>
				<small>團隊工作檯　／　本機示範</small>
			</div>
			<div className="workspace">
				<nav className="stack">
					{paths.map(([to, title]) => (
						<Go key={to} to={to} className={"pill " + (path === to ? "ink" : "")}>
							{title}
						</Go>
					))}
				</nav>
				<div className="stack">
					<Head title={paths.find(([to]) => to === path)?.[1] || "編輯收錄資料"} />
					{path === "/fonts" ? <Families /> : path === "/fonts/edit" ? <Edit /> : path === "/console" ? <System /> : <Review />}
				</div>
			</div>
		</main>
	);
}
function Families() {
	const { posts } = useDemo();
	return (
		<div>
			{fonts.map(f => (
				<Row key={f.id} title={f.name} meta={posts.find(p => p.type === "版本" && p.state === "已公開" && p.target === f.id)?.title || f.version} to={"/fonts/edit?id=" + f.id} />
			))}
		</div>
	);
}
function Edit() {
	const [q] = useSearchParams(),
		f = font(q.get("id")) ?? fonts[0],
		{ edits, save } = useDemo(),
		[note, set] = useState(edits[f.id] || f.note),
		[done, finish] = useState(false);
	return (
		<>
			<h2>{f.name}</h2>
			<textarea
				aria-label="介紹"
				value={note}
				onChange={e => {
					set(e.target.value);
					finish(false);
				}}
			/>
			<button
				className="pill ink"
				disabled={!note.trim()}
				onClick={() => {
					save({ edits: { ...edits, [f.id]: note } });
					finish(true);
				}}
			>
				{done ? "已儲存至本機" : "儲存介紹"}
			</button>
			<a href={"/fonts/" + f.id}>查看字型詳情 ↗</a>
		</>
	);
}
function System() {
	const { posts, reports, reset } = useDemo();
	return (
		<>
			<p>靜態原型。這個工作檯不具正式權限，也不會執行字型轉換。</p>
			<p>
				本機紀錄　{posts.length} 筆投稿　／　{reports.length} 筆缺字
			</p>
			<button
				className="pill"
				onClick={() => {
					if (confirm("確定重設本機示範資料？")) reset();
				}}
			>
				重設本機示範資料
			</button>
		</>
	);
}
function Review() {
	const { posts } = useDemo(),
		[filter, set] = useState("待審"),
		results = posts.filter(p => p.state === filter);
	return (
		<>
			<div className="line">
				{["待審", "補件", "失敗", "已公開"].map(name => (
					<button key={name} className="pill" aria-pressed={filter === name} onClick={() => set(name)}>
						{name} {posts.filter(p => p.state === name).length}
					</button>
				))}
			</div>
			{!results.length && <p>這個佇列目前是空的。</p>}
			{results.map(p => (
				<ReviewItem key={p.id} item={p} />
			))}
		</>
	);
}
function ReviewItem({ item: p }: { item: Submission }) {
	const { submit } = useDemo(),
		[reason, set] = useState(p.reply || "");
	function move(state: Submission["state"]) {
		submit({ ...p, state, reply: state === "補件" ? reason : state === "失敗" ? "模擬轉檔失敗，原版本未變更。" : "" });
	}
	return (
		<details className="border-t border-stone-300 py-5">
			<summary>
				{p.type}　／　{p.title}　{font(p.target)?.name}
			</summary>
			<div className="stack py-8">
				<p>{p.note}</p>
				{p.images?.map((im, i) => (
					<figure key={i}>
						<img src={im.src} alt={p.title} />
						<figcaption>
							{font(im.tag)?.name || "待辨識"}　({im.x.toFixed(0)}%, {im.y.toFixed(0)}%)
						</figcaption>
					</figure>
				))}
				{p.state === "待審" ? (
					<>
						<input placeholder="補件原因" value={reason} onChange={e => set(e.target.value)} />
						<div className="line">
							<button disabled={!reason.trim()} className="pill" onClick={() => move("補件")}>
								退回補件
							</button>
							{p.type === "版本" && <button onClick={() => move("失敗")}>模擬處理失敗</button>}
							<button className="pill ink" onClick={() => move("已公開")}>
								通過並模擬發布
							</button>
						</div>
					</>
				) : p.state === "失敗" ? (
					<button onClick={() => move("待審")}>重試處理</button>
				) : p.state === "已公開" ? (
					<a href={p.type === "版本" ? "/fonts/" + p.target + "#versions" : p.type === "案例" ? "/explore/" + p.id : "/dashboard/author"}>查看結果 ↗</a>
				) : (
					<p>{p.reply}</p>
				)}
			</div>
		</details>
	);
}
useDemo.persist.rehydrate();
window.addEventListener("storage", e => {
	if (e.key === "emfont-demo-v1") useDemo.persist.rehydrate();
});
const router = createBrowserRouter([{ path: "*", Component: Admin }], { basename: "/admin" });
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
