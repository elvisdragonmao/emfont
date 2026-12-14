import { authors, font, fonts, fontStylesheet, useDemo, watchErrors, works } from "@emfont/catalog";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { isRouteErrorResponse, Links, Outlet, Scripts, ScrollRestoration, useLocation, useMatches, useRouteError } from "react-router";
import "./base.css";
import type { Work } from "./features/community/client";
import { stories, titles } from "./features/guide/content";
import { hydrateMetadata } from "./features/metadata";
import { Footer, Header, Overlays } from "./features/navigation";
import Missing from "./features/not-found";
import { defaultComparison, openPanel, production, refreshAccount, trial } from "./features/state";
import legacyFonts from "./fonts.css?url";
export function Layout({ children }: { children: ReactNode }) {
	const { pathname: path } = useLocation(),
		[, part, id, tab] = path.split("/");
	const f = part === "fonts" ? font(id) : null;
	const work = useMatches().find(match => match.id === "explore/:id")?.data as Work | null | undefined;
	const projectName = useDemo(s => (part === "fonts" ? s.projects.find(p => p.id === id && (!p.owner || p.owner === (s.hash || "guest")))?.name : undefined));
	const title =
		work?.title ??
		projectName ??
		titles[path] ??
		(part === "dashboard" && path.endsWith("/edit") ? "編輯字型" : null) ??
		(f ? f.name + (tab ? " · 字符表" : "") : part === "designer" ? authors.find(a => a.slug === id)?.author : part === "explore" ? works.find(w => w.id === id)?.title : null) ??
		"emfont";
	const story = part === "blog" ? stories.find(s => s.slug === id) : undefined;
	const description = work?.note ?? story?.lead ?? f?.note ?? title + "。emfont 是免費的中日韓網頁字體服務，也是一個開源字體社群。";
	const origin = import.meta.env.VITE_SITE_URL || "https://emfont-prototype.elvismao.workers.dev";
	const canonical = origin + path;
	const image = part === "explore" ? works.find(w => w.id === id)?.image : "dart0";
	return (
		<html lang="zh-Hant" suppressHydrationWarning>
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width,initial-scale=1" />
				<title>{title === "emfont" ? title : title + " — emfont"}</title>
				<meta name="description" content={description} />
				{(!production || ["login", "settings", "dashboard", "admin", "lists"].includes(part)) && <meta name="robots" content="noindex,nofollow" />}
				<link rel="canonical" href={canonical} />
				<meta property="og:title" content={title} />
				<meta property="og:description" content={description} />
				<meta property="og:url" content={canonical} />
				<meta property="og:image" content={origin + (work?.photo?.src ?? story?.cover ?? (image && !/^d(detail|art)/.test(image) ? "/studio.webp" : "/cafe/preview/" + (image || "dart0") + ".jpg"))} />
				<link rel="icon" href="/cafe/logo.svg" />
				<script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('emfont-theme')==='dark')document.documentElement.dataset.theme='dark'}catch{}" }} />
				<Links />
				{production ? (
					(part === "fonts" || part === "tools" || part === "designer" || part === "tree" || part === "explore" || part === "dashboard" || part === "status") &&
					fonts.map(f => <link rel="stylesheet" key={f.id} href={fontStylesheet(f)} />)
				) : (
					<link rel="stylesheet" href={legacyFonts} />
				)}
			</head>
			<body>
				{children}
				<ScrollRestoration />
				<Scripts />
			</body>
		</html>
	);
}
function monitorErrors() {
	const sent = new Set<string>();
	function report(code: string) {
		if (sent.has(code)) return;
		sent.add(code);
		void fetch("/api/client-errors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: "site", code }) }).catch(() => {});
	}
	const error = () => report("runtime"),
		rejection = () => report("promise");
	window.addEventListener("error", error);
	window.addEventListener("unhandledrejection", rejection);
	return () => {
		window.removeEventListener("error", error);
		window.removeEventListener("unhandledrejection", rejection);
	};
}
export default function Root() {
	const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: 1 } } }));
	const loc = useLocation();
	useEffect(() => {
		if (production) {
			void refreshAccount();
			void hydrateMetadata();
		} else useDemo.persist.rehydrate();
		trial.persist?.rehydrate();
		const unwatch = production ? monitorErrors() : watchErrors("公開站");
		const key = (e: KeyboardEvent) => {
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				openPanel("搜尋");
			}
		};
		const sync = (event: StorageEvent) => {
			if (!production && event.key === "emfont-demo-v1") useDemo.persist.rehydrate();
		};
		window.addEventListener("storage", sync);
		window.addEventListener("keydown", key);
		return () => {
			unwatch();
			window.removeEventListener("storage", sync);
			window.removeEventListener("keydown", key);
		};
	}, []);
	useEffect(() => {
		openPanel();
		const q = new URLSearchParams(loc.search),
			ids = q
				.get("ids")
				?.split(",")
				.filter(id => font(id));
		if (q.has("text")) trial.setState({ text: q.get("text")!.slice(0, 1000) });
		if (ids) trial.setState({ compare: [...new Set(ids)] });
		else if (loc.pathname === "/tools/compare" && !trial.getState().compare.length) trial.setState({ compare: defaultComparison });
	}, [loc.key]);
	return (
		<QueryClientProvider client={client}>
			<Header />
			{loc.pathname === "/" ? (
				<Outlet />
			) : (
				<>
					<main className="wrap">
						<Outlet />
					</main>
				</>
			)}
			<Footer />
			<Overlays />
		</QueryClientProvider>
	);
}
export function ErrorBoundary() {
	const error = useRouteError();
	return isRouteErrorResponse(error) && error.status === 404 ? (
		<Missing />
	) : (
		<div className="empty">
			暫時無法顯示這一頁。<a href="/">回首頁</a>
		</div>
	);
}
