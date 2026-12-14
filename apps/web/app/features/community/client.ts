import { productionSite, published, useDemo } from "@emfont/catalog";
import { useQuery } from "@tanstack/react-query";

export type Review = "pending" | "approved" | "revision_requested" | "hidden";
export type Work = {
	id: string;
	title: string;
	note: string;
	kind: string;
	font: string;
	image?: string;
	photo?: { src: string; x: number; y: number };
	author?: string;
	createdAt?: string;
	review?: Review;
	reviewNote?: string;
};

export const workKinds = ["海報", "包裝與品牌", "出版與攝影", "平面設計", "唱片封面", "手寫菜單", "店內公告", "讀者投稿"];
export const imageAccept = "image/png,image/jpeg,image/webp";

export async function communityFetch<T>(path: string, init?: RequestInit): Promise<T> {
	const response = await fetch(path, init);
	const data = await response.json().catch(() => null);
	if (!response.ok || !data) throw new Error(data?.message ?? "目前無法連線，請稍後再試。");
	return data as T;
}

export function useWorks(fontId?: string, enabled = true) {
	const posts = useDemo(s => s.posts);
	const query = useQuery({
		queryKey: ["community", "works", fontId],
		queryFn: ({ signal }) => communityFetch<{ works: Work[] }>("/api/works" + (fontId ? "?font=" + encodeURIComponent(fontId) : ""), { signal }),
		enabled: productionSite && enabled,
		staleTime: 30_000
	});
	const demo = productionSite || !enabled ? [] : published(posts).filter(work => !fontId || work.font === fontId);
	return { works: query.data?.works ?? demo, loading: query.isLoading, error: query.error };
}

export function useWork(id?: string, initial?: Work) {
	const query = useQuery({
		queryKey: ["community", "detail", id],
		queryFn: async ({ signal }) => {
			const response = await fetch("/api/works/" + encodeURIComponent(id ?? ""), { signal });
			if (response.status === 404) return null;
			if (!response.ok) throw new Error("目前無法載入作品。");
			return ((await response.json()) as { work: Work }).work;
		},
		initialData: initial,
		enabled: productionSite && !!id,
		staleTime: 30_000
	});
	return { work: query.data, loading: query.isLoading, error: query.error };
}

export function useMyWorks() {
	const { hash, posts } = useDemo();
	const query = useQuery({
		queryKey: ["community", "mine", hash],
		queryFn: ({ signal }) => communityFetch<{ works: Work[] }>("/api/works/mine", { signal }),
		enabled: productionSite && !!hash,
		staleTime: 30_000
	});
	const demo: Work[] = productionSite
		? []
		: posts
				.filter(p => p.type === "案例" && (!p.owner || p.owner === (hash || "guest")) && p.images?.[0])
				.map(p => ({
					id: p.id,
					title: p.title,
					note: p.note,
					kind: p.target ? "讀者投稿" : "待辨識",
					font: p.target,
					photo: p.images?.[0],
					review: p.reply ? "revision_requested" : p.review === "已審查" ? "approved" : "pending",
					reviewNote: p.reply
				}));
	return { works: query.data?.works ?? demo, loading: query.isLoading, error: query.error };
}
