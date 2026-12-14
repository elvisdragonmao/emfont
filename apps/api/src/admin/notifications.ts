import type { Context } from "hono";
import type { Bindings } from "../bindings";

export type DiscordEvent =
	{ id: string; kind: "work"; title: string; workId: string; fontId?: string } | { id: string; kind: "error"; source: "worker" | "runner" | "site" | "admin"; summary: string };

const retryLimit = 3;

export function discordEndpoint(value: string | undefined) {
	if (!value) return null;
	try {
		const url = new URL(value.trim());
		if (url.origin !== "https://discord.com" || url.username || url.password || !/^\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(url.pathname)) return null;
		url.search = "";
		url.hash = "";
		return url;
	} catch {
		return null;
	}
}

const sourceName = { worker: "Worker", runner: "轉檔 Runner", site: "公開站", admin: "管理後台" };

function payload(event: DiscordEvent, site: string) {
	const timestamp = new Date().toISOString();
	const embed =
		event.kind === "work"
			? {
					title: "新作品待審查",
					url: new URL("/explore/" + encodeURIComponent(event.workId), site).href,
					description: event.title.slice(0, 200),
					fields: event.fontId ? [{ name: "字型", value: event.fontId.slice(0, 100) }] : [],
					timestamp
				}
			: { title: "系統錯誤", fields: [{ name: "來源", value: sourceName[event.source] }], description: event.summary.slice(0, 200), timestamp };
	return JSON.stringify({ allowed_mentions: { parse: [] }, embeds: [embed] });
}

export async function queueDiscord(env: Bindings, event: DiscordEvent) {
	const result = await env.DB.prepare("INSERT OR IGNORE INTO discord_notifications (id,kind,payload) VALUES (?,?,?)").bind(event.id, event.kind, payload(event, env.SITE_URL)).run();
	if (result.meta.changes) await drainDiscord(env);
}

export function scheduleDiscord(c: Context<{ Bindings: Bindings }>, event: DiscordEvent) {
	if (!discordEndpoint(c.env.DISCORD_WEBHOOK_URL)) return;
	c.executionCtx.waitUntil(queueDiscord(c.env, event).catch(() => console.error("Discord notification could not be scheduled")));
}

export async function drainDiscord(env: Bindings) {
	const endpoint = discordEndpoint(env.DISCORD_WEBHOOK_URL);
	if (!endpoint) return;
	await env.DB.prepare("UPDATE discord_notifications SET state = 'failed', last_result = 'timeout', updated_at = unixepoch() WHERE state = 'pending' AND attempts >= ? AND lease_until <= unixepoch()")
		.bind(retryLimit)
		.run();
	const { results } = await env.DB.prepare(
		`SELECT id, payload, attempts FROM discord_notifications
		 WHERE state = 'pending' AND attempts < ? AND next_at <= unixepoch() AND coalesce(lease_until, 0) <= unixepoch()
		 ORDER BY next_at LIMIT 10`
	)
		.bind(retryLimit)
		.all<{ id: string; payload: string; attempts: number }>();
	for (const item of results) {
		const lease = await env.DB.prepare(
			`UPDATE discord_notifications SET lease_until = unixepoch() + 90, attempts = attempts + 1
			 WHERE id = ? AND state = 'pending' AND attempts = ? AND next_at <= unixepoch() AND coalesce(lease_until, 0) <= unixepoch()
			 RETURNING lease_until`
		)
			.bind(item.id, item.attempts)
			.first<number>("lease_until");
		if (!lease) continue;
		let delivered = false;
		let result = "network";
		let retry = true;
		try {
			const response = await fetch(endpoint, {
				method: "POST",
				redirect: "manual",
				headers: { "Content-Type": "application/json" },
				body: item.payload,
				signal: AbortSignal.timeout(8000)
			});
			delivered = response.ok;
			result = `HTTP ${response.status}`;
			retry = response.status === 429 || response.status >= 500;
			await response.body?.cancel();
		} catch {
			// A transient connection failure can be retried by the scheduled Worker.
		}
		const attempt = item.attempts + 1;
		const state = delivered ? "sent" : retry && attempt < retryLimit ? "pending" : "failed";
		await env.DB.prepare(
			`UPDATE discord_notifications SET state = ?, last_result = ?, lease_until = NULL,
			 next_at = unixepoch() + ?, updated_at = unixepoch() WHERE id = ? AND lease_until = ?`
		)
			.bind(state, result, 60 * 2 ** (attempt - 1), item.id, lease)
			.run();
	}
}
