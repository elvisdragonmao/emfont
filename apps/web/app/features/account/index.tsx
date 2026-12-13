import { authors, font, fonts, published, useDemo, type Submission } from "@emfont/catalog";
import { CopyButton, Go, Head, Row } from "@emfont/ui";
import { useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import "../community/community.css";
import { Gallery } from "../community/gallery";
import { Actions, Sample, SelectFont, TrialBar } from "../fonts/common";
import "../fonts/type.css";
import { Login } from "../navigation";
import Missing from "../not-found";
import { notify, openPanel, trial } from "../state";
const tabs = [
	["", "作者總覽"],
	["/fonts", "字型與版本"],
	["/upload", "上傳版本"],
	["/requests", "缺字需求"],
	["/explore", "確認使用案例"]
];
export default function Account() {
	const { pathname: path } = useLocation(),
		{ id, slug, tab } = useParams(),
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
				<p>原型只使用本機示範帳號。</p>
				<button className="pill ink" onClick={() => openPanel("登入")}>
					登入
				</button>
			</div>
		);
	if (path === "/settings")
		return (
			<>
				<Head title="帳號設定" />
				<div className="chapter">
					<h2>示範帳號</h2>
					<div className="stack">
						<Avatar />
						<label>
							顯示名稱　
							<input
								defaultValue={s.member}
								onBlur={e => {
									if (e.target.value.trim()) s.save({ member: e.target.value.trim() });
								}}
							/>
						</label>
						<button className="pill" onClick={() => s.save({ member: "" })}>
							登出
						</button>
						<button
							onClick={() => {
								if (confirm("清除這台裝置的示範投稿、收藏和試排資料？")) {
									s.reset();
									trial.persist.clearStorage();
									location.assign("/");
								}
							}}
						>
							重設所有示範資料
						</button>
					</div>
				</div>
			</>
		);
	if (path === "/explore/submit" || slug || tab === "upload") return <Submit type={slug ? "認領" : tab ? "版本" : "案例"} slug={slug} />;
	if (path === "/dashboard")
		return (
			<>
				<Head title="我的字型">
					<Go to="/dashboard/author">作者工作區 ↗</Go>
				</Head>
				<Collection /> <Repository />
				<div className="chapter">
					<h2>我的投稿</h2>
					<div className="stack">
						<Go to="/explore/submit">＋ 投稿案例</Go>
						<Records items={s.posts} />
						<a href="/admin">模擬團隊審核 ↗</a>
					</div>
				</div>
			</>
		);
	if (tab && !tabs.some(a => a[0] === "/" + tab)) return <Missing />;
	return (
		<>
			<Head title={tabs.find(t => t[0] === "/" + tab)?.[1] ?? "作者工作區"} sub={s.member + "　／　示範作者"}>
				<Go to="/dashboard">回到我的字型 ↗</Go>
			</Head>
			<div className="line mb-12">
				{tabs.map(([key, title]) => (
					<Go to={"/dashboard/author" + key} key={key} className={"pill " + ((tab ? "/" + tab : "") === key ? "ink" : "")}>
						{title}
					</Go>
				))}
			</div>
			{!tab && (
				<>
					<div className="chapter">
						<h2>認領紀錄</h2>
						<div className="stack">
							<Records items={s.posts.filter(p => p.type === "認領")} />
							<Go to="/designer">尋找作者頁 ↗</Go>
						</div>
					</div>
					<div className="chapter">
						<h2>處理進度</h2>
						<div className="stack">
							<Records items={s.posts.filter(p => p.type === "版本")} />
							<a href="/admin">模擬團隊審核 ↗</a>
						</div>
					</div>
				</>
			)}
			{tab === "fonts" &&
				fonts.map(f => (
					<Row
						key={f.id}
						to={"/dashboard/author/upload?font=" + f.id}
						title={f.name}
						meta={"目前 " + (s.posts.find(p => p.type === "版本" && p.target === f.id && p.state === "已公開")?.title || f.version) + " · 上傳新版"}
					/>
				))}
			{tab === "requests" && (
				<div className="stack">
					{!s.reports.length ? (
						<Go to="/fonts/Iansui#try">目前沒有需求，從試排文字回報缺字 ↗</Go>
					) : (
						s.reports.map(r => (
							<div className="spread" key={r}>
								{r}
								<button onClick={() => s.save({ reports: s.reports.filter(a => a !== r) })}>標為已處理</button>
							</div>
						))
					)}
				</div>
			)}
			{tab === "explore" && <Records items={s.posts.filter(p => p.type === "案例")} />}
		</>
	);
}
function Collection({ guest = false, id }: { guest?: boolean; id?: string }) {
	const { shared, list, favorites, save, bookmarks, posts } = useDemo(),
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
				<Head title={list} sub="公開清單 · 本機示意" />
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
								<CopyButton label="複製示範連結" value={typeof window === "undefined" ? "" : location.origin + "/lists/mine"} />
							</>
						)}
					</div>
					<small>分享僅供同一瀏覽器的分頁預覽，可登出後查看。</small>
				</>
			)}
			{favorites.length ? <TrialBar /> : <Go to="/fonts">還沒有收藏，先去挑字 ↗</Go>}
			{favorites.map(id => {
				const f = font(id)!;
				return (
					<div key={id} className="stack">
						<div className="spread">
							<Go to={"/fonts/" + id}>{f.name} ↗</Go>
							{!guest && <Actions f={f} />}
						</div>
						<Sample f={f} size={size} text={text || "永"} />
					</div>
				);
			})}
			<div className="spread mt-8" id="works">
				<h2>我的作品</h2>
				<Go to="/explore">探索設計作品 ↗</Go>
			</div>
			{bookmarks.length ? <Gallery items={published(posts).filter(p => bookmarks.includes(p.id))} /> : <small>收藏的設計作品會出現在這裡。</small>}
		</div>
	);
}
function Records({ items }: { items: Submission[] }) {
	return !items.length ? (
		<small>尚無紀錄</small>
	) : (
		<>
			{items.map(x => (
				<div key={x.id} className="stack border-t border-stone-300 py-5">
					<div className="spread">
						{x.title}
						<small>
							{x.type} · {x.state}
						</small>
					</div>
					{x.reply && <p>{x.reply}</p>}
					{x.state === "已公開" ? (
						<Go to={x.type === "案例" ? "/explore/" + x.id : x.type === "版本" ? "/fonts/" + x.target + "#versions" : "/dashboard/author"}>查看結果 ↗</Go>
					) : x.state !== "待審" ? (
						<Go to={(x.type === "認領" ? "/designer/" + x.target + "/claim" : x.type === "案例" ? "/explore/submit" : "/dashboard/author/upload") + "?edit=" + x.id}>修改並重送 ↗</Go>
					) : (
						<a href="/admin">前往示範審核 ↗</a>
					)}
				</div>
			))}
		</>
	);
}
function Submit({ type, slug }: { type: Submission["type"]; slug?: string }) {
	const [q] = useSearchParams(),
		{ posts, submit } = useDemo(),
		prior = posts.find(p => p.id === q.get("edit") && p.type === type),
		editing = type === "案例",
		claim = type === "認領",
		go = useNavigate();
	const [title, name] = useState(prior?.title ?? authors.find(a => a.slug === slug)?.author ?? ""),
		[target, select] = useState<string>(prior?.target || slug || font(q.get("font"))?.id || "Iansui"),
		[note, write] = useState(prior?.note || ""),
		[preview, show] = useState(false);
	const [images, change] = useState(prior?.images ?? []),
		[error, report] = useState("");
	const label = editing ? "投稿案例" : claim ? "認領作者頁" : "上傳版本";
	function add(src: string) {
		change(old => [...old, { src, tag: target, x: 50, y: 50 }]);
	}
	function send() {
		const item: Submission = { id: prior?.id || crypto.randomUUID(), type, title, target: editing ? images[0]?.tag : target, note, state: "待審", images };
		try {
			submit(item);
			go("/dashboard", { viewTransition: true });
			notify("已送至本機審核");
		} catch {
			report("本機空間不足，請縮小圖片。");
		}
	}
	const selected = font(target);
	return (
		<div className="prose stack">
			<Go to="/dashboard">← 我的投稿</Go>
			<Head title={label} sub={preview ? "02　確認內容" : "01　填寫資料"} />
			<small>示範流程，請勿輸入私人資料。{type === "版本" ? "只讀取檔名，不會上傳字檔。" : ""}</small>
			{preview ? (
				<>
					<h2>{title}</h2>
					<p>{note}</p>
					{!editing && <p>{selected?.name || target}</p>}
				</>
			) : (
				<>
					{type === "版本" && (
						<>
							<SelectFont value={target} change={select} />
							<input aria-label="字檔" type="file" accept=".ttf,.otf,.woff2" onChange={e => write(e.target.files?.[0]?.name || "")} />
						</>
					)}
					<input aria-label="標題" placeholder={type === "版本" ? "版本名稱，例 v1.1" : "作品名稱"} value={title} onChange={e => name(e.target.value)} />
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
								＋ 加一張示範圖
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
						模擬送審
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
			{avatar && <img className="size-16 object-cover rounded-full" src={avatar} alt="頭像" />}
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
							canvas.width = canvas.height = 112;
							canvas.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 112, 112);
							img.close();
							save({ avatar: canvas.toDataURL("image/webp", 0.8) });
						} catch {
							notify("請使用 5 MB 內的 PNG、JPEG 或 WebP 圖片");
						}
					}}
				/>
			</label>
			{avatar && <button onClick={() => save({ avatar: "" })}>移除</button>}
		</div>
	);
}
function Repository() {
	const { repo, save } = useDemo();
	return (
		<form
			className="chapter"
			onSubmit={e => {
				e.preventDefault();
				save({ repo: String(new FormData(e.currentTarget).get("repo") || "") });
				notify("已儲存示範設定");
			}}
		>
			<h2>GitHub 版本更新</h2>
			<div className="stack">
				<label>
					來源專案
					<input
						type="url"
						className="w-full"
						name="repo"
						aria-label="GitHub Repo"
						defaultValue={repo}
						placeholder="https://github.com/owner/repo"
						pattern="https://github[.]com/[A-Za-z0-9_.\-]+/[A-Za-z0-9_.\-]+/?"
					/>
				</label>
				<small>{repo ? "已設定 " + repo + "。" : ""}原型僅儲存設定，尚未連接 GitHub 自動抓取版本。</small>
				<button className="pill self-start">儲存設定</button>
			</div>
		</form>
	);
}
