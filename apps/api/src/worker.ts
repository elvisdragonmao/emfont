import { database, families } from "@emfont/db";
import { Hono } from "hono";
import { createRequestHandler, type ServerBuild } from "react-router";
import * as build from "../../web/build/server/index.js";
type Bindings = { DB: D1Database; FILES: R2Bucket; ASSETS: Fetcher };
const app = new Hono<{ Bindings: Bindings }>();
app.get("/api/health", c => c.json({ service: "emfont", mode: "prototype" }));
// Binding check only. Public pages read static fixtures, never unpublished records.
app.get("/api/ready", async c => {
	try {
		await Promise.all([database(c.env.DB).select({ id: families.id }).from(families).limit(1), c.env.FILES.head("health")]);
		return c.json({ ready: true });
	} catch {
		return c.json({ ready: false }, 503);
	}
});
app.all("/api/*", c => c.json({ message: "找不到此介面" }, 404));
const render = createRequestHandler(build as unknown as ServerBuild, "production");
app.get("*", async c => {
	const res = await render(c.req.raw);
	const headers = new Headers(res.headers);
	headers.set("X-Robots-Tag", "noindex, nofollow");
	return new Response(res.body, { status: res.status, headers });
});
export default app;
