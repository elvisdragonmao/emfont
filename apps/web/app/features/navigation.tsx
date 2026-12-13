import { authors, family, fonts, published, useDemo } from "@emfont/catalog";
import { Dialog, Go } from "@emfont/ui";
import { ArrowUpRight, List, MagnifyingGlass, Moon, Sun } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { links, nav, titles } from "./guide/content";
import { openPanel, panel, saveFont, trial } from "./state";
export function Header() {
	const path = useLocation().pathname,
		home = path === "/",
		{ member, avatar } = useDemo();
	return (
		<header className={home ? "top homeTop" : "top"}>
			<Go
				to="/"
				className="brand"
				onClick={event => {
					if (!home || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
					event.preventDefault();
					window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth" });
				}}
			>
				<img src="/cafe/logo.svg" width={home ? 118 : 136} alt="emfont" />
			</Go>
			<nav aria-label="主導覽">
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
				<button className="desk accountButton" onClick={() => openPanel(member ? "選單" : "登入")}>
					{member && avatar ? <img width="36" height="36" className="rounded-full" src={avatar} alt={member} /> : member || "登入"}
				</button>
				<button className="mobileMenu" aria-label="選單" onClick={() => openPanel("選單")}>
					<List size={22} />
				</button>
				<Theme />
			</div>
		</header>
	);
}
type Groups = [string, string, string[][]][];
const menu: Groups = [
	["瀏覽字型", "/fonts", []],
	[
		"探索",
		"/explore",
		[
			["設計作品", "/explore"],
			["設計師", "/designer"],
			["字型關係樹", "/tree"]
		]
	],
	[
		"工具",
		"/tools",
		[
			["整頁預覽", "/tools/analyze"],
			["字型比較", "/tools/compare"]
		]
	],
	[
		"文件",
		"/docs",
		[
			["快速開始", "/docs/start"],
			["字型如何載入", "/docs/loading"]
		]
	],
	[
		"部落格",
		"/blog",
		[
			["全部文章", "/blog"],
			["選字筆記", "/blog?category=選字筆記"],
			["更新公告", "/blog?category=更新公告"]
		]
	],
	[
		"我的帳號",
		"/dashboard",
		[
			["我的字型", "/dashboard"],
			["我的作品", "/dashboard#works"],
			["帳號設定", "/settings"],
			["作者工作區", "/dashboard/author"]
		]
	]
];
const footer: Groups = [
	[
		"探索",
		"",
		[
			["字型", "/fonts"],
			["字型作者", "/designer"],
			["使用案例", "/explore"],
			["整頁預覽", "/tools/analyze"]
		]
	],
	[
		"閱讀",
		"",
		[
			["部落格", "/blog"],
			["說明文件", "/docs"]
		]
	],
	[
		"專案",
		"",
		[
			["關於 emfont", "/about"],
			["聯絡", "/about#contact"],
			["贊助 ↗", "https://www.buymeacoffee.com/elvismao"],
			["GitHub ↗", "https://github.com/elvisdragonmao/emfont"],
			["加入社群 ↗", "https://t.me/emfont"]
		]
	],
	[
		"服務",
		"",
		[
			["服務狀態", "/status"],
			["資料與隱私", "/docs/privacy"],
			["管理後台", "/admin"]
		]
	]
];
function Directory({ items }: { items: Groups }) {
	const member = useDemo(s => s.member);
	return (
		<div className="linkcols">
			{items.map(([group, to, children]) => (
				<div key={group}>
					<strong>
						{to ? (
							<Go to={to} onClick={() => openPanel()}>
								{group}
							</Go>
						) : (
							group
						)}
					</strong>
					{children.map(([name, path]) =>
						path.startsWith("https") || path === "/admin" ? (
							<a key={path} href={path}>
								{name}
							</a>
						) : (
							<Go key={path} to={path} onClick={() => openPanel()}>
								{name}
							</Go>
						)
					)}
					{group === "我的帳號" && (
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
					)}
				</div>
			))}
		</div>
	);
}
function Theme() {
	const [dark, setDark] = useState(false);
	useEffect(() => {
		setDark(document.documentElement.dataset.theme === "dark");
	}, []);
	function switchTheme() {
		const next = document.documentElement.dataset.theme !== "dark";
		const theme = next ? "dark" : "light";
		document.documentElement.dataset.theme = theme;
		setDark(next);
		try {
			localStorage.setItem("emfont-theme", theme);
		} catch {
			/* Storage can be disabled. Keep the selection for this visit. */
		}
	}
	const label = dark ? "切換至淺色模式" : "切換至深色模式";
	return (
		<button className="themeSwitch" type="button" aria-label={label} title={label} onClick={switchTheme}>
			<Moon size={22} aria-hidden="true" />
			<Sun size={23} aria-hidden="true" />
		</button>
	);
}
export function Footer() {
	return (
		<footer className="wrap">
			<div className="spread">
				<Go to="/">
					<img src="/cafe/logo.svg" width="128" alt="emfont" />
				</Go>
				<small>靜態原型 · 資料儲存在這台裝置</small>
			</div>
			<Directory items={footer} />
		</footer>
	);
}

export function Login({ done }: { done: () => void }) {
	const [name, set] = useState(""),
		[code, send] = useState(false);
	const finish = () => {
		useDemo.setState({ member: name.trim().split("@")[0].slice(0, 24) || "訪客編輯" });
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
			<input type="email" placeholder="Email" aria-label="Email" autoComplete="email" readOnly={code} value={name} onChange={e => set(e.target.value)} required />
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
		...authors.map(a => ({ to: "/designer/" + a.slug, name: a.author + " · 作者" })),
		...published(posts).map(a => ({ to: "/explore/" + a.id, name: a.title + " · 案例" })),
		...Object.entries(titles).map(([to, name]) => ({ to, name }))
	];
	const items: { to: string; name: string; style?: string }[] = q
		? [
				{ to: "/fonts?view=list", name: "用「" + q + "」預覽所有字型" },
				...results.filter(i => (i.to + i.name).toLowerCase().includes(q.toLowerCase())),
				{ to: "/fonts/Iansui#try", name: "用芫荽檢查缺字" }
			]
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
	const { mode, notice } = panel();
	return (
		<>
			{mode && (
				<Dialog key={mode} label={mode} close={() => openPanel()}>
					{mode === "搜尋" ? <Search /> : mode === "登入" ? <Login done={() => {}} /> : <Directory items={menu} />}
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
