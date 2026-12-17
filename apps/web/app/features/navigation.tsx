import { authors, family, fonts, isAdmin, published, useDemo } from "@emfont/catalog";
import { Dialog, Go } from "@emfont/ui";
import { ArrowUpRight, CaretDown, List, MagnifyingGlass, Moon, Sun, X } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { AccountLogin } from "./account/login";
import { GithubStars, projectUrl } from "./github";
import { guides, links, nav, titles, tools } from "./guide/content";
import { Architecture } from "./home/architecture";
import { finishFavorite, logout, notify, openPanel, panel, production, trial } from "./state";
const sections: Record<string, string[][]> = {
	"/explore": [
		["設計作品", "/explore"],
		["設計師", "/designer"],
		["字型關係樹", "/tree"]
	],
	"/tools": tools.map(([key, name]) => [name, "/tools/" + key]),
	"/docs": guides.map(([key, name]) => [name, "/docs/" + key]),
	"/blog": [
		["全部文章", "/blog"],
		["字裡行間", "/blog?category=字裡行間"],
		["更新公告", "/blog?category=更新公告"]
	]
};
const profile = [
	["我的字型", "/dashboard"],
	["我的作品", "/dashboard/works"],
	["我的收藏", "/dashboard/favorites"],
	["帳號設定", "/settings"]
];
export function Header() {
	const { pathname: path, key } = useLocation(),
		home = path === "/",
		{ member } = useDemo(),
		admin = useDemo(isAdmin);
	const [active, show] = useState(""),
		[mobile, expand] = useState(false);
	const header = useRef<HTMLElement>(null);
	function close() {
		show("");
		expand(false);
	}
	useEffect(close, [key]);
	useEffect(() => {
		function outside(e: Event) {
			if (!header.current?.contains(e.target as Node)) close();
		}
		const media = matchMedia("(max-width:860px)");
		media.addEventListener("change", close);
		document.addEventListener("pointerdown", outside);
		document.addEventListener("focusin", outside);
		return () => {
			media.removeEventListener("change", close);
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("focusin", outside);
		};
	}, []);
	function account() {
		return (
			<>
				{profile.map(([label, url]) => (
					<Go key={url} to={url} onClick={close}>
						{label}
					</Go>
				))}
				{admin && (
					<a href="/admin/" onClick={close}>
						管理後台
					</a>
				)}
				<button
					onClick={() => {
						if (production) void logout().catch(() => notify("無法登出，請稍後再試。"));
						else useDemo.setState({ member: "" });
						close();
					}}
				>
					登出
				</button>
			</>
		);
	}
	function login() {
		close();
		openPanel("登入");
	}
	return (
		<header
			ref={header}
			className={home ? "top homeTop" : "top"}
			onKeyDown={e => {
				if (e.key === "Escape" && (active || mobile)) {
					e.preventDefault();
					header.current?.querySelector<HTMLElement>(mobile ? ".mobileMenu" : '[aria-expanded="true"]')?.focus();
					close();
				}
			}}
		>
			<Go
				to="/"
				className="brand"
				onClick={event => {
					close();
					if (!home || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
					event.preventDefault();
					window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth" });
				}}
			>
				<img src="/cafe/logo.svg" width={home ? 118 : 136} alt="emfont" />
			</Go>
			<nav aria-label="主導覽">
				{nav.map(([to, name]) => {
					const options = sections[to],
						open = active === to;
					return (
						<div
							key={to}
							className="navGroup"
							onPointerEnter={e => {
								if (e.pointerType === "mouse") show(options ? to : "");
							}}
							onPointerLeave={e => {
								if (e.pointerType === "mouse" && open) show("");
							}}
							onBlur={e => {
								if (open && !e.currentTarget.contains(e.relatedTarget as Node)) show("");
							}}
						>
							<Go
								to={to}
								aria-current={path.startsWith(to) || options?.some(([, url]) => path.startsWith(url)) ? "page" : undefined}
								aria-expanded={options ? open : undefined}
								onClick={e => {
									if (options && !open && e.detail && matchMedia("(hover:none)").matches) {
										e.preventDefault();
										show(to);
									} else close();
								}}
								onKeyDown={e => {
									if (options && e.key === "ArrowDown") {
										e.preventDefault();
										show(to);
										const link = e.currentTarget;
										requestAnimationFrame(() => link.parentElement?.querySelector<HTMLElement>(".drop a")?.focus());
									}
								}}
								onFocus={e => {
									if (options && e.target.matches(":focus-visible")) show(to);
								}}
							>
								{name}
							</Go>
							{options && (
								<div className="drop" inert={!open}>
									{options.map(([label, url]) => (
										<Go key={url} to={url} onClick={close}>
											{label}
										</Go>
									))}
								</div>
							)}
						</div>
					);
				})}
			</nav>
			<div className="line">
				<button
					aria-label="搜尋"
					onClick={() => {
						close();
						openPanel("搜尋");
					}}
				>
					<MagnifyingGlass size={21} />
				</button>
				{member ? (
					<div
						className="accountGroup"
						onBlur={e => {
							if (active === "account" && !e.currentTarget.contains(e.relatedTarget as Node)) show("");
						}}
					>
						<button
							className="accountButton"
							aria-label="個人選單"
							aria-expanded={active === "account"}
							onClick={() => {
								expand(false);
								show(active === "account" ? "" : "account");
							}}
						>
							<ProfileImage />
							<CaretDown size={13} />
						</button>
						<div className="drop" inert={active !== "account"}>
							{account()}
						</div>
					</div>
				) : (
					<button className="desk" onClick={login}>
						登入
					</button>
				)}
				<button
					className="mobileMenu"
					aria-label="選單"
					aria-expanded={mobile}
					onClick={() => {
						expand(!mobile);
						show("");
					}}
				>
					{mobile ? <X size={22} /> : <List size={22} />}
				</button>
				<Theme />
			</div>
			{mobile && (
				<div className="mobileNav drop">
					{nav.map(([to, name]) => (
						<div key={to}>
							<div className="spread">
								<Go to={to} onClick={close}>
									{name}
								</Go>
								{sections[to] && (
									<button aria-expanded={active === to} aria-label={name + "子選單"} onClick={() => show(active === to ? "" : to)}>
										<CaretDown />
									</button>
								)}
							</div>
							{active === to && (
								<div className="subnav">
									{sections[to]?.map(([label, url]) => (
										<Go key={url} to={url} onClick={close}>
											{label}
										</Go>
									))}
								</div>
							)}
						</div>
					))}
					{!member && <button onClick={login}>登入</button>}
				</div>
			)}
		</header>
	);
}
type Groups = [string, string[][]][];

const footer: Groups = [
	[
		"探索",
		[
			["字型", "/fonts"],
			["字型作者", "/designer"],
			["使用案例", "/explore"],
			["整頁預覽", "/tools/analyze"]
		]
	],
	[
		"閱讀",
		[
			["部落格", "/blog"],
			["說明文件", "/docs"]
		]
	],
	[
		"專案",
		[
			["關於 emfont", "/about"],
			["聯絡", "/about#contact"],
			["贊助 ↗", "https://www.buymeacoffee.com/elvismao"],
			["GitHub ↗", projectUrl],
			["加入社群 ↗", "https://t.me/emfont"]
		]
	],
	[
		"服務",
		[
			["服務狀態", "/status"],
			["資料與隱私", "/docs/privacy"]
		]
	]
];
function Directory({ items }: { items: Groups }) {
	return (
		<div className="linkcols">
			{items.map(([group, children]) => (
				<div key={group}>
					<strong>{group}</strong>
					{children.map(([name, path]) =>
						path.startsWith("https") ? (
							<a key={path} href={path}>
								{name}
							</a>
						) : (
							<Go key={path} to={path}>
								{name}
							</Go>
						)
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
	const { pathname } = useLocation();
	return (
		<footer className="wrap">
			<div className="footerBrand">
				<Go to="/">
					<img src="/cafe/logo.svg" width="128" alt="emfont" />
				</Go>
				<GithubStars />
			</div>
			<Directory items={footer} />
			{pathname === "/" && <Architecture />}
		</footer>
	);
}

export function ProfileImage({ size = 32 }: { size?: number }) {
	const { avatar, hash } = useDemo();
	const [failed, fail] = useState("");
	const src = avatar || (!production && hash ? "https://gravatar.com/avatar/" + hash + "?s=224&d=mp" : "");
	if (!src || failed === src)
		return (
			<span className="profileFallback" style={{ width: size, height: size, fontSize: size * 0.59 }} aria-label="預設頭像">
				字
			</span>
		);
	return <img style={{ width: size, height: size }} referrerPolicy="no-referrer" className="rounded-full object-cover" src={src} onError={() => fail(src)} alt="目前頭像" />;
}
export function Login({ done }: { done: () => void }) {
	return production ? <AccountLogin done={done} /> : <PreviewLogin done={done} />;
}
function PreviewLogin({ done }: { done: () => void }) {
	const [name, set] = useState(""),
		[busy, wait] = useState(false);
	async function finish(email: string) {
		wait(true);
		try {
			const data = new TextEncoder().encode(email.trim().toLowerCase());
			const hash = email
				? Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)))
						.map(n => n.toString(16).padStart(2, "0"))
						.join("")
				: "";
			const current = useDemo.getState();
			const same = hash === current.hash;
			const member = (same && current.displayName) || email.trim().split("@")[0].slice(0, 24) || "訪客";
			const existing = current.members.find(m => m.id === (hash || "guest"));
			if (existing && !existing.active) {
				notify("帳號已停用");
				return;
			}
			current.save({
				hash,
				member,
				displayName: member,
				avatar: same ? current.avatar : "",
				members: existing ? current.members : [...current.members, { id: hash || "guest", name: member, role: "會員", active: true }]
			});
			const { pending } = panel.getState();
			if (pending) void finishFavorite(pending);
			openPanel();
			done();
		} catch {
			notify("無法儲存帳號，請檢查瀏覽器設定。");
		} finally {
			wait(false);
		}
	}
	return (
		<form
			className="stack"
			onSubmit={e => {
				e.preventDefault();
				finish(name);
			}}
		>
			<h2>把喜歡的字留下來。</h2>
			<input type="email" placeholder="Email" aria-label="Email" autoComplete="email" value={name} onChange={e => set(e.target.value)} required />
			<small>登入後可以收藏字型與作品。</small>
			<button className="pill ink" disabled={busy}>
				登入
			</button>
			<button type="button" disabled={busy} onClick={() => finish("")}>
				以訪客身分繼續 ↗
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
				production ? { to: "/fonts/GenYoGothicTW#try", name: "用源樣黑體檢查缺字" } : { to: "/fonts/Iansui#try", name: "用芫荽檢查缺字" }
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
				<Dialog key={mode} label={mode} hideLabel={mode === "登入"} close={() => openPanel()}>
					{mode === "搜尋" ? <Search /> : <Login done={() => {}} />}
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
