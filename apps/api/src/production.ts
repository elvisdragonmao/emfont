import { database, families } from "@emfont/db";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { createRequestHandler, type ServerBuild } from "react-router";
import * as build from "../../web/build/server/index.js";
import { registerAccount } from "./account";
import { registerAdmin } from "./admin";
import { drainDiscord, scheduleDiscord } from "./admin/notifications";
import type { Bindings } from "./bindings";
import { drainCommunityImages, getPublicWork, registerCommunity } from "./community";
import { registerFonts } from "./fonts";
import { syncGithub } from "./github/sync";
import { registerGithub } from "./github/webhook";
import { registerSelection } from "./selection";
import { registerSubmission } from "./submission";
import { registerTools } from "./tools";

const app = new Hono<{ Bindings: Bindings }>();
app.onError((err, c) => {
	if (err instanceof HTTPException && err.status < 500) return c.json({ message: err.message }, err.status);
	console.error("Request failed", c.req.method, c.req.routePath, err.name);
	scheduleDiscord(c, { id: "worker:" + Math.floor(Date.now() / 300000), kind: "error", source: "worker", summary: "服務處理請求時發生錯誤" });
	return c.json({ message: "暫時無法處理請求，請稍後再試。" }, 500);
});
app.use("/api/*", async (c, next) => {
	c.header("Cache-Control", "private, no-store");
	c.header("X-Content-Type-Options", "nosniff");
	if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method) && !c.req.path.startsWith("/api/runner/") && !(c.req.method === "POST" && c.req.path === "/api/github/webhook")) {
		const origin = c.req.header("Origin");
		if (origin !== new URL(c.req.url).origin) return c.json({ message: "請從本站送出表單。" }, 403);
	}
	await next();
});
app.get("/api/health", c => c.json({ service: "emfont", mode: "production" }));
app.get("/api/ready", async c => {
	await Promise.all([database(c.env.DB).select({ id: families.id }).from(families).limit(1), c.env.FILES.head("health")]);
	return c.json({ ready: true });
});
registerGithub(app);
registerFonts(app);
registerSelection(app);
registerAccount(app);
registerCommunity(app);
registerSubmission(app);
registerAdmin(app);
registerTools(app);
app.all("/api/*", c => c.json({ message: "找不到此介面" }, 404));
const render = createRequestHandler(build as unknown as ServerBuild, "production");
app.get("*", async c => {
	const res = await render(c.req.raw, { community: { getWork: (id: string) => getPublicWork(c.env.DB, id) } });
	const headers = new Headers(res.headers);
	headers.set("Cache-Control", "private, no-store");
	if (res.status >= 400 || /^\/(login|dashboard|settings|admin|lists)(\/|\.|$)/.test(c.req.path)) headers.set("X-Robots-Tag", "noindex, nofollow");
	return new Response(res.body, { status: res.status, headers });
});
export default {
	fetch: app.fetch,
	scheduled(_event: ScheduledController, env: Bindings, ctx: ExecutionContext) {
		ctx.waitUntil(drainCommunityImages(env));
		if (env.GITHUB_APP_PRIVATE_KEY) ctx.waitUntil(syncGithub(env));
		if (env.DISCORD_WEBHOOK_URL) ctx.waitUntil(drainDiscord(env));
	}
};
