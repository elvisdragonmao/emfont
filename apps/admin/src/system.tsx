import { dispatchUpload, endpoint, reviewState, useDemo, type Member } from "@emfont/catalog";
import { Field, Go } from "@emfont/ui";
import { Cpu, Images, Queue, Users } from "@phosphor-icons/react";
import { useState } from "react";

export function Members() {
	const { members, save, hash, member } = useDemo();
	const [query, search] = useState(""),
		[role, filter] = useState(""),
		[status, setStatus] = useState("");
	const result = members.filter(m => (!role || role === m.role) && m.name.toLowerCase().includes(query.trim().toLowerCase()));
	function update(m: Member, data: Partial<Member>) {
		save({ members: members.map(x => (x.id === m.id ? { ...x, ...data } : x)) });
		setStatus(m.name + " 的設定已更新");
	}
	return (
		<>
			<div className="line toolbar">
				<input type="search" value={query} aria-label="搜尋使用者" placeholder="搜尋使用者" onChange={e => search(e.target.value)} />
				<select value={role} aria-label="篩選角色" onChange={e => filter(e.target.value)}>
					<option value="">所有角色</option>
					<option>會員</option>
					<option>設計師</option>
					<option>管理員</option>
				</select>
				<small>{result.length} 位使用者</small>
			</div>
			<div className="tableWrap">
				<table>
					<thead>
						<tr>
							<th>使用者</th>
							<th>角色</th>
							<th>狀態</th>
							<th>操作</th>
						</tr>
					</thead>
					<tbody>
						{result.map(m => {
							const self = !!member && m.id === (hash || "guest");
							return (
								<tr key={m.id}>
									<td>
										<div className="line">
											<span className="avatar">{m.name[0]}</span>
											{m.name}
											{self && <small>我的帳號</small>}
										</div>
									</td>
									<td>
										<select aria-label={m.name + "的角色"} value={m.role} onChange={e => update(m, { role: e.target.value as Member["role"] })}>
											<option>會員</option>
											<option>設計師</option>
											<option>管理員</option>
										</select>
									</td>
									<td>
										<span className={"flag " + (m.active ? "on" : "")}>{m.active ? "使用中" : "已停用"}</span>
									</td>
									<td>
										<button className="pill" disabled={self} onClick={() => update(m, { active: !m.active })}>
											{m.active ? "停用" : "啟用"}
										</button>
									</td>
								</tr>
							);
						})}
					</tbody>
				</table>
				{!result.length && <div className="blank">找不到使用者</div>}
			</div>
			<small role="status">{status}</small>
		</>
	);
}

const initial = [
	{ task: "思源黑體 · 700", step: "WOFF2 分包", progress: 68 },
	{ task: "源樣黑體 · 400", step: "建立字元索引", progress: 35 },
	{ task: "昭源宋體 · 500", step: "驗證字檔", progress: 0 },
	{ task: "芫荽 · 400", step: "產生樣張", progress: 100 }
];
function advance(jobs: typeof initial) {
	const next = jobs.map(job => (job.progress ? { ...job, progress: Math.min(100, job.progress + 25) } : job));
	let slots = 2 - next.filter(j => j.progress > 0 && j.progress < 100).length;
	return next.map(job => {
		if (job.progress || slots <= 0) return job;
		slots--;
		return { ...job, progress: 15 };
	});
}
export function System() {
	const { members, posts, reports } = useDemo();
	const [jobs, set] = useState(initial);
	const busy = jobs.filter(j => j.progress > 0 && j.progress < 100).length;
	const stats = [
		{ title: "使用者", value: members.length, Icon: Users, to: "/users" },
		{ title: "設計作品", value: posts.filter(p => p.type === "案例").length, Icon: Images, to: "/" },
		{ title: "待審項目", value: posts.filter(p => reviewState(p) === "待審").length, Icon: Queue, to: "/" },
		{ title: "缺字回報", value: reports.length, Icon: Cpu, to: "#reports" }
	];
	return (
		<>
			<div className="metrics">
				{stats.map(({ title, value, Icon, to }) => (
					<Go key={title} to={to} className="box">
						<div className="spread">
							<small>{title}</small>
							<Icon size={19} />
						</div>
						<b>{value}</b>
					</Go>
				))}
			</div>
			<section className="box stack">
				<div className="spread">
					<div>
						<h2>轉檔 Runner</h2>
						<small>vm-01　／　模擬資料</small>
					</div>
					<span className="flag on">運作中　{busy} / 2</span>
				</div>
				<div className="jobs">
					{jobs.map(j => (
						<div key={j.task}>
							<b>{j.task}</b>
							<small>{j.step}</small>
							<progress max="100" value={j.progress} aria-label={j.task} />
							<span>{j.progress === 100 ? "已完成" : j.progress ? j.progress + "%" : "排隊中"}</span>
						</div>
					))}
				</div>
				<button className="pill self-start" onClick={() => set(busy ? advance(jobs) : initial)}>
					{busy ? "模擬下一步" : "重新模擬"}
				</button>
			</section>
			<Webhook />
			<section className="box" id="reports">
				<h2>缺字回報</h2>
				{reports.length ? reports.map(r => <p key={r}>{r}</p>) : <small>尚無回報</small>}
			</section>
		</>
	);
}
function Webhook() {
	const { webhook, save, deliveries } = useDemo();
	const [value, change] = useState(webhook),
		[status, report] = useState(""),
		[busy, wait] = useState(false);
	return (
		<section className="box stack" id="webhook">
			<div className="spread">
				<h2>圖片上傳 Webhook</h2>
				<span className={"flag " + (webhook ? "on" : "")}>{webhook ? "已啟用" : "未設定"}</span>
			</div>
			<form
				className="stack"
				onSubmit={e => {
					e.preventDefault();
					const url = endpoint(value.trim());
					if (!url) return report("請輸入有效的 HTTPS 網址。");
					save({ webhook: url, deliveries: [] });
					change(url);
					report("已儲存並啟用");
				}}
			>
				<Field label="接收網址">
					<input
						type="url"
						placeholder="https://example.com/webhook"
						value={value}
						required
						onChange={e => {
							change(e.target.value);
							report("");
						}}
					/>
				</Field>
				<small>接收網址儲存在此瀏覽器。發佈或更換作品圖片、上傳頭像時會送出 JSON。包含事件、時間和作品連結，不含圖片檔或電子郵件。接收端須允許跨來源 POST。</small>
				<div className="line">
					<button className="pill ink" disabled={!value.trim() || value === webhook || busy}>
						儲存並啟用
					</button>
					{webhook && (
						<>
							<button
								type="button"
								className="pill"
								disabled={busy || value !== webhook}
								onClick={async () => {
									wait(true);
									report("");
									try {
										await dispatchUpload({ kind: "test" });
									} finally {
										wait(false);
									}
								}}
							>
								{busy ? "傳送中…" : "傳送測試"}
							</button>
							<button
								type="button"
								disabled={busy}
								onClick={() => {
									save({ webhook: "", deliveries: [] });
									change("");
									report("已停用並移除網址");
								}}
							>
								停用
							</button>
						</>
					)}
					<small role="status">{status}</small>
				</div>
			</form>
			{!!deliveries.length && (
				<div className="jobs">
					{deliveries.map((d, i) => (
						<div key={i}>
							<span>{d.kind}</span>
							<time>{new Date(d.time).toLocaleString("zh-TW")}</time>
							<small>{d.result}</small>
						</div>
					))}
				</div>
			)}
		</section>
	);
}
