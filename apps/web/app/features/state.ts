import { productionSite, useDemo } from "@emfont/catalog";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
export const production = productionSite;
export const defaultComparison = production ? ["GenYoGothicTW", "ChenYuLuoYan"] : ["NotoSansTC", "GenYoGothicTW"];
type Trial = { text: string; size: number; compare: string[] };
export const trial = create<Trial & { set: (s: Partial<Trial>) => void }>()(
	persist(set => ({ text: "", size: 64, compare: [], set: s => set(s) }), {
		name: "trial-v1",
		version: 1,
		migrate: old => ({ ...(old as Trial), size: 64 }),
		partialize: ({ text, size, compare }) => ({ text, size, compare }),
		storage: createJSONStorage(() => sessionStorage),
		skipHydration: true
	})
);
export const panel = create<{ mode: string; pending?: string; notice: string }>(() => ({ mode: "", notice: "" }));
export const openPanel = (mode = "", pending?: string) => panel.setState({ mode, pending });
let timer: ReturnType<typeof setTimeout>;
export function notify(notice: string) {
	panel.setState({ notice });
	clearTimeout(timer);
	timer = setTimeout(() => panel.setState({ notice: "" }), 2200);
}
export type AccountData = {
	user: null | { id: string; name: string; role: "admin" | "member"; email: string; avatar: string; githubId: string | null; githubLogin: string | null };
	providers: { email: boolean; github: boolean };
	list?: string;
	shareId?: string | null;
	favorites?: string[];
	bookmarks?: string[];
};
export const account = create<AccountData & { ready: boolean; error: string }>(() => ({ user: null, providers: { email: false, github: false }, ready: !production, error: "" }));
export async function accountRequest<T = AccountData>(path = "", method = "GET", data?: object): Promise<T> {
	const blob = data instanceof Blob;
	const response = await fetch("/api/account" + path, {
		method,
		cache: "no-store",
		headers: data && !blob ? { "Content-Type": "application/json" } : undefined,
		body: blob ? data : data ? JSON.stringify(data) : undefined
	});
	const value = await response.json().catch(() => null);
	if (response.status === 401) applyAccount({ user: null, providers: account.getState().providers });
	if (!response.ok || !value) throw Error(value?.message || "帳號服務暫時無法使用，請稍後再試。");
	return value;
}

export function applyAccount(data: AccountData) {
	const { user } = data;
	account.setState({ user, providers: data.providers, ready: true, error: "", shareId: data.shareId || null });
	useDemo.setState({
		hash: user?.id || "",
		member: user?.name || "",
		displayName: user?.name || "",
		avatar: user?.avatar || "",
		members: user ? [{ id: user.id, name: user.name, role: user.role === "admin" ? "管理員" : "會員", active: true }] : [],
		favorites: data.favorites || [],
		bookmarks: data.bookmarks || [],
		list: data.list || "我的選字",
		shared: !!data.shareId
	});
}

export async function refreshAccount() {
	if (!production) return;
	try {
		applyAccount(await accountRequest());
	} catch {
		account.setState({ ready: true, error: "無法連線至帳號服務，請稍後重試。" });
	}
}

export async function logout() {
	if (!production) return useDemo.setState({ member: "" });
	try {
		applyAccount(await accountRequest("/logout", "POST"));
		location.replace("/");
	} catch {
		notify("登出失敗，請再試一次。");
	}
}

async function toggleFavorite(kind: "work" | "font", item: string, addOnly = false) {
	const field = kind === "font" ? "favorites" : "bookmarks";
	const current = useDemo.getState();
	if (!current.member) return openPanel("登入", kind === "font" ? item : "work:" + item);
	const saved = !current[field].includes(item);
	if (addOnly && !saved) return;
	if (production) {
		try {
			await accountRequest("/favorites", "PUT", { kind, item, saved });
		} catch {
			notify("無法更新收藏，請確認登入狀態再試。");
			return;
		}
		if (current.hash !== useDemo.getState().hash) return;
	}
	const list = useDemo.getState()[field].filter(x => x !== item);
	current.save({ [field]: saved ? [...list, item] : list });
	notify(saved ? "已加入我的收藏" : "已移出收藏");
}
export const saveFont = (id: string) => toggleFavorite("font", id);
export const saveWork = (id: string) => toggleFavorite("work", id);
export const finishFavorite = (pending: string) => (pending.startsWith("work:") ? toggleFavorite("work", pending.slice(5), true) : toggleFavorite("font", pending, true));
export function compare(id: string) {
	const { compare, set } = trial.getState();
	if (compare.includes(id)) set({ compare: compare.filter(x => x !== id) });
	else set({ compare: [...compare, id] });
}
