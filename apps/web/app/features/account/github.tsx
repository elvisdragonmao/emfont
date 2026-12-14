import { useDemo } from "@emfont/catalog";
import { Dialog, Go } from "@emfont/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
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
	return {
		linked,
		login: account.login,
		repositories: linked ? account.repositories.map(r => ({ ...r, fullName: account.login + "/" + r.name, url: "https://github.com/" + account.login + "/" + r.name })) : [],
		connect: (value: boolean) => save({ connections: { ...connections, [key]: value ? account.login : "" } })
	};
}
type Access = {
	installUrl: string;
	installed: boolean;
	repositories: { fullName: string }[];
};

export function useGithubApp() {
	const login = session(s => s.user?.githubLogin);
	const access = useQuery({
		queryKey: ["github", "repositories", login],
		queryFn: () => accountRequest<Access>("/github/repos"),
		enabled: !!login,
		retry: false,
		gcTime: 0
	});
	return { login, ...access };
}

export function GithubAccess({ access, onLeave }: { access: ReturnType<typeof useGithubApp>; onLeave?: () => void }) {
	if (access.isError)
		return (
			<div className="bindPrompt">
				<p role="alert">{access.error?.message}</p>
				<button type="button" className="pill" onClick={() => void access.refetch()}>
					再試一次
				</button>
			</div>
		);
	if (!access.data) return <p role="status">正在確認 GitHub 授權…</p>;
	const { installed, installUrl, repositories } = access.data;
	return (
		<div className="bindPrompt">
			<div>
				<div className="line">
					<GithubIcon size={22} />
					<strong>{installed ? (onLeave ? "@" + access.login : "字型專案") : "連結字型專案"}</strong>
				</div>
				<small>{installed ? (repositories.length ? "已授權 " + repositories.length + " 個公開儲存庫" : "請授權至少一個本人擁有的公開儲存庫。") : "安裝 emfont，選擇要提供字型的公開儲存庫。"}</small>
			</div>
			<a className={"pill" + (installed ? "" : " ink")} href={installUrl} onClick={onLeave}>
				{installed ? "管理儲存庫權限" : "安裝 GitHub App"} ↗
			</a>
		</div>
	);
}

export function GithubSettings() {
	return production ? <LinkedAccount /> : <DemoSettings />;
}
function LinkedAccount() {
	const { user, providers } = session(),
		[query] = useSearchParams();
	const login = user?.githubLogin;
	const access = useGithubApp();
	const [busy, wait] = useState(false),
		[error, report] = useState("");
	const result = query.get("github");
	async function connect() {
		if (login && !confirm("解除綁定後會停止字型自動更新，已發佈的版本會保留。確定解除？")) return;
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
				<p>{login ? "已連結 @" + login : providers.github ? "綁定 GitHub 後，可透過公開儲存庫的 Release 更新字型。" : "GitHub 綁定服務暫時無法使用。"}</p>
				{(login || providers.github) && (
					<button className="pill" disabled={busy} onClick={connect}>
						{login ? "解除綁定" : "綁定 GitHub"}
					</button>
				)}
			</div>
			{login && <GithubAccess access={access} />}
			{login && access.data?.repositories.length ? (
				<Go className="pill self-start" to="/dashboard/fonts/new?github=linked">
					使用 GitHub 新增字型 →
				</Go>
			) : null}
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
