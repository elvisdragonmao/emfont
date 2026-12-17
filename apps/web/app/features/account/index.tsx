import { authors, font, useDemo } from "@emfont/catalog";
import { CopyButton, Field, FileButton, Go, Head } from "@emfont/ui";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { useWorks } from "../community/client";
import "../community/community.css";
import { Gallery } from "../community/gallery";
import { MyWorks, WorkEditor } from "../community/manage";
import { Actions, Sample, TrialBar } from "../fonts/common";
import { clearPreviews } from "../fonts/local-face";
import "../fonts/type.css";
import { useImageDrop } from "../image-drop";
import { Login, ProfileImage } from "../navigation";
import { account, accountRequest, applyAccount, logout, notify, openPanel, production, trial } from "../state";
import "./account.css";
import { ChangeEmail } from "./change-email";
import { AccountExport, Devices } from "./devices";
import { GithubSettings } from "./github";
import { Passkeys } from "./passkeys";
import { Projects } from "./projects";
import { AuthorClaim, LiveProjects } from "./submissions";
export default function Account() {
	const { pathname: path } = useLocation(),
		{ id, slug } = useParams(),
		go = useNavigate(),
		s = useDemo();
	const ready = account(a => a.ready);
	if (path === "/login")
		return (
			<div className="prose">
				<Login done={() => go("/dashboard", { viewTransition: true })} />
			</div>
		);
	if (id) return production ? <PublicList key={id} id={id} /> : <Collection guest id={id} />;
	if (!ready)
		return (
			<div className="empty" role="status">
				正在確認登入狀態…
			</div>
		);
	if (!s.member)
		return (
			<div className="empty">
				<h1>先登入，繼續這一步。</h1>

				<button className="pill ink" onClick={() => openPanel("登入")}>
					登入
				</button>
			</div>
		);
	if (path === "/settings") return <Settings />;
	if (path === "/dashboard/favorites") return <Favorites />;
	if (path === "/explore/submit") return <WorkEditor />;
	if (path === "/dashboard/works") return <MyWorks />;
	if (slug) return production ? <AuthorClaim key={slug} slug={slug} /> : <DemoClaim key={slug} slug={slug} />;
	return production ? <LiveProjects /> : <Projects />;
}
function Favorites() {
	const { bookmarks, favorites } = useDemo();
	const [q, update] = useSearchParams();
	const showArt = q.get("tab") === "works";
	const { works, loading, error } = useWorks(undefined, bookmarks.length > 0);
	const saved = works.filter(x => bookmarks.includes(x.id));
	return (
		<>
			<Head title="我的收藏">
				<div className="segmented">
					<button aria-pressed={!showArt} onClick={() => update({}, { preventScrollReset: true })}>
						字型　{favorites.length}
					</button>
					<button aria-pressed={showArt} onClick={() => update({ tab: "works" }, { preventScrollReset: true })}>
						作品　{loading ? bookmarks.length : saved.length}
					</button>
				</div>
			</Head>
			<div key={String(showArt)} className="localChange">
				{showArt ? (
					loading ? (
						<p role="status">載入收藏中…</p>
					) : error ? (
						<p role="alert">收藏作品暫時無法讀取。</p>
					) : saved.length ? (
						<Gallery items={saved} />
					) : (
						<div className="empty">
							<Go to="/explore">還沒有收藏，去看看設計作品 ↗</Go>
						</div>
					)
				) : (
					<Collection />
				)}
			</div>
		</>
	);
}
function Settings() {
	const { member, save, reset, hash, members } = useDemo(),
		[name, edit] = useState(member);
	const user = account(a => a.user);
	const available = account(a => a.providers.email);
	const [saving, wait] = useState(false);
	return (
		<div className="settingsPage">
			<Head title="帳號設定" />
			<div className="surface stack">
				<h2>個人檔案</h2>
				<Avatar />

				<form
					className="displayForm"
					onSubmit={async e => {
						e.preventDefault();
						if (saving || !name.trim() || name.trim() === member) return;
						if (production) {
							try {
								wait(true);
								applyAccount(await accountRequest("/profile", "PATCH", { name: name.trim() }));
							} catch {
								return notify("無法更新個人檔案，請稍後再試。");
							} finally {
								wait(false);
							}
						} else save({ member: name.trim(), displayName: name.trim(), members: members.map(m => (m.id === (hash || "guest") ? { ...m, name: name.trim() } : m)) });
						edit(name.trim());
						notify("個人檔案已更新");
					}}
				>
					<Field label="顯示名稱">
						<input value={name} readOnly={saving} required maxLength={24} onChange={e => edit(e.target.value)} />
					</Field>
					<button className="pill ink" disabled={saving || !name.trim() || name.trim() === member}>
						{saving ? "儲存中…" : "儲存變更"}
					</button>
				</form>
			</div>
			{user && (
				<>
					<ChangeEmail key={user.email} current={user.email} available={available} />
					<Passkeys />
					<Devices key={user.email} />
				</>
			)}
			<GithubSettings />
			{production ? (
				<AccountExport />
			) : (
				<section className="surface stack">
					<h2>帳號與資料</h2>
					<div className="spread">
						<div>
							登入狀態<p className="muted">登出後仍會保留這台裝置上的資料。</p>
						</div>
						<button className="pill" onClick={() => void logout()}>
							登出
						</button>
					</div>
					<div className="spread">
						<Go to="/docs/privacy">資料與隱私 ↗</Go>
						<button
							className="danger"
							onClick={() => {
								if (confirm("確定清除這台裝置上的所有專案、投稿、收藏和試排資料？此操作無法復原。")) {
									clearPreviews();
									reset();
									trial.persist.clearStorage();
									location.assign("/");
								}
							}}
						>
							清除本機資料
						</button>
					</div>
				</section>
			)}
		</div>
	);
}
type ListData = { list: string; favorites: string[] };
function PublicList({ id }: { id: string }) {
	const [data, set] = useState<ListData>(),
		[error, report] = useState("");
	useEffect(() => {
		let active = true;
		accountRequest<ListData>("/list/" + encodeURIComponent(id))
			.then(list => {
				if (active) set(list);
			})
			.catch(e => {
				if (active) report(e.message);
			});
		return () => {
			active = false;
		};
	}, [id]);
	if (error)
		return (
			<div className="empty">
				<h2>{error}</h2>
				<Go to="/fonts">探索字型 ↗</Go>
			</div>
		);
	if (!data)
		return (
			<div className="empty" role="status">
				讀取清單中…
			</div>
		);
	return <Collection guest data={data} />;
}
function ListSettings() {
	const { list, shared } = useDemo();
	const [name, edit] = useState(list),
		[busy, wait] = useState(false),
		[error, report] = useState("");
	const share = account(s => s.shareId);
	async function update(publish: boolean) {
		wait(true);
		report("");
		try {
			const result = await accountRequest("/list", "PUT", { list: name, shared: publish });
			applyAccount(result);
			edit(result.list!);
			notify("已更新清單");
		} catch (e) {
			report(e instanceof Error ? e.message : "無法更新清單。");
		} finally {
			wait(false);
		}
	}
	return (
		<>
			<div className="line">
				<input aria-label="清單名稱" maxLength={64} value={name} onChange={e => edit(e.target.value)} />
				<button className="pill" disabled={busy || !name.trim() || name === list} onClick={() => void update(shared)}>
					儲存名稱
				</button>
				<button className="pill" disabled={busy || !name.trim()} onClick={() => void update(!shared)}>
					{shared ? "停止分享" : "公開清單"}
				</button>
				{share && (
					<>
						<Go to={"/lists/" + share}>查看清單 ↗</Go>
						<CopyButton label="複製連結" value={location.origin + "/lists/" + share} />
					</>
				)}
			</div>
			<small>公開後，持有連結的人都能查看收藏的字型。停止分享後，舊連結會立即失效。</small>
			{error && <p role="alert">{error}</p>}
		</>
	);
}
function Collection({ guest = false, id, data }: { guest?: boolean; id?: string; data?: ListData }) {
	const current = useDemo(),
		{ shared, save } = current,
		{ list, favorites } = data ?? current,
		{ size, text } = trial();
	if (guest && !data && (id !== "mine" || !shared))
		return (
			<div className="empty">
				<h2>這份清單未分享，或不在這台裝置上。</h2>
				<Go to="/fonts">探索字型 ↗</Go>
			</div>
		);
	return (
		<div className="stack mb-16">
			{guest ? (
				<Head title={list} sub="公開清單" />
			) : production ? (
				<ListSettings />
			) : (
				<>
					<div className="line">
						<input aria-label="清單名稱" value={list} onChange={e => save({ list: e.target.value })} />
						<button className="pill" onClick={() => save({ shared: !shared })}>
							{shared ? "停止分享" : "公開清單"}
						</button>
						{shared && (
							<>
								<Go to="/lists/mine">查看清單 ↗</Go>
								<CopyButton label="複製連結" value={typeof window === "undefined" ? "" : location.origin + "/lists/mine"} />
							</>
						)}
					</div>
					<small>開啟分享後，即使登出也能在這個瀏覽器查看清單。</small>
				</>
			)}
			{favorites.length ? <TrialBar /> : <Go to="/fonts">還沒有收藏，先去挑字 ↗</Go>}
			{favorites.map(id => {
				const f = font(id);
				if (!f) return null;
				return (
					<div key={id} className="surface stack favoriteSpecimen">
						<div className="spread">
							<Go to={"/fonts/" + id}>{f.name} ↗</Go>
							{!guest && <Actions f={f} />}
						</div>
						<Sample f={f} size={size} text={text || "永"} />
					</div>
				);
			})}
		</div>
	);
}
function DemoClaim({ slug }: { slug: string }) {
	const [q] = useSearchParams(),
		{ posts, submit, hash } = useDemo(),
		go = useNavigate();
	const prior = posts.find(p => p.id === q.get("edit") && p.type === "認領" && (!p.owner || p.owner === (hash || "guest")));
	const [title, name] = useState(prior?.title ?? authors.find(a => a.slug === slug)?.author ?? ""),
		[note, write] = useState(prior?.note ?? ""),
		[preview, show] = useState(false);
	function send() {
		if (!preview) return show(true);
		submit({ id: prior?.id || crypto.randomUUID(), owner: hash || "guest", type: "認領", title: title.trim(), target: slug, note: note.trim(), state: "待審" });
		go("/dashboard", { viewTransition: true });
		notify("已送審");
	}
	return (
		<div className="settingsPage">
			<Go to="/dashboard">← 我的字型</Go>
			<Head title="認領作者頁" sub={preview ? "02　確認內容" : "01　填寫資料"} />
			<div className="surface stack workFields">
				{preview ? (
					<>
						<h2>{title}</h2>
						<p className="whitespace-pre-wrap">{note}</p>
					</>
				) : (
					<>
						<Field label="作者名稱">
							<input value={title} onChange={e => name(e.target.value)} />
						</Field>
						<Field label="認領說明">
							<textarea rows={5} value={note} placeholder="說明你與專案的關係，附上專案連結" onChange={e => write(e.target.value)} />
						</Field>
					</>
				)}
				<div className="line justify-end">
					{preview && <button onClick={() => show(false)}>返回修改</button>}
					<button className="pill ink" disabled={!title.trim() || !note.trim()} onClick={send}>
						{preview ? "送出審核" : "預覽"}
					</button>
				</div>
			</div>
		</div>
	);
}
function Avatar() {
	const { avatar, save } = useDemo();
	const zone = useRef<HTMLDivElement>(null);
	const [busy, wait] = useState(false);
	const active = useImageDrop(upload, notify, busy, zone);
	async function upload(file: File) {
		wait(true);
		try {
			if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5e6) throw Error();
			const img = await createImageBitmap(file),
				side = Math.min(img.width, img.height),
				canvas = document.createElement("canvas");
			canvas.width = canvas.height = 224;
			canvas.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 224, 224);
			img.close();
			if (production) {
				const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, "image/webp", 0.8));
				if (!blob) throw Error();
				try {
					applyAccount(await accountRequest("/avatar", "PUT", blob));
				} catch {
					notify("無法儲存頭像，請稍後再試。");
				}
			} else save({ avatar: canvas.toDataURL("image/webp", 0.8) });
		} catch {
			notify("請使用 5 MB 內的 PNG、JPEG 或 WebP 圖片");
		} finally {
			wait(false);
		}
	}
	return (
		<div ref={zone} className="avatarZone" data-active={active}>
			<ProfileImage size={86} />
			<div className="avatarControls">
				<div className="line">
					<FileButton label={busy ? "儲存中…" : "上傳頭像"} accept="image/jpeg,image/png,image/webp" onFile={upload} disabled={busy} />
					{avatar && (!production || avatar.startsWith("/api/account/avatar/")) && (
						<button
							disabled={busy}
							onClick={async () => {
								if (!production) return save({ avatar: "" });
								wait(true);
								try {
									applyAccount(await accountRequest("/avatar", "DELETE"));
								} catch {
									notify("無法移除頭像，請稍後再試。");
								} finally {
									wait(false);
								}
							}}
						>
							恢復預設頭像
						</button>
					)}
				</div>
				<small>{active ? "放開以更換頭像" : "可拖入此框，支援 5 MB 內的 PNG、JPEG 或 WebP。"}</small>
			</div>
		</div>
	);
}
