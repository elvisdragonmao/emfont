import { family, font, type Font } from "@emfont/catalog";
import { Go, Head } from "@emfont/ui";
import { useViewParams } from "../useViewParams";
const groups = [
	["思源黑體", "NotoSansTC", "ChironHeiHK", "ChironGoRoundTC", "GenSenRoundedTW", "GenYoGothicTW"],
	["思源宋體", "NotoSerifTC", "ChironSungHK", "GenYoMinTW", "GenRyuMinTW"],
	["Klee One", "Iansui", "LXGWWenKaiTC"],
	["Kosugi Maru", "jfOpenHuninn"],
	["辰宇落雁體", "ChenYuLuoYan", "ChenYuLuoYanMono"],
	["IBM Plex", "IBMPlexSansJP"],
	["美咲字體", "BoutiqueBitmap7x7"],
	["縫合像素", "FusionPixelFont12pxMono"]
].flatMap(([name, ...ids]) => {
	const members = ids.flatMap(id => {
		const face = font(id);
		return face ? [face] : [];
	});
	return members.length ? [{ name, members }] : [];
});
export function Tree({ f }: { f?: Font }) {
	const [q, set] = useViewParams();
	const group = groups.find(g => (f ? g.members.some(face => face.id === f.id) : q.get("family") === g.name)) ?? groups[0];
	if (!group) return <p>尚無字型關係資料。</p>;
	const { name } = group;
	const root = group.members.find(face => face.name === name);
	const members = group.members.filter(face => face !== root);
	return (
		<div className="stack">
			{!f && (
				<div className="line">
					{groups.map(({ name: n }) => (
						<button className="pill" aria-pressed={n === name} key={n} onClick={() => set({ family: n }, { viewTransition: false, preventScrollReset: true })}>
							{n}
						</button>
					))}
				</div>
			)}
			<div key={name} className="localChange grove">
				{root ? (
					<Go to={"/fonts/" + root.id} className="rootFace" style={{ fontFamily: family(root) }}>
						{name}
					</Go>
				) : (
					<strong title="尚未收錄">{name}</strong>
				)}
				{members.length > 0 && (
					<div>
						{members.map(a => (
							<Go key={a.id} to={"/fonts/" + a.id} aria-current={a.id === f?.id ? "page" : undefined}>
								<span style={{ fontFamily: family(a) }}>{a.name}</span>
								<small>{a.author}</small>
							</Go>
						))}
					</div>
				)}
			</div>
			<div className="spread">
				<small>按共同來源或系列分組，分支包含間接衍生與地區版本。灰色節點為尚未收錄的字型。</small>
				{f && <Go to={"/tree?family=" + encodeURIComponent(name)}>所有家族 ↗</Go>}
			</div>
		</div>
	);
}
export default function Trees() {
	return (
		<>
			<Head title="字型關係樹" />
			<Tree />
		</>
	);
}
