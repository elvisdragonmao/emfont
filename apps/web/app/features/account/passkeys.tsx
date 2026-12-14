import { startRegistration, type PublicKeyCredentialCreationOptionsJSON } from "@simplewebauthn/browser";
import { useEffect, useState } from "react";
import { accountRequest } from "../state";
type Device = { id: string; name: string; createdAt: number; lastUsed: number | null };
const date = (time: number) => new Date(time * 1000).toLocaleDateString("zh-TW");
export function Passkeys() {
	const [keys, set] = useState<Device[]>([]),
		[busy, wait] = useState(false),
		[error, report] = useState("");
	async function update(action?: () => Promise<unknown>) {
		wait(true);
		report("");
		try {
			await action?.();
			set((await accountRequest<{ keys: Device[] }>("/passkeys")).keys);
		} catch (e) {
			report(e instanceof Error ? e.message : "Passkey 操作失敗，請稍後再試。");
		} finally {
			wait(false);
		}
	}
	useEffect(() => {
		void update();
	}, []);
	function add() {
		void update(async () => {
			if (!window.PublicKeyCredential) throw Error("此裝置不支援 Passkey。");
			const optionsJSON = await accountRequest<PublicKeyCredentialCreationOptionsJSON>("/passkeys/register/options", "POST");
			const response = await startRegistration({ optionsJSON }).catch(() => null);
			if (!response) throw Error("未完成 Passkey 註冊，請重新操作。");
			return accountRequest("/passkeys/register", "POST", response);
		});
	}
	return (
		<section className="surface stack">
			<div className="spread">
				<h2>Passkey</h2>
				<button className="pill" disabled={busy} onClick={add}>
					新增 Passkey
				</button>
			</div>
			{!keys.length && <p>使用指紋、臉部辨識或裝置密碼登入，無須等待驗證信。</p>}
			{keys.map(device => (
				<div className="spread" key={device.id}>
					<div>
						<strong>{device.name}</strong>
						<p className="muted">
							建立於 {date(device.createdAt)} · {device.lastUsed ? "上次使用 " + date(device.lastUsed) : "尚未使用"}
						</p>
					</div>
					<div className="line">
						<button
							disabled={busy}
							onClick={() => {
								const name = prompt("Passkey 名稱", device.name);
								if (name) void update(() => accountRequest("/passkeys/" + device.id, "PATCH", { name }));
							}}
						>
							更名
						</button>
						<button
							disabled={busy}
							className="danger"
							onClick={() => {
								if (confirm("移除後將無法使用這組 Passkey 登入，確定移除？")) void update(() => accountRequest("/passkeys/" + device.id, "DELETE"));
							}}
						>
							移除
						</button>
					</div>
				</div>
			))}
			{error && <p role="alert">{error}</p>}
		</section>
	);
}
