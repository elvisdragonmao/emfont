import { useDemo } from "@emfont/catalog";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
type Trial = { text: string; size: number; dark: boolean; vertical: boolean; compare: string[]; heading: string; body: string; latin: string; draft: string };
export const trial = create<Trial & { set: (s: Partial<Trial>) => void }>()(
	persist(set => ({ text: "", size: 72, dark: false, vertical: false, compare: [], heading: "NotoSerifTC", body: "Iansui", latin: "Georgia", draft: "字裡行間 Café", set: s => set(s) }), {
		name: "trial-v1",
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
	notify(has ? "已移出收藏" : "已加入我的字型");
}
export function compare(id: string) {
	const { compare, set } = trial.getState();
	if (compare.includes(id)) set({ compare: compare.filter(x => x !== id) });
	else if (compare.length < 4) set({ compare: [...compare, id] });
	else notify("最多比較四套，請先移除一套");
}
