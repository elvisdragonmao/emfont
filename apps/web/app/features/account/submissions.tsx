import { authors, font } from "@emfont/catalog";
import { Field, FileButton, Go, Head } from "@emfont/ui";
import { Plus } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { account, notify } from "../state";
import { GithubRelease } from "./release";

type ReviewState = "pending" | "approved" | "changes_requested" | "rejected";
type FontSubmission = {
	id: string;
	family_id: string;
	name: string;
	version: string;
	weight: number;
	description: string;
	license_url: string;
	method: "manual" | "github";
	repository: string | null;
	release_tag: string | null;
	github_asset_name: string | null;
	github_zip_path: string | null;
	auto_update: 0 | 1;
	sync_status: string | null;
	can_toggle_sync: 0 | 1;
	filename: string;
	state: ReviewState;
	review_note: string;
	revision: number;
	job_state: "queued" | "working" | "ready" | "failed" | null;
	published_version: string | null;
};
type AuthorClaimRow = {
	id: string;
	author_slug: string;
	author_name: string;
	note: string;
	state: ReviewState;
	review_note: string;
	revision: number;
};
type Target = { id: string; weight: number };
type Submissions = { fonts: FontSubmission[]; claims: AuthorClaimRow[]; targets: Target[] };
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
	const response = await fetch("/api" + path, { cache: "no-store", ...init });
	const result = await response.json().catch(() => null);
	if (!response.ok || !result) {
		const fallback = response.status === 413 ? "檔案太大，請選擇 32 MiB 以下的字檔。" : response.status === 401 ? "請重新登入後再試。" : "暫時無法連線，請稍後再試。";
		throw new Error(result?.message ?? fallback);
	}
	return result as T;
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : "暫時無法連線，請稍後再試。");
const submitUrl = (family?: string) => "/dashboard/fonts/new" + (family ? "?family=" + encodeURIComponent(family) : "");
const editUrl = (id: string) => "/dashboard/fonts/" + id + "/edit";
const editable = (state: ReviewState) => state === "pending" || state === "changes_requested";
const reviewLabel = { pending: "審核中", approved: "已通過", changes_requested: "待補件", rejected: "未通過" };
const conversionLabel = { queued: "等待轉檔", working: "轉檔中", ready: "已發佈", failed: "轉檔失敗" };

function Status({ state, label }: { state: ReviewState; label?: string }) {
	return <span className={"claimTag " + (state === "approved" ? "approved" : "")}>{label ?? reviewLabel[state]}</span>;
}

function useSubmissions() {
	const userId = account(s => s.user?.id);
	const { key } = useLocation();
	const snapshot = useQuery({
		queryKey: ["my-submissions", userId, key],
		queryFn: ({ signal }) => request<Submissions>("/me/submissions", { signal }),
		gcTime: 0,
		refetchOnWindowFocus: false,
		refetchOnReconnect: false,
		retry: false
	});
	if (snapshot.isLoading) return;
	return { data: snapshot.data, error: snapshot.error?.message, refresh: snapshot.refetch };
}

function SyncControl({ row, refresh }: { row: FontSubmission; refresh: () => Promise<unknown> }) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	async function toggle() {
		setBusy(true);
		setError("");
		try {
			await request("/me/font-submissions/" + row.id + "/auto-update", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ autoUpdate: !row.auto_update, revision: row.revision })
			});
			await refresh();
			notify(row.auto_update ? "已停止自動更新" : "已開啟自動更新");
		} catch (error) {
			setError(errorText(error));
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			{Boolean(row.can_toggle_sync) && (
				<button type="button" className="syncToggle" role="switch" aria-checked={!!row.auto_update} aria-label={row.name + " 自動更新"} disabled={busy} onClick={toggle}>
					自動更新
				</button>
			)}
			{editable(row.state) && !row.sync_status && <p>{row.auto_update ? "通過後自動追蹤正式版" : "手動更新"}</p>}
			{row.sync_status && <p>{row.sync_status}</p>}
			{error && (
				<p role="alert">
					{error} <Go to="/settings#github">檢查授權 ↗</Go>
				</p>
			)}
		</>
	);
}

type Draft = { saved: number; project?: string; familyId?: string; fields: Record<string, string>; autoUpdate: boolean };
const draftKey = () => "github-import:" + account.getState().user?.id;
function readDraft(): Draft | undefined {
	try {
		const draft = JSON.parse(sessionStorage.getItem(draftKey()) || "null");
		if (draft?.fields && Date.now() - draft.saved < 15 * 60 * 1000) return draft;
	} catch {
		return;
	}
}

export function LiveProjects() {
	const { pathname } = useLocation();
	const params = useParams();
	const [query] = useSearchParams();
	const fromGithub = pathname.endsWith("/new") && ["installed", "linked", "failed"].includes(query.get("github") ?? "");
	const [restored] = useState(() => (fromGithub ? readDraft() : undefined));
	const draft = fromGithub ? restored : undefined;
	useEffect(() => {
		if (draft) sessionStorage.removeItem(draftKey());
	}, [draft]);
	const project = params.project ?? draft?.project;
	const snapshot = useSubmissions();
	if (!snapshot) return <p role="status">正在載入字型投稿…</p>;
	if (!snapshot.data) return <p role="alert">{snapshot.error}</p>;
	const { fonts, claims, targets } = snapshot.data;
	const prior = project ? fonts.find(row => row.id === project) : undefined;
	const familyId = query.get("family") ?? draft?.familyId;
	const previous = familyId ? fonts.find(row => row.family_id === familyId && row.state === "approved") : undefined;
	const target = targets.find(row => row.id === (familyId ?? prior?.family_id));

	if ((project && (!prior || !editable(prior.state))) || (familyId && !previous && !target)) {
		return (
			<div className="empty">
				<p>找不到可更新的字型投稿。</p>
				<Go to="/dashboard">返回我的字型 ↗</Go>
			</div>
		);
	}
	if (pathname.endsWith("/new") || prior) return <FontForm key={pathname + (familyId ?? "")} draft={draft} fromGithub={fromGithub} prior={prior} previous={previous} target={target} />;
	const submitted = new Set(fonts.filter(row => row.state === "approved").map(row => row.family_id));
	return (
		<div className="stack mb-16">
			<Head title="我的字型">
				<Go className="pill ink" to={submitUrl()}>
					<Plus />
					新增字型
				</Go>
			</Head>
			{!fonts.length && !targets.length && <div className="empty">投稿的字型與審核進度會顯示在這裡。</div>}
			<div className="projectList">
				{targets
					.filter(target => !submitted.has(target.id))
					.map(target => (
						<div className="projectRow" key={target.id}>
							<div>
								<h2>{font(target.id)?.name ?? target.id}</h2>
								<small>{target.id}</small>
							</div>
							<Status state="approved" label="已認領" />
							<Go className="pill" to={submitUrl(target.id)}>
								送出新版
							</Go>
						</div>
					))}
				{fonts.map(row => (
					<article key={row.id} className="projectRow claimRow fontProject">
						<div>
							<h2>{row.name}</h2>
							<small>
								{row.family_id} · {row.version} · {row.weight} · {row.method === "github" ? row.repository : "手動上傳"}
							</small>
							{row.method === "github" && (
								<div>
									<small>{row.github_zip_path ?? row.github_asset_name ?? row.filename}</small>
								</div>
							)}
						</div>
						<div>
							<Status state={row.state} label={row.job_state ? conversionLabel[row.job_state] : undefined} />
							{row.review_note && <p>{row.review_note}</p>}
							{row.method === "github" && <SyncControl row={row} refresh={snapshot.refresh} />}
							{row.job_state === "failed" && <p>{row.published_version ? "線上仍提供版本 " + row.published_version + "。" : "此字型尚未發佈。"}</p>}
						</div>
						<div className="line flex-wrap">
							{editable(row.state) && (
								<Go to={editUrl(row.id)} className="pill">
									{row.state === "changes_requested" ? "補件" : "編輯"}
								</Go>
							)}
							{row.state === "approved" && fonts.find(s => s.family_id === row.family_id && s.state === "approved")?.id === row.id && (
								<Go to={submitUrl(row.family_id)} className="pill">
									送出新版
								</Go>
							)}
							{row.job_state === "ready" && (
								<a className="pill" href={"/css/" + row.family_id + "/" + row.weight + ".css?version=" + encodeURIComponent(row.version)}>
									取得 CSS ↗
								</a>
							)}
						</div>
					</article>
				))}
			</div>
			<section className="stack">
				<div className="spread">
					<h2>作者認領</h2>
					<Go to="/designer">瀏覽作者 ↗</Go>
				</div>
				{!claims.length && <p className="muted">認領申請與審核結果會顯示在這裡。</p>}
				<div className="projectList">
					{claims.map(claim => (
						<article key={claim.id} className="projectRow claimRow">
							<Go to={"/designer/" + claim.author_slug}>
								<h2>{claim.author_name}</h2>
							</Go>
							<div>
								<Status state={claim.state} label={claim.state === "approved" ? "已認領" : undefined} />
								{claim.review_note && <p>{claim.review_note}</p>}
							</div>
							<Go className="pill" to={"/designer/" + claim.author_slug + "/claim"}>
								{claim.state === "changes_requested" ? "補件" : "查看申請 ↗"}
							</Go>
						</article>
					))}
				</div>
			</section>
		</div>
	);
}

function FontForm({ prior, previous, target, draft, fromGithub }: { prior?: FontSubmission; previous?: FontSubmission; target?: Target; draft?: Draft; fromGithub: boolean }) {
	const go = useNavigate();
	const formRef = useRef<HTMLFormElement>(null);
	const base = prior ?? previous;
	const [method, setMethod] = useState<"manual" | "github">(fromGithub ? "github" : (base?.method ?? "manual"));
	const [autoUpdate, setAutoUpdate] = useState(draft?.autoUpdate ?? (base?.method === "github" ? !!base.auto_update : true));
	const [keepSource, keep] = useState(!!prior && !fromGithub);
	const [file, setFile] = useState<File>();
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState("");
	const retained = keepSource && prior?.method === method;
	const familyId = base?.family_id ?? target?.id;
	const fieldWeight = target?.weight ?? draft?.fields.weight ?? base?.weight ?? 400;
	function saveDraft() {
		if (!formRef.current) return;
		const form = new FormData(formRef.current);
		const fields = Object.fromEntries(["name", "family", "weight", "description", "licenseUrl"].map(k => [k, String(form.get(k) ?? "")]));
		const data: Draft = { saved: Date.now(), project: prior?.id, familyId: prior ? undefined : familyId, fields, autoUpdate };
		try {
			sessionStorage.setItem(draftKey(), JSON.stringify(data));
		} catch {
			notify("暫時無法保留草稿");
		}
	}
	async function send(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError("");
		const form = new FormData(event.currentTarget);
		form.set("method", method);
		if (method === "github") form.set("autoUpdate", autoUpdate ? "1" : "0");
		if (retained) form.set("reuseSource", "yes");
		else if (method === "manual" && file) form.set("file", file);
		else if (!form.get("assetId") || (form.has("archive") && !form.get("zipPath"))) return setError("請選擇要送審的字檔。");
		form.delete("archive");
		if (prior) form.set("revision", String(prior.revision));
		setLoading(true);
		try {
			await request("/me/font-submissions" + (prior ? "/" + prior.id : ""), { method: prior ? "PUT" : "POST", body: form });
			notify("字型版本已送審");
			go("/dashboard", { viewTransition: true });
		} catch (error) {
			setError(errorText(error));
		} finally {
			setLoading(false);
		}
	}
	return (
		<div className="settingsPage">
			<Go to="/dashboard">← 我的字型</Go>
			<Head title={prior ? "編輯送審資料" : familyId ? "送出新版" : "新增字型"} />
			{prior?.review_note && <p className="surface mb-4">{prior.review_note}</p>}
			<form ref={formRef} onSubmit={send} className="stack">
				<section className="surface stack">
					<h2>字檔來源</h2>
					<div className="methodGrid">
						<button type="button" aria-pressed={method === "manual"} onClick={() => setMethod("manual")}>
							手動上傳
						</button>
						<button type="button" aria-pressed={method === "github"} onClick={() => setMethod("github")}>
							GitHub Release
						</button>
					</div>
					{prior?.method === method && (
						<label className="flex items-start gap-3">
							<input className="mt-1 shrink-0" type="checkbox" checked={keepSource} onChange={e => keep(e.target.checked)} />
							<span>沿用 {prior.filename}</span>
						</label>
					)}
					{method === "manual" ? (
						<>
							{!retained && (
								<div className="fileField">
									<FileButton label="選擇字檔" accept=".ttf,.otf" disabled={loading} onFile={setFile} />
									<small>{file?.name ?? "TTF 或 OTF，最大 32 MiB"}</small>
								</div>
							)}
							<Field label="版本號">
								<input name="version" defaultValue={prior?.version} placeholder="1.0.0" maxLength={80} required />
							</Field>
						</>
					) : (
						<>
							{!retained && <GithubRelease initialRepository={base?.repository} onLeave={saveDraft} />}
							<div className="spread">
								<strong>版本更新</strong>
								<div role="group" aria-label="版本更新" className="segmented">
									<button type="button" aria-pressed={autoUpdate} onClick={() => setAutoUpdate(true)}>
										自動追蹤
									</button>
									<button type="button" aria-pressed={!autoUpdate} onClick={() => setAutoUpdate(false)}>
										手動更新
									</button>
								</div>
							</div>
							<small>{autoUpdate ? "審核通過後，自動追蹤新正式版。找不到相符字檔時，請到「我的字型」確認。" : "只匯入這次選取的版本。日後可在「我的字型」送出新版。"}</small>
						</>
					)}
				</section>
				<section className="surface stack">
					<Field label="字型名稱">
						<input name="name" autoComplete="off" defaultValue={draft?.fields.name ?? base?.name ?? (target && font(target.id)?.name)} maxLength={100} required />
					</Field>
					<div className="projectFields">
						<Field label="字型識別碼">
							<input
								name="family"
								defaultValue={familyId ?? draft?.fields.family}
								readOnly={Boolean(familyId)}
								placeholder="IslandMincho"
								maxLength={80}
								pattern={"[A-Za-z0-9][A-Za-z0-9_\\-]*"}
								required
							/>
						</Field>
						<Field label="字重">
							<input type="number" name="weight" min={1} max={1000} defaultValue={fieldWeight} readOnly={Boolean(target)} required />
						</Field>
					</div>
					<Field label="字型介紹">
						<textarea name="description" defaultValue={draft?.fields.description ?? base?.description} rows={4} maxLength={3000} required />
					</Field>
					<Field label="授權來源網址">
						<input name="licenseUrl" type="url" placeholder="https://" defaultValue={draft?.fields.licenseUrl ?? base?.license_url} maxLength={2048} required />
					</Field>
				</section>
				<label className="flex items-start gap-3">
					<input className="mt-1 shrink-0" type="checkbox" name="rightsConfirmed" value="yes" required />
					<span>我確認這份字檔可依所附授權轉製及公開散布。</span>
				</label>
				{error && <p role="alert">{error}</p>}
				<div className="line justify-end">
					<Go className="pill" to="/dashboard">
						取消
					</Go>
					<button className="pill ink" disabled={loading}>
						{loading ? "正在送審…" : "送出審核"}
					</button>
				</div>
			</form>
		</div>
	);
}

export function AuthorClaim({ slug }: { slug: string }) {
	const author = authors.find(row => row.slug === slug);
	const snapshot = useSubmissions();
	const [claimed, setClaimed] = useState<boolean>();
	const [claimError, setClaimError] = useState("");
	useEffect(() => {
		if (!author) return;
		const run = new AbortController();
		request<{ claimed: boolean }>("/author-claims/" + encodeURIComponent(slug), { signal: run.signal })
			.then(value => {
				if (!run.signal.aborted) setClaimed(value.claimed);
			})
			.catch(error => {
				if (!run.signal.aborted) setClaimError(errorText(error));
			});
		return () => run.abort();
	}, [slug, author]);
	const claims = snapshot?.data?.claims.filter(row => row.author_slug === slug);
	const current = claims?.find(row => row.state !== "rejected");
	const previous = claims?.[0];
	return (
		<div className="settingsPage">
			<Go to={author ? "/designer/" + slug : "/designer"}>← 返回作者頁</Go>
			<Head title="認領作者頁" />
			{!author ? (
				<p>找不到作者。</p>
			) : snapshot?.error || claimError ? (
				<p role="alert">{snapshot?.error || claimError}</p>
			) : !snapshot || claimed === undefined ? (
				<p role="status">正在載入認領資料…</p>
			) : claimed ? (
				<div className="surface stack">
					<h2>{author.author}</h2>
					<p>{current?.state === "approved" ? "你已完成認領，可從我的字型送出新版。" : "這個作者頁已完成認領。"}</p>
					<Go className="pill self-start" to="/dashboard">
						前往我的字型 ↗
					</Go>
				</div>
			) : (
				<ClaimForm key={current?.id ?? slug} slug={slug} author={author.author} claim={current} previous={previous} />
			)}
		</div>
	);
}

function ClaimForm({ slug, author, claim, previous }: { slug: string; author: string; claim?: AuthorClaimRow; previous?: AuthorClaimRow }) {
	const [note, setNote] = useState(claim?.note ?? "");
	const [sending, setSending] = useState(false);
	const [error, setError] = useState("");
	const go = useNavigate();
	async function send(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError("");
		setSending(true);
		try {
			await request("/me/author-claims/" + encodeURIComponent(slug), {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ note, revision: claim?.revision ?? null })
			});
			notify("作者認領已送審");
			go("/dashboard", { viewTransition: true });
		} catch (error) {
			setError(errorText(error));
		} finally {
			setSending(false);
		}
	}
	return (
		<form className="surface stack" onSubmit={send}>
			<h2>{author}</h2>
			{previous && (
				<div>
					<Status state={previous.state} />
					{previous.review_note && <p>{previous.review_note}</p>}
				</div>
			)}
			<p>認領成功後，可以提交這位作者的字型新版。</p>
			<Field label="認領說明與證明">
				<textarea rows={6} maxLength={4000} required value={note} onChange={event => setNote(event.target.value)} placeholder="說明你與字型專案的關係，並附上可供審核的連結。" />
			</Field>
			{error && <p role="alert">{error}</p>}
			<button className="pill ink self-start" disabled={sending || !note.trim() || note.trim() === claim?.note.trim()}>
				{sending ? "正在送審…" : "送出審核"}
			</button>
		</form>
	);
}
