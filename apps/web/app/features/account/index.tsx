import { authors, font, fonts, published, useDemo, type Submission } from "@emfont/catalog";
import { CopyButton, Go, Head } from "@emfont/ui";
import { useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import "../community/community.css";
import { Gallery } from "../community/gallery";
import { Actions, Sample, TrialBar } from "../fonts/common";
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
	const { member, save, reset } = useDemo(),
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
						save({ member: name.trim(), displayName: name.trim() });
						edit(name.trim());
						notify("個人檔案已更新");
					}}
				>
					<label>
						顯示名稱
						<input value={name} required maxLength={24} onChange={e => edit(e.target.value)} />
					</label>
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
		editing = type === "案例",
		claim = type === "認領",
		go = useNavigate();
	const [title, name] = useState(prior?.title ?? authors.find(a => a.slug === slug)?.author ?? ""),
		[target, select] = useState<string>(prior?.target || slug || font(q.get("font"))?.id || "Iansui"),
		[note, write] = useState(prior?.note || ""),
		[preview, show] = useState(false);
	const [images, change] = useState(prior?.images ?? []),
		[error, report] = useState("");
	const label = editing ? "投稿作品" : "認領作者頁";
	function add(src: string) {
		change(old => [...old, { src, tag: target, x: 50, y: 50 }]);
	}
	function send() {
		const item: Submission = { id: prior?.id || crypto.randomUUID(), owner: hash || "guest", type, title, target: editing ? images[0]?.tag : target, note, state: "待審", images };
		try {
			submit(item);
			go(editing ? "/dashboard/works" : "/dashboard", { viewTransition: true });
			notify("已送審");
		} catch {
			report("本機空間不足，請縮小圖片。");
		}
	}
	const selected = font(target);
	return (
		<div className="prose stack">
			<Go to={editing ? "/dashboard/works" : "/dashboard"}>← {editing ? "我的作品" : "我的字型"}</Go>
			<Head title={label} sub={preview ? "02　確認內容" : "01　填寫資料"} />
			{preview ? (
				<>
					<h2>{title}</h2>
					<p>{note}</p>
					{!editing && <p>{selected?.name || target}</p>}
				</>
			) : (
				<>
					<input aria-label="標題" placeholder={claim ? "作者名稱" : "作品名稱"} value={title} onChange={e => name(e.target.value)} />
					<textarea aria-label="說明" value={note} placeholder={claim ? "說明你與專案的關係，附上專案連結" : "說明或版本更新內容"} onChange={e => write(e.target.value)} />
					{editing && (
						<>
							<input
								type="file"
								aria-label="加入圖片"
								accept="image/png,image/jpeg,image/webp"
								onChange={e => {
									const file = e.target.files?.[0];
									if (!file) return;
									if (file.size > 800000 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) return report("請選擇 800 KB 以下的 PNG、JPEG 或 WebP。");
									const reader = new FileReader();
									reader.onload = () => add(String(reader.result));
									reader.readAsDataURL(file);
								}}
							/>
							<button className="pill" onClick={() => add("/cafe/preview/ddetail" + (images.length % 4) + ".jpg")}>
								＋ 使用咖啡館照片
							</button>
						</>
					)}
				</>
			)}
			{images.map((im, i) => {
				function patch(p: Partial<typeof im>) {
					change(images.map((v, j) => (j === i ? { ...v, ...p } : v)));
				}
				return (
					<div key={i} className="stack">
						<figure
							className="relative"
							onClick={e => {
								if (preview) return;
								const r = e.currentTarget.getBoundingClientRect();
								patch({ x: (100 * (e.clientX - r.left)) / r.width, y: (100 * (e.clientY - r.top)) / r.height });
							}}
						>
							<img src={im.src} alt={"投稿圖 " + (i + 1)} />
							<span className="tag" style={{ left: im.x + "%", top: im.y + "%" }}>
								{font(im.tag)?.name || "待辨識"}
							</span>
						</figure>
						{!preview && (
							<>
								<div className="line">
									<select aria-label={"圖片字型 " + (i + 1)} value={im.tag} onChange={e => patch({ tag: e.target.value })}>
										<option value="">待辨識</option>
										{fonts.map(f => (
											<option key={f.id} value={f.id}>
												{f.name}
											</option>
										))}
									</select>
									<button onClick={() => change(images.filter((_, j) => j !== i))}>移除</button>
								</div>
								<div className="line">
									標記位置{" "}
									{(["x", "y"] as const).map(k => (
										<input key={k} type="range" aria-label={k} value={im[k]} onChange={e => patch({ [k]: +e.target.value })} />
									))}
								</div>
							</>
						)}
					</div>
				);
			})}
			{error && <p role="alert">{error}</p>}
			{preview ? (
				<>
					<button onClick={() => show(false)}>返回修改</button>
					<button className="pill ink" onClick={send}>
						送出審核
					</button>
				</>
			) : (
				<button
					className="pill ink"
					onClick={() => {
						if (!title.trim() || !note.trim() || (editing && !images.length)) return report("請填寫名稱、說明，案例至少需要一張圖。");
						report("");
						show(true);
						scrollTo(0, 0);
					}}
				>
					預覽
				</button>
			)}
		</div>
	);
}
function Avatar() {
	const { avatar, save } = useDemo();
	return (
		<div className="line">
			<ProfileImage size={96} />
			<label className="pill cursor-pointer">
				上傳頭像
				<input
					className="sr-only"
					type="file"
					accept="image/jpeg,image/png,image/webp"
					onChange={async e => {
						const file = e.target.files?.[0];
						if (!file) return;
						try {
							if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5e6) throw Error();
							const img = await createImageBitmap(file),
								side = Math.min(img.width, img.height),
								canvas = document.createElement("canvas");
							canvas.width = canvas.height = 224;
							canvas.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 224, 224);
							img.close();
							save({ avatar: canvas.toDataURL("image/webp", 0.8) });
						} catch {
							notify("請使用 5 MB 內的 PNG、JPEG 或 WebP 圖片");
						}
					}}
				/>
			</label>
			{avatar && <button onClick={() => save({ avatar: "" })}>恢復預設頭像</button>}
		</div>
	);
}
