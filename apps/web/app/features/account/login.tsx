import { font } from "@emfont/catalog";
import { Go } from "@emfont/ui";
import { startAuthentication, type PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { account, accountRequest, finishFavorite, openPanel, panel, refreshAccount } from "../state";
import { OtpInput } from "./otp";

export function AccountLogin({ done }: { done: () => void }) {
	const [email, edit] = useState(""),
		[code, enter] = useState(""),
		[sent, setSent] = useState(0),
		[busy, wait] = useState(false),
		[error, report] = useState(""),
		[countdown, tick] = useState(0);
	const { ready, providers, user, error: connectionError } = account(),
		{ pending } = panel();
	const [query] = useSearchParams();
	const { pathname } = useLocation();
	const navigate = useNavigate();
	const admin = query.get("next") === "/admin";
	async function complete() {
		await refreshAccount();
		if (!account.getState().user) throw Error("無法讀取登入狀態，請確認瀏覽器允許 Cookie 並重試。");
		if (pending) await finishFavorite(pending);
		openPanel();
		if (admin) location.assign("/admin/");
		else if (pathname === "/") await navigate("/explore", { viewTransition: true });
		else done();
	}
	useEffect(() => {
		if (!countdown) return;
		const timer = setTimeout(() => tick(countdown - 1), 1000);
		return () => clearTimeout(timer);
	}, [countdown]);
	async function run(action: () => Promise<void>) {
		wait(true);
		report("");
		try {
			await action();
		} catch (e) {
			report(e instanceof Error ? e.message : "請稍後再試。");
		} finally {
			wait(false);
		}
	}
	function send() {
		return run(async () => {
			await accountRequest("/code", "POST", { email });
			setSent(n => n + 1);
			enter("");
			tick(60);
		});
	}
	function verify(digits: string) {
		return run(async () => {
			try {
				await accountRequest("/verify", "POST", { email, code: digits });
			} catch (error) {
				enter("");
				throw error;
			}
			await complete();
		});
	}
	function authenticate() {
		return run(async () => {
			if (!window.PublicKeyCredential) throw Error("此裝置不支援 Passkey，請改用 Email。");
			const optionsJSON = await accountRequest<PublicKeyCredentialRequestOptionsJSON>("/passkeys/login/options", "POST");
			const response = await startAuthentication({ optionsJSON }).catch(() => null);
			if (!response) throw Error("未完成 Passkey 驗證，請重試或使用 Email。");
			await accountRequest("/passkeys/login", "POST", response);
			await complete();
		});
	}
	if (!ready) return <p role="status">正在確認登入狀態…</p>;
	if (connectionError)
		return (
			<div className="stack">
				<p role="alert">{connectionError}</p>
				<button className="pill" onClick={() => void refreshAccount()}>
					重新連線
				</button>
			</div>
		);
	if (user)
		return (
			<div className="stack">
				<h2>{user.name}，你已登入。</h2>
				{admin ? <a href="/admin/">前往管理後台 ↗</a> : <Go to="/dashboard">我的字型 ↗</Go>}
			</div>
		);
	return (
		<form
			className="loginForm"
			onSubmit={e => {
				e.preventDefault();
				if (!providers.email || busy) return;
				if (!sent) void send();
				else if (code.length === 6) void verify(code);
			}}
		>
			<h2>{sent ? "查看你的信箱" : pending ? (pending.startsWith("work:") ? "登入以收藏作品" : "登入以收藏「" + (font(pending)?.name || "字型") + "」") : "登入或註冊 emfont"}</h2>
			<div className="loginActions">
				{providers.email &&
					(sent ? (
						<>
							<p>請輸入寄至 {email} 的六位數驗證碼。</p>
							<OtpInput
								key={sent}
								value={code}
								disabled={busy}
								invalid={!!error}
								onChange={value => {
									enter(value);
									report("");
								}}
								onComplete={verify}
							/>
							<div className="spread">
								<button type="button" disabled={busy || countdown > 0} onClick={send}>
									{countdown ? countdown + " 秒後可重寄" : "重新寄送"}
								</button>
								<button
									type="button"
									disabled={busy}
									onClick={() => {
										setSent(0);
										report("");
									}}
								>
									更改信箱
								</button>
							</div>
							{busy && <p role="status">{code.length === 6 ? "正在驗證…" : "正在寄送…"}</p>}
						</>
					) : (
						<>
							<input aria-label="Email" placeholder="Email" type="email" required readOnly={busy} autoComplete="email" maxLength={254} value={email} onChange={e => edit(e.target.value)} />
							<button className="pill ink" disabled={busy}>
								寄送登入驗證碼
							</button>
							<div className="loginOr">或</div>
						</>
					))}
				{!sent && (
					<button type="button" className="pill" disabled={busy} onClick={authenticate}>
						使用 Passkey 登入
					</button>
				)}
				{!providers.email && <p role="status">Email 登入與註冊暫時無法使用。已建立 Passkey 的會員仍可登入。</p>}
				{error && <p role="alert">{error}</p>}
			</div>
		</form>
	);
}
