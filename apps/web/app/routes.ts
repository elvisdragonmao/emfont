import { index, route, type RouteConfig } from "@react-router/dev/routes";
function group(file: string, ...paths: string[]) {
	return paths.map(path => route(path, "features/" + file + ".tsx", { id: path }));
}
export default [
	index("features/home/index.tsx"),
	...group("fonts/explore", "fonts"),
	...group("fonts/detail", "fonts/:id", "fonts/:id/glyphs"),
	...group("tools/index", "tools", "tools/:tool"),
	...group("guide/index", "docs", "docs/:slug", "blog", "blog/:slug", "about", "status", "status/selftest"),
	...group("community/index", "authors", "authors/:slug", "in-use", "in-use/:id"),
	...group("account/index", "login", "in-use/submit", "authors/:slug/claim", "dashboard", "dashboard/author", "dashboard/author/:tab", "settings", "lists/:id"),
	route("*", "missing.tsx")
] satisfies RouteConfig;
