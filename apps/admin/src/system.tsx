import { Dropdown, Go } from "@emfont/ui";
import { Cpu, Images, Queue, Users } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, useAccount, useDashboard } from "./api";

type Member = { id: string; name: string; email: string; active: number; role: "admin" | "member" };
const roles = [
	{ value: "member", label: "會員" },
	{ value: "admin", label: "管理員" }
];

export function Members() {
	const cache = useQueryClient();
	const { data: account } = useAccount();
	const [query, search] = useState("");
	const [role, filter] = useState("");
	const [offset, setOffset] = useState(0);
	const members = useQuery({
		queryKey: ["members", query, role, offset],
		queryFn: () => api<{ users: Member[]; more: boolean }>(`/api/admin/users?${new URLSearchParams({ q: query.trim(), role, offset: String(offset) })}`)
	});
	const update = useMutation({
		mutationFn: ({ member, data }: { member: Member; data: { role?: string; active?: boolean } }) => api(`/api/admin/users/${encodeURIComponent(member.id)}`, data, "PATCH"),
		onSuccess: () => cache.invalidateQueries({ queryKey: ["members"] })
	});
	const result = members.data?.users ?? [];
	return (
		<>
			<div className="line toolbar">
				<input
					type="search"
					value={query}
					aria-label="搜尋使用者"
					placeholder="搜尋名稱或電子郵件"
					onChange={e => {
						search(e.target.value);
						setOffset(0);
					}}
				/>
				<Dropdown
					label="篩選角色"
					value={role}
					onChange={value => {
						filter(value);
						setOffset(0);
					}}
					options={[{ value: "", label: "所有角色" }, ...roles]}
				/>
			</div>
			{members.error && <p role="alert">{members.error.message}</p>}
			{members.isPending && <p role="status">正在載入使用者</p>}
			<div className="tableWrap">
				<table className="members">
					<thead>
						<tr>
							<th>使用者</th>
							<th>角色</th>
							<th>狀態</th>
							<th>操作</th>
						</tr>
					</thead>
					<tbody>
						{result.map(member => {
							const self = member.id === account?.user?.id;
							return (
								<tr key={member.id}>
									<td>
										<div className="line">
											<span className="avatar">{[...member.name][0]}</span>
											<div>
												{member.name}
												{self && <small>　我的帳號</small>}
												<small className="block">{member.email}</small>
											</div>
										</div>
									</td>
									<td>
										<Dropdown label={`${member.name}的角色`} value={member.role} disabled={self || update.isPending} onChange={role => update.mutate({ member, data: { role } })} options={roles} />
									</td>
									<td>
										<span className={`flag ${member.active ? "on" : ""}`}>{member.active ? "使用中" : "已停用"}</span>
									</td>
									<td>
										<button className="pill" disabled={self || update.isPending} onClick={() => update.mutate({ member, data: { active: !member.active } })}>
											{member.active ? "停用" : "啟用"}
										</button>
									</td>
								</tr>
							);
						})}
					</tbody>
				</table>
				{!members.isPending && !members.error && !result.length && <div className="blank">找不到使用者</div>}
			</div>
			{(offset > 0 || members.data?.more) && (
				<div className="line">
					<button className="pill" disabled={offset === 0} onClick={() => setOffset(offset - 50)}>
						上一頁
					</button>
					<button className="pill" disabled={!members.data?.more} onClick={() => setOffset(offset + 50)}>
						下一頁
					</button>
				</div>
			)}
			{update.isSuccess && <small role="status">{update.variables.member.name} 的設定已更新</small>}
			{update.error && <small role="alert">{update.error.message}</small>}
		</>
	);
}

const jobStates = { queued: "排隊中", working: "轉檔中", ready: "已完成", failed: "失敗" };
const deliveryStates = { pending: "待送達", sent: "已送達", failed: "送達失敗" };
function date(seconds: number) {
	return new Date(seconds * 1000).toLocaleString("zh-TW");
}

export function System() {
	const cache = useQueryClient();
	const dashboard = useDashboard();
	const retry = useMutation({
		mutationFn: (id: string) => api(`/api/admin/jobs/${encodeURIComponent(id)}/retry`, {}),
		onSuccess: () => cache.invalidateQueries({ queryKey: ["dashboard"] })
	});
	if (dashboard.error) return <p role="alert">{dashboard.error.message}</p>;
	if (!dashboard.data) return <p role="status">正在載入系統狀態</p>;
	const { stats, jobs, runner, discord, reports } = dashboard.data;
	const online = !!runner && Date.now() - runner.seenAt * 1000 < 90_000;
	const metrics = [
		{ title: "使用者", value: stats.users, Icon: Users, to: "/users" },
		{ title: "設計作品", value: stats.works, Icon: Images, to: "/" },
		{ title: "待審項目", value: stats.pending, Icon: Queue, to: "/" },
		{ title: "缺字回報", value: stats.reports, Icon: Cpu, to: "#reports" }
	];
	return (
		<>
			<div className="metrics">
				{metrics.map(({ title, value, Icon, to }) => (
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
						<small>{runner ? `上次連線　${date(runner.seenAt)}` : "尚無連線紀錄"}</small>
					</div>
					<span className={`flag ${online ? "on" : ""}`}>{online ? "已連線" : "離線"}</span>
				</div>
				<div className="jobs">
					{jobs.map(job => (
						<div key={job.id}>
							<b>
								{job.family} · {job.weight}
							</b>
							<small>
								{job.version}
								{job.attempts ? ` · 第 ${job.attempts} 次執行` : ""}
							</small>
							<span>
								{jobStates[job.state]}
								{job.state === "failed" && job.lastError && <small className="block">{job.lastError}</small>}
							</span>
							{job.state === "failed" && (
								<button className="pill" disabled={retry.isPending} onClick={() => retry.mutate(job.id)}>
									重試
								</button>
							)}
						</div>
					))}
				</div>
				{!jobs.length && <small>尚無轉檔任務</small>}
				{retry.error && <small role="alert">{retry.error.message}</small>}
			</section>
			<section className="box stack" id="webhook">
				<div className="spread">
					<h2>Discord 通知</h2>
					<span className={`flag ${discord.enabled ? "on" : ""}`}>{discord.enabled ? "已設定" : "未設定"}</span>
				</div>
				<div className="jobs">
					{discord.deliveries.map(delivery => (
						<div key={delivery.id}>
							<b>{delivery.kind === "work" ? "作品審查" : "系統錯誤"}</b>
							<time>{date(delivery.updated_at)}</time>
							<span>{deliveryStates[delivery.state]}</span>
							<small>
								{delivery.attempts ? `${delivery.attempts} 次` : ""}
								{delivery.last_result ? ` · ${delivery.last_result}` : ""}
							</small>
						</div>
					))}
				</div>
				{!discord.deliveries.length && <small>尚無送達紀錄</small>}
			</section>
			<section className="box stack" id="reports">
				<h2>缺字回報</h2>
				{reports.length ? (
					<div className="jobs">
						{reports.map(report => (
							<div key={`${report.family}:${report.character}`}>
								<b>{report.family}</b>
								<span>
									{report.character} · U+{report.character.codePointAt(0)?.toString(16).toUpperCase()}
								</span>
								<time>{date(report.latest)}</time>
								<small>{report.count} 次</small>
							</div>
						))}
					</div>
				) : (
					<small>尚無回報</small>
				)}
			</section>
		</>
	);
}
