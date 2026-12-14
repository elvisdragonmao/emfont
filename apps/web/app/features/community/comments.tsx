import { productionSite, useDemo } from "@emfont/catalog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { openPanel } from "../state";
import { communityFetch } from "./client";

type Comment = { id?: string; name: string; body: string; avatar?: string; createdAt?: string };
const conversations: Record<string, Comment[]> = {
	tide: [{ name: "小汀", body: "看到「汐」旁邊那顆太陽，想到退潮時的淡水河。" }],
	oolong: [{ name: "阿青", body: "很喜歡瓶身的直排，芫荽的捺筆剛好有茶葉的形狀。" }],
	moon: [{ name: "立夏", body: "把字留在暗面，好像也跟著安靜下來了。" }],
	swing: [{ name: "小汀", body: "如果翻到 B 面，唱片也會換到另一邊嗎？" }],
	light: [{ name: "冬日", body: "喜歡圓圓的轉角，想拿來試排店裡的營業時間。" }],
	grid: [{ name: "子安", body: "這種點陣字讓我想到小時候的掌上遊戲機。" }]
};

export function CommentThread({ kind, id, suggestion }: { kind: "font" | "work"; id: string; suggestion?: { body: string } }) {
	const { comments, member, avatar, hash, save } = useDemo();
	const [message, write] = useState("");
	const [sending, setSending] = useState(false);
	const [sendError, setSendError] = useState("");
	const client = useQueryClient();
	const key = ["community", "comments", kind, id];
	const path = "/api/comments/" + kind + "/" + encodeURIComponent(id);
	const { data, isLoading, error } = useQuery({
		queryKey: key,
		queryFn: ({ signal }) => communityFetch<{ comments: Comment[] }>(path, { signal }),
		enabled: productionSite,
		staleTime: 30_000
	});
	const demoKey = kind === "font" ? "font-" + id : id;
	const local = comments[demoKey] ?? conversations[demoKey] ?? [];
	const thread: Comment[] = productionSite ? (data?.comments ?? []) : [...local].reverse();
	useEffect(() => {
		if (suggestion) write(suggestion.body);
	}, [suggestion]);
	async function submit() {
		const body = message.trim();
		if (!body || sending) return;
		if (productionSite && !member) {
			openPanel("登入");
			return;
		}
		if (!productionSite) {
			const name = member || "訪客";
			const picture = member ? avatar || (hash ? "https://gravatar.com/avatar/" + hash + "?s=64&d=mp" : "") : "";
			save({ comments: { ...comments, [demoKey]: [...local, { name, body, avatar: picture }] } });
			write("");
			return;
		}
		setSending(true);
		setSendError("");
		try {
			const { comment } = await communityFetch<{ comment: Comment }>(path, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ body })
			});
			client.setQueryData<{ comments: Comment[] }>(key, previous => ({
				comments: [comment, ...(previous?.comments ?? []).filter(item => item.id !== comment.id)]
			}));
			void client.invalidateQueries({ queryKey: key });
			write("");
		} catch (cause) {
			setSendError(cause instanceof Error ? cause.message : "目前無法送出留言。");
		} finally {
			setSending(false);
		}
	}
	return (
		<section className="stack commentsBlock" id="comments">
			<h3>留言{thread.length > 0 && " · " + thread.length}</h3>
			{productionSite && !member ? (
				<button type="button" className="pill self-start" onClick={() => openPanel("登入")}>
					登入留言
				</button>
			) : (
				<form
					className="line commentForm"
					onSubmit={e => {
						e.preventDefault();
						void submit();
					}}
				>
					<input className="flex-1" maxLength={400} placeholder="分享你的想法…" aria-label="留言" value={message} onChange={e => write(e.target.value)} disabled={sending} />
					<button disabled={!message.trim() || sending} className="pill ink">
						送出
					</button>
				</form>
			)}
			{sendError && <p role="alert">{sendError}</p>}
			{error ? (
				<p role="alert">目前無法載入留言。</p>
			) : isLoading ? (
				<p role="status">載入留言中…</p>
			) : !thread.length ? (
				<p className="muted">還沒有留言。</p>
			) : (
				<div className="thread">
					{thread.map((item, i) => (
						<div className="comment" key={item.id ?? i}>
							{item.avatar ? (
								<img className="size-8 rounded-full" src={item.avatar} alt="" />
							) : (
								<span className="commentAvatar" aria-hidden>
									{item.name[0]}
								</span>
							)}
							<b>{item.name}</b>
							<span className="whitespace-pre-wrap">{item.body}</span>
						</div>
					))}
				</div>
			)}
		</section>
	);
}
