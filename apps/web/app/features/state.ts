import { useDemo } from "@emfont/catalog";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
export const defaultComparison = ["NotoSansTC", "GenYoGothicTW"];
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
export function saveFont(id: string) {
	const { favorites, member, save } = useDemo.getState();
	if (!member) return openPanel("登入", id);
	const has = favorites.includes(id);
	save({ favorites: has ? favorites.filter(x => x !== id) : [...favorites, id] });
	notify(has ? "已移出收藏" : "已加入我的收藏");
}
export function compare(id: string) {
	const { compare, set } = trial.getState();
	if (compare.includes(id)) set({ compare: compare.filter(x => x !== id) });
	else set({ compare: [...compare, id] });
}
