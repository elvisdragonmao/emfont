import { Field } from "@emfont/ui";
import { useEffect, useState } from "react";
import { accountRequest, applyAccount, notify } from "../state";
import { OtpInput } from "./otp";

export function ChangeEmail({ current, available }: { current: string; available: boolean }) {
	const [stage, setStage] = useState<"closed" | "address" | "verify">("closed");
	const [email, edit] = useState(""),
		[code, enter] = useState(""),
		[busy, wait] = useState(false),
		[error, report] = useState(""),
		[remaining, tick] = useState(0);
	const next = email.trim().toLowerCase();
	useEffect(() => {
		if (!remaining) return;
		const timer = setTimeout(() => tick(remaining - 1), 1000);
		return () => clearTimeout(timer);
	}, [remaining]);
	function open(step: typeof stage) {
		setStage(step);
		enter("");
		report("");
		if (step === "closed") edit("");
	}
	async function change(digits?: string) {
		if (busy || (!digits && remaining > 0) || !next || next === current.toLowerCase()) return;
		wait(true);
		report("");
		try {
			if (digits) {
				applyAccount(await accountRequest("/email/verify", "POST", { email: next, code: digits }));
				open("closed");
				notify("登入信箱已更新");
			} else {
				await accountRequest("/email/code", "POST", { email: next });
				open("verify");
				tick(60);
			}
		} catch (err) {
			enter("");
			report(err instanceof Error ? err.message : "無法變更信箱，請稍後再試。");
		} finally {
			wait(false);
		}
	}
	return (
		<section className="surface stack emailChange">
			<div className="spread">
				<div>
					<h2>登入信箱</h2>
					<p className="muted">{current}</p>
				</div>
				{stage === "closed" && available && (
					<button className="pill" onClick={() => open("address")}>
						更改信箱
					</button>
				)}
			</div>
			{!available && <p>暫時無法變更登入信箱。</p>}
			{stage === "address" && (
				<form
					className="emailFields"
					onSubmit={e => {
						e.preventDefault();
						void change();
					}}
				>
					<Field label="新登入信箱">
						<input
							type="email"
							autoComplete="email"
							value={email}
							onChange={e => {
								edit(e.target.value);
								report("");
							}}
							maxLength={254}
							required
							autoFocus
							readOnly={busy}
						/>
					</Field>
					<div className="line">
						<button className="pill ink" disabled={busy || remaining > 0 || !next || next === current.toLowerCase()}>
							{busy ? "寄送中…" : remaining ? remaining + " 秒後可重寄" : "寄送驗證碼"}
						</button>
						<button type="button" disabled={busy} onClick={() => open("closed")}>
							取消
						</button>
					</div>
				</form>
			)}
			{stage === "verify" && (
				<div className="emailFields">
					<p>請輸入寄至 {next} 的六位數驗證碼。變更後，其他裝置會登出。</p>
					<OtpInput
						label="新信箱驗證碼"
						value={code}
						disabled={busy}
						invalid={!!error}
						onChange={value => {
							enter(value);
							report("");
						}}
						onComplete={digits => void change(digits)}
					/>
					<div className="line">
						<button disabled={busy || remaining > 0} onClick={() => void change()}>
							{remaining ? remaining + " 秒後可重寄" : "重新寄送"}
						</button>
						<button disabled={busy} onClick={() => open("address")}>
							修改信箱
						</button>
						<button disabled={busy} onClick={() => open("closed")}>
							取消
						</button>
					</div>
					{busy && <p role="status">{code.length === 6 ? "驗證中…" : "寄送中…"}</p>}
				</div>
			)}
			{error && <p role="alert">{error}</p>}
		</section>
	);
}
