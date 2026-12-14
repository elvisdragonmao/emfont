import { font } from "@emfont/catalog";
import { Dropdown, Go } from "@emfont/ui";
import { ArrowUUpLeft, ArrowUpRight, Check } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, publicUrl } from "./api";

type WorkState = "pending" | "approved" | "revision_requested" | "hidden";
type Work = {
	id: string;
	title: string;
	note: string;
	font_id: string | null;
	revision: number;
	marker_x: number | null;
	marker_y: number | null;
	review: WorkState;
	review_note: string | null;
	owner_name: string;
};

type WorkResult = { works: Work[]; more: boolean };
type Submission = {
	id: string;
	account_name: string;
	account_email: string;
	revision: number;
	state: "pending" | "approved" | "changes_requested" | "rejected";
	review_note: string | null;
};
type SubmissionFont = Submission & {
	family_id: string;
	name: string;
	version: string;
	weight: number;
	description: string;
	license_url: string;
	method: string;
	repository: string | null;
	filename: string | null;
	release_tag: string | null;
	job_state: "queued" | "working" | "ready" | "failed" | null;
	published_version: string | null;
};
type Claim = Submission & { author_slug: string; author_name: string; note: string };
const labels = { pending: "待審", approved: "已審查", revision_requested: "補件", hidden: "已隱藏", rejected: "已拒絕" } as const;
type Filter = keyof typeof labels;
type Action = "approve" | "revise" | "reject" | "reopen" | "hide";

function submissionState(item: Submission): Filter {
	if (item.state === "changes_requested") return "revision_requested";
	return item.state;
}

export function Review() {
	const [filter, setFilter] = useState<Filter>("pending");
	const [type, setType] = useState("");
	const [offset, setOffset] = useState(0);
	const works = useQuery({
		queryKey: ["works", filter, offset],
		queryFn: () => api<WorkResult>(`/api/admin/works?state=${filter}&offset=${offset}`),
		enabled: filter !== "rejected" && (type === "" || type === "work")
	});
	const submissions = useQuery({
		queryKey: ["submissions"],
		queryFn: () => api<{ fonts: SubmissionFont[]; claims: Claim[] }>("/api/admin/submissions"),
		enabled: type !== "work"
	});
	function select(next: Filter) {
		setFilter(next);
		setOffset(0);
	}
	const items = filter === "rejected" || (type !== "" && type !== "work") ? [] : (works.data?.works ?? []);
	const fonts = type === "" || type === "font" ? (submissions.data?.fonts ?? []).filter(item => submissionState(item) === filter) : [];
	const claims = type === "" || type === "claim" ? (submissions.data?.claims ?? []).filter(item => submissionState(item) === filter) : [];
	const loading = (filter !== "rejected" && (!type || type === "work") && works.isPending) || (type !== "work" && submissions.isPending);
	const error = (!type || type === "work" ? works.error : null) || (type !== "work" ? submissions.error : null);
	return (
		<>
			<div className="spread">
				<div className="switch">
					{(Object.keys(labels) as Filter[])
						.filter(key => !(key === "rejected" && type === "work") && !(key === "hidden" && type && type !== "work"))
						.map(key => (
							<button aria-pressed={filter === key} key={key} onClick={() => select(key)}>
								{labels[key]}
							</button>
						))}
				</div>
				<Dropdown
					label="投稿類型"
					value={type}
					onChange={value => {
						setType(value);
						select("pending");
					}}
					options={[
						{ value: "", label: "所有類型" },
						{ value: "work", label: "設計作品" },
						{ value: "claim", label: "作者認領" },
						{ value: "font", label: "字型版本" }
					]}
				/>
			</div>
			{error && (
				<p className="notice" role="alert">
					{error.message}
				</p>
			)}
			{loading && <p role="status">正在載入審查項目</p>}
			<div className="reviewGrid localChange" key={filter + type}>
				{items.map(item => (
					<WorkCard item={item} key={item.id} />
				))}
				{fonts.map(item => (
					<SubmissionCard item={item} key={item.id} />
				))}
				{claims.map(item => (
					<SubmissionCard item={item} key={item.id} />
				))}
			</div>
			{!loading && !error && !items.length && !fonts.length && !claims.length && <p className="blank">這裡目前沒有項目</p>}
			{filter !== "rejected" && (!type || type === "work") && (offset > 0 || works.data?.more) && (
				<div className="line">
					<button className="pill" disabled={offset === 0} onClick={() => setOffset(offset - 50)}>
						上一頁作品
					</button>
					<button className="pill" disabled={!works.data?.more} onClick={() => setOffset(offset + 50)}>
						下一頁作品
					</button>
				</div>
			)}
		</>
	);
}

function WorkCard({ item }: { item: Work }) {
	const url = publicUrl("/explore/" + encodeURIComponent(item.id));
	return (
		<article className="reviewCard">
			<a className="reviewPhoto" href={url} target="_blank" rel="noreferrer">
				<img src={`/api/works/${encodeURIComponent(item.id)}/image?v=${encodeURIComponent(item.revision)}`} alt={item.title} loading="lazy" />
				{item.marker_x !== null && item.marker_y !== null && (
					<>
						<i style={{ left: `${item.marker_x}%`, top: `${item.marker_y}%` }} />
						<span className={item.marker_y < 26 ? "below" : ""} style={{ left: `clamp(4.25rem, ${item.marker_x}%, 100% - 4.25rem)`, top: `${item.marker_y}%` }}>
							{font(item.font_id)?.name || "待辨識"}
						</span>
					</>
				)}
			</a>
			<div className="cardBody">
				<div className="spread">
					<small>
						設計作品 · {item.review === "hidden" ? "已隱藏" : "已公開"} · {item.owner_name}
					</small>
					<a href={url} target="_blank" rel="noreferrer" aria-label={`查看${item.title}`}>
						<ArrowUpRight size={19} />
					</a>
				</div>
				<h2>{item.title}</h2>
				<p>{item.note}</p>
				{item.review_note && <p className="notice">審查原因　{item.review_note}</p>}
				<Actions itemId={item.id} state={item.review} table="works" revision={item.revision} />
			</div>
		</article>
	);
}

const jobLabels = { queued: "排隊中", working: "轉檔中", ready: "已完成", failed: "轉檔失敗" };
function SubmissionCard({ item }: { item: SubmissionFont | Claim }) {
	const isFont = "family_id" in item;
	return (
		<article className="reviewCard">
			<div className="paperType">{isFont ? item.name : item.author_name}</div>
			<div className="cardBody">
				<small>
					{isFont ? "字型版本" : "作者認領"} · {item.account_name} · {item.account_email}
				</small>
				<h2>{isFont ? `${item.name} ${item.version} · ${item.weight}` : item.author_name}</h2>
				<p>{isFont ? item.description : item.note}</p>
				{isFont && (
					<div className="line">
						{item.filename && (
							<a className="pill" href={`/api/admin/submissions/${encodeURIComponent(item.id)}/source`}>
								原始檔
							</a>
						)}
						{item.license_url.startsWith("https://") && (
							<a className="pill" href={item.license_url} target="_blank" rel="noreferrer">
								授權
							</a>
						)}
						{item.repository?.startsWith("https://") && (
							<a className="pill" href={item.repository} target="_blank" rel="noreferrer">
								專案{item.release_tag ? ` · ${item.release_tag}` : ""}
							</a>
						)}
					</div>
				)}
				{isFont && item.job_state && (
					<small>
						{jobLabels[item.job_state]}
						{item.published_version ? ` · 已發佈 ${item.published_version}` : ""}
						{item.job_state === "failed" && (
							<>
								{" "}
								· <Go to="/console">前往轉檔任務</Go>
							</>
						)}
					</small>
				)}
				{item.review_note && <p className="notice">審查原因　{item.review_note}</p>}
				{item.state === "pending" && <Actions itemId={item.id} state={submissionState(item)} table="submissions" revision={item.revision} />}
			</div>
		</article>
	);
}

const reasonActions = { revise: "退回補件", reject: "拒絕投稿", hide: "隱藏作品" } as const;
function Actions({ itemId, state, table, revision }: { itemId: string; state: Filter; table: "works" | "submissions"; revision: number }) {
	const cache = useQueryClient();
	const [reasonFor, setReasonFor] = useState<keyof typeof reasonActions | null>(null);
	const [note, setNote] = useState("");
	const move = useMutation({
		mutationFn: (action: Action) =>
			api(`/api/admin/${table}/${encodeURIComponent(itemId)}${table === "works" ? "" : "/review"}`, { action, note: note.trim(), revision, state }, table === "works" ? "PATCH" : "POST"),
		onSuccess: () => Promise.all([cache.invalidateQueries({ queryKey: [table] }), cache.invalidateQueries({ queryKey: ["dashboard"] })])
	});
	return (
		<>
			{reasonFor ? (
				<form
					onSubmit={event => {
						event.preventDefault();
						if (note.trim()) move.mutate(reasonFor);
					}}
				>
					<label>
						審查原因
						<textarea autoFocus required maxLength={500} value={note} onChange={event => setNote(event.target.value)} />
					</label>
					<div className="pair">
						<button
							type="button"
							className="pill"
							disabled={move.isPending}
							onClick={() => {
								setReasonFor(null);
								setNote("");
							}}
						>
							取消
						</button>
						<button className="pill ink" disabled={move.isPending || !note.trim()}>
							{reasonActions[reasonFor]}
						</button>
					</div>
				</form>
			) : (
				<div className="line">
					{state === "pending" && (
						<>
							<button className="pill" disabled={move.isPending} onClick={() => setReasonFor("revise")}>
								<ArrowUUpLeft />
								退回補件
							</button>
							<button className="pill ink" disabled={move.isPending} onClick={() => move.mutate("approve")}>
								<Check weight="bold" />
								通過
							</button>
							{table === "submissions" && (
								<button className="pill" disabled={move.isPending} onClick={() => setReasonFor("reject")}>
									拒絕
								</button>
							)}
						</>
					)}
					{table === "works" && state !== "pending" && (
						<button className="pill" disabled={move.isPending} onClick={() => move.mutate("reopen")}>
							{state === "hidden" ? "恢復公開並移回待審" : "移回待審"}
						</button>
					)}
					{table === "works" && state !== "hidden" && (
						<button className="pill" disabled={move.isPending} onClick={() => setReasonFor("hide")}>
							隱藏
						</button>
					)}
				</div>
			)}
			{move.error && <small role="alert">{move.error.message}</small>}
		</>
	);
}
