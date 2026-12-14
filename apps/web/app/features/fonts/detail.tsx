import { family, font, fontInfo, fontLicense, pilotInfo, productionSite, published, regularWeight, useDemo, weights, type Font, type Project } from "@emfont/catalog";
import { CopyButton, Go } from "@emfont/ui";
import { ArrowDown, Circle, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "react-router";
import { useWorks } from "../community/client";
import { CommentThread } from "../community/comments";
import { Author, Gallery } from "../community/gallery";
import { Tree } from "../community/tree";
import { GithubLink } from "../github";
import { useFontMetadata } from "../metadata";
import Missing from "../not-found";
import { notify, openPanel, trial } from "../state";
import { Actions, Sample, Share, TrialBar, Weight, hex, missing, useMap } from "./common";
import { Coverage } from "./coverage";

import { Install } from "./install";
import "./type.css";
export function loader({ params }: { params: { id?: string } }) {
	// Personal projects are stored in the browser. Resolve their UUIDs after hydration.
	if (!font(params.id) && (productionSite || (!useDemo.getInitialState().projects.some(p => p.id === params.id) && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(params.id ?? ""))))
		throw new Response(null, { status: 404 });
	return null;
}
export function ErrorBoundary() {
	return <Missing />;
}
export default function Detail() {
	const { id } = useParams(),
		f = font(id),
		glyphs = useLocation().pathname.endsWith("/glyphs");
	const project = useDemo(s => (productionSite ? undefined : s.projects.find(p => p.id === id && (!p.owner || p.owner === (s.hash || "guest")))));
	if (glyphs) return f ? <Glyphs f={f} key={id} /> : <Missing />;
	if (!f && !project) return <Missing />;
	return <Book key={id} f={f} project={project} />;
}
const sections = [
	["try", "試排"],
	["use", "取得字型"],
	["license", "授權"],
	["coverage", "語言"],
	["family", "族譜"],
	["versions", "詳細資訊"],
	["designer", "作者"],
	["examples", "作品"]
];
const spacing = {
	leading: { label: "行距", unit: "倍", min: 0.5, max: 5, initial: 1.48 },
	tracking: { label: "字間距", unit: "em", min: -0.5, max: 2, initial: 0 }
};
function spacingValue(key: keyof typeof spacing, value: string) {
	const { min, max, initial } = spacing[key];
	return value === "" ? initial : Math.max(min, Math.min(max, Number(value)));
}
function Spacing({ kind, value, set }: { kind: keyof typeof spacing; value: string; set: (value: string) => void }) {
	const { label, unit, min, max } = spacing[kind];
	return (
		<label className="typeSpacing">
			{label}
			<span>
				<input
					aria-label={label}
					type="number"
					inputMode={min < 0 ? undefined : "decimal"}
					min={min}
					max={max}
					step="0.01"
					value={value}
					onChange={e => set(e.currentTarget.value)}
					onBlur={() => set(String(spacingValue(kind, value)))}
				/>
				{unit}
			</span>
		</label>
	);
}
function Book({ f, project }: { f?: Font; project?: Project }) {
	const item = f ?? project!;
	const typeface = f ? family(f) : '"project-' + item.id + '", ' + (item.id === "island" ? "var(--serif)" : "system-ui");
	const [leading, setLeading] = useState(String(spacing.leading.initial)),
		[tracking, setTracking] = useState(String(spacing.tracking.initial)),
		[reporting, setReporting] = useState(false);
	const { text, size, set, compare } = trial(),
		[w, weigh] = useState(f ? regularWeight(f) : 400),
		{ member, posts, edits, metadata, reports, save } = useDemo(),
		publicMetadata = useFontMetadata(),
		{ data, isError, refetch } = useMap(f, w),
		lost = missing(data, text);
	const [limit, more] = useState(4),
		all = published(posts),
		examples = all.filter(p => p.font === item.id),
		versions = productionSite ? [] : posts.filter(p => p.type === "版本" && p.target === item.id && p.state === "已公開");
	const info = f ? fontInfo(f, (productionSite ? publicMetadata : metadata)[f.id], edits[f.id]) : undefined;
	const pilot = f && pilotInfo(f.id);
	const showFamily = !productionSite || f?.id === "GenYoGothicTW";
	const bookSections = showFamily ? sections : sections.filter(([id]) => id !== "family");
	async function reportMissing() {
		if (!f || !lost?.length) return;
		if (!productionSite) {
			save({ reports: [...new Set([...reports, ...lost.map(c => f.id + " · " + c + " " + hex(c))])] });
			notify("已加入本機缺字需求");
			return;
		}
		const characters = lost.filter(c => !/^[\s\p{C}]$/u.test(c));
		if (!characters.length) return notify("請輸入可回報的缺字");
		if (!member) return openPanel("登入");
		setReporting(true);
		try {
			for (let i = 0; i < characters.length; i += 100) {
				const result = await fetch("/api/font-reports", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ family: f.id, characters: characters.slice(i, i + 100).join("") })
				});
				if (result.status === 401) return openPanel("登入");
				if (!result.ok) throw Error();
			}
			notify("已送出缺字回報");
		} catch {
			notify("無法送出缺字回報，請再試一次");
		} finally {
			setReporting(false);
		}
	}
	return (
		<div className="bookPage">
			<div className="spread mt-7">
				<Go to="/fonts">← 瀏覽字型</Go>
				{f && (
					<div className="line">
						<Actions f={f} />
						<Go className="pill" to="/tools/compare">
							比較 {compare.length}
						</Go>
					</div>
				)}
			</div>
			<div className="jacket">
				<div className="stack">
					<div className="line">
						{f
							? f.author.split(/\s*[×、]\s*/).map(a => (
									<Go key={a} to={"/designer/" + f.slug}>
										{a} ↗
									</Go>
								))
							: member}
					</div>
					<h1 style={{ fontFamily: typeface, fontWeight: productionSite ? w : undefined }}>{project?.name ?? item.name}</h1>
					{f ? (
						<small>
							{f.id}　／　{info?.kind.join("、")}　／　{f.available.length} 種字重
						</small>
					) : (
						<small>版本　{item.version}</small>
					)}
					<p>{project?.description || info?.note}</p>
					{f && (
						<div className="line">
							<Go className="pill" to={"/fonts/" + f.id + "/glyphs"}>
								字符表
							</Go>
							<a className="pill ink" href="#use">
								取得字型
							</a>
						</div>
					)}
				</div>
				<div className="typeWall" style={{ fontFamily: typeface, fontWeight: w }} aria-label="南去經三國 東來過五湖">
					{Array.from("南去經三國東來過五湖").map(c => (
						<span key={c}>{c}</span>
					))}
				</div>
			</div>
			<section id="try" className="surface stack">
				<div className="spread">
					<h2>
						<label htmlFor="demo">試排文字</label>
					</h2>
					<div className="line trialControls">
						<label className="line">
							<input aria-label="字級" type="range" min="20" max="140" value={size} onChange={e => set({ size: +e.target.value })} />
							{size} px
						</label>
						{f && <Weight f={f} w={w} set={weigh} />}
						<Spacing kind="leading" value={leading} set={setLeading} />
						<Spacing kind="tracking" value={tracking} set={setTracking} />
					</div>
				</div>
				<textarea
					id="demo"
					aria-label="試排文字"
					className="tryField"
					placeholder="在這裡寫下一句話。"
					style={{
						lineHeight: spacingValue("leading", leading),
						letterSpacing: spacingValue("tracking", tracking) + "em",
						fontFamily: typeface,
						fontSize: "min(" + size + "px,18vw)",
						fontWeight: w
					}}
					value={text}
					maxLength={1000}
					onChange={e => set({ text: e.target.value })}
				/>
				{f && (
					<>
						<div id="check" className="spread">
							<div className="line">
								{isError ? (
									<button onClick={() => refetch()}>重新讀取字表</button>
								) : !text ? (
									<button onClick={() => set({ text: "臺灣的鬱金香，𠮷。" })}>試試罕用字 ↗</button>
								) : !lost ? (
									"正在比對…"
								) : lost.length ? (
									<>
										<span>
											缺 {lost.length} 字　{lost.map(c => c + " " + hex(c)).join("、")}
										</span>
										<button className="pill" onClick={reportMissing} disabled={reporting}>
											{reporting ? "送出中…" : "回報缺字"}
										</button>
									</>
								) : (
									<span>全數收錄</span>
								)}
								{text && <button onClick={() => set({ text: "" })}>清除</button>}
							</div>
							<Share />
						</div>
						<div className="allWeights">
							{f.available.map(v => (
								<button key={v} aria-pressed={w === v} onClick={() => weigh(v)}>
									<span style={{ fontFamily: family(f), fontWeight: v }}>永</span>
									{v}
								</button>
							))}
						</div>
						{Object.entries({ 繁體中文: "從山裡寄來的一封信。", 简体中文: "从山里寄来的一封信。", 日本語: "山から届いた手紙。", 한국어: "산에서 온 편지.", English: "A letter from the hills." }).map(
							([label, copy]) => (
								<div className="language" key={label}>
									<small>{label}</small>
									<Sample f={f} w={w} text={copy} size={34} />
								</div>
							)
						)}
						<small>斜線方框表示這套字型未收錄該字元。</small>
					</>
				)}
			</section>
			{f && (
				<>
					<section id="use" className="surface">
						<Install faces={[f]} initialWeight={w} />
					</section>
					<section id="license">
						<div className="spread mb-6">
							<h2>授權</h2>
							<a href={fontLicense(f)}>SIL Open Font License 1.1　查看原文 ↗</a>
						</div>
						<div className="rights">
							{["商用", "印刷", "標誌", "教學", "嵌入", "修改", "散布", "單售", "改授權"].map((t, i) => (
								<div key={t}>
									{t}
									{i < 7 ? <Circle aria-label="允許" color="#45835b" weight="bold" /> : <X aria-label="禁止" color="#bd584b" weight="bold" />}
								</div>
							))}
						</div>
						<p className="muted mt-5">
							散布字檔（含嵌入與修改版）請保留版權聲明、附上 OFL 原文並沿用相同授權。修改版如要使用原作者指定的保留字型名稱，須另取得書面同意。字檔不可單獨販售。標誌設計的使用許可不保證商標註冊。
							<a className="underline" href="https://openfontlicense.org/ofl-faq/">
								授權常見問題 ↗
							</a>
						</p>
					</section>
					<section id="coverage" className="surface">
						<h2>語言涵蓋率</h2>
						<Coverage f={f} w={w} />
					</section>
					{showFamily && (
						<section id="family">
							<h2>字型關係</h2>
							{productionSite ? (
								<p>
									源樣黑體衍生自 <a href="https://github.com/adobe-fonts/source-han-sans">Adobe 思源黑體</a>。
								</p>
							) : (
								<Tree f={f} />
							)}
						</section>
					)}
				</>
			)}
			<section id="versions">
				<h2>詳細資訊</h2>
				<ul className="facts">
					<li>
						<span>版本</span>
						<b>{project?.version ?? "v" + (info?.version ?? item.version)}</b>
					</li>
					{f && (
						<>
							<li>
								<span>{productionSite ? "來源發布日" : "字檔最後更新"}</span>
								<time>{info?.updated}</time>
							</li>
							<li>
								<span>字重</span>
								{weights(f)}
							</li>
							<li>
								<span>收錄字元</span>
								{f.count.toLocaleString("en-US")}
							</li>
							<li>
								<span>{pilot ? "原始字檔" : "檔案"}</span>
								{pilot?.format ?? "WOFF2"}　{(f.size / 1e6).toFixed(2)} MB
							</li>
							<li>
								<span>專案來源</span>
								<GithubLink href={info?.repo ?? f.repo} />
							</li>
							{pilot && (
								<li>
									<span>原始版本</span>
									<a href={pilot.release}>上游發布頁 ↗</a>
								</li>
							)}
						</>
					)}
					{project?.file && (
						<li>
							<span>字檔</span>
							{project.file}
						</li>
					)}
					{project?.repo && (
						<li>
							<span>專案來源</span>
							<GithubLink href={project.repo} />
						</li>
					)}
					{versions.map(v => (
						<li key={v.id}>
							<span>{v.title}</span>
							{v.note}
						</li>
					))}
				</ul>
			</section>
			{f && (
				<section id="designer" className="surface">
					<h2>字型作者</h2>
					{productionSite ? <Go to={"/designer/" + f.slug}>{f.author} ↗</Go> : <Author f={f} />}
				</section>
			)}
			{f && productionSite && <ProductionWorks f={f} />}
			{f && !productionSite && (
				<section id="examples">
					<div className="spread mb-8">
						<h2>設計作品</h2>
						<Go className="pill ink" to={"/explore/submit?font=" + f.id}>
							投稿作品 ↗
						</Go>
					</div>
					<Gallery items={examples.slice(0, limit)} />
					{examples.length > limit && (
						<button className="pill mx-auto" onClick={() => more(limit + 4)}>
							顯示更多 <ArrowDown />
						</button>
					)}
					{!examples.length && <p className="muted">還沒有使用這套字型的作品。</p>}
				</section>
			)}
			<SectionNav items={f ? bookSections : localSections} />
		</div>
	);
}

function ProductionWorks({ f }: { f: Font }) {
	const { works, loading, error } = useWorks(f.id);
	return (
		<>
			<section id="examples">
				<div className="spread mb-8">
					<h2>設計作品</h2>
					<Go className="pill ink" to={"/explore/submit?font=" + f.id}>
						投稿作品 ↗
					</Go>
				</div>
				{loading ? <p>正在載入作品…</p> : error ? <p>目前無法載入作品。</p> : works.length ? <Gallery items={works} /> : <p className="muted">尚無使用這套字型的作品。</p>}
			</section>
			<CommentThread kind="font" id={f.id} />
		</>
	);
}

function Glyphs({ f }: { f: Font }) {
	const { data, isError, refetch } = useMap(f),
		{ text, set } = trial(),
		[n, more] = useState(100),
		[c, choose] = useState("永");
	const letters = text
		? [...new Set(text)]
		: Array.from(data ?? [])
				.filter(x => x.trim())
				.sort((a, b) => Number(b >= "一") - Number(a >= "一"));
	return (
		<div className="stack my-12">
			<Go to={"/fonts/" + f.id}>← {f.name}</Go>
			<h1>字符表</h1>
			<TrialBar />
			<div className="spread">
				<span>
					{c}　{hex(c)}　{data ? (data.has(c) ? "已收錄" : "缺字") : "尚未檢測"}
				</span>
				<CopyButton value={c} />
				{text && <button onClick={() => set({ text: "" })}>全部字元</button>}
				<Go to={"/fonts/" + f.id + "#check"}>缺字反查 ↗</Go>
			</div>
			{isError ? (
				<button onClick={() => refetch()}>載入失敗，重試</button>
			) : (
				<div className="letters">
					{letters.slice(0, n).map(v => (
						<button key={v} onClick={() => choose(v)} title={v + " " + hex(v)}>
							<Sample f={f} text={v} size={36} />
							<small>{hex(v)}</small>
						</button>
					))}
				</div>
			)}
			{letters.length > n && (
				<button className="pill" onClick={() => more(n + 100)}>
					再看 100 字
				</button>
			)}
		</div>
	);
}

const localSections = sections.filter(([id]) => id === "try" || id === "versions");
function SectionNav({ items }: { items: typeof sections }) {
	const [active, set] = useState(""),
		bar = useRef<HTMLElement>(null);
	useEffect(() => {
		const nodes = items.map(([id]) => document.getElementById(id)!);
		function update() {
			let current = "";
			for (const node of nodes) {
				if (node.getBoundingClientRect().top > innerHeight * 0.33) break;
				current = node.id;
			}
			set(current);
		}
		update();
		window.addEventListener("scroll", update, { passive: true });
		return () => window.removeEventListener("scroll", update);
	}, []);
	useEffect(() => {
		const el = bar.current,
			tab = el?.querySelector<HTMLElement>("[aria-current]");
		if (el && tab) el.scrollTo({ left: tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
	}, [active]);
	return (
		<nav ref={bar} className="bookNav" aria-label="字型內容">
			{items.map(([id, label]) => (
				<a aria-current={active === id ? "location" : undefined} key={id} href={"#" + id}>
					{label}
				</a>
			))}
		</nav>
	);
}
