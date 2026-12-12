import { authors, family, fonts, published, useDemo } from "@emfont/catalog";
import { Dialog, Go } from "@emfont/ui";
import { ArrowUpRight, List, MagnifyingGlass } from "@phosphor-icons/react";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { links, nav, titles } from "./guide/content";
import { openPanel, panel, saveFont, trial } from "./state";
export function Header() {
	const path = useLocation().pathname,
		member = useDemo(s => s.member);
	return (
		<header className="top">
			<Go to="/">
				<img src="/cafe/logo.svg" width="136" alt="emfont" />
			</Go>
			<nav>
				{nav.map(([to, name]) => (
					<Go key={to} aria-current={path.startsWith(to) ? "page" : undefined} to={to}>
						{name}
					</Go>
				))}
			</nav>
			<div className="line">
				<button aria-label="搜尋" onClick={() => openPanel("搜尋")}>
					<MagnifyingGlass size={21} />
				</button>
				<button className="desk" onClick={() => openPanel(member ? "選單" : "登入")}>
					{member || "登入"}
				</button>
				<button aria-label="選單" onClick={() => openPanel("選單")}>
					<List size={24} />
				</button>
			</div>
		</header>
	);
}
export function Footer() {
	return (
		<footer className="wrap">
			<div className="spread">
				<Go to="/">
					<img src="/cafe/logo.svg" alt="emfont" width="128" />
				</Go>
				<small>靜態原型 · 資料儲存在這台裝置</small>
			</div>
			<div className="line">
				{links.slice(0, 8).map(([to, name]) => (
					<Go key={to} to={to}>
						{name}
					</Go>
				))}
				<a href="https://github.com/elvisdragonmao/emfont">GitHub ↗</a>
				<a href="https://t.me/emfont">社群 ↗</a>
				<Go to="/docs/privacy">資料與隱私</Go>
				<a href="/admin">管理後台</a>
			</div>
		</footer>
	);
}
export function Login({ done }: { done: () => void }) {
	const [name, set] = useState(""),
		[code, send] = useState(false);
	const finish = () => {
		useDemo.setState({ member: name.trim() || "訪客編輯" });
		const { pending } = panel.getState();
		if (pending) saveFont(pending);
		openPanel();
		done();
	};
	return (
		<form
			className="stack"
			onSubmit={e => {
				e.preventDefault();
				if (code) finish();
				else send(true);
			}}
		>
			<h2>把喜歡的字留下來。</h2>
			<p>體驗帳號只存在此瀏覽器，不會寄信或驗證真實身分。</p>
			<input placeholder="顯示名稱" aria-label="顯示名稱" maxLength={24} value={name} onChange={e => set(e.target.value)} required />
			{code && <input required placeholder="示範驗證碼 123456" aria-label="示範驗證碼 123456" inputMode="numeric" pattern="123456" />}
			<button className="pill ink">{code ? "確認登入" : "取得示範驗證碼"}</button>
			<button type="button" onClick={finish}>
				快速體驗登入 ↗
			</button>
		</form>
	);
}
function Search() {
	const [q, set] = useState(""),
		[active, select] = useState(0),
		navigate = useNavigate(),
		posts = useDemo(s => s.posts);
	const results = [
		...fonts.map(f => ({ to: "/fonts/" + f.id, name: f.name + " · " + f.author, style: family(f) })),
		...authors.map(a => ({ to: "/authors/" + a.slug, name: a.author + " · 作者" })),
		...published(posts).map(a => ({ to: "/in-use/" + a.id, name: a.title + " · 案例" })),
		...Object.entries(titles).map(([to, name]) => ({ to, name }))
	];
	const items: { to: string; name: string; style?: string }[] = q
		? [{ to: "/fonts", name: "用「" + q + "」預覽所有字型" }, ...results.filter(i => (i.to + i.name).toLowerCase().includes(q.toLowerCase())), { to: "/tools/check", name: "反查缺字" }]
		: links.slice(0, 6).map(([to, name]) => ({ to, name }));
	function choose(i: number) {
		if (q && (i === 0 || i === items.length - 1)) trial.setState({ text: q });
		openPanel();
		navigate(items[i].to, { viewTransition: true });
	}
	return (
		<>
			<input
				type="search"
				placeholder="搜尋字型、作者、案例或文件"
				aria-label="全站搜尋"
				value={q}
				onChange={e => {
					set(e.target.value);
					select(0);
				}}
				onKeyDown={e => {
					if (e.nativeEvent.isComposing) return;
					if (e.key === "Enter") choose(active);
					if (e.key.startsWith("Arrow") && ["ArrowUp", "ArrowDown"].includes(e.key)) {
						e.preventDefault();
						const i = (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
						select(i);
						document.getElementById("result" + i)?.scrollIntoView({ block: "nearest" });
					}
				}}
			/>
			<div className="results">
				{items.map(({ to, name, style }, i) => (
					<button id={"result" + i} key={i + to} className="spread" aria-pressed={i === active} style={{ fontFamily: style }} onClick={() => choose(i)}>
						{name}
						<ArrowUpRight />
					</button>
				))}
			</div>
		</>
	);
}
export function Overlays() {
	const { mode, notice } = panel(),
		member = useDemo(s => s.member);
	return (
		<>
			{mode && (
				<Dialog key={mode} label={mode} close={() => openPanel()}>
					{mode === "搜尋" ? (
						<Search />
					) : mode === "登入" ? (
						<Login done={() => {}} />
					) : (
						<div className="menu">
							{links.map(([to, name]) => (
								<Go key={to} onClick={() => openPanel()} to={to}>
									{name}
								</Go>
							))}
							<a href="https://t.me/emfont">加入社群 ↗</a>
							<a href="/admin">管理後台 ↗</a>
							<button
								onClick={() => {
									if (member) {
										useDemo.setState({ member: "" });
										openPanel();
									} else openPanel("登入");
								}}
							>
								{member ? "登出" : "登入"}
							</button>
						</div>
					)}
				</Dialog>
			)}
			{notice && (
				<div className="toast" role="status">
					{notice}
				</div>
			)}
		</>
	);
}
