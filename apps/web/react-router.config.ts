import type { Config } from "@react-router/dev/config";
import { guides, stories, tools } from "./app/features/guide/content";
export default {
	ssr: true,
	routeDiscovery: { mode: "initial" },
	prerender: [
		"/",
		"/fonts",
		"/explore",
		"/designer",
		"/tree",
		"/status",
		"/tools",
		"/blog",
		"/docs",
		"/about",
		...tools.map(t => "/tools/" + t[0]),
		...guides.map(t => "/docs/" + t[0]),
		...stories.map(t => "/blog/" + t.slug)
	]
} satisfies Config;
