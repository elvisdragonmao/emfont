import { useDemo } from "@emfont/catalog";
import { Dialog, Go } from "@emfont/ui";
import { useState } from "react";
import { useLocation } from "react-router";
import { GithubIcon } from "../github";

// Replace this fixture with the signed-in user's OAuth identity and owned repositories.
// Never accept free-form repository URLs as evidence of ownership.
const account = {
	login: "island-type",
	repositories: [
		{ name: "island-mincho", tag: "v1.02" },
		{ name: "alley-script", tag: "v0.9" },
		{ name: "paper-sans", tag: "v1.3" }
	]
};
export function useGithub() {
	const { hash, connections, save } = useDemo();
	const key = hash || "guest";
	const linked = connections[key] === account.login;
	return {
		linked,
		login: account.login,
		repositories: linked ? account.repositories.map(r => ({ ...r, fullName: account.login + "/" + r.name, url: "https://github.com/" + account.login + "/" + r.name })) : [],
		connect: (value: boolean) => save({ connections: { ...connections, [key]: value ? account.login : "" } })
	};
}
export function GithubSettings() {
	const { linked, login, connect } = useGithub(),
		[open, show] = useState(false);
	const { state } = useLocation();
	const back = state?.fromProject;
	return (
		<section className="surface stack" id="github">
			<h2>連結帳號</h2>
			<div className="spread">
				<div className="line">
					<GithubIcon size={34} />
					<div>
						<strong>GitHub</strong>
						<p className="muted">{linked ? "@" + login : "從自己的公開儲存庫選擇字型專案。"}</p>
					</div>
				</div>
				<button className="pill" onClick={() => show(true)}>
					{linked ? "解除綁定" : "綁定 GitHub"}
				</button>
			</div>
			{back && (
				<Go className="pill self-start" to={back} state={{ draft: state.draft }}>
					返回字型專案 →
				</Go>
			)}
			{open && (
				<Dialog label={linked ? "解除綁定" : "綁定 GitHub"} close={() => show(false)}>
					<div className="stack">
						<div className="line">
							<GithubIcon size={38} />
							<h2>@{login}</h2>
						</div>
						<p>{linked ? "解除後無法選取新的儲存庫，已儲存的字型專案會保留。" : "連結後可選擇此帳號擁有的公開儲存庫，使用最新的 Release 作為字型版本。"}</p>
						<small>這項設定只儲存在這台裝置，不會變更 GitHub 的授權。</small>
						<div className="line justify-end">
							<button className="pill" onClick={() => show(false)}>
								取消
							</button>
							<button
								className="pill ink"
								onClick={() => {
									connect(!linked);
									show(false);
								}}
							>
								{linked ? "確認解除" : "確認綁定"}
							</button>
						</div>
					</div>
				</Dialog>
			)}
		</section>
	);
}
