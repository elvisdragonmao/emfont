import { dispatchNotification, font, productionSite, useDemo } from "@emfont/catalog";
import { Dialog, Dropdown, Field, FileButton, Go, Head } from "@emfont/ui";
import { ImageSquare, Plus } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router";
import { SelectFont } from "../fonts/select";
import { useImageDrop } from "../image-drop";
import { notify } from "../state";
import { communityFetch, imageAccept, useMyWorks, workKinds, type Work } from "./client";
import "./community.css";

const reviewText = {
	pending: "已公開 · 待審查",
	approved: "已公開 · 已審查",
	revision_requested: "已公開 · 待補件",
	hidden: "已隱藏"
};

export function MyWorks() {
	const { works, loading, error } = useMyWorks();
	const client = useQueryClient();
	const [activeId, setActive] = useState("");
	const [confirming, setConfirming] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [deleteError, setDeleteError] = useState("");
	const active = works.find(work => work.id === activeId);

	function close() {
		setActive("");
		setConfirming(false);
		setDeleteError("");
	}

	async function remove(id: string) {
		setDeleting(true);
		setDeleteError("");
		try {
			if (productionSite) await communityFetch<{ id: string }>("/api/works/" + encodeURIComponent(id), { method: "DELETE" });
			const { bookmarks, comments, posts, save } = useDemo.getState();
			const remaining = bookmarks.filter(bookmark => bookmark !== id);
			if (productionSite) {
				save({ bookmarks: remaining });
				for (const key of ["works", "mine"]) {
					client.setQueriesData<{ works: Work[] }>({ queryKey: ["community", key] }, prior => prior && { works: prior.works.filter(work => work.id !== id) });
				}
				client.removeQueries({ queryKey: ["community", "detail", id] });
				client.removeQueries({ queryKey: ["community", "comments", "work", id] });
				void client.invalidateQueries({ queryKey: ["community"] });
			} else {
				const nextComments = { ...comments };
				delete nextComments[id];
				save({ bookmarks: remaining, comments: nextComments, posts: posts.filter(post => post.id !== id) });
			}
			close();
			notify("作品已刪除");
		} catch (cause) {
			setDeleteError(cause instanceof Error ? cause.message : "無法刪除作品，請稍後再試。");
		} finally {
			setDeleting(false);
		}
	}
	return (
		<>
			<Head title="我的作品">
				<Go to="/explore/submit" className="pill ink">
					<Plus /> 新增作品
				</Go>
			</Head>
			{loading && (
				<p className="empty" role="status">
					載入作品中…
				</p>
			)}
			{error && (
				<p className="empty" role="alert">
					{error.message}
				</p>
			)}
			{!loading && !error && !works.length && <p className="empty">還沒有發佈的設計作品。</p>}
			<div className="projectGallery">
				{works.map(work => (
					<article key={work.id}>
						<button onClick={() => setActive(work.id)} className="block w-full text-left">
							{work.photo && <img src={work.photo.src} alt={work.title} loading="lazy" />}
							<span className="spread mt-4">
								<strong>{work.title}</strong>
								<small>{reviewText[work.review ?? "pending"]}</small>
							</span>
						</button>
						<div className="spread mt-2">
							<small>{font(work.font)?.name || "待辨識"}</small>
							<Go to={"/explore/submit?edit=" + work.id}>編輯 ↗</Go>
						</div>
					</article>
				))}
			</div>
			{active && (
				<Dialog
					label={active.title}
					close={() => {
						if (!deleting) close();
					}}
				>
					<div className="stack">
						<h2>{active.title}</h2>
						<p className="whitespace-pre-wrap">{active.note}</p>
						{active.reviewNote && <p className="whitespace-pre-wrap">審查意見　{active.reviewNote}</p>}
						{active.photo && (
							<figure>
								<img src={active.photo.src} alt={active.title} />
								<figcaption>{font(active.font)?.name || "待辨識"}</figcaption>
							</figure>
						)}
						{confirming ? (
							<div className="stack">
								<p>確定刪除這件作品？圖片、留言和收藏紀錄會一併移除，刪除後無法復原。</p>
								{deleteError && <p role="alert">{deleteError}</p>}
								<div className="line">
									<button
										className="pill"
										type="button"
										disabled={deleting}
										onClick={() => {
											setConfirming(false);
											setDeleteError("");
										}}
									>
										取消
									</button>
									<button className="pill danger" type="button" disabled={deleting} onClick={() => void remove(active.id)}>
										{deleting ? "刪除中…" : "確定刪除"}
									</button>
								</div>
							</div>
						) : (
							<>
								{active.review !== "hidden" && <Go to={"/explore/" + active.id}>查看公開作品 ↗</Go>}
								<div className="line">
									<Go className="pill" to={"/explore/submit?edit=" + active.id}>
										編輯作品
									</Go>
									<button className="pill danger" type="button" onClick={() => setConfirming(true)}>
										刪除作品
									</button>
								</div>
							</>
						)}
					</div>
				</Dialog>
			)}
		</>
	);
}

export function WorkEditor() {
	const [q] = useSearchParams();
	const edit = q.get("edit");
	const { works, loading, error } = useMyWorks();
	if (!edit) return <EditWork key="new" initialFont={font(q.get("font"))?.id ?? ""} />;
	if (loading)
		return (
			<p className="empty" role="status">
				載入作品中…
			</p>
		);
	if (error)
		return (
			<p className="empty" role="alert">
				{error.message}
			</p>
		);
	const prior = works.find(work => work.id === edit);
	if (!prior)
		return (
			<div className="empty">
				<p>找不到可編輯的作品。</p>
				<Go to="/dashboard/works">回我的作品</Go>
			</div>
		);
	return <EditWork key={edit} prior={prior} />;
}

function EditWork({ prior, initialFont = "" }: { prior?: Work; initialFont?: string }) {
	const go = useNavigate();
	const client = useQueryClient();
	const { submit, hash } = useDemo();
	const [title, setTitle] = useState(prior?.title ?? "");
	const [note, setNote] = useState(prior?.note ?? "");
	const [target, setTarget] = useState(prior?.font ?? initialFont);
	const [kind, setKind] = useState(prior?.kind && workKinds.includes(prior.kind) ? prior.kind : "讀者投稿");
	const [selected, setSelected] = useState<File>();
	const [photo, setPhoto] = useState(prior?.photo);
	const [preview, setPreview] = useState(false);
	const [uploading, setUploading] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");
	const fontName = font(target)?.name || "待辨識";
	const maxBytes = productionSite ? 5 * 1024 * 1024 : 800_000;
	const maxSize = productionSite ? "5 MB" : "800 KB";
	const objectUrl = photo?.src.startsWith("blob:") ? photo.src : "";
	useEffect(
		() => () => {
			if (objectUrl) URL.revokeObjectURL(objectUrl);
		},
		[objectUrl]
	);

	const dragging = useImageDrop(upload, setError, saving || uploading);
	async function upload(file: File) {
		if (file.size > maxBytes || !imageAccept.split(",").includes(file.type)) {
			setError("請選擇 " + maxSize + " 以下的 PNG、JPEG 或 WebP。");
			return;
		}
		setError("");
		setUploading(true);
		try {
			const image = await createImageBitmap(file);
			image.close();
			setPreview(false);
			if (productionSite) {
				setSelected(file);
				setPhoto({ src: URL.createObjectURL(file), x: 50, y: 50 });
			} else {
				const src = await new Promise<string>((resolve, reject) => {
					const reader = new FileReader();
					reader.onload = () => resolve(String(reader.result));
					reader.onerror = () => reject(reader.error);
					reader.readAsDataURL(file);
				});
				setPhoto({ src, x: 50, y: 50 });
			}
		} catch {
			setError("無法讀取圖片，請重新選擇。");
		} finally {
			setUploading(false);
		}
	}

	async function save() {
		if (saving) return;
		if (!title.trim() || !note.trim()) return setError("請填寫作品標題與描述。");
		if (!photo) return setError("請選擇一張作品圖片。");
		setError("");
		if (!preview) {
			setPreview(true);
			window.scrollTo(0, 0);
			return;
		}
		setSaving(true);
		try {
			if (productionSite) {
				const form = new FormData();
				for (const [key, value] of Object.entries({ title, note, kind, font: target, x: String(photo.x), y: String(photo.y) })) {
					form.set(key, value);
				}
				if (selected) form.set("image", selected);
				await communityFetch<{ id: string }>("/api/works" + (prior ? "/" + encodeURIComponent(prior.id) : ""), {
					method: prior ? "PATCH" : "POST",
					body: form
				});
				void client.invalidateQueries({ queryKey: ["community"] });
			} else {
				const id = prior?.id ?? crypto.randomUUID();
				submit({ id, owner: hash || "guest", type: "案例", title: title.trim(), target, note: note.trim(), state: "已公開", review: "待審", images: [photo] });
				if (photo.src !== prior?.photo?.src) void dispatchNotification({ kind: "work", title: title.trim(), font: fontName, url: location.origin + "/explore/" + id });
			}
			go("/dashboard/works", { viewTransition: true });
			notify(prior ? "已儲存作品" : "作品已發佈");
		} catch (cause) {
			setError(productionSite && cause instanceof Error ? cause.message : "無法儲存作品，請縮小圖片後重試。");
		} finally {
			setSaving(false);
		}
	}

	return (
		<div className="workEditor">
			{dragging &&
				createPortal(
					<div className="workDrop" role="status">
						<div>
							<ImageSquare size={48} weight="light" />
							<strong>{photo ? "放開以更換作品圖片" : "放開以上傳作品圖片"}</strong>
						</div>
					</div>,
					document.body
				)}
			<Go to="/dashboard/works">← 我的作品</Go>
			<Head title={prior ? "編輯作品" : "投稿作品"} sub={preview ? "確認內容" : "填寫資料"} />
			{prior?.reviewNote && <p className="surface whitespace-pre-wrap">審查意見　{prior.reviewNote}</p>}
			<div className="workColumns">
				<section className="artColumn">
					<div className="artPreview">
						{photo ? (
							<figure className="relative">
								<img
									className={preview ? "" : "cursor-crosshair"}
									src={photo.src}
									alt={title || "作品圖片"}
									onClick={e => {
										if (preview) return;
										const rect = e.currentTarget.getBoundingClientRect();
										const position = (offset: number, size: number) => Math.min(100, Math.max(0, Math.round((100 * offset) / size)));
										setPhoto({ ...photo, x: position(e.clientX - rect.left, rect.width), y: position(e.clientY - rect.top, rect.height) });
									}}
								/>
								<span className="tag" style={{ left: photo.x + "%", top: photo.y + "%" }}>
									{fontName}
								</span>
							</figure>
						) : (
							<div className="emptyArt">
								<ImageSquare size={44} weight="light" aria-hidden />
								<FileButton label="選擇圖片" accept={imageAccept} onFile={upload} disabled={uploading} />
								<small>
									也可以拖到頁面任一處
									<br />
									PNG、JPEG 或 WebP，最大 {maxSize}
								</small>
							</div>
						)}
					</div>
					{photo && !preview && (
						<>
							<div className="spread">
								<small>點選圖片標記字型位置</small>
								<div className="line">
									<FileButton label="更換圖片" accept={imageAccept} onFile={upload} disabled={uploading} />
									<button
										disabled={uploading}
										onClick={() => {
											setPhoto(undefined);
											setSelected(undefined);
											setError("");
										}}
									>
										移除
									</button>
								</div>
							</div>
							<details className="markerPosition">
								<summary>微調標記位置</summary>
								{(["x", "y"] as const).map(axis => (
									<label key={axis}>
										{axis === "x" ? "水平" : "垂直"}
										<input type="range" min={0} max={100} step="any" value={photo[axis]} onChange={e => setPhoto({ ...photo, [axis]: e.target.valueAsNumber })} />
									</label>
								))}
							</details>
						</>
					)}
				</section>
				<div className="surface stack workFields">
					{preview ? (
						<>
							<h2>{title}</h2>
							<p className="whitespace-pre-wrap">{note}</p>
							<p>使用字型　{fontName}</p>
							<p>作品類型　{kind}</p>
							{(!prior || prior.review !== "hidden") && <small>送出後，圖片和以上內容會立即公開。</small>}
						</>
					) : (
						<>
							<Field label="作品標題">
								<input value={title} maxLength={80} placeholder="為作品取個名字" onChange={e => setTitle(e.target.value)} />
							</Field>
							<Field label="作品描述">
								<textarea rows={5} value={note} maxLength={2000} placeholder="介紹作品、選用字型的原因與圖片來源" onChange={e => setNote(e.target.value)} />
							</Field>
							<Field label="作品類型">
								<Dropdown label="作品類型" options={workKinds} value={kind} onChange={setKind} />
							</Field>
							<Field label="使用字型">
								<SelectFont label="使用字型" value={target} empty="待辨識" change={setTarget} />
							</Field>
						</>
					)}
					{error && <p role="alert">{error}</p>}
					<div className="line justify-end">
						{preview && (
							<button disabled={saving} onClick={() => setPreview(false)}>
								返回修改
							</button>
						)}
						<button className="pill ink" disabled={uploading || saving} onClick={() => void save()}>
							{saving ? "儲存中…" : preview ? (prior ? "儲存作品" : "發佈作品") : "預覽"}
						</button>
					</div>
				</div>
			</div>
		</div>
	);
}
