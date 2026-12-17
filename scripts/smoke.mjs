import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const base = new URL(process.argv[2] || "http://localhost:8787");
const metrics = JSON.parse(await readFile(new URL("../packages/catalog/src/metrics.json", import.meta.url), "utf8"));
let count = 0;
async function check(path, status = 200) {
	const response = await fetch(new URL(path, base), { signal: AbortSignal.timeout(20000) });
	assert.equal(response.status, status, path);
	count++;
	return response;
}
for (const [path, title] of Object.entries({
	"/": "讓好字型",
	"/fonts": "瀏覽字型",
	"/status": "服務狀態",
	"/docs/start": "快速開始",
	"/docs/privacy": "資料與隱私",
	"/dashboard/favorites": "我的收藏",
	"/dashboard/fonts/new": "新增字型",
	"/designer": "設計師",
	"/blog": "部落格",
	"/blog/font-subsetting": "切中文字型",
	"/designer/but-ko": "But Ko",
	"/tree": "字型關係樹",
	"/explore": "設計作品",
	"/explore/tide": "潮汐之間",
	"/tools/analyze": "整頁預覽",
	"/tools/compare": "字型比較",
	"/explore/spring": "春日咖啡音樂會",
	"/fonts/Iansui/glyphs": "芫荽 · 字符表"
})) {
	const html = await (await check(path)).text();
	assert.ok(html.includes("<title>" + title), path);
	assert.ok(html.includes('rel="canonical"'), path);
	assert.doesNotMatch(html, /靜態原型|本機示範|體驗帳號/);
	assert.doesNotMatch(html, /<select\b|<a [^>]*href="\/admin\/?"/, path);
	if (path === "/explore") {
		assert.doesNotMatch(html, /href="[^"]+#comments"/);
		for (const filter of ["字型類型", "作品類型"]) assert.ok(html.includes('aria-label="' + filter + '"'));
	}
	if (path === "/") assert.ok(html.includes('id="architecture"'));
	if (path === "/status") {
		assert.match(html, /id="selftest"[^>]*><h2>字型自我測試<\/h2>/);
		for (const label of ["服務連線測試", "源樣黑體測試", "辰宇落雁體測試"]) assert.ok(html.includes('aria-label="' + label + '"'), label);
	}
	if (path === "/fonts") {
		assert.ok((html.match(/<article/g) ?? []).length >= 100);
		assert.ok(html.includes("取得字型"));
		assert.match(html, /href="https:\/\/github.com\/elvisdragonmao\/emfont"[^>]*>.*?Star on GitHub/s);
		assert.match(html, /<legend>標籤<\/legend>.*?<legend>寄物室<\/legend>.*?可變字型.*?彩色字體.*?<legend>語言<\/legend>/s);
		assert.doesNotMatch(html, /<legend>授權條款<\/legend>|>可商用<\/button>/);
	}
	if (path === "/docs/privacy") assert.ok(html.includes("保存與清除"));
	if (path === "/tree") assert.match(html, /class="rootFace"[^>]*href="\/fonts\/NotoSansTC"/);
	if (path === "/designer/but-ko") assert.ok(html.includes("字型作品") && html.includes("設計作品"));
	if (path === "/docs/start") {
		assert.ok(html.includes("複製頁面") && html.includes("在 GitHub 編輯"));
		assert.ok(html.includes('class="codeBlock"') && html.includes('aria-label="複製 CSS"') && html.includes('class="hljs-attribute"'));
	}
	if (path === "/blog") {
		assert.match(html, /href="\/blog\/font-subsetting"/);
		assert.doesNotMatch(html, /href="\/blog\/(first|tags|typesetting)"/);
	}
	if (path === "/blog/font-subsetting") {
		for (const tag of ["h1", "h2", "h3", "table", "blockquote", "figure"]) assert.ok(html.includes("<" + tag), tag);
		assert.ok(html.includes("接下來的工作順序") && html.includes("HarfBuzz"));
		assert.doesNotMatch(html, /href="\/blog\/font-subsetting"/);
	}

	assert.ok(html.includes('name="robots" content="noindex'), path);
}
for (const [id, metric] of Object.entries(metrics)) {
	const html = await (await check("/fonts/" + id)).text();
	assert.ok(html.includes('id="license"') && html.includes('id="use"'), id);
	assert.ok(html.includes("詳細資訊") && html.includes('class="bookNav"'), id);
	assert.doesNotMatch(html, /id="(measure|pair)"|其他字型的作品|<a [^>]*class="typeWall"/);
	assert.ok(html.includes("網頁字重") && html.includes("試排文字"), id);
	for (const label of ["行距", "字間距"]) assert.ok(html.includes('aria-label="' + label + '" type="number"'), id);
	const cmap = await (await check("/type/" + id + ".txt")).text();
	assert.equal(new Set(cmap).size, metric.count, id);
	assert.ok(cmap.includes("永"), id);
	assert.ok(metric.serviceWeights.length > 0, id);
}
for (const path of ["/ai/openai.svg", "/ai/v0.svg", "/ai/claude.svg", "/ai/scira.png"]) assert.match((await check(path)).headers.get("content-type"), /^image\//);
for (const path of ["/admin", "/admin/fonts", "/admin/fonts/edit", "/admin/console", "/admin/users"]) {
	assert.match(await (await check(path)).text(), /src="\/admin\/assets\//);
}
for (const id of ["island", "alley"]) {
	const html = await (await check("/fonts/" + id)).text();
	assert.ok(html.includes('class="bookPage"') && html.includes("試排文字") && html.includes("詳細資訊"));
}
for (const path of ["/blog/first", "/blog/tags", "/blog/typesetting", "/dashboard/fonts/island", "/fonts/no-such-family", "/tools/check", "/tools/size", "/no-such-page", "/api/no-such-route"])
	await check(path, 404);
assert.equal((await (await check("/api/health")).json()).mode, "prototype");
assert.equal((await (await check("/api/ready")).json()).ready, true);

const architecture = await (await check("/architecture.md")).text();
assert.ok(architecture.includes("新作品審核 Webhook") && architecture.includes("Discord"));
assert.equal((architecture.match(/```mermaid/g) ?? []).length, 6);
for (let i = 1; i <= 6; i++) assert.match((await check("/architecture/" + i + ".svg")).headers.get("content-type"), /^image\/svg/);
console.log("Passed", count, "HTTP checks on", base.origin);
