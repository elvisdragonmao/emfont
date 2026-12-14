import { copyFile, readFile, readdir, rm, writeFile } from "node:fs/promises";

const root = new URL("../apps/web/build/client/", import.meta.url);
const file = path => new URL(path, root);
const origin = "https://emfont.com";
const index = await readFile(file("index.html"), "utf8");
if (!index.includes('rel="canonical" href="' + origin + '/"') || index.includes('name="robots" content="noindex')) throw new Error("Expected a production SSR build");
const fonts = ["GenYoGothicTW", "ChenYuLuoYan"];
for (const [i, id] of ["NotoSerifTC", "Iansui", "NotoSansTC", "LXGWWenKaiTC", "jfOpenHuninn"].entries()) {
	await copyFile(new URL("../apps/web/public/type/" + id + "-OFL.txt", import.meta.url), file("cafe/fonts/" + i + "-OFL.txt"));
}
for (const name of await readdir(file("type/"))) {
	if (!fonts.some(id => name === id + ".txt" || name === id + "-OFL.txt")) await rm(file("type/" + name), { recursive: true });
}
const pages = ["/", "/fonts", "/designer", "/tree", "/explore", "/tools", "/docs", "/blog", "/about", "/status", ...fonts.map(id => "/fonts/" + id)];
for (const section of ["docs", "blog", "tools"]) {
	for (const name of await readdir(file(section), { withFileTypes: true })) {
		if (name.isDirectory()) pages.push("/" + section + "/" + name.name);
	}
}
await writeFile(
	file("sitemap.xml"),
	'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
		pages.map(path => "<url><loc>" + origin + path + "</loc></url>").join("\n") +
		"\n</urlset>\n"
);
await writeFile(
	file("robots.txt"),
	"User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /settings\nDisallow: /login\nDisallow: /lists/\nDisallow: /api/\nSitemap: " + origin + "/sitemap.xml\n"
);
await writeFile(
	file("_headers"),
	`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
/admin*
  X-Robots-Tag: noindex, nofollow
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/admin/assets/*
  Cache-Control: public, max-age=31536000, immutable
`
);
