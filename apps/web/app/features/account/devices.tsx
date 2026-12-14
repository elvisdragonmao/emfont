import { Go } from "@emfont/ui";
import { useEffect, useState } from "react";
import { accountRequest, logout, notify } from "../state";

type Session = { id: string; device: string; isCurrent: boolean; issuedAt: number; expiresAt: number };
const time = (seconds: number) => new Date(seconds * 1000).toLocaleString("zh-TW", { dateStyle: "medium", timeStyle: "short" });

export function Devices() {
	const [sessions, set] = useState<Session[]>([]),
		[busy, wait] = useState(false),
		[error, report] = useState("");
	async function load() {
		wait(true);
		report("");
		try {
			const result = await accountRequest<{ sessions: Session[] }>("/sessions");
			set(result.sessions);
		} catch {
			report("無法取得登入裝置，請重新整理。");
		} finally {
			wait(false);
		}
	}
	useEffect(() => {
		void load();
	}, []);
	async function revoke(session: Session) {
		if (session.isCurrent) return logout();
		if (!confirm("確定登出 " + session.device + "（" + time(session.issuedAt) + " 登入）？該瀏覽器下次存取帳號時需要重新登入。")) return;
		wait(true);
		report("");
		try {
			await accountRequest("/sessions/" + session.id, "DELETE");
			set(list => list.filter(s => s.id !== session.id));
			notify("已登出指定的瀏覽器");
		} catch {
			report("登出失敗，請重新整理再試。");
		} finally {
			wait(false);
		}
	}
	return (
		<section className="surface stack">
			<div className="spread">
				<h2>登入中的裝置</h2>
				<button type="button" disabled={busy} onClick={() => void load()}>
					重新整理
				</button>
			</div>
			<p className="muted">每個瀏覽器分開列出。登出後，收藏與投稿仍會保存在帳號中。</p>
			{!sessions.length && busy && <p role="status">讀取裝置中…</p>}
			{sessions.map(session => (
				<div className="spread" key={session.id}>
					<div>
						<strong>{session.device}</strong>
						{session.isCurrent && <span> · 目前使用中</span>}
						<p className="muted">{time(session.issuedAt)} 登入</p>
						<p className="muted">{time(session.expiresAt)} 到期</p>
					</div>
					<button
						className="pill"
						disabled={busy}
						onClick={() => void revoke(session)}
						aria-label={"登出" + (session.isCurrent ? "目前的瀏覽器" : session.device + "，登入時間 " + time(session.issuedAt))}
					>
						登出
					</button>
				</div>
			))}
			{error && <p role="alert">{error}</p>}
		</section>
	);
}

export function AccountExport() {
	const [busy, wait] = useState(false),
		[error, report] = useState("");
	async function download() {
		wait(true);
		report("");
		try {
			const data = await accountRequest<{ exported_at: string }>("/export");
			const link = document.createElement("a");
			const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
			link.href = url;
			link.download = "emfont-" + data.exported_at.slice(0, 10) + ".json";
			link.click();
			setTimeout(() => URL.revokeObjectURL(url), 30000);
		} catch {
			report("匯出失敗，請稍後重試。");
		} finally {
			wait(false);
		}
	}
	return (
		<section className="surface stack">
			<h2>匯出帳號資料</h2>
			<p>下載個人資料、GitHub 綁定、Passkey 名稱與使用時間、登入裝置、收藏、留言、作品、認領與字型投稿、舉報紀錄。檔案不含圖片、字型原檔或登入憑證。</p>
			<small>匯出檔包含你的信箱與未公開的投稿內容，請妥善保存。</small>
			<div className="spread">
				<button className="pill ink" onClick={() => void download()} disabled={busy}>
					{busy ? "正在匯出…" : "下載 JSON"}
				</button>
				<Go to="/docs/privacy">資料與隱私 ↗</Go>
			</div>
			{error && <p role="alert">{error}</p>}
		</section>
	);
}
