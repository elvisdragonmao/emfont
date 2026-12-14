import { authors, dispatchUpload, font, fonts, published, useDemo, type Submission } from "@emfont/catalog";
import { CopyButton, Field, FileButton, Go, Head } from "@emfont/ui";
import { ImageSquare } from "@phosphor-icons/react";
import { useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import "../community/community.css";
import { Gallery } from "../community/gallery";
import { Actions, Sample, TrialBar } from "../fonts/common";
import { clearPreviews } from "../fonts/local-face";
import "../fonts/type.css";
import { Login, ProfileImage } from "../navigation";
import { notify, openPanel, trial } from "../state";
import "./account.css";
import { GithubSettings } from "./github";
import { MyWorks, Projects } from "./projects";
export default function Account() {
	const { pathname: path } = useLocation(),
		{ id, slug } = useParams(),
		go = useNavigate(),
		s = useDemo();
	if (path === "/login")
		return (
			<div className="prose">
				<Login done={() => go("/dashboard", { viewTransition: true })} />
			</div>
		);
	if (id) return <Collection guest id={id} />;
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
	if (path === "/explore/submit" || slug) return <Submit type={slug ? "認領" : "案例"} slug={slug} />;
	if (path === "/dashboard/works") return <MyWorks />;
	if (path === "/dashboard/favorites") return <Favorites />;
	return <Projects />;
}
function Favorites() {
	const { bookmarks, favorites, posts } = useDemo();
	const [q, update] = useSearchParams();
	const showArt = q.get("tab") === "works";
	const saved = published(posts).filter(x => bookmarks.includes(x.id));
	return (
		<>
			<Head title="我的收藏">
				<div className="segmented">
					<button aria-pressed={!showArt} onClick={() => update({}, { preventScrollReset: true })}>
						字型　{favorites.length}
					</button>
					<button aria-pressed={showArt} onClick={() => update({ tab: "works" }, { preventScrollReset: true })}>
						作品　{saved.length}
					</button>
				</div>
			</Head>
			<div key={String(showArt)} className="localChange">
				{showArt ? (
					saved.length ? (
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
	return (
		<div className="settingsPage">
			<Head title="帳號設定" />
			<div className="surface stack">
				<h2>個人檔案</h2>
				<Avatar />
				<small>支援 PNG、JPEG、WebP，最大 5 MB。</small>
				<form
					className="stack"
					onSubmit={e => {
						e.preventDefault();
						if (!name.trim()) return;
						save({ member: name.trim(), displayName: name.trim(), members: members.map(m => (m.id === (hash || "guest") ? { ...m, name: name.trim() } : m)) });
						edit(name.trim());
						notify("個人檔案已更新");
					}}
				>
					<Field label="顯示名稱">
						<input value={name} required maxLength={24} onChange={e => edit(e.target.value)} />
					</Field>
					<button className="pill ink self-start" disabled={!name.trim() || name.trim() === member}>
						儲存變更
					</button>
				</form>
			</div>
			<GithubSettings />
			<section className="surface stack">
				<h2>帳號與資料</h2>
				<div className="spread">
					<div>
						登入狀態<p className="muted">登出後仍會保留這台裝置上的資料。</p>
					</div>
					<button className="pill" onClick={() => save({ member: "" })}>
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
		</div>
	);
}
function Collection({ guest = false, id }: { guest?: boolean; id?: string }) {
	const { shared, list, favorites, save } = useDemo(),
		{ size, text } = trial();
	if (guest && (id !== "mine" || !shared))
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
				const f = font(id)!;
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
function Submit({ type, slug }: { type: "案例" | "認領"; slug?: string }) {
	const [q] = useSearchParams(),
		{ posts, submit, hash } = useDemo(),
		prior = posts.find(p => p.id === q.get("edit") && p.type === type && (!p.owner || p.owner === (hash || "guest"))),
		work = type === "案例",
		go = useNavigate();
	const [title, name] = useState(prior?.title ?? authors.find(a => a.slug === slug)?.author ?? ""),
		[target, select] = useState<string>(prior?.target ?? slug ?? font(q.get("font"))?.id ?? "Iansui"),
		[note, write] = useState(prior?.note || ""),
		[preview, show] = useState(false),
		[image, change] = useState(prior?.images?.[0]),
		[loading, wait] = useState(false),
		[error, report] = useState("");
	const label = work ? (prior ? "編輯作品" : "投稿作品") : "認領作者頁";
	const fontName = font(target)?.name || "待辨識";
	function upload(file: File) {
		if (file.size > 800000 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) return report("請選擇 800 KB 以下的 PNG、JPEG 或 WebP。");
		report("");
		wait(true);
		const reader = new FileReader();
		reader.onload = () => change({ src: String(reader.result), x: 50, y: 50 });
		reader.onerror = () => report("無法讀取圖片，請重新選擇。");
		reader.onloadend = () => wait(false);
		reader.readAsDataURL(file);
	}
	function send() {
		if (!title.trim() || !note.trim()) return report(work ? "請填寫作品標題與描述。" : "請填寫作者名稱與認領說明。");
		if (work && !image) return report("請選擇一張作品圖片。");
		report("");
		if (!preview) {
			show(true);
			scrollTo(0, 0);
			return;
		}
		const item: Submission = {
			id: prior?.id || crypto.randomUUID(),
			owner: hash || "guest",
			type,
			title: title.trim(),
			target,
			note: note.trim(),
			state: work ? "已公開" : "待審",
			review: work ? "待審" : undefined,
			images: image ? [image] : undefined
		};
		try {
			submit(item);
			if (work && image && prior?.images?.[0]?.src !== image.src) void dispatchUpload({ kind: "work", title: item.title, id: item.id, font: target, url: location.origin + "/explore/" + item.id });
			go(work ? "/dashboard/works" : "/dashboard", { viewTransition: true });
			notify(work ? "作品已發佈" : "已送審");
		} catch {
			report("本機空間不足，請縮小圖片。");
		}
	}
	return (
		<div className={work ? "workEditor" : "settingsPage"}>
			<Go to={work ? "/dashboard/works" : "/dashboard"}>← {work ? "我的作品" : "我的字型"}</Go>
			<Head title={label} sub={preview ? "02　確認內容" : "01　填寫資料"} />
			<div className={work ? "workColumns" : undefined}>
				{work && (
					<section className="artColumn">
						<div className="artPreview">
							{image ? (
								<figure
									className="relative"
									onClick={e => {
										if (preview) return;
										const r = e.currentTarget.getBoundingClientRect();
										change({ ...image, x: (100 * (e.clientX - r.left)) / r.width, y: (100 * (e.clientY - r.top)) / r.height });
									}}
								>
									<img className={preview ? "" : "cursor-crosshair"} src={image.src} alt={title || "作品圖片"} />
									<span className="tag" style={{ left: image.x + "%", top: image.y + "%" }}>
										{fontName}
									</span>
								</figure>
							) : (
								<div className="emptyArt">
									<ImageSquare size={44} weight="light" aria-hidden="true" />
									<FileButton label="選擇圖片" accept="image/png,image/jpeg,image/webp" disabled={loading} onFile={upload} />
									<small>PNG、JPEG 或 WebP，最大 800 KB</small>
								</div>
							)}
						</div>
						{image && !preview && (
							<>
								<div className="spread">
									<small>點選圖片標記字型位置</small>
									<div className="line">
										<FileButton label="更換圖片" accept="image/png,image/jpeg,image/webp" onFile={upload} disabled={loading} />
										<button
											disabled={loading}
											onClick={() => {
												change(undefined);
												report("");
											}}
										>
											移除
										</button>
									</div>
								</div>
								<details className="markerPosition">
									<summary>微調標記位置</summary>
									{(["x", "y"] as const).map(k => (
										<label key={k}>
											{k === "x" ? "水平" : "垂直"}
											<input type="range" value={image[k]} onChange={e => change({ ...image, [k]: +e.target.value })} />
										</label>
									))}
								</details>
							</>
						)}
					</section>
				)}
				<div className="surface stack workFields">
					{preview ? (
						<>
							<h2>{title}</h2>
							<p className="whitespace-pre-wrap">{note}</p>
							{work && <p>使用字型　{fontName}</p>}
						</>
					) : (
						<>
							<Field label={work ? "作品標題" : "作者名稱"}>
								<input value={title} placeholder={work ? "為作品取個名字" : "作者或團隊名稱"} onChange={e => name(e.target.value)} />
							</Field>
							<Field label={work ? "作品描述" : "認領說明"}>
								<textarea rows={5} value={note} placeholder={work ? "介紹作品與選用這套字型的原因" : "說明你與專案的關係，附上專案連結"} onChange={e => write(e.target.value)} />
							</Field>
							{work && (
								<Field label="使用字型">
									<select value={target} onChange={e => select(e.target.value)}>
										<option value="">待辨識</option>
										{fonts.map(f => (
											<option key={f.id} value={f.id}>
												{f.name}
											</option>
										))}
									</select>
								</Field>
							)}
						</>
					)}
					{error && <p role="alert">{error}</p>}
					<div className="line justify-end">
						{preview && <button onClick={() => show(false)}>返回修改</button>}
						<button className="pill ink" disabled={loading} onClick={send}>
							{preview ? (work ? "發佈作品" : "送出審核") : "預覽"}
						</button>
					</div>
				</div>
			</div>
		</div>
	);
}
function Avatar() {
	const { avatar, save } = useDemo();
	return (
		<div className="line">
			<ProfileImage size={96} />
			<FileButton
				label="上傳頭像"
				accept="image/jpeg,image/png,image/webp"
				onFile={async file => {
					try {
						if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5e6) throw Error();
						const img = await createImageBitmap(file),
							side = Math.min(img.width, img.height),
							canvas = document.createElement("canvas");
						canvas.width = canvas.height = 224;
						canvas.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 224, 224);
						img.close();
						save({ avatar: canvas.toDataURL("image/webp", 0.8) });
						void dispatchUpload({ kind: "avatar" });
					} catch {
						notify("請使用 5 MB 內的 PNG、JPEG 或 WebP 圖片");
					}
				}}
			/>
			{avatar && <button onClick={() => save({ avatar: "" })}>恢復預設頭像</button>}
		</div>
	);
}
