import { index, route, type RouteConfig } from "@react-router/dev/routes";
function group(file: string, ...paths: string[]) {
	return paths.map(path => route(path, "features/" + file + ".tsx", { id: path }));
}
export default [
	index("features/home/index.tsx"),
	...group("fonts/explore", "fonts"),
	...group("fonts/detail", "fonts/:id", "fonts/:id/glyphs"),
	...group("tools/index", "tools", "tools/:tool"),
	...group("guide/index", "docs", "docs/:slug", "blog", "blog/:slug", "about", "status"),
	...group("community/tree", "tree"),
	...group("community/index", "designer", "designer/:slug", "explore", "explore/:id"),
	...group(
		"account/index",
		"login",
		"explore/submit",
		"designer/:slug/claim",
		"dashboard",
		"dashboard/works",
		"dashboard/favorites",
		"dashboard/fonts/new",
		"dashboard/fonts/:project",
		"dashboard/fonts/:project/edit",
		"settings",
		"lists/:id"
	),
	route("*", "missing.tsx")
] satisfies RouteConfig;
