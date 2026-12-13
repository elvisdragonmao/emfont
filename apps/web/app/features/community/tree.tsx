import { family, font, type Font } from "@emfont/catalog";
import { Go, Head } from "@emfont/ui";
import { useViewParams } from "../useViewParams";
import { ExploreNav } from "./gallery";
const groups = [
	["思源黑體", "NotoSansTC", "ChironHeiHK", "ChironGoRoundTC", "GenSenRoundedTW"],
	["思源宋體", "NotoSerifTC", "ChironSungHK", "GenYoMinTW", "GenRyuMinTW"],
	["Klee One", "Iansui", "LXGWWenKaiTC"],
	["Kosugi Maru", "jfOpenHuninn"],
	["辰宇落雁體", "ChenYuLuoYan", "ChenYuLuoYanMono"],
	["IBM Plex", "IBMPlexSansJP"],
	["美咲字體", "BoutiqueBitmap7x7"],
	["縫合像素", "FusionPixelFont12pxMono"]
];
export function Tree({ f }: { f?: Font }) {
	const [q, set] = useViewParams(),
		[name, ...members] = groups.find(g => (f ? g.includes(f.id) : q.get("family") === g[0])) || groups[0];
	return (
		<div className="stack">
			{!f && (
				<div className="line">
					{groups.map(([n]) => (
						<button className="pill" aria-pressed={n === name} key={n} onClick={() => set({ family: n }, { viewTransition: true, preventScrollReset: true })}>
							{n}
						</button>
					))}
				</div>
			)}
			<div className="grove">
				<strong>{name}</strong>
				<div>
					{members.map(id => {
						const a = font(id)!;
						return (
							<Go key={id} to={"/fonts/" + id} aria-current={id === f?.id ? "page" : undefined}>
								<span style={{ fontFamily: family(a) }}>{a.name}</span>
								<small>{a.author}</small>
							</Go>
						);
					})}
				</div>
			</div>
			<div className="spread">
				<small>按共同來源或系列分組，分支包含間接衍生與地區版本。點選字型查看專案來源。</small>
				{f && <Go to={"/tree?family=" + encodeURIComponent(name)}>所有家族 ↗</Go>}
			</div>
		</div>
	);
}
export default function Trees() {
	return (
		<>
			<Head title="字型關係樹">
				<ExploreNav current="/tree" />
			</Head>
			<Tree />
		</>
	);
}
