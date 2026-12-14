import { useDemo, type Project } from "@emfont/catalog";
import { Dialog } from "@emfont/ui";
import { useState } from "react";
import { notify } from "../state";
export function NewVersion({ project }: { project: Project }) {
	const { projects, save } = useDemo();
	const [open, show] = useState(false),
		[number, set] = useState(""),
		[file, choose] = useState(""),
		[error, report] = useState("");
	function close() {
		show(false);
		set("");
		choose("");
		report("");
	}
	return (
		<>
			<button className="pill" onClick={() => show(true)}>
				新增版本
			</button>
			{open && (
				<Dialog label="新增版本" close={close}>
					<form
						className="stack versionFields"
						onSubmit={e => {
							e.preventDefault();
							const version = number.trim();
							if (!version || !file) return report("請填寫版本號並選擇字檔。");
							if (version === project.version || project.history?.some(v => v.version === version)) return report("這個版本號已經使用過了。");
							const history = [{ version: project.version, file: project.file }, ...(project.history ?? [])];
							save({ projects: projects.map(p => (p.id === project.id ? { ...p, version, file, history } : p)) });
							close();
							notify("版本已更新");
						}}
					>
						<h2>{project.name}</h2>
						<small>目前版本　{project.version}</small>
						<label>
							新版本號
							<input value={number} onChange={e => set(e.target.value)} required maxLength={32} placeholder="例如 1.1.0" />
						</label>
						<label>
							選擇新字檔
							<input required type="file" accept=".woff,.woff2,.ttf,.otf" onChange={e => choose(e.target.files?.[0]?.name || "")} />
						</label>
						{error && <p role="alert">{error}</p>}
						<button className="pill ink">儲存新版本</button>
					</form>
				</Dialog>
			)}
		</>
	);
}
