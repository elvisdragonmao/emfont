import { font, useDemo, type Project } from "@emfont/catalog";
import { Dialog, Go, Head } from "@emfont/ui";
import { ArrowUpRight, FileArrowUp, GithubLogo, Plus } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import Missing from "../not-found";
import { notify } from "../state";

const methodName = (p: Project) => (p.method === "manual" ? "手動更新" : "GitHub Release");
const route = (p: Project) => "/dashboard/fonts/" + p.id;
export function Projects({ children }: { children: ReactNode }) {
	const { hash, projects, posts } = useDemo();
	const { project } = useParams(),
		{ pathname } = useLocation();
	const owned = projects.filter(p => !p.owner || p.owner === (hash || "guest"));
	const current = owned.find(p => p.id === project);
	const claims = posts.filter(p => p.type === "認領" && (!p.owner || p.owner === (hash || "guest")));
	if (project && !current) return <Missing />;
	if (pathname.endsWith("/edit") || pathname.endsWith("/new")) return <EditProject key={project || "new"} initial={current} />;
	if (current)
		return (
			<div className="settingsPage">
				<Go to="/dashboard">← 我的字型</Go>
				<Head title={current.name}>
					<Go className="pill ink" to={route(current) + "/edit"}>
						編輯字型
					</Go>
				</Head>
				<div className="surface stack">
					{current.description && <p className="text-xl">{current.description}</p>}
					<ul className="facts">
						<li>
							<span>版本</span>
							{current.version}
						</li>
						<li>
							<span>維護方式</span>
							{methodName(current)}
						</li>
						{current.method === "manual" ? (
							<li>
								<span>字檔</span>
								{current.file || "尚未選擇"}
							</li>
						) : (
							<li>
								<span>專案來源</span>
								<a href={current.repo + "/releases"} target="_blank" rel="noreferrer">
									{current.repo.replace("https://github.com/", "")} ↗
								</a>
							</li>
						)}
					</ul>
				</div>
			</div>
		);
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
							<Go to={route(p) + "/edit"} className="pill">
								編輯
							</Go>
							<Go className="pill" to={route(p)}>
								查看 <ArrowUpRight />
							</Go>
						</div>
					</div>
				))}
			</div>
			<details className="surface mt-8">
				<summary>收藏字型</summary>
				<div className="mt-6">{children}</div>
			</details>
			{claims.length > 0 && (
				<details className="surface mt-4">
					<summary>認領紀錄</summary>
					{claims.map(p => (
						<div className="spread mt-5" key={p.id}>
							{p.title} · {p.state}
							<small>{p.reply}</small>
							{p.state === "補件" && <Go to={"/designer/" + p.target + "/claim?edit=" + p.id}>補件 ↗</Go>}
						</div>
					))}
				</details>
			)}
		</>
	);
}
function EditProject({ initial }: { initial?: Project }) {
	const { projects, save, hash } = useDemo(),
		go = useNavigate();
	const [p, update] = useState<Project>(initial ?? { name: "", id: "", version: "", description: "", repo: "", file: "", method: "manual" });
	const [error, report] = useState("");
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
				onSubmit={e => {
					e.preventDefault();
					const repo = p.repo
						.trim()
						.replace(/\/+$/, "")
						.replace(/\.git$/, "");
					if (!p.name.trim() || !p.version.trim()) return report("請填寫字型名稱和版本。");
					if (p.method === "github" && !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(repo)) return report("請輸入完整的 GitHub 專案網址。");
					const next = { ...p, name: p.name.trim(), version: p.version.trim(), repo, id: p.id || crypto.randomUUID(), owner: hash || "guest" };
					save({ projects: initial ? projects.map(x => (x.id === initial.id ? next : x)) : [next, ...projects] });
					notify("已儲存字型專案");
					go(route(next), { viewTransition: true });
				}}
			>
				<section className="surface stack">
					<div className="projectFields">
						<label>
							字型名稱
							<input required maxLength={64} value={p.name} onChange={e => patch({ name: e.target.value })} placeholder="例　島嶼明朝" />
						</label>
						<label>
							版本
							<input required maxLength={32} value={p.version} onChange={e => patch({ version: e.target.value })} placeholder="1.0" />
						</label>
					</div>
					<label>
						字型介紹
						<textarea rows={3} maxLength={800} value={p.description} onChange={e => patch({ description: e.target.value })} />
					</label>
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
					{p.method === "github" ? (
						<label>
							GitHub 專案網址
							<input type="url" value={p.repo} required onChange={e => patch({ repo: e.target.value })} placeholder="https://github.com/owner/repo" />
							<small>儲存發行來源，尚未啟用自動同步。</small>
						</label>
					) : (
						<label>
							選擇字檔
							<input type="file" accept=".ttf,.otf,.woff2,.woff" onChange={e => patch({ file: e.target.files?.[0]?.name || p.file })} />
							<small>{p.file && p.file + "　"}僅記錄檔名，可稍後補上。</small>
						</label>
					)}
				</section>
				{error && <p role="alert">{error}</p>}
				<div className="line justify-end">
					<Go className="pill" to={initial ? route(initial) : "/dashboard"}>
						取消
					</Go>
					<button className="pill ink">儲存專案</button>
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
						{active.images?.map((im, i) => (
							<figure key={i}>
								<img src={im.src} alt={active.title} />
								<figcaption>{font(im.tag)?.name || "待辨識"}</figcaption>
							</figure>
						))}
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
