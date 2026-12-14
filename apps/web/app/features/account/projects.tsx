import { font, useDemo, type Project } from "@emfont/catalog";
import { Dialog, Field, FileButton, Go, Head } from "@emfont/ui";
import { ArrowUpRight, FileArrowUp, Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { previewFont } from "../fonts/local-face";
import { GithubIcon as GithubLogo } from "../github";
import Missing from "../not-found";
import { notify } from "../state";
import { useGithub } from "./github";
import { NewVersion } from "./versions";

const methodName = (p: Project) => (p.method === "manual" ? "手動更新" : "GitHub Release");
const route = (p: Project) => "/fonts/" + p.id;
export function Projects() {
	const { hash, projects, posts } = useDemo();
	const { project } = useParams(),
		{ pathname } = useLocation();
	const owned = projects.filter(p => !p.owner || p.owner === (hash || "guest"));
	const current = owned.find(p => p.id === project);
	const claims = posts.filter(p => p.type === "認領" && (!p.owner || p.owner === (hash || "guest")));
	if (project && !current) return <Missing />;
	if (pathname.endsWith("/edit") || pathname.endsWith("/new")) return <EditProject key={project || "new"} initial={current} />;
	return (
		<>
			<Head title="我的字型">
				<Go className="pill ink" to="/dashboard/fonts/new">
					<Plus />
					新增字型
				</Go>
			</Head>
			<div className="projectList">
				{owned.map(p => (
					<div className="projectRow" key={p.id}>
						<Go to={route(p)}>
							<h2>{p.name}</h2>
							<small>{p.version}</small>
						</Go>
						<span className="line">
							{p.method === "manual" ? <FileArrowUp size={21} /> : <GithubLogo size={21} />}
							{methodName(p)}
						</span>
						<div className="line">
							<Go to={"/dashboard/fonts/" + p.id + "/edit"} className="pill">
								編輯
							</Go>
							{p.method === "manual" && <NewVersion project={p} />}
							<Go className="pill" to={route(p)}>
								查看 <ArrowUpRight />
							</Go>
						</div>
					</div>
				))}
				{claims.map(p => (
					<div className="projectRow claimRow" key={p.id}>
						<Go to={"/designer/" + p.target}>
							<h2>{p.title}</h2>
							<small>作者認領</small>
						</Go>
						<div>
							<span className={"claimTag " + (p.state === "已公開" ? "approved" : "")}>{p.state === "已公開" ? "已認領" : p.state}</span>
							{p.reply && <p>{p.reply}</p>}
						</div>
						<div className="line">
							{(p.state === "補件" || p.state === "失敗") && (
								<Go className="pill" to={"/designer/" + p.target + "/claim?edit=" + p.id}>
									補件
								</Go>
							)}
							<Go className="pill" to={"/designer/" + p.target}>
								查看 <ArrowUpRight />
							</Go>
						</div>
					</div>
				))}
			</div>
		</>
	);
}
function EditProject({ initial }: { initial?: Project }) {
	const { projects, save, hash } = useDemo(),
		go = useNavigate();
	const github = useGithub();
	const { pathname, state } = useLocation();
	const [p, update] = useState<Project>(state?.draft ?? initial ?? { name: "", id: "", version: "", description: "", repo: "", file: "", method: "manual" });
	const [error, report] = useState("");
	const [selected, selectFile] = useState<File>();
	const chosen = github.repositories.find(r => r.url === p.repo);
	const auto = p.method === "github";
	function patch(change: Partial<Project>) {
		update({ ...p, ...change });
		report("");
	}
	return (
		<div className="settingsPage">
			<Go to="/dashboard">← 我的字型</Go>
			<Head title={initial ? "編輯字型" : "新增字型"} />
			<form
				className="stack"
				onSubmit={async e => {
					e.preventDefault();
					if (!p.name.trim()) return report("請填寫字型名稱。");
					if (!auto && !p.version.trim()) return report("請填寫版本號。");
					if (auto && !chosen) return report("請選擇綁定帳號下的儲存庫。");
					const next: Project = {
						...p,
						name: p.name.trim(),
						version: auto ? chosen!.tag : p.version.trim(),
						repo: auto ? chosen!.url : "",
						file: auto ? "" : p.file,
						id: initial?.id ?? crypto.randomUUID(),
						owner: hash || "guest"
					};
					try {
						if (auto || selected) await previewFont(next.id, auto ? undefined : selected);
					} catch {
						return report("無法讀取字檔，請重新選擇。");
					}
					save({ projects: initial ? projects.map(x => (x.id === initial.id ? next : x)) : [next, ...projects] });
					notify("已儲存字型專案");
					go("/dashboard", { viewTransition: true });
				}}
			>
				<section className="surface stack">
					<Field label="字型名稱">
						<input required maxLength={64} value={p.name} onChange={e => patch({ name: e.target.value })} placeholder="例　島嶼明朝" />
					</Field>
					<Field label="字型介紹">
						<textarea rows={3} maxLength={800} value={p.description} onChange={e => patch({ description: e.target.value })} />
					</Field>
				</section>
				<section className="surface stack">
					<h2>維護方式</h2>
					<div className="methodGrid">
						<button type="button" aria-pressed={p.method === "github"} onClick={() => patch({ method: "github" })}>
							<GithubLogo size={26} />
							GitHub Release<small>綁定公開專案的發行版本</small>
						</button>
						<button type="button" aria-pressed={p.method === "manual"} onClick={() => patch({ method: "manual" })}>
							<FileArrowUp size={26} />
							手動更新<small>自行選擇每一版的字檔</small>
						</button>
					</div>
					{auto ? (
						github.linked ? (
							<Field label="選擇儲存庫">
								<select
									value={chosen?.url ?? ""}
									required
									onChange={e => {
										patch({ repo: e.target.value });
									}}
								>
									<option value="">選擇 @{github.login} 的公開儲存庫</option>
									{github.repositories.map(r => (
										<option key={r.url} value={r.url}>
											{r.fullName}
										</option>
									))}
								</select>
								{chosen && <small>最新 Release　{chosen.tag}</small>}
							</Field>
						) : (
							<div className="bindPrompt">
								<p>請先到帳號設定綁定 GitHub，再選擇你擁有的公開儲存庫。</p>
								<Go className="pill" to="/settings#github" state={{ fromProject: pathname, draft: p }}>
									前往綁定 ↗
								</Go>
							</div>
						)
					) : (
						<div className="projectFields manualFields">
							<Field label="版本號">
								<input required maxLength={32} value={p.version} onChange={e => patch({ version: e.target.value })} placeholder="1.0.0" />
							</Field>
							<div className="fileField">
								<FileButton
									label="選擇字檔"
									accept=".ttf,.otf,.woff2,.woff"
									onFile={file => {
										selectFile(file);
										patch({ file: file.name });
									}}
								/>
								<small>{p.file || "可稍後補上字檔"}</small>
							</div>
						</div>
					)}
				</section>
				{initial?.history?.length && !auto ? (
					<details className="surface">
						<summary>先前版本</summary>
						<ul className="facts">
							{initial.history.map(v => (
								<li key={v.version}>
									<b>{v.version}</b>
									<span>{v.file}</span>
								</li>
							))}
						</ul>
					</details>
				) : null}
				{error && <p role="alert">{error}</p>}
				<div className="line justify-end">
					<Go className="pill" to="/dashboard">
						取消
					</Go>
					<button disabled={auto && !chosen} className="pill ink">
						儲存專案
					</button>
				</div>
			</form>
		</div>
	);
}
export function MyWorks() {
	const { hash, posts } = useDemo();
	const list = posts.filter(p => p.type === "案例" && (!p.owner || p.owner === (hash || "guest")));
	const [opened, open] = useState("");
	const active = list.find(p => p.id === opened);
	return (
		<>
			<Head title="我的作品">
				<Go to="/explore/submit" className="pill ink">
					<Plus />
					新增作品
				</Go>
			</Head>
			<div className="projectGallery">
				{list.map(p => (
					<article key={p.id}>
						<button onClick={() => open(p.id)} className="block w-full text-left">
							<img src={p.images?.[0]?.src} alt={p.title} />
							<span className="spread mt-4">
								<strong>{p.title}</strong>
								<small>{p.state}</small>
							</span>
						</button>
						<div className="spread mt-2">
							<small>{font(p.target)?.name || "待辨識"}</small>
							<Go to={"/explore/submit?edit=" + p.id}>編輯 ↗</Go>
						</div>
					</article>
				))}
			</div>
			{!list.length && <div className="empty">還沒有發佈的設計作品。</div>}
			{active && (
				<Dialog label={active.title} close={() => open("")}>
					<div className="stack">
						<h2>{active.title}</h2>
						<p>{active.note}</p>
						{active.reply && <small>{active.reply}</small>}
						{active.images?.[0] && (
							<figure>
								<img src={active.images[0].src} alt={active.title} />
								<figcaption>{font(active.target)?.name || "待辨識"}</figcaption>
							</figure>
						)}
						{active.state === "已公開" && <Go to={"/explore/" + active.id}>查看公開作品 ↗</Go>}
						<Go className="pill" to={"/explore/submit?edit=" + active.id}>
							編輯作品
						</Go>
					</div>
				</Dialog>
			)}
		</>
	);
}
