import { Go } from "@emfont/ui";
import { ArrowUpRight, Pulse, SquaresFour, TextAa, Users } from "@phosphor-icons/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider, useLocation } from "react-router";
import { ApiError, publicUrl, reportClientError, useAccount, useDashboard } from "./api";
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
	const account = useAccount();
	if (account.error instanceof ApiError && account.error.status === 404)
		return (
			<main className="adminDesk">
				<div className="empty stack">
					<h1>請使用正式環境管理後台</h1>
					<a className="pill" href="https://emfont.com/admin">
						開啟正式管理後台
					</a>
				</div>
			</main>
		);
	if (account.isPending || account.isError)
		return (
			<main className="adminDesk">
				<div className="empty stack" role={account.isError ? "alert" : "status"}>
					<h1>{account.isError ? account.error.message : "正在確認帳號權限"}</h1>
					{account.isError && (
						<button className="pill" onClick={() => void account.refetch()}>
							重試
						</button>
					)}
				</div>
			</main>
		);
	const user = account.data.user;
	if (user?.role !== "admin")
		return (
			<main className="adminDesk">
				<div className="empty stack">
					<h1>需要管理員權限</h1>
					<a className="pill" href={publicUrl(user ? "/" : "/login?next=/admin")}>
						{user ? "回到公開站" : "登入"}
					</a>
				</div>
			</main>
		);
	return <Desk />;
}
function Desk() {
	const path = useLocation().pathname.replace(/\/$/, "") || "/";
	const count = useDashboard().data?.stats.pending;
	const active = pages.find(p => p.to === path || path.startsWith(p.to + "/")) ?? pages[0];
	const View = path === "/fonts/edit" ? Edit : active.View;
	return (
		<main className="adminDesk">
			<header>
				<Go to="/" className="logo">
					<img src="/cafe/logo.svg" alt="emfont" width="106" /> <span>管理後台</span>
				</Go>
				<a href={publicUrl("/")} className="back">
					回到公開站 <ArrowUpRight />
				</a>
			</header>
			<div className="workspace">
				<nav>
					{pages.map(({ to, title, Icon }) => (
						<Go key={to} to={to} aria-current={to === active.to ? "page" : undefined}>
							<Icon size={19} />
							{title}
							{to === "/" && count !== undefined && <small>{count}</small>}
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
window.addEventListener("error", event => {
	if (event.error) reportClientError("runtime");
});
window.addEventListener("unhandledrejection", event => {
	if (event.reason?.name !== "AbortError") reportClientError("promise");
});
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const router = createBrowserRouter([{ path: "*", Component: Admin }], { basename: "/admin" });
createRoot(document.getElementById("root")!).render(
	<QueryClientProvider client={queryClient}>
		<RouterProvider router={router} onError={() => reportClientError("render")} />
	</QueryClientProvider>
);
