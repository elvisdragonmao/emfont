import { isAdmin, reportSystemError, reviewState, useDemo, watchErrors } from "@emfont/catalog";
import { Go } from "@emfont/ui";
import { ArrowUpRight, Pulse, SquaresFour, TextAa, Users } from "@phosphor-icons/react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider, useLocation } from "react-router";
import { Edit, Families } from "./families";
import { Review } from "./review";
import "./style.css";
import { Members, System } from "./system";
const pages = [
	{ to: "/", title: "內容審查", Icon: SquaresFour, View: Review },
	{ to: "/fonts", title: "收錄字型", Icon: TextAa, View: Families },
	{ to: "/users", title: "使用者管理", Icon: Users, View: Members },
	{ to: "/console", title: "系統管理", Icon: Pulse, View: System }
];
function Admin() {
	const path = useLocation().pathname.replace(/\/$/, "") || "/";
	const count = useDemo(s => s.posts.filter(p => reviewState(p) === "待審").length);
	const allowed = useDemo(isAdmin);
	const signedIn = useDemo(s => !!s.member);
	if (!allowed)
		return (
			<main className="adminDesk">
				<div className="empty stack">
					<h1>需要管理員權限</h1>
					<a className="pill" href={signedIn ? "/" : "/login"}>
						{signedIn ? "回到公開站" : "登入"}
					</a>
				</div>
			</main>
		);
	const active = pages.find(p => p.to === path || path.startsWith(p.to + "/")) ?? pages[0];
	const View = path === "/fonts/edit" ? Edit : active.View;
	return (
		<main className="adminDesk">
			<header>
				<a href="/" className="logo">
					<img src="/cafe/logo.svg" alt="emfont" width="106" /> <span>管理後台</span>
				</a>
				<a href="/" className="back">
					回到公開站 <ArrowUpRight />
				</a>
			</header>
			<div className="workspace">
				<nav>
					{pages.map(({ to, title, Icon }) => (
						<Go key={to} to={to} aria-current={to === active.to ? "page" : undefined}>
							<Icon size={19} />
							{title}
							{to === "/" && <small>{count}</small>}
						</Go>
					))}
				</nav>
				<div key={path} className="panel localChange">
					<h1>{View === Edit ? "編輯字型" : active.title}</h1>
					<View />
				</div>
			</div>
		</main>
	);
}
useDemo.persist.rehydrate();
watchErrors("管理後台");
window.addEventListener("storage", e => {
	if (e.key === "emfont-demo-v1") useDemo.persist.rehydrate();
});
const router = createBrowserRouter([{ path: "*", Component: Admin }], { basename: "/admin" });
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} onError={() => reportSystemError("管理後台", "頁面載入或顯示失敗")} />);
