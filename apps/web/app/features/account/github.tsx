import { useDemo } from "@emfont/catalog";
import { Dialog, Go } from "@emfont/ui";
import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { GithubIcon } from "../github";

import { accountRequest, applyAccount, production, account as session } from "../state";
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
	const login = session(s => s.user?.githubLogin || "");
	type Repo = { name: string; tag: string; fullName: string; url: string };
	const [repos, set] = useState<Repo[]>([]),
		[loading, wait] = useState(false),
		[error, report] = useState("");
	useEffect(() => {
		if (!production || !login) return;
		let active = true;
		wait(true);
		report("");
		set([]);
		accountRequest<{ repositories: Repo[] }>("/github/repos")
			.then(r => {
				if (active) set(r.repositories);
			})
			.catch(e => {
				if (active) report(e.message);
			})
			.finally(() => {
				if (active) wait(false);
			});
		return () => {
			active = false;
		};
	}, [login]);
	if (production) return { linked: !!login, login, repositories: login ? repos : [], loading, error, connect: () => {} };

	return {
		linked,
		loading,
		error,
		login: account.login,
		repositories: linked ? account.repositories.map(r => ({ ...r, fullName: account.login + "/" + r.name, url: "https://github.com/" + account.login + "/" + r.name })) : [],
		connect: (value: boolean) => save({ connections: { ...connections, [key]: value ? account.login : "" } })
	};
}
export function GithubSettings() {
	return production ? <LinkedAccount /> : <DemoSettings />;
}
function LinkedAccount() {
	const { user, providers } = session(),
		[query] = useSearchParams();
	const login = user?.githubLogin;
	const [busy, wait] = useState(false),
		[error, report] = useState("");
	const result = query.get("github");
	async function connect() {
		if (login && !confirm("解除 GitHub 連結後，無法選擇新的儲存庫。確定解除？")) return;
		wait(true);
		report("");
		try {
			if (login) applyAccount(await accountRequest("/github", "DELETE"));
			else location.assign((await accountRequest<{ url: string }>("/github", "POST")).url);
		} catch (e) {
			report(e instanceof Error ? e.message : "連結失敗，請稍後再試。");
		} finally {
			wait(false);
		}
	}
	return (
		<section className="surface stack" id="github">
			<h2>GitHub</h2>
			<div className="spread">
				<p>{login ? "已連結 @" + login : providers.github ? "綁定後可選擇自己的公開儲存庫，使用 GitHub Release 更新字型。" : "GitHub 綁定服務暫時無法使用。"}</p>
				{(login || providers.github) && (
					<button className="pill" disabled={busy} onClick={connect}>
						{login ? "解除綁定" : "綁定 GitHub"}
					</button>
				)}
			</div>
			{error ? <p role="alert">{error}</p> : result && result !== "linked" && <p role="alert">{result === "conflict" ? "這個 GitHub 帳號已有綁定。" : "未完成 GitHub 綁定，請重新操作。"}</p>}
		</section>
	);
}
function DemoSettings() {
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
